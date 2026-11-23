import "server-only";
import { z } from "zod";
import { newState, respond } from "../../agent/brain";
import { normalise } from "../../agent/nlu";
import type { AgentState, Faq } from "../../core/types";
import { DEMO_MODE } from "../auth";
import { tick } from "../automations";
import { one, q } from "../db";
import { HttpError, none, op, type DeskCtx, type Op } from "../rpc";
import { resetWorkspace } from "../seed";
import { loadBusy, loadProviders, loadServices, nowMs, nowWall, saveConfig, type Workspace } from "../workspace";

type O = Op<DeskCtx>;

const range = z.tuple([z.number().int().min(0).max(1440), z.number().int().min(0).max(1440)]).refine(([s, e]) => e > s, "closing time must be after opening time");

const clinicForm = z.object({
  clinicName: z.string().trim().min(2).max(60),
  shortName: z.string().trim().min(2).max(30),
  tagline: z.string().trim().max(80),
  phone: z.string().trim().min(5).max(30),
  address: z.string().trim().max(120),
  city: z.string().trim().max(40),
  brand: z.string().regex(/^#[0-9a-fA-F]{6}$/, "must be a colour like #5B3650"),
  agentName: z.string().trim().min(2).max(20),
  cancellationPolicy: z.string().trim().max(300),
  paymentInfo: z.string().trim().max(300),
  offer: z.string().trim().max(200),
  offerPct: z.number().int().min(0).max(50),
  parking: z.string().trim().max(200),
  hinglish: z.boolean(),
  aiEnabled: z.boolean(),
  baselineNoShow: z.number().min(0).max(60),
  hours: z.record(z.string(), z.array(range).max(3)),
  closedDates: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).max(60),
});

const saveClinic: O = op(clinicForm, async ({ ws }: DeskCtx, i) => {
  const hours = Object.fromEntries(Array.from({ length: 7 }, (_, d) => [d, i.hours[String(d)] ?? []]));
  // answers built from these fields follow the edit
  const follow: Record<string, string> = {
    "Where are you?": `We're at ${i.address}, ${i.city}. ${i.parking}`,
    "Is there parking?": i.parking,
    "How can I pay?": i.paymentInfo,
    "What is your cancellation policy?": i.cancellationPolicy,
    "Any offers?": i.offer,
  };
  // clearing a field also clears the answer built from it
  const faqs = ws.cfg.faqs
    .map((f) => (f.question in follow ? { ...f, answer: follow[f.question].trim() } : f))
    .filter((f) => f.answer);
  await saveConfig(ws.slug, { ...ws.cfg, ...i, hours, faqs });
}, ["owner"]);

const serviceForm = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,30}$/),
  name: z.string().trim().min(2).max(50),
  aliases: z.array(z.string().trim().toLowerCase().min(2).max(40)).max(20),
  category: z.string().trim().max(30),
  durationMin: z.number().int().min(15).max(240).refine((n) => n % 15 === 0, "must be in 15-minute steps"),
  price: z.number().int().min(0).max(5_000_000),
  priceLabel: z.string().trim().min(1).max(80),
  providerIds: z.array(z.string()).min(1, "needs at least one team member"),
  blurb: z.string().trim().max(300),
  downtime: z.string().trim().max(150),
  recallDays: z.number().int().min(7).max(730).nullable(),
  active: z.boolean(),
});

const saveService: O = op(serviceForm, async ({ ws }: DeskCtx, i) => {
  await q(
    `INSERT INTO services (id, ws, pos, data) VALUES ($1,$2,(SELECT COALESCE(MAX(pos),0)+1 FROM services WHERE ws = $2),$3::jsonb)
     ON CONFLICT (ws, id) DO UPDATE SET data = EXCLUDED.data`,
    [i.id, ws.slug, JSON.stringify(i)]
  );
}, ["owner"]);

const saveProvider: O = op(
  z.object({ id: z.string().max(30), name: z.string().trim().min(2).max(50), short: z.string().trim().min(2).max(24), title: z.string().trim().max(40) }),
  async ({ ws }: DeskCtx, i) => {
    const cur = (await loadProviders(ws.slug)).find((p) => p.id === i.id);
    if (!cur) throw new HttpError(404, "That team member is gone.");
    await q("UPDATE providers SET data = $3::jsonb WHERE ws = $1 AND id = $2", [ws.slug, i.id, JSON.stringify({ ...cur, ...i })]);
  },
  ["owner"]
);

/* ---------------- teaching Aria ---------------- */

const STOPWORDS = new Set("the a an is are do does you your i my me we it to of for in on at and or can have has with what when where how any kya hai hain ka ki ke se mein me aap sakte sakti liye".split(" "));

function keywordsFrom(question: string): string[] {
  const words = normalise(question).replace(/[^\p{L}\p{N}\s'-]/gu, " ").split(/\s+/).filter((w) => w.length > 3 && !STOPWORDS.has(w));
  return Array.from(new Set(words)).slice(0, 5);
}

const teachForm = z.object({
  id: z.string().optional(),
  question: z.string().trim().min(3).max(160),
  keywords: z.array(z.string().trim().toLowerCase().min(2).max(40)).max(12).default([]),
  answer: z.string().trim().min(3).max(500),
  unansweredId: z.string().optional(),
});

const teach: O = op(teachForm, async ({ ws }: DeskCtx, i) => {
  const keywords = i.keywords.length ? i.keywords : keywordsFrom(i.question);
  if (keywords.length === 0) throw new HttpError(400, "Add at least one word Aria should listen for.");
  const faq: Faq = { id: i.id ?? `t${Date.now().toString(36)}`, question: i.question, keywords, answer: i.answer };
  const exists = ws.cfg.faqs.some((f) => f.id === faq.id);
  const faqs = exists ? ws.cfg.faqs.map((f) => (f.id === faq.id ? faq : f)) : [...ws.cfg.faqs, faq];
  await saveConfig(ws.slug, { ...ws.cfg, faqs });
  if (i.unansweredId) await q("UPDATE unanswered SET status = 'taught' WHERE ws = $1 AND id = $2::bigint", [ws.slug, i.unansweredId]);
  return faq;
}, ["owner", "frontdesk"]);

const forget: O = op(z.object({ id: z.string() }), async ({ ws }: DeskCtx, i) => {
  await saveConfig(ws.slug, { ...ws.cfg, faqs: ws.cfg.faqs.filter((f) => f.id !== i.id) });
}, ["owner", "frontdesk"]);

const unanswered: O = op(none, async ({ ws }: DeskCtx) =>
  q("SELECT id::text AS id, body, created_at FROM unanswered WHERE ws = $1 AND status = 'new' ORDER BY created_at DESC LIMIT 20", [ws.slug]),
  ["owner", "frontdesk"]
);

const dismiss: O = op(z.object({ id: z.string().regex(/^\d+$/) }), async ({ ws }: DeskCtx, i) => {
  await q("UPDATE unanswered SET status = 'dismissed' WHERE ws = $1 AND id = $2::bigint", [ws.slug, i.id]);
}, ["owner", "frontdesk"]);

/** Try Aria without saving anything. */
const tryAria: O = op(z.object({ text: z.string().trim().min(1).max(500), state: z.custom<AgentState>().optional() }), async ({ ws }: DeskCtx, i) => {
  const now = nowWall(ws);
  const [services, providers, busy] = await Promise.all([loadServices(ws.slug), loadProviders(ws.slug), loadBusy(ws.slug, now.date)]);
  const r = respond({ cfg: ws.cfg, services, providers, busy, now, channel: "web", upcoming: [] }, i.state ?? newState(), i.text);
  return { messages: r.messages.map((m) => m.replace("{code}", "(code)").replace("{link}", "(link)")), quick: r.quick, state: r.state, trace: r.trace };
});

/* ---------------- demo clock ---------------- */

/** Skipping time also does what the desk would have done: see the visits that fell in between. */
async function catchUp(ws: Workspace): Promise<void> {
  const now = nowWall(ws);
  const done = await q<{ id: string }>(
    `UPDATE appointments SET status = 'completed', updated_at = $2, reviewed = TRUE
     WHERE ws = $1 AND status IN ('booked','confirmed','arrived') AND (day < $3 OR (day = $3 AND end_min <= $4)) RETURNING id`,
    [ws.slug, nowMs(ws), now.date, now.min]
  );
  // only a few of them get the after-visit question, so the phone stays easy to follow
  await q(
    "UPDATE appointments SET reviewed = FALSE, updated_at = $3 WHERE ws = $1 AND id = ANY(SELECT jsonb_array_elements_text($2::jsonb))",
    [ws.slug, JSON.stringify(done.slice(-3).map((d) => d.id)), nowMs(ws) - 2 * 3_600_000]
  );
  await q(
    "UPDATE appointments SET status = 'arrived', updated_at = $2 WHERE ws = $1 AND status IN ('booked','confirmed') AND day = $3 AND start_min <= $4",
    [ws.slug, nowMs(ws), now.date, now.min]
  );
}

const clock: O = op(z.object({ minutes: z.number().int().min(1).max(7 * 1440) }), async ({ ws }: DeskCtx, i) => {
  if (!DEMO_MODE) throw new HttpError(403, "The demo clock is off.");
  await q("UPDATE workspaces SET clock_offset = clock_offset + $2 WHERE slug = $1", [ws.slug, i.minutes * 60_000]);
  const later = { ...ws, clockOffset: ws.clockOffset + i.minutes * 60_000 };
  await catchUp(later);
  await tick(later, true);
});

const reset: O = op(z.object({ full: z.boolean().default(false) }), async ({ ws }: DeskCtx, i) => {
  if (!DEMO_MODE) throw new HttpError(403, "Resetting is only for demos.");
  const has = await one("SELECT slug FROM workspaces WHERE slug = $1", [ws.slug]);
  if (has) await resetWorkspace(ws.slug, i.full);
}, ["owner", "frontdesk"]);

export const settingsOps: Record<string, O> = { saveClinic, saveService, saveProvider, teach, forget, unanswered, dismiss, tryAria, clock, reset };
