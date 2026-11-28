import "server-only";
import { z } from "zod";
import type { Role } from "../../core/types";
import { VIA } from "../../core/site";
import { one, q } from "../db";
import { newId } from "../ids";
import { HttpError, none, op, type DeskCtx, type Op } from "../rpc";
import { qrSvg, shareBase } from "../share";
import { atRisk, MAX_TRIES, startConfirmCall, type CallRow } from "../calls";
import { getAppt } from "../booking";
import { voiceReady } from "../voice";
import { loadPatient, logEvent, nowMs, nowWall, saveConfig, type Workspace } from "../workspace";

type O = Op<DeskCtx>;
const STAFF: Role[] = ["owner", "frontdesk"];
const id = z.string().min(1).max(60);

/** Small photos only, and only real image data: never a link to somewhere else. */
const IMAGE = z.string().max(190_000, "is too large").regex(/^(data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+)?$/, "must be a JPG, PNG or WebP photo");

export interface CaseData {
  title: string;
  titleDv: string;
  story: string;
  storyDv: string;
  serviceId: string;
  sittings: string;
  weeks: string;
  /** which drawing to show until real photos are added */
  art: "spots" | "pimples" | "hair" | "teeth" | "gap" | "lines";
  sample: boolean;
  consent: boolean;
}

/* ---------------- calls ---------------- */

const calls: O = op(none, async ({ ws }: DeskCtx) => {
  const [rows, risk, counts] = await Promise.all([
    q(
      `SELECT c.*, p.name, p.phone, (SELECT COUNT(*)::int FROM messages m WHERE m.ws = c.ws AND m.conv_id = c.conv_id AND m.created_at >= c.started_at - 1000 AND (c.ended_at = 0 OR m.created_at <= c.ended_at + 5000)) AS lines
       FROM calls c LEFT JOIN patients p ON p.ws = c.ws AND p.id = c.patient_id WHERE c.ws = $1 ORDER BY (c.status IN ('ringing','active')) DESC, c.started_at DESC LIMIT 60`,
      [ws.slug]
    ),
    atRisk(ws),
    one<{ answered: number; booked: number; missed: number; after: number }>(
      `SELECT COUNT(*) FILTER (WHERE status = 'completed')::int AS answered, COUNT(*) FILTER (WHERE outcome IN ('Booked','Moved to a new time','Confirmed'))::int AS booked,
        COUNT(*) FILTER (WHERE status = 'missed')::int AS missed, COUNT(*) FILTER (WHERE direction = 'in' AND status = 'completed')::int AS after
       FROM calls WHERE ws = $1 AND started_at >= $2`,
      [ws.slug, nowMs(ws) - 7 * 86_400_000]
    ),
  ]);
  return { rows, risk, counts, live: voiceReady(), maxTries: MAX_TRIES };
}, STAFF);

const callLines: O = op(z.object({ id }), async ({ ws }: DeskCtx, i) => {
  const c = await one<CallRow>("SELECT * FROM calls WHERE ws = $1 AND id = $2", [ws.slug, i.id]);
  if (!c) throw new HttpError(404, "That call is gone.");
  if (!c.conv_id) return { call: c, lines: [] };
  const lines = await q(
    `SELECT id::text AS id, author, body, created_at FROM messages WHERE ws = $1 AND conv_id = $2 AND created_at >= $3 AND ($4::bigint = 0 OR created_at <= $4::bigint + 5000) ORDER BY id LIMIT 80`,
    [ws.slug, c.conv_id, c.started_at - 1000, c.ended_at]
  );
  return { call: c, lines };
}, STAFF);

const callNow: O = op(z.object({ apptId: id }), async ({ ws }: DeskCtx, i) => {
  const a = await getAppt(ws.slug, i.apptId);
  const p = a ? await loadPatient(ws.slug, a.patient_id) : null;
  if (!a || !p || a.status !== "booked") throw new HttpError(409, "This visit no longer needs confirming.");
  const callId = await startConfirmCall(ws, a, p);
  if (!callId) throw new HttpError(409, "This patient is already on a call, or has asked not to be contacted.");
  return { callId, patientId: p.id };
}, STAFF);

/** A person at the desk phoned and settled it. */
const callDone: O = op(z.object({ apptId: id }), async ({ ws, session }: DeskCtx, i) => {
  const row = await one("UPDATE appointments SET status = 'confirmed', updated_at = $3 WHERE ws = $1 AND id = $2 AND status = 'booked' RETURNING id", [ws.slug, i.apptId, nowMs(ws)]);
  if (!row) throw new HttpError(409, "This visit has already changed.");
  await logEvent(ws, "confirmed", `Confirmed on the phone by ${session.name}`);
}, STAFF);

/* ---------------- doctor profile ---------------- */

const saveSite: O = op(
  z.object({
    doctorName: z.string().trim().min(2).max(60), doctorTitle: z.string().trim().max(60), degrees: z.string().trim().max(100), regNo: z.string().trim().max(40),
    years: z.number().int().min(0).max(70), languages: z.string().trim().max(60), about: z.string().trim().max(500), aboutDv: z.string().trim().max(500),
    quote: z.string().trim().max(200), quoteDv: z.string().trim().max(200), photo: IMAGE,
    mapUrl: z.union([z.literal(""), z.url({ protocol: /^https$/, error: "must start with https://" })]),
    googleReviewUrl: z.union([z.literal(""), z.url({ protocol: /^https$/, error: "must start with https://" })]),
    instagram: z.string().trim().max(40).regex(/^@?[A-Za-z0-9._]*$/, "is just the name, like @yourclinic"),
    upiId: z.string().trim().max(60).regex(/^([A-Za-z0-9.\-_]{2,}@[A-Za-z]{2,})?$/, "looks like name@bank"),
    gstin: z.string().trim().max(20), gstPct: z.number().min(0).max(28), rxFooter: z.string().trim().max(160),
  }),
  async ({ ws }: DeskCtx, i) => saveConfig(ws.slug, { ...ws.cfg, site: i }),
  ["owner"]
);

/* ---------------- results ---------------- */

const site: O = op(none, async ({ ws }: DeskCtx) => {
  const [cases, reviews] = await Promise.all([
    q("SELECT id, pos, data, before_img, after_img, published FROM cases WHERE ws = $1 ORDER BY pos, created_at LIMIT 12", [ws.slug]),
    q("SELECT * FROM testimonials WHERE ws = $1 ORDER BY published, created_at DESC LIMIT 60", [ws.slug]),
  ]);
  return { site: ws.cfg.site, cases, reviews };
}, STAFF);

const caseForm = z.object({
  id: id.optional(),
  data: z.object({
    title: z.string().trim().min(2).max(60), titleDv: z.string().trim().max(60), story: z.string().trim().max(240), storyDv: z.string().trim().max(240), serviceId: z.string().max(40),
    sittings: z.string().trim().max(30), weeks: z.string().trim().max(30), art: z.enum(["spots", "pimples", "hair", "teeth", "gap", "lines"]), consent: z.boolean(),
  }),
  beforeImg: IMAGE,
  afterImg: IMAGE,
  published: z.boolean(),
});

const saveCase: O = op(caseForm, async ({ ws }: DeskCtx, i) => {
  const real = Boolean(i.beforeImg || i.afterImg);
  if (real && !(i.beforeImg && i.afterImg)) throw new HttpError(400, "Add both photos, before and after.");
  if (real && i.published && !i.data.consent) throw new HttpError(400, "Tick that the patient agreed in writing before showing their photos.");
  if (!i.id) {
    const n = await one<{ n: number }>("SELECT COUNT(*)::int AS n FROM cases WHERE ws = $1", [ws.slug]);
    if ((n?.n ?? 0) >= 12) throw new HttpError(409, "The website shows up to 12 results. Remove one first.");
  }
  const data: CaseData = { ...i.data, sample: !real };
  await q(
    `INSERT INTO cases (id, ws, pos, data, before_img, after_img, published, created_at) VALUES ($1,$2,(SELECT COALESCE(MAX(pos),0)+1 FROM cases WHERE ws = $2),$3::jsonb,$4,$5,$6,$7)
     ON CONFLICT (ws, id) DO UPDATE SET data = EXCLUDED.data, before_img = EXCLUDED.before_img, after_img = EXCLUDED.after_img, published = EXCLUDED.published`,
    [i.id ?? newId("cs"), ws.slug, JSON.stringify(data), i.beforeImg, i.afterImg, i.published, nowMs(ws)]
  );
}, ["owner"]);

const removeCase: O = op(z.object({ id }), async ({ ws }: DeskCtx, i) => {
  await q("DELETE FROM cases WHERE ws = $1 AND id = $2", [ws.slug, i.id]);
}, ["owner"]);

/* ---------------- reviews ---------------- */

const saveReview: O = op(
  z.object({ id: id.optional(), name: z.string().trim().min(2).max(40), body: z.string().trim().min(5).max(300), rating: z.number().int().min(1).max(5), published: z.boolean() }),
  async ({ ws }: DeskCtx, i) => {
    if (i.id) {
      await q("UPDATE testimonials SET name = $3, body = $4, body_dv = CASE WHEN body = $4 THEN body_dv ELSE '' END, rating = $5, published = $6 WHERE ws = $1 AND id = $2", [ws.slug, i.id, i.name, i.body, i.rating, i.published]);
      return;
    }
    const n = await one<{ n: number }>("SELECT COUNT(*)::int AS n FROM testimonials WHERE ws = $1", [ws.slug]);
    if ((n?.n ?? 0) >= 60) throw new HttpError(409, "There are 60 reviews already. Remove some first.");
    await q("INSERT INTO testimonials (id, ws, name, body, rating, source, published, created_at) VALUES ($1,$2,$3,$4,$5,'typed',$6,$7)", [newId("ts"), ws.slug, i.name, i.body, i.rating, i.published, nowMs(ws)]);
  },
  ["owner"]
);

const removeReview: O = op(z.object({ id }), async ({ ws }: DeskCtx, i) => {
  await q("DELETE FROM testimonials WHERE ws = $1 AND id = $2", [ws.slug, i.id]);
}, ["owner"]);

/* ---------------- links people arrive by ---------------- */

const links: O = op(none, async ({ ws }: DeskCtx) => {
  const base = `${await shareBase()}/c/${ws.slug}`;
  const make = async (via: string, path: string, title: string, where: string) => ({ via, title, where, url: `${base}${path}`, qr: await qrSvg(`${base}${path}`) });
  const list = await Promise.all([
    make("google", "?via=google", "Google Maps", "Google Business Profile, then Edit profile, then Booking or Website link"),
    make("instagram", "?via=instagram", "Instagram", "Edit profile, then Links, then Add external link"),
    make("whatsapp", "?via=whatsapp&talk=chat", "WhatsApp", "Auto-reply, status, or send it when someone asks for a time"),
    make("qr", "?via=qr", "QR poster", "Print it for the reception, the door and the prescription pad"),
  ]);
  const since = nowMs(ws) - 30 * 86_400_000;
  const got = await q<{ via: string; n: number; total: number }>("SELECT via, COUNT(*)::int AS n, SUM(price)::int AS total FROM appointments WHERE ws = $1 AND created_at >= $2 AND status <> 'cancelled' GROUP BY via ORDER BY n DESC", [ws.slug, since]);
  return { list, got: got.map((g) => ({ ...g, label: VIA[g.via] ?? g.via })), today: nowWall(ws).date };
}, STAFF);

export async function publicCases(ws: Workspace) {
  const rows = await q<{ id: string; data: CaseData; has: boolean }>("SELECT id, data, (before_img <> '' AND after_img <> '') AS has FROM cases WHERE ws = $1 AND published ORDER BY pos, created_at LIMIT 8", [ws.slug]);
  return rows.map((r) => ({ id: r.id, ...r.data, photos: r.has }));
}

export async function publicReviews(ws: Workspace) {
  return q<{ id: string; name: string; body: string; body_dv: string; rating: number; source: string }>(
    "SELECT id, name, body, body_dv, rating, source FROM testimonials WHERE ws = $1 AND published ORDER BY created_at DESC LIMIT 12", [ws.slug]
  );
}

export const websiteOps: Record<string, O> = { calls, callLines, callNow, callDone, saveSite, site, saveCase, removeCase, saveReview, removeReview, links };
