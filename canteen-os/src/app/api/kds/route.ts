import { handle, ok } from '@/lib/api'
import { requireStaff } from '@/lib/auth'
import { q } from '@/lib/db'
import { activeTickets } from '@/lib/orders'
import { listDishes } from '@/lib/store'
import { addDays, istNow } from '@/lib/time'

export const dynamic = 'force-dynamic'

export const GET = handle(async () => {
  await requireStaff('kitchen')
  const today = istNow().day
  const [tickets, dishes, served] = await Promise.all([
    activeTickets(),
    listDishes(),
    q<{ dish_id: number; qty: number; usual: number }>(
      `SELECT i.dish_id, COALESCE(SUM(i.qty) FILTER (WHERE o.day = $1),0)::int AS qty,
              (COALESCE(SUM(i.qty) FILTER (WHERE o.day = ANY($2::text[])),0)::float8 / 4) AS usual
       FROM order_items i JOIN orders o ON o.id = i.order_id
       WHERE o.status <> 'cancelled' AND o.day >= $3 GROUP BY 1`,
      [today, [7, 14, 21, 28].map((n) => addDays(today, -n)), addDays(today, -28)],
    ),
  ])
  return ok({ tickets, dishes, served, now: new Date().toISOString() })
})
