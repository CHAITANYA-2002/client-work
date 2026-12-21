import { requireStaffScreen } from '@/lib/auth'
import { LangProvider } from '@/components/Lang'
import { getLang } from '@/lib/lang-server'
import { getCanteen } from '@/lib/store'
import { Pos } from './Pos'

export const metadata = { title: 'Billing counter' }
export const dynamic = 'force-dynamic'

export default async function PosPage() {
  const { role, outlet } = await requireStaffScreen('cashier', '/pos')
  const canteen = await getCanteen(outlet)
  return (
    <LangProvider initial={await getLang()}>
      <Pos canteen={{ name: canteen.name, upi: canteen.upi, gst: canteen.gst }} role={role} outletId={outlet} />
    </LangProvider>
  )
}
