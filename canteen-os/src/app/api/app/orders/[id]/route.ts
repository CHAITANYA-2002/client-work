import { NextResponse } from 'next/server'
import { z } from 'zod'
import { handle, ok } from '@/lib/api'
import { employeeId } from '@/lib/auth'
import { cancelOwnOrder } from '@/lib/orders'

export const DELETE = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const customer = await employeeId()
  if (!customer) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const id = z.coerce.number().int().positive().parse((await ctx.params).id)
  await cancelOwnOrder(id, customer)
  return ok({ ok: true })
})
