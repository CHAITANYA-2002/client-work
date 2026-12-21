import { handle, ok } from '@/lib/api'
import { tokenBoard } from '@/lib/orders'
import { resolveOutlet } from '@/lib/outlets'

export const dynamic = 'force-dynamic'

export const GET = handle(async (req: Request) => {
  const outlet = await resolveOutlet(Number(new URL(req.url).searchParams.get('outlet')) || null)
  return ok(await tokenBoard(outlet.id))
})
