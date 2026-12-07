'use client'

import { useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, Star } from 'lucide-react'
import { FoodMark } from '@/components/Logo'
import { rupees } from '@/lib/client'

type Row = { id: number; name: string; emoji: string; veg: boolean; category: string; available: boolean; qty: number; revenue: number; prev_qty: number; rating: number | null; ratings: number; forecast: number }
type Key = 'revenue' | 'qty' | 'trend' | 'rating' | 'forecast'

const COLS: { key: Key; label: string }[] = [
  { key: 'qty', label: 'Sold' },
  { key: 'revenue', label: 'Revenue' },
  { key: 'trend', label: 'Trend' },
  { key: 'rating', label: 'Rating' },
  { key: 'forecast', label: 'Prep tomorrow' },
]

export function DishTable({ rows, tomorrowLabel }: { rows: Row[]; tomorrowLabel: string }) {
  const [sort, setSort] = useState<Key>('revenue')
  const [asc, setAsc] = useState(false)
  const [showAll, setShowAll] = useState(false)
  const total = rows.reduce((s, r) => s + r.revenue, 0)

  const sorted = useMemo(() => {
    const val = (r: Row) => (sort === 'trend' ? (r.prev_qty ? (r.qty - r.prev_qty) / r.prev_qty : 0) : sort === 'rating' ? (r.rating ?? 0) : r[sort])
    return [...rows].sort((a, b) => (asc ? val(a) - val(b) : val(b) - val(a)))
  }, [rows, sort, asc])

  function click(key: Key) {
    if (key === sort) setAsc((v) => !v)
    else {
      setSort(key)
      setAsc(false)
    }
  }

  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-mute">
              <th className="py-2 pr-2 font-semibold">#</th>
              <th className="py-2 font-semibold">Dish</th>
              {COLS.map((c) => (
                <th key={c.key} className="py-2 pl-3 text-right font-semibold">
                  <button onClick={() => click(c.key)} className={`inline-flex items-center gap-1 ${sort === c.key ? 'text-ink' : ''}`} title={c.key === 'forecast' ? `Average of the last 4 ${tomorrowLabel}s + 10% buffer` : undefined}>
                    {c.label}
                    {sort === c.key && (asc ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(showAll ? sorted : sorted.slice(0, 12)).map((r, i) => {
              const trend = r.prev_qty ? (r.qty - r.prev_qty) / r.prev_qty : null
              return (
                <tr key={r.id} className="border-b border-line-2">
                  <td className="num py-2.5 pr-2 text-xs text-mute">{i + 1}</td>
                  <td className="py-2.5">
                    <span className="flex items-center gap-2">
                      <span className="text-lg">{r.emoji}</span>
                      <FoodMark veg={r.veg} />
                      <span className="font-semibold">{r.name}</span>
                      {!r.available && <span className="chip bg-chili-soft text-chili">sold out</span>}
                    </span>
                  </td>
                  <td className="num py-2.5 pl-3 text-right">{r.qty}</td>
                  <td className="num py-2.5 pl-3 text-right">
                    <span className="font-semibold">{rupees(r.revenue)}</span>
                    <span className="ml-1.5 text-xs text-mute">{total ? `${((r.revenue / total) * 100).toFixed(1)}%` : ''}</span>
                  </td>
                  <td className={`num py-2.5 pl-3 text-right text-xs font-semibold ${trend === null ? 'text-mute' : trend >= 0 ? 'text-leaf' : 'text-chili'}`}>
                    {trend === null ? '—' : `${trend >= 0 ? '▲' : '▼'} ${Math.abs(Math.round(trend * 100))}%`}
                  </td>
                  <td className="num py-2.5 pl-3 text-right">
                    {r.rating ? (
                      <span className={`inline-flex items-center gap-1 ${r.rating < 3.9 ? 'font-semibold text-chili' : ''}`}>
                        <Star size={12} className="fill-saffron text-saffron" />
                        {r.rating.toFixed(1)}
                        <span className="text-xs text-mute">({r.ratings})</span>
                      </span>
                    ) : (
                      <span className="text-mute">—</span>
                    )}
                  </td>
                  <td className="num py-2.5 pl-3 text-right font-semibold">{r.forecast || '—'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {rows.length > 12 && (
        <button onClick={() => setShowAll((v) => !v)} className="mt-3 text-sm font-semibold text-leaf">
          {showAll ? 'Show top 12' : `Show all ${rows.length} dishes`}
        </button>
      )}
    </div>
  )
}
