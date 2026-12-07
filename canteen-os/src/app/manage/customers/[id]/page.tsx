import Link from 'next/link'
import { notFound } from 'next/navigation'
import { customerDetail } from '@/lib/customers'
import { rupees } from '@/lib/money'
import { PAYMENT_MODES } from '@/lib/shifts'
import { getCanteen } from '@/lib/store'
import { istClock, istNow, shortDate } from '@/lib/time'
import { CustomerForm } from '../CustomerForm'
import { ActiveToggle, RechargeForm } from './Wallet'

export const metadata = { title: 'Employee' }

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id)
  if (!Number.isInteger(id) || id <= 0) notFound()
  const [data, canteen] = await Promise.all([customerDetail(id), getCanteen()])
  if (!data) notFound()
  const { customer: c, stats, orders, txns, favourites } = data
  const isEmployee = c.kind === 'employee'

  return (
    <div className="mx-auto max-w-6xl">
      <Link href="/manage/customers" className="text-sm font-semibold text-leaf">
        ← Employees
      </Link>
      <div className="mt-3 flex flex-wrap items-center gap-4">
        <span className="grid h-14 w-14 place-items-center rounded-2xl bg-leaf text-xl font-bold text-white">{c.name.slice(0, 1)}</span>
        <div className="flex-1">
          <h1 className="text-2xl font-extrabold tracking-tight">{c.name}</h1>
          <p className="text-sm text-mute">
            <span className="font-mono">{c.emp_code}</span> · {c.dept} {c.phone && `· ${c.phone}`} {!c.active && '· deactivated'}
          </p>
        </div>
        <ActiveToggle id={c.id} active={c.active} />
      </div>

      <section className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          ['Wallet balance', isEmployee ? rupees(c.wallet) : '—'],
          ['Spent this month', rupees(stats.month)],
          ['Lifetime orders', stats.orders.toLocaleString('en-IN')],
          ['Average bill', rupees(Math.round(stats.avg))],
        ].map(([label, value]) => (
          <div key={label} className="card p-4">
            <div className="text-xs font-semibold text-mute">{label}</div>
            <div className="num mt-1 text-xl font-extrabold">{value}</div>
          </div>
        ))}
      </section>

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-4">
          <section className="card p-5">
            <h2 className="font-bold">Recent orders</h2>
            <ul className="mt-3 divide-y divide-line-2 text-sm">
              {orders.map((o) => (
                <li key={o.id} className="flex items-center gap-3 py-2.5">
                  <span className="w-20 text-xs text-mute">
                    {shortDate(o.day)}
                    <br />
                    {istClock(o.created_at)}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{o.items}</span>
                  <span className="text-xs text-mute">{PAYMENT_MODES.find((m) => m.key === o.payment_mode)?.label}</span>
                  {o.rating && <span className="text-xs text-brass-ink">{o.rating}★</span>}
                  <Link href={`/bill/${o.id}`} target="_blank" className={`num w-16 text-right font-semibold ${o.status === 'cancelled' ? 'text-mute line-through' : ''}`}>
                    {rupees(o.total)}
                  </Link>
                </li>
              ))}
              {orders.length === 0 && <li className="py-6 text-center text-mute">No orders yet.</li>}
            </ul>
          </section>
          <section className="card p-5">
            <h2 className="font-bold">Profile</h2>
            <div className="mt-4">
              <CustomerForm value={c} />
            </div>
          </section>
        </div>

        <div className="space-y-4">
          {isEmployee && (
            <section className="card p-5">
              <h2 className="font-bold">Recharge wallet</h2>
              <p className="mt-1 text-xs text-mute">Money taken at the counter by UPI or cash goes into the prepaid wallet.</p>
              <RechargeForm id={c.id} />
            </section>
          )}
          {favourites.length > 0 && (
            <section className="card p-5">
              <h2 className="font-bold">Usually orders</h2>
              <ul className="mt-3 space-y-2 text-sm">
                {favourites.map((f) => (
                  <li key={f.name} className="flex items-center gap-2">
                    <span>{f.emoji}</span>
                    <span className="flex-1">{f.name}</span>
                    <span className="num text-mute">×{f.qty}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section className="card p-5">
            <h2 className="font-bold">Wallet history</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {txns.map((t) => (
                <li key={t.id} className="flex items-center gap-2">
                  <span className="flex-1">
                    <span className="block capitalize">{t.kind === 'order' ? `Order` : t.kind}</span>
                    <span className="text-xs text-mute">
                      {shortDate(istNow(new Date(t.created_at)).day)} · {t.note || (t.order_id ? `Bill #${t.order_id}` : '')}
                    </span>
                  </span>
                  <span className={`num font-semibold ${t.amount >= 0 ? 'text-leaf' : ''}`}>
                    {t.amount >= 0 ? '+' : '−'}
                    {rupees(Math.abs(t.amount))}
                  </span>
                </li>
              ))}
              {txns.length === 0 && <li className="text-mute">No wallet activity.</li>}
            </ul>
          </section>
        </div>
      </div>
    </div>
  )
}
