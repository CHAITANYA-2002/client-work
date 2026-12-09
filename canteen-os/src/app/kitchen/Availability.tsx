'use client'

import { useState } from 'react'
import { Minus, Plus, X } from 'lucide-react'
import { useT } from '@/components/Lang'
import type { MenuDish } from '@/components/types'
import { postJson } from '@/lib/client'
import { STATIONS } from '@/lib/shifts'

type Served = { dish_id: number; qty: number; usual: number }

export function Availability({ dishes, served, onChange, onClose }: { dishes: MenuDish[]; served: Served[]; onChange: () => void; onClose: () => void }) {
  const { t } = useT()
  const [busy, setBusy] = useState<number | null>(null)
  const [term, setTerm] = useState('')
  const byId = new Map(served.map((s) => [s.dish_id, s]))

  async function update(id: number, body: { available?: boolean; stock?: number | null }) {
    setBusy(id)
    try {
      await postJson('/api/menu/availability', { id, ...body })
      onChange()
    } finally {
      setBusy(null)
    }
  }

  const list = dishes.filter((d) => d.name.toLowerCase().includes(term.toLowerCase()))

  return (
    <div className="fixed inset-0 z-30 flex justify-end bg-black/50" onClick={onClose}>
      <aside className="pop-in flex h-full w-full max-w-lg flex-col bg-night-2 text-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3 border-b border-white/10 px-5 py-4">
          <div className="flex-1">
            <h2 className="font-bold">{t('Live dish availability')}</h2>
            <p className="text-xs text-white/50">{t('Changes show on the counter and the employee app within seconds.')}</p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-white/60 hover:bg-white/10" aria-label={t('Close')}>
            <X size={18} />
          </button>
        </div>
        <div className="px-5 pt-3">
          <input value={term} onChange={(e) => setTerm(e.target.value)} placeholder={t('Find dish…')} className="w-full rounded-xl border border-white/10 bg-night-3 px-3 py-2 text-sm outline-none focus:border-leaf" />
        </div>
        <div className="flex-1 overflow-auto px-5 py-3">
          {STATIONS.map((st) => {
            const rows = list.filter((d) => d.station === st.key)
            if (!rows.length) return null
            return (
              <section key={st.key} className="mb-5">
                <h3 className="eyebrow mb-2 text-saffron/80">{t(st.label)}</h3>
                <ul className="space-y-1.5">
                  {rows.map((d) => {
                    const s = byId.get(d.id)
                    return (
                      <li key={d.id} className={`flex items-center gap-3 rounded-xl px-3 py-2 ${d.available ? 'bg-night-3' : 'bg-chili/15'}`}>
                        <span className="text-xl">{d.emoji}</span>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-semibold">{d.name}</div>
                          <div className="text-[11px] text-white/45">
                            {t('Sold today')} <b className="text-white/80">{s?.qty ?? 0}</b> · {t('usual day {n}', { n: Math.round(s?.usual ?? 0) })}
                          </div>
                        </div>
                        <div className="flex items-center rounded-lg bg-black/30">
                          <button disabled={busy === d.id || d.stock === null} onClick={() => update(d.id, { stock: Math.max(0, (d.stock ?? 0) - 1) })} className="p-1.5 text-white/60 disabled:opacity-30" aria-label="One less">
                            <Minus size={13} />
                          </button>
                          <button
                            onClick={() => update(d.id, { stock: d.stock === null ? 20 : null })}
                            title={d.stock === null ? 'Unlimited · tap to set a batch count' : 'Tap for unlimited'}
                            className="num w-9 text-center font-mono text-sm font-bold"
                          >
                            {d.stock === null ? '∞' : d.stock}
                          </button>
                          <button disabled={busy === d.id || d.stock === null} onClick={() => update(d.id, { stock: (d.stock ?? 0) + 5 })} className="p-1.5 text-white/60 disabled:opacity-30" aria-label="Five more">
                            <Plus size={13} />
                          </button>
                        </div>
                        <button
                          disabled={busy === d.id}
                          onClick={() => update(d.id, { available: !d.available })}
                          className={`relative h-7 w-12 rounded-full transition ${d.available ? 'bg-leaf' : 'bg-white/15'}`}
                          aria-label={d.available ? t('Mark sold out') : t('Mark available')}
                        >
                          <span className={`absolute top-1 h-5 w-5 rounded-full bg-card transition-all ${d.available ? 'left-6' : 'left-1'}`} />
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </section>
            )
          })}
        </div>
      </aside>
    </div>
  )
}
