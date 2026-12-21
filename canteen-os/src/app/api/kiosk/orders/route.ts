import { NextResponse } from 'next/server'
import { z } from 'zod'
import { handle, ok } from '@/lib/api'
import { kioskOutlet, verifyEmployee } from '@/lib/auth'
import { one } from '@/lib/db'
import { assertInShift, createOrder, OrderError, orderInput } from '@/lib/orders'

const body = z.object({
  lines: orderInput.shape.lines,
  payment: z.enum(['counter', 'wallet']),
  employee: z.object({ code: z.string().trim().min(2).max(20), pin: z.string().regex(/^\d{4,6}$/) }).optional(),
})

export const POST = handle(async (req: Request) => {
  const outletId = await kioskOutlet()
  if (!outletId) return NextResponse.json({ error: 'This kiosk is locked. Please order at the counter.' }, { status: 401 })
  const input = body.parse(await req.json())
  await assertInShift(input.lines.map((l) => l.dishId))

  let customerId: number | null = null
  if (input.payment === 'wallet') {
    if (!input.employee) throw new OrderError('Enter your employee ID and PIN to pay from the wallet.')
    const who = await verifyEmployee(input.employee.code, input.employee.pin)
    if (who.locked) throw new OrderError('Too many wrong PINs. Try again in 15 minutes or pay at the counter.')
    if (!who.id) throw new OrderError('Employee ID or PIN is wrong.')
    customerId = who.id
  }

  const order = await createOrder({ lines: input.lines, payment: input.payment, customerId, channel: 'kiosk', note: '', discount: 0, outletId })
  const wallet = customerId ? await one<{ wallet: number; name: string }>(`SELECT wallet, name FROM customers WHERE id = $1`, [customerId]) : null
  return ok({ ...order, wallet: wallet?.wallet ?? null, name: wallet?.name.split(' ')[0] ?? null })
})
