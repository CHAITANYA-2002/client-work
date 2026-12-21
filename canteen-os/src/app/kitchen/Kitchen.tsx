'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { AlarmClock, Bell, BellOff, BellRing, Check, CircleCheckBig, Clock, Flame, LayoutDashboard, ListChecks, LogOut, RotateCcw, Smartphone, Store, TabletSmartphone, Volume2 } from 'lucide-react'
import { LangToggle, useT } from '@/components/Lang'
import { Logo } from '@/components/Logo'
import { ShiftClock } from '@/components/ShiftClock'
import type { MenuDish } from '@/components/types'
import { chime, minutesSince, postJson, usePoll } from '@/lib/client'
import { photoFor } from '@/lib/dish-photos'
import { orderAnnouncement, speak } from '@/lib/fx'
import { STATIONS } from '@/lib/shifts'
import { staffLogoutAction } from '../actions'
import { Availability } from './Availability'

type Ticket = {
  id: number
  token: number
  status: string
  channel: string
  created_at: string
  note: string
  customer: string | null
  items: { id: number; name: string; qty: number; station: string; done: boolean }[]
}
type Data = { tickets: Ticket[]; dishes: MenuDish[]; served: { dish_id: number; qty: number; usual: number }[]; now: string }

/** A ticket older than this blinks red so it is not forgotten. */
const LATE_MIN = 8

export function Kitchen({ role, outletName }: { role: string; outletName: string }) {
  const { t } = useT()
  // Cooks hear orders in Hindi whatever language the screen is in.
  const voiceLang = 'hi' as const
  const { data, refresh, error } = usePoll<Data>('/api/kds', 3000)
  const [soundBlocked, setSoundBlocked] = useState(false)
  const [station, setStation] = useState('all')
  const [sound, setSound] = useState(true)
  const [showStock, setShowStock] = useState(false)
  const [, setTick] = useState(0)
  const seen = useRef<Set<number> | null>(null)

  // Browsers stay silent until someone taps the page once; ask for that tap so alerts can be heard.
  useEffect(() => {
    const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation
    if (!ua || ua.hasBeenActive) return
    setSoundBlocked(true)
    const unlock = () => {
      setSoundBlocked(false)
      speak(' ', voiceLang)
    }
    window.addEventListener('pointerdown', unlock, { once: true })
    return () => window.removeEventListener('pointerdown', unlock)
  }, [voiceLang])

  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 20_000)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    if (!data) return
    const ids = new Set(data.tickets.map((t) => t.id))
    if (seen.current && sound) {
      const fresh = data.tickets.filter((tk) => !seen.current!.has(tk.id))
      if (fresh.length) chime()
      // Read each new order aloud, so the cook does not have to read the screen.
      for (const tk of fresh) speak(orderAnnouncement(tk.token, tk.items, voiceLang), voiceLang)
    }
    seen.current = ids
  }, [data, sound])

  const visible = useMemo(() => {
    const list = data?.tickets ?? []
    return station === 'all' ? list : list.filter((t) => t.items.some((i) => i.station === station))
  }, [data, station])
  const cooking = visible.filter((t) => t.status !== 'ready')
  const ready = visible.filter((t) => t.status === 'ready')
  const soldOut = data?.dishes.filter((d) => !d.available).length ?? 0

  async function act(id: number, action: string, itemId?: number) {
    try {
      await postJson(`/api/orders/${id}`, { action, itemId })
    } finally {
      refresh()
    }
  }

  if (error === 'signed-out') {
    if (typeof window !== 'undefined') window.location.href = '/login?next=/kitchen&role=kitchen'
    return null
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-night text-white">
      <header className="flex flex-wrap items-center gap-3 border-b border-white/10 px-4 py-2.5">
        <Logo dark sub={`${t('Kitchen display')} · ${outletName}`} />
        <div className="ml-2 hidden md:block">
          <ShiftClock dark />
        </div>
        <div className="ml-auto flex items-center gap-1.5">
          <span className="mr-2 hidden text-sm text-white/60 sm:inline">
            <b className="text-white">{cooking.length}</b> {t('cooking')} · <b className="text-leaf">{ready.length}</b> {t('ready')}
          </span>
          <button onClick={() => setShowStock(true)} className="btn bg-white/10 px-3 py-2 text-white hover:bg-white/15">
            <ListChecks size={16} /> {t('Availability')}
            {soldOut > 0 && <span className="chip bg-chili px-1.5 py-0 text-white">{t('{n} off', { n: soldOut })}</span>}
          </button>
          <button onClick={() => setSound((s) => !s)} className="btn bg-white/10 px-2.5 py-2 text-white hover:bg-white/15" aria-label={t('Toggle sound')}>
            {sound ? <Bell size={16} /> : <BellOff size={16} />}
          </button>
          {role === 'manager' && (
            <Link href="/manage" className="btn bg-white/10 px-2.5 py-2 text-white hover:bg-white/15" aria-label={t('Manager')}>
              <LayoutDashboard size={16} />
            </Link>
          )}
          <LangToggle dark />
          <form action={staffLogoutAction}>
            <button className="btn bg-white/10 px-2.5 py-2 text-white hover:bg-white/15" aria-label={t('Sign out')}>
              <LogOut size={16} />
            </button>
          </form>
        </div>
      </header>

      <nav className="flex gap-1.5 overflow-x-auto border-b border-white/10 px-4 py-2">
        {[{ key: 'all', label: 'All stations' }, ...STATIONS].map((s) => {
          const count = s.key === 'all' ? data?.tickets.filter((t) => t.status !== 'ready').length : data?.tickets.filter((t) => t.status !== 'ready' && t.items.some((i) => i.station === s.key && !i.done)).length
          return (
            <button key={s.key} onClick={() => setStation(s.key)} className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-semibold ${station === s.key ? 'bg-card text-ink' : 'text-white/60 hover:bg-white/10'}`}>
              {t(s.label)}
              {!!count && <span className={`rounded-md px-1.5 text-xs ${station === s.key ? 'bg-ink text-white' : 'bg-white/10'}`}>{count}</span>}
            </button>
          )
        })}
      </nav>

      {soundBlocked && sound && (
        <button className="flex items-center justify-center gap-2 bg-saffron py-3 text-lg font-bold text-ink">
          <Volume2 size={22} /> {t('Tap here to turn on sound')}
        </button>
      )}

      <div className="flex min-h-0 flex-1">
        <main className="flex-1 overflow-auto p-4">
          {!data && <p className="text-white/50">{t('Loading tickets…')}</p>}
          {data && cooking.length === 0 && (
            <div className="grid h-full place-items-center text-center text-white/40">
              <div>
                <CircleCheckBig size={40} className="mx-auto" />
                <p className="mt-3">{t('All caught up. New KOTs appear here instantly.')}</p>
              </div>
            </div>
          )}
          <div className="columns-1 gap-4 sm:columns-2 xl:columns-3 2xl:columns-4">
            {cooking.map((tk) => {
              const age = minutesSince(tk.created_at)
              const isNew = tk.status === 'new'
              return (
                <article key={tk.id} className={`pop-in mb-4 break-inside-avoid overflow-hidden rounded-2xl bg-night-2 ring-1 ring-white/10 ${age >= LATE_MIN ? 'late-blink' : ''}`}>
                  {/* Colour says the state at a glance: red = new, yellow = cooking. */}
                  <div className={`flex items-center gap-3 px-4 py-3 ${isNew ? 'bg-chili text-white' : 'bg-saffron text-ink'}`}>
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-black/15">{isNew ? <BellRing size={22} /> : <Flame size={22} />}</span>
                    <span className="font-mono text-4xl font-extrabold leading-none">{tk.token}</span>
                    <span className="flex items-center gap-1 text-xs font-semibold opacity-90">
                      {tk.channel === 'app' ? <Smartphone size={14} /> : tk.channel === 'kiosk' ? <TabletSmartphone size={14} /> : <Store size={14} />}
                    </span>
                    <span className={`ml-auto flex items-center gap-1 rounded-full px-2.5 py-1 font-mono text-lg font-bold ${age >= LATE_MIN ? 'bg-white text-chili' : 'bg-black/15'}`}>
                      {age >= LATE_MIN ? <AlarmClock size={16} /> : <Clock size={16} />}
                      {age}m
                    </span>
                  </div>
                  <ul className="space-y-1 px-2 py-2">
                    {tk.items.map((i) => {
                      const other = station !== 'all' && i.station !== station
                      const photo = photoFor(i.name)
                      return (
                        <li key={i.id}>
                          <button onClick={() => act(tk.id, 'item', i.id)} className={`flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left hover:bg-white/5 ${other ? 'opacity-35' : ''} ${i.done ? 'opacity-50' : ''}`}>
                            <span className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-white/10">
                              {photo ? <img src={photo} alt="" className="h-full w-full object-cover" loading="lazy" /> : <span className="grid h-full place-items-center text-2xl">🍽️</span>}
                              {i.done && (
                                <span className="absolute inset-0 grid place-items-center bg-leaf/80">
                                  <Check size={28} strokeWidth={3} />
                                </span>
                              )}
                            </span>
                            <span className="grid h-11 min-w-11 shrink-0 place-items-center rounded-xl bg-saffron px-2 font-mono text-2xl font-extrabold text-ink">×{i.qty}</span>
                            <span className={`text-base font-semibold leading-tight ${i.done ? 'line-through' : ''}`}>{i.name}</span>
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                  {tk.note && <p className="mx-4 mb-2 rounded-lg bg-saffron/15 px-3 py-2 text-base font-semibold text-saffron">“{tk.note}”</p>}
                  <div className="px-3 pb-3">
                    {/* One big button that always does the next step. */}
                    {isNew ? (
                      <button onClick={() => act(tk.id, 'start')} className="btn w-full gap-3! bg-saffron py-5! text-xl! font-extrabold! text-ink hover:brightness-105">
                        <Flame size={28} /> {t('Start cooking')}
                      </button>
                    ) : (
                      <button onClick={() => act(tk.id, 'ready')} className="btn w-full gap-3! bg-leaf py-5! text-xl! font-extrabold! text-white hover:brightness-110">
                        <Check size={28} strokeWidth={3} /> {t('Ready · call token')}
                      </button>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        </main>

        <aside className="hidden w-64 shrink-0 overflow-auto border-l border-white/10 bg-night-2 p-3 lg:block">
          <h2 className="eyebrow px-1 text-saffron/80">{t('Ready for pickup')}</h2>
          {ready.length === 0 && <p className="mt-3 px-1 text-sm text-white/35">{t('Nothing waiting.')}</p>}
          <ul className="mt-2 space-y-2">
            {ready.map((tk) => (
              <li key={tk.id} className="rounded-xl bg-leaf/15 p-3 ring-1 ring-leaf/30">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-3xl font-extrabold text-leaf">{tk.token}</span>
                  <span className="text-xs text-white/50">{tk.customer ?? t('Walk-in')}</span>
                </div>
                <p className="mt-1 line-clamp-2 text-xs text-white/60">{tk.items.map((i) => `${i.qty}× ${i.name}`).join(', ')}</p>
                <div className="mt-2 flex gap-1.5">
                  <button onClick={() => act(tk.id, 'collect')} className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-leaf py-2.5 text-sm font-bold">
                    <Check size={18} strokeWidth={3} /> {t('Handed over')}
                  </button>
                  <button onClick={() => act(tk.id, 'recall')} className="rounded-lg bg-white/10 px-3 py-2.5" aria-label={t('Back to cooking')}>
                    <RotateCcw size={16} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </aside>
      </div>

      {showStock && data && <Availability dishes={data.dishes} served={data.served} onChange={refresh} onClose={() => setShowStock(false)} />}
    </div>
  )
}
