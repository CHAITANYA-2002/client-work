import { NextResponse } from 'next/server'
import { dailySummary, walletStatement } from '@/lib/analytics'
import { requireStaff } from '@/lib/auth'
import { q } from '@/lib/db'
import { istNow } from '@/lib/time'

export const dynamic = 'force-dynamic'

const DAY = /^\d{4}-\d{2}-\d{2}$/
const MONTH = /^\d{4}-\d{2}$/

/** Quotes a CSV cell and defuses spreadsheet formulas (=, +, -, @ at the start). */
function cell(v: unknown) {
  let s = v === null || v === undefined ? '' : String(v)
  if (/^[=+\-@]/.test(s)) s = `'${s}`
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

function csv(name: string, header: string[], rows: unknown[][]) {
  const body = [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n')
  return new NextResponse(`﻿${body}`, {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}.csv"`, 'Cache-Control': 'no-store' },
  })
}

const r = (paise: number) => (paise / 100).toFixed(2)

export async function GET(req: Request) {
  try {
    await requireStaff('manager')
  } catch {
    return NextResponse.json({ error: 'Please sign in.' }, { status: 401 })
  }
  const sp = new URL(req.url).searchParams
  const type = sp.get('type')
  const today = istNow().day
  const from = DAY.test(sp.get('from') ?? '') ? sp.get('from')! : today
  const to = DAY.test(sp.get('to') ?? '') ? sp.get('to')! : today

  if (type === 'wallet') {
    const month = MONTH.test(sp.get('month') ?? '') ? sp.get('month')! : today.slice(0, 7)
    const rows = await walletStatement(month)
    return csv(`wallet-spend-${month}`, ['Employee ID', 'Name', 'Department', 'Orders', 'Amount (INR)'], rows.map((p) => [p.emp_code, p.name, p.dept, p.orders, r(p.amount)]))
  }
  if (type === 'daily') {
    const rows = await dailySummary(from, to)
    return csv(
      `day-close-${from}-to-${to}`,
      ['Day', 'Orders', 'Cash', 'UPI', 'Card', 'Wallet', 'Pay at counter (unpaid)', 'Gross', 'Discount', 'Net sales', 'Cancelled'],
      rows.map((d) => [d.day, d.orders, r(d.cash), r(d.upi), r(d.card), r(d.wallet), r(d.counter), r(d.gross), r(d.discount), r(d.net), d.cancelled]),
    )
  }
  if (type === 'dishes') {
    const rows = await q<{ name: string; category: string; qty: number; revenue: number }>(
      `SELECT d.name, c.name AS category, SUM(i.qty)::int AS qty, SUM(i.qty * i.price)::int AS revenue
       FROM order_items i JOIN orders o ON o.id = i.order_id JOIN dishes d ON d.id = i.dish_id JOIN categories c ON c.id = d.category_id
       WHERE o.status <> 'cancelled' AND o.day BETWEEN $1 AND $2 GROUP BY d.id, c.name ORDER BY 4 DESC`,
      [from, to],
    )
    return csv(`dish-sales-${from}-to-${to}`, ['Dish', 'Category', 'Quantity', 'Revenue (INR)'], rows.map((d) => [d.name, d.category, d.qty, r(d.revenue)]))
  }
  if (type === 'orders') {
    const rows = await q<{ id: number; token: number; day: string; created_at: string; status: string; channel: string; total: number; payment_mode: string; emp_code: string | null; name: string | null; items: string }>(
      `SELECT o.id, o.token, o.day, o.created_at, o.status, o.channel, o.total - o.discount AS total, o.payment_mode, c.emp_code, c.name,
              (SELECT string_agg(i.qty || 'x ' || i.name, '; ' ORDER BY i.id) FROM order_items i WHERE i.order_id = o.id) AS items
       FROM orders o LEFT JOIN customers c ON c.id = o.customer_id WHERE o.day BETWEEN $1 AND $2 ORDER BY o.created_at LIMIT 20000`,
      [from, to],
    )
    return csv(
      `orders-${from}-to-${to}`,
      ['Bill no', 'Token', 'Day', 'Time (UTC)', 'Status', 'Channel', 'Employee ID', 'Name', 'Items', 'Payment', 'Amount (INR)'],
      rows.map((o) => [o.id, o.token, o.day, o.created_at, o.status, o.channel, o.emp_code ?? '', o.name ?? 'Walk-in', o.items, o.payment_mode, r(o.total)]),
    )
  }
  return NextResponse.json({ error: 'Unknown report' }, { status: 400 })
}
