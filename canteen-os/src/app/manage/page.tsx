import Link from 'next/link'
import { AlertTriangle, Lightbulb, TrendingUp } from 'lucide-react'
import { PeakHeatmap, RankBars, RevenueBars } from '@/components/charts'
import { RANGES, dashboard, type RangeKey } from '@/lib/analytics'
import { buildInsights } from '@/lib/insights'
import { managerScope } from '@/lib/auth'
import { lowStockCount } from '@/lib/inventory'
import { listOutlets } from '@/lib/outlets'
import { rupees, rupeesShort } from '@/lib/money'
import { PAYMENT_MODES, SHIFTS, shiftAt } from '@/lib/shifts'
import { dayName, prettyDate, shortDate } from '@/lib/time'
import { DishTable } from './DishTable'
import { LiveRefresh } from './LiveRefresh'

export const metadata = { title: 'Dashboard' }

const RANGE_LABEL: Record<RangeKey, string> = { today: 'Today', '7d': 'Last 7 days', '30d': 'Last 30 days' }

function Delta({ now, prev, invert = false, unit = '%' }: { now: number; prev: number; invert?: boolean; unit?: string }) {
  if (!prev) return <span className="text-xs text-mute">no earlier data</span>
  const change = unit === '%' ? ((now - prev) / prev) * 100 : now - prev
  const good = invert ? change <= 0 : change >= 0
  return (
    <span className={`num text-xs font-semibold ${good ? 'text-leaf' : 'text-chili'}`}>
      {change >= 0 ? '▲' : '▼'} {Math.abs(change).toFixed(unit === '%' ? 0 : 1)}
      {unit}
    </span>
  )
}

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const { range = 'today' } = await searchParams
  const key = (range in RANGES ? range : 'today') as RangeKey
  const outlet = await managerScope()
  const [d, lowStock, outlets] = await Promise.all([dashboard(key, outlet), lowStockCount(outlet), listOutlets()])
  const outletName = outlet ? outlets.find((o) => o.id === outlet)?.name : null
  const insights = buildInsights(d)
  const compare = key === 'today' ? `vs last ${dayName(d.range.to)} till now` : 'vs previous period'

  const tiles = [
    { label: 'Revenue', value: rupees(d.now.revenue), delta: <Delta now={d.now.revenue} prev={d.prev.revenue} /> },
    { label: 'Orders', value: d.now.orders.toLocaleString('en-IN'), delta: <Delta now={d.now.orders} prev={d.prev.orders} /> },
    { label: 'Average bill', value: rupees(Math.round(d.now.aov)), delta: <Delta now={d.now.aov} prev={d.prev.aov} /> },
    { label: 'Order → ready', value: `${d.now.prep.toFixed(1)} min`, delta: <Delta now={d.now.prep} prev={d.prev.prep} invert unit=" min" /> },
    { label: 'Rating', value: d.now.rating ? `${d.now.rating.toFixed(2)}★` : '—', delta: <Delta now={d.now.rating} prev={d.prev.rating} unit="" /> },
    { label: 'App orders', value: `${Math.round(d.now.app * 100)}%`, delta: <Delta now={d.now.app * 100} prev={d.prev.app * 100} unit=" pts" /> },
  ]

  const shiftRevenue = SHIFTS.map((s) => ({
    label: s.label,
    value: d.hours.filter((h) => shiftAt(h.hour * 60 + 30).key === s.key).reduce((a, h) => a + h.revenue, 0),
    sub: s.hours,
  }))
  const payTotal = d.payments.reduce((s, p) => s + p.revenue, 0)

  return (
    <div className="mx-auto max-w-7xl">
      <LiveRefresh seconds={30} />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Sales dashboard{outletName ? ` · ${outletName}` : ' · all outlets'}</h1>
          <p className="mt-1 text-sm text-mute">
            {key === 'today' ? prettyDate(d.range.to) : `${shortDate(d.range.from)} – ${shortDate(d.range.to)}`} · {compare}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex gap-2 text-xs font-semibold">
            <span className="chip bg-sky/10 py-1 text-sky">{d.live.active} in kitchen</span>
            <span className="chip bg-leaf-soft py-1 text-leaf">{d.live.ready} ready</span>
            {d.live.soldout > 0 && <span className="chip bg-chili-soft py-1 text-chili">{d.live.soldout} sold out</span>}
            {lowStock > 0 && (
              <Link href="/manage/inventory?low=1" className="chip bg-saffron-soft py-1 text-brass-ink hover:underline">
                {lowStock} groceries low
              </Link>
            )}
          </div>
          <nav className="flex rounded-xl border border-line bg-card p-1 text-sm font-semibold">
            {(Object.keys(RANGES) as RangeKey[]).map((k) => (
              <Link key={k} href={`/manage?range=${k}`} className={`rounded-lg px-3 py-1.5 ${k === key ? 'bg-ink text-white' : 'text-ink-2'}`}>
                {RANGE_LABEL[k]}
              </Link>
            ))}
          </nav>
        </div>
      </div>

      <section className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {tiles.map((t) => (
          <div key={t.label} className="card p-4">
            <div className="text-xs font-semibold text-mute">{t.label}</div>
            <div className="num mt-1.5 text-2xl font-extrabold tracking-tight">{t.value}</div>
            <div className="mt-1">{t.delta}</div>
          </div>
        ))}
      </section>

      {insights.length > 0 && (
        <section className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {insights.map((i) => (
            <div key={i.title} className="card flex gap-3 p-4">
              <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${i.tone === 'warn' ? 'bg-chili-soft text-chili' : i.tone === 'good' ? 'bg-leaf-soft text-leaf' : 'bg-saffron-soft text-brass-ink'}`}>
                {i.tone === 'warn' ? <AlertTriangle size={17} /> : i.tone === 'good' ? <TrendingUp size={17} /> : <Lightbulb size={17} />}
              </span>
              <div>
                <div className="text-sm font-bold">{i.title}</div>
                <p className="mt-0.5 text-[13px] leading-snug text-mute">{i.text}</p>
              </div>
            </div>
          ))}
        </section>
      )}

      <section className="mt-4 grid gap-4 xl:grid-cols-3">
        <div className="card p-5 xl:col-span-2">
          <h2 className="font-bold">Revenue · last 30 days</h2>
          <p className="text-xs text-mute">Hover a bar for the day. Weekends are lighter in a weekday office.</p>
          <div className="mt-3">
            <RevenueBars today={d.range.to} data={d.daily.map((x) => ({ ...x, label: shortDate(x.day) }))} />
          </div>
        </div>
        <div className="card p-5">
          <h2 className="font-bold">How people paid</h2>
          <p className="text-xs text-mute">{RANGE_LABEL[key]}</p>
          <div className="mt-4">
            <RankBars
              color="#2f6f9f"
              rows={d.payments.map((p) => ({
                label: PAYMENT_MODES.find((m) => m.key === p.mode)?.label ?? p.mode,
                value: p.revenue,
                display: rupeesShort(p.revenue),
                sub: `${Math.round((p.revenue / Math.max(1, payTotal)) * 100)}%`,
              }))}
            />
          </div>
        </div>
      </section>

      <section className="card mt-4 p-5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-bold">Dish performance</h2>
            <p className="text-xs text-mute">
              {RANGE_LABEL[key]} · trend vs previous period · rating over 30 days · <b>prep tomorrow</b> = what to cook for {dayName(d.tomorrow)} (avg of last 4 {dayName(d.tomorrow)}s + 10%)
            </p>
          </div>
        </div>
        <div className="mt-3">
          <DishTable rows={d.dishes} tomorrowLabel={dayName(d.tomorrow)} />
        </div>
      </section>

      <section className="mt-4 grid gap-4 xl:grid-cols-3">
        <div className="card p-5 xl:col-span-2">
          <h2 className="font-bold">Peak hours</h2>
          <p className="text-xs text-mute">Average orders per hour, last 4 weeks. Use it for counter staffing and batch cooking.</p>
          <div className="mt-4">
            <PeakHeatmap cells={d.heat} weeks={4} />
          </div>
        </div>
        <div className="card p-5">
          <h2 className="font-bold">Revenue by shift</h2>
          <p className="text-xs text-mute">{RANGE_LABEL[key]}</p>
          <div className="mt-4">
            <RankBars rows={shiftRevenue.map((s) => ({ label: s.label, value: s.value, display: rupeesShort(s.value), sub: s.sub }))} />
          </div>
        </div>
      </section>

      <section className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className="card p-5">
          <h2 className="font-bold">Categories</h2>
          <div className="mt-4">
            <RankBars rows={d.categories.map((c) => ({ label: c.name, icon: c.icon, value: c.revenue, display: rupeesShort(c.revenue), sub: `${c.qty} sold` }))} />
          </div>
        </div>
        <div className="card p-5">
          <h2 className="font-bold">Spend by department</h2>
          <div className="mt-4">
            <RankBars color="#8a6a35" rows={d.depts.map((x) => ({ label: x.dept, value: x.revenue, display: rupeesShort(x.revenue), sub: x.dept === 'Walk-in' ? '' : `${x.people} people` }))} />
          </div>
        </div>
      </section>
    </div>
  )
}
