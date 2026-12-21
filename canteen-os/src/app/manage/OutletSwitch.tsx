'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronDown, MapPin } from 'lucide-react'
import { chooseScopeAction } from './actions'

type Option = { id: number; name: string }

/** The owner's outlet switcher at the top of the manager screens. */
export function OutletSwitch({ outlets, value }: { outlets: Option[]; value: number | null }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  if (outlets.length < 2) return null
  return (
    <label className={`relative mx-3 mb-2 flex items-center gap-2 rounded-xl border border-line bg-paper px-3 py-2 text-sm font-semibold ${pending ? 'opacity-60' : ''}`}>
      <MapPin size={15} className="shrink-0 text-leaf" />
      <span className="min-w-0 flex-1 truncate">{value ? (outlets.find((o) => o.id === value)?.name ?? 'Outlet') : `All ${outlets.length} outlets`}</span>
      <ChevronDown size={15} className="shrink-0 text-mute" />
      <select
        aria-label="Outlet"
        value={value ?? 'all'}
        onChange={(e) =>
          start(async () => {
            await chooseScopeAction(e.target.value === 'all' ? 'all' : Number(e.target.value))
            router.refresh()
          })
        }
        className="absolute inset-0 cursor-pointer opacity-0"
      >
        <option value="all">All outlets</option>
        {outlets.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </select>
    </label>
  )
}

export function ScopeButton({ value, className, children }: { value: number | 'all'; className?: string; children: React.ReactNode }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  return (
    <button
      disabled={pending}
      onClick={() =>
        start(async () => {
          await chooseScopeAction(value)
          router.refresh()
        })
      }
      className={className}
    >
      {children}
    </button>
  )
}
