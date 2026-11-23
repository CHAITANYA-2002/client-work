import "server-only";
import { absMin, fmtWhen } from "../core/time";
import type { Service } from "../core/types";
import { slotCells } from "../core/availability";
import { one, q } from "./db";
import { newId } from "./ids";
import { sendOutbound } from "./messaging";
import { loadServices, logEvent, nowMs, nowWall, type ApptRow, type PatientRow, type Workspace } from "./workspace";

export interface OfferRow {
  id: string;
  service_id: string;
  provider_id: string;
  day: string;
  start_min: number;
  end_min: number;
  price: number;
  status: "open" | "filled" | "expired";
  from_appt: string | null;
  current_patient: string | null;
  current_waitlist: string | null;
  offered_at: number;
  tried: string[];
  created_at: number;
}

/** Minutes someone has to answer before the slot goes to the next person. */
export const OFFER_WAIT_MIN = 15;

export async function getOffer(ws: string, id: string): Promise<OfferRow | null> {
  return one<OfferRow>("SELECT * FROM offers WHERE ws = $1 AND id = $2", [ws, id]);
}

/** Called when a booking is cancelled: try to refill the chair. */
export async function openOffer(ws: Workspace, a: ApptRow): Promise<void> {
  if (!ws.cfg.automations.fill || !ws.cfg.aiEnabled) return;
  const lead = absMin({ date: a.day, min: a.start_min }) - absMin(nowWall(ws));
  if (lead < 30) return;
  // moving the same visit back and forth must not message the whole waitlist
  const before = await one<{ n: number }>("SELECT COUNT(*)::int AS n FROM offers WHERE ws = $1 AND from_appt = $2", [ws.slug, a.id]);
  if ((before?.n ?? 0) >= 2) return;
  const service = (await loadServices(ws.slug)).find((s) => s.id === a.service_id);
  const id = newId("of");
  await q(
    `INSERT INTO offers (id, ws, service_id, provider_id, day, start_min, end_min, price, from_appt, tried, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11)`,
    // never offer the slot back to the person who just gave it up
    [id, ws.slug, a.service_id, a.provider_id, a.day, a.start_min, a.end_min, service?.price ?? a.price, a.id, JSON.stringify([a.patient_id]), nowMs(ws)]
  );
  await advanceOffer(ws, id);
}

interface Candidate extends PatientRow {
  waitlist_id: string | null;
}

/** Waitlist first (same treatment), then recent leads who asked about it. */
async function nextCandidate(ws: Workspace, o: OfferRow): Promise<Candidate | null> {
  return one<Candidate>(
    `SELECT p.*, w.id AS waitlist_id FROM patients p
     LEFT JOIN waitlist w ON w.ws = p.ws AND w.patient_id = p.id AND w.service_id = $2 AND w.status = 'waiting'
     WHERE p.ws = $1 AND p.opted_out = FALSE AND p.phone <> ''
       AND NOT (p.id = ANY(SELECT jsonb_array_elements_text($3::jsonb)))
       AND (w.id IS NOT NULL OR (p.interest = $2 AND p.status IN ('lead','dormant')))
       AND NOT EXISTS (SELECT 1 FROM appointments a WHERE a.ws = p.ws AND a.patient_id = p.id AND a.day >= $4 AND a.status IN ('booked','confirmed') AND (a.service_id = $2 OR (a.day = $5 AND a.start_min < $7 AND a.end_min > $6)))
       AND NOT EXISTS (SELECT 1 FROM offers x WHERE x.ws = p.ws AND x.status = 'open' AND x.current_patient = p.id)
     ORDER BY (w.id IS NULL), (w.day = $5) DESC NULLS LAST, w.created_at, p.created_at DESC LIMIT 1`,
    [ws.slug, o.service_id, JSON.stringify(o.tried), nowWall(ws).date, o.day, o.start_min, o.end_min]
  );
}

async function slotStillFree(ws: Workspace, o: OfferRow): Promise<boolean> {
  const hit = await one(
    `SELECT 1 AS x FROM slot_locks WHERE ws = $1 AND provider_id = $2 AND day = $3
     AND cell = ANY(SELECT jsonb_array_elements_text($4::jsonb)::int) LIMIT 1`,
    [ws.slug, o.provider_id, o.day, JSON.stringify(slotCells(o.start_min, o.end_min))]
  );
  return !hit;
}

export async function offerIsOpen(ws: Workspace, o: OfferRow): Promise<boolean> {
  if (o.status !== "open") return false;
  if (absMin({ date: o.day, min: o.start_min }) < absMin(nowWall(ws)) + 5) return false;
  return slotStillFree(ws, o);
}

/** Offer the slot to the next person in line, or close it. */
export async function advanceOffer(ws: Workspace, offerId: string): Promise<void> {
  const o = await getOffer(ws.slug, offerId);
  if (!o || o.status !== "open") return;
  if (!(await offerIsOpen(ws, o))) {
    await q("UPDATE offers SET status = 'expired' WHERE ws = $1 AND id = $2 AND status = 'open'", [ws.slug, o.id]);
    return;
  }
  // nobody is texted about a slot in the middle of the night; it waits until 8
  const clock = nowWall(ws).min;
  if (clock < 8 * 60 || clock >= 21 * 60) return;
  const services = await loadServices(ws.slug);
  const service = services.find((s) => s.id === o.service_id) as Service;
  const who = await nextCandidate(ws, o);
  if (!who) {
    await q("UPDATE offers SET status = 'expired', current_patient = NULL WHERE ws = $1 AND id = $2 AND status = 'open'", [ws.slug, o.id]);
    await logEvent(ws, "offer", `Nobody left to offer the ${service.name} slot to`, { meta: { offerId: o.id } });
    return;
  }
  // claim the step so two pollers cannot both message the next person
  const claimed = await one(
    `UPDATE offers SET current_patient = $3, current_waitlist = $4, offered_at = $5, tried = $6::jsonb
     WHERE ws = $1 AND id = $2 AND status = 'open' AND offered_at = $7 RETURNING id`,
    [ws.slug, o.id, who.id, who.waitlist_id, nowMs(ws), JSON.stringify([...o.tried, who.id]), o.offered_at]
  );
  if (!claimed) return;
  if (who.waitlist_id) await q("UPDATE waitlist SET status = 'offered' WHERE ws = $1 AND id = $2", [ws.slug, who.waitlist_id]);
  const when = fmtWhen(o.day, o.start_min, nowWall(ws).date, ws.cfg.locale);
  const hi = ws.cfg.hinglish;
  const firstName = who.name.split(" ")[0];
  const body = hi
    ? `Namaste ${firstName}, ${ws.cfg.shortName} se Aria. ${service.name} ka ek slot abhi khaali hua hai: ${fmtWhen(o.day, o.start_min, nowWall(ws).date, ws.cfg.locale, "hi")}. Aapke liye rakh doon? (YES / NO)`
    : `Hi ${firstName}, it's Aria from ${ws.cfg.shortName}. A ${service.name} slot just opened ${when}. Would you like it? Reply YES to take it or NO to pass.`;
  const sent = await sendOutbound(ws, who, body, {
    campaign: "fill",
    quick: hi ? ["Haan ji", "Nahi, rehne do"] : ["Yes please", "No thanks", "How much is it?"],
    state: { ask: "offer", offerId: o.id, source: "cancellation_fill", draft: { serviceId: o.service_id, name: who.name, contact: who.phone } },
  });
  if (!sent) {
    // they are mid-conversation or with a person: ask the next in line
    if (who.waitlist_id) await q("UPDATE waitlist SET status = 'waiting' WHERE ws = $1 AND id = $2", [ws.slug, who.waitlist_id]);
    return advanceOffer(ws, o.id);
  }
  await logEvent(ws, "offer", `Offered the ${service.name} slot (${when}) to ${who.name}`, { meta: { offerId: o.id, patientId: who.id } });
}

export async function declineOffer(ws: Workspace, offerId: string, patientId: string): Promise<void> {
  const o = await getOffer(ws.slug, offerId);
  if (!o) return;
  await q("UPDATE waitlist SET status = 'waiting' WHERE ws = $1 AND patient_id = $2 AND service_id = $3 AND status = 'offered'", [ws.slug, patientId, o.service_id]);
  if (o.current_patient === patientId && o.status === "open") await advanceOffer(ws, offerId);
}

export async function markFilled(ws: Workspace, o: OfferRow, apptId: string, patientId: string): Promise<void> {
  await q("UPDATE offers SET status = 'filled', current_patient = $3 WHERE ws = $1 AND id = $2", [ws.slug, o.id, patientId]);
  await q("UPDATE waitlist SET status = 'booked' WHERE ws = $1 AND patient_id = $2 AND service_id = $3 AND status IN ('waiting','offered')", [ws.slug, patientId, o.service_id]);
  // whoever was being asked at that moment keeps their place
  if (o.current_waitlist) await q("UPDATE waitlist SET status = 'waiting' WHERE ws = $1 AND id = $2 AND status = 'offered'", [ws.slug, o.current_waitlist]);
  await q("UPDATE appointments SET note = 'Filled a cancelled slot' WHERE ws = $1 AND id = $2", [ws.slug, apptId]);
}
