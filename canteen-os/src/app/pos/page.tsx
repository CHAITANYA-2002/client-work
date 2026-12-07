import { requireStaffPage } from '@/lib/auth'
import { getCanteen } from '@/lib/store'
import { Pos } from './Pos'

export const metadata = { title: 'Billing counter' }
export const dynamic = 'force-dynamic'

export default async function PosPage() {
  const role = await requireStaffPage('cashier', '/pos')
  const canteen = await getCanteen()
  return <Pos canteen={{ name: canteen.name, upi: canteen.upi, gst: canteen.gst }} role={role} />
}
