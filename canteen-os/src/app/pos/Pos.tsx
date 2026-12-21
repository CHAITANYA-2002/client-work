'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { CheckCircle2, ChefHat, ClipboardList, LayoutDashboard, LogOut, Minus, Plus, Printer, Search, Trash2 } from 'lucide-react'
import { LangToggle, useT } from '@/components/Lang'
import { FoodMark, Logo } from '@/components/Logo'
import { ShiftClock, useShift } from '@/components/ShiftClock'
import type { CartLine, Menu } from '@/components/types'
import { postJson, rupees, usePoll } from '@/lib/client'
import { gstSplit } from '@/lib/money'
import { staffLogoutAction } from '../actions'
import { CustomerPicker, type PickedCustomer } from './CustomerPicker'
import { PAY_OPTIONS, PayModal, type PayMode } from './PayModal'
import { RecentOrders } from './RecentOrders'

type Props = { canteen: { name: string; upi: string; gst: number }; role: string; outletId: number }

export function Pos({ canteen, role, outletId }: Props) {
  const { t } = useT()
  const { data: menu, refresh } = usePoll<Menu>(`/api/menu?outlet=${outletId}`, 8000)
  const shift = useShift()
  const [cat, setCat] = useState<number | 'now' | 'all'>('now')
  const [term, setTerm] = useState('')
  const [vegOnly, setVegOnly] = useState(false)
  const [cart, setCart] = useState<CartLine[]>([])
  const [customer, setCustomer] = useState<PickedCustomer | null>(null)
  const [note, setNote] = useState('')
  const [paying, setPaying] = useState<PayMode | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<{ id: number; token: number; total: number } | null>(null)
  const [showRecent, setShowRecent] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '/' && document.activeElement?.tagName !== 'INPUT') {
        e.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Keep cart prices/availability in step with the live menu.
  useEffect(() => {
    if (!menu) return
    setCart((lines) => lines.map((l) => ({ ...l, dish: menu.dishes.find((d) => d.id === l.dish.id) ?? l.dish })))
  }, [menu])

  const dishes = useMemo(() => {
    if (!menu) return []
    const t = term.trim().toLowerCase()
    return menu.dishes.filter((d) => {
      if (vegOnly && !d.veg) return false
      if (t) return d.name.toLowerCase().includes(t)
      if (cat === 'now') return shift ? d.shifts.includes(shift.key) : true
      if (cat === 'all') return true
      return d.category_id === cat
    })
  }, [menu, term, vegOnly, cat, shift])

  const total = cart.reduce((s, l) => s + l.dish.price * l.qty, 0)
  const tax = gstSplit(total, canteen.gst)
  const items = cart.reduce((s, l) => s + l.qty, 0)
  const blocked = cart.find((l) => !l.dish.available || (l.dish.stock !== null && l.dish.stock < l.qty))

  function add(id: number, delta: number) {
    const dish = menu?.dishes.find((d) => d.id === id)
    if (!dish) return
    setDone(null)
    setCart((lines) => {
      const found = lines.find((l) => l.dish.id === id)
      if (!found) return delta > 0 ? [...lines, { dish, qty: 1 }] : lines
      const qty = found.qty + delta
      return qty <= 0 ? lines.filter((l) => l.dish.id !== id) : lines.map((l) => (l.dish.id === id ? { ...l, qty } : l))
    })
  }

  function reset() {
    setCart([])
    setCustomer(null)
    setNote('')
    setPaying(null)
    setError(null)
  }

  async function place() {
    if (!paying) return
    setBusy(true)
    setError(null)
    try {
      const res = await postJson<{ id: number; token: number; total: number }>('/api/orders', {
        lines: cart.map((l) => ({ dishId: l.dish.id, qty: l.qty })),
        customerId: customer?.id ?? null,
        payment: paying,
        note,
      })
      reset()
      setDone(res)
      refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : t('Could not place the order. Please order at the counter.'))
      refresh()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <header className="flex items-center gap-4 border-b border-line bg-card px-4 py-2.5">
        <Logo sub={`${t('Billing counter')} · ${canteen.name}`} />
        <div className="ml-4 hidden md:block">
          <ShiftClock />
        </div>
        <nav className="ml-auto flex items-center gap-1.5">
          <button onClick={() => setShowRecent(true)} className="btn btn-ghost px-3 py-2">
            <ClipboardList size={16} /> <span className="hidden sm:inline">{t('Orders')}</span>
          </button>
          <Link href="/kitchen" className="btn btn-ghost px-3 py-2" target="_blank">
            <ChefHat size={16} /> <span className="hidden lg:inline">{t('Kitchen')}</span>
          </Link>
          {role === 'manager' && (
            <Link href="/manage" className="btn btn-ghost px-3 py-2">
              <LayoutDashboard size={16} /> <span className="hidden lg:inline">{t('Manager')}</span>
            </Link>
          )}
          <LangToggle />
          <form action={staffLogoutAction}>
            <button className="btn btn-ghost px-2.5 py-2" aria-label={t('Sign out')}>
              <LogOut size={16} />
            </button>
          </form>
        </nav>
      </header>

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <aside className="hidden w-52 shrink-0 overflow-auto border-r border-line bg-card p-2 md:block">
          {[{ id: 'now' as const, name: shift ? t('Now · {shift}', { shift: t(shift.label) }) : t('Now serving'), icon: '⏱️' }, { id: 'all' as const, name: t('Full menu'), icon: '📋' }, ...(menu?.categories ?? [])].map((c) => (
            <button
              key={c.id}
              onClick={() => {
                setCat(c.id)
                setTerm('')
              }}
              className={`mb-1 flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition ${cat === c.id && !term ? 'bg-ink text-white' : 'text-ink-2 hover:bg-paper'}`}
            >
              <span className="text-base">{c.icon}</span>
              <span className="truncate">{t(c.name)}</span>
            </button>
          ))}
        </aside>

        <section className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="flex items-center gap-3 border-b border-line bg-paper px-4 py-3">
            <div className="flex flex-1 items-center gap-2 rounded-xl border border-line bg-card px-3">
              <Search size={16} className="text-mute" />
              <input ref={searchRef} value={term} onChange={(e) => setTerm(e.target.value)} placeholder={t('Search dish  ( / )')} className="w-full bg-transparent py-2.5 text-sm outline-none" />
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-ink-2">
              <input type="checkbox" checked={vegOnly} onChange={(e) => setVegOnly(e.target.checked)} className="accent-[#1f5641]" /> {t('Veg only')}
            </label>
          </div>
          <div className="flex gap-1.5 overflow-x-auto border-b border-line bg-paper px-4 py-2 md:hidden">
            {[{ id: 'now' as const, name: shift ? t('Now · {shift}', { shift: t(shift.label) }) : t('Now'), icon: '⏱️' }, { id: 'all' as const, name: t('Full menu'), icon: '📋' }, ...(menu?.categories ?? [])].map((c) => (
              <button
                key={c.id}
                onClick={() => {
                  setCat(c.id)
                  setTerm('')
                }}
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${cat === c.id && !term ? 'bg-ink text-white' : 'border border-line bg-card text-ink-2'}`}
              >
                {c.icon} {t(c.name)}
              </button>
            ))}
          </div>
          <div className="grid min-h-0 flex-1 auto-rows-min grid-cols-2 gap-3 overflow-auto p-4 lg:grid-cols-3 xl:grid-cols-4">
            {!menu && Array.from({ length: 8 }).map((_, i) => <div key={i} className="h-32 animate-pulse rounded-2xl bg-card" />)}
            {dishes.map((d) => {
              const inCart = cart.find((l) => l.dish.id === d.id)?.qty ?? 0
              const out = !d.available
              return (
                <button
                  key={d.id}
                  disabled={out}
                  onClick={() => add(d.id, 1)}
                  className={`relative flex flex-col rounded-2xl border bg-card p-3 text-left transition ${out ? 'opacity-45' : 'hover:-translate-y-0.5 hover:border-leaf hover:shadow-md'} ${inCart ? 'border-leaf ring-2 ring-leaf/20' : 'border-line'}`}
                >
                  <div className="flex items-start justify-between">
                    {d.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={d.image} alt="" loading="lazy" decoding="async" className="h-12 w-12 rounded-xl bg-line-2 object-cover" />
                    ) : (
                      <span className="text-3xl">{d.emoji}</span>
                    )}
                    <FoodMark veg={d.veg} />
                  </div>
                  <span className="mt-2 line-clamp-2 text-sm font-semibold leading-snug">{d.name}</span>
                  <span className="mt-auto flex items-center justify-between pt-2">
                    <span className="num font-bold">{rupees(d.price)}</span>
                    {out ? (
                      <span className="chip bg-chili-soft text-chili">{t('Sold out')}</span>
                    ) : d.stock !== null && d.stock <= 10 ? (
                      <span className="chip bg-saffron-soft text-brass-ink">{t('{n} left', { n: d.stock })}</span>
                    ) : null}
                  </span>
                  {inCart > 0 && <span className="absolute -right-1.5 -top-1.5 grid h-6 min-w-6 place-items-center rounded-full bg-leaf px-1.5 text-xs font-bold text-white">{inCart}</span>}
                </button>
              )
            })}
            {menu && dishes.length === 0 && <p className="col-span-full py-10 text-center text-sm text-mute">{t('No dishes here.')}</p>}
          </div>
        </section>

        <aside className="flex max-h-[52dvh] w-full shrink-0 flex-col border-t border-line bg-card md:max-h-none md:w-[360px] md:border-l md:border-t-0">
          <div className="border-b border-line p-4">
            <CustomerPicker value={customer} onChange={setCustomer} />
          </div>
          <div className="flex-1 overflow-auto px-4 py-2">
            {done && (
              <div className="pop-in my-4 rounded-2xl border border-leaf/30 bg-leaf-soft p-5 text-center">
                <CheckCircle2 className="mx-auto text-leaf" size={28} />
                <div className="mt-2 text-xs font-semibold uppercase tracking-wide text-leaf">{t('Order placed · KOT sent')}</div>
                <div className="mt-1 font-mono text-5xl font-extrabold">#{done.token}</div>
                <div className="num mt-1 text-sm text-ink-2">{rupees(done.total)}</div>
                <a href={`/bill/${done.id}?print=1`} target="_blank" className="btn btn-dark mt-4 w-full">
                  <Printer size={16} /> {t('Print bill')}
                </a>
              </div>
            )}
            {!done && cart.length === 0 && <p className="py-16 text-center text-sm text-mute">{t('Tap dishes to start a bill.')}</p>}
            {cart.map((l) => (
              <div key={l.dish.id} className="flex items-center gap-3 border-b border-line-2 py-2.5">
                <span className="text-xl">{l.dish.emoji}</span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold">{l.dish.name}</div>
                  <div className="num text-xs text-mute">
                    {rupees(l.dish.price)} × {l.qty}
                    {!l.dish.available && <span className="ml-2 font-semibold text-chili">{t('sold out')}</span>}
                  </div>
                </div>
                <div className="flex items-center rounded-lg border border-line">
                  <button onClick={() => add(l.dish.id, -1)} className="p-1.5 text-ink-2" aria-label="Less">
                    {l.qty === 1 ? <Trash2 size={14} /> : <Minus size={14} />}
                  </button>
                  <span className="num w-6 text-center text-sm font-bold">{l.qty}</span>
                  <button onClick={() => add(l.dish.id, 1)} className="p-1.5 text-ink-2" aria-label="More">
                    <Plus size={14} />
                  </button>
                </div>
                <span className="num w-16 text-right text-sm font-bold">{rupees(l.dish.price * l.qty)}</span>
              </div>
            ))}
            {cart.length > 0 && <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={140} placeholder={t('Kitchen note (less spicy, parcel…)')} className="field mt-3 text-sm" />}
          </div>
          <div className="border-t border-line p-4">
            <div className="space-y-1 text-xs text-mute">
              <div className="flex justify-between">
                <span>{t('Taxable value')}</span>
                <span className="num">{rupees(tax.taxable)}</span>
              </div>
              <div className="flex justify-between">
                <span>
                  CGST {canteen.gst / 2}% + SGST {canteen.gst / 2}%
                </span>
                <span className="num">{rupees(tax.tax)}</span>
              </div>
            </div>
            <div className="mt-2 flex items-end justify-between">
              <span className="text-sm font-semibold">
                {t('Total')} <span className="text-mute">· {t(items === 1 ? '{n} item' : '{n} items', { n: items })}</span>
              </span>
              <span className="num text-2xl font-extrabold">{rupees(total)}</span>
            </div>
            {blocked && <p className="mt-2 text-xs font-semibold text-chili">{t('{name} is not available in that quantity.', { name: blocked.dish.name })}</p>}
            <div className="mt-3 grid grid-cols-4 gap-1.5">
              {PAY_OPTIONS.map((p) => {
                const disabled = !cart.length || !!blocked || (p.employeeOnly && customer?.kind !== 'employee')
                return (
                  <button
                    key={p.key}
                    disabled={disabled}
                    onClick={() => {
                      setError(null)
                      setPaying(p.key)
                    }}
                    title={p.employeeOnly && customer?.kind !== 'employee' ? t('Pick an employee first') : undefined}
                    className="flex flex-col items-center gap-1 rounded-xl border border-line bg-card py-2.5 text-[11px] font-semibold text-ink-2 transition hover:border-leaf hover:bg-leaf-soft hover:text-leaf disabled:opacity-35"
                  >
                    <p.icon size={18} />
                    {t(p.label)}
                  </button>
                )
              })}
            </div>
          </div>
        </aside>
      </div>

      {paying && (
        <PayModal mode={paying} total={total} upiId={canteen.upi} canteen={canteen.name} customer={customer} busy={busy} error={error} onClose={() => setPaying(null)} onConfirm={place} />
      )}
      {showRecent && <RecentOrders onClose={() => setShowRecent(false)} />}
    </div>
  )
}
