import Link from 'next/link'
import { UserPlus } from 'lucide-react'
import { listCustomers } from '@/lib/customers'
import { rupees } from '@/lib/money'
import { DEPTS } from '@/lib/shifts'
import { shortDate } from '@/lib/time'

export const metadata = { title: 'Employees' }

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ q?: string; dept?: string; sort?: string }> }) {
  const sp = await searchParams
  const term = (sp.q ?? '').slice(0, 40)
  const dept = sp.dept ?? ''
  const sort = sp.sort ?? 'spend'
  const rows = await listCustomers({ term, dept, sort })
  const employees = rows.filter((r) => r.kind === 'employee')
  const walletTotal = employees.reduce((s, r) => s + r.wallet, 0)
  const active30 = rows.filter((r) => r.orders > 0).length

  return (
    <div className="mx-auto max-w-7xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Employees & wallet</h1>
          <p className="mt-1 text-sm text-mute">
            {rows.length} accounts · {active30} ate here in the last 30 days · {rupees(walletTotal)} prepaid in wallets
          </p>
        </div>
        <Link href="/manage/customers/new" className="btn btn-primary">
          <UserPlus size={16} /> Add employee
        </Link>
      </div>
      <form className="mt-5 flex flex-wrap items-end gap-2">
        <input name="q" defaultValue={term} placeholder="Name, employee ID or phone" className="field w-64 py-2" />
        <select name="dept" defaultValue={dept} className="field w-auto py-2">
          <option value="">All departments</option>
          {[...DEPTS, 'Guest'].map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
        <select name="sort" defaultValue={sort} className="field w-auto py-2">
          <option value="spend">Top spenders (30 days)</option>
          <option value="recent">Recently visited</option>
          <option value="wallet">Wallet balance</option>
          <option value="name">Name</option>
        </select>
        <button className="btn btn-dark py-2">Apply</button>
      </form>
      <div className="card mt-4 overflow-x-auto">
        <table className="w-full min-w-[820px] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-mute">
              <th className="px-4 py-3 font-semibold">Employee</th>
              <th className="px-3 py-3 font-semibold">Department</th>
              <th className="px-3 py-3 text-right font-semibold">Orders · 30d</th>
              <th className="px-3 py-3 text-right font-semibold">Spend · 30d</th>
              <th className="px-3 py-3 text-right font-semibold">Wallet</th>
              <th className="px-3 py-3 font-semibold">Last visit</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className={`border-b border-line-2 hover:bg-paper ${r.active ? '' : 'opacity-50'}`}>
                <td className="px-4 py-2.5">
                  <Link href={`/manage/customers/${r.id}`} className="flex items-center gap-2.5">
                    <span className="grid h-8 w-8 place-items-center rounded-full bg-leaf-soft text-xs font-bold text-leaf">{r.name.slice(0, 1)}</span>
                    <span>
                      <span className="block font-semibold">{r.name}</span>
                      <span className="font-mono text-xs text-mute">{r.emp_code}</span>
                    </span>
                  </Link>
                </td>
                <td className="px-3 py-2.5 text-ink-2">{r.dept}</td>
                <td className="num px-3 py-2.5 text-right">{r.orders}</td>
                <td className="num px-3 py-2.5 text-right font-semibold">{rupees(r.spend)}</td>
                <td className="num px-3 py-2.5 text-right">{r.kind === 'employee' ? rupees(r.wallet) : '—'}</td>
                <td className="px-3 py-2.5 text-ink-2">{r.last_day ? shortDate(r.last_day) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
