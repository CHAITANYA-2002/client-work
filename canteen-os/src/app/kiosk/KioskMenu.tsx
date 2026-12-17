'use client'

import { useMemo, useState } from 'react'
import { ChevronRight, Minus, Plus, RotateCcw, ShoppingBag } from 'lucide-react'
import { ComboStrip } from '@/components/ComboStrip'
import { LangToggle, useT } from '@/components/Lang'
import { FoodMark, LogoMark } from '@/components/Logo'
import type { Menu, MenuDish } from '@/components/types'
import { rupees } from '@/lib/client'
import { liveCombos } from '@/lib/combos'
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
  onCombo: (lines: { id: number; qty: number }[]) => void
  onCheckout: () => void
  onStartOver: () => void
  onLogo: () => void
}

export function KioskMenu(p: Props) {
  const { t } = useT()
  const [veg, setVeg] = useState(false)
  // The kiosk shows only what the kitchen cooks this shift, so nothing on screen is out of reach.
  const dishes = useMemo(() => (p.menu?.dishes ?? []).filter((d) => (!p.now || d.shifts.includes(p.now)) && (!veg || d.veg)), [p.menu, p.now, veg])
  const cats = (p.menu?.categories ?? []).map((c) => ({ ...c, dishes: dishes.filter((d) => d.category_id === c.id) })).filter((c) => c.dishes.length)
  const popular = dishes.filter((d) => d.bestseller && d.available).slice(0, 8)
  const [active, setActive] = useState<number | 'popular'>('popular')
  const current = active === 'popular' ? popular : (cats.find((c) => c.id === active)?.dishes ?? popular)
  const title = t(active === 'popular' ? 'Most loved' : (cats.find((c) => c.id === active)?.name ?? ''))
  const combos = useMemo(() => liveCombos(p.menu?.dishes ?? [], p.now, veg), [p.menu, p.now, veg])
  const count = p.lines.reduce((s, l) => s + l.qty, 0)

  return (
    <div className="flex h-dvh flex-col">
      <header className="flex items-center gap-3 border-b border-line bg-card px-4 py-3 sm:gap-4 sm:px-6 sm:py-4">
        <button onClick={p.onLogo} aria-label={p.canteen}>
          <LogoMark size={40} />
        </button>
        <div className="min-w-0 flex-1">
          <div className="font-display truncate text-lg font-semibold sm:text-2xl">{p.canteen}</div>
          <div className="truncate text-xs text-mute sm:text-sm">
            {p.shiftLabel && `${t('{shift} menu', { shift: t(p.shiftLabel) })} · `}
            {p.site}
          </div>
        </div>
        <button
          onClick={() => setVeg((v) => !v)}
          className={`flex shrink-0 items-center gap-2 rounded-full border px-3 py-2 text-sm font-semibold sm:px-5 sm:py-3 sm:text-base ${veg ? 'border-leaf bg-leaf text-[#fffdf8]' : 'border-line'}`}
        >
          <span className="veg-mark" /> <span className="sm:hidden">{t('Veg')}</span>
          <span className="hidden sm:inline">{t('Veg only')}</span>
        </button>
        <LangToggle size="lg" />
        <button onClick={p.onStartOver} aria-label={t('Start over')} className="flex shrink-0 items-center gap-2 rounded-full border border-line p-2.5 text-base font-semibold text-ink-2 sm:px-5 sm:py-3">
          <RotateCcw size={18} /> <span className="hidden sm:inline">{t('Start over')}</span>
        </button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <nav className="flex shrink-0 gap-2 overflow-x-auto border-b border-line bg-card px-3 py-2.5 md:block md:w-60 md:overflow-y-auto md:border-b-0 md:border-r md:p-3">
          {[{ id: 'popular' as const, name: 'Most loved', icon: '⭐' }, ...cats].map((c) => (
            <button
              key={c.id}
              onClick={() => setActive(c.id)}
              className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-semibold md:mb-1.5 md:w-full md:gap-3 md:whitespace-normal md:rounded-2xl md:px-3 md:py-3 md:text-left md:text-[15px] ${active === c.id ? 'bg-night text-saffron' : 'border border-line text-ink-2 md:border-0'}`}
            >
              <span className="text-lg md:text-2xl">{c.icon}</span>
              <span className="leading-tight">{t(c.name)}</span>
            </button>
          ))}
        </nav>

        <main className="min-h-0 min-w-0 flex-1 overflow-auto p-4 sm:p-6">
          {active === 'popular' && <ComboStrip big combos={combos} onAdd={(c) => p.onCombo(c.lines.map((l) => ({ id: l.dish.id, qty: l.qty })))} />}
          <h2 className="text-2xl font-semibold sm:text-4xl">{title}</h2>
          {!p.menu && <p className="mt-6 text-mute">{t('Loading the menu…')}</p>}
          <div className="mt-4 grid grid-cols-2 gap-3 sm:mt-5 sm:grid-cols-[repeat(auto-fill,minmax(220px,1fr))] sm:gap-4">
            {current.map((d) => (
              <DishCard key={d.id} dish={d} qty={p.cart.get(d.id) ?? 0} onAdd={(delta) => p.onAdd(d.id, delta)} />
            ))}
          </div>
          {p.menu && current.length === 0 && <p className="mt-6 text-lg text-mute">{t('Nothing here right now. Try another section.')}</p>}
        </main>

        <aside className="hidden w-[360px] shrink-0 flex-col border-l border-line bg-card lg:flex">
          <div className="border-b border-line px-6 py-5">
            <h2 className="text-2xl font-semibold">{t('Your order')}</h2>
          </div>
          <ul className="flex-1 divide-y divide-line-2 overflow-auto px-6">
            {p.lines.length === 0 && (
              <li className="py-16 text-center text-mute">
                <ShoppingBag size={36} className="mx-auto text-line" />
                <p className="mt-3">{t('Tap a dish to add it.')}</p>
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
  const { t } = useT()
  return (
    <div className="p-3 sm:p-5">
      <button onClick={onClick} disabled={count === 0} data-cart-target className="btn btn-primary flex w-full justify-between rounded-2xl px-5 py-4 text-base sm:px-6 sm:py-5 sm:text-lg">
        <span>
          {t(count === 1 ? '{n} item' : '{n} items', { n: count })} · <span className="num">{rupees(total)}</span>
        </span>
        <span className="flex items-center gap-1 text-saffron">
          {t('Checkout')} <ChevronRight size={22} />
        </span>
      </button>
    </div>
  )
}

export function Stepper({ qty, max, name, onAdd, wide = false }: { qty: number; max: number | null; name: string; onAdd: (delta: number) => void; wide?: boolean }) {
  return (
    <span className={`flex items-center rounded-2xl bg-leaf text-[#fffdf8] ${wide ? 'w-full justify-between sm:w-auto' : ''}`}>
      <button onClick={() => onAdd(-1)} className="grid h-10 w-10 place-items-center sm:h-12 sm:w-12" aria-label={`One less ${name}`}>
        <Minus size={18} />
      </button>
      <span className="num w-6 text-center text-lg font-bold">{qty}</span>
      <button onClick={() => onAdd(1)} disabled={max !== null && qty >= max} className="grid h-10 w-10 place-items-center disabled:opacity-40 sm:h-12 sm:w-12" aria-label={`One more ${name}`}>
        <Plus size={18} />
      </button>
    </span>
  )
}

function DishCard({ dish: d, qty, onAdd }: { dish: MenuDish; qty: number; onAdd: (delta: number) => void }) {
  const { t } = useT()
  return (
    <div className={`card flex flex-col p-3 sm:p-4 ${d.available ? '' : 'opacity-50'}`}>
      <button onClick={() => d.available && qty === 0 && onAdd(1)} className="flex flex-col items-center text-center" disabled={!d.available} aria-label={`${t('ADD')} ${d.name}`}>
        {d.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={d.image} alt="" loading="lazy" decoding="async" className="aspect-[4/3] w-full rounded-2xl bg-line-2 object-cover" />
        ) : (
          <Medallion emoji={d.emoji} size="md" />
        )}
        <span className="mt-2.5 flex items-center gap-2 sm:mt-3">
          <FoodMark veg={d.veg} />
          {d.bestseller && <span className="eyebrow text-brass-ink">{t('Bestseller')}</span>}
        </span>
        <span className="font-display mt-1 text-base font-semibold leading-snug sm:mt-1.5 sm:text-xl">{d.name}</span>
        <span className="mt-1 hidden text-sm text-mute sm:line-clamp-2">{d.description}</span>
      </button>
      <div className="mt-auto flex flex-col items-stretch gap-2 pt-3 sm:flex-row sm:items-center sm:justify-between sm:pt-4">
        <span className="num text-center text-base font-semibold sm:text-left sm:text-xl">{rupees(d.price)}</span>
        {!d.available ? (
          <span className="text-center text-sm font-bold text-chili">{t('Sold out')}</span>
        ) : qty === 0 ? (
          <button onClick={() => onAdd(1)} className="rounded-2xl border border-leaf/30 px-6 py-2.5 text-sm font-extrabold tracking-[0.12em] text-leaf sm:py-3 sm:text-base">
            {t('ADD')}
          </button>
        ) : (
          <Stepper qty={qty} max={d.stock} name={d.name} onAdd={onAdd} wide />
        )}
      </div>
    </div>
  )
}
