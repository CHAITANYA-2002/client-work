import "server-only";
import { findCode } from "../agent/nlu";
import { greeting, respond, slotLost, type BrainCtx } from "../agent/brain";
import { say } from "../agent/phrases";
import { absMin, fmtMin, fmtWhen } from "../core/time";
import type { Action, AgentReply, AgentState, ApptSource, Draft, Provider, Service } from "../core/types";
import { book, BookingError, findOrCreatePatient, getAppt, logBooked, markSaved, nameIfUnknown, reschedule, setStatus } from "./booking";
import { one, q } from "./db";
import { newId } from "./ids";
import { addMessage, claimConv, releaseConv, type ConvRow } from "./messaging";
import { sendConfirmation } from "./notices";
import { declineOffer, getOffer, markFilled, offerIsOpen, openOffer, type OfferRow } from "./offers";
import {
  loadBusy, loadPatient, loadProviders, loadServices, logEvent, nowMs, nowWall, toLite, toPatient, upcomingFor,
  type ApptRow, type PatientRow, type Workspace,
} from "./workspace";

/** Channels where the number itself proves who is writing. */
const VERIFIED = new Set(["sms", "whatsapp", "phone"]);
const isVerified = (conv: ConvRow): boolean => VERIFIED.has(conv.channel) && !conv.visitor;

export async function buildCtx(ws: Workspace, conv: ConvRow, text: string): Promise<BrainCtx> {
  const now = nowWall(ws);
  const verified = isVerified(conv) && conv.patient_id;
  const code = findCode(text);
  const [services, providers, busy, patient, coded, offer] = await Promise.all([
    loadServices(ws.slug),
    loadProviders(ws.slug),
    loadBusy(ws.slug, now.date),
    verified ? loadPatient(ws.slug, conv.patient_id as string) : Promise.resolve(null),
    lookupCode(ws, code ?? null, conv.state.apptId),
    conv.state.offerId ? getOffer(ws.slug, conv.state.offerId) : Promise.resolve(null),
  ]);
  const upcoming = patient ? (await upcomingFor(ws, patient.id)).map(toLite) : [];
  return {
    cfg: ws.cfg,
    services,
    providers,
    now,
    busy,
    channel: conv.channel,
    patient: patient ? toPatient(patient) : undefined,
    upcoming,
    byCode: coded ? toLite(coded) : undefined,
    offer: offer
      ? { id: offer.id, serviceId: offer.service_id, providerId: offer.provider_id, date: offer.day, min: offer.start_min, open: await offerIsOpen(ws, offer) }
      : undefined,
  };
}

/** A booking unlocked by its code, or one unlocked earlier in this conversation. */
async function lookupCode(ws: Workspace, code: string | null, apptId?: string): Promise<ApptRow | null> {
  const row = code
    ? await one<ApptRow>("SELECT * FROM appointments WHERE ws = $1 AND code = $2", [ws.slug, code])
    : apptId
      ? await getAppt(ws.slug, apptId)
      : null;
  if (!row || !["booked", "confirmed"].includes(row.status)) return null;
  return absMin({ date: row.day, min: row.start_min }) > absMin(nowWall(ws)) - 30 ? row : null;
}

interface Outcome {
  messages: string[];
  quick: string[];
  state: AgentState;
  patientId: string | null;
  status: ConvRow["status"];
  reason: string;
  urgent: boolean;
  card?: Record<string, string>;
}

interface Env {
  ws: Workspace;
  conv: ConvRow;
  ctx: BrainCtx;
  text: string;
}

function fill(messages: string[], vars: Record<string, string>): string[] {
  return messages.map((m) => m.replace(/\{(code|link)\}/g, (_, k: string) => vars[k] ?? ""));
}

export function manageLink(ws: Workspace, token: string): string {
  return `${ws.origin ?? ""}/m/${token}`;
}

async function patientFor(env: Env, name: string, contact: string, interest?: string): Promise<PatientRow> {
  if (env.ctx.patient) {
    const row = await loadPatient(env.ws.slug, env.ctx.patient.id);
    if (row) return nameIfUnknown(env.ws, row, name);
  }
  return findOrCreatePatient(env.ws, { name, contact, source: env.conv.channel, interest });
}

function card(ws: Workspace, a: ApptRow, service: Service, provider?: Provider): Record<string, string> {
  return {
    treatment: service.name,
    when: fmtWhen(a.day, a.start_min, nowWall(ws).date, ws.cfg.locale),
    with: provider?.name ?? "",
    code: a.code,
    link: manageLink(ws, a.token),
  };
}

/** Booked, unless a person still has to look at something in here. */
const settled = (out: Outcome): ConvRow["status"] => (out.status === "needs_human" ? "needs_human" : "booked");

const svc = (ctx: BrainCtx, id: string) => ctx.services.find((s) => s.id === id) as Service;
const prov = (ctx: BrainCtx, id: string) => ctx.providers.find((p) => p.id === id);

async function lost(env: Env, out: Outcome, draft: Draft, base: Partial<AgentState>): Promise<Outcome> {
  const fresh = await buildCtx(env.ws, env.conv, "");
  const r: AgentReply = slotLost(fresh, { ...out.state, ...base }, draft);
  return { ...out, messages: r.messages, quick: r.quick, state: r.state };
}

/** One number, two people: keep the name they gave where the desk will see it. */
function forSomeoneElse(patient: PatientRow, name: string): string {
  const first = (s: string) => s.trim().split(/\s+/)[0].toLowerCase();
  return name && first(name) !== first(patient.name) ? `For ${name}` : "";
}

async function doBook(env: Env, out: Outcome, a: Extract<Action, { type: "book" }>): Promise<Outcome> {
  const { ws, ctx, conv } = env;
  const service = svc(ctx, a.serviceId);
  const source: ApptSource = conv.state.source ?? "chat";
  const price = source === "winback" ? Math.round(service.price * (1 - ws.cfg.offerPct / 100)) : service.price;
  const patient = await patientFor(env, a.name, a.contact, a.serviceId);
  try {
    const row = await book(ws, ctx.providers, {
      patient, service, providerId: a.providerId, date: a.date, min: a.min, source, channel: conv.channel, byAria: true, price, note: forSomeoneElse(patient, a.name), via: conv.channel === "phone" ? "call" : conv.via,
    });
    await logBooked(ws, row, patient, service);
    // the booking code should also be in their messages, whichever way they talked to us
    if (!isVerified(conv) || conv.channel === "phone") await sendConfirmation(ws, row, patient, service, prov(ctx, row.provider_id));
    await q("UPDATE waitlist SET status = 'booked' WHERE ws = $1 AND patient_id = $2 AND service_id = $3 AND status = 'waiting'", [ws.slug, patient.id, service.id]);
    return {
      ...out,
      messages: fill(out.messages, { code: row.code, link: manageLink(ws, row.token) }),
      state: { ...out.state, source: undefined },
      patientId: patient.id,
      status: settled(out),
      card: card(ws, row, service, prov(ctx, row.provider_id)),
    };
  } catch (e) {
    if (!(e instanceof BookingError)) throw e;
    return lost(env, out, { serviceId: a.serviceId, date: a.date, name: a.name, contact: a.contact }, { mode: "book" });
  }
}

async function doReschedule(env: Env, out: Outcome, a: Extract<Action, { type: "reschedule" }>): Promise<Outcome> {
  const { ws, ctx, conv } = env;
  const before = await getAppt(ws.slug, a.apptId);
  if (!before) return out;
  const service = svc(ctx, before.service_id);
  try {
    const row = await reschedule(ws, ctx.providers, service, a.apptId, a);
    const patient = await loadPatient(ws.slug, row.patient_id);
    // answering a reminder by moving is a visit that would likely have been missed
    if (conv.campaign === "reminder") await markSaved(ws, row.id);
    await logEvent(ws, "moved", `${patient?.name ?? "Patient"} moved ${service.name} to ${fmtWhen(row.day, row.start_min, nowWall(ws).date, ws.cfg.locale)}`, {
      amount: row.price, meta: { apptId: row.id },
    });
    await openOffer(ws, { ...before });
    return { ...out, patientId: out.patientId ?? row.patient_id, status: settled(out), card: card(ws, row, service, prov(ctx, row.provider_id)) };
  } catch (e) {
    if (!(e instanceof BookingError)) throw e;
    if (e.reason === "gone") return { ...out, messages: [say(out.state.lang, "noUpcoming")], quick: [] };
    return lost(env, out, { serviceId: before.service_id, date: a.date }, { mode: "reschedule", apptId: a.apptId });
  }
}

async function doCancel(env: Env, out: Outcome, apptId: string): Promise<Outcome> {
  const { ws, ctx } = env;
  try {
    const row = await setStatus(ws, apptId, "cancelled");
    const patient = await loadPatient(ws.slug, row.patient_id);
    await logEvent(ws, "cancelled", `${patient?.name ?? "Patient"} cancelled ${svc(ctx, row.service_id).name}`, { amount: row.price, meta: { apptId } });
    await openOffer(ws, row);
    return { ...out, status: out.status === "needs_human" ? out.status : "open" };
  } catch (e) {
    if (!(e instanceof BookingError)) throw e;
    return { ...out, messages: [say(out.state.lang, "noUpcoming")], quick: [] };
  }
}

async function doOffer(env: Env, out: Outcome, a: Extract<Action, { type: "offer" }>): Promise<Outcome> {
  const { ws, ctx, conv } = env;
  const patientId = ctx.patient?.id ?? "";
  if (!a.accept) {
    await declineOffer(ws, a.offerId, patientId);
    return out;
  }
  const offer: OfferRow | null = await getOffer(ws.slug, a.offerId);
  const patient = patientId ? await loadPatient(ws.slug, patientId) : null;
  if (!offer || !patient) return out;
  const service = svc(ctx, offer.service_id);
  try {
    const row = await book(ws, ctx.providers, {
      patient, service, providerId: offer.provider_id, date: offer.day, min: offer.start_min,
      source: "cancellation_fill", channel: conv.channel, byAria: true, price: offer.price || service.price,
    });
    await markFilled(ws, offer, row.id, patient.id);
    await logBooked(ws, row, patient, service);
    return {
      ...out,
      messages: fill(out.messages, { code: row.code, link: manageLink(ws, row.token) }),
      state: { ...out.state, source: undefined },
      status: settled(out),
      card: card(ws, row, service, prov(ctx, row.provider_id)),
    };
  } catch (e) {
    if (!(e instanceof BookingError)) throw e;
    return { ...out, messages: [say(out.state.lang, "offerGone")], quick: [] };
  }
}

async function doWaitlist(env: Env, out: Outcome, a: Extract<Action, { type: "waitlist" }>): Promise<Outcome> {
  const { ws, ctx } = env;
  const patient = await patientFor(env, a.name ?? "Guest", a.contact ?? "", a.serviceId);
  const dup = await one("SELECT id FROM waitlist WHERE ws = $1 AND patient_id = $2 AND service_id = $3 AND status IN ('waiting','offered')", [ws.slug, patient.id, a.serviceId]);
  if (!dup) {
    await q("INSERT INTO waitlist (id, ws, patient_id, service_id, day, created_at) VALUES ($1,$2,$3,$4,$5,$6)", [
      newId("wl"), ws.slug, patient.id, a.serviceId, a.date ?? null, nowMs(ws),
    ]);
    await logEvent(ws, "waitlist", `${patient.name} joined the waitlist for ${svc(ctx, a.serviceId).name}`);
  }
  return { ...out, patientId: patient.id };
}

async function perform(env: Env, out: Outcome, a: Action): Promise<Outcome> {
  const { ws, ctx } = env;
  switch (a.type) {
    case "book": return doBook(env, out, a);
    case "reschedule": return doReschedule(env, out, a);
    case "cancel": return doCancel(env, out, a.apptId);
    case "offer": return doOffer(env, out, a);
    case "waitlist": return doWaitlist(env, out, a);
    case "confirm": {
      const cur = await getAppt(ws.slug, a.apptId);
      if (cur?.status === "booked") {
        await setStatus(ws, a.apptId, "confirmed");
        const p = await loadPatient(ws.slug, cur.patient_id);
        await logEvent(ws, "confirmed", `${p?.name ?? "Patient"} confirmed ${svc(ctx, cur.service_id).name} at ${fmtMin(cur.start_min)}`, { meta: { apptId: cur.id } });
      }
      return { ...out, status: settled(out) };
    }
    case "late": {
      const cur = await getAppt(ws.slug, a.apptId);
      const p = cur ? await loadPatient(ws.slug, cur.patient_id) : null;
      await q("UPDATE appointments SET note = $3 WHERE ws = $1 AND id = $2", [ws.slug, a.apptId, `Running late: "${a.text.slice(0, 120)}"`]);
      await logEvent(ws, "late", `${p?.name ?? "Patient"} is running late`, { meta: { apptId: a.apptId } });
      return out;
    }
    case "handoff": {
      await logEvent(ws, a.urgent ? "urgent" : "handoff", `${a.reason}: “${env.text.slice(0, 90)}”`, { meta: { convId: env.conv.id } });
      return { ...out, status: "needs_human", reason: a.reason, urgent: out.urgent || a.urgent };
    }
    case "identify": {
      if (!a.contact) return out;
      const p = await findOrCreatePatient(ws, { name: a.name ?? "Website visitor", contact: a.contact, source: env.conv.channel });
      return { ...out, patientId: p.id };
    }
    case "optout":
    case "optin": {
      // only a message from the person's own number may change their consent
      const id = ctx.patient?.id;
      if (id) await q("UPDATE patients SET opted_out = $3 WHERE ws = $1 AND id = $2", [ws.slug, id, a.type === "optout"]);
      return out;
    }
    case "rating": {
      const id = ctx.patient?.id;
      if (id) {
        await q(
          `UPDATE appointments SET rating = $3 WHERE ws = $1 AND id = (
             SELECT id FROM appointments WHERE ws = $1 AND patient_id = $2 AND status = 'completed' ORDER BY day DESC, start_min DESC LIMIT 1)`,
          [ws.slug, id, a.score]
        );
      }
      await logEvent(ws, "rating", `${ctx.patient?.name ?? "Patient"} rated their visit ${a.score}/5`);
      return out;
    }
    case "unanswered":
      await q("INSERT INTO unanswered (ws, body, created_at) VALUES ($1,$2,$3)", [ws.slug, a.text.slice(0, 300), nowMs(ws)]);
      return out;
  }
}

/** A message from a patient: store it, let Aria answer, carry out what she decided. */
export async function handleInbound(ws: Workspace, convIn: ConvRow, textRaw: string): Promise<void> {
  const text = textRaw.trim().slice(0, 1000);
  if (!text) return;
  const conv = await claimConv(ws.slug, convIn.id);
  if (!conv) return;
  try {
    await answer(ws, conv, text);
  } finally {
    await releaseConv(ws.slug, conv.id);
  }
}

async function answer(ws: Workspace, conv: ConvRow, text: string): Promise<void> {
  await addMessage(ws, conv.id, "patient", text);
  if (!conv.ai_on || !ws.cfg.aiEnabled) {
    await q("UPDATE conversations SET unread = unread + 1, status = 'needs_human', reason = CASE WHEN reason = '' THEN 'Waiting for a reply' ELSE reason END WHERE ws = $1 AND id = $2", [ws.slug, conv.id]);
    return;
  }
  const ctx = await buildCtx(ws, conv, text);
  const reply = respond(ctx, conv.state, text);
  const env: Env = { ws, conv, ctx, text };
  let out: Outcome = {
    messages: reply.messages,
    quick: reply.quick,
    state: reply.state,
    patientId: conv.patient_id,
    status: conv.status === "closed" ? "open" : conv.status,
    reason: conv.reason,
    urgent: conv.urgent,
  };
  for (const action of reply.actions) out = await perform(env, out, action);

  for (let i = 0; i < out.messages.length; i++) {
    const isLast = i === out.messages.length - 1;
    await addMessage(ws, conv.id, "aria", out.messages[i], {
      ...(isLast ? { quick: out.quick } : {}),
      ...(i === 0 ? { trace: reply.trace } : {}),
      ...(isLast && out.card ? { card: out.card } : {}),
    });
  }
  await q(
    `UPDATE conversations SET state = $3::jsonb, patient_id = $4, status = $5, reason = $6, urgent = $7,
       unread = unread + $8 WHERE ws = $1 AND id = $2`,
    [ws.slug, conv.id, JSON.stringify(out.state), out.patientId, out.status, out.status === "needs_human" ? out.reason : "", out.urgent && out.status === "needs_human", out.status === "needs_human" ? 1 : 0]
  );
}

/** First message shown when a chat opens. */
export async function startGreeting(ws: Workspace, conv: ConvRow): Promise<void> {
  const ctx = await buildCtx(ws, conv, "");
  const g = greeting(ctx, conv.state.lang ?? "en");
  for (const m of g.messages) await addMessage(ws, conv.id, "aria", m, { quick: g.quick });
}
