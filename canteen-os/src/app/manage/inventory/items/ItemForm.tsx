'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { STOCK_CATEGORIES, UNITS } from '@/lib/stock-math'
import { saveItemAction } from '../actions'

type Item = { id: number; name: string; unit: string; category: string; min_qty: number; last_rate: number; active: boolean }

/** New stock item, or edit one. Quantity is never typed here: it changes only through bills, use and counts. */
export function ItemForm({ item }: { item?: Item }) {
  const router = useRouter()
  const [name, setName] = useState(item?.name ?? '')
  const [unit, setUnit] = useState(item?.unit ?? 'kg')
  const [category, setCategory] = useState(item?.category ?? STOCK_CATEGORIES[0])
  const [minQty, setMinQty] = useState(item ? String(item.min_qty) : '')
  const [opening, setOpening] = useState('')
  const [rate, setRate] = useState(item?.last_rate ? String(item.last_rate / 100) : '')
  const [active, setActive] = useState(item?.active ?? true)
  const [msg, setMsg] = useState<{ error?: string; ok?: string }>({})
  const [pending, start] = useTransition()

  function save() {
    setMsg({})
    start(async () => {
      const res = await saveItemAction({
        id: item?.id,
        name,
        unit,
        category,
        min_qty: Number(minQty) || 0,
        opening_qty: Number(opening) || 0,
        rate: Math.round((Number(rate) || 0) * 100),
        active,
      })
      if (res.error) return setMsg({ error: res.error })
      if (!item && res.id) return router.push(`/manage/inventory/items/${res.id}`)
      setMsg({ ok: 'Saved.' })
      router.refresh()
    })
  }

  return (
    <div className="card p-5">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-semibold sm:col-span-2">
          Item name
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="e.g. Toor dal" className="field mt-1" />
        </label>
        <label className="text-sm font-semibold">
          Category
          <select value={category} onChange={(e) => setCategory(e.target.value as (typeof STOCK_CATEGORIES)[number])} className="field mt-1">
            {STOCK_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className="text-sm font-semibold">
          Counted in
          <select value={unit} onChange={(e) => setUnit(e.target.value)} className="field mt-1">
            {UNITS.map((u) => (
              <option key={u}>{u}</option>
            ))}
          </select>
        </label>
        <label className="text-sm font-semibold">
          Minimum stock <span className="font-normal text-mute">(alert below this)</span>
          <input inputMode="decimal" value={minQty} onChange={(e) => setMinQty(e.target.value.replace(/[^\d.]/g, ''))} className="field num mt-1" />
        </label>
        <label className="text-sm font-semibold">
          Rate ₹ per {unit} <span className="font-normal text-mute">(until the first bill)</span>
          <input inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value.replace(/[^\d.]/g, ''))} className="field num mt-1" />
        </label>
        {!item && (
          <label className="text-sm font-semibold">
            Opening stock <span className="font-normal text-mute">(what is on the shelf now)</span>
            <input inputMode="decimal" value={opening} onChange={(e) => setOpening(e.target.value.replace(/[^\d.]/g, ''))} className="field num mt-1" />
          </label>
        )}
        {item && (
          <label className="flex items-center gap-2 text-sm font-semibold sm:col-span-2">
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> In use (untick to hide an item you no longer buy)
          </label>
        )}
      </div>
      {msg.error && <p className="mt-3 rounded-lg bg-chili-soft px-3 py-2 text-sm text-chili">{msg.error}</p>}
      {msg.ok && <p className="mt-3 rounded-lg bg-leaf-soft px-3 py-2 text-sm text-leaf">{msg.ok}</p>}
      <button onClick={save} disabled={pending || name.trim().length < 2} className="btn btn-primary mt-4">
        {pending ? 'Saving…' : item ? 'Save changes' : 'Add item'}
      </button>
    </div>
  )
}
