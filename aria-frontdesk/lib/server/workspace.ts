import "server-only";
import { absMin, addDays, wallFrom } from "../core/time";
import type { ApptLite, ApptStatus, Busy, ClinicConfig, PatientLite, Provider, Range, Service, Wall } from "../core/types";
import { busyKey, openRanges } from "../core/availability";
import { withDefaults } from "../core/site";
import { one, q } from "./db";

export interface Workspace {
  slug: string;
  cfg: ClinicConfig;
  clockOffset: number;
  isPreset: boolean;
  lastActive: number;
  lastTick: number;
  batchDay: string;
  /** public address, for links inside messages */
  origin?: string;
}

interface WsRow {
  slug: string;
  config: ClinicConfig;
  clock_offset: number;
  is_preset: boolean;
  last_active: number;
  last_tick: number;
  batch_day: string;
}

export async function loadWorkspace(slug: string): Promise<Workspace | null> {
  const r = await one<WsRow>("SELECT * FROM workspaces WHERE slug = $1", [slug]);
  if (!r) return null;
  return {
    slug: r.slug,
    cfg: withDefaults(r.config),
    clockOffset: Number(r.clock_offset),
    isPreset: r.is_preset,
    lastActive: Number(r.last_active),
    lastTick: Number(r.last_tick),
    batchDay: r.batch_day,
  };
}

export async function saveConfig(slug: string, cfg: ClinicConfig): Promise<void> {
  await q("UPDATE workspaces SET config = $2::jsonb WHERE slug = $1", [slug, JSON.stringify(cfg)]);
}

/** Workspace clock: real time plus the demo offset. */
export const nowMs = (ws: Workspace) => Date.now() + ws.clockOffset;
export const nowWall = (ws: Workspace): Wall => wallFrom(nowMs(ws), ws.cfg.tz);

/** Is the clinic's front desk closed at this moment? */
export function isAfterHours(ws: Workspace, w: Wall = nowWall(ws)): boolean {
  return !openRanges(ws.cfg, w.date).some(([s, e]) => w.min >= s && w.min < e);
}

/** Marketing and nudges stay between 9am and 8pm. */
export function inQuietHours(w: Wall): boolean {
  return w.min < 9 * 60 || w.min >= 20 * 60;
}

export async function loadServices(ws: string): Promise<Service[]> {
  return (await q<{ data: Service }>("SELECT data FROM services WHERE ws = $1 ORDER BY pos", [ws])).map((r) => r.data);
}

export async function loadProviders(ws: string): Promise<Provider[]> {
  return (await q<{ data: Provider }>("SELECT data FROM providers WHERE ws = $1 ORDER BY pos", [ws])).map((r) => r.data);
}

export async function loadBusy(ws: string, from: string, days = 47): Promise<Busy> {
  const rows = await q<{ provider_id: string; day: string; start_min: number; end_min: number }>(
    `SELECT provider_id, day, start_min, end_min FROM appointments
     WHERE ws = $1 AND day >= $2 AND day <= $3 AND status NOT IN ('cancelled','no_show')`,
    [ws, from, addDays(from, days)]
  );
  return rows.reduce<Busy>((acc, r) => {
    const k = busyKey(r.provider_id, r.day);
    const range: Range = [r.start_min, r.end_min];
    return { ...acc, [k]: [...(acc[k] ?? []), range] };
  }, {});
}

export interface PatientRow {
  id: string;
  name: string;
  phone: string;
  email: string;
  status: string;
  source: string;
  interest: string | null;
  notes: string;
  opted_out: boolean;
  last_outreach: number;
  created_at: number;
}

/** Names we made up because nobody has told us theirs yet. */
export const isPlaceholder = (name: string) => /^(Caller \d+|Website Visitor|Guest)$/i.test(name);

export const toPatient = (r: PatientRow): PatientLite => ({
  id: r.id, name: isPlaceholder(r.name) ? "" : r.name, phone: r.phone, email: r.email, optedOut: r.opted_out,
});

export async function loadPatient(ws: string, id: string): Promise<PatientRow | null> {
  return one<PatientRow>("SELECT * FROM patients WHERE ws = $1 AND id = $2", [ws, id]);
}

export interface ApptRow {
  id: string;
  ws: string;
  code: string;
  token: string;
  patient_id: string;
  service_id: string;
  provider_id: string;
  day: string;
  start_min: number;
  end_min: number;
  status: ApptStatus;
  source: string;
  channel: string;
  by_aria: boolean;
  after_hours: boolean;
  price: number;
  note: string;
  saved: boolean;
  rating: number | null;
  created_at: number;
}

export const toLite = (r: ApptRow): ApptLite => ({
  id: r.id, code: r.code, serviceId: r.service_id, providerId: r.provider_id,
  date: r.day, startMin: r.start_min, endMin: r.end_min, status: r.status,
});

export async function upcomingFor(ws: Workspace, patientId: string): Promise<ApptRow[]> {
  const now = nowWall(ws);
  const rows = await q<ApptRow>(
    "SELECT * FROM appointments WHERE ws = $1 AND patient_id = $2 AND day >= $3 AND status IN ('booked','confirmed') ORDER BY day, start_min",
    [ws.slug, patientId, now.date]
  );
  return rows.filter((r) => absMin({ date: r.day, min: r.start_min }) > absMin(now) - 30);
}

export async function logEvent(
  ws: Workspace,
  kind: string,
  body: string,
  opts: { amount?: number; meta?: Record<string, unknown>; at?: number } = {}
): Promise<void> {
  await q("INSERT INTO events (ws, kind, body, meta, amount, created_at) VALUES ($1,$2,$3,$4::jsonb,$5,$6)", [
    ws.slug, kind, body, JSON.stringify(opts.meta ?? {}), opts.amount ?? 0, opts.at ?? nowMs(ws),
  ]);
}
