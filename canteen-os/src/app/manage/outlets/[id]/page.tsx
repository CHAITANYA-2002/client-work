import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getOutlet, listOutlets } from '@/lib/outlets'
import { OutletForm } from '../OutletForm'

export const metadata = { title: 'Outlet' }

export default async function OutletPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id)
  const outlet = Number.isInteger(id) && id > 0 ? await getOutlet(id) : null
  if (!outlet) notFound()
  const others = (await listOutlets()).filter((o) => o.id !== id)
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-2xl font-extrabold tracking-tight">{outlet.name}</h1>
      <p className="mt-1 text-sm text-mute">
        Screens for this outlet: <Link href={`/tv?outlet=${outlet.id}`} target="_blank" className="font-semibold text-leaf">token TV</Link>. The counter, kitchen and kiosk open with this outlet&apos;s PINs.
      </p>
      <div className="mt-5">
        <OutletForm outlet={outlet} others={others.map((o) => ({ id: o.id, name: o.name }))} />
      </div>
      <Link href="/manage/outlets" className="mt-3 inline-block text-sm font-semibold text-mute hover:text-ink">
        ← All outlets
      </Link>
    </div>
  )
}
