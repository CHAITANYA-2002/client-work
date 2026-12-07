import { NextResponse } from 'next/server'
import { z } from 'zod'
import { handle, ok } from '@/lib/api'
import { employeeId } from '@/lib/auth'
import { rateOrder } from '@/lib/orders'

const body = z.object({ orderId: z.number().int().positive(), stars: z.number().int().min(1).max(5) })

export const POST = handle(async (req: Request) => {
  const id = await employeeId()
  if (!id) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const input = body.parse(await req.json())
  await rateOrder(input.orderId, id, input.stars)
  return ok({ ok: true })
})
