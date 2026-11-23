import type { Lang, Wall } from "./types";

const DAY_MS = 86_400_000;

/** Clinic wall-clock time for an instant. */
export function wallFrom(ms: number, tz: string): Wall {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(ms));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    min: Number(get("hour")) * 60 + Number(get("minute")),
  };
}

export function dayNumber(date: string): number {
  return Math.round(Date.parse(`${date}T00:00:00Z`) / DAY_MS);
}

export function addDays(date: string, n: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
}

/** 0 = Sunday */
export function dow(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

/** Comparable minute count across days. */
export function absMin(w: Wall): number {
  return dayNumber(w.date) * 1440 + w.min;
}

export function diffDays(from: string, to: string): number {
  return dayNumber(to) - dayNumber(from);
}

export function isValidDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const t = Date.parse(`${date}T00:00:00Z`);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === date;
}

export function fmtMin(min: number): string {
  const h = Math.floor(min / 60) % 24;
  const m = min % 60;
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

export function fmtDate(date: string, locale: string, opts?: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(locale, {
    timeZone: "UTC",
    ...(opts ?? { weekday: "short", day: "numeric", month: "short" }),
  }).format(new Date(`${date}T00:00:00Z`));
}

/** "Today", "Tomorrow", or "Fri, Nov 27". */
export function fmtDayLabel(date: string, today: string, locale: string, lang: Lang = "en"): string {
  const d = diffDays(today, date);
  if (d === 0) return lang === "hi" ? "Aaj" : "Today";
  if (d === 1) return lang === "hi" ? "Kal" : "Tomorrow";
  return fmtDate(date, locale);
}

/** "today at 2:30 PM" or "Fri, Nov 27 at 2:30 PM", for use inside sentences. */
export function fmtWhen(date: string, min: number, today: string, locale: string, lang: Lang = "en"): string {
  const d = diffDays(today, date);
  const hi = lang === "hi";
  const day =
    d === 0
      ? hi ? "aaj" : "today"
      : d === 1
        ? `${hi ? "kal" : "tomorrow"} (${fmtDate(date, locale)})`
        : fmtDate(date, locale);
  return hi ? `${day}, ${fmtMin(min)}` : `${day} at ${fmtMin(min)}`;
}

export function fmtMoney(value: number, currency: string, locale: string): string {
  return new Intl.NumberFormat(locale, { style: "currency", currency, maximumFractionDigits: 0 }).format(value);
}
