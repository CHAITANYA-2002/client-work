import { NextResponse } from 'next/server'
import { z } from 'zod'
import { handle, ok } from '@/lib/api'
import { lockKiosk } from '@/lib/auth'

/** Staff close the kiosk with the counter or manager PIN. */
export const POST = handle(async (req: Request) => {
  const { pin } = z.object({ pin: z.string().regex(/^\d{4,6}$/) }).parse(await req.json())
  const result = await lockKiosk(pin)
  if (result.locked) return NextResponse.json({ error: 'Too many wrong PINs. Wait 15 minutes.' }, { status: 429 })
  if (!result.ok) return NextResponse.json({ error: 'Wrong PIN.' }, { status: 403 })
  return ok({ ok: true })
})
