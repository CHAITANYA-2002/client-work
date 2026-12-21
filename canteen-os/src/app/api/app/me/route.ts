import { NextResponse } from 'next/server'
import { handle, ok } from '@/lib/api'
import { employeeId } from '@/lib/auth'
import { one, q } from '@/lib/db'

export const dynamic = 'force-dynamic'

export const GET = handle(async () => {
  const id = await employeeId()
  if (!id) return NextResponse.json({ error: 'Please sign in.' }, { status: 401 })
  const [me, orders, favourites] = await Promise.all([
    one<{ id: number; emp_code: string; name: string; dept: string; wallet: number }>(
      `SELECT id, emp_code, name, dept, wallet FROM customers WHERE id = $1 AND active`,
      [id],
    ),
    q(
      `SELECT o.id, o.token, o.status, o.day, o.created_at, o.ready_at, o.total - o.discount AS total, o.payment_mode, o.rating, ot.name AS outlet,
              (o.status IN ('new', 'preparing', 'ready') AND o.created_at > now() - interval '18 hours') AS live,
              (SELECT json_agg(json_build_object('dish_id', i.dish_id, 'name', i.name, 'qty', i.qty) ORDER BY i.id) FROM order_items i WHERE i.order_id = o.id) AS items
       FROM orders o JOIN outlets ot ON ot.id = o.outlet_id WHERE o.customer_id = $1 ORDER BY o.created_at DESC LIMIT 15`,
      [id],
    ),
    q<{ dish_id: number }>(
      `SELECT i.dish_id FROM order_items i JOIN orders o ON o.id = i.order_id
       WHERE o.customer_id = $1 AND o.status <> 'cancelled' GROUP BY 1 ORDER BY SUM(i.qty) DESC LIMIT 4`,
      [id],
    ),
  ])
  if (!me) return NextResponse.json({ error: 'Please sign in.' }, { status: 401 })
  return ok({ me, orders, favourites: favourites.map((f) => f.dish_id) })
})
