'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { X } from 'lucide-react'
import { fmtQty } from '@/lib/stock-math'
import { moveStockAction } from './actions'

type Item = { id: number; name: string; unit: string; qty: number }

const KINDS = [
  { key: 'use', label: 'Used', hint: 'Taken out for cooking' },
  { key: 'waste', label: 'Wasted', hint: 'Spoiled, burnt or thrown away' },
  { key: 'count', label: 'Count', hint: 'Set to what is actually on the shelf' },
] as const

/** "Update" on a stock row: record kitchen use or waste, or correct the stock after a physical count. */
export function StockActions({ item }: { item: Item }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button onClick={() => setOpen(true)} className="btn btn-ghost px-3 py-1.5 text-xs">
        Update
      </button>
      {open && <StockDialog item={item} onClose={() => setOpen(false)} />}
    </>
  )
}

function StockDialog({ item, onClose }: { item: Item; onClose: () => void }) {
  const router = useRouter()
  const [kind, setKind] = useState<(typeof KINDS)[number]['key']>('use')
  const [qty, setQty] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  const value = Number(qty)
  const after = kind === 'count' ? value : item.qty - value

  function save() {
    setError(null)
    start(async () => {
      const res = await moveStockAction({ itemId: item.id, kind, qty: value, note })
      if (res.error) return setError(res.error)
      onClose()
      router.refresh()
    })
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4" onClick={onClose}>
      <div className="card w-full max-w-sm p-5 text-left" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-lg font-extrabold">{item.name}</h2>
            <p className="text-sm text-mute">In stock: {fmtQty(item.qty, item.unit)}</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded-lg p-1 text-mute hover:bg-paper">
            <X size={18} />
          </button>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-1 rounded-xl bg-paper p-1">
          {KINDS.map((k) => (
            <button key={k.key} onClick={() => setKind(k.key)} className={`rounded-lg py-2 text-sm font-semibold ${kind === k.key ? 'bg-card shadow-sm' : 'text-mute'}`}>
              {k.label}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-mute">{KINDS.find((k) => k.key === kind)?.hint}</p>
        <label className="mt-4 block text-sm font-semibold">
          {kind === 'count' ? 'Quantity on the shelf' : 'How much'}
          <div className="mt-1 flex items-center gap-2">
            <input
              autoFocus
              inputMode="decimal"
              value={qty}
              onChange={(e) => setQty(e.target.value.replace(/[^\d.]/g, ''))}
              onKeyDown={(e) => e.key === 'Enter' && qty && save()}
              className="field num"
              placeholder="0"
            />
            <span className="text-sm font-semibold text-mute">{item.unit}</span>
          </div>
        </label>
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={140} placeholder="Note (optional)" className="field mt-3" />
        {qty !== '' && Number.isFinite(value) && (
          <p className={`mt-3 text-sm ${after < 0 ? 'text-chili' : 'text-ink-2'}`}>
            Stock after this: <b className="num">{fmtQty(after, item.unit)}</b>
          </p>
        )}
        {error && <p className="mt-3 rounded-lg bg-chili-soft px-3 py-2 text-sm text-chili">{error}</p>}
        <button onClick={save} disabled={pending || qty === '' || !Number.isFinite(value)} className="btn btn-primary mt-4 w-full">
          {pending ? 'Saving…' : 'Save'}
        </button>
      </div>
    </div>
  )
}
