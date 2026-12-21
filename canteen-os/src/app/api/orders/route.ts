import { handle, ok } from '@/lib/api'
import { requireStaffAt } from '@/lib/auth'
import { createOrder, orderInput } from '@/lib/orders'

export const POST = handle(async (req: Request) => {
  const { role, outlet } = await requireStaffAt('cashier')
  const body = await req.json()
  // Only a manager may give a discount; the counter always bills full price.
  const input = orderInput.parse({ ...body, outletId: outlet, channel: 'counter', discount: role === 'manager' ? body.discount ?? 0 : 0 })
  return ok(await createOrder(input))
})
