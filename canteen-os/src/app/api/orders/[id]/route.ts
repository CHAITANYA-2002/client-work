import { z } from 'zod'
import { handle, ok } from '@/lib/api'
import { requireStaff } from '@/lib/auth'
import { cancelOrder, moveTicket, toggleItem } from '@/lib/orders'

const body = z.object({
  action: z.enum(['start', 'ready', 'collect', 'recall', 'cancel', 'item']),
  itemId: z.number().int().positive().optional(),
  reason: z.string().max(120).optional(),
})

export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const id = z.coerce.number().int().positive().parse((await ctx.params).id)
  const input = body.parse(await req.json())
  if (input.action === 'cancel') {
    await requireStaff('cashier')
    await cancelOrder(id, input.reason ?? '')
  } else if (input.action === 'item') {
    await requireStaff('kitchen')
    if (input.itemId) await toggleItem(input.itemId)
  } else {
    await requireStaff('kitchen', 'cashier')
    await moveTicket(id, input.action)
  }
  return ok({ ok: true })
})
