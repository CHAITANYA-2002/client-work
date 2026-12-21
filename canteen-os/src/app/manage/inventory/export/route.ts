import { NextResponse } from 'next/server'
import { managerScope, requireStaff } from '@/lib/auth'
import { csv } from '@/lib/csv'
import { q } from '@/lib/db'
import { istNow } from '@/lib/time'

export const dynamic = 'force-dynamic'

const MONTH = /^\d{4}-\d{2}$/
const r = (paise: number) => (paise / 100).toFixed(2)

/** Purchase register for the accountant: one row per bill line. */
export async function GET(req: Request) {
  try {
    await requireStaff('manager')
  } catch {
    return NextResponse.json({ error: 'Please sign in.' }, { status: 401 })
  }
  const asked = new URL(req.url).searchParams.get('month') ?? ''
  const month = MONTH.test(asked) ? asked : istNow().day.slice(0, 7)
  const outlet = await managerScope()
  const rows = await q<{ outlet: string; day: string; vendor: string; bill_no: string; paid: boolean; item: string; category: string; qty: number; unit: string; rate: number; amount: number }>(
    `SELECT ot.name AS outlet, p.day, p.vendor, p.bill_no, p.paid, s.name AS item, s.category, m.qty::float8 AS qty, s.unit, m.rate, m.amount
     FROM purchases p JOIN stock_moves m ON m.purchase_id = p.id JOIN stock_items s ON s.id = m.item_id JOIN outlets ot ON ot.id = p.outlet_id
     WHERE p.day LIKE $1 || '%' AND ($2::int IS NULL OR p.outlet_id = $2) ORDER BY ot.sort, p.day, p.id, m.id`,
    [month, outlet],
  )
  return csv(
    `purchases-${month}`,
    ['Outlet', 'Date', 'Supplier', 'Bill no', 'Paid', 'Item', 'Category', 'Quantity', 'Unit', 'Rate (₹)', 'Amount (₹)'],
    rows.map((x) => [x.outlet, x.day, x.vendor, x.bill_no, x.paid ? 'Yes' : 'No', x.item, x.category, x.qty, x.unit, r(x.rate), r(x.amount)]),
  )
}
