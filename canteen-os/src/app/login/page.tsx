import Link from 'next/link'
import { Logo } from '@/components/Logo'
import { deviceOutlet, listOutlets } from '@/lib/auth'
import { DEMO_MODE } from '@/lib/db'
import { DEMO_PINS } from '@/lib/seed'
import { getCanteen } from '@/lib/store'
import { StaffLoginForm } from './StaffLoginForm'

export const metadata = { title: 'Staff login' }
export const dynamic = 'force-dynamic'

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; role?: string }> }) {
  const { next = '', role = 'manager' } = await searchParams
  const [canteen, outlets, device] = await Promise.all([getCanteen(), listOutlets(), deviceOutlet()])
  const initialOutlet = outlets.find((o) => o.id === device)?.id ?? outlets[0]?.id ?? 1
  return (
    <main className="relative grid min-h-screen place-items-center overflow-hidden bg-leaf-2 px-5 py-10">
      <div className="pointer-events-none absolute -left-40 -top-40 h-[520px] w-[520px] rounded-full border border-saffron/20" />
      <div className="pointer-events-none absolute -bottom-48 -right-32 h-[560px] w-[560px] rounded-full border border-saffron/15" />
      <div className="relative w-full max-w-sm">
        <Link href="/" className="mb-8 flex justify-center">
          <Logo dark sub={canteen.name} />
        </Link>
        <div className="card p-7 shadow-2xl">
          <h1 className="text-2xl font-semibold">Staff sign in</h1>
          <p className="mt-1 text-sm text-mute">Pick your outlet and enter your PIN. It opens your screen automatically.</p>
          <StaffLoginForm
            next={next}
            initialRole={['manager', 'cashier', 'kitchen'].includes(role) ? role : 'manager'}
            demo={DEMO_MODE ? DEMO_PINS : null}
            outlets={outlets.map((o) => ({ id: o.id, name: o.name, site: o.site }))}
            initialOutlet={initialOutlet}
          />
        </div>
        <p className="mt-6 text-center text-sm text-white/60">
          Employee? <Link href="/app/login" className="font-semibold text-saffron">Open the employee app</Link>
        </p>
      </div>
    </main>
  )
}
