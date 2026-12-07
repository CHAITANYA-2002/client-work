'use client'

import { useActionState, useState, useTransition } from 'react'
import { rechargeAction, setCustomerActiveAction } from '../../actions'

export function RechargeForm({ id }: { id: number }) {
  const [state, action, pending] = useActionState(rechargeAction, {})
  const [amount, setAmount] = useState('')
  return (
    <form action={action} className="mt-3 space-y-3">
      <input type="hidden" name="id" value={id} />
      <div className="flex gap-2">
        {[200, 500, 1000, 2000].map((v) => (
          <button key={v} type="button" onClick={() => setAmount(String(v))} className={`btn flex-1 px-2 py-1.5 text-xs ${amount === String(v) ? 'btn-dark' : 'btn-ghost'}`}>
            ₹{v}
          </button>
        ))}
      </div>
      <div className="flex gap-2">
        <input name="amount" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ''))} inputMode="numeric" placeholder="Amount ₹" className="field num" required />
        <select name="mode" className="field w-28">
          <option>UPI</option>
          <option>Cash</option>
          <option>Card</option>
        </select>
      </div>
      {state.error && <p className="rounded-lg bg-chili-soft px-3 py-2 text-sm text-chili">{state.error}</p>}
      {state.ok && <p className="rounded-lg bg-leaf-soft px-3 py-2 text-sm text-leaf">{state.ok}</p>}
      <button className="btn btn-primary w-full" disabled={pending || !amount}>
        {pending ? 'Adding…' : `Add ${amount ? `₹${amount}` : 'money'}`}
      </button>
    </form>
  )
}

export function ActiveToggle({ id, active }: { id: number; active: boolean }) {
  const [pending, start] = useTransition()
  return (
    <button
      disabled={pending}
      onClick={() => (active ? confirm('Deactivate? They cannot order or sign in until reactivated.') : true) && start(() => setCustomerActiveAction(id, !active))}
      className="btn btn-ghost"
    >
      {active ? 'Deactivate' : 'Reactivate'}
    </button>
  )
}
