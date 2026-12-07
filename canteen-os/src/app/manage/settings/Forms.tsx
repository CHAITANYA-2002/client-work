'use client'

import { useActionState, useTransition } from 'react'
import { changePinAction, resetDemoAction, saveSettingsAction } from '../actions'

type Canteen = { name: string; site: string; gst: number; upi: string; gstin: string; fssai: string }

function Note({ state }: { state: { error?: string; ok?: string } }) {
  if (state.error) return <p className="rounded-lg bg-chili-soft px-3 py-2 text-sm text-chili">{state.error}</p>
  if (state.ok) return <p className="rounded-lg bg-leaf-soft px-3 py-2 text-sm text-leaf">{state.ok}</p>
  return null
}

export function CanteenForm({ value }: { value: Canteen }) {
  const [state, action, pending] = useActionState(saveSettingsAction, {})
  return (
    <form action={action} className="mt-4 grid gap-3 sm:grid-cols-2">
      <label>
        <span className="text-xs font-semibold text-mute">Canteen name</span>
        <input name="name" defaultValue={value.name} className="field mt-1" required />
      </label>
      <label>
        <span className="text-xs font-semibold text-mute">Location</span>
        <input name="site" defaultValue={value.site} className="field mt-1" />
      </label>
      <label>
        <span className="text-xs font-semibold text-mute">UPI ID for counter QR</span>
        <input name="upi" defaultValue={value.upi} className="field mt-1 font-mono" required />
      </label>
      <label>
        <span className="text-xs font-semibold text-mute">GST % (inclusive in prices)</span>
        <input name="gst" type="number" step="0.5" min="0" max="28" defaultValue={value.gst} className="field mt-1 num" />
      </label>
      <label>
        <span className="text-xs font-semibold text-mute">GSTIN (printed on bills)</span>
        <input name="gstin" defaultValue={value.gstin} maxLength={15} placeholder="08ABCDE1234F1Z5" className="field mt-1 font-mono uppercase" />
      </label>
      <label>
        <span className="text-xs font-semibold text-mute">FSSAI licence no. (printed on bills)</span>
        <input name="fssai" defaultValue={value.fssai} inputMode="numeric" maxLength={14} placeholder="14 digits" className="field mt-1 font-mono" />
      </label>
      <div className="flex items-end justify-end gap-3 sm:col-span-2">
        <div className="mr-auto">
          <Note state={state} />
        </div>
        <button className="btn btn-primary" disabled={pending}>
          {pending ? 'Saving…' : 'Save'}
        </button>
      </div>
    </form>
  )
}

export function PinForm() {
  const [state, action, pending] = useActionState(changePinAction, {})
  return (
    <form action={action} className="mt-4 flex flex-wrap items-end gap-2">
      <label>
        <span className="text-xs font-semibold text-mute">Screen</span>
        <select name="role" className="field mt-1">
          <option value="cashier">Billing counter</option>
          <option value="kitchen">Kitchen</option>
          <option value="manager">Manager</option>
        </select>
      </label>
      <label>
        <span className="text-xs font-semibold text-mute">New PIN</span>
        <input name="pin" inputMode="numeric" pattern="\d{4,6}" className="field mt-1 w-32 font-mono" required />
      </label>
      <button className="btn btn-dark" disabled={pending}>
        Change PIN
      </button>
      <div className="w-full">
        <Note state={state} />
      </div>
    </form>
  )
}

export function ResetDemo() {
  const [pending, start] = useTransition()
  return (
    <button
      disabled={pending}
      onClick={() => confirm('Rebuild all sample data? Every order, employee and menu change made in the demo is replaced.') && start(() => resetDemoAction())}
      className="btn btn-ghost mt-3"
    >
      {pending ? 'Rebuilding… (about 20 seconds)' : 'Reset demo data'}
    </button>
  )
}
