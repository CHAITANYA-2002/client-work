import { NextResponse } from 'next/server'
import { z } from 'zod'
import { handle, ok } from '@/lib/api'
import { employeeId } from '@/lib/auth'
import { assertInShift, createOrder, orderInput } from '@/lib/orders'
import { resolveOutlet } from '@/lib/outlets'

const body = z.object({
  lines: orderInput.shape.lines,
  payment: z.enum(['wallet', 'counter']),
  note: z.string().max(140).default(''),
  outletId: z.number().int().positive(),
})

export const POST = handle(async (req: Request) => {
  const id = await employeeId()
  if (!id) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  const input = body.parse(await req.json())
  // The wallet is shared, so an employee can order at any open outlet.
  const outlet = await resolveOutlet(input.outletId)
  if (outlet.id !== input.outletId) return NextResponse.json({ error: 'This outlet is closed. Pick another.' }, { status: 409 })
  await assertInShift(input.lines.map((l) => l.dishId))
  return ok(await createOrder({ ...input, customerId: id, channel: 'app', discount: 0 }))
})
