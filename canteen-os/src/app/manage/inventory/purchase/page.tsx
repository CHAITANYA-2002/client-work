import Link from 'next/link'
import { managerScope } from '@/lib/auth'
import { listStock, shoppingList, vendorNames } from '@/lib/inventory'
import { istNow } from '@/lib/time'
import { PickOutlet } from '../../PickOutlet'
import { InventoryHeader } from '../Tabs'
import { PurchaseForm } from './PurchaseForm'

export const metadata = { title: 'Enter purchase bill' }

/** ?from=low starts the bill with today's shopping list, one supplier at a time (one bill per supplier). */
export default async function PurchasePage({ searchParams }: { searchParams: Promise<{ from?: string; vendor?: string }> }) {
  const sp = await searchParams
  const outlet = await managerScope()
  if (!outlet) return <PickOutlet what="grocery bills" />
  const [items, vendors] = await Promise.all([listStock(outlet), vendorNames()])
  const toBuy = sp.from === 'low' ? shoppingList(items) : []
  const suppliers = [...new Set(toBuy.map((r) => r.vendor))]
  const vendor = sp.vendor && suppliers.includes(sp.vendor) ? sp.vendor : (suppliers[0] ?? '')
  const preset = toBuy.filter((r) => r.vendor === vendor).map((r) => ({ itemId: r.id, qty: r.buy }))
  return (
    <div className="mx-auto max-w-5xl">
      <InventoryHeader active="none" title="Enter purchase bill" sub="Type what came in. Stock goes up and each item remembers its latest rate." />
      {suppliers.length > 1 && (
        <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-mute">Low items by supplier:</span>
          {suppliers.map((v) => (
            <Link
              key={v}
              href={`/manage/inventory/purchase?from=low&vendor=${encodeURIComponent(v)}`}
              className={`chip py-1 ${v === vendor ? 'bg-ink text-white' : 'bg-card text-ink-2 ring-1 ring-line'}`}
            >
              {v || 'Any supplier'} · {toBuy.filter((r) => r.vendor === v).length}
            </Link>
          ))}
        </div>
      )}
      <PurchaseForm
        key={vendor}
        items={items.map((i) => ({ id: i.id, name: i.name, unit: i.unit, category: i.category, last_rate: i.last_rate, vendor: i.vendor }))}
        vendors={vendors}
        today={istNow().day}
        preset={preset}
        presetVendor={vendor}
      />
    </div>
  )
}
