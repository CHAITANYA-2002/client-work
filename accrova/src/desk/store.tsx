import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { todayIso } from '../lib/dates'
import { sampleBook } from '../lib/sample'
import type { Profile } from '../lib/types'
import { useBook } from '../store'
import { DESK_KEY, dropDesk, readDesk, writeDesk } from './keys'
import { scoreOf, type Score } from './pipes'
import { deskReducer, type Action } from './reducer'
import { liveProfiles } from './rules'
import { emptyDesk, sampleDesk } from './sample'
import type { Desk, Lead } from './types'

interface DeskState {
  desk: Desk
  act: (action: Action) => void
  nameOf: (id: string | null) => string
  /** Customer profiles, brought up to date with invoices and calls. */
  profiles: Profile[]
  scoreLead: (lead: Lead) => Score
  /** The time to stamp on new work: the day Accrova is showing, at the present hour. */
  now: () => string
  resetDesk: () => void
}

const LISTS = ['users', 'leads', 'invoices', 'threads', 'chats', 'cases', 'tasks', 'activities', 'rules', 'runs'] as const
const Context = createContext<DeskState | null>(null)

function load(source: string): Desk | null {
  try {
    const desk = JSON.parse(readDesk(source) ?? 'null') as Desk | null
    if (!desk || !LISTS.every((name) => Array.isArray(desk[name]) && (desk[name] as unknown[]).every((row) => typeof row === 'object' && row !== null))) return null
    return desk.users.some((user) => user.id === desk.meId) ? desk : null
  } catch {
    return null
  }
}

/** Ids for people and rules are never used twice, so old work is not handed to someone new. */
export const newId = (prefix: string): string => `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

/** Local time as YYYY-MM-DDTHH:MM. */
export function nowIso(now = new Date()): string {
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

export function DeskProvider({ children }: { children: ReactNode }) {
  const { book, today, version, newDay, customers, startAgain } = useBook()
  const { source } = book

  const open = useCallback((): Desk => {
    const saved = load(source)
    if (source === 'own') {
      if (!saved) return emptyDesk(today)
      // A newer CSV may no longer hold everyone, and their invoices would then belong to nobody.
      const names = new Set(customers.map((c) => c.customer))
      return { ...saved, day: today, invoices: saved.invoices.filter((i) => names.has(i.customer)), cases: saved.cases.filter((c) => names.has(c.customer)) }
    }
    return saved && saved.day === today ? saved : sampleDesk(book, today, nowIso())
  }, [source, book, today, customers])

  const [state, setState] = useState(() => ({ source, version, desk: open() }))
  const current = state.source === source && state.version === version && (state.desk.day === today || source === 'own')

  useEffect(() => {
    if (!current) setState({ source, version, desk: open() })
  }, [current, source, version, open])

  useEffect(() => {
    // Work done in another tab shows up here, instead of being overwritten.
    const onStorage = (event: StorageEvent) => {
      if (event.key === `${DESK_KEY}.${source}`) setState((now) => ({ ...now, desk: open() }))
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [source, open])

  const act = useCallback((action: Action) => {
    setState((now) => {
      const desk = deskReducer(now.desk, action)
      if (desk !== now.desk) writeDesk(now.source, JSON.stringify(desk))
      return { ...now, desk }
    })
  }, [])

  const resetDesk = useCallback(() => {
    dropDesk(source)
    if (source === 'own') return setState((now) => ({ ...now, desk: emptyDesk(today) }))
    const day = todayIso()
    setState((now) => ({ ...now, desk: sampleDesk(sampleBook(day), day, nowIso()) }))
    startAgain()
    newDay()
  }, [source, today, startAgain, newDay])

  const typical = useMemo(() => {
    const paying = customers.filter((c) => c.monthly > 0)
    return paying.length > 0 ? paying.reduce((sum, c) => sum + c.monthly, 0) / paying.length : 0
  }, [customers])
  const profiles = useMemo(() => liveProfiles(book.profiles, state.desk, today), [book.profiles, state.desk, today])

  const value = useMemo<DeskState>(() => ({
    desk: state.desk,
    act,
    nameOf: (id) => (id === null || id === '' ? 'Nobody' : (state.desk.users.find((user) => user.id === id)?.name ?? 'Former teammate')),
    profiles,
    scoreLead: (lead) => scoreOf(lead, today, typical),
    now: () => `${today}${nowIso().slice(10)}`,
    resetDesk,
  }), [state.desk, act, profiles, today, typical, resetDesk])
  return <Context.Provider value={value}>{children}</Context.Provider>
}

export function useDesk(): DeskState {
  const value = useContext(Context)
  if (!value) throw new Error('useDesk must be used inside DeskProvider')
  return value
}
