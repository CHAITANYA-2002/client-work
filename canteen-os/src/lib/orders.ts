import 'server-only'
import { z } from 'zod'
import { one, q } from './db'
import { shiftAt } from './shifts'
import { getCanteen } from './store'
import { istNow } from './time'

export class OrderError extends Error {}

export const orderInput = z.object({
  lines: z.array(z.object({ dishId: z.number().int().positive(), qty: z.number().int().min(1).max(50) })).min(1).max(30),
  customerId: z.number().int().positive().nullable(),
  payment: z.enum(['cash', 'upi', 'card', 'wallet', 'counter']),
  channel: z.enum(['counter', 'app', 'kiosk']),
  note: z.string().max(140).default(''),
  discount: z.number().int().min(0).default(0),
  outletId: z.number().int().positive(),
})
export type OrderInput = z.infer<typeof orderInput>

type DishRow = { id: number; name: string; price: number; station: string; available: boolean; stock: number | null; active: boolean }

async function restoreStock(taken: { id: number; qty: number }[]) {
  for (const t of taken) await q(`UPDATE dishes SET stock = stock + $2, available = TRUE WHERE id = $1 AND stock IS NOT NULL`, [t.id, t.qty])
}

/**
 * Prices always come from the database, never the browser. Steps that can fail (stock, wallet)
 * run first and are undone if a later one fails.
 */
export async function createOrder(input: OrderInput) {
  const lines = new Map<number, number>()
  for (const l of input.lines) lines.set(l.dishId, (lines.get(l.dishId) ?? 0) + l.qty)
  const ids = [...lines.keys()]
  // Only this outlet's menu can be ordered at this outlet.
  const dishes = await q<DishRow>(`SELECT id, name, price, station, available, stock, active FROM dishes WHERE id = ANY($1::int[]) AND outlet_id = $2`, [ids, input.outletId])
  if (dishes.length !== ids.length) throw new OrderError('Some items are no longer on the menu.')
  for (const d of dishes) {
    if (!d.active || !d.available) throw new OrderError(`${d.name} is sold out.`)
    if (d.stock !== null && d.stock < lines.get(d.id)!) throw new OrderError(`Only ${d.stock} × ${d.name} left.`)
  }
  const gross = dishes.reduce((s, d) => s + d.price * lines.get(d.id)!, 0)
  const discount = Math.min(input.discount, gross)
  const total = gross - discount
  const customer = input.customerId ? await one<{ id: number; kind: string; wallet: number; active: boolean }>(`SELECT id, kind, wallet, active FROM customers WHERE id = $1`, [input.customerId]) : null
  if (input.customerId && !customer?.active) throw new OrderError('Customer not found.')
  if (input.payment === 'wallet' && customer?.kind !== 'employee') throw new OrderError('Wallet is for employees only.')

  const taken: { id: number; qty: number }[] = []
  for (const d of dishes.filter((x) => x.stock !== null)) {
    const qty = lines.get(d.id)!
    const ok = await q(`UPDATE dishes SET stock = stock - $2, available = (stock - $2) > 0 WHERE id = $1 AND stock >= $2 RETURNING id`, [d.id, qty])
    if (!ok.length) {
      await restoreStock(taken)
      throw new OrderError(`${d.name} just sold out.`)
    }
    taken.push({ id: d.id, qty })
  }

  if (input.payment === 'wallet') {
    const ok = await q(`UPDATE customers SET wallet = wallet - $2 WHERE id = $1 AND wallet >= $2 RETURNING wallet`, [customer!.id, total])
    if (!ok.length) {
      await restoreStock(taken)
      throw new OrderError('Not enough wallet balance.')
    }
  }

  try {
    return await saveOrder(input, dishes, lines, { gross, discount, total, customerId: customer?.id ?? null })
  } catch (error) {
    // Stock and wallet were already taken: give both back so a failed order never costs anyone.
    await restoreStock(taken)
    if (input.payment === 'wallet') await q(`UPDATE customers SET wallet = wallet + $2 WHERE id = $1`, [customer!.id, total])
    throw error
  }
}

type Money = { gross: number; discount: number; total: number; customerId: number | null }

async function saveOrder(input: OrderInput, dishes: DishRow[], lines: Map<number, number>, money: Money) {
  const { gross, discount, total, customerId } = money
  const customer = customerId ? { id: customerId } : null
  const day = istNow().day
  const paid = input.payment !== 'counter'
  let order: { id: number; token: number } | null = null
  for (let attempt = 0; attempt < 5 && !order; attempt++) {
    try {
      order = await one<{ id: number; token: number }>(
        `INSERT INTO orders (token, day, customer_id, channel, status, total, discount, payment_mode, paid, note, outlet_id)
         VALUES ((SELECT COALESCE(MAX(token),0)+1 FROM orders WHERE day = $1 AND outlet_id = $9), $1, $2, $3, 'new', $4, $5, $6, $7, $8, $9) RETURNING id, token`,
        [day, customer?.id ?? null, input.channel, gross, discount, input.payment, paid, input.note, input.outletId],
      )
    } catch (error) {
      if (!String(error).includes('orders_outlet_token_idx')) throw error
    }
  }
  if (!order) throw new OrderError('Could not place the order, please try again.')

  const params: unknown[] = []
  const values = dishes.map((d) => {
    params.push(order.id, d.id, d.name, d.price, lines.get(d.id), d.station)
    const n = params.length
    return `($${n - 5},$${n - 4},$${n - 3},$${n - 2},$${n - 1},$${n})`
  })
  try {
    await q(`INSERT INTO order_items (order_id, dish_id, name, price, qty, station) VALUES ${values.join(',')}`, params)
    if (input.payment === 'wallet') {
      await q(`INSERT INTO wallet_txns (customer_id, amount, kind, order_id) VALUES ($1, $2, 'order', $3)`, [customer!.id, -total, order.id])
    }
  } catch (error) {
    // No half-saved order (a ticket with no items) may reach the kitchen or the reports.
    await q(`DELETE FROM order_items WHERE order_id = $1`, [order.id])
    await q(`DELETE FROM orders WHERE id = $1`, [order.id])
    throw error
  }
  return { id: order.id, token: order.token, total }
}

export type Ticket = {
  id: number
  token: number
  status: string
  channel: string
  created_at: string
  started_at: string | null
  ready_at: string | null
  note: string
  customer: string | null
  payment_mode: string
  paid: boolean
  total: number
  items: { id: number; name: string; qty: number; station: string; done: boolean }[]
}

export async function activeTickets(outletId: number): Promise<Ticket[]> {
  return q<Ticket>(
    `SELECT o.id, o.token, o.status, o.channel, o.created_at, o.started_at, o.ready_at, o.note, o.payment_mode, o.paid, o.total - o.discount AS total,
            c.name AS customer,
            (SELECT json_agg(json_build_object('id', i.id, 'name', i.name, 'qty', i.qty, 'station', i.station, 'done', i.done) ORDER BY i.id)
             FROM order_items i WHERE i.order_id = o.id) AS items
     FROM orders o LEFT JOIN customers c ON c.id = o.customer_id
     WHERE o.outlet_id = $1 AND o.status IN ('new', 'preparing', 'ready') AND o.created_at > now() - interval '18 hours'
     ORDER BY o.created_at`,
    [outletId],
  )
}

const NEXT: Record<string, { from: string[]; set: string }> = {
  start: { from: ['new'], set: `status = 'preparing', started_at = now()` },
  ready: { from: ['new', 'preparing'], set: `status = 'ready', ready_at = now(), started_at = COALESCE(started_at, now())` },
  collect: { from: ['ready', 'preparing', 'new'], set: `status = 'collected', collected_at = now(), ready_at = COALESCE(ready_at, now()), paid = TRUE` },
  recall: { from: ['ready'], set: `status = 'preparing', ready_at = NULL` },
}

/** outletId limits the change to that outlet's orders (null: the owner, who may act on any outlet). */
export async function moveTicket(id: number, action: keyof typeof NEXT, outletId: number | null) {
  const step = NEXT[action]
  if (!step) throw new OrderError('Unknown action.')
  const row = await one(`UPDATE orders SET ${step.set}, simulated = FALSE WHERE id = $1 AND status = ANY($2::text[]) AND ($3::int IS NULL OR outlet_id = $3) RETURNING id`, [
    id,
    step.from,
    outletId,
  ])
  if (!row) throw new OrderError('This order has already moved on.')
  if (action === 'ready' || action === 'collect') await q(`UPDATE order_items SET done = TRUE WHERE order_id = $1`, [id])
  if (action === 'ready') {
    const { notifyReady } = await import('./push')
    await notifyReady(id)
  }
}

export async function toggleItem(itemId: number, outletId: number | null) {
  const row = await one<{ order_id: number }>(
    `UPDATE order_items i SET done = NOT i.done FROM orders o
     WHERE i.id = $1 AND o.id = i.order_id AND ($2::int IS NULL OR o.outlet_id = $2) RETURNING i.order_id`,
    [itemId, outletId],
  )
  if (!row) return
  await q(`UPDATE orders SET simulated = FALSE, status = CASE WHEN status = 'new' THEN 'preparing' ELSE status END, started_at = COALESCE(started_at, now()) WHERE id = $1`, [row.order_id])
}

type Cancelled = { id: number; customer_id: number | null; payment_mode: string; total: number; discount: number }

/** Self-service orders (app, kiosk) only sell what the kitchen cooks this shift; the counter can sell anything. */
export async function assertInShift(dishIds: number[]) {
  const shift = shiftAt(istNow().minutes)
  const off = await q<{ name: string }>(`SELECT name FROM dishes WHERE id = ANY($1::int[]) AND NOT ($2 = ANY(shifts))`, [dishIds, shift.key])
  if (off.length) throw new OrderError(`${off[0].name} is not served during ${shift.label.toLowerCase()}. Remove it to continue.`)
}

/** An employee may cancel their own order only until the kitchen starts it (one atomic check). */
export async function cancelOwnOrder(id: number, customerId: number) {
  const order = await one<Cancelled>(
    `UPDATE orders SET status = 'cancelled', simulated = FALSE, note = 'Cancelled by employee in the app'
     WHERE id = $1 AND customer_id = $2 AND status = 'new' AND started_at IS NULL
     RETURNING id, customer_id, payment_mode, total, discount`,
    [id, customerId],
  )
  if (!order) throw new OrderError('The kitchen has already started this order. Please speak to the counter.')
  await undoOrder(order)
}

/** Cancel: stock goes back on the shelf and wallet money goes back to the employee. */
export async function cancelOrder(id: number, reason: string, outletId: number | null) {
  const order = await one<Cancelled>(
    `UPDATE orders SET status = 'cancelled', simulated = FALSE, note = CASE WHEN $2 = '' THEN note ELSE $2 END
     WHERE id = $1 AND status <> 'cancelled' AND ($3::int IS NULL OR outlet_id = $3) RETURNING id, customer_id, payment_mode, total, discount`,
    [id, reason, outletId],
  )
  if (!order) throw new OrderError('Order already cancelled.')
  await undoOrder(order)
}

async function undoOrder(order: Cancelled) {
  const items = await q<{ dish_id: number; qty: number }>(`SELECT dish_id, qty FROM order_items WHERE order_id = $1`, [order.id])
  await restoreStock(items.map((i) => ({ id: i.dish_id, qty: i.qty })))
  if (order.payment_mode === 'wallet' && order.customer_id) {
    const amount = order.total - order.discount
    await q(`UPDATE customers SET wallet = wallet + $2 WHERE id = $1`, [order.customer_id, amount])
    await q(`INSERT INTO wallet_txns (customer_id, amount, kind, order_id, note) VALUES ($1, $2, 'refund', $3, 'Order cancelled')`, [order.customer_id, amount, order.id])
  }
}

export async function rateOrder(id: number, customerId: number, stars: number) {
  await q(`UPDATE orders SET rating = $3 WHERE id = $1 AND customer_id = $2 AND status = 'collected'`, [id, customerId, stars])
}

export async function tokenBoard(outletId: number) {
  const canteen = await getCanteen(outletId)
  const rows = await q<{ token: number; status: string; channel: string; ready_at: string | null }>(
    `SELECT token, status, channel, ready_at FROM orders
     WHERE outlet_id = $1 AND status IN ('new', 'preparing', 'ready') AND created_at > now() - interval '18 hours' ORDER BY created_at`,
    [outletId],
  )
  return {
    canteen: canteen.name,
    preparing: rows.filter((r) => r.status !== 'ready').map((r) => r.token),
    ready: rows.filter((r) => r.status === 'ready').sort((a, b) => String(b.ready_at).localeCompare(String(a.ready_at))).map((r) => r.token),
  }
}

export type BillData = NonNullable<Awaited<ReturnType<typeof getBill>>>

export async function getBill(id: number) {
  const order = await one<{
    id: number
    token: number
    day: string
    created_at: string
    status: string
    channel: string
    total: number
    discount: number
    payment_mode: string
    paid: boolean
    note: string
    rating: number | null
    customer_id: number | null
    customer: string | null
    emp_code: string | null
    dept: string | null
    outlet_id: number
  }>(
    `SELECT o.id, o.token, o.day, o.created_at, o.status, o.channel, o.total, o.discount, o.payment_mode, o.paid, o.note, o.rating, o.customer_id, o.outlet_id,
            c.name AS customer, c.emp_code, c.dept
     FROM orders o LEFT JOIN customers c ON c.id = o.customer_id WHERE o.id = $1`,
    [id],
  )
  if (!order) return null
  const items = await q<{ name: string; qty: number; price: number }>(`SELECT name, qty, price FROM order_items WHERE order_id = $1 ORDER BY id`, [id])
  return { ...order, items }
}
