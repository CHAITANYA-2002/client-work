import 'server-only'
import { q } from './db'
import { addDays, istNow, weekday } from './time'

export const RANGES = { today: 1, '7d': 7, '30d': 30 } as const
export type RangeKey = keyof typeof RANGES

const IST = `((o.created_at AT TIME ZONE 'UTC') + interval '330 minutes')`
const LIVE = `o.status <> 'cancelled'`

/** null = every outlet together (the owner's view); a number = that outlet only. */
export type Scope = number | null

export function rangeDays(key: RangeKey) {
  const today = istNow().day
  const n = RANGES[key]
  const from = addDays(today, -(n - 1))
  // "Today" is compared with the same weekday last week, up to the same time of day.
  if (key === 'today') {
    const lastWeek = addDays(today, -7)
    return { from, to: today, prevFrom: lastWeek, prevTo: lastWeek, cutoff: new Date(Date.now() - 7 * 86_400_000).toISOString(), n }
  }
  return { from, to: today, prevFrom: addDays(from, -n), prevTo: addDays(from, -1), cutoff: new Date().toISOString(), n }
}

type Kpi = { revenue: number; orders: number; aov: number; prep: number; rating: number; app: number; customers: number }

async function kpis(outlet: Scope, from: string, to: string, cutoff?: string): Promise<Kpi> {
  const [row] = await q<Kpi>(
    `SELECT COALESCE(SUM(o.total - o.discount),0)::int AS revenue, COUNT(*)::int AS orders,
            COALESCE(AVG(o.total - o.discount),0)::float8 AS aov,
            COALESCE(AVG(EXTRACT(EPOCH FROM (o.ready_at - o.created_at)) / 60) FILTER (WHERE o.ready_at IS NOT NULL),0)::float8 AS prep,
            COALESCE(AVG(o.rating),0)::float8 AS rating,
            COALESCE(AVG(CASE WHEN o.channel = 'app' THEN 1 ELSE 0 END),0)::float8 AS app,
            COUNT(DISTINCT o.customer_id)::int AS customers
     FROM orders o WHERE ${LIVE} AND o.day BETWEEN $1 AND $2 AND ($3::timestamptz IS NULL OR o.created_at <= $3::timestamptz) AND ($4::int IS NULL OR o.outlet_id = $4)`,
    [from, to, cutoff ?? null, outlet],
  )
  return row
}

export async function dashboard(key: RangeKey, outlet: Scope = null) {
  const r = rangeDays(key)
  const today = r.to
  const chartFrom = addDays(today, -29)
  const tomorrow = addDays(today, 1)
  const sameDays = [1, 2, 3, 4].map((w) => addDays(tomorrow, -7 * w))

  const [now, prev, daily, heat, payments, dishes, categories, depts, shiftsRows, live, forecast] = await Promise.all([
    kpis(outlet, r.from, r.to),
    kpis(outlet, r.prevFrom, r.prevTo, r.cutoff),
    q<{ day: string; revenue: number; orders: number }>(
      `SELECT o.day, SUM(o.total - o.discount)::int AS revenue, COUNT(*)::int AS orders FROM orders o
       WHERE ${LIVE} AND o.day BETWEEN $1 AND $2 AND ($3::int IS NULL OR o.outlet_id = $3) GROUP BY o.day ORDER BY o.day`,
      [chartFrom, today, outlet],
    ),
    q<{ dow: number; hour: number; orders: number }>(
      `SELECT EXTRACT(DOW FROM ${IST})::int AS dow, EXTRACT(HOUR FROM ${IST})::int AS hour, COUNT(*)::int AS orders
       FROM orders o WHERE ${LIVE} AND o.day BETWEEN $1 AND $2 AND ($3::int IS NULL OR o.outlet_id = $3) GROUP BY 1, 2`,
      [addDays(today, -27), today, outlet],
    ),
    q<{ mode: string; revenue: number; orders: number }>(
      `SELECT o.payment_mode AS mode, SUM(o.total - o.discount)::int AS revenue, COUNT(*)::int AS orders FROM orders o
       WHERE ${LIVE} AND o.day BETWEEN $1 AND $2 AND ($3::int IS NULL OR o.outlet_id = $3) GROUP BY 1 ORDER BY 2 DESC`,
      [r.from, r.to, outlet],
    ),
    q<{ id: number; name: string; emoji: string; veg: boolean; category: string; available: boolean; stock: number | null; qty: number; revenue: number; prev_qty: number; rating: number | null; ratings: number }>(
      `SELECT d.id, d.name, d.emoji, d.veg, c.name || CASE WHEN $7::int IS NULL THEN ' · ' || ot.name ELSE '' END AS category, d.available, d.stock,
              COALESCE(SUM(i.qty) FILTER (WHERE o.day BETWEEN $1 AND $2),0)::int AS qty,
              COALESCE(SUM(i.qty * i.price) FILTER (WHERE o.day BETWEEN $1 AND $2),0)::int AS revenue,
              COALESCE(SUM(i.qty) FILTER (WHERE o.day BETWEEN $3 AND $4 AND o.created_at <= $6::timestamptz),0)::int AS prev_qty,
              AVG(o.rating) FILTER (WHERE o.day BETWEEN $5 AND $2)::float8 AS rating,
              COUNT(o.rating) FILTER (WHERE o.day BETWEEN $5 AND $2)::int AS ratings
       FROM dishes d JOIN categories c ON c.id = d.category_id JOIN outlets ot ON ot.id = d.outlet_id
       LEFT JOIN order_items i ON i.dish_id = d.id
       LEFT JOIN orders o ON o.id = i.order_id AND ${LIVE} AND o.day BETWEEN LEAST($3, $5) AND $2
       WHERE d.active AND ($7::int IS NULL OR d.outlet_id = $7) GROUP BY d.id, c.name, c.sort, ot.name ORDER BY revenue DESC, c.sort`,
      [r.from, r.to, r.prevFrom, r.prevTo, addDays(today, -29), r.cutoff, outlet],
    ),
    q<{ name: string; icon: string; revenue: number; qty: number }>(
      `SELECT c.name, c.icon, COALESCE(SUM(i.qty * i.price),0)::int AS revenue, COALESCE(SUM(i.qty),0)::int AS qty
       FROM order_items i JOIN orders o ON o.id = i.order_id JOIN dishes d ON d.id = i.dish_id JOIN categories c ON c.id = d.category_id
       WHERE ${LIVE} AND o.day BETWEEN $1 AND $2 AND ($3::int IS NULL OR o.outlet_id = $3) GROUP BY c.name, c.icon ORDER BY 3 DESC`,
      [r.from, r.to, outlet],
    ),
    q<{ dept: string; revenue: number; people: number }>(
      `SELECT COALESCE(c.dept, 'Walk-in') AS dept, SUM(o.total - o.discount)::int AS revenue, COUNT(DISTINCT o.customer_id)::int AS people
       FROM orders o LEFT JOIN customers c ON c.id = o.customer_id WHERE ${LIVE} AND o.day BETWEEN $1 AND $2 AND ($3::int IS NULL OR o.outlet_id = $3) GROUP BY 1 ORDER BY 2 DESC`,
      [r.from, r.to, outlet],
    ),
    q<{ hour: number; revenue: number }>(
      `SELECT EXTRACT(HOUR FROM ${IST})::int AS hour, SUM(o.total - o.discount)::int AS revenue FROM orders o
       WHERE ${LIVE} AND o.day BETWEEN $1 AND $2 AND ($3::int IS NULL OR o.outlet_id = $3) GROUP BY 1`,
      [r.from, r.to, outlet],
    ),
    q<{ active: number; ready: number; soldout: number }>(
      `SELECT (SELECT COUNT(*) FROM orders WHERE status IN ('new','preparing') AND created_at > now() - interval '18 hours' AND ($1::int IS NULL OR outlet_id = $1))::int AS active,
              (SELECT COUNT(*) FROM orders WHERE status = 'ready' AND created_at > now() - interval '18 hours' AND ($1::int IS NULL OR outlet_id = $1))::int AS ready,
              (SELECT COUNT(*) FROM dishes WHERE active AND NOT available AND ($1::int IS NULL OR outlet_id = $1))::int AS soldout`,
      [outlet],
    ),
    q<{ dish_id: number; qty: number }>(
      `SELECT i.dish_id, (SUM(i.qty)::float8 / 4) AS qty FROM order_items i JOIN orders o ON o.id = i.order_id
       WHERE ${LIVE} AND o.day = ANY($1::text[]) AND ($2::int IS NULL OR o.outlet_id = $2) GROUP BY 1`,
      [sameDays, outlet],
    ),
  ])

  const fc = new Map(forecast.map((f) => [f.dish_id, Math.ceil(Number(f.qty) * 1.1)]))
  return {
    range: r,
    key,
    outlet,
    now,
    prev,
    daily,
    heat,
    payments,
    dishes: dishes.map((d) => ({ ...d, forecast: fc.get(d.id) ?? 0 })),
    categories,
    depts,
    hours: shiftsRows,
    live: live[0],
    tomorrow,
    tomorrowWeekday: weekday(tomorrow),
  }
}

export type Dashboard = Awaited<ReturnType<typeof dashboard>>

/** Wallet spend for one month, per employee. */
export async function walletStatement(month: string, outlet: Scope = null) {
  return q<{ emp_code: string; name: string; dept: string; orders: number; amount: number }>(
    `SELECT c.emp_code, c.name, c.dept, COUNT(*)::int AS orders, SUM(o.total - o.discount)::int AS amount
     FROM orders o JOIN customers c ON c.id = o.customer_id
     WHERE o.payment_mode = 'wallet' AND ${LIVE} AND left(o.day, 7) = $1 AND ($2::int IS NULL OR o.outlet_id = $2)
     GROUP BY c.id ORDER BY c.dept, c.name`,
    [month, outlet],
  )
}

export async function dailySummary(from: string, to: string, outlet: Scope = null) {
  return q<{ day: string; orders: number; gross: number; discount: number; net: number; cash: number; upi: number; card: number; wallet: number; counter: number; cancelled: number }>(
    `SELECT o.day, COUNT(*) FILTER (WHERE ${LIVE})::int AS orders,
            COALESCE(SUM(o.total) FILTER (WHERE ${LIVE}),0)::int AS gross,
            COALESCE(SUM(o.discount) FILTER (WHERE ${LIVE}),0)::int AS discount,
            COALESCE(SUM(o.total - o.discount) FILTER (WHERE ${LIVE}),0)::int AS net,
            COALESCE(SUM(o.total - o.discount) FILTER (WHERE ${LIVE} AND o.payment_mode = 'cash'),0)::int AS cash,
            COALESCE(SUM(o.total - o.discount) FILTER (WHERE ${LIVE} AND o.payment_mode = 'upi'),0)::int AS upi,
            COALESCE(SUM(o.total - o.discount) FILTER (WHERE ${LIVE} AND o.payment_mode = 'card'),0)::int AS card,
            COALESCE(SUM(o.total - o.discount) FILTER (WHERE ${LIVE} AND o.payment_mode = 'wallet'),0)::int AS wallet,
            COALESCE(SUM(o.total - o.discount) FILTER (WHERE ${LIVE} AND o.payment_mode = 'counter'),0)::int AS counter,
            COUNT(*) FILTER (WHERE o.status = 'cancelled')::int AS cancelled
     FROM orders o WHERE o.day BETWEEN $1 AND $2 AND ($3::int IS NULL OR o.outlet_id = $3) GROUP BY o.day ORDER BY o.day DESC`,
    [from, to, outlet],
  )
}
