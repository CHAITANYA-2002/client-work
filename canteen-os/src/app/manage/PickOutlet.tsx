import { MapPin } from 'lucide-react'
import { listOutlets } from '@/lib/outlets'
import { ScopeButton } from './OutletSwitch'

/** Shown on pages that edit one outlet (menu, grocery) while "All outlets" is selected. */
export async function PickOutlet({ what }: { what: string }) {
  const outlets = await listOutlets()
  return (
    <div className="mx-auto mt-10 max-w-lg text-center">
      <MapPin size={32} className="mx-auto text-mute" />
      <h1 className="mt-3 text-xl font-extrabold">Pick an outlet</h1>
      <p className="mt-1 text-sm text-mute">Each outlet has its own {what}. Choose which one to open.</p>
      <div className="mt-5 grid gap-2 sm:grid-cols-2">
        {outlets.map((o) => (
          <ScopeButton key={o.id} value={o.id} className="card px-4 py-3 text-left hover:border-ink/30">
            <span className="block font-semibold">{o.name}</span>
            {o.site && <span className="text-xs text-mute">{o.site}</span>}
          </ScopeButton>
        ))}
      </div>
    </div>
  )
}
