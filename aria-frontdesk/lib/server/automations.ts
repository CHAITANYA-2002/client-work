import "server-only";
import { absMin, addDays } from "../core/time";
import type { AutomationKey, Service } from "../core/types";
import { confirmCalls, sweepCalls } from "./calls";
import { one, q } from "./db";
import { convForPatient, midQuestion } from "./messaging";
import { sendRecall, sendReminder, sendReviewAsk, sendWinback } from "./notices";
import { advanceOffer, OFFER_WAIT_MIN } from "./offers";
import {
  inQuietHours, loadPatient, loadServices, logEvent, nowMs, nowWall, type ApptRow, type PatientRow, type Workspace,
} from "./workspace";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const TICK_MS = 4000;

/** Runs on a timer whenever the desk, phone or cron asks. Safe to call often. */
export async function tick(ws: Workspace, force = false): Promise<void> {
  const claimed = await one(
    "UPDATE workspaces SET last_tick = $2 WHERE slug = $1 AND ($3 OR last_tick < $2::bigint - $4::bigint) RETURNING slug",
    [ws.slug, Date.now(), force, TICK_MS]
  );
  if (!claimed || !ws.cfg.aiEnabled) return;
  const services = await loadServices(ws.slug);
  await expireOffers(ws);
  await reminders(ws, services);
  await sweepCalls(ws);
  await confirmCalls(ws);
  await reviews(ws, services);
  await dailyBatch(ws);
}

async function expireOffers(ws: Workspace): Promise<void> {
  const rows = await q<{ id: string; current_waitlist: string | null }>(
    "SELECT id, current_waitlist FROM offers WHERE ws = $1 AND status = 'open' AND offered_at < $2 LIMIT 5",
    [ws.slug, nowMs(ws) - OFFER_WAIT_MIN * 60_000]
  );
  for (const o of rows) {
    if (o.current_waitlist) await q("UPDATE waitlist SET status = 'waiting' WHERE ws = $1 AND id = $2 AND status = 'offered'", [ws.slug, o.current_waitlist]);
    await advanceOffer(ws, o.id);
  }
}

async function reminders(ws: Workspace, services: Service[]): Promise<void> {
  const now = nowWall(ws);
  if (now.min < 8 * 60 || now.min >= 21 * 60) return;
  const rows = await q<ApptRow & { reminded24: boolean; reminded2: boolean }>(
    `SELECT * FROM appointments WHERE ws = $1 AND status = 'booked' AND day >= $2 AND day <= $3
       AND (reminded24 = FALSE OR reminded2 = FALSE) AND created_at < $4 ORDER BY day, start_min LIMIT 40`,
    [ws.slug, now.date, addDays(now.date, 1), nowMs(ws) - HOUR]
  );
  const told = new Set<string>();
  for (const a of rows) {
    const lead = absMin({ date: a.day, min: a.start_min }) - absMin(now);
    const soon = lead > 20 && lead <= 150 && !a.reminded2 && ws.cfg.automations.reminder2;
    const day = lead > 150 && lead <= 1440 && !a.reminded24 && ws.cfg.automations.reminder24;
    if (!soon && !day) continue;
    // two visits the same day share one reminder
    const once = `${a.patient_id}|${a.day}|${soon}`;
    const col = soon ? "reminded2" : "reminded24";
    const won = await one(`UPDATE appointments SET ${col} = TRUE, reminded_at = $3 WHERE ws = $1 AND id = $2 AND ${col} = FALSE RETURNING id`, [ws.slug, a.id, nowMs(ws)]);
    if (!won) continue;
    const p = await loadPatient(ws.slug, a.patient_id);
    const s = services.find((x) => x.id === a.service_id);
    if (!p || !s || told.has(once)) continue;
    told.add(once);
    const conv = await convForPatient(ws, p.id, ws.cfg.messaging);
    if (midQuestion(ws, conv)) {
      // they are talking to Aria right now: try again on a later tick
      await q(`UPDATE appointments SET ${col} = FALSE WHERE ws = $1 AND id = $2`, [ws.slug, a.id]);
      continue;
    }
    if (await sendReminder(ws, a, p, s, soon ? "soon" : "day")) {
      await logEvent(ws, "reminder", `Reminder sent to ${p.name} for ${s.name}`, { meta: { apptId: a.id, patientId: p.id } });
    }
  }
}

async function reviews(ws: Workspace, services: Service[]): Promise<void> {
  if (!ws.cfg.automations.review || inQuietHours(nowWall(ws))) return;
  const rows = await q<ApptRow>(
    `UPDATE appointments SET reviewed = TRUE WHERE ws = $1 AND id IN (
       SELECT id FROM appointments WHERE ws = $1 AND status = 'completed' AND reviewed = FALSE AND updated_at < $2 AND day >= $3 LIMIT 5)
     RETURNING *`,
    [ws.slug, nowMs(ws) - HOUR, addDays(nowWall(ws).date, -2)]
  );
  for (const a of rows) {
    const p = await loadPatient(ws.slug, a.patient_id);
    const s = services.find((x) => x.id === a.service_id);
    if (p && s && (await sendReviewAsk(ws, a, p, s))) await logEvent(ws, "review", `Asked ${p.name} how the visit went`);
  }
}

async function dailyBatch(ws: Workspace): Promise<void> {
  const now = nowWall(ws);
  if (now.min < 11 * 60 || inQuietHours(now)) return;
  const won = await one("UPDATE workspaces SET batch_day = $2 WHERE slug = $1 AND batch_day <> $2 RETURNING slug", [ws.slug, now.date]);
  if (!won) return;
  if (ws.cfg.automations.winback) await runCampaign(ws, "winback", 2);
  if (ws.cfg.automations.recall) await runCampaign(ws, "recall", 2);
}

/* ---------------- campaigns ---------------- */

const WINBACK_WHERE = `p.ws = $1 AND p.opted_out = FALSE AND p.phone <> '' AND p.status IN ('lead','dormant')
  AND p.created_at < $2 AND p.last_outreach < $3
  AND NOT EXISTS (SELECT 1 FROM appointments a WHERE a.ws = p.ws AND a.patient_id = p.id AND a.day >= $4 AND a.status IN ('booked','confirmed'))`;

function winbackParams(ws: Workspace): unknown[] {
  const now = nowMs(ws);
  return [ws.slug, now - 45 * DAY, now - 30 * DAY, nowWall(ws).date];
}

interface RecallRow extends PatientRow {
  appt_id: string;
  service_id: string;
}

const RECALL_SQL = `
  SELECT p.*, l.id AS appt_id, l.service_id FROM patients p
  JOIN LATERAL (
    SELECT a.id, a.service_id, a.day, a.recalled FROM appointments a
    WHERE a.ws = p.ws AND a.patient_id = p.id AND a.status = 'completed' ORDER BY a.day DESC LIMIT 1
  ) l ON TRUE
  JOIN services s ON s.ws = p.ws AND s.id = l.service_id
  WHERE p.ws = $1 AND p.opted_out = FALSE AND p.phone <> '' AND l.recalled = FALSE AND p.last_outreach < $3
    AND (s.data->>'recallDays') IS NOT NULL
    AND (l.day::date + ((s.data->>'recallDays')::int)) <= ($2::text)::date
    AND NOT EXISTS (SELECT 1 FROM appointments a WHERE a.ws = p.ws AND a.patient_id = p.id AND a.day >= $2::text AND a.status IN ('booked','confirmed'))
  ORDER BY l.day DESC`;

export async function campaignAudience(ws: Workspace, key: "winback" | "recall"): Promise<number> {
  if (key === "winback") {
    const r = await one<{ n: number }>(`SELECT COUNT(*)::int AS n FROM patients p WHERE ${WINBACK_WHERE}`, winbackParams(ws));
    return r?.n ?? 0;
  }
  const r = await one<{ n: number }>(`SELECT COUNT(*)::int AS n FROM (${RECALL_SQL}) x`, [ws.slug, nowWall(ws).date, nowMs(ws) - 14 * DAY]);
  return r?.n ?? 0;
}

export async function runCampaign(ws: Workspace, key: "winback" | "recall", limit: number): Promise<number> {
  const services = await loadServices(ws.slug);
  let sent = 0;
  if (key === "winback") {
    const rows = await q<PatientRow>(`SELECT p.* FROM patients p WHERE ${WINBACK_WHERE} ORDER BY p.created_at DESC LIMIT ${Number(limit)}`, winbackParams(ws));
    for (const p of rows) {
      if (!(await sendWinback(ws, p, services.find((s) => s.id === p.interest)))) continue;
      sent++;
      await logEvent(ws, "winback", `Win-back message sent to ${p.name}`, { meta: { patientId: p.id } });
    }
    return sent;
  }
  const rows = await q<RecallRow>(`${RECALL_SQL} LIMIT ${Number(limit)}`, [ws.slug, nowWall(ws).date, nowMs(ws) - 14 * DAY]);
  for (const p of rows) {
    const s = services.find((x) => x.id === p.service_id);
    if (!s) continue;
    await q("UPDATE appointments SET recalled = TRUE WHERE ws = $1 AND id = $2", [ws.slug, p.appt_id]);
    if (!(await sendRecall(ws, p, s))) continue;
    sent++;
    await logEvent(ws, "recall", `Recall message sent to ${p.name} for ${s.name}`, { meta: { patientId: p.id } });
  }
  return sent;
}

export const AUTOMATION_INFO: Record<AutomationKey, { name: string; what: string }> = {
  reminder24: { name: "Day-before reminder", what: "Asks every patient to confirm or move, 24 hours ahead." },
  reminder2: { name: "Two-hour nudge", what: "A second message to anyone who hasn't confirmed." },
  callConfirm: { name: "Confirmation call", what: "Aria phones anyone who hasn't answered the message, twice at most, between 10 and 7." },
  fill: { name: "Cancellation fill", what: "Offers a freed slot to the waitlist, one person at a time, 15 minutes each." },
  missedCall: { name: "Missed-call text back", what: "Messages anyone whose call you couldn't answer." },
  winback: { name: "Win-back", what: "Reaches out to enquiries older than 45 days that never booked." },
  recall: { name: "Recall", what: "Invites patients back when their next treatment is due." },
  review: { name: "After-visit check-in", what: "Asks for a 1–5 rating. Low scores go to the manager." },
};
