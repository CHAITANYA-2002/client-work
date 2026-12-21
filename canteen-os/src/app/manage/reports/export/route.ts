import { NextResponse } from 'next/server'
import { dailySummary, walletStatement } from '@/lib/analytics'
import { managerScope, requireStaff } from '@/lib/auth'
import { csv } from '@/lib/csv'
import { q } from '@/lib/db'
import { istNow } from '@/lib/time'

export const dynamic = 'force-dynamic'

const DAY = /^\d{4}-\d{2}-\d{2}$/
const MONTH = /^\d{4}-\d{2}$/

const r = (paise: number) => (paise / 100).toFixed(2)

export async function GET(req: Request) {
  try {
    await requireStaff('manager')
  } catch {
    return NextResponse.json({ error: 'Please sign in.' }, { status: 401 })
  }
  const sp = new URL(req.url).searchParams
  const outlet = await managerScope()
  const type = sp.get('type')
  const today = istNow().day
  const from = DAY.test(sp.get('from') ?? '') ? sp.get('from')! : today
  const to = DAY.test(sp.get('to') ?? '') ? sp.get('to')! : today

  if (type === 'wallet') {
    const month = MONTH.test(sp.get('month') ?? '') ? sp.get('month')! : today.slice(0, 7)
    const rows = await walletStatement(month, outlet)
    return csv(`wallet-spend-${month}`, ['Employee ID', 'Name', 'Department', 'Orders', 'Amount (INR)'], rows.map((p) => [p.emp_code, p.name, p.dept, p.orders, r(p.amount)]))
  }
  if (type === 'daily') {
    const rows = await dailySummary(from, to, outlet)
    return csv(
      `day-close-${from}-to-${to}`,
      ['Day', 'Orders', 'Cash', 'UPI', 'Card', 'Wallet', 'Pay at counter (unpaid)', 'Gross', 'Discount', 'Net sales', 'Cancelled'],
      rows.map((d) => [d.day, d.orders, r(d.cash), r(d.upi), r(d.card), r(d.wallet), r(d.counter), r(d.gross), r(d.discount), r(d.net), d.cancelled]),
    )
  }
  if (type === 'dishes') {
    const rows = await q<{ name: string; category: string; outlet: string; qty: number; revenue: number }>(
      `SELECT d.name, c.name AS category, ot.name AS outlet, SUM(i.qty)::int AS qty, SUM(i.qty * i.price)::int AS revenue
       FROM order_items i JOIN orders o ON o.id = i.order_id JOIN dishes d ON d.id = i.dish_id JOIN categories c ON c.id = d.category_id JOIN outlets ot ON ot.id = o.outlet_id
       WHERE o.status <> 'cancelled' AND o.day BETWEEN $1 AND $2 AND ($3::int IS NULL OR o.outlet_id = $3) GROUP BY d.id, c.name, ot.name ORDER BY 5 DESC`,
      [from, to, outlet],
    )
    return csv(`dish-sales-${from}-to-${to}`, ['Dish', 'Category', 'Outlet', 'Quantity', 'Revenue (INR)'], rows.map((d) => [d.name, d.category, d.outlet, d.qty, r(d.revenue)]))
  }
  if (type === 'orders') {
    const rows = await q<{ id: number; token: number; day: string; created_at: string; status: string; channel: string; total: number; payment_mode: string; emp_code: string | null; name: string | null; items: string; outlet: string }>(
      `SELECT o.id, o.token, o.day, o.created_at, o.status, o.channel, o.total - o.discount AS total, o.payment_mode, c.emp_code, c.name, ot.name AS outlet,
              (SELECT string_agg(i.qty || 'x ' || i.name, '; ' ORDER BY i.id) FROM order_items i WHERE i.order_id = o.id) AS items
       FROM orders o LEFT JOIN customers c ON c.id = o.customer_id JOIN outlets ot ON ot.id = o.outlet_id
       WHERE o.day BETWEEN $1 AND $2 AND ($3::int IS NULL OR o.outlet_id = $3) ORDER BY o.created_at LIMIT 20000`,
      [from, to, outlet],
    )
    return csv(
      `orders-${from}-to-${to}`,
      ['Bill no', 'Outlet', 'Token', 'Day', 'Time (UTC)', 'Status', 'Channel', 'Employee ID', 'Name', 'Items', 'Payment', 'Amount (INR)'],
      rows.map((o) => [o.id, o.outlet, o.token, o.day, o.created_at, o.status, o.channel, o.emp_code ?? '', o.name ?? 'Walk-in', o.items, o.payment_mode, r(o.total)]),
    )
  }
  return NextResponse.json({ error: 'Unknown report' }, { status: 400 })
}
