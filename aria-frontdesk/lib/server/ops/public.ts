import "server-only";
import { z } from "zod";
import { freeSlots, nextOpenDays } from "../../core/availability";
import { addDays, isValidDate } from "../../core/time";
import { newState } from "../../agent/brain";
import { findContact, NAME_OK } from "../../agent/nlu";
import { say } from "../../agent/phrases";
import { CONCERNS } from "../../packs/concerns";
import { priceDv } from "../../packs/hindi";
import { hoursText } from "../../packs";
import { tick } from "../automations";
import { book, findOrCreatePatient, logBooked } from "../booking";
import { answerCall, endCall, getCall, missCall, openCall } from "../calls";
import { handleInbound, startGreeting } from "../conversation";
import { one, q } from "../db";
import { addMessage, convForPatient, convForVisitor, getConv, listMessages } from "../messaging";
import { sendConfirmation, sendMissedCall } from "../notices";
import { DEMO_MODE } from "../auth";
import { HttpError, none, op, type Op } from "../rpc";
import { voiceReady } from "../voice";
import { publicCases, publicReviews } from "./website";
import { isAfterHours, loadBusy, loadPatient, loadProviders, loadServices, logEvent, nowMs, nowWall, upcomingFor, type PatientRow, type Workspace } from "../workspace";

export interface PubCtx {
  ws: Workspace;
}
type O = Op<PubCtx>;
const visitor = z.string().regex(/^[A-Za-z0-9_-]{16,64}$/, "is not valid");
const id = z.string().min(1).max(60);

export async function publicClinic(ws: Workspace) {
  const now = nowWall(ws);
  const [services, providers, cases, reviews, busy] = await Promise.all([
    loadServices(ws.slug), loadProviders(ws.slug), publicCases(ws), publicReviews(ws), loadBusy(ws.slug, now.date, 6),
  ]);
  const c = ws.cfg;
  const { photo, upiId: _upi, gstin: _gst, gstPct: _pct, rxFooter: _rx, ...site } = c.site;
  const ids = new Set(services.filter((s) => s.active).map((s) => s.id));
  // the soonest a new patient could actually be seen
  const first = services.find((s) => s.active && (s.id === "consult" || s.id === "checkup")) ?? services[0];
  const firstDay = first ? nextOpenDays({ cfg: c, service: first, providers, busy, now }, now.date, 1, 6)[0] : undefined;
  const firstSlot = first && firstDay ? freeSlots({ cfg: c, service: first, providers, busy, date: firstDay, now })[0] : undefined;
  return {
    slug: ws.slug,
    clinicName: c.clinicName, shortName: c.shortName, tagline: c.tagline, agentName: c.agentName, phone: c.phone, address: c.address, city: c.city,
    brand: c.brand, locale: c.locale, currency: c.currency, hinglish: c.hinglish, messaging: c.messaging, offer: c.offer, vertical: c.vertical,
    hoursText: hoursText(c.hours), hours: c.hours, policy: c.cancellationPolicy, now, demo: DEMO_MODE, parking: c.parking, payment: c.paymentInfo,
    faqs: c.faqs.slice(0, 8).map((f) => ({ question: f.question, answer: f.answer, answerDv: f.answerDv ?? "" })),
    site: { ...site, doctorName: site.doctorName || providers[0]?.name || "", hasPhoto: Boolean(photo) },
    cases, reviews, concerns: CONCERNS[c.vertical].filter((x) => ids.has(x.serviceId)),
    nextFree: firstDay && firstSlot ? { date: firstDay, min: firstSlot.min } : null,
    openNow: !isAfterHours(ws, now), voice: voiceReady(),
    services: services.filter((s) => s.active).map(({ id: sid, name, category, durationMin, price, priceLabel, blurb, downtime, providerIds, dv }) => ({ id: sid, name, category, durationMin, price, priceLabel, priceDv: priceDv(priceLabel), blurb, downtime, providerIds, dv })),
    providers: providers.filter((p) => p.active).map(({ id: pid, name, short, title, color }) => ({ id: pid, name, short, title, color })),
  };
}

export type PublicClinic = Awaited<ReturnType<typeof publicClinic>>;

/** What the chat needs to draw the right helper: a name box, a number pad, or progress. */
async function chatView(ws: Workspace, convId: string) {
  const [conv, messages] = await Promise.all([getConv(ws.slug, convId), listMessages(ws.slug, convId, 80)]);
  const d = conv?.state.draft ?? {};
  const aiOn = (conv?.ai_on ?? true) && ws.cfg.aiEnabled;
  return {
    messages: strip(messages),
    aiOn,
    ask: aiOn ? conv?.state.ask ?? null : null,
    lang: conv?.state.lang ?? "en",
    steps: conv && conv.state.mode === "book" ? { service: Boolean(d.serviceId), date: Boolean(d.date), time: d.min !== undefined, name: Boolean(d.name), contact: Boolean(d.contact) } : null,
  };
}

const strip = (m: Awaited<ReturnType<typeof listMessages>>) =>
  m.filter((x) => x.author !== "system").map((x) => ({ id: x.id, author: x.author, body: x.body, quick: x.meta.quick ?? [], card: x.meta.card, staff: x.meta.staff, at: x.created_at }));

/* ---------------- website chat ---------------- */

const langIn = z.enum(["en", "hi", "dv"]).optional();
const viaIn = z.string().max(20).optional();

const chatLoad: O = op(z.object({ visitor, channel: z.enum(["web", "instagram"]).default("web"), lang: langIn, via: viaIn }), async ({ ws }: PubCtx, i) => {
  const conv = await convForVisitor(ws, i.visitor, i.channel, true, { lang: i.lang, via: i.via });
  if (!conv) return { messages: [], aiOn: true, ask: null, steps: null };
  const messages = await listMessages(ws.slug, conv.id, 80);
  if (messages.length === 0) {
    await startGreeting(ws, conv);
  }
  return chatView(ws, conv.id);
});

const chatSend: O = op(z.object({ visitor, channel: z.enum(["web", "instagram"]).default("web"), text: z.string().trim().min(1).max(1000), lang: langIn, via: viaIn }), async ({ ws }: PubCtx, i) => {
  const conv = await convForVisitor(ws, i.visitor, i.channel, true, { lang: i.lang, via: i.via });
  if (!conv) throw new HttpError(500, "Could not open the chat.");
  await handleInbound(ws, conv, i.text);
  return chatView(ws, conv.id);
});

/* ---------------- online booking form ---------------- */

const days: O = op(z.object({ serviceId: id }), async ({ ws }: PubCtx, i) => {
  const now = nowWall(ws);
  const [services, providers, busy] = await Promise.all([loadServices(ws.slug), loadProviders(ws.slug), loadBusy(ws.slug, now.date, 21)]);
  const service = services.find((s) => s.id === i.serviceId && s.active);
  if (!service) throw new HttpError(404, "That treatment isn't offered any more.");
  const open = nextOpenDays({ cfg: ws.cfg, service, providers, busy, now }, now.date, 12, 20);
  return open.map((d) => ({ date: d, slots: freeSlots({ cfg: ws.cfg, service, providers, busy, date: d, now }) }));
});

const bookOnline: O = op(
  z.object({
    serviceId: id, providerId: id, date: z.string().refine(isValidDate, "is not a date"), min: z.number().int().min(0).max(1439),
    name: z.string().trim().min(2, "needs at least 2 letters").max(60).regex(NAME_OK, "can only use letters"), contact: z.string().trim().min(5).max(80), via: viaIn,
  }),
  async ({ ws }: PubCtx, i) => {
    const contact = findContact(i.contact, "contact").value;
    if (!contact) throw new HttpError(400, "Please enter a full mobile number or email.");
    if (i.date > addDays(nowWall(ws).date, 45)) throw new HttpError(400, "We can book up to 45 days ahead.");
    const [services, providers] = await Promise.all([loadServices(ws.slug), loadProviders(ws.slug)]);
    const service = services.find((s) => s.id === i.serviceId && s.active);
    if (!service) throw new HttpError(404, "That treatment isn't offered any more.");
    const patient = await findOrCreatePatient(ws, { name: i.name, contact, source: "web", interest: service.id });
    const held = await upcomingFor(ws, patient.id);
    if (held.length >= 3) throw new HttpError(409, "You already have three visits booked. Please call us to add another.");
    const row = await book(ws, providers, { patient, service, providerId: i.providerId, date: i.date, min: i.min, source: "online", channel: "web", byAria: true, via: i.via });
    await logBooked(ws, row, patient, service);
    await sendConfirmation(ws, row, patient, service, providers.find((p) => p.id === row.provider_id));
    return { code: row.code, token: row.token };
  }
);

/* ---------------- talking to Aria on the website ---------------- */

/** A voice call from the browser. Kept apart from the chat, and never treated as a proven number. */
const callKey = (v: string) => `${v.slice(0, 58)}-call`;

const webCall: O = op(z.object({ visitor, lang: z.enum(["en", "dv"]).default("en"), via: viaIn }), async ({ ws }: PubCtx, i) => {
  const lang = ws.cfg.hinglish ? i.lang : "en";
  const conv = await convForVisitor(ws, callKey(i.visitor), "phone", true, { lang, via: "call" });
  if (!conv) throw new HttpError(500, "Could not open the call.");
  const callId = await openCall(ws, { direction: "in", purpose: "enquiry", via: "web", status: "active", convId: conv.id, patientId: conv.patient_id });
  await q("UPDATE conversations SET state = $3::jsonb, ai_on = TRUE WHERE ws = $1 AND id = $2", [ws.slug, conv.id, JSON.stringify(newState(lang))]);
  await addMessage(ws, conv.id, "aria", say(lang, "callGreeting", { clinic: ws.cfg.shortName, agent: ws.cfg.agentName }));
  const view = await chatView(ws, conv.id);
  return { callId, ...view, messages: view.messages.slice(-1) };
});

const webCallSay: O = op(z.object({ visitor, callId: id, text: z.string().trim().min(1).max(500) }), async ({ ws }: PubCtx, i) => {
  const conv = await convForVisitor(ws, callKey(i.visitor), "phone", false);
  const call = await getCall(ws.slug, i.callId);
  if (!conv || !call || call.conv_id !== conv.id || call.status !== "active") throw new HttpError(409, "The call has ended.");
  const before = (await listMessages(ws.slug, conv.id)).length;
  await handleInbound(ws, conv, i.text);
  const after = await listMessages(ws.slug, conv.id);
  const fresh = await getConv(ws.slug, conv.id);
  if (fresh?.patient_id) await q("UPDATE calls SET patient_id = $3 WHERE ws = $1 AND id = $2", [ws.slug, call.id, fresh.patient_id]);
  return { ...(await chatView(ws, conv.id)), messages: strip(after.slice(before)) };
});

const webCallEnd: O = op(z.object({ visitor, callId: id }), async ({ ws }: PubCtx, i) => {
  const conv = await convForVisitor(ws, callKey(i.visitor), "phone", false);
  const call = await getCall(ws.slug, i.callId);
  if (!conv || !call || call.conv_id !== conv.id) return { outcome: "" };
  return { outcome: await endCall(ws, call) };
});

/* ---------------- waiting room ---------------- */

/** Tokens only: no names on a public screen. */
export async function publicQueue(ws: Workspace) {
  const now = nowWall(ws);
  const rows = await q<{ token_no: number; provider_id: string; room_at: number; checkin_at: number }>(
    "SELECT token_no, provider_id, room_at, checkin_at FROM appointments WHERE ws = $1 AND day = $2 AND status = 'arrived' AND token_no IS NOT NULL ORDER BY token_no", [ws.slug, now.date]
  );
  const providers = await loadProviders(ws.slug);
  return providers.map((p) => ({
    id: p.id, name: p.short, color: p.color,
    now: rows.filter((r) => r.provider_id === p.id && r.room_at > 0).map((r) => r.token_no).slice(-1)[0] ?? null,
    waiting: rows.filter((r) => r.provider_id === p.id && r.room_at === 0).map((r) => r.token_no),
  }));
}

const queueBoard: O = op(none, async ({ ws }: PubCtx) => ({ clinic: ws.cfg.clinicName, brand: ws.cfg.brand, hinglish: ws.cfg.hinglish, now: nowWall(ws), rooms: await publicQueue(ws) }));

/* ---------------- the patient's phone (demo only) ---------------- */

function demoOnly() {
  if (!DEMO_MODE) throw new HttpError(403, "The phone simulator is off.");
}

/** Seeded people have impossible numbers; anyone else is shown only briefly, and never in full. */
const SAMPLE_PHONE = "^(\\(555\\)|\\+91 00000)";
const FRESH_MS = 3 * 3_600_000;
const masked = (phone: string) => phone.replace(/\d(?=(?:\D*\d){2})/g, "•");
const visible = (p: PatientRow, ws: Workspace) => new RegExp(SAMPLE_PHONE).test(p.phone) || Number(p.created_at) > nowMs(ws) - FRESH_MS;

const phonePeople: O = op(none, async ({ ws }: PubCtx) => {
  demoOnly();
  const rows = await q<{ phone: string }>(
    `SELECT p.id, p.name, p.phone, c.last_at, m.body AS last_body, m.author AS last_author
     FROM patients p LEFT JOIN conversations c ON c.ws = p.ws AND c.patient_id = p.id AND c.channel = $2
     LEFT JOIN LATERAL (SELECT body, author FROM messages m WHERE m.ws = c.ws AND m.conv_id = c.id ORDER BY m.id DESC LIMIT 1) m ON TRUE
     WHERE p.ws = $1 AND p.phone <> '' AND (p.phone ~ $3 OR p.created_at > $4) ORDER BY c.last_at DESC NULLS LAST, p.created_at DESC LIMIT 40`,
    [ws.slug, ws.cfg.messaging, SAMPLE_PHONE, nowMs(ws) - FRESH_MS]
  );
  return rows.map((r) => (new RegExp(SAMPLE_PHONE).test(r.phone) ? r : { ...r, phone: masked(r.phone) }));
});

const phoneThread: O = op(z.object({ patientId: id, channel: z.enum(["text", "phone"]).default("text") }), async ({ ws }: PubCtx, i) => {
  demoOnly();
  await tick(ws);
  const p = await loadPatient(ws.slug, i.patientId);
  if (!p || !visible(p, ws)) throw new HttpError(404, "That person is gone.");
  const channel = i.channel === "phone" ? "phone" : ws.cfg.messaging;
  const ringing = await one<{ id: string }>("SELECT id FROM calls WHERE ws = $1 AND patient_id = $2 AND direction = 'out' AND status = 'ringing' AND ring_until > $3 ORDER BY started_at DESC LIMIT 1", [ws.slug, p.id, Date.now()]);
  const conv = await one<{ id: string; ai_on: boolean }>("SELECT id, ai_on FROM conversations WHERE ws = $1 AND patient_id = $2 AND channel = $3 ORDER BY last_at DESC LIMIT 1", [ws.slug, p.id, channel]);
  const appts = await q(
    "SELECT code, service_id, day, start_min, status FROM appointments WHERE ws = $1 AND patient_id = $2 AND day >= $3 AND status IN ('booked','confirmed') ORDER BY day, start_min LIMIT 3",
    [ws.slug, p.id, nowWall(ws).date]
  );
  return { patient: { id: p.id, name: p.name, phone: new RegExp(SAMPLE_PHONE).test(p.phone) ? p.phone : masked(p.phone), optedOut: p.opted_out }, messages: conv ? strip(await listMessages(ws.slug, conv.id, 80)) : [], aiOn: conv?.ai_on ?? true, appts, ringing: ringing?.id ?? null };
});

const phoneSend: O = op(z.object({ patientId: id, text: z.string().trim().min(1).max(1000), channel: z.enum(["text", "phone"]).default("text") }), async ({ ws }: PubCtx, i) => {
  demoOnly();
  const p = await loadPatient(ws.slug, i.patientId);
  if (!p) throw new HttpError(404, "That person is gone.");
  const conv = await convForPatient(ws, p.id, i.channel === "phone" ? "phone" : ws.cfg.messaging);
  await handleInbound(ws, conv, i.text);
  return { messages: strip(await listMessages(ws.slug, conv.id, 80)) };
});

/** The patient rings the clinic, or picks up Aria's call: her opening line. */
const phoneCall: O = op(z.object({ patientId: id, callId: id.optional() }), async ({ ws }: PubCtx, i) => {
  demoOnly();
  const p = await loadPatient(ws.slug, i.patientId);
  if (!p) throw new HttpError(404, "That person is gone.");
  const callId = i.callId ?? (await openCall(ws, { direction: "in", purpose: "enquiry", via: "demo", status: "ringing", patientId: p.id }));
  const call = await getCall(ws.slug, callId);
  if (!call || call.patient_id !== p.id || call.status !== "ringing") throw new HttpError(409, "That call has already ended.");
  const conv = await answerCall(ws, call);
  if (!conv) throw new HttpError(500, "The call didn't connect.");
  return { callId, messages: strip(await listMessages(ws.slug, conv.id, 1)) };
});

const phoneSay: O = op(z.object({ patientId: id, callId: id, text: z.string().trim().min(1).max(500) }), async ({ ws }: PubCtx, i) => {
  demoOnly();
  const call = await getCall(ws.slug, i.callId);
  if (!call || call.patient_id !== i.patientId || call.status !== "active" || !call.conv_id) throw new HttpError(409, "The call has ended.");
  const conv = await getConv(ws.slug, call.conv_id);
  if (!conv) throw new HttpError(404, "The call has ended.");
  const before = (await listMessages(ws.slug, conv.id)).length;
  await handleInbound(ws, conv, i.text);
  return { messages: strip((await listMessages(ws.slug, conv.id)).slice(before)) };
});

const phoneHangup: O = op(z.object({ patientId: id, callId: id }), async ({ ws }: PubCtx, i) => {
  demoOnly();
  const call = await getCall(ws.slug, i.callId);
  if (!call || call.patient_id !== i.patientId) return { outcome: "" };
  return { outcome: call.status === "ringing" ? (await missCall(ws, call), "No answer") : await endCall(ws, call) };
});

/** The clinic's line rings out and nobody answers. */
const missedCall: O = op(z.object({ patientId: id.optional() }), async ({ ws }: PubCtx, i) => {
  demoOnly();
  let p: PatientRow | null = i.patientId ? await loadPatient(ws.slug, i.patientId) : null;
  if (!p) {
    const n = String(Date.now()).slice(-4);
    p = await findOrCreatePatient(ws, { name: `Caller ${n}`, contact: ws.cfg.region === "us" ? `(555) 019-${n}` : `+91 00000 9${n}`, source: "phone" });
  }
  const sent = ws.cfg.automations.missedCall && ws.cfg.aiEnabled ? await sendMissedCall(ws, p) : false;
  await logEvent(ws, "missed", sent ? `Missed call from ${p.name}, answered by text` : `Missed call from ${p.name}`, { meta: { patientId: p.id } });
  return { patientId: p.id, sent, at: nowMs(ws) };
});

export const publicOps: Record<string, O> = {
  clinic: op(none, ({ ws }: PubCtx) => publicClinic(ws)),
  chatLoad, chatSend, days, book: bookOnline, webCall, webCallSay, webCallEnd, queueBoard, phonePeople, phoneThread, phoneSend, phoneCall, phoneSay, phoneHangup, missedCall,
};
