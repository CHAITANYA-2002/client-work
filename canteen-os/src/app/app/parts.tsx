'use client'

import { useState } from 'react'
import { Check, ChefHat, ConciergeBell, ReceiptText, RotateCcw, Star } from 'lucide-react'
import { useT } from '@/components/Lang'
import { clock, postJson, rupees } from '@/lib/client'

export type MyOrder = {
  id: number
  token: number
  status: string
  day: string
  created_at: string
  ready_at: string | null
  total: number
  payment_mode: string
  rating: number | null
  live: boolean
  outlet?: string
  items: { dish_id: number; name: string; qty: number }[]
}

const STEPS = [
  { key: 'new', label: 'Received', Icon: ReceiptText },
  { key: 'preparing', label: 'Cooking', Icon: ChefHat },
  { key: 'ready', label: 'Ready', Icon: ConciergeBell },
]

const STATUS: Record<string, string> = {
  new: 'Received',
  preparing: 'Cooking',
  ready: 'Ready to collect',
  collected: 'Collected',
  cancelled: 'Cancelled',
}

export function LiveOrder({ order, onChanged }: { order: MyOrder; onChanged: () => void }) {
  const { t } = useT()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const at = STEPS.findIndex((s) => s.key === order.status)
  const ready = order.status === 'ready'
  const counter = order.payment_mode === 'counter'

  async function cancel() {
    if (!confirm(`${t('Cancel order #{token}?', { token: order.token })}${order.payment_mode === 'wallet' ? ` ${t('The money goes back to your wallet.')}` : ''}`)) return
    setBusy(true)
    setError(null)
    try {
      await postJson(`/api/app/orders/${order.id}`, {}, 'DELETE')
      onChanged()
    } catch (e) {
      setError(e instanceof Error ? e.message : t('Could not cancel.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={`pop-in relative overflow-hidden rounded-[28px] p-5 text-[#fffdf8] ${ready ? 'bg-leaf' : 'bg-night'}`}>
      <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full border border-saffron/25" />
      <div className="flex items-start justify-between">
        <div>
          <div className="eyebrow text-saffron">{ready ? t('Ready · please collect') : t('Your token')}</div>
          {order.outlet && <div className="mt-0.5 text-xs text-white/60">{order.outlet}</div>}
          <div className="font-display mt-1 text-[56px] font-semibold leading-none text-saffron">#{order.token}</div>
        </div>
        <span className={`grid h-14 w-14 place-items-center rounded-full ${ready ? 'pulse-ring bg-saffron text-night' : 'border border-saffron/40 text-saffron'}`}>
          {ready ? <ConciergeBell size={24} /> : <ChefHat size={24} />}
        </span>
      </div>
      <p className="mt-3 line-clamp-2 text-sm text-white/75">{order.items.map((i) => `${i.qty} × ${i.name}`).join(' · ')}</p>
      {/* Live tracker: each step lights up as the kitchen moves the order; the current one glows. */}
      <div className="mt-5 flex items-start">
        {STEPS.map((s, i) => {
          const doneStep = i < at || (ready && i === at)
          const current = i === at && !ready
          return (
            <div key={s.key} className="flex flex-1 items-start last:flex-none">
              <div className="flex w-16 flex-col items-center gap-1.5">
                <span
                  className={`grid h-11 w-11 place-items-center rounded-full transition-all duration-500 ${
                    doneStep ? 'bg-saffron text-night' : current ? 'step-glow scale-110 bg-saffron text-night' : 'bg-white/10 text-white/35'
                  }`}
                >
                  {doneStep && i < at ? <Check size={20} strokeWidth={3} /> : <s.Icon size={20} className={current && s.key === 'preparing' ? 'animate-bounce' : ''} />}
                </span>
                <span className={`text-[11px] font-semibold ${i <= at ? 'text-white' : 'text-white/40'}`}>{t(s.label)}</span>
              </div>
              {i < STEPS.length - 1 && (
                <div className="mt-5 h-1.5 flex-1 overflow-hidden rounded-full bg-white/15">
                  <div className={`h-full rounded-full transition-all duration-700 ${i < at ? 'w-full bg-saffron' : i === at ? 'track-live w-1/2' : 'w-0'}`} />
                </div>
              )}
            </div>
          )
        })}
      </div>
      <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3 text-xs text-white/70">
        <span>
          {ready ? t('Show this token at the pickup counter') : t('We will buzz your phone when it is ready')}
          {counter && (
            <>
              {' · '}
              <b className="num text-white">{t('Pay {amount} at pickup', { amount: rupees(order.total) })}</b>
            </>
          )}
        </span>
        {order.status === 'new' && (
          <button onClick={cancel} disabled={busy} className="ml-3 shrink-0 font-semibold text-white underline underline-offset-2 disabled:opacity-50">
            {busy ? t('Cancelling…') : t('Cancel')}
          </button>
        )}
      </div>
      {error && <p className="mt-2 rounded-lg bg-white/10 px-3 py-2 text-xs">{error}</p>}
    </div>
  )
}

export function OrderHistory({ orders, onRated, onReorder }: { orders: MyOrder[]; onRated: () => void; onReorder: (o: MyOrder) => void }) {
  const { t } = useT()
  const past = orders.filter((o) => !o.live)
  return (
    <ul className="space-y-3">
      {past.length === 0 && (
        <li className="py-16 text-center">
          <div className="font-display text-xl">{t('No past orders yet')}</div>
          <p className="mt-1 text-sm text-mute">{t('Your orders and receipts will appear here.')}</p>
        </li>
      )}
      {past.map((o) => (
        <li key={o.id} className="card p-4">
          <div className="flex items-center gap-2">
            <span className="font-display text-lg font-semibold">#{o.token}</span>
            <span className="text-xs text-mute">
              {o.day} · {clock(o.created_at)}
            </span>
            <span className="num ml-auto font-semibold">{rupees(o.total)}</span>
          </div>
          <p className="mt-1 text-sm text-ink-2">{o.items.map((i) => `${i.qty} × ${i.name}`).join(', ')}</p>
          <div className="mt-3 flex items-center justify-between text-xs">
            <span className={o.status === 'cancelled' ? 'font-semibold text-chili' : 'text-mute'}>
              {['new', 'preparing', 'ready'].includes(o.status) ? t('Not collected') : t(STATUS[o.status] ?? o.status)} · {o.payment_mode === 'counter' ? t('paid at pickup') : o.payment_mode === 'wallet' ? t('wallet') : o.payment_mode.toUpperCase()}
            </span>
            {o.status === 'collected' && <Stars order={o} onRated={onRated} />}
          </div>
          {o.status !== 'cancelled' && (
            <button onClick={() => onReorder(o)} className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-leaf/30 py-2 text-sm font-semibold text-leaf">
              <RotateCcw size={14} /> {t('Order again')}
            </button>
          )}
        </li>
      ))}
    </ul>
  )
}

function Stars({ order, onRated }: { order: MyOrder; onRated: () => void }) {
  const { t } = useT()
  const [value, setValue] = useState(order.rating ?? 0)
  const [saved, setSaved] = useState(false)
  async function rate(n: number) {
    setValue(n)
    await postJson('/api/app/rate', { orderId: order.id, stars: n })
    setSaved(true)
    onRated()
  }
  return (
    <span className="flex items-center gap-0.5">
      {saved ? <Check size={14} className="mr-1 text-leaf" /> : !value && <span className="mr-1 text-mute">{t('Rate')}</span>}
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} onClick={() => rate(n)} aria-label={`${n} stars`} className="p-0.5">
          <Star size={18} className={n <= value ? 'fill-saffron text-saffron' : 'text-line'} />
        </button>
      ))}
    </span>
  )
}

export function Placed({ token, minutes, counter, total, onDone }: { token: number; minutes: number; counter: boolean; total: number; onDone: () => void }) {
  const { t } = useT()
  return (
    <div className="fixed inset-0 z-50 mx-auto flex max-w-md flex-col items-center justify-center bg-leaf-2 px-8 text-center text-[#fffdf8]">
      <span className="pop-in grid h-20 w-20 place-items-center rounded-full border border-saffron/50 text-saffron">
        <Check size={38} strokeWidth={2.5} />
      </span>
      <div className="eyebrow mt-8 text-saffron">{t('Order received')}</div>
      <div className="font-display mt-2 text-[84px] font-semibold leading-none text-saffron">#{token}</div>
      <p className="font-display mt-4 text-2xl">{t('Your token number')}</p>
      <p className="mt-3 max-w-xs text-sm leading-relaxed text-white/75">
        {t('The kitchen has it. It should be ready in about {n} minutes and your phone will buzz.', { n: minutes })}{' '}
        {counter ? t('Pay {amount} by UPI or cash when you collect.', { amount: rupees(total) }) : t('Paid from your wallet.')}
      </p>
      <button onClick={onDone} className="mt-10 w-full rounded-2xl bg-saffron py-4 font-bold text-night">
        {t('Track my order')}
      </button>
    </div>
  )
}
