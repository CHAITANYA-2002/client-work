'use client'

import { MapPin } from 'lucide-react'

export type OutletOption = { id: number; name: string; site: string }

/** "Which canteen is this?" on the staff and kiosk sign-in screens. Hidden when there is only one. */
export function OutletPicker({ outlets, value, onChange }: { outlets: OutletOption[]; value: number; onChange: (id: number) => void }) {
  if (outlets.length < 2) return <input type="hidden" name="outlet" value={value} />
  return (
    <label className="block">
      <span className="flex items-center gap-1 text-xs font-semibold text-mute">
        <MapPin size={12} /> Outlet
      </span>
      <select name="outlet" value={value} onChange={(e) => onChange(Number(e.target.value))} className="field mt-1">
        {outlets.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
            {o.site ? ` · ${o.site}` : ''}
          </option>
        ))}
      </select>
    </label>
  )
}
