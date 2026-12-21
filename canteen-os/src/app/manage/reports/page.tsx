import { Download } from 'lucide-react'
import { dailySummary, walletStatement } from '@/lib/analytics'
import { gstSplit, rupees } from '@/lib/money'
import { getCanteen } from '@/lib/store'
import { addDays, istNow, monthLabel, prettyDate } from '@/lib/time'
import { managerScope } from '@/lib/auth'

export const metadata = { title: 'Reports' }

function monthsBack(n: number) {
  const out: string[] = []
  const [y, m] = istNow().day.split('-').map(Number)
  for (let i = 0; i < n; i++) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1))
    out.push(d.toISOString().slice(0, 7))
  }
  return out
}

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const months = monthsBack(3)
  const sp = await searchParams
  const month = months.includes(sp.month ?? '') ? sp.month! : months[0]
  const today = istNow().day
  const outlet = await managerScope()
  const [days, wallet, canteen] = await Promise.all([dailySummary(addDays(today, -13), today, outlet), walletStatement(month, outlet), getCanteen(outlet ?? undefined)])
  const monthDays = await dailySummary(`${month}-01`, `${month}-31`, outlet)
  const monthNet = monthDays.reduce((s, d) => s + d.net, 0)
  const gst = gstSplit(monthNet, canteen.gst)
  const walletTotal = wallet.reduce((s, p) => s + p.amount, 0)
  const byDept = new Map<string, number>()
  for (const p of wallet) byDept.set(p.dept, (byDept.get(p.dept) ?? 0) + p.amount)

  return (
    <div className="mx-auto max-w-7xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Reports{outlet ? ` · ${canteen.name}` : ' · all outlets'}</h1>
          <p className="mt-1 text-sm text-mute">Day close for the cash counter, GST for accounts, wallet spend per employee. Everything downloads as CSV for Excel.</p>
        </div>
        <form className="flex items-center gap-2">
          <select name="month" defaultValue={month} className="field w-auto py-2">
            {months.map((m) => (
              <option key={m} value={m}>
                {monthLabel(m)}
              </option>
            ))}
          </select>
          <button className="btn btn-dark py-2">Show</button>
        </form>
      </div>

      <section className="mt-5 grid gap-3 md:grid-cols-4">
        {[
          [`Net sales · ${monthLabel(month)}`, rupees(monthNet)],
          ['Taxable value', rupees(gst.taxable)],
          [`CGST ${canteen.gst / 2}% + SGST ${canteen.gst / 2}%`, rupees(gst.tax)],
          ['Paid from wallets', rupees(walletTotal)],
        ].map(([l, v]) => (
          <div key={l} className="card p-4">
            <div className="text-xs font-semibold text-mute">{l}</div>
            <div className="num mt-1 text-xl font-extrabold">{v}</div>
          </div>
        ))}
      </section>

      <section className="card mt-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-bold">Day close · last 14 days</h2>
            <p className="text-xs text-mute">Match the cash drawer and UPI settlement against these numbers at end of day.</p>
          </div>
          <div className="flex gap-2">
            <a href={`/manage/reports/export?type=daily&from=${addDays(today, -13)}&to=${today}`} className="btn btn-ghost py-2">
              <Download size={15} /> Day close CSV
            </a>
            <a href={`/manage/reports/export?type=dishes&from=${month}-01&to=${month}-31`} className="btn btn-ghost py-2">
              <Download size={15} /> Dish-wise sales ({monthLabel(month)})
            </a>
          </div>
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[860px] text-sm">
            <thead>
              <tr className="border-b border-line text-right text-xs text-mute">
                <th className="py-2 text-left font-semibold">Day</th>
                {['Orders', 'Cash', 'UPI', 'Card', 'Wallet', 'At counter', 'Net sales', 'Cancelled'].map((h) => (
                  <th key={h} className="py-2 pl-3 font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {days.map((d) => (
                <tr key={d.day} className="border-b border-line-2 text-right">
                  <td className="py-2 text-left font-medium">{prettyDate(d.day)}</td>
                  <td className="num py-2 pl-3">{d.orders}</td>
                  <td className="num py-2 pl-3">{rupees(d.cash)}</td>
                  <td className="num py-2 pl-3">{rupees(d.upi)}</td>
                  <td className="num py-2 pl-3">{rupees(d.card)}</td>
                  <td className="num py-2 pl-3">{rupees(d.wallet)}</td>
                  <td className="num py-2 pl-3">{rupees(d.counter)}</td>
                  <td className="num py-2 pl-3 font-bold">{rupees(d.net)}</td>
                  <td className="num py-2 pl-3 text-mute">{d.cancelled}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card mt-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-bold">Wallet spend per employee · {monthLabel(month)}</h2>
            <p className="text-xs text-mute">
              {wallet.length} employees · {rupees(walletTotal)} paid from prepaid wallets.
            </p>
          </div>
          <a href={`/manage/reports/export?type=wallet&month=${month}`} className="btn btn-primary py-2">
            <Download size={15} /> Wallet CSV
          </a>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {[...byDept].sort((a, b) => b[1] - a[1]).map(([dept, amt]) => (
            <span key={dept} className="chip bg-line-2 py-1 text-ink-2">
              {dept} <b className="num">{rupees(amt)}</b>
            </span>
          ))}
        </div>
        <div className="mt-3 max-h-96 overflow-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-card">
              <tr className="border-b border-line text-left text-xs text-mute">
                <th className="py-2 font-semibold">Employee ID</th>
                <th className="py-2 font-semibold">Name</th>
                <th className="py-2 font-semibold">Department</th>
                <th className="py-2 text-right font-semibold">Orders</th>
                <th className="py-2 text-right font-semibold">Spent</th>
              </tr>
            </thead>
            <tbody>
              {wallet.map((p) => (
                <tr key={p.emp_code} className="border-b border-line-2">
                  <td className="py-2 font-mono text-xs">{p.emp_code}</td>
                  <td className="py-2">{p.name}</td>
                  <td className="py-2 text-ink-2">{p.dept}</td>
                  <td className="num py-2 text-right">{p.orders}</td>
                  <td className="num py-2 text-right font-semibold">{rupees(p.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
