'use client'

import { useActionState, useState } from 'react'
import { Logo } from '@/components/Logo'
import { OutletPicker, type OutletOption } from '@/components/OutletPicker'
import { unlockKioskAction } from '../actions'
import { PinPad } from './PinPad'

export function KioskUnlock({ canteen, outlets, initialOutlet }: { canteen: string; outlets: OutletOption[]; initialOutlet: number }) {
  const [state, action, pending] = useActionState(unlockKioskAction, {})
  const [pin, setPin] = useState('')
  const [outlet, setOutlet] = useState(initialOutlet)
  return (
    <main className="relative grid min-h-screen place-items-center overflow-hidden bg-leaf-2 px-5 py-10">
      <div className="pointer-events-none absolute -left-40 -top-40 h-[520px] w-[520px] rounded-full border border-saffron/20" />
      <form action={action} className="relative w-full max-w-sm">
        <div className="mb-8 flex justify-center">
          <Logo dark sub={canteen} />
        </div>
        <div className="card p-7 shadow-2xl">
          <h1 className="text-2xl font-semibold">Start self-order kiosk</h1>
          <p className="mt-1 text-sm text-mute">Staff only. Enter this outlet's counter PIN (or the owner PIN) once. Customers on this tablet can only order, never open the billing screen.</p>
          <div className="mt-4">
            <OutletPicker outlets={outlets} value={outlet} onChange={setOutlet} />
          </div>
          <input type="hidden" name="pin" value={pin} />
          <PinPad value={pin} onChange={setPin} />
          {state.error && <p className="mt-3 rounded-xl bg-chili-soft px-3 py-2 text-sm text-chili">{state.error}</p>}
          <button className="btn btn-primary mt-4 w-full rounded-2xl py-4 text-base" disabled={pending || pin.length < 4}>
            {pending ? 'Starting…' : 'Start kiosk'}
          </button>
          <p className="mt-3 text-center text-xs text-mute">To close it later, tap the logo five times on the kiosk.</p>
        </div>
      </form>
    </main>
  )
}
