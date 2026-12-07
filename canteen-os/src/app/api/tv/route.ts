import { handle, ok } from '@/lib/api'
import { tokenBoard } from '@/lib/orders'

export const dynamic = 'force-dynamic'

export const GET = handle(async () => ok(await tokenBoard()))
