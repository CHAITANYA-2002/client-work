'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { saveOutletAction } from './actions'

type Outlet = { id: number; name: string; site: string; upi: string; fssai: string; active: boolean }

/** Add or edit an outlet. A new one can start with a copy of another outlet's menu and grocery list. */
export function OutletForm({ outlet, others }: { outlet?: Outlet; others: { id: number; name: string }[] }) {
  const router = useRouter()
  const [f, setF] = useState({
    name: outlet?.name ?? '',
    site: outlet?.site ?? '',
    upi: outlet?.upi ?? '',
    fssai: outlet?.fssai ?? '',
    active: outlet?.active ?? true,
    cashierPin: '',
    kitchenPin: '',
    copyMenuFrom: others[0]?.id ?? 0,
    copyStockFrom: others[0]?.id ?? 0,
  })
  const [msg, setMsg] = useState<{ error?: string; ok?: string }>({})
  const [pending, start] = useTransition()
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }))
  const pin = (v: string) => v.replace(/\D/g, '').slice(0, 6)

  function save() {
    setMsg({})
    start(async () => {
      const res = await saveOutletAction({
        id: outlet?.id,
        name: f.name,
        site: f.site,
        upi: f.upi,
        fssai: f.fssai,
        active: f.active,
        cashierPin: f.cashierPin,
        kitchenPin: f.kitchenPin,
        copyMenuFrom: outlet ? null : f.copyMenuFrom || null,
        copyStockFrom: outlet ? null : f.copyStockFrom || null,
      })
      if (res.error) return setMsg({ error: res.error })
      if (!outlet) return router.push('/manage/outlets?added=1')
      setMsg({ ok: res.ok })
      set({ cashierPin: '', kitchenPin: '' })
      router.refresh()
    })
  }

  return (
    <div className="card p-5">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-semibold">
          Outlet name
          <input value={f.name} onChange={(e) => set({ name: e.target.value })} maxLength={50} placeholder="e.g. Tower D Café" className="field mt-1" />
        </label>
        <label className="text-sm font-semibold">
          Where
          <input value={f.site} onChange={(e) => set({ site: e.target.value })} maxLength={80} placeholder="e.g. Tower D · 3rd floor" className="field mt-1" />
        </label>
        <label className="text-sm font-semibold">
          UPI ID for this counter <span className="font-normal text-mute">(blank = main one)</span>
          <input value={f.upi} onChange={(e) => set({ upi: e.target.value.trim() })} maxLength={60} placeholder="name@bank" className="field mt-1 font-mono" />
        </label>
        <label className="text-sm font-semibold">
          FSSAI licence <span className="font-normal text-mute">(blank = main one)</span>
          <input value={f.fssai} onChange={(e) => set({ fssai: e.target.value.replace(/\D/g, '').slice(0, 14) })} inputMode="numeric" placeholder="14 digits" className="field mt-1 font-mono" />
        </label>
        <label className="text-sm font-semibold">
          Counter PIN {outlet && <span className="font-normal text-mute">(blank = keep)</span>}
          <input value={f.cashierPin} onChange={(e) => set({ cashierPin: pin(e.target.value) })} inputMode="numeric" placeholder="4–6 digits" className="field mt-1 font-mono" />
        </label>
        <label className="text-sm font-semibold">
          Kitchen PIN {outlet && <span className="font-normal text-mute">(blank = keep)</span>}
          <input value={f.kitchenPin} onChange={(e) => set({ kitchenPin: pin(e.target.value) })} inputMode="numeric" placeholder="4–6 digits" className="field mt-1 font-mono" />
        </label>
        {!outlet && others.length > 0 && (
          <>
            <label className="text-sm font-semibold">
              Start the menu from
              <select value={f.copyMenuFrom} onChange={(e) => set({ copyMenuFrom: Number(e.target.value) })} className="field mt-1">
                <option value={0}>An empty menu</option>
                {others.map((o) => (
                  <option key={o.id} value={o.id}>
                    A copy of {o.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm font-semibold">
              Start the grocery list from
              <select value={f.copyStockFrom} onChange={(e) => set({ copyStockFrom: Number(e.target.value) })} className="field mt-1">
                <option value={0}>An empty list</option>
                {others.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}&apos;s items (empty shelves)
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        {outlet && (
          <label className="flex items-center gap-2 text-sm font-semibold sm:col-span-2">
            <input type="checkbox" checked={f.active} onChange={(e) => set({ active: e.target.checked })} /> Open (untick to close an outlet; its history stays in reports)
          </label>
        )}
      </div>
      {msg.error && <p className="mt-3 rounded-lg bg-chili-soft px-3 py-2 text-sm text-chili">{msg.error}</p>}
      {msg.ok && <p className="mt-3 rounded-lg bg-leaf-soft px-3 py-2 text-sm text-leaf">{msg.ok}</p>}
      <button onClick={save} disabled={pending || f.name.trim().length < 2} className="btn btn-primary mt-4">
        {pending ? 'Saving…' : outlet ? 'Save outlet' : 'Add outlet'}
      </button>
    </div>
  )
}
