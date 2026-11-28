import "server-only";
import { say } from "../agent/phrases";
import { newState } from "../agent/brain";
import { absMin, addDays, fmtWhen } from "../core/time";
import type { AgentState, Lang } from "../core/types";
import { one, q } from "./db";
import { newId } from "./ids";
import { addMessage, convForPatient, listMessages, type ConvRow } from "./messaging";
import { sendCallTried } from "./notices";
import { canDial, placeCall } from "./voice";
import { getAppt } from "./booking";
import { loadPatient, loadProviders, loadServices, logEvent, nowMs, nowWall, type ApptRow, type PatientRow, type Workspace } from "./workspace";

export type CallStatus = "ringing" | "active" | "completed" | "missed";

export interface CallRow {
  id: string;
  patient_id: string | null;
  conv_id: string | null;
  appt_id: string | null;
  direction: "in" | "out";
  purpose: "enquiry" | "confirm";
  via: "web" | "phone" | "demo";
  status: CallStatus;
  outcome: string;
  ring_until: number;
  started_at: number;
  ended_at: number;
}

/** Real seconds a phone rings before it counts as not answered. */
export const RING_MS = 40_000;
export const MAX_TRIES = 2;

export const callLang = (ws: Workspace): Lang => (ws.cfg.hinglish ? "dv" : "en");

export async function getCall(ws: string, id: string): Promise<CallRow | null> {
  return one<CallRow>("SELECT * FROM calls WHERE ws = $1 AND id = $2", [ws, id]);
}

export async function openCall(
  ws: Workspace,
  c: Pick<CallRow, "direction" | "purpose" | "via"> & { status: CallStatus; patientId?: string | null; convId?: string | null; apptId?: string | null }
): Promise<string> {
  const id = newId("cl");
  await q(
    `INSERT INTO calls (id, ws, patient_id, conv_id, appt_id, direction, purpose, via, status, ring_until, started_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [id, ws.slug, c.patientId ?? null, c.convId ?? null, c.apptId ?? null, c.direction, c.purpose, c.via, c.status, Date.now() + RING_MS, nowMs(ws)]
  );
  return id;
}

/** Ask Aria to ring a patient about an unconfirmed visit. */
export async function startConfirmCall(ws: Workspace, a: ApptRow, p: PatientRow): Promise<string | null> {
  if (p.opted_out || !p.phone) return null;
  const busy = await one("SELECT id FROM calls WHERE ws = $1 AND patient_id = $2 AND status IN ('ringing','active')", [ws.slug, p.id]);
  if (busy) return null;
  const live = canDial(p.phone);
  const id = await openCall(ws, { direction: "out", purpose: "confirm", via: live ? "phone" : "demo", status: "ringing", patientId: p.id, apptId: a.id });
  await q("UPDATE appointments SET calls = calls + 1, called_at_ms = $3 WHERE ws = $1 AND id = $2", [ws.slug, a.id, nowMs(ws)]);
  await logEvent(ws, "call", `Aria is calling ${p.name} to confirm`, { meta: { callId: id, patientId: p.id } });
  if (live) await placeCall(ws, p.phone, id);
  return id;
}

/** What Aria says first, with the conversation set to expect an answer. */
export async function answerCall(ws: Workspace, call: CallRow): Promise<ConvRow | null> {
  if (!call.patient_id) return null;
  const p = await loadPatient(ws.slug, call.patient_id);
  if (!p) return null;
  const lang = callLang(ws);
  const conv = await convForPatient(ws, p.id, "phone");
  const appt = call.appt_id ? await getAppt(ws.slug, call.appt_id) : null;
  const services = await loadServices(ws.slug);
  const s = services.find((x) => x.id === appt?.service_id);
  const open = appt && ["booked", "confirmed"].includes(appt.status) && s;
  const state: AgentState = open
    ? { ...newState(lang), ask: "reminder", apptId: appt.id, draft: { name: p.name, contact: p.phone } }
    : { ...newState(lang), draft: { name: p.name, contact: p.phone } };
  const text = open
    ? say(lang, "callReminder", {
        first: p.name.split(" ")[0], clinic: ws.cfg.shortName, agent: ws.cfg.agentName,
        service: lang === "dv" ? s.dv?.name ?? s.name : s.name,
        when: fmtWhen(appt.day, appt.start_min, nowWall(ws).date, ws.cfg.locale, lang),
      })
    : say(lang, "callGreeting", { clinic: ws.cfg.shortName, agent: ws.cfg.agentName });
  await q("UPDATE conversations SET state = $3::jsonb, campaign = $4, ai_on = TRUE WHERE ws = $1 AND id = $2", [ws.slug, conv.id, JSON.stringify(state), open ? "reminder" : ""]);
  await q("UPDATE calls SET status = 'active', conv_id = $3, started_at = $4 WHERE ws = $1 AND id = $2 AND status IN ('ringing','active')", [ws.slug, call.id, conv.id, nowMs(ws)]);
  // big answer buttons on the call screen, for anyone who would rather tap than talk
  const quick = !open ? undefined : lang === "dv" ? ["हाँ, आऊँगा", "समय बदलना है", "कैंसिल करना है"] : ["Yes, I'll be there", "I need to move it", "I need to cancel"];
  await addMessage(ws, conv.id, "aria", text, { quick });
  return conv;
}

const OUTCOME: [RegExp, string][] = [
  [/^emergency$/, "Urgent, needs a person"],
  [/^(human|complaint|medical_question|not_understood)$/, "Needs a person"],
  [/^(book|offer_accepted)$/, "Booked"],
  [/^reschedule$/, "Moved to a new time"],
  [/^cancelled$/, "Cancelled"],
  [/^confirmed$/, "Confirmed"],
  [/^waitlist$/, "On the waitlist"],
  [/^(price|price_and_book|menu|hours|faq.*|unsure|price_objection|duration|downtime)$/, "Asked a question"],
];

/** In plain words, what the call achieved: the strongest thing that happened in it. */
async function outcomeOf(ws: Workspace, call: CallRow): Promise<string> {
  if (!call.conv_id) return "No answer";
  const rows = await listMessages(ws.slug, call.conv_id);
  const intents = rows.filter((m) => m.created_at >= call.started_at - 1000 && m.meta.trace).map((m) => m.meta.trace!.intent);
  if (intents.length === 0) return "Hung up";
  // a booking question is only "Moved" once it actually moved
  const moved = call.appt_id || call.patient_id ? await one("SELECT 1 AS x FROM events WHERE ws = $1 AND kind = 'moved' AND created_at >= $2 LIMIT 1", [ws.slug, call.started_at]) : null;
  for (const [re, label] of OUTCOME) {
    if (!intents.some((i) => re.test(i))) continue;
    if (label.startsWith("Moved") && !moved) continue;
    return label;
  }
  return "Talked";
}

export async function endCall(ws: Workspace, call: CallRow): Promise<string> {
  if (call.status !== "active" && call.status !== "ringing") return call.outcome;
  if (call.status === "ringing") {
    await missCall(ws, call);
    return "No answer";
  }
  const outcome = await outcomeOf(ws, call);
  const done = await one("UPDATE calls SET status = 'completed', outcome = $3, ended_at = $4 WHERE ws = $1 AND id = $2 AND status = 'active' RETURNING id", [ws.slug, call.id, outcome, nowMs(ws)]);
  if (done) {
    const p = call.patient_id ? await loadPatient(ws.slug, call.patient_id) : null;
    await logEvent(ws, "call", `Call with ${p?.name ?? "a website visitor"}: ${outcome.toLowerCase()}`, { meta: { callId: call.id } });
  }
  return outcome;
}

/** Nobody picked up: say so to the desk, and leave the patient a text. */
export async function missCall(ws: Workspace, call: CallRow): Promise<void> {
  const won = await one("UPDATE calls SET status = 'missed', outcome = 'No answer', ended_at = $3 WHERE ws = $1 AND id = $2 AND status = 'ringing' RETURNING id", [ws.slug, call.id, nowMs(ws)]);
  if (!won || !call.patient_id) return;
  const p = await loadPatient(ws.slug, call.patient_id);
  const appt = call.appt_id ? await getAppt(ws.slug, call.appt_id) : null;
  const s = (await loadServices(ws.slug)).find((x) => x.id === appt?.service_id);
  if (p && appt && s && appt.status === "booked") await sendCallTried(ws, appt, p, s);
  await logEvent(ws, "missed", `${p?.name ?? "Patient"} did not pick up`, { meta: { callId: call.id } });
}

export async function sweepCalls(ws: Workspace): Promise<void> {
  const ringing = await q<CallRow>("SELECT * FROM calls WHERE ws = $1 AND status = 'ringing' AND ring_until < $2 LIMIT 5", [ws.slug, Date.now()]);
  for (const c of ringing) await missCall(ws, c);
  // a browser closed mid-call never says goodbye
  const stale = await q<CallRow>("SELECT * FROM calls WHERE ws = $1 AND status = 'active' AND ring_until < $2 LIMIT 5", [ws.slug, Date.now() - 20 * 60_000]);
  for (const c of stale) await endCall(ws, c);
}

/** Confirm by phone whatever a message didn't: between 10 and 7, three at a time. */
export async function confirmCalls(ws: Workspace): Promise<void> {
  const now = nowWall(ws);
  if (!ws.cfg.automations.callConfirm || now.min < 600 || now.min >= 1140) return;
  const rows = await q<ApptRow>(
    `SELECT * FROM appointments WHERE ws = $1 AND status = 'booked' AND day >= $2 AND day <= $3
       AND calls < $4 AND reminded_at > 0 AND reminded_at < $5 AND called_at_ms < $6 ORDER BY day, start_min LIMIT 12`,
    [ws.slug, now.date, addDays(now.date, 1), MAX_TRIES, nowMs(ws) - 3 * 3_600_000, nowMs(ws) - 2 * 3_600_000]
  );
  let placed = 0;
  for (const a of rows) {
    const lead = absMin({ date: a.day, min: a.start_min }) - absMin(now);
    if (lead < 45 || lead > 22 * 60 || placed >= 2) continue;
    const p = await loadPatient(ws.slug, a.patient_id);
    if (p && (await startConfirmCall(ws, a, p))) placed++;
  }
}

/** Visits that could still be lost: not confirmed, close, and already chased. */
export async function atRisk(ws: Workspace) {
  const now = nowWall(ws);
  const [rows, services, providers] = await Promise.all([
    q<ApptRow & { patient_name: string; patient_phone: string; calls: number }>(
      `SELECT a.*, p.name AS patient_name, p.phone AS patient_phone FROM appointments a JOIN patients p ON p.ws = a.ws AND p.id = a.patient_id
       WHERE a.ws = $1 AND a.status = 'booked' AND a.day >= $2 AND a.day <= $3 ORDER BY a.day, a.start_min LIMIT 40`,
      [ws.slug, now.date, addDays(now.date, 1)]
    ),
    loadServices(ws.slug),
    loadProviders(ws.slug),
  ]);
  return rows
    .filter((a) => absMin({ date: a.day, min: a.start_min }) > absMin(now))
    .map((a) => ({
      id: a.id, day: a.day, start_min: a.start_min, price: a.price, name: a.patient_name, phone: a.patient_phone, calls: a.calls,
      service: services.find((s) => s.id === a.service_id)?.name ?? "", provider: providers.find((p) => p.id === a.provider_id)?.short ?? "",
      patient_id: a.patient_id, unreachable: a.calls >= MAX_TRIES,
    }));
}
