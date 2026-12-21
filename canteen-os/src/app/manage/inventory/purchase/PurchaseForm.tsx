'use client'

import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Plus, Trash2 } from 'lucide-react'
import { rupees } from '@/lib/money'
import { STOCK_CATEGORIES } from '@/lib/stock-math'
import { savePurchaseAction } from '../actions'

type Item = { id: number; name: string; unit: string; category: string; last_rate: number; vendor: string }
type Line = { key: number; itemId: number | null; qty: string; amount: string }

let nextKey = 1
const blank = (): Line => ({ key: nextKey++, itemId: null, qty: '', amount: '' })

/** One supplier bill. Type quantity and either the rate or the line amount; the other fills itself. */
export function PurchaseForm({
  items,
  vendors,
  today,
  preset,
  presetVendor = '',
}: {
  items: Item[]
  vendors: string[]
  today: string
  preset: { itemId: number; qty: number }[]
  presetVendor?: string
}) {
  const router = useRouter()
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items])
  const [day, setDay] = useState(today)
  const [vendor, setVendor] = useState(presetVendor)
  const [billNo, setBillNo] = useState('')
  const [paid, setPaid] = useState(true)
  const [note, setNote] = useState('')
  const [lines, setLines] = useState<Line[]>(() =>
    preset.length
      ? [
          ...preset.map((p) => {
            const item = byId.get(p.itemId)
            return { key: nextKey++, itemId: p.itemId, qty: String(p.qty), amount: item ? String(Math.round((p.qty * item.last_rate) / 100)) : '' }
          }),
          blank(),
        ]
      : [blank(), blank(), blank()],
  )
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()

  const filled = lines.filter((l) => l.itemId && Number(l.qty) > 0 && Number(l.amount) > 0)
  const total = filled.reduce((s, l) => s + Math.round(Number(l.amount) * 100), 0)

  function update(key: number, patch: Partial<Line>) {
    setLines((ls) => {
      const next = ls.map((l) => (l.key === key ? { ...l, ...patch } : l))
      // Always keep one empty row at the bottom so the next item can be typed straight away.
      return next[next.length - 1].itemId ? [...next, blank()] : next
    })
  }

  function pickItem(key: number, id: number) {
    const item = byId.get(id)
    const line = lines.find((l) => l.key === key)
    if (item && !vendor && item.vendor) setVendor(item.vendor)
    const qty = Number(line?.qty) || 0
    update(key, { itemId: id, amount: qty && item ? String(Math.round((qty * item.last_rate) / 100)) : (line?.amount ?? '') })
  }

  function setRate(key: number, rate: string) {
    const line = lines.find((l) => l.key === key)
    const qty = Number(line?.qty) || 0
    update(key, { amount: qty ? String(Math.round(Number(rate) * qty * 100) / 100) : '' })
  }

  function save() {
    setError(null)
    start(async () => {
      const res = await savePurchaseAction({
        day,
        vendor,
        bill_no: billNo,
        paid,
        note,
        lines: filled.map((l) => ({ itemId: l.itemId, qty: Number(l.qty), amount: Math.round(Number(l.amount) * 100) })),
      })
      if (res.error) return setError(res.error)
      router.push('/manage/inventory/bills?saved=1')
      router.refresh()
    })
  }

  return (
    <div className="card mt-5 p-5">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-sm font-semibold">
          Bill date
          <input type="date" value={day} max={today} onChange={(e) => setDay(e.target.value)} className="field mt-1" />
        </label>
        <label className="text-sm font-semibold">
          Supplier
          <input list="vendors" value={vendor} onChange={(e) => setVendor(e.target.value)} placeholder="e.g. Gupta Kirana" className="field mt-1" maxLength={60} />
          <datalist id="vendors">
            {vendors.map((v) => (
              <option key={v} value={v} />
            ))}
          </datalist>
        </label>
        <label className="text-sm font-semibold">
          Bill number <span className="font-normal text-mute">(optional)</span>
          <input value={billNo} onChange={(e) => setBillNo(e.target.value)} className="field mt-1" maxLength={30} />
        </label>
        <div className="text-sm font-semibold">
          Payment
          <div className="mt-1 grid grid-cols-2 gap-1 rounded-xl bg-paper p-1">
            <button type="button" onClick={() => setPaid(true)} className={`rounded-lg py-2 ${paid ? 'bg-card shadow-sm' : 'text-mute'}`}>
              Paid
            </button>
            <button type="button" onClick={() => setPaid(false)} className={`rounded-lg py-2 ${!paid ? 'bg-card shadow-sm' : 'text-mute'}`}>
              On credit
            </button>
          </div>
        </div>
      </div>

      <div className="mt-5 overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-mute">
              <th className="py-2 pr-2 font-semibold">Item</th>
              <th className="w-32 px-2 py-2 text-right font-semibold">Quantity</th>
              <th className="w-32 px-2 py-2 text-right font-semibold">Rate (₹/unit)</th>
              <th className="w-36 px-2 py-2 text-right font-semibold">Amount (₹)</th>
              <th className="w-10" />
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => {
              const item = l.itemId ? byId.get(l.itemId) : null
              const qty = Number(l.qty) || 0
              const rate = qty && l.amount ? (Number(l.amount) / qty).toFixed(2) : ''
              return (
                <tr key={l.key} className="border-b border-line-2">
                  <td className="py-1.5 pr-2">
                    <select value={l.itemId ?? ''} onChange={(e) => pickItem(l.key, Number(e.target.value))} className="field py-2">
                      <option value="">Choose item…</option>
                      {STOCK_CATEGORIES.map((c) => (
                        <optgroup key={c} label={c}>
                          {items
                            .filter((i) => i.category === c)
                            .map((i) => (
                              <option key={i.id} value={i.id}>
                                {i.name} ({i.unit})
                              </option>
                            ))}
                        </optgroup>
                      ))}
                    </select>
                  </td>
                  <td className="px-2 py-1.5">
                    <div className="flex items-center gap-1">
                      <input
                        inputMode="decimal"
                        value={l.qty}
                        onChange={(e) => {
                          const v = e.target.value.replace(/[^\d.]/g, '')
                          const r = Number(rate) || (item ? item.last_rate / 100 : 0)
                          update(l.key, { qty: v, amount: Number(v) && r ? String(Math.round(Number(v) * r * 100) / 100) : l.amount })
                        }}
                        className="field num py-2 text-right"
                      />
                      <span className="w-8 text-xs text-mute">{item?.unit}</span>
                    </div>
                  </td>
                  <td className="px-2 py-1.5">
                    <input inputMode="decimal" value={rate} onChange={(e) => setRate(l.key, e.target.value.replace(/[^\d.]/g, ''))} className="field num py-2 text-right" />
                  </td>
                  <td className="px-2 py-1.5">
                    <input inputMode="decimal" value={l.amount} onChange={(e) => update(l.key, { amount: e.target.value.replace(/[^\d.]/g, '') })} className="field num py-2 text-right font-semibold" />
                  </td>
                  <td className="py-1.5 text-right">
                    {lines.length > 1 && (
                      <button onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} aria-label="Remove line" className="rounded-lg p-1.5 text-mute hover:bg-paper hover:text-chili">
                        <Trash2 size={15} />
                      </button>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <button onClick={() => setLines((ls) => [...ls, blank()])} className="btn btn-ghost mt-3 px-3 py-1.5 text-xs">
        <Plus size={14} /> Add line
      </button>

      <div className="mt-5 flex flex-wrap items-end justify-between gap-4 border-t border-line pt-4">
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={140} placeholder="Note (optional)" className="field max-w-md" />
        <div className="text-right">
          <div className="text-xs text-mute">
            {filled.length} items · bill total
          </div>
          <div className="num text-2xl font-extrabold">{rupees(total)}</div>
        </div>
      </div>
      {error && <p className="mt-3 rounded-lg bg-chili-soft px-3 py-2 text-sm text-chili">{error}</p>}
      <button onClick={save} disabled={pending || !filled.length || vendor.trim().length < 2} className="btn btn-primary mt-4 w-full sm:w-auto sm:px-8">
        {pending ? 'Saving…' : 'Save bill & add to stock'}
      </button>
    </div>
  )
}
