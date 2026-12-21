import Link from 'next/link'
import { Smartphone, Store, TabletSmartphone } from 'lucide-react'
import { managerScope } from '@/lib/auth'
import { q } from '@/lib/db'
import { rupees } from '@/lib/money'
import { PAYMENT_MODES } from '@/lib/shifts'
import { istClock, istNow, prettyDate } from '@/lib/time'
import { CancelButton } from './CancelButton'

export const metadata = { title: 'Orders' }

const STATUS_STYLE: Record<string, string> = {
  new: 'bg-sky/10 text-sky',
  preparing: 'bg-saffron-soft text-brass-ink',
  ready: 'bg-leaf-soft text-leaf',
  collected: 'bg-line-2 text-mute',
  cancelled: 'bg-chili-soft text-chili',
}

type Row = { id: number; outlet: string; token: number; created_at: string; status: string; channel: string; total: number; payment_mode: string; customer: string | null; emp_code: string | null; items: string; rating: number | null }

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ day?: string; status?: string; pay?: string; q?: string }> }) {
  const sp = await searchParams
  const day = /^\d{4}-\d{2}-\d{2}$/.test(sp.day ?? '') ? sp.day! : istNow().day
  const status = sp.status ?? ''
  const pay = sp.pay ?? ''
  const term = (sp.q ?? '').slice(0, 40)
  const outlet = await managerScope()
  const rows = await q<Row>(
    `SELECT o.id, ot.name AS outlet, o.token, o.created_at, o.status, o.channel, o.total - o.discount AS total, o.payment_mode, o.rating, c.name AS customer, c.emp_code,
            (SELECT string_agg(i.qty || '× ' || i.name, ', ' ORDER BY i.id) FROM order_items i WHERE i.order_id = o.id) AS items
     FROM orders o LEFT JOIN customers c ON c.id = o.customer_id JOIN outlets ot ON ot.id = o.outlet_id
     WHERE o.day = $1 AND ($2 = '' OR o.status = $2) AND ($3 = '' OR o.payment_mode = $3) AND ($5::int IS NULL OR o.outlet_id = $5)
       AND ($4 = '' OR o.token::text = $4 OR c.name ILIKE '%' || $4 || '%' OR c.emp_code ILIKE '%' || $4 || '%')
     ORDER BY o.created_at DESC LIMIT 300`,
    [day, status, pay, term, outlet],
  )
  const live = rows.filter((r) => r.status !== 'cancelled')
  const total = live.reduce((s, r) => s + r.total, 0)

  return (
    <div className="mx-auto max-w-7xl">
      <h1 className="text-2xl font-extrabold tracking-tight">Orders & bills</h1>
      <p className="mt-1 text-sm text-mute">
        {prettyDate(day)} · {live.length} orders · {rupees(total)}
        {rows.length === 300 && ' · showing latest 300'}
      </p>
      <form className="mt-5 flex flex-wrap items-end gap-2">
        <label>
          <span className="text-xs font-semibold text-mute">Day</span>
          <input type="date" name="day" defaultValue={day} max={istNow().day} className="field mt-1 py-1.5" />
        </label>
        <label>
          <span className="text-xs font-semibold text-mute">Status</span>
          <select name="status" defaultValue={status} className="field mt-1 py-1.5">
            <option value="">All</option>
            {Object.keys(STATUS_STYLE).map((s) => (
              <option key={s} value={s} className="capitalize">
                {s}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="text-xs font-semibold text-mute">Payment</span>
          <select name="pay" defaultValue={pay} className="field mt-1 py-1.5">
            <option value="">All</option>
            {PAYMENT_MODES.map((m) => (
              <option key={m.key} value={m.key}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="text-xs font-semibold text-mute">Token / employee</span>
          <input name="q" defaultValue={term} placeholder="42 or E10001" className="field mt-1 w-44 py-1.5" />
        </label>
        <button className="btn btn-dark py-2">Filter</button>
        <a href={`/manage/reports/export?type=orders&from=${day}&to=${day}`} className="btn btn-ghost ml-auto py-2">
          Download CSV
        </a>
      </form>

      <div className="card mt-4 overflow-x-auto">
        <table className="w-full min-w-[900px] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-mute">
              <th className="px-4 py-3 font-semibold">Token</th>
              {!outlet && <th className="px-3 py-3 font-semibold">Outlet</th>}
              <th className="px-3 py-3 font-semibold">Time</th>
              <th className="px-3 py-3 font-semibold">Customer</th>
              <th className="px-3 py-3 font-semibold">Items</th>
              <th className="px-3 py-3 font-semibold">Payment</th>
              <th className="px-3 py-3 font-semibold">Status</th>
              <th className="px-3 py-3 text-right font-semibold">Amount</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-line-2">
                <td className="px-4 py-2.5">
                  <span className="flex items-center gap-2 font-mono font-bold">
                    #{r.token}
                    {r.channel === 'app' ? <Smartphone size={13} className="text-sky" /> : r.channel === 'kiosk' ? <TabletSmartphone size={13} className="text-brass-ink" /> : <Store size={13} className="text-mute" />}
                  </span>
                </td>
                {!outlet && <td className="px-3 py-2.5 text-ink-2">{r.outlet}</td>}
                <td className="px-3 py-2.5 text-ink-2">{istClock(r.created_at)}</td>
                <td className="px-3 py-2.5">{r.customer ? <span title={r.emp_code ?? ''}>{r.customer}</span> : <span className="text-mute">Walk-in</span>}</td>
                <td className="max-w-[280px] truncate px-3 py-2.5 text-ink-2" title={r.items}>
                  {r.items}
                </td>
                <td className="px-3 py-2.5">{PAYMENT_MODES.find((m) => m.key === r.payment_mode)?.label}</td>
                <td className="px-3 py-2.5">
                  <span className={`chip ${STATUS_STYLE[r.status]}`}>{r.status}</span>
                  {r.rating && <span className="ml-1.5 text-xs text-brass-ink">{r.rating}★</span>}
                </td>
                <td className="num px-3 py-2.5 text-right font-semibold">{rupees(r.total)}</td>
                <td className="whitespace-nowrap px-4 py-2.5 text-right">
                  <Link href={`/bill/${r.id}`} target="_blank" className="text-xs font-semibold text-leaf">
                    Bill
                  </Link>
                  {r.status !== 'cancelled' && r.status !== 'collected' && <CancelButton id={r.id} />}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={outlet ? 8 : 9} className="px-4 py-10 text-center text-mute">
                  No orders match.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
