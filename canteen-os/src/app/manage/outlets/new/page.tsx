import { listOutlets } from '@/lib/outlets'
import { OutletForm } from '../OutletForm'

export const metadata = { title: 'New outlet' }

export default async function NewOutletPage() {
  const outlets = await listOutlets()
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-2xl font-extrabold tracking-tight">New outlet</h1>
      <p className="mt-1 text-sm text-mute">Employees and their wallet work at every outlet straight away. The menu, tokens, kitchen and grocery stock are this outlet&apos;s own.</p>
      <div className="mt-5">
        <OutletForm others={outlets.map((o) => ({ id: o.id, name: o.name }))} />
      </div>
    </div>
  )
}
