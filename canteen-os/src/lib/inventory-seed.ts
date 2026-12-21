import type { QueryFn } from './db'
import { mulberry32 } from './sim'
import { WHOLE_UNITS, roundQty } from './stock-math'
import { addDays, istInstant, istNow } from './time'

// Demo only: a month of believable grocery buying and kitchen use for a busy office canteen.

type Seed = { name: string; unit: string; category: string; min: number; rate: number; perDay: number; vendor: string; every: number; perishable?: boolean }

const V = {
  kirana: 'Gupta Kirana Wholesale',
  sabzi: 'Sharma Sabzi Mandi',
  dairy: 'Shree Dairy Agency',
  chicken: 'Fresh Chicken Point',
  pack: 'City Packaging & Hygiene',
  gas: 'Shiv Gas Agency',
}

// rate is rupees per unit; perDay is the usual daily use; every is how often it is usually bought.
const ITEMS: Seed[] = [
  { name: 'Atta (wheat flour)', unit: 'kg', category: 'Grains & flour', min: 40, rate: 34, perDay: 14, vendor: V.kirana, every: 7 },
  { name: 'Basmati rice', unit: 'kg', category: 'Grains & flour', min: 30, rate: 95, perDay: 9, vendor: V.kirana, every: 7 },
  { name: 'Sona masoori rice', unit: 'kg', category: 'Grains & flour', min: 25, rate: 52, perDay: 7, vendor: V.kirana, every: 7 },
  { name: 'Maida', unit: 'kg', category: 'Grains & flour', min: 10, rate: 38, perDay: 3, vendor: V.kirana, every: 7 },
  { name: 'Besan', unit: 'kg', category: 'Grains & flour', min: 6, rate: 85, perDay: 1.5, vendor: V.kirana, every: 7 },
  { name: 'Suji (rava)', unit: 'kg', category: 'Grains & flour', min: 6, rate: 45, perDay: 1.8, vendor: V.kirana, every: 7 },
  { name: 'Poha', unit: 'kg', category: 'Grains & flour', min: 5, rate: 55, perDay: 1.6, vendor: V.kirana, every: 7 },
  { name: 'Toor dal', unit: 'kg', category: 'Dal & pulses', min: 12, rate: 150, perDay: 3.5, vendor: V.kirana, every: 7 },
  { name: 'Rajma', unit: 'kg', category: 'Dal & pulses', min: 6, rate: 140, perDay: 1.6, vendor: V.kirana, every: 7 },
  { name: 'Kabuli chana', unit: 'kg', category: 'Dal & pulses', min: 6, rate: 120, perDay: 1.8, vendor: V.kirana, every: 7 },
  { name: 'Urad dal', unit: 'kg', category: 'Dal & pulses', min: 8, rate: 130, perDay: 2.4, vendor: V.kirana, every: 7 },
  { name: 'Refined oil', unit: 'L', category: 'Oil & ghee', min: 25, rate: 145, perDay: 7, vendor: V.kirana, every: 5 },
  { name: 'Desi ghee', unit: 'kg', category: 'Oil & ghee', min: 3, rate: 560, perDay: 0.6, vendor: V.kirana, every: 7 },
  { name: 'Butter', unit: 'kg', category: 'Dairy', min: 3, rate: 520, perDay: 0.9, vendor: V.dairy, every: 3 },
  { name: 'Red chilli powder', unit: 'kg', category: 'Spices & masala', min: 2, rate: 320, perDay: 0.25, vendor: V.kirana, every: 14 },
  { name: 'Haldi (turmeric)', unit: 'kg', category: 'Spices & masala', min: 1.5, rate: 260, perDay: 0.18, vendor: V.kirana, every: 14 },
  { name: 'Garam masala', unit: 'kg', category: 'Spices & masala', min: 1, rate: 650, perDay: 0.1, vendor: V.kirana, every: 14 },
  { name: 'Salt', unit: 'kg', category: 'Spices & masala', min: 8, rate: 22, perDay: 1.6, vendor: V.kirana, every: 14 },
  { name: 'Sugar', unit: 'kg', category: 'Spices & masala', min: 15, rate: 44, perDay: 4, vendor: V.kirana, every: 7 },
  { name: 'Tea leaves', unit: 'kg', category: 'Packaged & drinks', min: 3, rate: 420, perDay: 0.7, vendor: V.kirana, every: 7 },
  { name: 'Filter coffee powder', unit: 'kg', category: 'Packaged & drinks', min: 1.5, rate: 720, perDay: 0.25, vendor: V.kirana, every: 7 },
  { name: 'Onion', unit: 'kg', category: 'Vegetables & fruit', min: 25, rate: 32, perDay: 14, vendor: V.sabzi, every: 2, perishable: true },
  { name: 'Tomato', unit: 'kg', category: 'Vegetables & fruit', min: 20, rate: 28, perDay: 11, vendor: V.sabzi, every: 2, perishable: true },
  { name: 'Potato', unit: 'kg', category: 'Vegetables & fruit', min: 25, rate: 24, perDay: 12, vendor: V.sabzi, every: 3, perishable: true },
  { name: 'Green chilli', unit: 'kg', category: 'Vegetables & fruit', min: 2, rate: 60, perDay: 0.8, vendor: V.sabzi, every: 2, perishable: true },
  { name: 'Coriander leaves', unit: 'kg', category: 'Vegetables & fruit', min: 1.5, rate: 80, perDay: 0.7, vendor: V.sabzi, every: 1, perishable: true },
  { name: 'Ginger-garlic paste', unit: 'kg', category: 'Spices & masala', min: 3, rate: 180, perDay: 0.9, vendor: V.kirana, every: 7 },
  { name: 'Milk', unit: 'L', category: 'Dairy', min: 40, rate: 58, perDay: 30, vendor: V.dairy, every: 1, perishable: true },
  { name: 'Paneer', unit: 'kg', category: 'Dairy', min: 8, rate: 360, perDay: 4, vendor: V.dairy, every: 2, perishable: true },
  { name: 'Curd', unit: 'kg', category: 'Dairy', min: 10, rate: 70, perDay: 6, vendor: V.dairy, every: 1, perishable: true },
  { name: 'Chicken (curry cut)', unit: 'kg', category: 'Meat & eggs', min: 10, rate: 240, perDay: 6, vendor: V.chicken, every: 2, perishable: true },
  { name: 'Eggs', unit: 'tray', category: 'Meat & eggs', min: 4, rate: 195, perDay: 2, vendor: V.chicken, every: 2 },
  { name: 'Maggi noodles', unit: 'pkt', category: 'Packaged & drinks', min: 40, rate: 14, perDay: 18, vendor: V.kirana, every: 7 },
  { name: 'Bread', unit: 'pkt', category: 'Packaged & drinks', min: 8, rate: 45, perDay: 5, vendor: V.dairy, every: 1, perishable: true },
  { name: 'Mineral water 1L', unit: 'pcs', category: 'Packaged & drinks', min: 48, rate: 14, perDay: 20, vendor: V.kirana, every: 7 },
  { name: 'Parcel boxes', unit: 'pcs', category: 'Disposables & cleaning', min: 250, rate: 6, perDay: 90, vendor: V.pack, every: 7 },
  { name: 'Paper plates', unit: 'pcs', category: 'Disposables & cleaning', min: 400, rate: 1.2, perDay: 160, vendor: V.pack, every: 7 },
  { name: 'Tissue paper', unit: 'pkt', category: 'Disposables & cleaning', min: 15, rate: 40, perDay: 6, vendor: V.pack, every: 7 },
  { name: 'LPG cylinder (19 kg)', unit: 'cylinder', category: 'Gas & fuel', min: 3, rate: 1750, perDay: 1, vendor: V.gas, every: 3 },
  { name: 'Dishwash liquid', unit: 'L', category: 'Disposables & cleaning', min: 5, rate: 110, perDay: 1.2, vendor: V.pack, every: 14 },
]

/** Items that end the demo running low, so the alert and shopping list have something to show. */
const END_LOW = ['Paneer', 'Refined oil', 'Tea leaves', 'Parcel boxes', 'Coriander leaves']

const DAYS = 30

/** Kitchens weigh to the nearest 100 g (or 50 g for small amounts) and count packets whole. */
function tidy(qty: number, unit: string) {
  if (WHOLE_UNITS.includes(unit)) return Math.max(1, Math.round(qty))
  const step = qty < 1 ? 0.05 : 0.1
  return roundQty(Math.max(step, Math.round(qty / step) * step))
}

async function insertRows(query: QueryFn, table: string, columns: string[], rows: unknown[][]) {
  const per = Math.max(1, Math.floor(20_000 / columns.length))
  for (let start = 0; start < rows.length; start += per) {
    const chunk = rows.slice(start, start + per)
    const params: unknown[] = []
    const values = chunk.map((row) => `(${row.map((v) => (params.push(v), `$${params.length}`)).join(',')})`)
    await query(`INSERT INTO ${table} (${columns.join(',')}) VALUES ${values.join(',')}`, params)
  }
}

/**
 * A month of stock history for one outlet. scale shrinks a smaller outlet's minimums and daily use;
 * ids continue after what is already in the tables, so outlets can be seeded one after another.
 */
export async function seedInventory(query: QueryFn, outletId = 1, scale = 1) {
  const rand = mulberry32(20261221 + outletId)
  const today = istNow().day
  const start = addDays(today, -DAYS)
  const items = ITEMS.map((i) => (scale === 1 ? i : { ...i, min: tidy(i.min * scale, i.unit), perDay: tidy(i.perDay * scale, i.unit) }))
  const firstItem = Number((await query(`SELECT COALESCE(MAX(id),0)::int AS n FROM stock_items`))[0].n)
  const firstBill = Number((await query(`SELECT COALESCE(MAX(id),0)::int AS n FROM purchases`))[0].n)
  const itemId = (i: number) => firstItem + i + 1
  const qty = items.map((i) => roundQty(i.min * 2.2))
  const rate = items.map((i) => Math.round(i.rate * 100))
  const purchases: unknown[][] = []
  const moves: unknown[][] = []
  const at = (day: string, minutes: number) => istInstant(day, minutes).toISOString()

  // Opening stock, counted the day before the month starts.
  items.forEach((item, i) => moves.push([itemId(i), 'count', qty[i], rate[i], Math.round(qty[i] * rate[i]), null, addDays(start, -1), 'Opening stock', at(addDays(start, -1), 20 * 60)]))

  for (let d = 0; d <= DAYS; d++) {
    const day = addDays(start, d)
    // Morning: suppliers deliver. One bill per supplier per day.
    const bills = new Map<string, { lines: { i: number; q: number; amount: number }[] }>()
    items.forEach((item, i) => {
      const due = d % item.every === i % item.every
      const low = qty[i] < item.min * 1.3
      if (!(due || low) || (!due && rand() < 0.3)) return
      const target = item.min * (item.perishable ? 1.6 : 2.6)
      const buy = roundQty(Math.max(target - qty[i], 0))
      if (buy < item.min * 0.3) return
      const whole = WHOLE_UNITS.includes(item.unit) ? Math.ceil(buy) : Math.ceil(buy * 2) / 2
      rate[i] = Math.round(item.rate * 100 * (0.94 + rand() * 0.12))
      const bill = bills.get(item.vendor) ?? { lines: [] }
      bill.lines.push({ i, q: whole, amount: Math.round(whole * rate[i]) })
      bills.set(item.vendor, bill)
      qty[i] = roundQty(qty[i] + whole)
    })
    for (const [vendor, bill] of bills) {
      const id = firstBill + purchases.length + 1
      const total = bill.lines.reduce((s, l) => s + l.amount, 0)
      const age = DAYS - d
      // Older bills are settled; the wholesaler gives a week's credit, so recent kirana bills are still due.
      const paid = vendor === V.kirana ? age > 7 : age > 1 || vendor === V.sabzi
      purchases.push([id, outletId, day, vendor, `${vendor.slice(0, 2).toUpperCase()}-${1000 + id}`, total, paid, paid ? at(day, 11 * 60) : null, '', at(day, 8 * 60 + bills.size * 7)])
      for (const l of bill.lines) moves.push([itemId(l.i), 'purchase', l.q, Math.round(l.amount / l.q), l.amount, id, day, '', at(day, 8 * 60 + 5)])
    }
    // Night: the kitchen records the day's use, and anything thrown away.
    items.forEach((item, i) => {
      const used = Math.min(tidy(item.perDay * (0.8 + rand() * 0.4), item.unit), qty[i])
      if (used > 0) {
        qty[i] = roundQty(qty[i] - used)
        moves.push([itemId(i), 'use', -used, rate[i], -Math.round(used * rate[i]), null, day, '', at(day, 22 * 60 + 30)])
      }
      if (item.perishable && rand() < 0.12) {
        const waste = Math.min(tidy(item.perDay * 0.08, item.unit), qty[i])
        if (waste > 0) {
          qty[i] = roundQty(qty[i] - waste)
          moves.push([itemId(i), 'waste', -waste, rate[i], -Math.round(waste * rate[i]), null, day, 'Spoiled', at(day, 22 * 60 + 40)])
        }
      }
    })
  }

  // Today: a few items have run down to below their minimum.
  items.forEach((item, i) => {
    if (!END_LOW.includes(item.name) || qty[i] <= item.min * 0.6) return
    const extra = tidy(qty[i] - item.min * (item.name === 'Coriander leaves' ? 0.2 : 0.6), item.unit)
    qty[i] = roundQty(qty[i] - extra)
    moves.push([itemId(i), 'use', -extra, rate[i], -Math.round(extra * rate[i]), null, today, '', at(today, 13 * 60)])
  })

  await insertRows(
    query,
    'stock_items',
    ['id', 'outlet_id', 'name', 'unit', 'category', 'qty', 'min_qty', 'last_rate', 'vendor'],
    items.map((item, i) => [itemId(i), outletId, item.name, item.unit, item.category, qty[i], item.min, rate[i], item.vendor]),
  )
  await insertRows(query, 'purchases', ['id', 'outlet_id', 'day', 'vendor', 'bill_no', 'total', 'paid', 'paid_at', 'note', 'created_at'], purchases)
  await insertRows(query, 'stock_moves', ['item_id', 'kind', 'qty', 'rate', 'amount', 'purchase_id', 'day', 'note', 'created_at'], moves)
  for (const table of ['stock_items', 'purchases', 'stock_moves']) {
    await query(`SELECT setval(pg_get_serial_sequence('${table}','id'), GREATEST((SELECT COALESCE(MAX(id),0) FROM ${table}), 1))`)
  }
}

export async function seedInventoryIfEmpty(query: QueryFn, outletId: number, scale: number) {
  const outlet = await query(`SELECT id FROM outlets WHERE id = $1`, [outletId])
  if (!outlet.length) return
  const rows = await query(`SELECT COUNT(*)::int AS n FROM stock_items WHERE outlet_id = $1`, [outletId])
  if (!Number(rows[0]?.n)) await seedInventory(query, outletId, scale)
}
