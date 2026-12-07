import { redirect } from 'next/navigation'
import { employeeId } from '@/lib/auth'
import { getCanteen } from '@/lib/store'
import { EmployeeApp } from './EmployeeApp'

export const metadata = { title: 'Order food' }
export const dynamic = 'force-dynamic'

export default async function AppPage() {
  if (!(await employeeId())) redirect('/app/login')
  const canteen = await getCanteen()
  return <EmployeeApp canteen={canteen.name} site={canteen.site} />
}
