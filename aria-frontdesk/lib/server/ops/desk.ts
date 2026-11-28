import "server-only";
import { z } from "zod";
import { freeSlots, openRanges } from "../../core/availability";
import { absMin, addDays, fmtWhen, isValidDate } from "../../core/time";
import { phoneKey } from "../../agent/nlu";
import type { Role } from "../../core/types";
import { DEMO_MODE } from "../auth";
import { AUTOMATION_INFO, campaignAudience, runCampaign, tick } from "../automations";
import { book, BookingError, findOrCreatePatient, getAppt, logBooked, reschedule, setStatus, withoutAppt } from "../booking";
import { isUniqueViolation, one, q } from "../db";
import { newId } from "../ids";
import { addMessage, getConv, listMessages } from "../messaging";
import { sendConfirmation } from "../notices";
import { openOffer } from "../offers";
import { atRisk } from "../calls";
import { buildReport } from "../reports";
import { checkIn, todayExtras, useSitting } from "./clinic";
import { HttpError, none, op, type DeskCtx, type Op } from "../rpc";
import {
  isAfterHours, loadBusy, loadPatient, loadProviders, loadServices, logEvent, nowMs, nowWall, saveConfig, type ApptRow, type PatientRow,
} from "../workspace";

const date = z.string().refine(isValidDate, "is not a date");
const id = z.string().min(1).max(60);
type O = Op<DeskCtx>;
const STAFF: Role[] = ["owner", "frontdesk"];

/** The patient's private link stays with the people who may change bookings. */
function forRole<T extends object>(role: Role, rows: T[]): T[] {
  return role === "provider" ? rows.map((r) => ({ ...r, token: "" })) : rows;
}

const APPT_JOIN = `SELECT a.*, p.name AS patient_name, p.phone AS patient_phone,
  (SELECT i.id FROM invoices i WHERE i.ws = a.ws AND i.appt_id = a.id AND i.void = FALSE LIMIT 1) AS invoice_id
  FROM appointments a JOIN patients p ON p.ws = a.ws AND p.id = a.patient_id`;

async function openSettings(ctx: DeskCtx) {
  const { ws, session } = ctx;
  const [services, providers, counts] = await Promise.all([
    loadServices(ws.slug),
    loadProviders(ws.slug),
    one<{ n: number; urgent: number }>(
      "SELECT COUNT(*)::int AS n, COUNT(*) FILTER (WHERE urgent)::int AS urgent FROM conversations WHERE ws = $1 AND status = 'needs_human'", [ws.slug]
    ),
  ]);
  return {
    slug: ws.slug, cfg: { ...ws.cfg, site: { ...ws.cfg.site, photo: "" } }, services, providers,
    session: { name: session.name, role: session.role, providerId: session.providerId },
    now: nowWall(ws), nowMs: nowMs(ws), afterHours: isAfterHours(ws), demo: DEMO_MODE,
    needsHuman: counts?.n ?? 0, urgent: counts?.urgent ?? 0,
  };
}

/* ---------------- today ---------------- */

const today: O = op(none, async ({ ws, session }: DeskCtx) => {
  await tick(ws);
  const now = nowWall(ws);
  const mine = session.role === "provider" ? session.providerId : null;
  const [schedule, attention, feed, offers, report, wait] = await Promise.all([
    q(`${APPT_JOIN} WHERE a.ws = $1 AND a.day = $2 AND a.status <> 'cancelled' AND ($3::text IS NULL OR a.provider_id = $3) ORDER BY a.start_min`, [ws.slug, now.date, mine]),
    q("SELECT c.id, c.channel, c.reason, c.urgent, c.last_at, p.name FROM conversations c LEFT JOIN patients p ON p.ws = c.ws AND p.id = c.patient_id WHERE c.ws = $1 AND c.status = 'needs_human' ORDER BY c.urgent DESC, c.last_at DESC LIMIT 8", [ws.slug]),
    q("SELECT id::text AS id, kind, body, amount, created_at FROM events WHERE ws = $1 ORDER BY created_at DESC, id DESC LIMIT 14", [ws.slug]),
    q("SELECT o.id, o.service_id, o.day, o.start_min, o.offered_at, p.name FROM offers o LEFT JOIN patients p ON p.ws = o.ws AND p.id = o.current_patient WHERE o.ws = $1 AND o.status = 'open' ORDER BY o.day, o.start_min LIMIT 5", [ws.slug]),
    buildReport(ws, 30),
    one<{ n: number }>("SELECT COUNT(*)::int AS n FROM waitlist WHERE ws = $1 AND status IN ('waiting','offered')", [ws.slug]),
  ]);
  const overnight = await one<{ n: number; total: number }>(
    "SELECT COUNT(*)::int AS n, COALESCE(SUM(price),0)::int AS total FROM appointments WHERE ws = $1 AND by_aria AND created_at >= $2 AND status <> 'cancelled'",
    [ws.slug, nowMs(ws) - 24 * 3_600_000]
  );
  // money totals are the owner's; a clinician also doesn't get the clinic-wide activity
  const owner = session.role === "owner";
  const clinician = session.role === "provider";
  return {
    schedule: forRole(session.role, schedule),
    attention: clinician ? [] : attention,
    feed: clinician ? [] : feed,
    offers: clinician ? [] : offers,
    waiting: wait?.n ?? 0,
    last24: owner ? overnight : null,
    report: owner ? report : null,
    risk: clinician ? [] : await atRisk(ws),
    extras: await todayExtras(ws, session.role),
  };
});

/* ---------------- inbox ---------------- */

const inbox: O = op(z.object({ filter: z.enum(["all", "needs_human", "booked", "open", "closed"]).default("all"), search: z.string().max(60).default("") }), async ({ ws }: DeskCtx, i) => {
  await tick(ws);
  return q(
    `SELECT c.id, c.channel, c.status, c.reason, c.urgent, c.unread, c.ai_on, c.campaign, c.last_at, p.name, p.phone,
       m.body AS last_body, m.author AS last_author
     FROM conversations c LEFT JOIN patients p ON p.ws = c.ws AND p.id = c.patient_id
     LEFT JOIN LATERAL (SELECT body, author FROM messages m WHERE m.ws = c.ws AND m.conv_id = c.id ORDER BY m.id DESC LIMIT 1) m ON TRUE
     WHERE c.ws = $1 AND m.body IS NOT NULL AND (c.visitor IS NULL OR EXISTS (SELECT 1 FROM messages x WHERE x.ws = c.ws AND x.conv_id = c.id AND x.author = 'patient')) AND ($2 = 'all' OR c.status = $2)
       AND ($3 = '' OR p.name ILIKE '%' || $3 || '%' OR p.phone_key LIKE '%' || $4 || '%')
     ORDER BY (c.status = 'needs_human') DESC, c.urgent DESC, c.last_at DESC LIMIT 80`,
    [ws.slug, i.filter, i.search, phoneKey(i.search) || "-"]
  );
}, STAFF);

const thread: O = op(z.object({ id }), async ({ ws }: DeskCtx, i) => {
  const conv = await getConv(ws.slug, i.id);
  if (!conv) throw new HttpError(404, "That conversation is gone.");
  const [messages, patient, appts] = await Promise.all([
    listMessages(ws.slug, conv.id),
    conv.patient_id ? loadPatient(ws.slug, conv.patient_id) : Promise.resolve(null),
    conv.patient_id ? q<ApptRow>("SELECT * FROM appointments WHERE ws = $1 AND patient_id = $2 ORDER BY day DESC, start_min DESC LIMIT 6", [ws.slug, conv.patient_id]) : Promise.resolve([] as ApptRow[]),
  ]);
  if (conv.unread > 0) await q("UPDATE conversations SET unread = 0 WHERE ws = $1 AND id = $2", [ws.slug, conv.id]);
  const { state, visitor: _v, ...rest } = conv;
  // a number typed into the website is a claim: show who they say they are, not that person's record
  const verified = !conv.visitor;
  const safe = patient && !verified ? { ...patient, notes: "" } : patient;
  return { conv: { ...rest, lang: state.lang, ask: state.ask, verified }, messages, patient: safe, appts: verified ? appts : appts.filter((a) => a.created_at >= conv.created_at) };
}, STAFF);

const reply: O = op(z.object({ id, text: z.string().trim().min(1).max(1000) }), async ({ ws, session }: DeskCtx, i) => {
  const conv = await getConv(ws.slug, i.id);
  if (!conv) throw new HttpError(404, "That conversation is gone.");
  await addMessage(ws, conv.id, "staff", i.text, { staff: session.name });
  // a person has taken over: Aria goes quiet until they hand it back
  await q("UPDATE conversations SET ai_on = FALSE, unread = 0, status = 'open', reason = '', urgent = FALSE WHERE ws = $1 AND id = $2", [ws.slug, conv.id]);
}, STAFF);

const convAction: O = op(z.object({ id, action: z.enum(["takeover", "handback", "close", "reopen"]) }), async ({ ws, session }: DeskCtx, i) => {
  const conv = await getConv(ws.slug, i.id);
  if (!conv) throw new HttpError(404, "That conversation is gone.");
  const sql: Record<typeof i.action, string> = {
    takeover: "ai_on = FALSE",
    handback: "ai_on = TRUE, status = 'open', reason = '', urgent = FALSE",
    close: "status = 'closed', reason = '', urgent = FALSE, unread = 0, ai_on = TRUE",
    reopen: "status = 'open'",
  };
  await q(`UPDATE conversations SET ${sql[i.action]} WHERE ws = $1 AND id = $2`, [ws.slug, conv.id]);
  const note: Record<typeof i.action, string> = {
    takeover: `${session.name} joined. Aria is paused.`,
    handback: "Handed back to Aria.",
    close: `Closed by ${session.name}.`,
    reopen: "Reopened.",
  };
  await addMessage(ws, conv.id, "system", note[i.action]);
}, STAFF);

/* ---------------- calendar ---------------- */

const calendar: O = op(z.object({ from: date, days: z.number().int().min(1).max(14) }), async ({ ws, session }: DeskCtx, i) => {
  await tick(ws);
  const to = addDays(i.from, i.days - 1);
  const [appts, offers] = await Promise.all([
    q(`${APPT_JOIN} WHERE a.ws = $1 AND a.day >= $2 AND a.day <= $3 AND ($4::text IS NULL OR a.provider_id = $4) ORDER BY a.day, a.start_min`, [ws.slug, i.from, to, session.role === "provider" ? session.providerId : null]),
    q("SELECT o.*, p.name FROM offers o LEFT JOIN patients p ON p.ws = o.ws AND p.id = o.current_patient WHERE o.ws = $1 AND o.day >= $2 AND o.day <= $3 AND o.status = 'open'", [ws.slug, i.from, to]),
  ]);
  const hours = Array.from({ length: i.days }, (_, n) => addDays(i.from, n)).map((d) => ({ date: d, ranges: openRanges(ws.cfg, d) }));
  return { appts: forRole(session.role, appts), offers, hours };
});

const slots: O = op(z.object({ serviceId: id, date, providerId: id.optional(), movingId: id.optional() }), async ({ ws }: DeskCtx, i) => {
  const [services, providers, busy] = await Promise.all([loadServices(ws.slug), loadProviders(ws.slug), loadBusy(ws.slug, i.date, 0)]);
  const service = services.find((s) => s.id === i.serviceId);
  if (!service) throw new HttpError(404, "That treatment no longer exists.");
  const moving = i.movingId ? await getAppt(ws.slug, i.movingId) : null;
  const open = moving ? withoutAppt(busy, moving) : busy;
  return freeSlots({ cfg: ws.cfg, service, providers, busy: open, date: i.date, now: nowWall(ws), providerId: i.providerId, step: 15 });
});

const bookDesk: O = op(
  z.object({
    patientId: id.optional(),
    name: z.string().trim().max(60).optional(),
    phone: z.string().trim().max(30).optional(),
    serviceId: id, providerId: id, date, min: z.number().int().min(0).max(1439), note: z.string().max(200).default(""),
  }),
  async ({ ws }: DeskCtx, i) => {
    const [services, providers] = await Promise.all([loadServices(ws.slug), loadProviders(ws.slug)]);
    const service = services.find((s) => s.id === i.serviceId);
    if (!service) throw new HttpError(404, "That treatment no longer exists.");
    let patient: PatientRow | null = i.patientId ? await loadPatient(ws.slug, i.patientId) : null;
    if (!patient) {
      if (!i.name) throw new HttpError(400, "Add the patient's name.");
      if (!i.phone || phoneKey(i.phone).length < 10) throw new HttpError(400, "Add a phone number with at least 10 digits.");
      patient = await findOrCreatePatient(ws, { name: i.name, contact: i.phone, source: "desk" });
    }
    const row = await book(ws, providers, { patient, service, providerId: i.providerId, date: i.date, min: i.min, source: "staff", channel: "desk", byAria: false, note: i.note });
    await logBooked(ws, row, patient, service);
    await sendConfirmation(ws, row, patient, service, providers.find((p) => p.id === row.provider_id));
    return row;
  },
  STAFF
);

const moveAppt: O = op(z.object({ id, providerId: id, date, min: z.number().int().min(0).max(1439) }), async ({ ws }: DeskCtx, i) => {
  const [services, providers, before] = await Promise.all([loadServices(ws.slug), loadProviders(ws.slug), getAppt(ws.slug, i.id)]);
  const service = services.find((s) => s.id === before?.service_id);
  if (!before || !service) throw new HttpError(404, "That booking is gone.");
  const row = await reschedule(ws, providers, service, i.id, i);
  const p = await loadPatient(ws.slug, row.patient_id);
  await logEvent(ws, "moved", `${p?.name ?? "Patient"} moved to ${fmtWhen(row.day, row.start_min, nowWall(ws).date, ws.cfg.locale)} by the desk`);
  if (p) await sendConfirmation(ws, row, p, service, providers.find((x) => x.id === row.provider_id));
  return row;
}, STAFF);

const apptStatus: O = op(z.object({ id, status: z.enum(["booked", "confirmed", "arrived", "completed", "no_show", "cancelled"]) }), async ({ ws, session }: DeskCtx, i) => {
  const cur = await getAppt(ws.slug, i.id);
  if (!cur) throw new HttpError(404, "That booking is gone.");
  if (session.role === "provider" && cur.provider_id !== session.providerId) throw new HttpError(403, "You can only update your own appointments.");
  if ((i.status === "arrived" || i.status === "completed") && cur.day > nowWall(ws).date) throw new BookingError("invalid", "This visit is on a later day.");
  if (i.status === "no_show" && absMin({ date: cur.day, min: cur.start_min }) > absMin(nowWall(ws))) {
    throw new BookingError("invalid", "This visit hasn't started yet.");
  }
  const row = i.status === "arrived" ? await checkIn(ws, i.id) : await setStatus(ws, i.id, i.status);
  const p = await loadPatient(ws.slug, row.patient_id);
  const words: Record<string, string> = { cancelled: "cancelled by the desk", no_show: "did not come", arrived: "arrived", completed: "visit completed", confirmed: "confirmed by the desk", booked: "set back to booked" };
  await logEvent(ws, i.status === "cancelled" ? "cancelled" : "desk", `${p?.name ?? "Patient"}: ${words[i.status]}`, { amount: i.status === "completed" ? row.price : 0 });
  if (i.status === "cancelled") await openOffer(ws, row);
  if (i.status === "completed" && cur.status !== "completed") await useSitting(ws, row);
  return row;
});

/* ---------------- patients ---------------- */

const patients: O = op(z.object({ search: z.string().max(60).default(""), status: z.enum(["all", "active", "lead", "dormant"]).default("all") }), async ({ ws }: DeskCtx, i) => {
  const rows = await q(
    `SELECT p.*, (SELECT COUNT(*)::int FROM appointments a WHERE a.ws = p.ws AND a.patient_id = p.id AND a.status = 'completed') AS visits,
       (SELECT COALESCE(SUM(price),0)::int FROM appointments a WHERE a.ws = p.ws AND a.patient_id = p.id AND a.status = 'completed') AS spent,
       (SELECT MIN(day) FROM appointments a WHERE a.ws = p.ws AND a.patient_id = p.id AND a.day >= $4 AND a.status IN ('booked','confirmed')) AS next_day
     FROM patients p WHERE p.ws = $1 AND ($2 = 'all' OR p.status = $2) AND ($3 = '' OR p.name ILIKE '%' || $3 || '%' OR p.phone_key LIKE '%' || $5 || '%' OR p.email ILIKE '%' || $3 || '%')
     ORDER BY next_day NULLS LAST, p.name LIMIT 300`,
    [ws.slug, i.status, i.search, nowWall(ws).date, phoneKey(i.search) || "-"]
  );
  const counts = await q<{ status: string; n: number }>("SELECT status, COUNT(*)::int AS n FROM patients WHERE ws = $1 GROUP BY status", [ws.slug]);
  return { rows, counts };
});

const patient: O = op(z.object({ id }), async ({ ws, session }: DeskCtx, i) => {
  const p = await loadPatient(ws.slug, i.id);
  if (!p) throw new HttpError(404, "That patient is gone.");
  const [appts, convs] = await Promise.all([
    q("SELECT * FROM appointments WHERE ws = $1 AND patient_id = $2 ORDER BY day DESC, start_min DESC LIMIT 30", [ws.slug, i.id]),
    q("SELECT id, channel, status, last_at FROM conversations WHERE ws = $1 AND patient_id = $2 ORDER BY last_at DESC LIMIT 6", [ws.slug, i.id]),
  ]);
  return { patient: p, appts: forRole(session.role, appts), convs };
});

const patientForm = z.object({
  id: id.optional(),
  name: z.string().trim().min(2, "needs at least 2 letters").max(60),
  phone: z.string().trim().max(30).default(""),
  email: z.union([z.literal(""), z.email("is not an email address")]).default(""),
  notes: z.string().max(500).default(""),
  opted_out: z.boolean().default(false),
});

const savePatient: O = op(patientForm, async ({ ws }: DeskCtx, i) => {
  const key = i.phone ? phoneKey(i.phone) : "";
  if (i.phone && key.length < 10) throw new HttpError(400, "The phone number needs at least 10 digits.");
  if (!i.phone && !i.email) throw new HttpError(400, "Add a phone number or an email.");
  try {
    if (i.id) {
      await q("UPDATE patients SET name = $3, phone = $4, phone_key = $5, email = $6, notes = $7, opted_out = $8 WHERE ws = $1 AND id = $2", [ws.slug, i.id, i.name, i.phone, key, i.email, i.notes, i.opted_out]);
      return { id: i.id };
    }
    const pid = newId("pt");
    await q("INSERT INTO patients (id, ws, name, phone, phone_key, email, notes, status, source, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,'lead','desk',$8)", [pid, ws.slug, i.name, i.phone, key, i.email, i.notes, nowMs(ws)]);
    return { id: pid };
  } catch (e) {
    if (isUniqueViolation(e)) throw new HttpError(409, "Another patient already has this phone number.");
    throw e;
  }
}, STAFF);

/** Paste of "name, phone, interest" lines from an old list. */
const importLeads: O = op(z.object({ text: z.string().max(200_000) }), async ({ ws }: DeskCtx, i) => {
  const services = await loadServices(ws.slug);
  const lines = i.text.split(/\r?\n/).map((l) => l.split(/[,;\t]/).map((c) => c.trim().replace(/^"|"$/g, ""))).filter((c) => c.length >= 2).slice(0, 1000);
  let added = 0;
  let skipped = 0;
  for (const [name, phone, interest] of lines) {
    const key = phoneKey(phone);
    if (key.length < 10 || name.length < 2) {
      skipped++;
      continue;
    }
    const s = interest ? services.find((x) => x.name.toLowerCase().includes(interest.toLowerCase()) || x.aliases.some((a) => a === interest.toLowerCase())) : undefined;
    const r = await q(
      `INSERT INTO patients (id, ws, name, phone, phone_key, status, source, interest, created_at) VALUES ($1,$2,$3,$4,$5,'dormant','import',$6,$7)
       ON CONFLICT (ws, phone_key) WHERE phone_key <> '' DO NOTHING RETURNING id`,
      [newId("pt"), ws.slug, name.slice(0, 60), phone.slice(0, 30), key, s?.id ?? null, nowMs(ws) - 90 * 86_400_000]
    );
    if (r.length) added++;
    else skipped++;
  }
  await logEvent(ws, "desk", `Imported ${added} old enquiries`);
  return { added, skipped };
}, STAFF);

/* ---------------- waitlist ---------------- */

const waitlist: O = op(none, async ({ ws }: DeskCtx) => {
  await tick(ws);
  const [waiting, offers] = await Promise.all([
    q("SELECT w.*, p.name, p.phone FROM waitlist w JOIN patients p ON p.ws = w.ws AND p.id = w.patient_id WHERE w.ws = $1 AND w.status IN ('waiting','offered') ORDER BY w.created_at", [ws.slug]),
    q("SELECT o.*, p.name, GREATEST(jsonb_array_length(o.tried) - 1, 0) AS asked FROM offers o LEFT JOIN patients p ON p.ws = o.ws AND p.id = o.current_patient WHERE o.ws = $1 ORDER BY o.created_at DESC LIMIT 12", [ws.slug]),
  ]);
  return { waiting, offers };
}, STAFF);

const waitAdd: O = op(z.object({ patientId: id, serviceId: id }), async ({ ws }: DeskCtx, i) => {
  const dup = await one("SELECT id FROM waitlist WHERE ws = $1 AND patient_id = $2 AND service_id = $3 AND status IN ('waiting','offered')", [ws.slug, i.patientId, i.serviceId]);
  if (dup) throw new HttpError(409, "They are already on this waitlist.");
  await q("INSERT INTO waitlist (id, ws, patient_id, service_id, created_at) VALUES ($1,$2,$3,$4,$5)", [newId("wl"), ws.slug, i.patientId, i.serviceId, nowMs(ws)]);
}, STAFF);

const waitRemove: O = op(z.object({ id }), async ({ ws }: DeskCtx, i) => {
  await q("DELETE FROM waitlist WHERE ws = $1 AND id = $2", [ws.slug, i.id]);
}, STAFF);

/* ---------------- automations ---------------- */

const automations: O = op(none, async ({ ws }: DeskCtx) => {
  const since = nowMs(ws) - 30 * 86_400_000;
  const [sent, booked, wb, rc] = await Promise.all([
    q<{ kind: string; n: number }>("SELECT kind, COUNT(*)::int AS n FROM events WHERE ws = $1 AND created_at >= $2 AND kind IN ('reminder','offer','winback','recall','review','missed','call') GROUP BY kind", [ws.slug, since]),
    q<{ source: string; n: number; total: number }>("SELECT source, COUNT(*)::int AS n, SUM(price)::int AS total FROM appointments WHERE ws = $1 AND created_at >= $2 AND status <> 'cancelled' GROUP BY source", [ws.slug, since]),
    campaignAudience(ws, "winback"),
    campaignAudience(ws, "recall"),
  ]);
  return { info: AUTOMATION_INFO, on: ws.cfg.automations, sent, booked, audience: { winback: wb, recall: rc } };
}, STAFF);

const toggle: O = op(z.object({ key: z.enum(["reminder24", "reminder2", "callConfirm", "fill", "missedCall", "winback", "recall", "review"]), on: z.boolean() }), async ({ ws }: DeskCtx, i) => {
  await saveConfig(ws.slug, { ...ws.cfg, automations: { ...ws.cfg.automations, [i.key]: i.on } });
}, ["owner"]);

const campaign: O = op(z.object({ key: z.enum(["winback", "recall"]), limit: z.number().int().min(1).max(25) }), async ({ ws }: DeskCtx, i) => {
  return { sent: await runCampaign(ws, i.key, i.limit) };
}, STAFF);

/* ---------------- reports ---------------- */

const report: O = op(z.object({ days: z.union([z.literal(7), z.literal(30)]) }), async ({ ws }: DeskCtx, i) => buildReport(ws, i.days), ["owner"]);

export const deskOps: Record<string, O> = {
  boot: op(none, (ctx: DeskCtx) => openSettings(ctx)),
  today, inbox, thread, reply, convAction, calendar, slots, book: bookDesk, moveAppt, apptStatus, patients, patient, savePatient,
  importLeads, waitlist, waitAdd, waitRemove, automations, toggle, campaign, report,
};

export type { ApptRow };
