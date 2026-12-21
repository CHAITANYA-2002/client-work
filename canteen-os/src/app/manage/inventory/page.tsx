import Link from 'next/link'
import { AlertTriangle, ShoppingCart } from 'lucide-react'
import { managerScope } from '@/lib/auth'
import { inventoryMonth, listStock, shoppingList } from '@/lib/inventory'
import { rupees } from '@/lib/money'
import { STOCK_CATEGORIES, fmtQty, foodCostPercent, shoppingListText, type StockStatus } from '@/lib/stock-math'
import { getCanteen } from '@/lib/store'
import { istNow, monthLabel, prettyDate } from '@/lib/time'
import { ShareList } from './ShoppingList'
import { StockActions } from './StockActions'
import { PickOutlet } from '../PickOutlet'
import { InventoryHeader } from './Tabs'

export const metadata = { title: 'Grocery stock' }

const STATUS: Record<StockStatus, { label: string; cls: string }> = {
  out: { label: 'Out of stock', cls: 'bg-chili text-white' },
  low: { label: 'Low', cls: 'bg-chili-soft text-chili' },
  ok: { label: 'OK', cls: 'bg-leaf-soft text-leaf' },
}

/** Days the current stock lasts at last week's pace. */
function daysLeft(qty: number, used7d: number) {
  if (used7d <= 0) return null
  return qty / (used7d / 7)
}

export default async function InventoryPage({ searchParams }: { searchParams: Promise<{ q?: string; cat?: string; low?: string }> }) {
  const sp = await searchParams
  const outlet = await managerScope()
  if (!outlet) return <PickOutlet what="grocery stock" />
  const term = (sp.q ?? '').trim().toLowerCase().slice(0, 40)
  const cat = sp.cat ?? ''
  const lowOnly = sp.low === '1'
  const today = istNow().day
  const month = today.slice(0, 7)
  const [items, m, canteen] = await Promise.all([listStock(outlet), inventoryMonth(month, outlet), getCanteen(outlet)])
  const toBuy = shoppingList(items)
  const listText = shoppingListText(
    toBuy.map((r) => ({ name: r.name, qty: r.buy, unit: r.unit, vendor: r.vendor, estimate: r.estimate })),
    canteen.name,
    prettyDate(today),
  )
  const stockValue = items.reduce((s, i) => s + i.value, 0)
  const foodCost = foodCostPercent(m.used + m.wasted, m.sales)
  const shown = items.filter((i) => (!term || i.name.toLowerCase().includes(term)) && (!cat || i.category === cat) && (!lowOnly || i.status !== 'ok'))
  const groups = STOCK_CATEGORIES.map((c) => ({ category: c, rows: shown.filter((i) => i.category === c) })).filter((g) => g.rows.length)

  const tiles = [
    { label: 'Stock on hand', value: rupees(stockValue), sub: `${items.length} items` },
    { label: `Bought · ${monthLabel(month)}`, value: rupees(m.bought), sub: `${m.bills} bills` },
    { label: 'Used in kitchen', value: rupees(m.used), sub: 'this month, at cost' },
    { label: 'Food cost', value: foodCost === null ? '—' : `${foodCost.toFixed(1)}%`, sub: `of ${rupees(m.sales)} sales`, warn: foodCost !== null && foodCost > 45 },
    { label: 'Wasted', value: rupees(m.wasted), sub: 'this month', warn: m.used > 0 && m.wasted / m.used > 0.03 },
    { label: 'Supplier dues', value: rupees(m.due), sub: `${m.dueBills} unpaid bills`, href: '/manage/inventory/bills?unpaid=1' },
  ]

  return (
    <div className="mx-auto max-w-7xl">
      <InventoryHeader active="stock" title={`Grocery stock · ${canteen.name}`} sub="Everything this outlet buys and uses: rice, oil, vegetables, milk, boxes, gas." />

      <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {tiles.map((t) => {
          const body = (
            <>
              <div className="text-xs font-semibold text-mute">{t.label}</div>
              <div className={`num mt-1 text-xl font-extrabold ${t.warn ? 'text-chili' : ''}`}>{t.value}</div>
              <div className="mt-0.5 text-xs text-mute">{t.sub}</div>
            </>
          )
          return t.href ? (
            <Link key={t.label} href={t.href} className="card p-4 hover:border-ink/30">
              {body}
            </Link>
          ) : (
            <div key={t.label} className="card p-4">
              {body}
            </div>
          )
        })}
      </div>

      {toBuy.length > 0 && (
        <section className="card mt-5 border-chili/30 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 font-extrabold text-chili">
              <AlertTriangle size={18} /> {toBuy.length} items running low
            </h2>
            <div className="flex flex-wrap gap-2">
              <ShareList text={listText} />
              <Link href="/manage/inventory/purchase?from=low" className="btn btn-dark px-3 py-1.5 text-xs">
                <ShoppingCart size={14} /> Bought these · enter bill
              </Link>
            </div>
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {toBuy.map((r) => (
              <div key={r.id} className="flex items-center justify-between rounded-xl bg-paper px-3 py-2 text-sm">
                <span>
                  <b>{r.name}</b>
                  <span className="block text-xs text-mute">
                    Left {fmtQty(r.qty, r.unit)} · min {fmtQty(r.min_qty, r.unit)}
                  </span>
                </span>
                <span className="text-right">
                  <span className="flex items-center gap-1 font-semibold">
                    <ShoppingCart size={13} /> {fmtQty(r.buy, r.unit)}
                  </span>
                  <span className="num block text-xs text-mute">≈ {rupees(r.estimate)}</span>
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      <form className="mt-5 flex flex-wrap items-end gap-2">
        <input name="q" defaultValue={sp.q ?? ''} placeholder="Search item" className="field w-56! py-2" />
        <select name="cat" defaultValue={cat} className="field w-auto! py-2">
          <option value="">All categories</option>
          {STOCK_CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <label className="flex items-center gap-2 px-2 py-2 text-sm">
          <input type="checkbox" name="low" value="1" defaultChecked={lowOnly} /> Low only
        </label>
        <button className="btn btn-dark py-2">Apply</button>
      </form>

      <div className="card mt-4 overflow-x-auto">
        <table className="w-full min-w-[900px] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-mute">
              <th className="px-4 py-3 font-semibold">Item</th>
              <th className="px-3 py-3 text-right font-semibold">In stock</th>
              <th className="px-3 py-3 text-right font-semibold">Minimum</th>
              <th className="px-3 py-3 text-right font-semibold">Lasts</th>
              <th className="px-3 py-3 text-right font-semibold">Last rate</th>
              <th className="px-3 py-3 text-right font-semibold">Value</th>
              <th className="px-3 py-3 font-semibold">Supplier</th>
              <th className="px-3 py-3" />
            </tr>
          </thead>
          {groups.map((g) => (
            <tbody key={g.category}>
              <tr className="bg-paper">
                <td colSpan={8} className="px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-mute">
                  {g.category}
                </td>
              </tr>
              {g.rows.map((i) => {
                const left = daysLeft(i.qty, i.used_7d)
                return (
                  <tr key={i.id} className="border-b border-line-2 hover:bg-paper/60">
                    <td className="px-4 py-2.5">
                      <Link href={`/manage/inventory/items/${i.id}`} className="font-semibold hover:underline">
                        {i.name}
                      </Link>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <span className="num font-semibold">{fmtQty(i.qty, i.unit)}</span>
                      {i.status !== 'ok' && <span className={`chip ml-2 ${STATUS[i.status].cls}`}>{STATUS[i.status].label}</span>}
                    </td>
                    <td className="num px-3 py-2.5 text-right text-ink-2">{fmtQty(i.min_qty, i.unit)}</td>
                    <td className={`num px-3 py-2.5 text-right ${left !== null && left < 2 ? 'font-semibold text-chili' : 'text-ink-2'}`}>
                      {left === null ? '—' : left >= 30 ? '30+ days' : `${left < 1 ? '<1' : Math.floor(left)} ${left < 2 ? 'day' : 'days'}`}
                    </td>
                    <td className="num px-3 py-2.5 text-right text-ink-2">
                      {rupees(i.last_rate)}/{i.unit}
                    </td>
                    <td className="num px-3 py-2.5 text-right font-semibold">{rupees(i.value)}</td>
                    <td className="px-3 py-2.5 text-ink-2">{i.vendor || '—'}</td>
                    <td className="px-3 py-2.5 text-right">
                      <StockActions item={{ id: i.id, name: i.name, unit: i.unit, qty: i.qty }} />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          ))}
        </table>
        {!groups.length && <p className="p-6 text-center text-sm text-mute">No items match.</p>}
      </div>
      <p className="mt-3 text-xs text-mute">
        &quot;Lasts&quot; is how long the current stock will last at last week&apos;s pace. Food cost compares ingredients used (at purchase price) with this month&apos;s sales.
      </p>
    </div>
  )
}
