import 'server-only'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { one, q } from './db'
import { OrderError } from './orders'

export type Outlet = { id: number; name: string; site: string; upi: string; fssai: string; active: boolean; sort: number }
export type OutletPins = Partial<Record<'cashier' | 'kitchen', string>>

const COLS = `id, name, site, upi, fssai, active, sort`

export async function listOutlets(includeClosed = false) {
  return q<Outlet>(`SELECT ${COLS} FROM outlets WHERE active OR $1 ORDER BY sort, id`, [includeClosed])
}

export async function getOutlet(id: number) {
  return one<Outlet>(`SELECT ${COLS} FROM outlets WHERE id = $1`, [id])
}

/** The outlet asked for if it is open, else the first open one. Every screen needs one to work with. */
export async function resolveOutlet(id: number | null | undefined): Promise<Outlet> {
  const list = await listOutlets()
  const found = list.find((o) => o.id === id) ?? list[0]
  if (!found) throw new Error('No open outlet.')
  return found
}

export async function outletPins(id: number): Promise<OutletPins> {
  const row = await one<{ pins: OutletPins }>(`SELECT pins FROM outlets WHERE id = $1`, [id])
  return row?.pins ?? {}
}

/** Bcrypt check of a PIN against this outlet's counter and kitchen PINs. */
export async function outletRoleForPin(id: number, pin: string, preferred?: 'cashier' | 'kitchen') {
  const pins = await outletPins(id)
  const order: ('cashier' | 'kitchen')[] = preferred === 'kitchen' ? ['kitchen', 'cashier'] : ['cashier', 'kitchen']
  for (const role of order) {
    const hash = pins[role]
    if (hash && (await bcrypt.compare(pin, hash))) return role
  }
  return null
}

export const outletInput = z.object({
  id: z.number().int().positive().optional(),
  name: z.string().trim().min(2, 'Name is too short').max(50),
  site: z.string().trim().max(80).default(''),
  upi: z
    .string()
    .trim()
    .max(60)
    .refine((v) => v === '' || /^[\w.-]{2,}@[\w.-]{2,}$/.test(v), 'UPI ID looks wrong (name@bank)')
    .default(''),
  fssai: z
    .string()
    .trim()
    .refine((v) => v === '' || /^\d{14}$/.test(v), 'FSSAI number has 14 digits')
    .default(''),
  active: z.boolean().default(true),
  cashierPin: z
    .string()
    .regex(/^(\d{4,6})?$/, 'PIN is 4 to 6 digits')
    .default(''),
  kitchenPin: z
    .string()
    .regex(/^(\d{4,6})?$/, 'PIN is 4 to 6 digits')
    .default(''),
  copyMenuFrom: z.number().int().positive().nullable().default(null),
  copyStockFrom: z.number().int().positive().nullable().default(null),
})
export type OutletInput = z.infer<typeof outletInput>

/** PINs must not clash with each other or with the owner's PIN, or a login could open the wrong screen. */
async function checkPins(input: OutletInput, managerHash: string | undefined) {
  const fresh = [input.cashierPin, input.kitchenPin].filter(Boolean)
  if (input.cashierPin && input.cashierPin === input.kitchenPin) throw new OrderError('Counter and kitchen PINs must be different.')
  for (const pin of fresh) if (managerHash && (await bcrypt.compare(pin, managerHash))) throw new OrderError('That PIN is the owner PIN. Pick another.')
  if (input.id) {
    const pins = await outletPins(input.id)
    if (input.cashierPin && !input.kitchenPin && pins.kitchen && (await bcrypt.compare(input.cashierPin, pins.kitchen))) throw new OrderError('That PIN is the kitchen PIN.')
    if (input.kitchenPin && !input.cashierPin && pins.cashier && (await bcrypt.compare(input.kitchenPin, pins.cashier))) throw new OrderError('That PIN is the counter PIN.')
  }
}

export async function saveOutlet(input: OutletInput, managerHash: string | undefined) {
  await checkPins(input, managerHash)
  const pinPatch: OutletPins = {}
  if (input.cashierPin) pinPatch.cashier = await bcrypt.hash(input.cashierPin, 10)
  if (input.kitchenPin) pinPatch.kitchen = await bcrypt.hash(input.kitchenPin, 10)

  if (input.id) {
    if (!input.active) {
      const open = await one<{ n: number }>(`SELECT COUNT(*)::int AS n FROM outlets WHERE active AND id <> $1`, [input.id])
      if (!open?.n) throw new OrderError('At least one outlet must stay open.')
    }
    await q(`UPDATE outlets SET name = $2, site = $3, upi = $4, fssai = $5, active = $6, pins = pins || $7::jsonb WHERE id = $1`, [
      input.id,
      input.name,
      input.site,
      input.upi,
      input.fssai,
      input.active,
      JSON.stringify(pinPatch),
    ])
    return { id: input.id, pinsChanged: Object.keys(pinPatch).length > 0 }
  }

  if (!input.cashierPin || !input.kitchenPin) throw new OrderError('Set a counter PIN and a kitchen PIN for the new outlet.')
  const row = await one<{ id: number }>(
    `INSERT INTO outlets (name, site, upi, fssai, pins, sort) VALUES ($1, $2, $3, $4, $5, (SELECT COALESCE(MAX(sort),0)+1 FROM outlets)) RETURNING id`,
    [input.name, input.site, input.upi, input.fssai, JSON.stringify(pinPatch)],
  )
  const id = row!.id
  if (input.copyMenuFrom) await copyMenu(input.copyMenuFrom, id)
  if (input.copyStockFrom) await copyStockList(input.copyStockFrom, id)
  return { id, pinsChanged: false }
}

/** A new outlet starts with a copy of another outlet's menu, which it can then change freely. */
export async function copyMenu(from: number, to: number) {
  await q(
    `WITH src AS (SELECT id, name, icon, sort FROM categories WHERE outlet_id = $1),
          made AS (INSERT INTO categories (name, icon, sort, outlet_id) SELECT name, icon, sort, $2 FROM src RETURNING id, name),
          map AS (SELECT src.id AS old_id, made.id AS new_id FROM src JOIN made ON made.name = src.name)
     INSERT INTO dishes (category_id, name, description, emoji, price, veg, station, prep_min, calories, shifts, tags, available, stock, outlet_id)
     SELECT map.new_id, d.name, d.description, d.emoji, d.price, d.veg, d.station, d.prep_min, d.calories, d.shifts, d.tags, TRUE, NULL, $2
     FROM dishes d JOIN map ON map.old_id = d.category_id WHERE d.outlet_id = $1 AND d.active`,
    [from, to],
  )
}

/** Same grocery list and minimums as another outlet, starting from empty shelves. */
export async function copyStockList(from: number, to: number) {
  await q(
    `INSERT INTO stock_items (name, unit, category, min_qty, last_rate, vendor, outlet_id)
     SELECT name, unit, category, min_qty, last_rate, vendor, $2 FROM stock_items WHERE outlet_id = $1 AND active
     ON CONFLICT DO NOTHING`,
    [from, to],
  )
}

export type OutletCompare = {
  id: number
  name: string
  site: string
  active: boolean
  revenue: number
  orders: number
  aov: number
  app: number
  rating: number
  live: number
  revenue_today: number
  orders_today: number
  bought: number
  used: number
  wasted: number
  low_stock: number
  dues: number
}

/** One row per outlet for the owner: sales, kitchen load and grocery cost side by side. */
export async function compareOutlets(from: string, to: string, today: string): Promise<OutletCompare[]> {
  return q<OutletCompare>(
    `SELECT o.id, o.name, o.site, o.active,
            COALESCE(s.revenue,0)::int AS revenue, COALESCE(s.orders,0)::int AS orders, COALESCE(s.aov,0)::float8 AS aov,
            COALESCE(s.app,0)::float8 AS app, COALESCE(s.rating,0)::float8 AS rating,
            COALESCE(t.revenue,0)::int AS revenue_today, COALESCE(t.orders,0)::int AS orders_today,
            (SELECT COUNT(*) FROM orders x WHERE x.outlet_id = o.id AND x.status IN ('new','preparing','ready') AND x.created_at > now() - interval '18 hours')::int AS live,
            COALESCE((SELECT SUM(p.total) FROM purchases p WHERE p.outlet_id = o.id AND p.day BETWEEN $1 AND $2),0)::int AS bought,
            COALESCE((SELECT -SUM(m.amount) FROM stock_moves m JOIN stock_items i ON i.id = m.item_id WHERE i.outlet_id = o.id AND m.kind = 'use' AND m.day BETWEEN $1 AND $2),0)::int AS used,
            COALESCE((SELECT -SUM(m.amount) FROM stock_moves m JOIN stock_items i ON i.id = m.item_id WHERE i.outlet_id = o.id AND m.kind = 'waste' AND m.day BETWEEN $1 AND $2),0)::int AS wasted,
            (SELECT COUNT(*) FROM stock_items i WHERE i.outlet_id = o.id AND i.active AND i.qty <= i.min_qty)::int AS low_stock,
            COALESCE((SELECT SUM(p.total) FROM purchases p WHERE p.outlet_id = o.id AND NOT p.paid),0)::int AS dues
     FROM outlets o
     LEFT JOIN LATERAL (
       SELECT SUM(x.total - x.discount) AS revenue, COUNT(*) AS orders, AVG(x.total - x.discount) AS aov,
              AVG(CASE WHEN x.channel = 'app' THEN 1 ELSE 0 END) AS app, AVG(x.rating) AS rating
       FROM orders x WHERE x.outlet_id = o.id AND x.status <> 'cancelled' AND x.day BETWEEN $1 AND $2) s ON TRUE
     LEFT JOIN LATERAL (
       SELECT SUM(x.total - x.discount) AS revenue, COUNT(*) AS orders
       FROM orders x WHERE x.outlet_id = o.id AND x.status <> 'cancelled' AND x.day = $3) t ON TRUE
     ORDER BY o.active DESC, o.sort, o.id`,
    [from, to, today],
  )
}
