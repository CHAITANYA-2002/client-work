import { z } from 'zod'
import { handle, ok } from '@/lib/api'
import { requireStaff } from '@/lib/auth'
import { setAvailability, setStock } from '@/lib/store'

const body = z.object({
  id: z.number().int().positive(),
  available: z.boolean().optional(),
  stock: z.number().int().min(0).max(9999).nullable().optional(),
})

export const POST = handle(async (req: Request) => {
  await requireStaff('kitchen', 'cashier')
  const input = body.parse(await req.json())
  if (input.stock !== undefined) await setStock(input.id, input.stock)
  if (input.available !== undefined) await setAvailability(input.id, input.available)
  return ok({ ok: true })
})
