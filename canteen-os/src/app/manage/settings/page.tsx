import { DEMO_MODE } from '@/lib/db'
import { getCanteen } from '@/lib/store'
import { CanteenForm, PinForm, ResetDemo } from './Forms'

export const metadata = { title: 'Settings' }

export default async function SettingsPage() {
  const canteen = await getCanteen()
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="text-2xl font-extrabold tracking-tight">Settings</h1>
      <section className="card p-5">
        <h2 className="font-bold">Brand & tax</h2>
        <p className="text-xs text-mute">Shared by every outlet. Each outlet&apos;s own name, address, UPI and FSSAI are on the Outlets page.</p>
        <CanteenForm value={canteen} />
      </section>
      <section className="card p-5">
        <h2 className="font-bold">Owner PIN</h2>
        <p className="text-xs text-mute">Opens every outlet and these manager screens. Counter and kitchen PINs are set per outlet. Changing it signs everyone out.</p>
        <PinForm />
      </section>
      {DEMO_MODE && (
        <section className="card border-saffron/40 p-5">
          <h2 className="font-bold">Demo data</h2>
          <p className="mt-1 text-sm text-mute">Rebuild the sample canteen: fresh menu, 170 employees and two months of orders. Use it after a client walkthrough.</p>
          <ResetDemo />
        </section>
      )}
    </div>
  )
}
