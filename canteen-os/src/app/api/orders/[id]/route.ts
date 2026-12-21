import { z } from 'zod'
import { handle, ok } from '@/lib/api'
import { requireStaffAt } from '@/lib/auth'
import { cancelOrder, moveTicket, toggleItem } from '@/lib/orders'

const body = z.object({
  action: z.enum(['start', 'ready', 'collect', 'recall', 'cancel', 'item']),
  itemId: z.number().int().positive().optional(),
  reason: z.string().max(120).optional(),
})

/** Counter and kitchen staff may only touch their own outlet's orders; the owner may touch any. */
const scope = (staff: { role: string; outlet: number }) => (staff.role === 'manager' ? null : staff.outlet)

export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const id = z.coerce.number().int().positive().parse((await ctx.params).id)
  const input = body.parse(await req.json())
  if (input.action === 'cancel') {
    const staff = await requireStaffAt('cashier')
    await cancelOrder(id, input.reason ?? '', scope(staff))
  } else if (input.action === 'item') {
    const staff = await requireStaffAt('kitchen')
    if (input.itemId) await toggleItem(input.itemId, scope(staff))
  } else {
    const staff = await requireStaffAt('kitchen', 'cashier')
    await moveTicket(id, input.action, scope(staff))
  }
  return ok({ ok: true })
})
