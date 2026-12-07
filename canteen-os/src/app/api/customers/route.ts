import { handle, ok } from '@/lib/api'
import { requireStaff } from '@/lib/auth'
import { searchCustomers } from '@/lib/customers'

export const dynamic = 'force-dynamic'

export const GET = handle(async (req: Request) => {
  await requireStaff('cashier')
  const term = (new URL(req.url).searchParams.get('q') ?? '').slice(0, 40)
  return ok({ customers: term.trim().length < 2 ? [] : await searchCustomers(term) })
})
