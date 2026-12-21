import { managerScope, requireStaffPage } from '@/lib/auth'
import { listOutlets } from '@/lib/outlets'
import { DEMO_MODE } from '@/lib/db'
import { getCanteen } from '@/lib/store'
import { ManageNav } from './ManageNav'

export const dynamic = 'force-dynamic'

export default async function ManageLayout({ children }: { children: React.ReactNode }) {
  await requireStaffPage('manager', '/manage')
  const [canteen, outlets, scope] = await Promise.all([getCanteen(), listOutlets(), managerScope()])
  return (
    <div className="min-h-screen lg:flex">
      <ManageNav canteen={canteen.name} demo={DEMO_MODE} outlets={outlets.map((o) => ({ id: o.id, name: o.name }))} scope={scope} />
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8">{children}</main>
    </div>
  )
}
