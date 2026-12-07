'use client'

import { useMemo, useState, useTransition } from 'react'
import { Archive, Pencil, Plus, Search } from 'lucide-react'
import { FoodMark } from '@/components/Logo'
import type { MenuCategory, MenuDish } from '@/components/types'
import { rupees } from '@/lib/client'
import { DISH_TAGS, SHIFTS, STATIONS } from '@/lib/shifts'
import { addCategoryAction, archiveDishAction, toggleDishAction } from '../actions'
import { DishForm } from './DishForm'

export function MenuManager({ categories, dishes }: { categories: MenuCategory[]; dishes: MenuDish[] }) {
  const [cat, setCat] = useState<number | 'all'>('all')
  const [term, setTerm] = useState('')
  const [editing, setEditing] = useState<MenuDish | null | 'new'>(null)
  const [pending, start] = useTransition()

  const list = useMemo(
    () => dishes.filter((d) => (cat === 'all' || d.category_id === cat) && d.name.toLowerCase().includes(term.toLowerCase())),
    [dishes, cat, term],
  )
  const off = dishes.filter((d) => !d.available).length

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Menu & live availability</h1>
          <p className="mt-1 text-sm text-mute">
            {dishes.length} dishes · {off} sold out right now. Every change is live on the counter, kitchen and employee app within seconds.
          </p>
        </div>
        <button onClick={() => setEditing('new')} className="btn btn-primary">
          <Plus size={16} /> Add dish
        </button>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-2 rounded-xl border border-line bg-card px-3">
          <Search size={15} className="text-mute" />
          <input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Search" className="w-40 bg-transparent py-2 text-sm outline-none" />
        </div>
        {[{ id: 'all' as const, name: 'All', icon: '📋' }, ...categories].map((c) => (
          <button key={c.id} onClick={() => setCat(c.id)} className={`chip py-1.5 text-sm ${cat === c.id ? 'bg-ink text-white' : 'border border-line bg-card text-ink-2'}`}>
            {c.icon} {c.name}
          </button>
        ))}
        <form action={addCategoryAction} className="ml-auto flex items-center gap-1.5">
          <input name="icon" placeholder="🥗" className="field w-12 px-2 py-1.5 text-center" maxLength={8} />
          <input name="name" placeholder="New category" className="field w-36 py-1.5 text-sm" minLength={2} maxLength={30} required />
          <button className="btn btn-ghost px-3 py-1.5">Add</button>
        </form>
      </div>

      <div className="card mt-4 overflow-x-auto">
        <table className="w-full min-w-[860px] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-mute">
              <th className="px-4 py-3 font-semibold">Dish</th>
              <th className="px-3 py-3 font-semibold">Price</th>
              <th className="px-3 py-3 font-semibold">Station</th>
              <th className="px-3 py-3 font-semibold">Served during</th>
              <th className="px-3 py-3 font-semibold">Batch</th>
              <th className="px-3 py-3 font-semibold">Available</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className={pending ? 'opacity-60' : ''}>
            {list.map((d) => (
              <tr key={d.id} className={`border-b border-line-2 ${d.available ? '' : 'bg-chili-soft/40'}`}>
                <td className="px-4 py-2.5">
                  <span className="flex items-center gap-2.5">
                    <span className="text-xl">{d.emoji}</span>
                    <FoodMark veg={d.veg} />
                    <span>
                      <span className="flex flex-wrap items-center gap-1.5 font-semibold">
                        {d.name}
                        {DISH_TAGS.filter((t) => d.tags.includes(t.key)).map((t) => (
                          <span key={t.key} className="chip bg-saffron-soft text-[10px] text-brass-ink">
                            {t.short}
                          </span>
                        ))}
                      </span>
                      <span className="block text-xs text-mute">{d.description}</span>
                    </span>
                  </span>
                </td>
                <td className="num px-3 py-2.5 font-semibold">{rupees(d.price)}</td>
                <td className="px-3 py-2.5 text-ink-2">{STATIONS.find((s) => s.key === d.station)?.label}</td>
                <td className="px-3 py-2.5">
                  <span className="flex flex-wrap gap-1">
                    {SHIFTS.filter((s) => d.shifts.includes(s.key)).map((s) => (
                      <span key={s.key} className="chip bg-line-2 text-ink-2">
                        {s.label.split(' ')[0]}
                      </span>
                    ))}
                  </span>
                </td>
                <td className="num px-3 py-2.5">{d.stock === null ? <span className="text-mute">∞</span> : <b className={d.stock <= 5 ? 'text-chili' : ''}>{d.stock} left</b>}</td>
                <td className="px-3 py-2.5">
                  <button
                    onClick={() => start(() => toggleDishAction(d.id, !d.available))}
                    className={`relative h-6 w-11 rounded-full transition ${d.available ? 'bg-leaf' : 'bg-line'}`}
                    aria-label={d.available ? 'Mark sold out' : 'Mark available'}
                  >
                    <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-card shadow transition-all ${d.available ? 'left-[22px]' : 'left-0.5'}`} />
                  </button>
                </td>
                <td className="px-4 py-2.5 text-right">
                  <button onClick={() => setEditing(d)} className="rounded-lg p-1.5 text-ink-2 hover:bg-paper" aria-label="Edit">
                    <Pencil size={15} />
                  </button>
                  <button
                    onClick={() => confirm(`Remove ${d.name} from the menu? Past sales stay in reports.`) && start(() => archiveDishAction(d.id))}
                    className="rounded-lg p-1.5 text-mute hover:bg-paper"
                    aria-label="Remove"
                  >
                    <Archive size={15} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editing && <DishForm dish={editing === 'new' ? null : editing} categories={categories} onClose={() => setEditing(null)} />}
    </>
  )
}
