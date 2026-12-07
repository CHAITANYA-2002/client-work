import Link from 'next/link'
import { getCanteen } from '@/lib/store'
import { CustomerForm } from '../CustomerForm'

export const metadata = { title: 'Add employee' }

export default async function NewCustomer() {
  const canteen = await getCanteen()
  return (
    <div className="mx-auto max-w-2xl">
      <Link href="/manage/customers" className="text-sm font-semibold text-leaf">
        ← Employees
      </Link>
      <h1 className="mt-3 text-2xl font-extrabold tracking-tight">Add employee</h1>
      <p className="mt-1 text-sm text-mute">They can sign in to the app with their employee ID and PIN. Bulk import from HRMS can be added at go-live.</p>
      <div className="card mt-5 p-5">
        <CustomerForm />
      </div>
    </div>
  )
}
