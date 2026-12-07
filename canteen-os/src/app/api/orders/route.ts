import { handle, ok } from '@/lib/api'
import { requireStaff } from '@/lib/auth'
import { createOrder, orderInput } from '@/lib/orders'

export const POST = handle(async (req: Request) => {
  const role = await requireStaff('cashier')
  const body = await req.json()
  // Only a manager may give a discount; the counter always bills full price.
  const input = orderInput.parse({ ...body, channel: 'counter', discount: role === 'manager' ? body.discount ?? 0 : 0 })
  return ok(await createOrder(input))
})
