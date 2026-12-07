'use client'

import { useActionState, useEffect, useState } from 'react'
import { employeeLoginAction } from '../../actions'

export function EmployeeLoginForm({ demo }: { demo: boolean }) {
  const [state, action, pending] = useActionState(employeeLoginAction, {})
  const [code, setCode] = useState('')
  const [pin, setPin] = useState('')
  // A wrong PIN is cleared so the next attempt starts fresh instead of appending to it.
  useEffect(() => {
    if (state.error) setPin('')
  }, [state])

  return (
    <form action={action} className="mt-8 space-y-5">
      <label className="block">
        <span className="eyebrow text-mute">Employee ID</span>
        <input
          name="code"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/\s/g, ''))}
          autoCapitalize="characters"
          autoComplete="username"
          className="field mt-2 rounded-2xl py-3.5 font-mono text-lg"
          placeholder="E10001"
        />
      </label>
      <label className="block">
        <span className="eyebrow text-mute">Canteen PIN</span>
        <input
          name="pin"
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
          onFocus={(e) => e.target.select()}
          inputMode="numeric"
          type="password"
          autoComplete="current-password"
          className="field mt-2 rounded-2xl py-3.5 font-mono text-lg tracking-[0.4em]"
          placeholder="••••"
        />
      </label>
      {state.error && <p className="rounded-xl bg-chili-soft px-3 py-2 text-sm text-chili">{state.error}</p>}
      <button className="btn btn-primary w-full rounded-2xl py-4 text-base" disabled={pending || !code || pin.length < 4}>
        {pending ? 'Signing in…' : 'Sign in'}
      </button>
      <p className="text-center text-xs leading-relaxed text-mute">
        First time, or forgot your PIN? Ask at the canteen counter. The manager sets a new one in seconds.
      </p>
      {demo && (
        <button
          type="button"
          onClick={() => {
            setCode('E10001')
            setPin('1234')
          }}
          className="w-full rounded-2xl border border-dashed border-saffron/60 bg-saffron-soft/50 py-3 text-sm text-ink-2"
        >
          Demo: <b className="font-mono text-ink">E10001</b> · PIN <b className="font-mono text-ink">1234</b> · tap to fill
        </button>
      )}
    </form>
  )
}
