'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

export async function postJson<T = unknown>(url: string, body: unknown, method = 'POST'): Promise<T> {
  const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? 'Something went wrong.')
  return data as T
}

/** Polls a JSON endpoint; pauses while the tab is hidden. Gives back data, error and a manual refresh. */
export function usePoll<T>(url: string, everyMs: number) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const urlRef = useRef(url)
  urlRef.current = url

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(urlRef.current, { cache: 'no-store' })
      const json = await res.json()
      if (res.status === 401) {
        setError('signed-out')
        return
      }
      if (!res.ok) throw new Error(json.error ?? 'Could not load')
      setData(json as T)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Offline')
    }
  }, [])

  useEffect(() => {
    refresh()
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') refresh()
    }, everyMs)
    return () => clearInterval(timer)
  }, [refresh, everyMs, url])

  return { data, error, refresh }
}

export function rupees(paise: number) {
  const value = paise / 100
  const digits = Number.isInteger(value) ? 0 : 2
  return `₹${value.toLocaleString('en-IN', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`
}

export function minutesSince(iso: string, now = Date.now()) {
  return Math.max(0, Math.floor((now - Date.parse(iso)) / 60_000))
}

export function clock(iso: string) {
  return new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })
}

/** A short two-tone chime made in the browser (no audio files). */
export function chime() {
  try {
    const ctx = new AudioContext()
    ;[880, 1320].forEach((f, i) => {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.frequency.value = f
      g.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.18)
      g.gain.exponentialRampToValueAtTime(0.2, ctx.currentTime + i * 0.18 + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.18 + 0.4)
      o.connect(g).connect(ctx.destination)
      o.start(ctx.currentTime + i * 0.18)
      o.stop(ctx.currentTime + i * 0.18 + 0.45)
    })
  } catch {
    // Audio is a nice-to-have; some browsers block it until the user taps.
  }
}
