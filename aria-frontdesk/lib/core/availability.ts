import type { Busy, ClinicConfig, Provider, Range, Service, Wall } from "./types";
import { absMin, addDays, dow } from "./time";

/** Appointments sit on 15-minute marks; the database locks these cells. */
export const SLOT_STEP = 15;
const LEAD_MIN = 20;

type HoursCfg = Pick<ClinicConfig, "hours" | "closedDates">;

export interface Slot {
  min: number;
  providerId: string;
}

export interface AvailabilityInput {
  cfg: HoursCfg;
  service: Service;
  providers: Provider[];
  busy: Busy;
  date: string;
  now: Wall;
  providerId?: string;
  /** minutes between offered start times */
  step?: number;
}

export const busyKey = (providerId: string, date: string) => `${providerId}|${date}`;

export function openRanges(cfg: HoursCfg, date: string): Range[] {
  if (cfg.closedDates.includes(date)) return [];
  return cfg.hours[dow(date)] ?? [];
}

function intersect(a: Range[], b: Range[]): Range[] {
  return a.flatMap(([s1, e1]) =>
    b.map(([s2, e2]): Range => [Math.max(s1, s2), Math.min(e1, e2)]).filter(([s, e]) => e > s)
  );
}

export function providerRanges(cfg: HoursCfg, p: Provider, date: string): Range[] {
  const clinic = openRanges(cfg, date);
  return p.hours ? intersect(clinic, p.hours[dow(date)] ?? []) : clinic;
}

export function eligibleProviders(service: Service, providers: Provider[], providerId?: string): Provider[] {
  return providers.filter(
    (p) => p.active && service.providerIds.includes(p.id) && (!providerId || p.id === providerId)
  );
}

export function isFree(cfg: HoursCfg, p: Provider, busy: Busy, date: string, start: number, end: number): boolean {
  const inHours = providerRanges(cfg, p, date).some(([s, e]) => start >= s && end <= e);
  if (!inHours) return false;
  return !(busy[busyKey(p.id, date)] ?? []).some(([s, e]) => start < e && end > s);
}

/** Every bookable start time for a service on a day, one provider per time. */
export function freeSlots(input: AvailabilityInput): Slot[] {
  const { cfg, service, providers, busy, date, now } = input;
  const step = input.step ?? 30;
  const people = eligibleProviders(service, providers, input.providerId);
  const load = (id: string) => (busy[busyKey(id, date)] ?? []).length;
  // least-loaded provider first, so work spreads across the team
  const ordered = [...people].sort((a, b) => load(a.id) - load(b.id));
  const starts = new Set<number>();
  for (const p of people) {
    for (const [s, e] of providerRanges(cfg, p, date)) {
      for (let t = Math.ceil(s / step) * step; t + service.durationMin <= e; t += step) starts.add(t);
    }
  }
  const earliest = absMin(now) + LEAD_MIN;
  return Array.from(starts)
    .sort((a, b) => a - b)
    .filter((t) => absMin({ date, min: t }) >= earliest)
    .flatMap((t) => {
      const p = ordered.find((x) => isFree(cfg, x, busy, date, t, t + service.durationMin));
      return p ? [{ min: t, providerId: p.id }] : [];
    });
}

/** A specific start time (any 15-minute mark), or null if nobody can take it. */
export function slotAt(input: AvailabilityInput, min: number): Slot | null {
  if (min % SLOT_STEP !== 0) return null;
  return freeSlots({ ...input, step: SLOT_STEP }).find((s) => s.min === min) ?? null;
}

export function nextOpenDays(
  input: Omit<AvailabilityInput, "date">,
  from: string,
  count: number,
  horizon = 45
): string[] {
  const out: string[] = [];
  for (let i = 0; i <= horizon && out.length < count; i++) {
    const date = addDays(from, i);
    if (freeSlots({ ...input, date }).length > 0) out.push(date);
  }
  return out;
}

/** A small, well-spread selection to show as choices. */
export function spread(slots: Slot[], n: number): Slot[] {
  if (slots.length <= n) return slots;
  const gap = (slots.length - 1) / (n - 1);
  return Array.from({ length: n }, (_, i) => slots[Math.round(i * gap)]);
}

export function nearest(slots: Slot[], min: number, n: number): Slot[] {
  return [...slots]
    .sort((a, b) => Math.abs(a.min - min) - Math.abs(b.min - min))
    .slice(0, n)
    .sort((a, b) => a.min - b.min);
}

/** The 15-minute cells an appointment occupies (used as a database lock). */
export function slotCells(start: number, end: number): number[] {
  const out: number[] = [];
  for (let c = Math.floor(start / SLOT_STEP); c * SLOT_STEP < end; c++) out.push(c);
  return out;
}
