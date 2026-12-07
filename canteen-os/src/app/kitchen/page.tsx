import { requireStaffPage } from '@/lib/auth'
import { Kitchen } from './Kitchen'

export const metadata = { title: 'Kitchen display' }
export const dynamic = 'force-dynamic'

export default async function KitchenPage() {
  const role = await requireStaffPage('kitchen', '/kitchen')
  return <Kitchen role={role} />
}
