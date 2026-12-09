import { NextResponse } from 'next/server'
import { z } from 'zod'
import { handle, ok } from '@/lib/api'
import { employeeId } from '@/lib/auth'
import { getLang } from '@/lib/lang-server'
import { removeSubscription, saveSubscription } from '@/lib/push'
import { isPushEndpoint } from '@/lib/push-hosts'

export const dynamic = 'force-dynamic'

const endpoint = z.string().max(1000).refine(isPushEndpoint, 'Not a push service address')
const subscribe = z.object({
  endpoint,
  keys: z.object({ p256dh: z.string().min(20).max(200), auth: z.string().min(8).max(100) }),
})

const signedOut = () => NextResponse.json({ error: 'Please sign in.' }, { status: 401 })

/** Saves this phone so the kitchen's "ready" tap reaches it as a notification. */
export const POST = handle(async (req: Request) => {
  const id = await employeeId()
  if (!id) return signedOut()
  const input = subscribe.parse(await req.json())
  await saveSubscription(id, { endpoint: input.endpoint, p256dh: input.keys.p256dh, auth: input.keys.auth }, await getLang())
  return ok({ ok: true })
})

export const DELETE = handle(async (req: Request) => {
  const id = await employeeId()
  if (!id) return signedOut()
  const input = z.object({ endpoint }).parse(await req.json())
  await removeSubscription(id, input.endpoint)
  return ok({ ok: true })
})
