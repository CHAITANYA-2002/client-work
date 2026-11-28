import "server-only";
import { z } from "zod";
import { checkPin, DEMO_MODE, limited, setSession, studioOpen, unlockStudio } from "../auth";
import type { Role } from "../../core/types";
import { one, q } from "../db";
import { addMessage, convForPatient } from "../messaging";
import { DATA_TABLES } from "../schema";
import { guardRate, HttpError, none, op, openWorkspace, type Op } from "../rpc";
import { createWorkspace, DEMO_PIN, ensurePresets, resetWorkspace } from "../seed";
import { isPreset, PRESETS } from "../../packs";
import { absMin, fmtWhen } from "../../core/time";
import { getAppt, setStatus } from "../booking";
import { atRisk, startConfirmCall } from "../calls";
import { loadPatient, loadServices, logEvent, nowWall, type ApptRow } from "../workspace";
import { openOffer } from "../offers";
import { runCampaign } from "../automations";

type O = Op<null>;
const slug = z.string().regex(/^[a-z0-9-]{2,40}$/);

/** Studio actions: demos must be on, and unlocked where a PIN is set. */
async function studio(): Promise<void> {
  if (!DEMO_MODE) throw new HttpError(403, "Demos are off.");
  if (!(await studioOpen())) throw new HttpError(401, "Enter the studio PIN.");
}

/** The ready-made clinics can be tried by anyone; a client's own demo needs the studio. */
async function studioFor(slugName: string): Promise<void> {
  if (!DEMO_MODE) throw new HttpError(403, "Demos are off.");
  if (!isPreset(slugName)) await studio();
}

const unlock: O = op(z.object({ pin: z.string().min(1).max(40) }), async (_c, i) => {
  if (!DEMO_MODE) throw new HttpError(403, "Demos are off.");
  await guardRate("unlock", 8, 600_000);
  if (!(await unlockStudio(i.pin))) throw new HttpError(401, "That PIN is not right.");
});

interface StaffRow {
  id: string;
  name: string;
  role: Role;
  provider_id: string | null;
  pin_hash: string;
}

const login: O = op(z.object({ slug, staffId: z.string().max(40), pin: z.string().max(12).optional() }), async (_c, i) => {
  await guardRate("login", 30);
  if (DEMO_MODE) await studioFor(i.slug);
  const ws = await openWorkspace(i.slug);
  const s = await one<StaffRow>("SELECT * FROM staff WHERE ws = $1 AND id = $2", [ws.slug, i.staffId]);
  if (!s) throw new HttpError(404, "That team member doesn't exist.");
  if (!DEMO_MODE) {
    // five wrong tries lock this person out for fifteen minutes
    if (limited(`pin:${ws.slug}:${s.id}`, 5, 900_000)) throw new HttpError(429, "Too many tries. Wait 15 minutes.");
    // the demo PIN never opens a live clinic
    if (!i.pin || i.pin === DEMO_PIN || !checkPin(i.pin, s.pin_hash)) throw new HttpError(401, "That PIN is not right.");
  }
  await setSession({ ws: ws.slug, staffId: s.id, name: s.name, role: s.role, providerId: s.provider_id });
  return { role: s.role };
});

const staff: O = op(z.object({ slug }), async (_c, i) => {
  const ws = await openWorkspace(i.slug);
  const rows = await q<StaffRow>("SELECT id, name, role FROM staff WHERE ws = $1 ORDER BY CASE role WHEN 'owner' THEN 0 WHEN 'frontdesk' THEN 1 ELSE 2 END", [ws.slug]);
  return { clinic: ws.cfg.clinicName, brand: ws.cfg.brand, demo: DEMO_MODE, staff: rows };
});

const list: O = op(none, async () => {
  if (!DEMO_MODE) throw new HttpError(403, "Demos are off.");
  await ensurePresets();
  const open = await studioOpen();
  const rows = await q<{ slug: string; config: { clinicName: string; brand: string; vertical: string; city: string; region: string }; is_preset: boolean }>(
    "SELECT slug, config, is_preset FROM workspaces WHERE is_preset OR $1 ORDER BY is_preset DESC, created_at DESC LIMIT 60",
    [open]
  );
  const demos = rows.map((r) => ({
    slug: r.slug, name: r.config.clinicName, brand: r.config.brand, vertical: r.config.vertical, city: r.config.city, region: r.config.region,
    preset: r.is_preset, blurb: PRESETS.find((p) => p.slug === r.slug)?.blurb ?? "",
  }));
  return { open, demos };
});

const create: O = op(
  z.object({
    clinicName: z.string().trim().min(3, "needs at least 3 letters").max(60),
    vertical: z.enum(["medspa", "dental", "skin"]),
    region: z.enum(["us", "in"]),
    city: z.string().trim().max(40).default(""),
    phone: z.string().trim().max(30).default(""),
    address: z.string().trim().max(120).default(""),
    brand: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    hinglish: z.boolean().optional(),
  }),
  async (_c, i) => {
    await studio();
    await guardRate("create", 10, 600_000);
    const base = i.clinicName.normalize("NFD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) || "clinic";
    let s = base.length < 2 ? `${base}-clinic` : base;
    for (let n = 2; await one("SELECT slug FROM workspaces WHERE slug = $1", [s]); n++) s = `${base}-${n}`;
    await createWorkspace(s, i, false);
    return { slug: s };
  }
);

const remove: O = op(z.object({ slug }), async (_c, i) => {
  await studio();
  if (PRESETS.some((p) => p.slug === i.slug)) throw new HttpError(400, "The ready-made clinics can't be removed.");
  await resetWorkspace(i.slug);
  for (const t of [...DATA_TABLES, "staff"]) {
    await q(`DELETE FROM ${t} WHERE ws = $1`, [i.slug]);
  }
  await q("DELETE FROM workspaces WHERE slug = $1 AND is_preset = FALSE", [i.slug]);
});

const reset: O = op(z.object({ slug }), async (_c, i) => {
  await studioFor(i.slug);
  await guardRate("reset", 12);
  await openWorkspace(i.slug);
  await resetWorkspace(i.slug, true);
});

/* ---------------- one-tap story moments for the presenter ---------------- */

/** A patient texts to cancel a visit today, so the freed chair gets offered out. */
const storyCancel: O = op(z.object({ slug }), async (_c, i) => {
  await studioFor(i.slug);
  const ws = await openWorkspace(i.slug);
  const now = nowWall(ws);
  const rows = await q<ApptRow>(
    `SELECT a.* FROM appointments a WHERE a.ws = $1 AND a.day >= $2 AND a.status IN ('booked','confirmed') AND a.price > 0
       AND EXISTS (SELECT 1 FROM waitlist w WHERE w.ws = a.ws AND w.service_id = a.service_id AND w.status = 'waiting' AND w.patient_id <> a.patient_id)
     ORDER BY a.day, a.start_min LIMIT 30`,
    [ws.slug, now.date]
  );
  const a = rows.find((r) => absMin({ date: r.day, min: r.start_min }) > absMin(now) + 60);
  if (!a) throw new HttpError(409, "There is no upcoming visit with people on its waitlist. Reset the demo and try again.");
  const p = await loadPatient(ws.slug, a.patient_id);
  const s = (await loadServices(ws.slug)).find((x) => x.id === a.service_id);
  if (!p || !s) throw new HttpError(409, "That visit has changed. Try again.");
  const conv = await convForPatient(ws, p.id, ws.cfg.messaging);
  const w = fmtWhen(a.day, a.start_min, now.date, ws.cfg.locale, ws.cfg.hinglish ? "hi" : "en");
  await addMessage(ws, conv.id, "patient", ws.cfg.hinglish ? "Sorry, aaj nahi aa paungi. Cancel kar dijiye." : "So sorry, something came up. I need to cancel.");
  const row = await setStatus(ws, a.id, "cancelled");
  await addMessage(ws, conv.id, "aria", ws.cfg.hinglish ? `Ho gaya, aapka ${s.name} (${w}) cancel hai. Jab dobara aana ho, bas message kar dijiye.` : `Done, your ${s.name} ${w} is cancelled. Whenever you're ready to rebook, just message me.`);
  await logEvent(ws, "cancelled", `${p.name} cancelled ${s.name}`, { amount: a.price });
  await openOffer(ws, row);
  const offer = await one<{ current_patient: string | null }>("SELECT current_patient FROM offers WHERE ws = $1 AND from_appt = $2", [ws.slug, a.id]);
  const to = offer?.current_patient ? await loadPatient(ws.slug, offer.current_patient) : null;
  return { cancelledBy: p.name, service: s.name, when: w, offeredTo: to ? { id: to.id, name: to.name } : null };
});

const storyWinback: O = op(z.object({ slug }), async (_c, i) => {
  await studioFor(i.slug);
  const ws = await openWorkspace(i.slug);
  const sent = await runCampaign(ws, "winback", 3);
  // of those just written to, show the one whose treatment is shortest and so easiest to fit in
  const recent = await q<{ patient_id: string; name: string; interest: string | null }>(
    "SELECT c.patient_id, p.name, p.interest FROM conversations c JOIN patients p ON p.ws = c.ws AND p.id = c.patient_id WHERE c.ws = $1 AND c.campaign = 'winback' ORDER BY c.last_at DESC LIMIT 3", [ws.slug]
  );
  const services = await loadServices(ws.slug);
  const mins = (id: string | null) => services.find((s) => s.id === id)?.durationMin ?? 999;
  const last = [...recent].sort((a, b) => mins(a.interest) - mins(b.interest))[0];
  return { sent, patient: last ? { id: last.patient_id, name: last.name } : null };
});

/** Someone who has an unanswered reminder right now, for the reminder story. */
const storyReminder: O = op(z.object({ slug }), async (_c, i) => {
  await studioFor(i.slug);
  const ws = await openWorkspace(i.slug);
  const r = await one<{ patient_id: string; name: string }>(
    `SELECT c.patient_id, p.name FROM conversations c JOIN patients p ON p.ws = c.ws AND p.id = c.patient_id
     WHERE c.ws = $1 AND c.campaign = 'reminder' AND c.state->>'ask' = 'reminder' ORDER BY c.last_at DESC LIMIT 1`, [ws.slug]
  );
  return { patient: r ? { id: r.patient_id, name: r.name } : null };
});

/** Aria phones someone who hasn't confirmed, so the presenter can pick up as the patient. */
const storyCall: O = op(z.object({ slug }), async (_c, i) => {
  await studioFor(i.slug);
  const ws = await openWorkspace(i.slug);
  for (const r of (await atRisk(ws)).slice(0, 10)) {
    const [a, p] = await Promise.all([getAppt(ws.slug, r.id), loadPatient(ws.slug, r.patient_id)]);
    if (a && p && (await startConfirmCall(ws, a, p))) return { patient: { id: p.id, name: p.name } };
  }
  throw new HttpError(409, "Everyone due today and tomorrow has confirmed. Start the demo fresh to try again.");
});

export const demoOps: Record<string, O> = { login, unlock, staff, list, create, remove, reset, storyCancel, storyWinback, storyReminder, storyCall };
