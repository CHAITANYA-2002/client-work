import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { deviceOutlet, employeeId, listOutlets } from '@/lib/auth'
import { LangProvider } from '@/components/Lang'
import { getLang } from '@/lib/lang-server'
import { EmployeeApp } from './EmployeeApp'

export const metadata = { title: 'Order food' }
export const dynamic = 'force-dynamic'

export default async function AppPage() {
  if (!(await employeeId())) redirect('/app/login')
  const [outlets, device] = await Promise.all([listOutlets(), deviceOutlet()])
  const chosen = Number((await cookies()).get('co_app_outlet')?.value)
  const initial = outlets.find((o) => o.id === chosen)?.id ?? outlets.find((o) => o.id === device)?.id ?? outlets[0]?.id ?? 1
  return (
    <LangProvider initial={await getLang()}>
      <EmployeeApp outlets={outlets.map((o) => ({ id: o.id, name: o.name, site: o.site }))} initialOutlet={initial} pushKey={process.env.VAPID_PUBLIC_KEY ?? null} />
    </LangProvider>
  )
}
