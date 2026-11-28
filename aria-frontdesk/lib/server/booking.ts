import "server-only";
import { eligibleProviders, isFree, slotCells, SLOT_STEP } from "../core/availability";
import { viaOf } from "../core/site";
import { absMin, isValidDate } from "../core/time";
import type { ApptSource, ApptStatus, Busy, Channel, Provider, Service } from "../core/types";
import { phoneKey, titleCase } from "../agent/nlu";
import { isUniqueViolation, one, q } from "./db";
import { newCode, newId, newToken } from "./ids";
import {
  isAfterHours, isPlaceholder, loadBusy, logEvent, nowMs, nowWall, type ApptRow, type PatientRow, type Workspace,
} from "./workspace";

export class BookingError extends Error {
  constructor(public reason: "taken" | "invalid" | "gone", message: string) {
    super(message);
  }
}

/* ---------------- patients ---------------- */

export async function findOrCreatePatient(
  ws: Workspace,
  p: { name: string; contact: string; source: string; interest?: string }
): Promise<PatientRow> {
  const isEmail = p.contact.includes("@");
  const key = isEmail ? "" : phoneKey(p.contact);
  const existing = isEmail
    ? await one<PatientRow>("SELECT * FROM patients WHERE ws = $1 AND lower(email) = lower($2)", [ws.slug, p.contact])
    : await one<PatientRow>("SELECT * FROM patients WHERE ws = $1 AND phone_key = $2", [ws.slug, key]);
  if (existing) return nameIfUnknown(ws, existing, p.name);
  const id = newId("pt");
  const rows = await q<PatientRow>(
    `INSERT INTO patients (id, ws, name, phone, phone_key, email, status, source, interest, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,'lead',$7,$8,$9)
     ON CONFLICT (ws, phone_key) WHERE phone_key <> '' DO UPDATE SET name = patients.name
     RETURNING *`,
    [id, ws.slug, titleCase(p.name || "Guest"), isEmail ? "" : p.contact, key, isEmail ? p.contact : "", p.source, p.interest ?? null, nowMs(ws)]
  );
  return rows[0];
}

/** Replace a made-up name once the person tells us theirs. */
export async function nameIfUnknown(ws: Workspace, p: PatientRow, name: string): Promise<PatientRow> {
  if (!isPlaceholder(p.name) || !name || isPlaceholder(name)) return p;
  await q("UPDATE patients SET name = $3 WHERE ws = $1 AND id = $2", [ws.slug, p.id, titleCase(name)]);
  return { ...p, name: titleCase(name) };
}

/* ---------------- appointments ---------------- */

export interface BookInput {
  patient: PatientRow;
  service: Service;
  providerId: string;
  date: string;
  min: number;
  source: ApptSource;
  channel: Channel | "desk";
  byAria: boolean;
  price?: number;
  note?: string;
  via?: string;
}

/**
 * One statement writes the appointment and its 15-minute locks together.
 * If any cell is already held, the whole statement fails and nothing is saved.
 */
export async function book(ws: Workspace, providers: Provider[], b: BookInput): Promise<ApptRow> {
  const now = nowWall(ws);
  const provider = eligibleProviders(b.service, providers, b.providerId)[0];
  if (!provider) throw new BookingError("invalid", "That team member does not offer this treatment.");
  if (!isValidDate(b.date) || b.min % SLOT_STEP !== 0) throw new BookingError("invalid", "That is not a valid time.");
  if (absMin({ date: b.date, min: b.min }) < absMin(now)) throw new BookingError("invalid", "That time has already passed.");
  const end = b.min + b.service.durationMin;
  const busy = await loadBusy(ws.slug, b.date, 0);
  if (!isFree(ws.cfg, provider, busy, b.date, b.min, end)) {
    throw new BookingError("taken", "That time is no longer free.");
  }
  const clash = await one(
    `SELECT 1 AS x FROM appointments WHERE ws = $1 AND patient_id = $2 AND day = $3 AND start_min < $5 AND end_min > $4
     AND status IN ('booked','confirmed','arrived') LIMIT 1`,
    [ws.slug, b.patient.id, b.date, b.min, end]
  );
  // a family can share one number, so only refuse when it is clearly the same person
  if (clash && !b.note?.startsWith("For ")) throw new BookingError("taken", "This patient already has a visit at that time.");
  const id = newId("ap");
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const rows = await q<ApptRow>(
        `WITH a AS (
           INSERT INTO appointments (id, ws, code, token, patient_id, service_id, provider_id, day, start_min, end_min,
             status, source, channel, by_aria, after_hours, price, note, created_at, updated_at, via)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'booked',$11,$12,$13,$14,$15,$16,$17,$17,$19) RETURNING *
         ), l AS (
           INSERT INTO slot_locks (ws, provider_id, day, cell, appt_id)
           SELECT $2, $7, $8, c::int, $1 FROM jsonb_array_elements_text($18::jsonb) AS c
         ), p AS (
           UPDATE patients SET status = 'active' WHERE ws = $2 AND id = $5
         )
         SELECT * FROM a`,
        [
          id, ws.slug, newCode(ws.cfg.clinicName), newToken(), b.patient.id, b.service.id, provider.id, b.date, b.min, end,
          b.source, b.channel, b.byAria, isAfterHours(ws), b.price ?? b.service.price, b.note ?? "", nowMs(ws),
          JSON.stringify(slotCells(b.min, end)), viaOf(b.via),
        ]
      );
      return rows[0];
    } catch (e) {
      if (!isUniqueViolation(e)) throw e;
      const constraint = String((e as { constraint?: string }).constraint ?? "");
      if (!constraint.includes("code")) throw new BookingError("taken", "That time is no longer free.");
      // a booking code collided: try another
    }
  }
  throw new BookingError("invalid", "Could not create a booking code. Please try again.");
}

export async function getAppt(ws: string, id: string): Promise<ApptRow | null> {
  return one<ApptRow>("SELECT * FROM appointments WHERE ws = $1 AND id = $2", [ws, id]);
}

/** The calendar as it looks with one visit lifted out of it. */
export function withoutAppt(busy: Busy, a: Pick<ApptRow, "provider_id" | "day" | "start_min" | "end_min">): Busy {
  const key = `${a.provider_id}|${a.day}`;
  return { ...busy, [key]: (busy[key] ?? []).filter(([s, e]) => !(s === a.start_min && e === a.end_min)) };
}

export async function reschedule(
  ws: Workspace,
  providers: Provider[],
  service: Service,
  apptId: string,
  to: { providerId: string; date: string; min: number }
): Promise<ApptRow> {
  const cur = await getAppt(ws.slug, apptId);
  if (!cur || !["booked", "confirmed"].includes(cur.status)) throw new BookingError("gone", "This booking can no longer be changed.");
  const provider = eligibleProviders(service, providers, to.providerId)[0];
  if (!provider) throw new BookingError("invalid", "That team member does not offer this treatment.");
  if (!isValidDate(to.date) || to.min % SLOT_STEP !== 0 || absMin({ date: to.date, min: to.min }) < absMin(nowWall(ws))) {
    throw new BookingError("invalid", "That is not a valid time.");
  }
  const end = to.min + (cur.end_min - cur.start_min);
  const busyAll = await loadBusy(ws.slug, to.date, 0);
  const key = `${provider.id}|${to.date}`;
  // its own current slot does not block it
  const own = cur.provider_id === provider.id && cur.day === to.date;
  const busy = own
    ? { ...busyAll, [key]: (busyAll[key] ?? []).filter(([s, e]) => !(s === cur.start_min && e === cur.end_min)) }
    : busyAll;
  if (!isFree(ws.cfg, provider, busy, to.date, to.min, end)) throw new BookingError("taken", "That time is no longer free.");

  const oldCells = own ? slotCells(cur.start_min, cur.end_min) : [];
  const newCells = slotCells(to.min, end).filter((c) => !oldCells.includes(c));
  try {
    // one statement: move the booking if nobody else has, take the new cells, let go of the old
    const rows = await q<ApptRow>(
      `WITH u AS (
         UPDATE appointments SET provider_id = $3, day = $4, start_min = $5, end_min = $6, status = 'booked',
           reminded24 = FALSE, reminded2 = FALSE, updated_at = $8
         WHERE ws = $1 AND id = $2 AND status IN ('booked','confirmed')
           AND provider_id = $9 AND day = $10 AND start_min = $11
         RETURNING *
       ), l AS (
         INSERT INTO slot_locks (ws, provider_id, day, cell, appt_id)
         SELECT u.ws, u.provider_id, u.day, c::int, u.id FROM u, jsonb_array_elements_text($7::jsonb) AS c
       ), d AS (
         DELETE FROM slot_locks s USING u WHERE s.ws = u.ws AND s.appt_id = u.id
           AND NOT (s.provider_id = u.provider_id AND s.day = u.day AND s.cell = ANY(SELECT jsonb_array_elements_text($12::jsonb)::int))
       )
       SELECT * FROM u`,
      [ws.slug, apptId, provider.id, to.date, to.min, end, JSON.stringify(newCells), nowMs(ws), cur.provider_id, cur.day, cur.start_min, JSON.stringify(slotCells(to.min, end))]
    );
    if (!rows[0]) throw new BookingError("gone", "This booking has just changed. Refresh to see the latest.");
    return rows[0];
  } catch (e) {
    if (isUniqueViolation(e)) throw new BookingError("taken", "That time is no longer free.");
    throw e;
  }
}

/** Release the chair: cancelled and no-show bookings stop holding their slot. */
export async function setStatus(ws: Workspace, apptId: string, status: ApptStatus): Promise<ApptRow> {
  const allowed: Record<ApptStatus, ApptStatus[]> = {
    booked: ["booked"],
    confirmed: ["booked"],
    arrived: ["booked", "confirmed"],
    completed: ["booked", "confirmed", "arrived"],
    no_show: ["booked", "confirmed"],
    cancelled: ["booked", "confirmed"],
  };
  const release = status === "cancelled" || status === "no_show";
  const row = await one<ApptRow>(
    `WITH u AS (
       UPDATE appointments SET status = $3, updated_at = $4
       WHERE ws = $1 AND id = $2 AND status = ANY(SELECT jsonb_array_elements_text($5::jsonb)) RETURNING *
     ), d AS (
       DELETE FROM slot_locks s USING u WHERE $6 AND s.ws = u.ws AND s.appt_id = u.id
     )
     SELECT * FROM u`,
    [ws.slug, apptId, status, nowMs(ws), JSON.stringify(allowed[status]), release]
  );
  if (!row) throw new BookingError("gone", "This booking has already changed. Refresh to see the latest.");
  return row;
}

export async function markSaved(ws: Workspace, apptId: string): Promise<void> {
  await q("UPDATE appointments SET saved = TRUE WHERE ws = $1 AND id = $2", [ws.slug, apptId]);
}

export async function logBooked(ws: Workspace, a: ApptRow, patient: PatientRow, service: Service): Promise<void> {
  const how: Record<string, string> = {
    chat: "booked by Aria", online: "booked online", staff: "booked at the desk", missed_call: "booked after a missed call",
    cancellation_fill: "took a cancelled slot", winback: "came back after a win-back message", recall: "rebooked after a recall message",
  };
  await logEvent(ws, a.by_aria ? "booked" : "desk", `${patient.name} ${how[a.source] ?? "booked"}: ${service.name}`, {
    amount: a.price,
    meta: { apptId: a.id, patientId: patient.id, source: a.source },
  });
}
