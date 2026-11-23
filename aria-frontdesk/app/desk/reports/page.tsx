"use client";

import { useState } from "react";
import { useDesk } from "@/components/desk/DeskShell";
import { CHANNEL, cx, Loading, LoadError } from "@/components/ui";
import { desk, usePoll } from "@/lib/client";
import { fmtDate } from "@/lib/core/time";
import type { Report } from "@/lib/server/reports";

export default function ReportsPage() {
  const d = useDesk();
  const [days, setDays] = useState<7 | 30>(30);
  const { data: r, error, refresh } = usePoll<Report>(() => desk<Report>("report", { days }), 10000, [days]);
  if (!r) return error ? <LoadError error={error} retry={refresh} /> : <Loading />;
  const share = r.bookings.total ? Math.round((r.bookings.aria / r.bookings.total) * 100) : 0;
  const rec: [string, string, number, number][] = [
    ["Cancelled slots refilled", "A slot was cancelled, and someone from the waitlist took it", r.recovered.fills, r.recovered.fillsValue],
    ["Old enquiries brought back", "Booked after a win-back message", r.recovered.winbacks, r.recovered.winbacksValue],
    ["Due patients rebooked", "Booked after a recall message", r.recovered.recalls, r.recovered.recallsValue],
    ["Missed calls turned into visits", "Booked after Aria texted back a missed call", r.recovered.missed, r.recovered.missedValue],
    ["Moved instead of missed", "Patient answered a reminder by choosing a new time", r.recovered.saved, r.recovered.savedValue],
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto font-display text-3xl font-medium">Reports</h1>
        <div className="flex rounded-lg border border-line bg-white p-0.5">
          {([7, 30] as const).map((n) => <button key={n} aria-pressed={days === n} onClick={() => setDays(n)} className={cx("rounded-md px-3 py-1.5 text-sm font-semibold", days === n ? "bg-plum text-white" : "text-pencil")}>{n} days</button>)}
        </div>
        <a className="btn-line" href="/api/export?kind=appointments">Download bookings</a>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_1.3fr]">
        <section className="rounded-xl bg-plum-deep px-6 py-6 text-white">
          <p className="text-sm text-white/70">Recovered by Aria in {r.days} days</p>
          <p className="mt-1 font-display text-5xl font-medium tabular-nums">{d.money(r.recovered.total)}</p>
          <p className="mt-3 max-w-sm text-sm text-white/75">Only visits that would not have happened otherwise. Ordinary bookings Aria took are counted separately below.</p>
        </section>
        <section className="sheet">
          <table className="w-full text-sm">
            <caption className="sr-only">How the recovered total is made up</caption>
            <tbody className="divide-y divide-line">
              {rec.map(([l, how, n, v]) => (
                <tr key={l}>
                  <td className="px-5 py-2.5"><p className="font-medium">{l}</p><p className="text-xs text-pencil">{how}</p></td>
                  <td className="px-2 py-2.5 text-right tabular-nums text-pencil">{n}</td>
                  <td className="px-5 py-2.5 text-right font-semibold tabular-nums">{d.money(v)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>

      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line lg:grid-cols-5">
        {([
          [`${r.bookings.aria} of ${r.bookings.total}`, `bookings taken by Aria (${share}%)`],
          [String(r.bookings.afterHours), "of those while the clinic was closed"],
          [r.reply.ariaSec === null ? "–" : r.reply.ariaSec < 60 ? `${Math.max(1, Math.round(r.reply.ariaSec))} sec` : `${Math.round(r.reply.ariaSec / 60)} min`, "typical reply time"],
          [`${r.noShow.rate.toFixed(1)}%`, `no-shows, against ${r.noShow.baseline}% before. About ${r.noShow.avoided} fewer empty chairs`],
          [r.rating.avg ? r.rating.avg.toFixed(1) : "–", `average rating from ${r.rating.count} patients`],
        ] as [string, string][]).map(([v, l]) => (
          <div key={l} className="bg-white px-4 py-4">
            <dd className="font-display text-2xl font-medium tabular-nums">{v}</dd>
            <dt className="mt-0.5 text-[13px] leading-snug text-pencil">{l}</dt>
          </div>
        ))}
      </dl>

      <section className="sheet px-5 py-4">
        <h2 className="font-semibold">Value booked each day</h2>
        <p className="mb-3 flex gap-4 text-xs text-pencil">
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-plum" /> Aria, {d.money(r.bookings.ariaValue)}</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-brass" /> Front desk, {d.money(r.bookings.staffValue)}</span>
        </p>
        <DayBars r={r} money={d.money} locale={d.cfg.locale} />
      </section>

      <div className="grid gap-5 lg:grid-cols-3">
        <section className="sheet px-5 py-4">
          <h2 className="mb-3 font-semibold">No-show rate by week</h2>
          <WeekLine r={r} locale={d.cfg.locale} />
        </section>
        <section className="sheet px-5 py-4">
          <h2 className="mb-3 font-semibold">Where Aria&apos;s bookings came from</h2>
          <HBars rows={r.channels.map((c) => [CHANNEL[c.channel] ?? c.channel, c.n, String(c.n)])} />
        </section>
        <section className="sheet px-5 py-4">
          <h2 className="mb-3 font-semibold">Aria&apos;s best sellers</h2>
          <HBars rows={r.topServices.map((s) => [d.svc(s.service_id)?.name ?? s.service_id, s.total, d.money(s.total)])} />
        </section>
      </div>
    </div>
  );
}

function DayBars({ r, money, locale }: { r: Report; money: (n: number) => string; locale: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...r.series.map((s) => s.aria + s.staff));
  const W = 900;
  const H = 200;
  const L = 64;
  const bw = (W - L) / r.series.length;
  const h = hover === null ? null : r.series[hover];
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H + 22}`} className="w-full" role="img" aria-label="Value booked each day by Aria and by the front desk" onMouseLeave={() => setHover(null)}>
        {[0.5, 1].map((f) => <g key={f}><line x1={L} x2={W} y1={H - H * f * 0.9} y2={H - H * f * 0.9} stroke="#E1E2EA" /><text x={L - 8} y={H - H * f * 0.9 + 4} textAnchor="end" fontSize={11} fill="#6A6671">{money(max * f)}</text></g>)}
        <line x1={L} x2={W} y1={H} y2={H} stroke="#C6C8D3" />
        {r.series.map((s, i) => {
          const a = (s.aria / max) * H * 0.9;
          const f = (s.staff / max) * H * 0.9;
          const x = L + i * bw + bw * 0.14;
          const w = bw * 0.72;
          return (
            <g key={s.day} onMouseEnter={() => setHover(i)} opacity={hover === null || hover === i ? 1 : 0.55}>
              <rect x={L + i * bw} y={0} width={bw} height={H} fill="transparent" />
              <rect x={x} y={H - a} width={w} height={a} fill="#4A2F43" rx={2} />
              {f > 0 && <rect x={x} y={H - a - f - 2} width={w} height={f} fill="#C2A36B" rx={2} />}
              {(r.series.length <= 7 || i % 5 === 0) && <text x={L + i * bw + bw / 2} y={H + 16} textAnchor="middle" fontSize={11} fill="#6A6671">{fmtDate(s.day, locale, { day: "numeric", month: "short" })}</text>}
            </g>
          );
        })}
      </svg>
      {h && hover !== null && (
        <div className="pointer-events-none absolute top-0 -translate-x-1/2 rounded-lg bg-plum-deep px-3 py-2 text-xs text-white shadow-lg" style={{ left: `${Math.min(88, Math.max(12, ((L + (hover + 0.5) * bw) / W) * 100))}%` }}>
          <p className="font-semibold">{fmtDate(h.day, locale)}</p>
          <p>Aria {money(h.aria)}</p>
          <p>Front desk {money(h.staff)}</p>
        </div>
      )}
    </div>
  );
}

function WeekLine({ r, locale }: { r: Report; locale: string }) {
  const W = 300;
  const H = 130;
  const max = Math.max(r.noShow.baseline * 1.15, ...r.noShowWeeks.map((w) => w.rate), 1);
  const x = (i: number) => 20 + (i * (W - 40)) / Math.max(1, r.noShowWeeks.length - 1);
  const y = (v: number) => H - (v / max) * (H - 18);
  const pts = r.noShowWeeks.map((w, i) => `${x(i)},${y(w.rate)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H + 22}`} className="w-full" role="img" aria-label={`Weekly no-show rate, against ${r.noShow.baseline}% before Aria`}>
      <line x1={0} x2={W} y1={y(r.noShow.baseline)} y2={y(r.noShow.baseline)} stroke="#A8323F" strokeDasharray="4 4" />
      <text x={W} y={y(r.noShow.baseline) - 5} textAnchor="end" fontSize={11} fill="#A8323F">Before Aria {r.noShow.baseline}%</text>
      <polyline points={pts} fill="none" stroke="#2F6B4F" strokeWidth={2.5} strokeLinejoin="round" />
      {r.noShowWeeks.map((w, i) => (
        <g key={w.label}>
          <circle cx={x(i)} cy={y(w.rate)} r={4} fill="#2F6B4F" />
          <text x={x(i)} y={y(w.rate) + 16 > H ? y(w.rate) - 8 : y(w.rate) + 16} textAnchor="middle" fontSize={10} fill="#2A1D27">{w.rate.toFixed(0)}%</text>
          <text x={x(i)} y={H + 18} textAnchor="middle" fontSize={10} fill="#6A6671">{fmtDate(w.label, locale, { day: "numeric", month: "short" })}</text>
        </g>
      ))}
    </svg>
  );
}

function HBars({ rows }: { rows: [string, number, string][] }) {
  const max = Math.max(1, ...rows.map((r) => r[1]));
  if (rows.length === 0) return <p className="py-6 text-center text-sm text-pencil">Nothing in this period yet.</p>;
  return (
    <ul className="space-y-2.5 text-sm">
      {rows.map(([l, v, t]) => (
        <li key={l}>
          <p className="flex justify-between gap-3"><span>{l}</span><span className="font-semibold tabular-nums">{t}</span></p>
          <div className="mt-1 h-2 rounded-full bg-mist"><div className="h-2 rounded-full bg-plum" style={{ width: `${(v / max) * 100}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}
