'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { Bell, BellOff, Check, CircleCheckBig, LayoutDashboard, ListChecks, LogOut, RotateCcw, Smartphone, Store, TabletSmartphone } from 'lucide-react'
import { LangToggle, useT } from '@/components/Lang'
import { Logo } from '@/components/Logo'
import { ShiftClock } from '@/components/ShiftClock'
import type { MenuDish } from '@/components/types'
import { chime, minutesSince, postJson, usePoll } from '@/lib/client'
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

function ageTone(min: number) {
  if (min >= 10) return 'bg-chili text-white'
  if (min >= 5) return 'bg-saffron text-ink'
  return 'bg-leaf text-white'
}

export function Kitchen({ role }: { role: string }) {
  const { t } = useT()
  const { data, refresh, error } = usePoll<Data>('/api/kds', 3000)
  const [station, setStation] = useState('all')
  const [sound, setSound] = useState(true)
  const [showStock, setShowStock] = useState(false)
  const [, setTick] = useState(0)
  const seen = useRef<Set<number> | null>(null)

  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 20_000)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    if (!data) return
    const ids = new Set(data.tickets.map((t) => t.id))
    if (seen.current && sound && [...ids].some((id) => !seen.current!.has(id))) chime()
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
        <Logo dark sub={t('Kitchen display')} />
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
              return (
                <article key={tk.id} className="pop-in mb-4 break-inside-avoid overflow-hidden rounded-2xl bg-night-2 ring-1 ring-white/10">
                  <div className={`flex items-center gap-3 px-4 py-2.5 ${ageTone(age)}`}>
                    <span className="font-mono text-2xl font-extrabold">#{tk.token}</span>
                    <span className="flex items-center gap-1 text-xs font-semibold opacity-90">
                      {tk.channel === 'app' ? <Smartphone size={13} /> : tk.channel === 'kiosk' ? <TabletSmartphone size={13} /> : <Store size={13} />}
                      {t(tk.channel === 'app' ? 'App' : tk.channel === 'kiosk' ? 'Kiosk' : 'Counter')}
                    </span>
                    <span className="ml-auto font-mono text-lg font-bold">{age}m</span>
                  </div>
                  <div className="px-4 pt-2 text-xs text-white/45">
                    {tk.customer ?? t('Walk-in')} · {t(tk.status === 'new' ? 'New' : 'Preparing')}
                  </div>
                  <ul className="px-2 py-2">
                    {tk.items.map((i) => {
                      const other = station !== 'all' && i.station !== station
                      return (
                        <li key={i.id}>
                          <button onClick={() => act(tk.id, 'item', i.id)} className={`flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-white/5 ${other ? 'opacity-35' : ''}`}>
                            <span className={`grid h-5 w-5 shrink-0 place-items-center rounded border ${i.done ? 'border-leaf bg-leaf' : 'border-white/30'}`}>{i.done && <Check size={13} />}</span>
                            <span className="font-mono text-lg font-extrabold text-saffron">{i.qty}×</span>
                            <span className={`text-[15px] font-semibold ${i.done ? 'text-white/40 line-through' : ''}`}>{i.name}</span>
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                  {tk.note && <p className="mx-4 mb-2 rounded-lg bg-saffron/15 px-3 py-2 text-sm font-semibold text-saffron">“{tk.note}”</p>}
                  <div className="px-4 pb-4">
                    {tk.status === 'new' ? (
                      <button onClick={() => act(tk.id, 'start')} className="btn w-full bg-white/10 py-3 text-white hover:bg-white/15">
                        {t('Start cooking')}
                      </button>
                    ) : (
                      <button onClick={() => act(tk.id, 'ready')} className="btn btn-primary w-full py-3">
                        <Check size={18} /> {t('Ready · call token')}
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
                  <span className="font-mono text-xl font-extrabold text-leaf">#{tk.token}</span>
                  <span className="text-xs text-white/50">{tk.customer ?? t('Walk-in')}</span>
                </div>
                <p className="mt-1 line-clamp-2 text-xs text-white/60">{tk.items.map((i) => `${i.qty}× ${i.name}`).join(', ')}</p>
                <div className="mt-2 flex gap-1.5">
                  <button onClick={() => act(tk.id, 'collect')} className="flex-1 rounded-lg bg-leaf py-1.5 text-xs font-bold">
                    {t('Handed over')}
                  </button>
                  <button onClick={() => act(tk.id, 'recall')} className="rounded-lg bg-white/10 px-2 py-1.5" aria-label={t('Back to cooking')}>
                    <RotateCcw size={13} />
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
