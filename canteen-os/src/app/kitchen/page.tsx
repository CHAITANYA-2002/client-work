import { requireStaffScreen } from '@/lib/auth'
import { LangProvider } from '@/components/Lang'
import { getLang } from '@/lib/lang-server'
import { getCanteen } from '@/lib/store'
import { Kitchen } from './Kitchen'

export const metadata = { title: 'Kitchen display' }
export const dynamic = 'force-dynamic'

export default async function KitchenPage() {
  const { role, outlet } = await requireStaffScreen('kitchen', '/kitchen')
  const canteen = await getCanteen(outlet)
  return (
    <LangProvider initial={await getLang()}>
      <Kitchen role={role} outletName={canteen.name} />
    </LangProvider>
  )
}
