import Link from 'next/link'
import { Download } from 'lucide-react'
import { managerScope } from '@/lib/auth'
import { listPurchases, vendorNames, vendorSpend } from '@/lib/inventory'
import { rupees } from '@/lib/money'
import { addDays, istNow, monthLabel, shortDate } from '@/lib/time'
import { getCanteen } from '@/lib/store'
import { PickOutlet } from '../../PickOutlet'
import { InventoryHeader } from '../Tabs'
import { BillActions } from './BillActions'

export const metadata = { title: 'Bills & suppliers' }

function lastMonths(n: number) {
  const out: string[] = []
  let day = istNow().day
  while (out.length < n) {
    const m = day.slice(0, 7)
    if (!out.includes(m)) out.push(m)
    day = addDays(`${m}-01`, -1)
  }
  return out
}

export default async function BillsPage({ searchParams }: { searchParams: Promise<{ month?: string; vendor?: string; unpaid?: string; saved?: string }> }) {
  const sp = await searchParams
  const outlet = await managerScope()
  if (!outlet) return <PickOutlet what="grocery bills" />
  const months = lastMonths(6)
  const unpaid = sp.unpaid === '1'
  const month = unpaid ? '' : months.includes(sp.month ?? '') ? sp.month! : months[0]
  const vendor = sp.vendor ?? ''
  const [bills, vendors, spend, canteen] = await Promise.all([listPurchases(outlet, { month, vendor, unpaid }), vendorNames(), vendorSpend(month || months[0], outlet), getCanteen(outlet)])
  const total = bills.reduce((s, b) => s + b.total, 0)
  const due = bills.filter((b) => !b.paid).reduce((s, b) => s + b.total, 0)

  return (
    <div className="mx-auto max-w-7xl">
      <InventoryHeader active="bills" title={`Bills & suppliers · ${canteen.name}`} sub={unpaid ? 'Bills not yet paid, all months' : `${monthLabel(month)} · ${bills.length} bills · ${rupees(total)}`} />
      {sp.saved && <p className="mt-4 rounded-xl bg-leaf-soft px-4 py-2.5 text-sm font-semibold text-leaf">Bill saved and stock updated.</p>}

      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0">
          <form className="flex flex-wrap items-end gap-2">
            <select name="month" defaultValue={month} className="field w-auto! py-2">
              {months.map((m) => (
                <option key={m} value={m}>
                  {monthLabel(m)}
                </option>
              ))}
            </select>
            <select name="vendor" defaultValue={vendor} className="field w-auto! py-2">
              <option value="">All suppliers</option>
              {vendors.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
            <label className="flex items-center gap-2 px-2 py-2 text-sm">
              <input type="checkbox" name="unpaid" value="1" defaultChecked={unpaid} /> Unpaid only
            </label>
            <button className="btn btn-dark py-2">Apply</button>
            <a href={`/manage/inventory/export?month=${month || months[0]}`} className="btn btn-ghost ml-auto py-2">
              <Download size={15} /> Purchase register (CSV)
            </a>
          </form>

          <div className="card mt-4 overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs text-mute">
                  <th className="px-4 py-3 font-semibold">Date</th>
                  <th className="px-3 py-3 font-semibold">Supplier · bill</th>
                  <th className="px-3 py-3 font-semibold">Items</th>
                  <th className="px-3 py-3 text-right font-semibold">Amount</th>
                  <th className="px-3 py-3 text-right font-semibold">Status</th>
                </tr>
              </thead>
              <tbody>
                {bills.map((b) => (
                  <tr key={b.id} className="border-b border-line-2 align-top hover:bg-paper/60">
                    <td className="whitespace-nowrap px-4 py-2.5">{shortDate(b.day)}</td>
                    <td className="px-3 py-2.5">
                      <span className="block font-semibold">{b.vendor}</span>
                      <span className="font-mono text-xs text-mute">{b.bill_no || '—'}</span>
                    </td>
                    <td className="max-w-md px-3 py-2.5 text-xs text-ink-2">
                      <span className="line-clamp-2">{b.items}</span>
                      {b.note && <span className="mt-0.5 block italic text-mute">{b.note}</span>}
                    </td>
                    <td className="num px-3 py-2.5 text-right font-semibold">{rupees(b.total)}</td>
                    <td className="px-3 py-2.5">
                      <BillActions id={b.id} paid={b.paid} label={`the ${b.vendor} bill of ${rupees(b.total)}`} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!bills.length && <p className="p-6 text-center text-sm text-mute">No bills here yet.</p>}
          </div>
          {due > 0 && !unpaid && (
            <p className="mt-3 text-sm text-chili">
              {rupees(due)} of these bills is still to be paid.{' '}
              <Link href="/manage/inventory/bills?unpaid=1" className="font-semibold underline">
                See all unpaid
              </Link>
            </p>
          )}
        </div>

        <aside className="card h-fit p-5">
          <h2 className="font-extrabold">Suppliers · {monthLabel(month || months[0])}</h2>
          <ul className="mt-3 space-y-3">
            {spend.map((s) => (
              <li key={s.vendor}>
                <Link href={`/manage/inventory/bills?month=${month || months[0]}&vendor=${encodeURIComponent(s.vendor)}`} className="flex items-baseline justify-between gap-2 hover:underline">
                  <span className="text-sm font-semibold">{s.vendor}</span>
                  <span className="num text-sm font-bold">{rupees(s.total)}</span>
                </Link>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-paper">
                  <div className="h-full rounded-full bg-leaf" style={{ width: `${Math.max(4, (s.total / (spend[0]?.total || 1)) * 100)}%` }} />
                </div>
                <div className="mt-0.5 flex justify-between text-xs text-mute">
                  <span>{s.bills} bills</span>
                  {s.due > 0 && <span className="text-chili">{rupees(s.due)} due</span>}
                </div>
              </li>
            ))}
            {!spend.length && <li className="text-sm text-mute">No purchases this month.</li>}
          </ul>
        </aside>
      </div>
    </div>
  )
}
