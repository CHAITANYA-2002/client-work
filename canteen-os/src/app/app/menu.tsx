'use client'

import { useState } from 'react'
import { ChevronDown, Minus, Plus, Star } from 'lucide-react'
import { useT } from '@/components/Lang'
import { FoodMark } from '@/components/Logo'
import type { MenuDish } from '@/components/types'
import { rupees } from '@/lib/client'
import { SHIFTS, type ShiftKey } from '@/lib/shifts'

export type Filter = 'veg' | 'bestseller' | 'under50' | 'quick' | 'healthy' | 'spicy'

export const FILTERS: { key: Filter; label: string }[] = [
  { key: 'veg', label: 'Pure veg' },
  { key: 'bestseller', label: 'Bestsellers' },
  { key: 'quick', label: 'Ready in 5 min' },
  { key: 'under50', label: 'Under ₹50' },
  { key: 'healthy', label: 'Healthy' },
  { key: 'spicy', label: 'Spicy' },
]

export function matches(d: MenuDish, filters: Set<Filter>, term: string) {
  if (filters.has('veg') && !d.veg) return false
  if (filters.has('bestseller') && !d.bestseller) return false
  if (filters.has('under50') && d.price > 5000) return false
  if (filters.has('quick') && d.prep_min > 5) return false
  if (filters.has('healthy') && !d.tags.includes('healthy')) return false
  if (filters.has('spicy') && !d.tags.includes('spicy')) return false
  const t = term.trim().toLowerCase()
  return !t || d.name.toLowerCase().includes(t) || d.description.toLowerCase().includes(t)
}

/** The next shift (from now, wrapping round the day) that serves this dish. */
export function nextShiftLabel(d: MenuDish, now: ShiftKey) {
  const start = SHIFTS.findIndex((s) => s.key === now)
  for (let i = 1; i <= SHIFTS.length; i++) {
    const s = SHIFTS[(start + i) % SHIFTS.length]
    if (d.shifts.includes(s.key)) return s.label
  }
  return null
}

export function Medallion({ emoji, image, size = 'lg' }: { emoji: string; image?: string | null; size?: 'lg' | 'md' }) {
  const box = size === 'lg' ? 'h-[104px] w-[104px] text-[46px] rounded-[28px]' : 'h-[68px] w-[68px] text-[32px] rounded-full'
  if (image) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={image}
        alt=""
        loading="lazy"
        decoding="async"
        className={`block shrink-0 bg-line-2 object-cover shadow-[inset_0_0_0_1px_rgba(194,154,91,0.35),0_8px_18px_-10px_rgba(60,45,20,0.55)] ${box}`}
      />
    )
  }
  return (
    <span className={`grid place-items-center bg-[radial-gradient(circle_at_35%_30%,#fffdf8,#f1e8d8)] shadow-[inset_0_0_0_1px_rgba(194,154,91,0.35),0_6px_14px_-10px_rgba(60,45,20,0.5)] ${box}`}>
      <span className="drop-shadow-[0_4px_4px_rgba(60,45,20,0.18)]">{emoji}</span>
    </span>
  )
}

type RowProps = { dish: MenuDish; qty: number; now: ShiftKey | null; onAdd: (delta: number) => void }

export function DishRow({ dish: d, qty, now, onAdd }: RowProps) {
  const { t } = useT()
  const inShift = !now || d.shifts.includes(now)
  const orderable = d.available && inShift
  const badge = d.bestseller ? 'Bestseller' : d.tags.includes('chef') ? "Chef's special" : d.tags.includes('new') ? 'New' : null
  const atLimit = d.stock !== null && qty >= d.stock
  return (
    <li className={`flex gap-4 py-6 ${orderable ? '' : 'opacity-55'}`}>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <FoodMark veg={d.veg} />
          {badge && <span className="eyebrow text-brass-ink">{t(badge)}</span>}
          {d.tags.includes('spicy') && <span className="eyebrow text-chili">{t('Spicy')}</span>}
        </div>
        <h3 className="mt-1.5 text-[18px] font-semibold leading-snug">{d.name}</h3>
        <div className="num mt-1 text-[15px] font-semibold">{rupees(d.price)}</div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-mute">
          {d.rating ? (
            <span className="flex items-center gap-1 font-semibold text-ink-2">
              <Star size={12} className="fill-saffron text-saffron" /> {d.rating.toFixed(1)}
              <span className="font-normal text-mute">({d.ratings})</span>
            </span>
          ) : null}
          <span>{t('{n} min', { n: Math.max(d.prep_min, 1) })}</span>
          {d.calories > 0 && <span>{t('{n} kcal', { n: d.calories })}</span>}
        </div>
        <p className="mt-2 line-clamp-2 text-[13px] leading-relaxed text-mute">{d.description}</p>
        {orderable && d.stock !== null && d.stock <= 10 && <p className="mt-1.5 text-[11px] font-semibold text-brass-ink">{t('Only {n} left in this batch', { n: d.stock })}</p>}
      </div>
      <div className="relative shrink-0 self-start pb-4">
        <Medallion emoji={d.emoji} image={d.image} />
        <div className="absolute inset-x-1.5 bottom-0">
          {!d.available ? (
            <div className="rounded-xl border border-line bg-card py-2 text-center text-xs font-bold text-chili shadow-sm">{t('Sold out')}</div>
          ) : !inShift ? (
            <div className="rounded-xl border border-line bg-card px-1 py-1.5 text-center text-[10px] font-semibold leading-tight text-mute shadow-sm">
              {t('Served at {shift}', { shift: t((now && nextShiftLabel(d, now)) || 'another time').toLowerCase() })}
            </div>
          ) : qty === 0 ? (
            <button
              onClick={() => onAdd(1)}
              className="relative w-full rounded-xl border border-leaf/25 bg-card py-2 text-sm font-extrabold tracking-[0.14em] text-leaf shadow-[0_6px_14px_-8px_rgba(31,86,65,0.55)] active:scale-95"
              aria-label={`${t('ADD')} ${d.name}`}
            >
              {t('ADD')}
              <Plus size={11} strokeWidth={3} className="absolute right-1.5 top-1.5" />
            </button>
          ) : (
            <div className="flex items-center justify-between rounded-xl bg-leaf text-[#fffdf8] shadow-[0_6px_14px_-8px_rgba(31,86,65,0.8)]">
              <button onClick={() => onAdd(-1)} className="px-2.5 py-2" aria-label={`One less ${d.name}`}>
                <Minus size={15} />
              </button>
              <span className="num text-sm font-extrabold">{qty}</span>
              <button onClick={() => onAdd(1)} disabled={atLimit} className="px-2.5 py-2 disabled:opacity-40" aria-label={`One more ${d.name}`}>
                <Plus size={15} />
              </button>
            </div>
          )}
        </div>
      </div>
    </li>
  )
}

type SectionProps = {
  id: string
  title: string
  note?: string
  dishes: MenuDish[]
  cart: Map<number, number>
  now: ShiftKey | null
  onAdd: (id: number, delta: number) => void
  defaultOpen?: boolean
}

export function MenuSection({ id, title, note, dishes, cart, now, onAdd, defaultOpen = true }: SectionProps) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <section id={id} className="scroll-mt-[124px] border-t border-line">
      <button onClick={() => setOpen((o) => !o)} className="flex w-full items-center justify-between px-5 py-5 text-left" aria-expanded={open}>
        <span>
          <span className="font-display block text-[21px] font-semibold">
            {title} <span className="font-sans text-sm font-medium text-mute">{dishes.length}</span>
          </span>
          {note && <span className="mt-0.5 block text-xs text-mute">{note}</span>}
        </span>
        <ChevronDown size={20} className={`text-mute transition ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <ul className="divide-y divide-line-2 px-5 pb-2">
          {dishes.map((d) => (
            <DishRow key={d.id} dish={d} qty={cart.get(d.id) ?? 0} now={now} onAdd={(delta) => onAdd(d.id, delta)} />
          ))}
        </ul>
      )}
    </section>
  )
}
