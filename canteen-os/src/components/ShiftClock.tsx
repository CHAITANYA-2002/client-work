'use client'

import { useEffect, useState } from 'react'
import { shiftAt } from '@/lib/shifts'

function istMinutes() {
  const now = new Date(Date.now() + 330 * 60_000)
  return now.getUTCHours() * 60 + now.getUTCMinutes()
}

export function useShift() {
  const [minutes, setMinutes] = useState<number | null>(null)
  useEffect(() => {
    setMinutes(istMinutes())
    const t = setInterval(() => setMinutes(istMinutes()), 30_000)
    return () => clearInterval(t)
  }, [])
  return minutes === null ? null : { ...shiftAt(minutes), minutes }
}

export function ShiftClock({ dark = false }: { dark?: boolean }) {
  const shift = useShift()
  if (!shift) return null
  const h = Math.floor(shift.minutes / 60)
  const m = shift.minutes % 60
  const time = `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
  return (
    <span className={`flex items-center gap-2 text-sm ${dark ? 'text-white/80' : 'text-ink-2'}`}>
      <span className="font-mono font-bold">{time}</span>
      <span className={`chip ${dark ? 'bg-white/10 text-white' : 'bg-leaf-soft text-leaf'}`}>{shift.label}</span>
    </span>
  )
}
