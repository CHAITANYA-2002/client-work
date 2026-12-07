'use client'

import { useMemo, useState } from 'react'
import { ChevronRight, Minus, Plus, RotateCcw, ShoppingBag } from 'lucide-react'
import { FoodMark, LogoMark } from '@/components/Logo'
import type { Menu, MenuDish } from '@/components/types'
import { rupees } from '@/lib/client'
import type { ShiftKey } from '@/lib/shifts'
import { Medallion } from '../app/menu'
import type { KLine } from './Kiosk'

type Props = {
  canteen: string
  site: string
  menu: Menu | null
  now: ShiftKey | null
  shiftLabel: string
  cart: Map<number, number>
  lines: KLine[]
  total: number
  onAdd: (id: number, delta: number) => void
  onCheckout: () => void
  onStartOver: () => void
  onLogo: () => void
}

export function KioskMenu(p: Props) {
  const [veg, setVeg] = useState(false)
  // The kiosk shows only what the kitchen cooks this shift, so nothing on screen is out of reach.
  const dishes = useMemo(() => (p.menu?.dishes ?? []).filter((d) => (!p.now || d.shifts.includes(p.now)) && (!veg || d.veg)), [p.menu, p.now, veg])
  const cats = (p.menu?.categories ?? []).map((c) => ({ ...c, dishes: dishes.filter((d) => d.category_id === c.id) })).filter((c) => c.dishes.length)
  const popular = dishes.filter((d) => d.bestseller && d.available).slice(0, 8)
  const [active, setActive] = useState<number | 'popular'>('popular')
  const current = active === 'popular' ? popular : (cats.find((c) => c.id === active)?.dishes ?? popular)
  const title = active === 'popular' ? 'Most loved' : cats.find((c) => c.id === active)?.name
  const count = p.lines.reduce((s, l) => s + l.qty, 0)

  return (
    <div className="flex h-screen flex-col">
      <header className="flex items-center gap-4 border-b border-line bg-card px-6 py-4">
        <button onClick={p.onLogo} aria-label={p.canteen}>
          <LogoMark size={44} />
        </button>
        <div className="min-w-0">
          <div className="font-display truncate text-2xl font-semibold">{p.canteen}</div>
          <div className="truncate text-sm text-mute">
            {p.shiftLabel && `${p.shiftLabel} menu · `}
            {p.site}
          </div>
        </div>
        <button
          onClick={() => setVeg((v) => !v)}
          className={`ml-auto flex items-center gap-2 rounded-full border px-5 py-3 text-base font-semibold ${veg ? 'border-leaf bg-leaf text-[#fffdf8]' : 'border-line'}`}
        >
          <span className="veg-mark" /> Veg only
        </button>
        <button onClick={p.onStartOver} className="flex items-center gap-2 rounded-full border border-line px-5 py-3 text-base font-semibold text-ink-2">
          <RotateCcw size={18} /> Start over
        </button>
      </header>

      <div className="flex min-h-0 flex-1">
        <nav className="w-60 shrink-0 overflow-auto border-r border-line bg-card p-3">
          {[{ id: 'popular' as const, name: 'Most loved', icon: '⭐' }, ...cats].map((c) => (
            <button
              key={c.id}
              onClick={() => setActive(c.id)}
              className={`mb-1.5 flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left text-[15px] font-semibold ${active === c.id ? 'bg-night text-saffron' : 'text-ink-2'}`}
            >
              <span className="text-2xl">{c.icon}</span>
              <span className="leading-tight">{c.name}</span>
            </button>
          ))}
        </nav>

        <main className="min-w-0 flex-1 overflow-auto p-6">
          <h2 className="text-4xl font-semibold">{title}</h2>
          {!p.menu && <p className="mt-6 text-mute">Loading the menu…</p>}
          <div className="mt-5 grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-4">
            {current.map((d) => (
              <DishCard key={d.id} dish={d} qty={p.cart.get(d.id) ?? 0} onAdd={(delta) => p.onAdd(d.id, delta)} />
            ))}
          </div>
          {p.menu && current.length === 0 && <p className="mt-6 text-lg text-mute">Nothing here right now. Try another section.</p>}
        </main>

        <aside className="hidden w-[360px] shrink-0 flex-col border-l border-line bg-card lg:flex">
          <div className="border-b border-line px-6 py-5">
            <h2 className="text-2xl font-semibold">Your order</h2>
          </div>
          <ul className="flex-1 divide-y divide-line-2 overflow-auto px-6">
            {p.lines.length === 0 && (
              <li className="py-16 text-center text-mute">
                <ShoppingBag size={36} className="mx-auto text-line" />
                <p className="mt-3">Tap a dish to add it.</p>
              </li>
            )}
            {p.lines.map((l) => (
              <li key={l.dish.id} className="flex items-center gap-3 py-4">
                <span className="min-w-0 flex-1">
                  <span className="font-display block text-lg font-semibold leading-tight">{l.dish.name}</span>
                  <span className="num text-sm text-mute">{rupees(l.dish.price * l.qty)}</span>
                </span>
                <Stepper qty={l.qty} max={l.dish.stock} name={l.dish.name} onAdd={(delta) => p.onAdd(l.dish.id, delta)} />
              </li>
            ))}
          </ul>
          <CheckoutButton count={count} total={p.total} onClick={p.onCheckout} />
        </aside>
      </div>

      <div className="border-t border-line bg-card lg:hidden">
        <CheckoutButton count={count} total={p.total} onClick={p.onCheckout} />
      </div>
    </div>
  )
}

function CheckoutButton({ count, total, onClick }: { count: number; total: number; onClick: () => void }) {
  return (
    <div className="p-5">
      <button onClick={onClick} disabled={count === 0} className="btn btn-primary flex w-full justify-between rounded-2xl px-6 py-5 text-lg">
        <span>
          {count} item{count === 1 ? '' : 's'} · <span className="num">{rupees(total)}</span>
        </span>
        <span className="flex items-center gap-1 text-saffron">
          Checkout <ChevronRight size={22} />
        </span>
      </button>
    </div>
  )
}

export function Stepper({ qty, max, name, onAdd }: { qty: number; max: number | null; name: string; onAdd: (delta: number) => void }) {
  return (
    <span className="flex items-center rounded-2xl bg-leaf text-[#fffdf8]">
      <button onClick={() => onAdd(-1)} className="grid h-12 w-12 place-items-center" aria-label={`One less ${name}`}>
        <Minus size={18} />
      </button>
      <span className="num w-6 text-center text-lg font-bold">{qty}</span>
      <button onClick={() => onAdd(1)} disabled={max !== null && qty >= max} className="grid h-12 w-12 place-items-center disabled:opacity-40" aria-label={`One more ${name}`}>
        <Plus size={18} />
      </button>
    </span>
  )
}

function DishCard({ dish: d, qty, onAdd }: { dish: MenuDish; qty: number; onAdd: (delta: number) => void }) {
  return (
    <div className={`card flex flex-col p-4 ${d.available ? '' : 'opacity-50'}`}>
      <button onClick={() => d.available && qty === 0 && onAdd(1)} className="flex flex-col items-center text-center" disabled={!d.available} aria-label={`Add ${d.name}`}>
        {d.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={d.image} alt="" loading="lazy" decoding="async" className="aspect-[4/3] w-full rounded-2xl bg-line-2 object-cover" />
        ) : (
          <Medallion emoji={d.emoji} />
        )}
        <span className="mt-3 flex items-center gap-2">
          <FoodMark veg={d.veg} />
          {d.bestseller && <span className="eyebrow text-brass-ink">Bestseller</span>}
        </span>
        <span className="font-display mt-1.5 text-xl font-semibold leading-snug">{d.name}</span>
        <span className="mt-1 line-clamp-2 text-sm text-mute">{d.description}</span>
      </button>
      <div className="mt-auto flex items-center justify-between pt-4">
        <span className="num text-xl font-semibold">{rupees(d.price)}</span>
        {!d.available ? (
          <span className="text-sm font-bold text-chili">Sold out</span>
        ) : qty === 0 ? (
          <button onClick={() => onAdd(1)} className="rounded-2xl border border-leaf/30 px-6 py-3 text-base font-extrabold tracking-[0.12em] text-leaf">
            ADD
          </button>
        ) : (
          <Stepper qty={qty} max={d.stock} name={d.name} onAdd={onAdd} />
        )}
      </div>
    </div>
  )
}
