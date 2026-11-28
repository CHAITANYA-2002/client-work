import "server-only";
import { z } from "zod";
import { freeSlots } from "../../core/availability";
import { addDays, isValidDate } from "../../core/time";
import type { Role } from "../../core/types";
import { phoneKey, NAME_OK } from "../../agent/nlu";
import { book, BookingError, findOrCreatePatient, getAppt, logBooked } from "../booking";
import { isUniqueViolation, one, q } from "../db";
import { newId } from "../ids";
import { HttpError, none, op, type DeskCtx, type Op } from "../rpc";
import { loadBusy, loadPatient, loadProviders, loadServices, logEvent, nowMs, nowWall, type ApptRow, type Workspace } from "../workspace";

type O = Op<DeskCtx>;
const STAFF: Role[] = ["owner", "frontdesk"];
const id = z.string().min(1).max(60);
const day = z.string().refine(isValidDate, "is not a date");
const money = z.number().int().min(0).max(10_000_000);
const method = z.enum(["cash", "upi", "card"]);

/* ---------------- queue ---------------- */

const QUEUE_SQL = `SELECT a.id, a.code, a.token, a.patient_id, a.service_id, a.provider_id, a.start_min, a.end_min, a.status, a.token_no, a.checkin_at, a.room_at, a.price, a.note,
  p.name AS patient_name, p.phone AS patient_phone,
  EXISTS (SELECT 1 FROM records r WHERE r.ws = a.ws AND r.appt_id = a.id) AS has_record,
  (SELECT i.id FROM invoices i WHERE i.ws = a.ws AND i.appt_id = a.id AND i.void = FALSE LIMIT 1) AS invoice_id
  FROM appointments a JOIN patients p ON p.ws = a.ws AND p.id = a.patient_id`;

const queue: O = op(none, async ({ ws, session }: DeskCtx) => {
  const now = nowWall(ws);
  const mine = session.role === "provider" ? session.providerId : null;
  const rows = await q<{ token: string }>(
    `${QUEUE_SQL} WHERE a.ws = $1 AND a.day = $2 AND a.status IN ('booked','confirmed','arrived','completed') AND ($3::text IS NULL OR a.provider_id = $3)
     ORDER BY a.token_no NULLS LAST, a.start_min`,
    [ws.slug, now.date, mine]
  );
  return session.role === "provider" ? rows.map((r) => ({ ...r, token: "", patient_phone: "" })) : rows;
});

/** A finished visit that was prepaid uses up one sitting of the course. */
export async function useSitting(ws: Workspace, a: Pick<ApptRow, "patient_id" | "service_id">): Promise<void> {
  await q("UPDATE packages SET used = used + 1 WHERE ws = $1 AND id = (SELECT id FROM packages WHERE ws = $1 AND patient_id = $2 AND service_id = $3 AND used < total ORDER BY created_at LIMIT 1)", [ws.slug, a.patient_id, a.service_id]);
}

/** One bill, for the desk to take payment on. */
const bill: O = op(z.object({ id }), async ({ ws }: DeskCtx, i) => {
  const row = await one(`${BILL_SQL} WHERE i.ws = $1 AND i.id = $2`, [ws.slug, i.id]);
  if (!row) throw new HttpError(404, "That bill is gone.");
  return row;
}, STAFF);

/** Give today's next token. One statement, so two desks can't hand out the same number. */
export async function checkIn(ws: Workspace, apptId: string): Promise<ApptRow & { token_no: number }> {
  for (let tries = 0; tries < 6; tries++) {
    try {
      const row = await one<ApptRow & { token_no: number }>(
        `UPDATE appointments a SET status = 'arrived', updated_at = $3, checkin_at = $3,
           token_no = COALESCE(a.token_no, (SELECT COALESCE(MAX(b.token_no), 0) + 1 FROM appointments b WHERE b.ws = a.ws AND b.day = a.day))
         WHERE a.ws = $1 AND a.id = $2 AND a.day = $4 AND a.status IN ('booked','confirmed') RETURNING *`,
        [ws.slug, apptId, nowMs(ws), nowWall(ws).date]
      );
      if (!row) throw new BookingError("gone", "Only today's visits can be checked in.");
      return row;
    } catch (e) {
      // the unique index caught a number taken a moment ago: take the next one
      if (!isUniqueViolation(e)) throw e;
    }
  }
  throw new BookingError("gone", "The desk is busy. Please try again.");
}

const queueMove: O = op(z.object({ id, to: z.enum(["in", "room", "done", "back"]) }), async ({ ws, session }: DeskCtx, i) => {
  const a = await getAppt(ws.slug, i.id);
  if (!a) throw new HttpError(404, "That visit is gone.");
  if (session.role === "provider" && a.provider_id !== session.providerId) throw new HttpError(403, "You can only move your own patients.");
  const p = await loadPatient(ws.slug, a.patient_id);
  const name = p?.name ?? "Patient";
  if (i.to === "in") {
    const row = await checkIn(ws, i.id);
    await logEvent(ws, "desk", `${name} checked in, token ${row.token_no}`);
    return { token: row.token_no };
  }
  const sql = {
    room: "room_at = $3, updated_at = $3 WHERE ws = $1 AND id = $2 AND status = 'arrived'",
    back: "room_at = 0, updated_at = $3 WHERE ws = $1 AND id = $2 AND status = 'arrived'",
    done: "status = 'completed', updated_at = $3 WHERE ws = $1 AND id = $2 AND status = 'arrived'",
  }[i.to];
  const ok = await one(`UPDATE appointments SET ${sql} RETURNING id`, [ws.slug, i.id, nowMs(ws)]);
  if (!ok) throw new BookingError("gone", "This visit has already changed. Refresh to see the latest.");
  if (i.to === "done") {
    await useSitting(ws, a);
    await logEvent(ws, "desk", `${name}: visit completed`, { amount: a.price });
  }
  return { ok: true };
});

const walkIn: O = op(
  z.object({ name: z.string().trim().min(2).max(60).regex(NAME_OK, "can only use letters"), phone: z.string().trim().max(30), serviceId: id, providerId: id.optional() }),
  async ({ ws }: DeskCtx, i) => {
    if (phoneKey(i.phone).length < 10) throw new HttpError(400, "Add a phone number with at least 10 digits.");
    const now = nowWall(ws);
    const [services, providers, busy] = await Promise.all([loadServices(ws.slug), loadProviders(ws.slug), loadBusy(ws.slug, now.date, 0)]);
    const service = services.find((s) => s.id === i.serviceId);
    if (!service) throw new HttpError(404, "That treatment no longer exists.");
    // sit them in the next real gap, from the coming quarter hour
    const slot = freeSlots({ cfg: ws.cfg, service, providers, busy, date: now.date, now: { date: now.date, min: now.min - 20 }, providerId: i.providerId, step: 15 })[0];
    if (!slot) throw new HttpError(409, "There is no gap left today for this treatment. Book another day or add them to the waitlist.");
    const patient = await findOrCreatePatient(ws, { name: i.name, contact: i.phone, source: "walkin" });
    const row = await book(ws, providers, { patient, service, providerId: slot.providerId, date: now.date, min: slot.min, source: "staff", channel: "desk", byAria: false, via: "walkin", note: "Walk-in" });
    await logBooked(ws, row, patient, service);
    const inRow = await checkIn(ws, row.id);
    return { token: inRow.token_no, min: slot.min, provider: providers.find((p) => p.id === slot.providerId)?.short };
  },
  STAFF
);

/* ---------------- visit note and prescription ---------------- */

const med = z.object({ name: z.string().trim().min(1).max(60), dose: z.string().trim().max(40), when: z.string().trim().max(60), days: z.string().trim().max(20) });
export const recordForm = z.object({
  complaint: z.string().trim().max(500).default(""),
  findings: z.string().trim().max(800).default(""),
  diagnosis: z.string().trim().max(300).default(""),
  advice: z.string().trim().max(800).default(""),
  meds: z.array(med).max(15).default([]),
  tests: z.string().trim().max(300).default(""),
  followUpDays: z.number().int().min(0).max(365).default(0),
});

const record: O = op(z.object({ apptId: id }), async ({ ws, session }: DeskCtx, i) => {
  const a = await getAppt(ws.slug, i.apptId);
  if (!a) throw new HttpError(404, "That visit is gone.");
  if (session.role === "provider" && a.provider_id !== session.providerId) throw new HttpError(403, "You can only open notes for your own patients.");
  const [rec, history, packs] = await Promise.all([
    one("SELECT * FROM records WHERE ws = $1 AND appt_id = $2", [ws.slug, i.apptId]),
    q("SELECT day, provider_id, data FROM records WHERE ws = $1 AND patient_id = $2 AND appt_id <> $3 ORDER BY day DESC LIMIT 6", [ws.slug, a.patient_id, i.apptId]),
    q("SELECT service_id, total, used FROM packages WHERE ws = $1 AND patient_id = $2 AND used < total", [ws.slug, a.patient_id]),
  ]);
  if (session.role !== "frontdesk") return { record: rec, history, packages: packs };
  // the desk prints prescriptions; the doctor's findings and past notes stay with the doctor
  const r = rec as { data: Record<string, unknown> } | null;
  return { record: r ? { ...r, data: { ...r.data, findings: "" } } : null, history: [], packages: packs };
});

const saveRecord: O = op(z.object({ apptId: id, data: recordForm }), async ({ ws, session }: DeskCtx, i) => {
  const a = await getAppt(ws.slug, i.apptId);
  if (!a) throw new HttpError(404, "That visit is gone.");
  if (session.role === "frontdesk") throw new HttpError(403, "Only the doctor can write a prescription.");
  if (session.role === "provider" && a.provider_id !== session.providerId) throw new HttpError(403, "You can only write notes for your own patients.");
  await q(
    `INSERT INTO records (id, ws, patient_id, appt_id, provider_id, day, data, created_at, updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$8)
     ON CONFLICT (ws, appt_id) DO UPDATE SET data = EXCLUDED.data, updated_at = EXCLUDED.updated_at`,
    [newId("rc"), ws.slug, a.patient_id, a.id, a.provider_id, a.day, JSON.stringify(i.data), nowMs(ws)]
  );
  await logEvent(ws, "desk", `Visit note saved`);
});

/* ---------------- billing ---------------- */

const item = z.object({ name: z.string().trim().min(1).max(80), qty: z.number().int().min(1).max(100), price: money });

interface InvoiceRow {
  id: string;
  number: string;
  patient_id: string;
  appt_id: string | null;
  day: string;
  items: { name: string; qty: number; price: number }[];
  discount: number;
  tax: number;
  total: number;
  paid: number;
  void: boolean;
}

const BILL_SQL = `SELECT i.*, p.name AS patient_name, p.phone AS patient_phone, a.token FROM invoices i
  JOIN patients p ON p.ws = i.ws AND p.id = i.patient_id LEFT JOIN appointments a ON a.ws = i.ws AND a.id = i.appt_id`;

const bills: O = op(z.object({ filter: z.enum(["today", "due", "all"]).default("today"), search: z.string().max(60).default("") }), async ({ ws }: DeskCtx, i) => {
  const now = nowWall(ws);
  const [rows, unbilled, totals] = await Promise.all([
    q(
      `${BILL_SQL} WHERE i.ws = $1 AND ($2 = 'all' OR ($2 = 'today' AND i.day = $3) OR ($2 = 'due' AND i.paid < i.total AND i.void = FALSE))
       AND ($4 = '' OR p.name ILIKE '%' || $4 || '%' OR i.number ILIKE '%' || $4 || '%') ORDER BY i.created_at DESC LIMIT 100`,
      [ws.slug, i.filter, now.date, i.search]
    ),
    q(
      `${QUEUE_SQL} WHERE a.ws = $1 AND a.day = $2 AND a.status IN ('arrived','completed') AND a.price > 0
       AND NOT EXISTS (SELECT 1 FROM invoices i WHERE i.ws = a.ws AND i.appt_id = a.id AND i.void = FALSE) ORDER BY a.start_min`,
      [ws.slug, now.date]
    ),
    one<{ due: number; n: number }>("SELECT COALESCE(SUM(total - paid),0)::int AS due, COUNT(*)::int AS n FROM invoices WHERE ws = $1 AND void = FALSE AND paid < total", [ws.slug]),
  ]);
  return { rows, unbilled, due: totals?.due ?? 0, dueCount: totals?.n ?? 0 };
}, STAFF);

const makeBill: O = op(
  z.object({ patientId: id, apptId: id.optional(), items: z.array(item).min(1, "add at least one line").max(20), discount: money.default(0) }),
  async ({ ws }: DeskCtx, i) => {
    const p = await loadPatient(ws.slug, i.patientId);
    if (!p) throw new HttpError(404, "That patient is gone.");
    if (i.apptId) {
      const a = await getAppt(ws.slug, i.apptId);
      if (!a || a.patient_id !== i.patientId) throw new HttpError(400, "That visit belongs to someone else.");
      const has = await one("SELECT id FROM invoices WHERE ws = $1 AND appt_id = $2 AND void = FALSE", [ws.slug, i.apptId]);
      if (has) throw new HttpError(409, "This visit already has a bill.");
    }
    const sub = i.items.reduce((s, x) => s + x.qty * x.price, 0);
    if (sub > 10_000_000) throw new HttpError(400, "That bill is too large. Split it into smaller bills.");
    if (i.discount > sub) throw new HttpError(400, "The discount is more than the bill.");
    const tax = Math.round(((sub - i.discount) * ws.cfg.site.gstPct) / 100);
    const total = sub - i.discount + tax;
    for (let t = 0; t < 5; t++) {
      const n = await one<{ n: number }>("SELECT COUNT(*)::int AS n FROM invoices WHERE ws = $1", [ws.slug]);
      const number = `B-${String((n?.n ?? 0) + 1 + t).padStart(4, "0")}`;
      try {
        const rows = await q<InvoiceRow>(
          `INSERT INTO invoices (id, ws, number, patient_id, appt_id, day, items, discount, tax, total, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10,$11) RETURNING *`,
          [newId("in"), ws.slug, number, i.patientId, i.apptId ?? null, nowWall(ws).date, JSON.stringify(i.items), i.discount, tax, total, nowMs(ws)]
        );
        await logEvent(ws, "bill", `Bill ${number} for ${p.name}`, { amount: total });
        return rows[0];
      } catch (e) {
        if (!isUniqueViolation(e)) throw e;
        // the other desk billed this visit a moment ago
        if (i.apptId && (await one("SELECT id FROM invoices WHERE ws = $1 AND appt_id = $2 AND void = FALSE", [ws.slug, i.apptId]))) throw new HttpError(409, "This visit already has a bill.");
      }
    }
    throw new HttpError(409, "Could not number the bill. Please try again.");
  },
  STAFF
);

const pay: O = op(z.object({ invoiceId: id, amount: money.refine((n) => n > 0, "must be more than zero"), method }), async ({ ws, session }: DeskCtx, i) => {
  // the bill and the payment change together, and never past the total
  const row = await one<InvoiceRow>(
    `WITH u AS (
       UPDATE invoices SET paid = paid + $3 WHERE ws = $1 AND id = $2 AND void = FALSE AND paid + $3 <= total RETURNING *
     ), p AS (
       INSERT INTO payments (id, ws, invoice_id, amount, method, day, by_name, created_at) SELECT $4, u.ws, u.id, $3, $5, $6, $7, $8 FROM u
     )
     SELECT * FROM u`,
    [ws.slug, i.invoiceId, i.amount, newId("py"), i.method, nowWall(ws).date, session.name, nowMs(ws)]
  );
  if (!row) throw new HttpError(409, "That is more than what is left to pay.");
  const p = await loadPatient(ws.slug, row.patient_id);
  await logEvent(ws, "paid", `${p?.name ?? "Patient"} paid by ${i.method.toUpperCase()}`, { amount: i.amount });
  return row;
}, STAFF);

const voidBill: O = op(z.object({ id }), async ({ ws }: DeskCtx, i) => {
  const ok = await one("UPDATE invoices SET void = TRUE WHERE ws = $1 AND id = $2 AND paid = 0 RETURNING id", [ws.slug, i.id]);
  if (!ok) throw new HttpError(409, "A bill with a payment can't be cancelled.");
}, ["owner"]);

const sellPackage: O = op(z.object({ patientId: id, serviceId: id, total: z.number().int().min(2).max(30) }), async ({ ws }: DeskCtx, i) => {
  const [p, services] = await Promise.all([loadPatient(ws.slug, i.patientId), loadServices(ws.slug)]);
  if (!p || !services.some((s) => s.id === i.serviceId)) throw new HttpError(404, "That patient or treatment no longer exists.");
  await q("INSERT INTO packages (id, ws, patient_id, service_id, total, created_at) VALUES ($1,$2,$3,$4,$5,$6)", [newId("pk"), ws.slug, i.patientId, i.serviceId, i.total, nowMs(ws)]);
}, STAFF);

/* ---------------- day book ---------------- */

const daybook: O = op(z.object({ day }), async ({ ws }: DeskCtx, i) => {
  const [pays, exps, byMethod, week] = await Promise.all([
    q("SELECT y.id, y.amount, y.method, y.by_name, y.created_at, i.number, p.name AS patient_name FROM payments y JOIN invoices i ON i.ws = y.ws AND i.id = y.invoice_id JOIN patients p ON p.ws = y.ws AND p.id = i.patient_id WHERE y.ws = $1 AND y.day = $2 ORDER BY y.created_at DESC", [ws.slug, i.day]),
    q("SELECT * FROM expenses WHERE ws = $1 AND day = $2 ORDER BY created_at DESC", [ws.slug, i.day]),
    q<{ method: string; total: number }>("SELECT method, SUM(amount)::int AS total FROM payments WHERE ws = $1 AND day = $2 GROUP BY method", [ws.slug, i.day]),
    q<{ day: string; total: number }>("SELECT day, SUM(amount)::int AS total FROM payments WHERE ws = $1 AND day > $2 AND day <= $3 GROUP BY day ORDER BY day", [ws.slug, addDays(i.day, -14), i.day]),
  ]);
  return { pays, exps, byMethod, week };
}, STAFF);

const addExpense: O = op(
  z.object({ category: z.enum(["Medicines", "Salary", "Rent", "Electricity", "Equipment", "Marketing", "Other"]), note: z.string().trim().max(100).default(""), amount: money.refine((n) => n > 0, "must be more than zero"), method }),
  async ({ ws, session }: DeskCtx, i) => {
    await q("INSERT INTO expenses (id, ws, day, category, note, amount, method, by_name, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)", [newId("ex"), ws.slug, nowWall(ws).date, i.category, i.note, i.amount, i.method, session.name, nowMs(ws)]);
    await logEvent(ws, "desk", `Expense: ${i.category}`, { amount: i.amount });
  },
  STAFF
);

const removeExpense: O = op(z.object({ id }), async ({ ws }: DeskCtx, i) => {
  await q("DELETE FROM expenses WHERE ws = $1 AND id = $2 AND day = $3", [ws.slug, i.id, nowWall(ws).date]);
}, STAFF);

/* ---------------- stock ---------------- */

const stock: O = op(none, async ({ ws }: DeskCtx) => q("SELECT * FROM stock WHERE ws = $1 ORDER BY (qty > min_qty), name", [ws.slug]));

const saveStock: O = op(
  z.object({ id: id.optional(), name: z.string().trim().min(2).max(60), unit: z.string().trim().min(1).max(20), qty: z.number().int().min(0).max(100_000), minQty: z.number().int().min(0).max(100_000), expiry: z.union([z.literal(""), day]).default("") }),
  async ({ ws }: DeskCtx, i) => {
    await q(
      `INSERT INTO stock (id, ws, name, unit, qty, min_qty, expiry, updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (ws, id) DO UPDATE SET name = EXCLUDED.name, unit = EXCLUDED.unit, qty = EXCLUDED.qty, min_qty = EXCLUDED.min_qty, expiry = EXCLUDED.expiry, updated_at = EXCLUDED.updated_at`,
      [i.id ?? newId("st"), ws.slug, i.name, i.unit, i.qty, i.minQty, i.expiry, nowMs(ws)]
    );
  },
  STAFF
);

const moveStock: O = op(z.object({ id, by: z.number().int().min(-1000).max(1000) }), async ({ ws }: DeskCtx, i) => {
  const row = await one<{ name: string; qty: number; min_qty: number }>("UPDATE stock SET qty = qty + $3, updated_at = $4 WHERE ws = $1 AND id = $2 AND qty + $3 >= 0 RETURNING *", [ws.slug, i.id, i.by, nowMs(ws)]);
  if (!row) throw new HttpError(409, "There isn't that much left.");
  if (i.by < 0 && row.qty <= row.min_qty && row.qty - i.by > row.min_qty) await logEvent(ws, "stock", `${row.name} is running low (${row.qty} left)`);
  return row;
});

const removeStock: O = op(z.object({ id }), async ({ ws }: DeskCtx, i) => {
  await q("DELETE FROM stock WHERE ws = $1 AND id = $2", [ws.slug, i.id]);
}, STAFF);

/* ---------------- tasks ---------------- */

const addTask: O = op(z.object({ title: z.string().trim().min(2).max(120), who: z.enum(["owner", "frontdesk", "provider"]), due: day }), async ({ ws, session }: DeskCtx, i) => {
  if (session.role !== "owner" && i.who !== session.role) throw new HttpError(403, "You can add tasks for yourself.");
  await q("INSERT INTO tasks (id, ws, title, who, due, created_at) VALUES ($1,$2,$3,$4,$5,$6)", [newId("tk"), ws.slug, i.title, i.who, i.due, nowMs(ws)]);
});

const doneTask: O = op(z.object({ id, done: z.boolean() }), async ({ ws, session }: DeskCtx, i) => {
  await q("UPDATE tasks SET done = $3 WHERE ws = $1 AND id = $2 AND ($4 = 'owner' OR who = $4)", [ws.slug, i.id, i.done, session.role]);
});

/** The parts of the Today page that are about running the place. */
export async function todayExtras(ws: Workspace, role: Role) {
  const now = nowWall(ws);
  const [tasks, low, money_] = await Promise.all([
    q("SELECT * FROM tasks WHERE ws = $1 AND ((done = FALSE AND due <= $2) OR (done = TRUE AND due = $2)) AND ($3 = 'owner' OR who = $3) ORDER BY done, due, created_at LIMIT 12", [ws.slug, addDays(now.date, 1), role]),
    q("SELECT name, qty, unit FROM stock WHERE ws = $1 AND qty <= min_qty ORDER BY name LIMIT 6", [ws.slug]),
    one<{ got: number; spent: number; due: number }>(
      `SELECT (SELECT COALESCE(SUM(amount),0)::int FROM payments WHERE ws = $1 AND day = $2) AS got,
              (SELECT COALESCE(SUM(amount),0)::int FROM expenses WHERE ws = $1 AND day = $2) AS spent,
              (SELECT COALESCE(SUM(total - paid),0)::int FROM invoices WHERE ws = $1 AND void = FALSE) AS due`,
      [ws.slug, now.date]
    ),
  ]);
  return { tasks, low: role === "provider" ? [] : low, cash: role === "provider" ? null : money_ };
}

export const clinicOps: Record<string, O> = {
  queue, queueMove, walkIn, record, saveRecord, bills, bill, makeBill, pay, voidBill, sellPackage, daybook, addExpense, removeExpense, stock, saveStock, moveStock, removeStock, addTask, doneTask,
};
