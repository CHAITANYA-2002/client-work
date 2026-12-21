import 'server-only'
import { one, q } from './db'
import { DEFAULT_CANTEEN } from './seed'

export type Canteen = typeof DEFAULT_CANTEEN

/**
 * Brand and tax settings, shared by all outlets. Given an outlet, its own name, address, UPI and FSSAI
 * replace the shared ones (blank outlet fields fall back to the shared value).
 */
export async function getCanteen(outletId?: number): Promise<Canteen & { brand: string; outletId: number | null }> {
  const row = await one<{ value: Canteen }>(`SELECT value FROM settings WHERE key = 'canteen'`)
  const base = { ...DEFAULT_CANTEEN, ...(row?.value ?? {}) }
  if (!outletId) return { ...base, brand: base.name, outletId: null }
  const o = await one<{ name: string; site: string; upi: string; fssai: string }>(`SELECT name, site, upi, fssai FROM outlets WHERE id = $1`, [outletId])
  if (!o) return { ...base, brand: base.name, outletId: null }
  return { ...base, brand: base.name, outletId, name: o.name, site: o.site || base.site, upi: o.upi || base.upi, fssai: o.fssai || base.fssai }
}

export async function saveCanteen(value: Canteen) {
  await q(`INSERT INTO settings (key, value) VALUES ('canteen', $1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [JSON.stringify(value)])
}

export type Category = { id: number; name: string; icon: string; sort: number }

export type Dish = {
  id: number
  category_id: number
  name: string
  description: string
  emoji: string
  price: number
  veg: boolean
  station: string
  prep_min: number
  calories: number
  shifts: string[]
  tags: string[]
  available: boolean
  stock: number | null
  active: boolean
}

// Every outlet has its own menu: categories and dishes are always read and written for one outlet.

export async function listCategories(outletId: number) {
  return q<Category>(`SELECT id, name, icon, sort FROM categories WHERE outlet_id = $1 ORDER BY sort, id`, [outletId])
}

export async function listDishes(outletId: number, includeInactive = false) {
  return q<Dish>(
    `SELECT d.id, d.category_id, d.name, d.description, d.emoji, d.price, d.veg, d.station, d.prep_min, d.calories, d.shifts, d.tags, d.available, d.stock, d.active
     FROM dishes d JOIN categories c ON c.id = d.category_id
     WHERE d.outlet_id = $1 AND (d.active OR $2) ORDER BY c.sort, d.id`,
    [outletId, includeInactive],
  )
}

export async function setAvailability(id: number, available: boolean, outletId: number) {
  // Turning a sold-out batch item back on without a new count makes it unlimited again.
  await q(`UPDATE dishes SET available = $2, stock = CASE WHEN $2 AND stock = 0 THEN NULL ELSE stock END WHERE id = $1 AND outlet_id = $3`, [id, available, outletId])
}

export async function setStock(id: number, stock: number | null, outletId: number) {
  await q(`UPDATE dishes SET stock = $2, available = CASE WHEN $2::int IS NULL THEN available ELSE $2::int > 0 END WHERE id = $1 AND outlet_id = $3`, [id, stock, outletId])
}

export type DishInput = Omit<Dish, 'id' | 'active'> & { id?: number }

export async function saveDish(input: DishInput, outletId: number) {
  const category = await one(`SELECT id FROM categories WHERE id = $1 AND outlet_id = $2`, [input.category_id, outletId])
  if (!category) throw new Error('Category belongs to another outlet.')
  const params = [input.category_id, input.name, input.description, input.emoji, input.price, input.veg, input.station, input.prep_min, input.calories, `{${input.shifts.join(',')}}`, input.available, input.stock, `{${input.tags.join(',')}}`]
  if (input.id) {
    await q(
      `UPDATE dishes SET category_id=$1, name=$2, description=$3, emoji=$4, price=$5, veg=$6, station=$7, prep_min=$8, calories=$9, shifts=$10, available=$11, stock=$12, tags=$13 WHERE id=$14 AND outlet_id=$15`,
      [...params, input.id, outletId],
    )
    return input.id
  }
  const row = await one<{ id: number }>(
    `INSERT INTO dishes (category_id, name, description, emoji, price, veg, station, prep_min, calories, shifts, available, stock, tags, outlet_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING id`,
    [...params, outletId],
  )
  return row!.id
}

export async function archiveDish(id: number, outletId: number) {
  await q(`UPDATE dishes SET active = FALSE, available = FALSE WHERE id = $1 AND outlet_id = $2`, [id, outletId])
}

export async function addCategory(name: string, icon: string, outletId: number) {
  await q(`INSERT INTO categories (name, icon, sort, outlet_id) VALUES ($1, $2, (SELECT COALESCE(MAX(sort),0)+1 FROM categories WHERE outlet_id = $3), $3)`, [name, icon, outletId])
}

export type DishStats = { id: number; rating: number | null; ratings: number; sold: number }

let statsCache: { at: number; rows: DishStats[] } | null = null

/** Rating and quantity sold per dish over the last 30 days; cached for a minute per instance. */
export async function dishStats(): Promise<DishStats[]> {
  if (statsCache && Date.now() - statsCache.at < 60_000) return statsCache.rows
  const rows = await q<DishStats>(
    `SELECT i.dish_id AS id,
            ROUND(AVG(o.rating)::numeric, 1)::float AS rating,
            COUNT(o.rating)::int AS ratings,
            SUM(i.qty)::int AS sold
     FROM order_items i JOIN orders o ON o.id = i.order_id
     WHERE o.status <> 'cancelled' AND o.created_at > now() - interval '30 days'
     GROUP BY i.dish_id`,
  )
  statsCache = { at: Date.now(), rows }
  return rows
}
