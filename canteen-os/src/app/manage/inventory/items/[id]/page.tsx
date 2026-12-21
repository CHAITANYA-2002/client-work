import Link from 'next/link'
import { notFound } from 'next/navigation'
import { managerScope } from '@/lib/auth'
import { getStockItem } from '@/lib/inventory'
import { rupees } from '@/lib/money'
import { MOVE_LABEL, fmtQty } from '@/lib/stock-math'
import { istClock, shortDate } from '@/lib/time'
import { PickOutlet } from '../../../PickOutlet'
import { InventoryHeader } from '../../Tabs'
import { StockActions } from '../../StockActions'
import { ItemForm } from '../ItemForm'

export const metadata = { title: 'Stock item' }

const KIND_CLS: Record<string, string> = {
  purchase: 'bg-leaf-soft text-leaf',
  use: 'bg-paper text-ink-2',
  waste: 'bg-chili-soft text-chili',
  count: 'bg-saffron-soft text-brass-ink',
}

export default async function ItemPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id)
  const outlet = await managerScope()
  if (!outlet) return <PickOutlet what="grocery stock" />
  const item = Number.isInteger(id) && id > 0 ? await getStockItem(id, outlet) : null
  if (!item) notFound()
  return (
    <div className="mx-auto max-w-5xl">
      <InventoryHeader
        active="none"
        title={item.name}
        sub={
          <>
            {fmtQty(item.qty, item.unit)} in stock · minimum {fmtQty(item.min_qty, item.unit)} · {rupees(item.last_rate)}/{item.unit}
            {item.vendor && ` · from ${item.vendor}`}
          </>
        }
      />
      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section className="card overflow-x-auto">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <h2 className="font-extrabold">History</h2>
            <StockActions item={{ id: item.id, name: item.name, unit: item.unit, qty: item.qty }} />
          </div>
          <table className="w-full min-w-[560px] text-sm">
            <tbody>
              {item.moves.map((m) => (
                <tr key={m.id} className="border-b border-line-2">
                  <td className="whitespace-nowrap px-4 py-2 text-ink-2">
                    {shortDate(m.day)} <span className="text-xs text-mute">{istClock(m.created_at)}</span>
                  </td>
                  <td className="px-3 py-2">
                    <span className={`chip ${KIND_CLS[m.kind] ?? ''}`}>{MOVE_LABEL[m.kind] ?? m.kind}</span>
                    {(m.vendor || m.note) && <span className="ml-2 text-xs text-mute">{m.vendor ?? m.note}</span>}
                  </td>
                  <td className={`num px-3 py-2 text-right font-semibold ${m.qty < 0 ? 'text-chili' : 'text-leaf'}`}>
                    {m.qty > 0 ? '+' : ''}
                    {fmtQty(m.qty, item.unit)}
                  </td>
                  <td className="num px-4 py-2 text-right text-ink-2">{rupees(Math.abs(m.amount))}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!item.moves.length && <p className="p-6 text-center text-sm text-mute">Nothing recorded yet.</p>}
        </section>
        <div>
          <ItemForm item={item} />
          <Link href="/manage/inventory" className="mt-3 inline-block text-sm font-semibold text-mute hover:text-ink">
            ← Back to stock
          </Link>
        </div>
      </div>
    </div>
  )
}
