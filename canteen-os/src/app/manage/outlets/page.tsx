import Link from 'next/link'
import { Building2, Plus } from 'lucide-react'
import { rangeDays, RANGES, type RangeKey } from '@/lib/analytics'
import { rupees, rupeesShort } from '@/lib/money'
import { compareOutlets } from '@/lib/outlets'
import { foodCostPercent } from '@/lib/stock-math'
import { shortDate } from '@/lib/time'
import { ScopeButton } from '../OutletSwitch'

export const metadata = { title: 'Outlets' }

const RANGE_LABEL: Record<RangeKey, string> = { today: 'Today', '7d': 'Last 7 days', '30d': 'Last 30 days' }

/** The owner's view across outlets: who sells what, how the kitchen is coping, what groceries cost. */
export default async function OutletsPage({ searchParams }: { searchParams: Promise<{ range?: string; added?: string }> }) {
  const sp = await searchParams
  const key = (sp.range && sp.range in RANGES ? sp.range : '30d') as RangeKey
  const r = rangeDays(key)
  const rows = await compareOutlets(r.from, r.to, r.to)
  const open = rows.filter((o) => o.active)
  const sum = (f: (o: (typeof rows)[number]) => number) => open.reduce((s, o) => s + f(o), 0)
  const totals = {
    revenue: sum((o) => o.revenue),
    orders: sum((o) => o.orders),
    today: sum((o) => o.revenue_today),
    live: sum((o) => o.live),
    used: sum((o) => o.used),
    wasted: sum((o) => o.wasted),
    bought: sum((o) => o.bought),
    low: sum((o) => o.low_stock),
    dues: sum((o) => o.dues),
  }
  const top = Math.max(1, ...open.map((o) => o.revenue))
  const cost = (used: number, revenue: number) => {
    const p = foodCostPercent(used, revenue)
    return p === null ? '—' : `${p.toFixed(1)}%`
  }

  return (
    <div className="mx-auto max-w-7xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Outlets</h1>
          <p className="mt-1 text-sm text-mute">
            {open.length} open outlets · {key === 'today' ? 'today' : `${shortDate(r.from)} – ${shortDate(r.to)}`} · one wallet for employees at all of them
          </p>
        </div>
        <div className="flex items-center gap-2">
          <nav className="flex rounded-xl border border-line bg-card p-1 text-sm font-semibold">
            {(Object.keys(RANGES) as RangeKey[]).map((k) => (
              <Link key={k} href={`/manage/outlets?range=${k}`} className={`rounded-lg px-3 py-1.5 ${k === key ? 'bg-ink text-white' : 'text-ink-2'}`}>
                {RANGE_LABEL[k]}
              </Link>
            ))}
          </nav>
          <Link href="/manage/outlets/new" className="btn btn-primary">
            <Plus size={16} /> Add outlet
          </Link>
        </div>
      </div>
      {sp.added && <p className="mt-4 rounded-xl bg-leaf-soft px-4 py-2.5 text-sm font-semibold text-leaf">Outlet added. Pick it in the switcher at the top left to set up its menu and stock.</p>}

      <section className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {[
          { label: 'Sales · all outlets', value: rupees(totals.revenue), sub: `${totals.orders.toLocaleString('en-IN')} orders` },
          { label: 'Sales today', value: rupees(totals.today), sub: `${totals.live} orders in kitchens now` },
          { label: 'Food cost', value: cost(totals.used + totals.wasted, totals.revenue), sub: `${rupeesShort(totals.used + totals.wasted)} of groceries used` },
          { label: 'Groceries bought', value: rupees(totals.bought), sub: `${rupees(totals.wasted)} wasted` },
          { label: 'Items running low', value: String(totals.low), sub: 'across outlets', warn: totals.low > 0 },
          { label: 'Supplier dues', value: rupees(totals.dues), sub: 'unpaid bills', warn: totals.dues > 0 },
        ].map((t) => (
          <div key={t.label} className="card p-4">
            <div className="text-xs font-semibold text-mute">{t.label}</div>
            <div className={`num mt-1 text-xl font-extrabold ${t.warn ? 'text-chili' : ''}`}>{t.value}</div>
            <div className="mt-0.5 text-xs text-mute">{t.sub}</div>
          </div>
        ))}
      </section>

      <div className="card mt-5 overflow-x-auto">
        <table className="w-full min-w-[1080px] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-mute">
              <th className="px-4 py-3 font-semibold">Outlet</th>
              <th className="px-3 py-3 font-semibold">Sales</th>
              <th className="px-3 py-3 text-right font-semibold">Orders</th>
              <th className="px-3 py-3 text-right font-semibold">Avg bill</th>
              <th className="px-3 py-3 text-right font-semibold">App</th>
              <th className="px-3 py-3 text-right font-semibold">Rating</th>
              <th className="px-3 py-3 text-right font-semibold">Today</th>
              <th className="px-3 py-3 text-right font-semibold">Food cost</th>
              <th className="px-3 py-3 text-right font-semibold">Wasted</th>
              <th className="px-3 py-3 text-right font-semibold">Low stock</th>
              <th className="px-3 py-3 text-right font-semibold">Dues</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {rows.map((o) => {
              const fc = foodCostPercent(o.used + o.wasted, o.revenue)
              return (
                <tr key={o.id} className={`border-b border-line-2 ${o.active ? '' : 'opacity-50'}`}>
                  <td className="px-4 py-3">
                    <span className="flex items-center gap-2 font-semibold">
                      <Building2 size={15} className="text-leaf" />
                      {o.name}
                      {!o.active && <span className="chip bg-line-2 text-mute">closed</span>}
                    </span>
                    {o.site && <span className="block pl-6 text-xs text-mute">{o.site}</span>}
                  </td>
                  <td className="w-56 px-3 py-3">
                    <div className="num font-semibold">{rupees(o.revenue)}</div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-paper">
                      <div className="h-full rounded-full bg-leaf" style={{ width: `${Math.max(3, (o.revenue / top) * 100)}%` }} />
                    </div>
                  </td>
                  <td className="num px-3 py-3 text-right">{o.orders.toLocaleString('en-IN')}</td>
                  <td className="num px-3 py-3 text-right">{rupees(Math.round(o.aov))}</td>
                  <td className="num px-3 py-3 text-right">{Math.round(o.app * 100)}%</td>
                  <td className="num px-3 py-3 text-right">{o.rating ? `${o.rating.toFixed(2)}★` : '—'}</td>
                  <td className="num px-3 py-3 text-right">
                    {rupees(o.revenue_today)}
                    <span className="block text-xs text-mute">{o.live} in kitchen</span>
                  </td>
                  <td className={`num px-3 py-3 text-right font-semibold ${fc !== null && fc > 45 ? 'text-chili' : ''}`}>{fc === null ? '—' : `${fc.toFixed(1)}%`}</td>
                  <td className="num px-3 py-3 text-right">{rupees(o.wasted)}</td>
                  <td className={`num px-3 py-3 text-right ${o.low_stock ? 'font-semibold text-chili' : ''}`}>{o.low_stock}</td>
                  <td className={`num px-3 py-3 text-right ${o.dues ? 'text-chili' : ''}`}>{rupees(o.dues)}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    {o.active && (
                      <ScopeButton value={o.id} className="mr-3 text-xs font-semibold text-leaf hover:underline">
                        Open
                      </ScopeButton>
                    )}
                    <Link href={`/manage/outlets/${o.id}`} className="text-xs font-semibold text-mute hover:text-ink">
                      Edit
                    </Link>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-mute">
        &quot;Open&quot; switches every manager screen to that outlet: its dashboard, menu, orders, reports and grocery stock. Food cost is groceries used and wasted (at purchase price) divided by sales.
      </p>
    </div>
  )
}
