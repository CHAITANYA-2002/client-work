import "server-only";
import { z } from "zod";
import { freeSlots, nextOpenDays } from "../../core/availability";
import { addDays, isValidDate } from "../../core/time";
import { findContact, NAME_OK } from "../../agent/nlu";
import { hoursText } from "../../packs";
import { tick } from "../automations";
import { book, findOrCreatePatient, logBooked } from "../booking";
import { handleInbound, startGreeting } from "../conversation";
import { one, q } from "../db";
import { convForPatient, convForVisitor, listMessages } from "../messaging";
import { sendConfirmation, sendMissedCall } from "../notices";
import { DEMO_MODE } from "../auth";
import { HttpError, none, op, type Op } from "../rpc";
import { loadBusy, loadPatient, loadProviders, loadServices, logEvent, nowMs, nowWall, upcomingFor, type PatientRow, type Workspace } from "../workspace";

export interface PubCtx {
  ws: Workspace;
}
type O = Op<PubCtx>;
const visitor = z.string().regex(/^[A-Za-z0-9_-]{16,64}$/, "is not valid");
const id = z.string().min(1).max(60);

export async function publicClinic(ws: Workspace) {
  const [services, providers] = await Promise.all([loadServices(ws.slug), loadProviders(ws.slug)]);
  const c = ws.cfg;
  return {
    slug: ws.slug,
    clinicName: c.clinicName, shortName: c.shortName, tagline: c.tagline, agentName: c.agentName, phone: c.phone, address: c.address, city: c.city,
    brand: c.brand, locale: c.locale, currency: c.currency, hinglish: c.hinglish, messaging: c.messaging, offer: c.offer, vertical: c.vertical,
    hoursText: hoursText(c.hours), policy: c.cancellationPolicy, now: nowWall(ws), demo: DEMO_MODE, faqs: c.faqs.slice(0, 8).map((f) => ({ question: f.question, answer: f.answer })),
    services: services.filter((s) => s.active).map(({ id: sid, name, category, durationMin, price, priceLabel, blurb, downtime, providerIds }) => ({ id: sid, name, category, durationMin, price, priceLabel, blurb, downtime, providerIds })),
    providers: providers.filter((p) => p.active).map(({ id: pid, name, short, title, color }) => ({ id: pid, name, short, title, color })),
  };
}

export type PublicClinic = Awaited<ReturnType<typeof publicClinic>>;

const strip = (m: Awaited<ReturnType<typeof listMessages>>) =>
  m.filter((x) => x.author !== "system").map((x) => ({ id: x.id, author: x.author, body: x.body, quick: x.meta.quick ?? [], card: x.meta.card, staff: x.meta.staff, at: x.created_at }));

/* ---------------- website chat ---------------- */

const chatLoad: O = op(z.object({ visitor, channel: z.enum(["web", "instagram"]).default("web") }), async ({ ws }: PubCtx, i) => {
  const conv = await convForVisitor(ws, i.visitor, i.channel, true);
  if (!conv) return { messages: [], aiOn: true };
  const messages = await listMessages(ws.slug, conv.id, 80);
  if (messages.length === 0) {
    await startGreeting(ws, conv);
    return { messages: strip(await listMessages(ws.slug, conv.id, 80)), aiOn: true };
  }
  return { messages: strip(messages), aiOn: conv.ai_on };
});

const chatSend: O = op(z.object({ visitor, channel: z.enum(["web", "instagram"]).default("web"), text: z.string().trim().min(1).max(1000) }), async ({ ws }: PubCtx, i) => {
  const conv = await convForVisitor(ws, i.visitor, i.channel, true);
  if (!conv) throw new HttpError(500, "Could not open the chat.");
  await handleInbound(ws, conv, i.text);
  return { messages: strip(await listMessages(ws.slug, conv.id, 80)) };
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
    name: z.string().trim().min(2, "needs at least 2 letters").max(60).regex(NAME_OK, "can only use letters"), contact: z.string().trim().min(5).max(80),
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
    const row = await book(ws, providers, { patient, service, providerId: i.providerId, date: i.date, min: i.min, source: "online", channel: "web", byAria: true });
    await logBooked(ws, row, patient, service);
    await sendConfirmation(ws, row, patient, service, providers.find((p) => p.id === row.provider_id));
    return { code: row.code, token: row.token };
  }
);

/* ---------------- the patient's phone (demo only) ---------------- */

function demoOnly() {
  if (!DEMO_MODE) throw new HttpError(403, "The phone simulator is off.");
}

const phonePeople: O = op(none, async ({ ws }: PubCtx) => {
  demoOnly();
  return q(
    `SELECT p.id, p.name, p.phone, c.last_at, m.body AS last_body, m.author AS last_author
     FROM patients p LEFT JOIN conversations c ON c.ws = p.ws AND c.patient_id = p.id AND c.channel = $2
     LEFT JOIN LATERAL (SELECT body, author FROM messages m WHERE m.ws = c.ws AND m.conv_id = c.id ORDER BY m.id DESC LIMIT 1) m ON TRUE
     WHERE p.ws = $1 AND p.phone <> '' ORDER BY c.last_at DESC NULLS LAST, p.created_at DESC LIMIT 40`,
    [ws.slug, ws.cfg.messaging]
  );
});

const phoneThread: O = op(z.object({ patientId: id, channel: z.enum(["text", "phone"]).default("text") }), async ({ ws }: PubCtx, i) => {
  demoOnly();
  await tick(ws);
  const p = await loadPatient(ws.slug, i.patientId);
  if (!p) throw new HttpError(404, "That person is gone.");
  const channel = i.channel === "phone" ? "phone" : ws.cfg.messaging;
  const conv = await one<{ id: string; ai_on: boolean }>("SELECT id, ai_on FROM conversations WHERE ws = $1 AND patient_id = $2 AND channel = $3 ORDER BY last_at DESC LIMIT 1", [ws.slug, p.id, channel]);
  const appts = await q(
    "SELECT code, token, service_id, day, start_min, status FROM appointments WHERE ws = $1 AND patient_id = $2 AND day >= $3 AND status IN ('booked','confirmed') ORDER BY day, start_min LIMIT 3",
    [ws.slug, p.id, nowWall(ws).date]
  );
  return { patient: { id: p.id, name: p.name, phone: p.phone, optedOut: p.opted_out }, messages: conv ? strip(await listMessages(ws.slug, conv.id, 80)) : [], aiOn: conv?.ai_on ?? true, appts };
});

const phoneSend: O = op(z.object({ patientId: id, text: z.string().trim().min(1).max(1000), channel: z.enum(["text", "phone"]).default("text") }), async ({ ws }: PubCtx, i) => {
  demoOnly();
  const p = await loadPatient(ws.slug, i.patientId);
  if (!p) throw new HttpError(404, "That person is gone.");
  const conv = await convForPatient(ws, p.id, i.channel === "phone" ? "phone" : ws.cfg.messaging);
  await handleInbound(ws, conv, i.text);
  return { messages: strip(await listMessages(ws.slug, conv.id, 80)) };
});

/** Start a voice call: Aria's opening line. */
const phoneCall: O = op(z.object({ patientId: id }), async ({ ws }: PubCtx, i) => {
  demoOnly();
  const p = await loadPatient(ws.slug, i.patientId);
  if (!p) throw new HttpError(404, "That person is gone.");
  const conv = await convForPatient(ws, p.id, "phone");
  await startGreeting(ws, conv);
  return { messages: strip(await listMessages(ws.slug, conv.id, 80)) };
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
  chatLoad, chatSend, days, book: bookOnline, phonePeople, phoneThread, phoneSend, phoneCall, missedCall,
};
