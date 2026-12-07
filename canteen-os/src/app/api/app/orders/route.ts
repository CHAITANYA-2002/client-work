import { NextResponse } from 'next/server'
import { z } from 'zod'
import { handle, ok } from '@/lib/api'
import { employeeId } from '@/lib/auth'
import { assertInShift, createOrder, orderInput } from '@/lib/orders'

const body = z.object({
  lines: orderInput.shape.lines,
  payment: z.enum(['wallet', 'counter']),
  note: z.string().max(140).default(''),
})

export const POST = handle(async (req: Request) => {
  const id = await employeeId()
  if (!id) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const input = body.parse(await req.json())
  await assertInShift(input.lines.map((l) => l.dishId))
  return ok(await createOrder({ ...input, customerId: id, channel: 'app', discount: 0 }))
})
