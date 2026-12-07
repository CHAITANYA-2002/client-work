'use client'

import { useActionState } from 'react'
import { DEPTS } from '@/lib/shifts'
import { saveCustomerAction } from '../actions'

type Value = { id: number; emp_code: string; name: string; dept: string; phone: string; kind: string }

export function CustomerForm({ value }: { value?: Value }) {
  const [state, action, pending] = useActionState(saveCustomerAction, {})
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2">
      {value && <input type="hidden" name="id" value={value.id} />}
      <label>
        <span className="text-xs font-semibold text-mute">Employee ID</span>
        <input name="emp_code" defaultValue={value?.emp_code} className="field mt-1 font-mono uppercase" required />
      </label>
      <label>
        <span className="text-xs font-semibold text-mute">Full name</span>
        <input name="name" defaultValue={value?.name} className="field mt-1" required minLength={2} />
      </label>
      <label>
        <span className="text-xs font-semibold text-mute">Department</span>
        <select name="dept" defaultValue={value?.dept ?? DEPTS[0]} className="field mt-1">
          {[...DEPTS, 'Guest'].map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
      </label>
      <label>
        <span className="text-xs font-semibold text-mute">Phone</span>
        <input name="phone" defaultValue={value?.phone} className="field mt-1" inputMode="tel" />
      </label>
      <label>
        <span className="text-xs font-semibold text-mute">Type</span>
        <select name="kind" defaultValue={value?.kind ?? 'employee'} className="field mt-1">
          <option value="employee">Employee (wallet + app)</option>
          <option value="guest">Guest / visitor account</option>
        </select>
      </label>
      <label>
        <span className="text-xs font-semibold text-mute">{value ? 'New app PIN (leave empty to keep)' : 'App PIN (4 digits)'}</span>
        <input name="pin" inputMode="numeric" maxLength={4} pattern="\d{4}" className="field mt-1 font-mono" placeholder="••••" />
      </label>
      <div className="flex items-end justify-end gap-2 sm:col-span-2">
        {state.error && <p className="mr-auto rounded-lg bg-chili-soft px-3 py-2 text-sm text-chili">{state.error}</p>}
        {state.ok && <p className="mr-auto rounded-lg bg-leaf-soft px-3 py-2 text-sm text-leaf">{state.ok}</p>}
        <button className="btn btn-primary" disabled={pending}>
          {pending ? 'Saving…' : value ? 'Save changes' : 'Create account'}
        </button>
      </div>
    </form>
  )
}
