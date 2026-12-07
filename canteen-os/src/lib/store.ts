import 'server-only'
import { one, q } from './db'
import { DEFAULT_CANTEEN } from './seed'

export type Canteen = typeof DEFAULT_CANTEEN

export async function getCanteen(): Promise<Canteen> {
  const row = await one<{ value: Canteen }>(`SELECT value FROM settings WHERE key = 'canteen'`)
  return { ...DEFAULT_CANTEEN, ...(row?.value ?? {}) }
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

export async function listCategories() {
  return q<Category>(`SELECT id, name, icon, sort FROM categories ORDER BY sort, id`)
}

export async function listDishes(includeInactive = false) {
  return q<Dish>(
    `SELECT d.id, d.category_id, d.name, d.description, d.emoji, d.price, d.veg, d.station, d.prep_min, d.calories, d.shifts, d.tags, d.available, d.stock, d.active
     FROM dishes d JOIN categories c ON c.id = d.category_id
     WHERE d.active OR $1 ORDER BY c.sort, d.id`,
    [includeInactive],
  )
}

export async function setAvailability(id: number, available: boolean) {
  // Turning a sold-out batch item back on without a new count makes it unlimited again.
  await q(`UPDATE dishes SET available = $2, stock = CASE WHEN $2 AND stock = 0 THEN NULL ELSE stock END WHERE id = $1`, [id, available])
}

export async function setStock(id: number, stock: number | null) {
  await q(`UPDATE dishes SET stock = $2, available = CASE WHEN $2::int IS NULL THEN available ELSE $2::int > 0 END WHERE id = $1`, [id, stock])
}

export type DishInput = Omit<Dish, 'id' | 'active'> & { id?: number }

export async function saveDish(input: DishInput) {
  const params = [input.category_id, input.name, input.description, input.emoji, input.price, input.veg, input.station, input.prep_min, input.calories, `{${input.shifts.join(',')}}`, input.available, input.stock, `{${input.tags.join(',')}}`]
  if (input.id) {
    await q(
      `UPDATE dishes SET category_id=$1, name=$2, description=$3, emoji=$4, price=$5, veg=$6, station=$7, prep_min=$8, calories=$9, shifts=$10, available=$11, stock=$12, tags=$13 WHERE id=$14`,
      [...params, input.id],
    )
    return input.id
  }
  const row = await one<{ id: number }>(
    `INSERT INTO dishes (category_id, name, description, emoji, price, veg, station, prep_min, calories, shifts, available, stock, tags)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id`,
    params,
  )
  return row!.id
}

export async function archiveDish(id: number) {
  await q(`UPDATE dishes SET active = FALSE, available = FALSE WHERE id = $1`, [id])
}

export async function addCategory(name: string, icon: string) {
  await q(`INSERT INTO categories (name, icon, sort) VALUES ($1, $2, (SELECT COALESCE(MAX(sort),0)+1 FROM categories))`, [name, icon])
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
