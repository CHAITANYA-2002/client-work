import { z } from 'zod'
import { handle, ok } from '@/lib/api'
import { requireStaff } from '@/lib/auth'
import { rechargeWallet } from '@/lib/customers'
import { one } from '@/lib/db'
import { OrderError } from '@/lib/orders'

export const dynamic = 'force-dynamic'

export const GET = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  await requireStaff('cashier')
  const id = Number((await ctx.params).id)
  const row = await one<{ id: number; wallet: number; kind: string }>(`SELECT id, wallet, kind FROM customers WHERE id = $1`, [id])
  if (!row) return ok({ error: 'Not found' })
  return ok({ wallet: row.wallet })
})

const topUp = z.object({ amount: z.number().int().min(10).max(20000), mode: z.enum(['UPI', 'Cash', 'Card']) })

/** Counter wallet top-up: the cashier takes the money, the balance goes up straight away. */
export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  await requireStaff('cashier')
  const id = z.coerce.number().int().positive().parse((await ctx.params).id)
  const input = topUp.parse(await req.json())
  const exists = await one<{ id: number }>(`SELECT id FROM customers WHERE id = $1 AND kind = 'employee' AND active`, [id])
  if (!exists) throw new OrderError('This person has no canteen wallet.')
  const wallet = await rechargeWallet(id, input.amount * 100, `${input.mode} at counter`)
  return ok({ wallet })
})
