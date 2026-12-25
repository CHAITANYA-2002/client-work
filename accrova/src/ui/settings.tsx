import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { money as format, shortMoney as formatShort } from '../lib/format'
import type { Currency } from '../lib/types'
import { useBook } from '../store'

export const ACCENTS = ['indigo', 'teal', 'blue', 'rose', 'amber'] as const
export type Accent = (typeof ACCENTS)[number]

export interface Settings {
  theme: 'light' | 'dark'
  accent: Accent
  display: Currency
  rate: number // rupees for one dollar
}

const KEY = 'accrova.settings'

function load(): Settings {
  const first: Settings = {
    theme: window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light', accent: 'indigo', display: 'INR', rate: 85,
  }
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>
    return {
      theme: saved.theme === 'light' || saved.theme === 'dark' ? saved.theme : first.theme,
      accent: ACCENTS.find((a) => a === saved.accent) ?? first.accent,
      display: saved.display === 'USD' ? 'USD' : 'INR',
      rate: typeof saved.rate === 'number' && saved.rate > 0 && Number.isFinite(saved.rate) ? saved.rate : first.rate,
    }
  } catch {
    return first
  }
}

const Context = createContext<{ settings: Settings; change: (next: Partial<Settings>) => void } | null>(null)

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState(load)
  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme
    document.documentElement.dataset.accent = settings.accent
    try {
      localStorage.setItem(KEY, JSON.stringify(settings))
    } catch {
      // The choice then lasts until the page closes.
    }
  }, [settings])
  const change = useCallback((next: Partial<Settings>) => setSettings((now) => ({ ...now, ...next })), [])
  const value = useMemo(() => ({ settings, change }), [settings, change])
  return <Context.Provider value={value}>{children}</Context.Provider>
}

export function useSettings() {
  const value = useContext(Context)
  if (!value) throw new Error('useSettings must be used inside SettingsProvider')
  return value
}

/** Converts between rupees and dollars at the rate in Settings. The stored figures never change. */
export function convert(value: number, from: Currency, to: Currency, rate: number): number {
  if (from === to) return value
  const next = to === 'USD' ? value / rate : value * rate
  return Math.abs(next) >= 100 ? Math.round(next) : Math.round(next * 100) / 100
}

export function useMoney() {
  const { book } = useBook()
  const { settings } = useSettings()
  return useMemo(() => {
    const to = (value: number) => convert(value, book.currency, settings.display, settings.rate)
    return {
      money: (value: number) => format(to(value), settings.display),
      amount: to,
      code: settings.display,
      shortMoney: (value: number) => formatShort(to(value), settings.display),
    }
  }, [book.currency, settings.display, settings.rate])
}
