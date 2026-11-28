import "server-only";
import { addDays, wallFrom } from "../core/time";
import { one, q } from "./db";
import { nowMs, nowWall, type Workspace } from "./workspace";

const DAY = 86_400_000;

export interface Report {
  days: number;
  bookings: { total: number; aria: number; ariaValue: number; staffValue: number; afterHours: number };
  recovered: { total: number; fills: number; fillsValue: number; winbacks: number; winbacksValue: number; recalls: number; recallsValue: number; missed: number; missedValue: number; saved: number; savedValue: number };
  noShow: { rate: number; baseline: number; visits: number; avoided: number };
  reply: { ariaSec: number | null };
  rating: { avg: number | null; count: number };
  series: { day: string; aria: number; staff: number }[];
  channels: { channel: string; n: number }[];
  noShowWeeks: { label: string; rate: number; visits: number }[];
  via: { via: string; n: number; total: number }[];
  calls: { answered: number; useful: number };
  topServices: { service_id: string; n: number; total: number }[];
}

interface Agg {
  source: string;
  by_aria: boolean;
  n: number;
  total: number;
}

export async function buildReport(ws: Workspace, days: number): Promise<Report> {
  const since = nowMs(ws) - days * DAY;
  const today = nowWall(ws).date;
  const from = addDays(today, -days);
  const [bySource, after, saved, visits, rows, channels, reply, rating, weeks, top, via, calls] = await Promise.all([
    q<Agg>("SELECT source, by_aria, COUNT(*)::int AS n, COALESCE(SUM(price),0)::int AS total FROM appointments WHERE ws = $1 AND created_at >= $2 AND status <> 'cancelled' GROUP BY source, by_aria", [ws.slug, since]),
    one<{ n: number }>("SELECT COUNT(*)::int AS n FROM appointments WHERE ws = $1 AND created_at >= $2 AND by_aria AND after_hours AND status <> 'cancelled'", [ws.slug, since]),
    one<{ n: number; total: number }>("SELECT COUNT(*)::int AS n, COALESCE(SUM(price),0)::int AS total FROM appointments WHERE ws = $1 AND saved AND updated_at >= $2 AND status NOT IN ('cancelled','no_show') AND source NOT IN ('cancellation_fill','winback','recall','missed_call')", [ws.slug, since]),
    one<{ n: number; total: number }>("SELECT COUNT(*) FILTER (WHERE status = 'no_show')::int AS n, COUNT(*)::int AS total FROM appointments WHERE ws = $1 AND day >= $2 AND day <= $3 AND status IN ('completed','no_show')", [ws.slug, from, today]),
    q<{ created_at: number; by_aria: boolean; price: number }>("SELECT created_at, by_aria, price FROM appointments WHERE ws = $1 AND created_at >= $2 AND status <> 'cancelled'", [ws.slug, since]),
    q<{ channel: string; n: number }>("SELECT channel, COUNT(*)::int AS n FROM appointments WHERE ws = $1 AND created_at >= $2 AND by_aria AND status <> 'cancelled' GROUP BY channel ORDER BY n DESC", [ws.slug, since]),
    one<{ sec: number | null }>(
      `SELECT (percentile_cont(0.5) WITHIN GROUP (ORDER BY gap) / 1000.0)::float AS sec FROM (
         SELECT author, LEAD(author) OVER w AS nxt, LEAD(created_at) OVER w - created_at AS gap
         FROM messages WHERE ws = $1 AND created_at >= $2 WINDOW w AS (PARTITION BY conv_id ORDER BY id)
       ) t WHERE author = 'patient' AND nxt = 'aria'`,
      [ws.slug, since]
    ),
    one<{ avg: number | null; n: number }>("SELECT AVG(rating)::float AS avg, COUNT(rating)::int AS n FROM appointments WHERE ws = $1 AND day >= $2", [ws.slug, from]),
    q<{ day: string; status: string }>("SELECT day, status FROM appointments WHERE ws = $1 AND day >= $2 AND day < $3 AND status IN ('completed','no_show')", [ws.slug, addDays(today, -42), today]),
    q<{ service_id: string; n: number; total: number }>("SELECT service_id, COUNT(*)::int AS n, SUM(price)::int AS total FROM appointments WHERE ws = $1 AND created_at >= $2 AND by_aria AND status <> 'cancelled' GROUP BY service_id ORDER BY total DESC LIMIT 5", [ws.slug, since]),
    q<{ via: string; n: number; total: number }>("SELECT via, COUNT(*)::int AS n, SUM(price)::int AS total FROM appointments WHERE ws = $1 AND created_at >= $2 AND status <> 'cancelled' GROUP BY via ORDER BY n DESC", [ws.slug, since]),
    one<{ answered: number; useful: number }>("SELECT COUNT(*) FILTER (WHERE status = 'completed')::int AS answered, COUNT(*) FILTER (WHERE outcome IN ('Booked','Moved to a new time','Confirmed'))::int AS useful FROM calls WHERE ws = $1 AND started_at >= $2", [ws.slug, since]),
  ]);

  const pick = (s: string) => bySource.filter((r) => r.source === s).reduce((a, r) => ({ n: a.n + r.n, total: a.total + r.total }), { n: 0, total: 0 });
  const sum = (f: (r: Agg) => boolean, k: "n" | "total") => bySource.filter(f).reduce((a, r) => a + r[k], 0);
  const [fills, winbacks, recalls, missed] = ["cancellation_fill", "winback", "recall", "missed_call"].map(pick);
  const savedN = { n: saved?.n ?? 0, total: saved?.total ?? 0 };
  const rate = visits && visits.total ? (visits.n / visits.total) * 100 : 0;
  const total = visits?.total ?? 0;

  const series = new Map<string, { aria: number; staff: number }>();
  for (let i = days - 1; i >= 0; i--) series.set(addDays(today, -i), { aria: 0, staff: 0 });
  for (const r of rows) {
    const day = wallFrom(Number(r.created_at), ws.cfg.tz).date;
    const cur = series.get(day);
    if (cur) series.set(day, r.by_aria ? { ...cur, aria: cur.aria + r.price } : { ...cur, staff: cur.staff + r.price });
  }

  return {
    days,
    bookings: {
      total: sum(() => true, "n"),
      aria: sum((r) => r.by_aria, "n"),
      ariaValue: sum((r) => r.by_aria, "total"),
      staffValue: sum((r) => !r.by_aria, "total"),
      afterHours: after?.n ?? 0,
    },
    recovered: {
      total: fills.total + winbacks.total + recalls.total + missed.total + savedN.total,
      fills: fills.n, fillsValue: fills.total,
      winbacks: winbacks.n, winbacksValue: winbacks.total,
      recalls: recalls.n, recallsValue: recalls.total,
      missed: missed.n, missedValue: missed.total,
      saved: savedN.n, savedValue: savedN.total,
    },
    noShow: {
      rate, baseline: ws.cfg.baselineNoShow, visits: total,
      avoided: Math.max(0, Math.round(((ws.cfg.baselineNoShow - rate) / 100) * total)),
    },
    reply: { ariaSec: reply?.sec ?? null },
    rating: { avg: rating?.avg ?? null, count: rating?.n ?? 0 },
    series: Array.from(series, ([day, v]) => ({ day, ...v })),
    channels,
    noShowWeeks: Array.from({ length: 6 }, (_, i) => {
      const start = addDays(today, -42 + i * 7);
      const end = addDays(start, 7);
      const set = weeks.filter((w) => w.day >= start && w.day < end);
      const ns = set.filter((w) => w.status === "no_show").length;
      return { label: start, visits: set.length, rate: set.length ? (ns / set.length) * 100 : 0 };
    }),
    via,
    calls: { answered: calls?.answered ?? 0, useful: calls?.useful ?? 0 },
    topServices: top,
  };
}
