import { redirect } from 'next/navigation'
import { LogoMark } from '@/components/Logo'
import { employeeId } from '@/lib/auth'
import { DEMO_MODE } from '@/lib/db'
import { getCanteen } from '@/lib/store'
import { EmployeeLoginForm } from './EmployeeLoginForm'

export const metadata = { title: 'Sign in' }
export const dynamic = 'force-dynamic'

export default async function AppLogin() {
  if (await employeeId()) redirect('/app')
  const canteen = await getCanteen()
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col bg-paper">
      <section className="relative overflow-hidden rounded-b-[36px] bg-leaf-2 px-7 pb-10 pt-10 text-[#fffdf8]">
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full border border-saffron/25" />
        <div className="pointer-events-none absolute -right-4 top-8 h-32 w-32 rounded-full border border-saffron/15" />
        <LogoMark size={44} />
        <div className="eyebrow mt-10 text-saffron">{canteen.name}</div>
        <h1 className="mt-3 text-[40px] font-semibold leading-[1.08]">
          Good food,
          <br />
          <span className="italic text-saffron">without the queue.</span>
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-white/70">Order from your desk. Walk in only when your token is ready.</p>
      </section>
      <div className="flex-1 px-7 pb-10">
        <EmployeeLoginForm demo={DEMO_MODE} />
      </div>
    </main>
  )
}
