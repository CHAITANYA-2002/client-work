import 'server-only'
import { z } from 'zod'
import { one, q } from './db'
import { OrderError } from './orders'
import { STOCK_CATEGORIES, UNITS, mergeLines, roundQty, stockStatus, suggestReorder, unitRate, type MoveKind, type StockStatus } from './stock-math'
import { istNow } from './time'

// Every stock change is ONE SQL statement (data-modifying CTEs), so a half-done change can never
// leave the stock and its history disagreeing. Each outlet keeps its own stock: every read and write
// takes the outlet id, and an item or bill of another outlet is never touched.

export type StockItem = {
  id: number
  name: string
  unit: string
  category: string
  qty: number
  min_qty: number
  last_rate: number
  vendor: string
  active: boolean
  value: number
  status: StockStatus
  used_7d: number
}

const ITEM_COLS = `s.id, s.name, s.unit, s.category, s.qty::float8 AS qty, s.min_qty::float8 AS min_qty, s.last_rate, s.vendor, s.active`

export async function listStock(outlet: number, opts: { includeArchived?: boolean } = {}): Promise<StockItem[]> {
  const since = addDaysIso(-7)
  const rows = await q<Omit<StockItem, 'value' | 'status'>>(
    `SELECT ${ITEM_COLS},
            COALESCE((SELECT -SUM(m.qty) FROM stock_moves m WHERE m.item_id = s.id AND m.kind = 'use' AND m.day >= $1), 0)::float8 AS used_7d
     FROM stock_items s WHERE s.outlet_id = $3 ${opts.includeArchived ? '' : 'AND s.active'}
     ORDER BY array_position($2::text[], s.category), s.name`,
    [since, [...STOCK_CATEGORIES], outlet],
  )
  return rows.map((r) => ({ ...r, value: Math.round(Math.max(r.qty, 0) * r.last_rate), status: stockStatus(r.qty, r.min_qty) }))
}

export async function getStockItem(id: number, outlet: number) {
  const row = await one<Omit<StockItem, 'value' | 'status' | 'used_7d'>>(`SELECT ${ITEM_COLS} FROM stock_items s WHERE s.id = $1 AND s.outlet_id = $2`, [id, outlet])
  if (!row) return null
  const moves = await q<{ id: number; kind: MoveKind; qty: number; rate: number; amount: number; day: string; note: string; vendor: string | null; created_at: string }>(
    `SELECT m.id, m.kind, m.qty::float8 AS qty, m.rate, m.amount, m.day, m.note, p.vendor, m.created_at
     FROM stock_moves m LEFT JOIN purchases p ON p.id = m.purchase_id
     WHERE m.item_id = $1 ORDER BY m.created_at DESC, m.id DESC LIMIT 60`,
    [id],
  )
  return { ...row, status: stockStatus(row.qty, row.min_qty), moves }
}

function addDaysIso(n: number) {
  const d = new Date(`${istNow().day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

// ---- Items ----

export const itemInput = z.object({
  id: z.number().int().positive().optional(),
  name: z.string().trim().min(2, 'Name is too short').max(60),
  unit: z.enum(UNITS),
  category: z.enum(STOCK_CATEGORIES),
  min_qty: z.number().min(0).max(100000),
  opening_qty: z.number().min(0).max(100000).default(0),
  rate: z.number().int().min(0).max(10_000_000).default(0),
  active: z.boolean().default(true),
})
export type ItemInput = z.infer<typeof itemInput>

export async function saveStockItem(input: ItemInput, outlet: number) {
  const clash = await one(`SELECT id FROM stock_items WHERE lower(name) = lower($1) AND id <> $2 AND outlet_id = $3`, [input.name, input.id ?? 0, outlet])
  if (clash) throw new OrderError('An item with this name already exists.')
  if (input.id) {
    await q(`UPDATE stock_items SET name = $2, unit = $3, category = $4, min_qty = $5, active = $6, last_rate = CASE WHEN $7 > 0 THEN $7 ELSE last_rate END WHERE id = $1 AND outlet_id = $8`, [
      input.id,
      input.name,
      input.unit,
      input.category,
      roundQty(input.min_qty),
      input.active,
      input.rate,
      outlet,
    ])
    return input.id
  }
  const opening = roundQty(input.opening_qty)
  const row = await one<{ id: number }>(
    `WITH i AS (INSERT INTO stock_items (name, unit, category, min_qty, qty, last_rate, outlet_id) VALUES ($1, $2, $3, $4, $5, $6, $8) RETURNING id),
          m AS (INSERT INTO stock_moves (item_id, kind, qty, rate, amount, day, note)
                SELECT id, 'count', $5, $6, round($5 * $6)::int, $7, 'Opening stock' FROM i WHERE $5 > 0)
     SELECT id FROM i`,
    [input.name, input.unit, input.category, roundQty(input.min_qty), opening, input.rate, istNow().day, outlet],
  )
  return row!.id
}

// ---- Purchases ----

export const purchaseInput = z.object({
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  vendor: z.string().trim().min(2, 'Enter the supplier name').max(60),
  bill_no: z.string().trim().max(30).default(''),
  paid: z.boolean(),
  note: z.string().trim().max(140).default(''),
  lines: z
    .array(z.object({ itemId: z.number().int().positive(), qty: z.number().positive().max(100000), amount: z.number().int().min(1).max(100_000_000) }))
    .min(1, 'Add at least one item')
    .max(60),
})
export type PurchaseInput = z.infer<typeof purchaseInput>

/** Saves a supplier bill: stock goes up, each item remembers its latest rate and supplier. */
export async function recordPurchase(input: PurchaseInput, outlet: number) {
  if (input.day > istNow().day) throw new OrderError('The bill date cannot be in the future.')
  const lines = mergeLines(input.lines).map((l) => ({ item_id: l.itemId, qty: l.qty, amount: l.amount, rate: unitRate(l.amount, l.qty) }))
  const known = await q<{ id: number }>(`SELECT id FROM stock_items WHERE id = ANY($1::int[]) AND active AND outlet_id = $2`, [lines.map((l) => l.item_id), outlet])
  if (known.length !== lines.length) throw new OrderError('Some items are no longer in the stock list.')
  const total = lines.reduce((s, l) => s + l.amount, 0)
  const row = await one<{ id: number }>(
    `WITH p AS (INSERT INTO purchases (day, vendor, bill_no, total, paid, paid_at, note, outlet_id)
                VALUES ($1, $2, $3, $4, $5, CASE WHEN $5 THEN now() END, $6, $8) RETURNING id),
          l AS (SELECT * FROM jsonb_to_recordset($7::jsonb) AS x(item_id int, qty numeric, amount int, rate int)),
          m AS (INSERT INTO stock_moves (item_id, kind, qty, rate, amount, purchase_id, day)
                SELECT l.item_id, 'purchase', l.qty, l.rate, l.amount, p.id, $1 FROM l, p RETURNING id),
          u AS (UPDATE stock_items s SET qty = s.qty + l.qty, last_rate = l.rate, vendor = $2 FROM l WHERE s.id = l.item_id RETURNING s.id)
     SELECT id FROM p`,
    [input.day, input.vendor, input.bill_no, total, input.paid, input.note, JSON.stringify(lines), outlet],
  )
  return { id: row!.id, total }
}

/** Removes a bill entered by mistake. Refused if part of that stock has already been used. */
export async function deletePurchase(id: number, outlet: number) {
  const row = await one<{ deleted: number; short: number }>(
    `WITH lines AS (SELECT m.item_id, SUM(m.qty) AS q FROM stock_moves m JOIN purchases p ON p.id = m.purchase_id WHERE p.id = $1 AND p.outlet_id = $2 GROUP BY m.item_id),
          short AS (SELECT 1 FROM lines JOIN stock_items s ON s.id = lines.item_id WHERE s.qty < lines.q),
          u AS (UPDATE stock_items s SET qty = s.qty - lines.q FROM lines WHERE s.id = lines.item_id AND NOT EXISTS (SELECT 1 FROM short) RETURNING s.id),
          d AS (DELETE FROM purchases WHERE id = $1 AND outlet_id = $2 AND NOT EXISTS (SELECT 1 FROM short) RETURNING id)
     SELECT (SELECT COUNT(*) FROM d)::int AS deleted, (SELECT COUNT(*) FROM short)::int AS short`,
    [id, outlet],
  )
  if (row?.short) throw new OrderError('Some of this stock is already used. Fix it with a stock count instead.')
  if (!row?.deleted) throw new OrderError('Bill not found.')
}

export async function setPurchasePaid(id: number, paid: boolean, outlet: number) {
  await q(`UPDATE purchases SET paid = $2, paid_at = CASE WHEN $2 THEN now() END WHERE id = $1 AND outlet_id = $3`, [id, paid, outlet])
}

export type PurchaseRow = { id: number; day: string; vendor: string; bill_no: string; total: number; paid: boolean; note: string; items: string; lines: number }

export async function listPurchases(outlet: number, opts: { month?: string; vendor?: string; unpaid?: boolean } = {}): Promise<PurchaseRow[]> {
  return q<PurchaseRow>(
    `SELECT p.id, p.day, p.vendor, p.bill_no, p.total, p.paid, p.note,
            COALESCE((SELECT string_agg(s.name || ' ' || trim(trailing '.' FROM trim(trailing '0' FROM m.qty::text)) || ' ' || s.unit, ', ' ORDER BY m.id)
                      FROM stock_moves m JOIN stock_items s ON s.id = m.item_id WHERE m.purchase_id = p.id), '') AS items,
            (SELECT COUNT(*) FROM stock_moves m WHERE m.purchase_id = p.id)::int AS lines
     FROM purchases p
     WHERE p.outlet_id = $4 AND ($1 = '' OR p.day LIKE $1 || '%') AND ($2 = '' OR p.vendor = $2) AND (NOT $3 OR NOT p.paid)
     ORDER BY p.day DESC, p.id DESC LIMIT 300`,
    [opts.month ?? '', opts.vendor ?? '', opts.unpaid ?? false, outlet],
  )
}

/** Suppliers used at any outlet, so a new outlet can pick the same names. */
export async function vendorNames() {
  return (await q<{ vendor: string }>(`SELECT DISTINCT vendor FROM purchases ORDER BY vendor`)).map((r) => r.vendor)
}

// ---- Kitchen use, waste and stock counts ----

export const useInput = z.object({
  itemId: z.number().int().positive(),
  kind: z.enum(['use', 'waste', 'count']),
  qty: z.number().min(0).max(100000),
  note: z.string().trim().max(140).default(''),
})
export type UseInput = z.infer<typeof useInput>

/** Takes stock out (use, waste) or sets it to what was physically counted. */
export async function moveStock(input: UseInput, outlet: number) {
  const qty = roundQty(input.qty)
  const day = istNow().day
  if (input.kind === 'count') {
    const row = await one(
      `WITH old AS (SELECT id, qty AS before, last_rate FROM stock_items WHERE id = $1 AND outlet_id = $5 FOR UPDATE),
            u AS (UPDATE stock_items s SET qty = $2 FROM old WHERE s.id = old.id RETURNING s.id)
       INSERT INTO stock_moves (item_id, kind, qty, rate, amount, day, note)
       SELECT old.id, 'count', $2 - old.before, old.last_rate, round(($2 - old.before) * old.last_rate)::int, $3, $4 FROM old RETURNING id`,
      [input.itemId, qty, day, input.note || 'Physical count', outlet],
    )
    if (!row) throw new OrderError('Item not found.')
    return
  }
  if (qty <= 0) throw new OrderError('Enter how much.')
  const row = await one(
    `WITH u AS (UPDATE stock_items SET qty = qty - $2 WHERE id = $1 AND qty >= $2 AND outlet_id = $6 RETURNING id, last_rate)
     INSERT INTO stock_moves (item_id, kind, qty, rate, amount, day, note)
     SELECT id, $3, -$2, last_rate, round($2 * last_rate)::int, $4, $5 FROM u RETURNING id`,
    [input.itemId, qty, input.kind, day, input.note, outlet],
  )
  if (!row) {
    const item = await one<{ qty: number; unit: string }>(`SELECT qty::float8 AS qty, unit FROM stock_items WHERE id = $1 AND outlet_id = $2`, [input.itemId, outlet])
    if (!item) throw new OrderError('Item not found.')
    throw new OrderError(`Only ${roundQty(item.qty)} ${item.unit} in stock. If the count is wrong, use "Count" to fix it.`)
  }
}

// ---- Overview ----

export type ShoppingRow = { id: number; name: string; unit: string; qty: number; min_qty: number; buy: number; vendor: string; estimate: number }

export function shoppingList(items: StockItem[]): ShoppingRow[] {
  return items
    .filter((i) => i.status !== 'ok')
    .map((i) => {
      const buy = suggestReorder(i.qty, i.min_qty, i.unit)
      return { id: i.id, name: i.name, unit: i.unit, qty: i.qty, min_qty: i.min_qty, buy, vendor: i.vendor, estimate: Math.round(buy * i.last_rate) }
    })
    .filter((r) => r.buy > 0)
}

export async function inventoryMonth(month: string, outlet: number) {
  const [moves, purchases, sales, dues] = await Promise.all([
    q<{ kind: MoveKind; value: number }>(
      `SELECT m.kind, -SUM(m.amount)::int AS value FROM stock_moves m JOIN stock_items s ON s.id = m.item_id
       WHERE m.day LIKE $1 || '%' AND m.kind IN ('use', 'waste') AND s.outlet_id = $2 GROUP BY m.kind`,
      [month, outlet],
    ),
    one<{ total: number; bills: number }>(`SELECT COALESCE(SUM(total),0)::int AS total, COUNT(*)::int AS bills FROM purchases WHERE day LIKE $1 || '%' AND outlet_id = $2`, [month, outlet]),
    one<{ sales: number }>(`SELECT COALESCE(SUM(total - discount),0)::int AS sales FROM orders WHERE day LIKE $1 || '%' AND status <> 'cancelled' AND outlet_id = $2`, [month, outlet]),
    one<{ due: number; bills: number }>(`SELECT COALESCE(SUM(total),0)::int AS due, COUNT(*)::int AS bills FROM purchases WHERE NOT paid AND outlet_id = $1`, [outlet]),
  ])
  const used = moves.find((m) => m.kind === 'use')?.value ?? 0
  const wasted = moves.find((m) => m.kind === 'waste')?.value ?? 0
  return { used, wasted, bought: purchases?.total ?? 0, bills: purchases?.bills ?? 0, sales: sales?.sales ?? 0, due: dues?.due ?? 0, dueBills: dues?.bills ?? 0 }
}

export async function vendorSpend(month: string, outlet: number) {
  return q<{ vendor: string; total: number; bills: number; due: number }>(
    `SELECT vendor, SUM(total)::int AS total, COUNT(*)::int AS bills, COALESCE(SUM(total) FILTER (WHERE NOT paid),0)::int AS due
     FROM purchases WHERE day LIKE $1 || '%' AND outlet_id = $2 GROUP BY vendor ORDER BY total DESC`,
    [month, outlet],
  )
}

/** For the dashboard: how many groceries are at or below their minimum. */
export async function lowStockCount(outlet: number | null) {
  const row = await one<{ n: number }>(`SELECT COUNT(*)::int AS n FROM stock_items WHERE active AND qty <= min_qty AND ($1::int IS NULL OR outlet_id = $1)`, [outlet])
  return row?.n ?? 0
}
