import { handle, ok } from '@/lib/api'
import { requireStaff } from '@/lib/auth'
import { q } from '@/lib/db'
import { istNow } from '@/lib/time'

export const dynamic = 'force-dynamic'

export const GET = handle(async () => {
  await requireStaff('cashier')
  const orders = await q(
    `SELECT o.id, o.token, o.status, o.channel, o.created_at, o.total - o.discount AS total, o.payment_mode, o.paid, c.name AS customer,
            (SELECT string_agg(i.qty || '× ' || i.name, ', ' ORDER BY i.id) FROM order_items i WHERE i.order_id = o.id) AS items
     FROM orders o LEFT JOIN customers c ON c.id = o.customer_id
     WHERE o.day = $1 ORDER BY o.created_at DESC LIMIT 40`,
    [istNow().day],
  )
  return ok({ orders })
})
