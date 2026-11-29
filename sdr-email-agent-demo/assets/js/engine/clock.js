// Time helpers. All sim time is epoch milliseconds; prospect-local views use Intl.

export const MINUTE = 60e3;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

// Monday 30 Nov 2026, 08:00 in San Francisco (16:00 UTC).
export const SIM_START = Date.UTC(2026, 10, 30, 16, 0);
export const HOME_TZ = "America/Los_Angeles";

const partsCache = new Map();

function formatter(tz) {
  if (!partsCache.has(tz)) {
    partsCache.set(
      tz,
      new Intl.DateTimeFormat("en-US", {
        timeZone: tz,
        weekday: "short",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }),
    );
  }
  return partsCache.get(tz);
}

export function localParts(ms, tz) {
  const out = {};
  for (const p of formatter(tz).formatToParts(new Date(ms))) out[p.type] = p.value;
  return {
    weekday: out.weekday,
    day: Number(out.day),
    month: out.month,
    hour: Number(out.hour) % 24,
    minute: Number(out.minute),
  };
}

export function isWeekend(ms, tz) {
  const { weekday } = localParts(ms, tz);
  return weekday === "Sat" || weekday === "Sun";
}

export function isBusinessHours(ms, tz, start = 8, end = 17) {
  const { hour } = localParts(ms, tz);
  return !isWeekend(ms, tz) && hour >= start && hour < end;
}

// First top-of-hour at or after `ms` that falls inside the prospect's business hours.
export function nextBusinessOpen(ms, tz, start = 8, end = 17) {
  let t = Math.ceil(ms / HOUR) * HOUR;
  for (let i = 0; i < 24 * 9; i += 1) {
    if (isBusinessHours(t, tz, start, end)) return t;
    t += HOUR;
  }
  return t;
}

const pad = (n) => String(n).padStart(2, "0");

export function fmtLocal(ms, tz) {
  const p = localParts(ms, tz);
  return `${p.weekday} ${pad(p.hour)}:${pad(p.minute)}`;
}

export function fmtLocalLong(ms, tz) {
  const p = localParts(ms, tz);
  return `${p.weekday} ${p.day} ${p.month}, ${pad(p.hour)}:${pad(p.minute)}`;
}

export function tzCity(tz) {
  return (tz.split("/")[1] || tz).replace(/_/g, " ");
}

export function simDay(ms) {
  return Math.floor((ms - SIM_START) / DAY) + 1;
}

export function utcDayKey(ms) {
  return Math.floor(ms / DAY);
}
