'use client'

import { useState } from 'react'
import { postJson } from '@/lib/client'
import { PinPad } from './PinPad'

/** Staff-only: closes the kiosk on this tablet. Opened by tapping the logo five times. */
export function ExitKiosk({ onClose }: { onClose: () => void }) {
  const [pin, setPin] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function exit() {
    setBusy(true)
    setError(null)
    try {
      await postJson('/api/kiosk/lock', { pin })
      window.location.href = '/kiosk'
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Wrong PIN.')
      setPin('')
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-night/70 p-6" onClick={onClose}>
      <div className="card w-full max-w-sm p-7" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-2xl font-semibold">Close kiosk</h2>
        <p className="mt-1 text-sm text-mute">Staff only. Enter the counter or manager PIN.</p>
        <PinPad value={pin} onChange={setPin} />
        {error && <p className="mt-3 rounded-xl bg-chili-soft px-3 py-2 text-sm text-chili">{error}</p>}
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button onClick={onClose} className="btn btn-ghost rounded-2xl py-3.5">
            Cancel
          </button>
          <button onClick={exit} disabled={busy || pin.length < 4} className="btn btn-primary rounded-2xl py-3.5">
            Close kiosk
          </button>
        </div>
      </div>
    </div>
  )
}
