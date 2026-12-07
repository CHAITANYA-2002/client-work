import 'server-only'
import bcrypt from 'bcryptjs'
import { one, q } from './db'
import { addDays, istNow } from './time'

export type CustomerRow = {
  id: number
  emp_code: string
  name: string
  dept: string
  phone: string
  kind: string
  wallet: number
  active: boolean
  orders: number
  spend: number
  last_day: string | null
}

export async function searchCustomers(term: string, limit = 8) {
  const like = `%${term.trim()}%`
  return q<{ id: number; emp_code: string; name: string; dept: string; kind: string; wallet: number }>(
    `SELECT id, emp_code, name, dept, kind, wallet FROM customers
     WHERE active AND (name ILIKE $1 OR emp_code ILIKE $1 OR phone ILIKE $1) ORDER BY kind, name LIMIT $2`,
    [like, limit],
  )
}

export async function listCustomers(opts: { term?: string; dept?: string; sort?: string }) {
  const since = addDays(istNow().day, -29)
  const order = opts.sort === 'wallet' ? 'c.wallet DESC' : opts.sort === 'name' ? 'c.name' : opts.sort === 'recent' ? 'last_day DESC NULLS LAST' : 'spend DESC'
  return q<CustomerRow>(
    `SELECT c.id, c.emp_code, c.name, c.dept, c.phone, c.kind, c.wallet, c.active,
            COUNT(o.id)::int AS orders, COALESCE(SUM(o.total - o.discount),0)::int AS spend, MAX(o.day) AS last_day
     FROM customers c LEFT JOIN orders o ON o.customer_id = c.id AND o.status <> 'cancelled' AND o.day >= $1
     WHERE ($2 = '' OR c.name ILIKE '%' || $2 || '%' OR c.emp_code ILIKE '%' || $2 || '%' OR c.phone ILIKE '%' || $2 || '%')
       AND ($3 = '' OR c.dept = $3)
     GROUP BY c.id ORDER BY ${order} LIMIT 300`,
    [since, opts.term ?? '', opts.dept ?? ''],
  )
}

export async function customerDetail(id: number) {
  const customer = await one<Omit<CustomerRow, 'orders' | 'spend' | 'last_day'> & { created_at: string }>(
    `SELECT id, emp_code, name, dept, phone, kind, wallet, active, created_at FROM customers WHERE id = $1`,
    [id],
  )
  if (!customer) return null
  const [orders, txns, favourites, stats] = await Promise.all([
    q<{ id: number; token: number; day: string; created_at: string; status: string; total: number; payment_mode: string; channel: string; rating: number | null; items: string }>(
      `SELECT o.id, o.token, o.day, o.created_at, o.status, o.total - o.discount AS total, o.payment_mode, o.channel, o.rating,
              (SELECT string_agg(i.qty || '× ' || i.name, ', ' ORDER BY i.id) FROM order_items i WHERE i.order_id = o.id) AS items
       FROM orders o WHERE o.customer_id = $1 ORDER BY o.created_at DESC LIMIT 40`,
      [id],
    ),
    q<{ id: number; amount: number; kind: string; note: string; order_id: number | null; created_at: string }>(
      `SELECT id, amount, kind, note, order_id, created_at FROM wallet_txns WHERE customer_id = $1 ORDER BY created_at DESC, id DESC LIMIT 30`,
      [id],
    ),
    q<{ name: string; emoji: string; qty: number }>(
      `SELECT d.name, d.emoji, SUM(i.qty)::int AS qty FROM order_items i JOIN orders o ON o.id = i.order_id JOIN dishes d ON d.id = i.dish_id
       WHERE o.customer_id = $1 AND o.status <> 'cancelled' GROUP BY d.id ORDER BY 3 DESC LIMIT 5`,
      [id],
    ),
    one<{ orders: number; spend: number; month: number; avg: number }>(
      `SELECT COUNT(*)::int AS orders, COALESCE(SUM(total - discount),0)::int AS spend,
              COALESCE(SUM(total - discount) FILTER (WHERE left(day,7) = $2),0)::int AS month,
              COALESCE(AVG(total - discount),0)::float8 AS avg
       FROM orders WHERE customer_id = $1 AND status <> 'cancelled'`,
      [id, istNow().day.slice(0, 7)],
    ),
  ])
  return { customer, orders, txns, favourites, stats: stats! }
}

export async function rechargeWallet(id: number, amount: number, note: string) {
  const row = await one<{ wallet: number }>(`UPDATE customers SET wallet = wallet + $2 WHERE id = $1 AND kind = 'employee' RETURNING wallet`, [id, amount])
  if (!row) throw new Error('Employee not found.')
  await q(`INSERT INTO wallet_txns (customer_id, amount, kind, note) VALUES ($1, $2, 'recharge', $3)`, [id, amount, note])
  return row.wallet
}

export type CustomerInput = { id?: number; emp_code: string; name: string; dept: string; phone: string; kind: string; pin?: string }

export async function saveCustomer(input: CustomerInput) {
  const pinHash = input.pin ? await bcrypt.hash(input.pin, 8) : null
  if (input.id) {
    await q(
      `UPDATE customers SET emp_code=$2, name=$3, dept=$4, phone=$5, kind=$6, pin_hash = COALESCE($7, pin_hash) WHERE id=$1`,
      [input.id, input.emp_code, input.name, input.dept, input.phone, input.kind, pinHash],
    )
    return input.id
  }
  const row = await one<{ id: number }>(
    `INSERT INTO customers (emp_code, name, dept, phone, kind, pin_hash) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
    [input.emp_code, input.name, input.dept, input.phone, input.kind, pinHash],
  )
  return row!.id
}

export async function setCustomerActive(id: number, active: boolean) {
  await q(`UPDATE customers SET active = $2 WHERE id = $1`, [id, active])
}
