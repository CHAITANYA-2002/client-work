'use client'

import { Delete } from 'lucide-react'

/** Big on-screen number pad: no keyboard pops up over the kiosk. */
export function PinPad({ value, onChange, length = 6, dark = false }: { value: string; onChange: (v: string) => void; length?: number; dark?: boolean }) {
  const key = dark ? 'bg-white/10 text-white active:bg-white/20' : 'bg-line-2 text-ink active:bg-line'
  return (
    <div className="mt-5">
      <div className="flex justify-center gap-3" aria-live="polite" aria-label={`${value.length} digits entered`}>
        {Array.from({ length: Math.max(4, value.length) }).map((_, i) => (
          <span key={i} className={`h-3.5 w-3.5 rounded-full border-2 ${i < value.length ? 'border-saffron bg-saffron' : dark ? 'border-white/30' : 'border-line'}`} />
        ))}
      </div>
      <div className="mt-5 grid grid-cols-3 gap-2.5">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'].map((k) =>
          k === '' ? (
            <span key="blank" />
          ) : (
            <button
              key={k}
              type="button"
              onClick={() => onChange(k === 'del' ? value.slice(0, -1) : (value + k).slice(0, length))}
              className={`grid h-16 place-items-center rounded-2xl text-2xl font-semibold ${key}`}
              aria-label={k === 'del' ? 'Delete' : k}
            >
              {k === 'del' ? <Delete size={22} /> : k}
            </button>
          ),
        )}
      </div>
    </div>
  )
}
