'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { BookOpen, ChevronDown, ChevronRight, LogOut, ReceiptText, RotateCcw, Search, UtensilsCrossed, Wallet, X } from 'lucide-react'
import { ComboStrip } from '@/components/ComboStrip'
import { LangToggle, useT } from '@/components/Lang'
import { LogoMark } from '@/components/Logo'
import { useShift } from '@/components/ShiftClock'
import type { Menu, MenuDish } from '@/components/types'
import { chime, postJson, rupees, usePoll } from '@/lib/client'
import { buzz, confetti, flyToCart } from '@/lib/fx'
import { liveCombos, type Combo } from '@/lib/combos'
import { employeeLogoutAction } from '../actions'
import { CartSheet, type Line, type Pay } from './CartSheet'
import { DishRow, FILTERS, matches, Medallion, MenuSection, nextShiftLabel, type Filter } from './menu'
import { LiveOrder, OrderHistory, Placed, type MyOrder } from './parts'
import { PushPrompt } from './PushPrompt'
import { useCart } from './useCart'

type Me = { me: { name: string; emp_code: string; dept: string; wallet: number }; orders: MyOrder[]; favourites: number[] }

function greeting(minutes: number | undefined) {
  if (minutes === undefined) return 'Welcome'
  if (minutes >= 4 * 60 && minutes < 12 * 60) return 'Good morning'
  if (minutes >= 12 * 60 && minutes < 17 * 60) return 'Good afternoon'
  if (minutes >= 17 * 60 && minutes < 22 * 60) return 'Good evening'
  return 'Working late'
}

type OutletChoice = { id: number; name: string; site: string }

/** Remembers which outlet this phone orders from (a plain cookie, so the server page can read it too). */
function saveOutletChoice(id: number) {
  document.cookie = `co_app_outlet=${id}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`
}

export function EmployeeApp({ outlets, initialOutlet, pushKey }: { outlets: OutletChoice[]; initialOutlet: number; pushKey: string | null }) {
  const { t } = useT()
  const [outletId, setOutletId] = useState(initialOutlet)
  const outlet = outlets.find((o) => o.id === outletId) ?? outlets[0]
  const canteen = outlet?.name ?? ''
  const site = outlet?.site ?? ''
  const { data: menu, refresh: refreshMenu } = usePoll<Menu>(`/api/menu?outlet=${outletId}`, 10_000)
  const { data: me, refresh: refreshMe, error } = usePoll<Me>('/api/app/me', 4000)
  const shift = useShift()
  const now = shift?.key ?? null
  const { cart, add: addToCart, remove, clear } = useCart()
  /** Adding from a tap: the dish flies into the cart and the phone gives a tiny buzz. */
  const add = (id: number, delta: number) => {
    if (delta > 0) {
      flyToCart()
      buzz()
    }
    addToCart(id, delta)
  }
  const [tab, setTab] = useState<'menu' | 'orders'>('menu')
  const [term, setTerm] = useState('')
  const [filters, setFilters] = useState<Set<Filter>>(new Set())
  const [cartOpen, setCartOpen] = useState(false)
  const [jump, setJump] = useState(false)
  const [walletTip, setWalletTip] = useState(false)
  const [pay, setPay] = useState<Pay>('wallet')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [placed, setPlaced] = useState<{ token: number; minutes: number; counter: boolean; total: number } | null>(null)
  const readySeen = useRef<Set<number>>(new Set())

  useEffect(() => {
    if (error === 'signed-out') window.location.href = '/app/login'
  }, [error])

  const live = useMemo(() => me?.orders.filter((o) => o.live) ?? [], [me])
  useEffect(() => {
    for (const o of live) {
      if (o.status === 'ready' && !readySeen.current.has(o.id)) {
        readySeen.current.add(o.id)
        chime()
        buzz([200, 100, 200])
        confetti()
      }
    }
  }, [live])

  const servable = (d: MenuDish) => d.available && (!now || d.shifts.includes(now))
  const shown = useMemo(() => {
    const list = (menu?.dishes ?? []).filter((d) => matches(d, filters, term))
    // Within a section, what can be ordered right now comes first.
    return [...list].sort((a, b) => Number(servable(b)) - Number(servable(a)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [menu, filters, term, now])
  const sections = (menu?.categories ?? []).map((c) => ({ ...c, dishes: shown.filter((d) => d.category_id === c.id) })).filter((c) => c.dishes.length)
  const recommended = shown.filter((d) => d.bestseller && servable(d)).slice(0, 6)
  const usuals = (me?.favourites ?? []).map((id) => menu?.dishes.find((d) => d.id === id)).filter((d): d is MenuDish => !!d && servable(d))
  const browsing = !term.trim() && filters.size === 0

  const lines: Line[] = [...cart]
    .map(([id, qty]) => ({ dish: menu?.dishes.find((d) => d.id === id), qty }))
    .filter((l): l is { dish: MenuDish; qty: number } => !!l.dish)
    .map((l) => ({
      ...l,
      problem: !l.dish.available
        ? t('Sold out just now')
        : now && !l.dish.shifts.includes(now)
          ? t('Served at {shift}, not right now', { shift: t(nextShiftLabel(l.dish, now) ?? 'another time').toLowerCase() })
          : l.dish.stock !== null && l.qty > l.dish.stock
            ? t('Only {n} left', { n: l.dish.stock })
            : null,
    }))
  const total = lines.reduce((s, l) => s + l.dish.price * l.qty, 0)
  const count = lines.reduce((s, l) => s + l.qty, 0)
  const wallet = me?.me.wallet ?? 0
  const payNow: Pay = pay === 'wallet' && wallet < total ? 'counter' : pay

  const combos = useMemo(() => liveCombos(menu?.dishes ?? [], now), [menu, now])
  const lastOrder = me?.orders.find((o) => !o.live && o.status !== 'cancelled') ?? null

  function addCombo(c: Combo) {
    flyToCart()
    buzz()
    for (const l of c.lines) addToCart(l.dish.id, l.qty)
  }

  /** Puts a past order back in the cart, skipping anything not orderable right now. */
  function reorder(o: MyOrder) {
    let skipped = false
    for (const i of o.items) {
      // An order from another outlet is matched by dish name: every outlet has its own menu.
      const dish = menu?.dishes.find((d) => d.id === i.dish_id) ?? menu?.dishes.find((d) => d.name === i.name)
      if (dish && servable(dish)) addToCart(dish.id, dish.stock === null ? i.qty : Math.min(i.qty, dish.stock))
      else skipped = true
    }
    setMessage(skipped ? t('Some items are not available right now.') : null)
    setCartOpen(true)
  }

  function toggle(f: Filter) {
    setFilters((s) => {
      const next = new Set(s)
      if (next.has(f)) next.delete(f)
      else next.add(f)
      return next
    })
  }

  function goTo(id: string) {
    setJump(false)
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })
  }

  async function place() {
    setBusy(true)
    setMessage(null)
    try {
      const res = await postJson<{ token: number }>('/api/app/orders', { lines: lines.map((l) => ({ dishId: l.dish.id, qty: l.qty })), payment: payNow, note, outletId })
      setPlaced({ token: res.token, minutes: Math.max(...lines.map((l) => l.dish.prep_min), 1) + 2, counter: payNow === 'counter', total })
      clear()
      setNote('')
      setCartOpen(false)
      setTab('menu')
      window.scrollTo({ top: 0 })
      refreshMe()
      refreshMenu()
    } catch (e) {
      setMessage(e instanceof Error ? e.message : t('Could not place the order. Please order at the counter.'))
      refreshMenu()
    } finally {
      setBusy(false)
    }
  }

  if (placed) return <Placed {...placed} onDone={() => setPlaced(null)} />

  if (cartOpen) {
    return (
      <CartSheet
        canteen={canteen}
        site={site}
        lines={lines}
        total={total}
        wallet={wallet}
        pay={payNow}
        note={note}
        busy={busy}
        message={message}
        onPay={setPay}
        onNote={setNote}
        onAdd={add}
        onRemove={remove}
        onPlace={place}
        onClose={() => setCartOpen(false)}
      />
    )
  }

  const firstName = me?.me.name.split(' ')[0] ?? ''

  return (
    <div className="mx-auto min-h-screen max-w-md bg-paper pb-44">
      <header className="px-5 pb-4 pt-5">
        <div className="flex items-center gap-3">
          <LogoMark size={34} />
          <div className="min-w-0 flex-1">
            <div className="eyebrow text-brass-ink">{t('Pickup from')}</div>
            {outlets.length > 1 ? (
              <label className="relative flex items-center gap-1 text-sm font-semibold">
                <span className="truncate">
                  {canteen} {site && <span className="font-normal text-mute">· {site}</span>}
                </span>
                <ChevronDown size={14} className="shrink-0 text-mute" />
                <select
                  aria-label={t('Choose outlet')}
                  value={outletId}
                  onChange={(e) => {
                    const id = Number(e.target.value)
                    saveOutletChoice(id)
                    // Each outlet has its own menu, so a cart from one cannot be ordered at another.
                    clear()
                    setOutletId(id)
                  }}
                  className="absolute inset-0 cursor-pointer opacity-0"
                >
                  {outlets.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                      {o.site ? ` · ${o.site}` : ''}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <div className="truncate text-sm font-semibold">
                {canteen} <span className="font-normal text-mute">· {site}</span>
              </div>
            )}
          </div>
          <div className="relative">
            <button onClick={() => setWalletTip((v) => !v)} className="flex items-center gap-1.5 rounded-full bg-night px-3 py-1.5 text-xs font-semibold text-saffron" aria-label={t('Wallet balance')}>
              <Wallet size={13} /> <span className="num">{rupees(wallet)}</span>
            </button>
            {walletTip && (
              <div className="pop-in absolute right-0 top-10 z-30 w-56 rounded-2xl bg-night p-3 text-xs leading-relaxed text-white/80 shadow-xl">
                {t('Canteen wallet. Top it up at the counter with UPI or cash, then order without paying each time.')}
              </div>
            )}
          </div>
          <LangToggle />
          <form action={employeeLogoutAction}>
            <button className="grid h-8 w-8 place-items-center rounded-full border border-line text-mute" aria-label={t('Sign out')}>
              <LogOut size={14} />
            </button>
          </form>
        </div>
        {tab === 'menu' && (
          <div className="mt-6">
            <h1 className="text-[30px] font-semibold leading-tight">
              {t(greeting(shift?.minutes))}
              {firstName && `, ${firstName}`}
            </h1>
            <p className="mt-1 text-sm text-mute">{shift ? t('{shift} is being served · {hours}', { shift: t(shift.label), hours: shift.hours }) : t('What would you like today?')}</p>
          </div>
        )}
      </header>

      {tab === 'menu' && (
        <div className="sticky top-0 z-20 bg-paper/95 px-5 pb-3 pt-2 backdrop-blur">
          <label className="flex items-center gap-2 rounded-2xl border border-line bg-card px-4 shadow-[0_6px_18px_-14px_rgba(60,45,20,0.6)]">
            <Search size={17} className="text-mute" />
            <input value={term} onChange={(e) => setTerm(e.target.value)} placeholder={t('Search biryani, dosa, chai…')} className="w-full bg-transparent py-3 text-sm outline-none placeholder:text-mute" />
            {term && (
              <button onClick={() => setTerm('')} aria-label={t('Clear search')} className="text-mute">
                <X size={16} />
              </button>
            )}
          </label>
          <div className="-mx-5 mt-3 flex gap-2 overflow-x-auto px-5">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                onClick={() => toggle(f.key)}
                className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${filters.has(f.key) ? 'border-leaf bg-leaf text-[#fffdf8]' : 'border-line bg-card text-ink-2'}`}
              >
                {t(f.label)}
                {filters.has(f.key) && <X size={11} className="ml-1 inline" />}
              </button>
            ))}
          </div>
        </div>
      )}

      {pushKey && <PushPrompt publicKey={pushKey} />}

      {live.length > 0 && (
        <div className="space-y-3 px-5 pt-3">
          {live.map((o) => (
            <LiveOrder key={o.id} order={o} onChanged={refreshMe} />
          ))}
        </div>
      )}

      {tab === 'orders' && (
        <div className="px-5 pt-4">
          <h1 className="mb-4 text-[28px] font-semibold">{t('Past orders')}</h1>
          <OrderHistory orders={me?.orders ?? []} onRated={refreshMe} onReorder={reorder} />
        </div>
      )}

      {tab === 'menu' && (
        <>
          {browsing && (
            <>
              {lastOrder && live.length === 0 && (
                <section className="mx-5 mt-4 flex items-center gap-3 rounded-2xl border border-line bg-card p-3.5">
                  <span className="min-w-0 flex-1">
                    <span className="eyebrow block text-brass-ink">{t('Your last order')}</span>
                    <span className="mt-0.5 block truncate text-sm font-semibold">{lastOrder.items.map((i) => `${i.qty} × ${i.name}`).join(', ')}</span>
                  </span>
                  <button onClick={() => reorder(lastOrder)} className="flex shrink-0 items-center gap-1.5 rounded-xl bg-leaf px-3 py-2 text-xs font-bold text-[#fffdf8]">
                    <RotateCcw size={13} /> {t('Order again')}
                  </button>
                </section>
              )}

              <ComboStrip combos={combos} onAdd={addCombo} />

              {usuals.length > 0 && (
                <section className="mt-7">
                  <h2 className="px-5 text-xl font-semibold">{t('Your usuals')}</h2>
                  <div className="mt-3 flex items-start gap-4 overflow-x-auto px-5 pb-1">
                    {usuals.map((d) => (
                      <button key={d.id} onClick={() => add(d.id, 1)} className="flex w-[76px] shrink-0 flex-col items-center text-center">
                        <Medallion emoji={d.emoji} image={d.image} size="md" />
                        <span className="mt-2 line-clamp-2 text-xs font-semibold leading-snug">{d.name}</span>
                        <span className="mt-0.5 text-[11px] font-bold text-leaf">{cart.get(d.id) ? t('{n} added', { n: cart.get(d.id) ?? 0 }) : `+ ${rupees(d.price)}`}</span>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              <section className="mt-7">
                <h2 className="px-5 text-xl font-semibold">{t('Browse the menu')}</h2>
                <div className="mt-3 grid grid-cols-4 gap-x-2 gap-y-4 px-5">
                  {sections.map((c) => (
                    <button key={c.id} onClick={() => goTo(`cat-${c.id}`)} className="flex flex-col items-center gap-1.5">
                      <Medallion emoji={c.icon} size="md" />
                      <span className="line-clamp-2 text-center text-[11px] font-semibold leading-tight text-ink-2">{t(c.name)}</span>
                    </button>
                  ))}
                </div>
              </section>

              {recommended.length > 0 && (
                <div className="mt-7">
                  <MenuSection id="recommended" title={t('Most loved')} note={t('What colleagues order most this month')} dishes={recommended} cart={cart} now={now} onAdd={add} />
                </div>
              )}
            </>
          )}

          {!menu && (
            <ul className="space-y-6 px-5 pt-6">
              {Array.from({ length: 4 }).map((_, i) => (
                <li key={i} className="h-28 animate-pulse rounded-3xl bg-line-2" />
              ))}
            </ul>
          )}

          {!browsing && menu && (
            <ul className="divide-y divide-line-2 px-5 pt-2">
              <li className="pb-1 pt-3 text-xs font-semibold text-mute">
                {t(shown.length === 1 ? '{n} dish' : '{n} dishes', { n: shown.length })}
              </li>
              {shown.map((d) => (
                <DishRow key={d.id} dish={d} qty={cart.get(d.id) ?? 0} now={now} onAdd={(delta) => add(d.id, delta)} />
              ))}
              {shown.length === 0 && (
                <li className="py-14 text-center">
                  <div className="font-display text-xl">{t('Nothing matches')}</div>
                  <button
                    onClick={() => {
                      setTerm('')
                      setFilters(new Set())
                    }}
                    className="mt-3 text-sm font-semibold text-leaf underline underline-offset-2"
                  >
                    {t('Clear search and filters')}
                  </button>
                </li>
              )}
            </ul>
          )}

          {browsing && menu && (
            <div>
              {sections.map((c) => (
                <MenuSection key={c.id} id={`cat-${c.id}`} title={t(c.name)} dishes={c.dishes} cart={cart} now={now} onAdd={add} defaultOpen={c.dishes.some(servable)} />
              ))}
              <p className="border-t border-line px-5 py-8 text-center text-xs leading-relaxed text-mute">
                {t('All prices include GST.')}
                <br />
                {t('Pickup only, from {canteen}.', { canteen })}
              </p>
            </div>
          )}
        </>
      )}

      {tab === 'menu' && browsing && menu && (
        <button
          onClick={() => setJump(true)}
          className={`fixed right-[max(1.25rem,calc(50%-12.75rem))] z-20 flex items-center gap-1.5 rounded-full bg-night px-4 py-3 text-xs font-bold tracking-[0.14em] text-saffron shadow-xl ${count ? 'bottom-[148px]' : 'bottom-[84px]'}`}
        >
          <BookOpen size={15} /> {t('MENU')}
        </button>
      )}

      {jump && (
        <div className="fixed inset-0 z-30 flex items-end justify-center bg-night/50 pb-40" onClick={() => setJump(false)}>
          <ul className="pop-in max-h-[60vh] w-[calc(100%-3rem)] max-w-sm overflow-auto rounded-3xl bg-night p-2 text-sm text-white" onClick={(e) => e.stopPropagation()}>
            {recommended.length > 0 && <JumpItem label={t('Most loved')} count={recommended.length} onClick={() => goTo('recommended')} />}
            {sections.map((c) => (
              <JumpItem key={c.id} label={t(c.name)} count={c.dishes.length} onClick={() => goTo(`cat-${c.id}`)} />
            ))}
          </ul>
        </div>
      )}

      {count > 0 && (
        <button
          onClick={() => {
            setMessage(null)
            setCartOpen(true)
          }}
          data-cart-target
          className="fixed inset-x-0 bottom-[76px] z-20 mx-auto flex w-[calc(100%-1.5rem)] max-w-[26.5rem] items-center justify-between rounded-2xl bg-leaf px-5 py-3.5 text-[#fffdf8] shadow-[0_14px_30px_-12px_rgba(21,62,47,0.8)]"
        >
          <span className="text-left">
            <span className="block text-sm font-bold">
              {t(count > 1 ? '{n} items' : '{n} item', { n: count })} · <span className="num">{rupees(total)}</span>
            </span>
            <span className="text-xs text-white/70">{t('Pickup at the counter')}</span>
          </span>
          <span className="flex items-center gap-1 font-bold text-saffron">
            {t('View order')} <ChevronRight size={18} />
          </span>
        </button>
      )}

      <nav className="fixed inset-x-0 bottom-0 z-20 mx-auto grid max-w-md grid-cols-2 border-t border-line bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        {(
          [
            ['menu', 'Menu', UtensilsCrossed],
            ['orders', 'Orders', ReceiptText],
          ] as const
        ).map(([key, label, Icon]) => (
          <button key={key} onClick={() => setTab(key)} className={`relative flex flex-col items-center gap-1 py-3 text-[11px] font-bold tracking-wide ${tab === key ? 'text-leaf' : 'text-mute'}`}>
            <Icon size={20} />
            {t(label)}
            {key === 'orders' && live.length > 0 && <span className="absolute right-[calc(50%-18px)] top-2.5 h-2 w-2 rounded-full bg-saffron" />}
          </button>
        ))}
      </nav>
    </div>
  )
}

function JumpItem({ label, count, onClick }: { label: string; count: number; onClick: () => void }) {
  return (
    <li>
      <button onClick={onClick} className="flex w-full justify-between rounded-2xl px-4 py-2.5 hover:bg-white/10">
        <span className="font-display">{label}</span>
        <span className="text-saffron/80">{count}</span>
      </button>
    </li>
  )
}
