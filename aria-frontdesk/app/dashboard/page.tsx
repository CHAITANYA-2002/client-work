"use client";

import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  BarChart,
  Bar,
  Cell,
} from "recharts";
import {
  TrendingUp,
  CalendarX,
  UserCheck,
  RefreshCw,
  MoonStar,
  Zap,
  ArrowUpRight,
  Sparkles,
  Dot,
} from "lucide-react";
import {
  KPIS,
  REVENUE_SERIES,
  CHANNEL_DATA,
  FUNNEL,
  TODAY_SCHEDULE,
  CONVERSATIONS,
  CAMPAIGNS,
  PROVIDERS,
  Source,
} from "@/lib/data/dashboard";
import { CalendarWeek } from "@/components/CalendarWeek";
import { formatCurrency, formatNumber, classNamesForStatus, cn } from "@/lib/utils";

const sourceStyle: Record<Source, string> = {
  "Filled cancellation": "bg-champagne/20 text-champagne-dark",
  "After-hours": "bg-plum/10 text-plum",
  "Revived lead": "bg-sage/15 text-sage",
  "New booking": "bg-line text-muted",
};

export default function Dashboard() {
  const scheduleValue = TODAY_SCHEDULE.reduce((s, a) => s + a.value, 0);

  return (
    <div className="container-x py-10">
      {/* header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="flex items-center gap-2 eyebrow">
            <Sparkles className="h-4 w-4" /> Powered by Aria
          </p>
          <h1 className="mt-1 font-display text-4xl text-plum-deep">Lumière Aesthetics</h1>
          <p className="mt-1 text-sm text-muted">Owner dashboard · June 2026 · all figures are sample data</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-line bg-ivory px-4 py-2 text-sm text-muted">This month</span>
          <span className="flex items-center gap-2 rounded-full bg-sage/15 px-4 py-2 text-sm font-medium text-sage">
            <span className="h-2 w-2 animate-pulse-dot rounded-full bg-sage" /> Aria is live
          </span>
        </div>
      </div>

      {/* KPI cards */}
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Kpi
          icon={TrendingUp}
          accent="text-champagne-dark"
          label="Revenue recovered"
          value={formatCurrency(KPIS.revenueRecovered.value)}
          delta={`+${KPIS.revenueRecovered.deltaPct}%`}
          sub={KPIS.revenueRecovered.sub}
          highlight
        />
        <Kpi
          icon={CalendarX}
          accent="text-plum"
          label="Cancellations filled"
          value={formatNumber(KPIS.cancellationsFilled.value)}
          delta={formatCurrency(KPIS.cancellationsFilled.dollars, { compact: true })}
          sub={KPIS.cancellationsFilled.sub}
        />
        <Kpi
          icon={UserCheck}
          accent="text-sage"
          label="No-shows prevented"
          value={formatNumber(KPIS.noShowsPrevented.value)}
          delta={formatCurrency(KPIS.noShowsPrevented.dollars, { compact: true })}
          sub={KPIS.noShowsPrevented.sub}
        />
        <Kpi
          icon={RefreshCw}
          accent="text-champagne-dark"
          label="Dead leads revived"
          value={formatNumber(KPIS.leadsRevived.value)}
          delta={formatCurrency(KPIS.leadsRevived.dollars, { compact: true })}
          sub={KPIS.leadsRevived.sub}
        />
        <Kpi
          icon={MoonStar}
          accent="text-plum"
          label="After-hours bookings"
          value={formatNumber(KPIS.afterHoursBookings.value)}
          delta={`${KPIS.afterHoursBookings.pct}%`}
          sub={KPIS.afterHoursBookings.sub}
        />
        <Kpi
          icon={Zap}
          accent="text-sage"
          label="Avg. response time"
          value={KPIS.responseTime.value}
          delta={`vs ${KPIS.responseTime.human} by hand`}
          sub={KPIS.responseTime.sub}
        />
      </div>

      {/* week calendar */}
      <div className="mt-6">
        <CalendarWeek />
      </div>

      {/* charts */}
      <div className="mt-6 grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <Panel title="Revenue recovered by Aria" subtitle="Cumulative across cancellations, revivals & saved no-shows">
          <ResponsiveContainer width="100%" height={260}>
            <AreaChart data={REVENUE_SERIES} margin={{ left: -10, right: 8, top: 8 }}>
              <defs>
                <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#C2A36B" stopOpacity={0.5} />
                  <stop offset="100%" stopColor="#C2A36B" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EE" vertical={false} />
              <XAxis dataKey="day" tick={{ fontSize: 11, fill: "#6A6F78" }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fontSize: 11, fill: "#6A6F78" }} tickLine={false} axisLine={false} tickFormatter={(v) => `$${v / 1000}k`} />
              <Tooltip
                contentStyle={{ borderRadius: 12, border: "1px solid #E5E7EE", fontSize: 13 }}
                formatter={(v: number) => [formatCurrency(v), "Recovered"]}
              />
              <Area type="monotone" dataKey="recovered" stroke="#A6884F" strokeWidth={2.5} fill="url(#rev)" />
            </AreaChart>
          </ResponsiveContainer>
        </Panel>

        <Panel title="Bookings by channel" subtitle="Where Aria is winning appointments">
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={CHANNEL_DATA} layout="vertical" margin={{ left: 24, right: 16 }}>
              <XAxis type="number" hide />
              <YAxis dataKey="channel" type="category" tick={{ fontSize: 12, fill: "#181A20" }} tickLine={false} axisLine={false} width={86} />
              <Tooltip cursor={{ fill: "#F6F7F9" }} contentStyle={{ borderRadius: 12, border: "1px solid #E5E7EE", fontSize: 13 }} formatter={(v: number) => [v, "Bookings"]} />
              <Bar dataKey="bookings" radius={[0, 8, 8, 0]} barSize={20}>
                {CHANNEL_DATA.map((_, i) => (
                  <Cell key={i} fill={["#4A2F43", "#6E4A63", "#C2A36B", "#7F9C7C", "#A6884F"][i % 5]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </Panel>
      </div>

      {/* funnel + campaigns */}
      <div className="mt-6 grid gap-4 lg:grid-cols-[1fr_1.3fr]">
        <Panel title="Dead-lead revival funnel" subtitle="From dormant CRM contacts to patients in the chair">
          <div className="space-y-3 pt-1">
            {FUNNEL.map((f, i) => {
              const pct = (f.count / FUNNEL[0].count) * 100;
              return (
                <div key={f.stage}>
                  <div className="mb-1 flex items-center justify-between text-sm">
                    <span className="font-medium text-ink">{f.stage}</span>
                    <span className="text-muted">
                      {formatNumber(f.count)} <span className="text-xs">· {f.note}</span>
                    </span>
                  </div>
                  <div className="h-7 overflow-hidden rounded-lg bg-cream">
                    <div
                      className="flex h-full items-center rounded-lg bg-gradient-to-r from-plum to-plum-soft px-3 text-xs font-semibold text-cream"
                      style={{ width: `${Math.max(pct, 12)}%`, opacity: 1 - i * 0.12 }}
                    >
                      {pct.toFixed(0)}%
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </Panel>

        <Panel title="Active automations" subtitle="Always-on campaigns running in the background">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-line text-xs uppercase tracking-wide text-muted">
                  <th className="pb-2 font-medium">Campaign</th>
                  <th className="pb-2 text-right font-medium">Sent</th>
                  <th className="pb-2 text-right font-medium">Booked</th>
                  <th className="pb-2 text-right font-medium">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {CAMPAIGNS.map((c) => (
                  <tr key={c.name}>
                    <td className="py-3 pr-3">
                      <p className="font-medium text-ink">{c.name}</p>
                      <p className="text-xs text-muted">{c.audience}</p>
                    </td>
                    <td className="py-3 text-right text-muted">{c.sent}</td>
                    <td className="py-3 text-right font-semibold text-plum">{c.booked}</td>
                    <td className="py-3 text-right font-semibold text-sage">{formatCurrency(c.revenue, { compact: true })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>

      {/* schedule + conversations */}
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Panel
          title="Today's schedule"
          subtitle={`${TODAY_SCHEDULE.length} appointments · ${formatCurrency(scheduleValue)} booked`}
        >
          <div className="space-y-2">
            {TODAY_SCHEDULE.map((a) => (
              <div key={a.time + a.patient} className="flex items-center gap-3 rounded-xl2 border border-line bg-cream/50 px-3 py-2.5">
                <div className="w-16 shrink-0 text-sm font-semibold text-plum">{a.time}</div>
                {PROVIDERS[a.provider as keyof typeof PROVIDERS] && (
                  <img
                    src={PROVIDERS[a.provider as keyof typeof PROVIDERS].avatar}
                    alt={a.provider}
                    className="h-8 w-8 shrink-0 rounded-full"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink">
                    {a.patient} · {a.treatment}
                  </p>
                  <p className="text-xs text-muted">{a.provider}</p>
                </div>
                <span className={cn("stat-chip shrink-0", sourceStyle[a.source])}>{a.source}</span>
                <div className="w-14 shrink-0 text-right text-sm font-semibold text-ink">{formatCurrency(a.value, { compact: true })}</div>
              </div>
            ))}
          </div>
        </Panel>

        <Panel title="Recent conversations" subtitle="What Aria has been handling — live">
          <div className="space-y-2">
            {CONVERSATIONS.map((c) => (
              <div key={c.name + c.when} className="rounded-xl2 border border-line bg-cream/50 px-3 py-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium text-ink">
                    {c.name}
                    <span className="ml-2 text-xs font-normal text-muted">via {c.channel}</span>
                  </p>
                  <span className="text-xs text-muted">{c.when}</span>
                </div>
                <p className="mt-0.5 truncate text-sm italic text-muted">“{c.snippet}”</p>
                <div className="mt-1.5 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className={cn("stat-chip", classNamesForStatus(c.status))}>{c.status}</span>
                    <span className="text-xs text-muted">{c.intent}</span>
                  </div>
                  {c.value > 0 && (
                    <span className="flex items-center text-xs font-semibold text-sage">
                      <ArrowUpRight className="h-3.5 w-3.5" /> {formatCurrency(c.value)}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      {/* footer note */}
      <p className="mt-8 flex items-center justify-center gap-1 text-center text-xs text-muted">
        <Dot className="h-4 w-4" /> Demo dashboard with fictional patients & analytics — your real numbers plug in via your booking system & CRM.
      </p>
    </div>
  );
}

/* ---------- helpers ---------- */

function Kpi({
  icon: Icon,
  label,
  value,
  delta,
  sub,
  accent,
  highlight,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  delta: string;
  sub: string;
  accent: string;
  highlight?: boolean;
}) {
  return (
    <div className={cn("card p-5", highlight && "ring-1 ring-champagne/40")}>
      <div className="flex items-center justify-between">
        <span className="text-sm text-muted">{label}</span>
        <Icon className={cn("h-5 w-5", accent)} />
      </div>
      <p className="mt-2 font-display text-3xl font-semibold text-plum-deep">{value}</p>
      <div className="mt-1 flex items-center gap-2">
        <span className="stat-chip bg-sage/15 text-sage">{delta}</span>
        <span className="text-xs text-muted">{sub}</span>
      </div>
    </div>
  );
}

function Panel({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="card p-5">
      <div className="mb-4">
        <h3 className="font-display text-lg text-plum-deep">{title}</h3>
        {subtitle && <p className="text-xs text-muted">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}
