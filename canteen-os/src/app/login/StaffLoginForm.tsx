'use client'

import { useActionState, useEffect, useState } from 'react'
import { BarChart3, ChefHat, ReceiptIndianRupee } from 'lucide-react'
import { OutletPicker, type OutletOption } from '@/components/OutletPicker'
import { staffLoginAction } from '../actions'

const ROLES = [
  { key: 'manager', label: 'Owner', icon: BarChart3 },
  { key: 'cashier', label: 'Counter', icon: ReceiptIndianRupee },
  { key: 'kitchen', label: 'Kitchen', icon: ChefHat },
] as const

export type DemoPins = Record<number, { cashier: string; kitchen: string }> & { owner: string }

export function StaffLoginForm({
  next,
  initialRole,
  demo,
  outlets,
  initialOutlet,
}: {
  next: string
  initialRole: string
  demo: DemoPins | null
  outlets: OutletOption[]
  initialOutlet: number
}) {
  const [role, setRole] = useState(initialRole)
  const [outlet, setOutlet] = useState(initialOutlet)
  const [pin, setPin] = useState('')
  const [state, action, pending] = useActionState(staffLoginAction, {})
  const current = ROLES.find((r) => r.key === role)!
  const demoPin = demo ? (role === 'manager' ? demo.owner : demo[outlet]?.[role as 'cashier' | 'kitchen']) : null

  // A wrong PIN is cleared so the next attempt starts fresh instead of appending to it.
  useEffect(() => {
    if (state.error) setPin('')
  }, [state])

  return (
    <form action={action} className="mt-5 space-y-4">
      <input type="hidden" name="role" value={role} />
      <input type="hidden" name="next" value={next} />
      <OutletPicker outlets={outlets} value={outlet} onChange={setOutlet} />
      <div className="grid grid-cols-3 gap-2">
        {ROLES.map((r) => (
          <button
            key={r.key}
            type="button"
            onClick={() => setRole(r.key)}
            className={`flex flex-col items-center gap-1.5 rounded-xl border px-2 py-3 text-xs font-semibold transition ${
              role === r.key ? 'border-leaf bg-leaf-soft text-leaf' : 'border-line bg-card text-ink-2 hover:bg-paper'
            }`}
          >
            <r.icon size={20} />
            {r.label}
          </button>
        ))}
      </div>
      <label className="block">
        <span className="text-xs font-semibold text-mute">PIN</span>
        <input
          name="pin"
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
          onFocus={(e) => e.target.select()}
          inputMode="numeric"
          autoComplete="off"
          autoFocus
          className="field mt-1 text-center font-mono text-2xl tracking-[0.5em]"
          placeholder="••••"
        />
      </label>
      {state.error && <p className="rounded-lg bg-chili-soft px-3 py-2 text-sm text-chili">{state.error}</p>}
      <button className="btn btn-primary w-full py-3" disabled={pending || pin.length < 4}>
        {pending ? 'Signing in…' : 'Sign in'}
      </button>
      {demoPin && (
        <button type="button" onClick={() => setPin(demoPin)} className="w-full text-center text-xs text-mute underline-offset-2 hover:underline">
          Demo PIN for {current.label}: <span className="font-mono font-bold text-ink">{demoPin}</span> (tap to fill)
        </button>
      )}
    </form>
  )
}
