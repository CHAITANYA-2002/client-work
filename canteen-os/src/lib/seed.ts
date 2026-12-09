import bcrypt from 'bcryptjs'
import { CATEGORIES, DISHES, employeeNames } from './catalog'
import type { QueryFn } from './db'
import { DEPTS } from './shifts'
import { generateOrders, mulberry32, type SimCustomer, type SimDish, type SimItem, type SimOrder } from './sim'
import { addDays, istInstant, istNow } from './time'

const HISTORY_DAYS = 64
const MAX_GAP_MS = 3 * 86_400_000
/** Bump when the sample menu or data shape changes: every database rebuilds its demo data once. */
export const SEED_VERSION = 2

export const DEFAULT_CANTEEN = {
  name: 'Corporate Campus Canteen',
  site: 'Tower B · Ground floor',
  gst: 5,
  upi: 'yourcanteen@upi',
  gstin: '',
  fssai: '',
}

/** Multi-row INSERT in chunks that stay well under the 65k parameter limit. */
async function insertRows(query: QueryFn, table: string, columns: string[], rows: unknown[][]) {
  const per = Math.max(1, Math.floor(20_000 / columns.length))
  for (let start = 0; start < rows.length; start += per) {
    const chunk = rows.slice(start, start + per)
    const params: unknown[] = []
    const values = chunk.map((row) => `(${row.map((v) => (params.push(v), `$${params.length}`)).join(',')})`)
    await query(`INSERT INTO ${table} (${columns.join(',')}) VALUES ${values.join(',')}`, params)
  }
}

async function syncSequences(query: QueryFn) {
  for (const table of ['categories', 'dishes', 'customers', 'orders', 'order_items', 'wallet_txns']) {
    await query(`SELECT setval(pg_get_serial_sequence('${table}','id'), GREATEST((SELECT COALESCE(MAX(id),0) FROM ${table}), 1))`)
  }
}

async function putSetting(query: QueryFn, key: string, value: unknown) {
  await query(`INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [key, JSON.stringify(value)])
}

const SCORE = new Map(DISHES.map((d) => [d.name, { pop: d.pop, q: d.q }]))

async function loadSimDishes(query: QueryFn): Promise<(SimDish & { name: string })[]> {
  const rows = await query(`SELECT id, name, price, station, shifts, prep_min, available FROM dishes WHERE active`)
  return rows.map((r) => {
    const score = SCORE.get(r.name as string) ?? { pop: 3, q: 4 }
    return {
      id: r.id as number,
      name: r.name as string,
      price: r.price as number,
      station: r.station as string,
      shifts: r.shifts as string[],
      prep: r.prep_min as number,
      available: r.available as boolean,
      ...score,
    }
  })
}

const ORDER_COLS = ['id', 'token', 'day', 'created_at', 'customer_id', 'channel', 'status', 'total', 'payment_mode', 'started_at', 'ready_at', 'collected_at', 'rating', 'simulated']
const ITEM_COLS = ['order_id', 'dish_id', 'name', 'price', 'qty', 'station', 'done']

async function insertGenerated(query: QueryFn, orders: SimOrder[], items: SimItem[], realId: (tempId: number) => number, dishName: Map<number, string>) {
  await insertRows(
    query,
    'orders',
    ORDER_COLS,
    orders.map((o) => [realId(o.id), o.token, o.day, o.created_at, o.customer_id, o.channel, o.status, o.total, o.payment_mode, o.started_at, o.ready_at, o.collected_at, o.rating, true]),
  )
  await insertRows(query, 'order_items', ITEM_COLS, items.map((i) => [realId(i.order_id), i.dish_id, dishName.get(i.dish_id) ?? '', i.price, i.qty, i.station, i.done]))
}

async function seedMenu(query: QueryFn) {
  await insertRows(query, 'categories', ['id', 'name', 'icon', 'sort'], CATEGORIES.map((c, i) => [i + 1, c.name, c.icon, i]))
  const catId = new Map(CATEGORIES.map((c, i) => [c.name, i + 1]))
  await insertRows(
    query,
    'dishes',
    ['id', 'category_id', 'name', 'description', 'emoji', 'price', 'veg', 'station', 'prep_min', 'calories', 'shifts', 'tags'],
    DISHES.map((d, i) => [i + 1, catId.get(d.cat), d.name, d.desc, d.emoji, d.price * 100, d.veg, d.station, d.prep, d.cal, `{${d.shifts.join(',')}}`, `{${d.tags.join(',')}}`]),
  )
}

function sampleCustomers(rand: () => number) {
  const names = ['Riya Sharma', ...employeeNames(175, rand).filter((n) => n !== 'Riya Sharma')].slice(0, 170)
  const list = names.map((name, i) => ({
    id: i + 1,
    emp_code: `E${10001 + i}`,
    name,
    dept: i === 0 ? 'Voice Ops' : DEPTS[Math.floor(rand() * rand() * DEPTS.length)],
    phone: `98${String(Math.floor(rand() * 1e8)).padStart(8, '0')}`,
    kind: 'employee',
  }))
  const guests = ['Visitor Pass', 'Vendor · Facilities', 'Client Visit · Room 4']
  guests.forEach((name, i) => list.push({ id: list.length + 1, emp_code: `G${901 + i}`, name, dept: 'Guest', phone: '', kind: 'guest' }))
  return list
}

export async function resetDemo(query: QueryFn) {
  await query(`TRUNCATE push_subs, wallet_txns, order_items, orders, customers, dishes, categories RESTART IDENTITY CASCADE`)
  await query(`DELETE FROM settings`)
  await putSetting(query, 'canteen', DEFAULT_CANTEEN)
  await putSetting(query, 'pins', {
    manager: await bcrypt.hash('1234', 8),
    cashier: await bcrypt.hash('1111', 8),
    kitchen: await bcrypt.hash('2222', 8),
  })
  await seedMenu(query)

  const rand = mulberry32(20261206)
  const customers = sampleCustomers(rand)
  const wallets = new Map(customers.filter((c) => c.kind === 'employee').map((c) => [c.id, Math.floor(rand() * 6) * 100_00]))
  const opening = new Map(wallets)
  const dishes = await loadSimDishes(query)
  const now = Date.now()
  const from = istInstant(addDays(istNow().day, -HISTORY_DAYS), 0).getTime()
  let orderId = 0
  let itemId = 0
  // History uses the full menu: today's sold-out items were on sale on earlier days.
  const { orders, items, txns } = generateOrders({
    dishes: dishes.map((d) => ({ ...d, available: true })),
    customers: customers.map((c): SimCustomer => ({ id: c.id, kind: c.kind })),
    fromMs: from,
    toMs: now,
    rand,
    nextOrderId: () => ++orderId,
    nextItemId: () => ++itemId,
    tokenBase: () => 0,
    wallets,
  })

  const pin = await bcrypt.hash('1234', 8)
  await insertRows(
    query,
    'customers',
    ['id', 'emp_code', 'name', 'dept', 'phone', 'kind', 'wallet', 'pin_hash'],
    customers.map((c) => [c.id, c.emp_code, c.name, c.dept, c.phone, c.kind, wallets.get(c.id) ?? 0, c.kind === 'employee' ? pin : null]),
  )
  await insertGenerated(query, orders, items, (id) => id, new Map(dishes.map((d) => [d.id, d.name])))
  const openingRows = [...opening].filter(([, v]) => v > 0).map(([id, v]) => [id, v, 'recharge', null, 'Opening balance', new Date(from - 86_400_000).toISOString()])
  await insertRows(
    query,
    'wallet_txns',
    ['customer_id', 'amount', 'kind', 'order_id', 'note', 'created_at'],
    [...openingRows, ...txns.map((t) => [t.customer_id, t.amount, t.kind, t.order_id, t.note, t.created_at])],
  )
  // Limited batches so "only N left" and auto sold-out show up in the demo.
  await query(`UPDATE dishes SET stock = 14 WHERE name = 'Chicken Dum Biryani'`)
  await query(`UPDATE dishes SET stock = 6 WHERE name = 'Brownie with Ice Cream'`)
  await query(`UPDATE dishes SET available = FALSE, stock = 0 WHERE name = 'Onion Uttapam'`)
  await syncSequences(query)
  await putSetting(query, 'sim_until', now)
  await putSetting(query, 'seed_version', SEED_VERSION)
}

export async function seedIfEmpty(query: QueryFn) {
  const rows = await query(`SELECT value FROM settings WHERE key = 'seed_version'`)
  if (Number(rows[0]?.value ?? 0) < SEED_VERSION) await resetDemo(query)
}

/**
 * Demo only. Adds the orders that "would have happened" since the last visit and moves sample
 * tickets through the kitchen. Orders a person has touched (simulated = false) are left alone.
 */
export async function demoTopUp(query: QueryFn) {
  const now = Date.now()
  // Only one server instance wins each tick.
  const won = await query(
    `UPDATE settings s SET value = to_jsonb($1::bigint) FROM (SELECT value AS old FROM settings WHERE key = 'sim_until') o
     WHERE s.key = 'sim_until' AND (s.value #>> '{}')::bigint < $1::bigint - 60000 RETURNING o.old`,
    [now],
  )
  if (won.length) {
    const since = Number(won[0].old)
    if (now - since > MAX_GAP_MS) return resetDemo(query)
    await addSampleOrders(query, since, now)
  }
  await advanceSampleTickets(query)
}

async function addSampleOrders(query: QueryFn, since: number, now: number) {
  const dishes = await loadSimDishes(query)
  const customers = (await query(`SELECT id, kind FROM customers WHERE active`)) as SimCustomer[]
  const bases = new Map<string, number>()
  for (const day of new Set([istNow(new Date(since)).day, istNow(new Date(now)).day])) {
    const row = await query(`SELECT COALESCE(MAX(token),0)::int AS t FROM orders WHERE day = $1`, [day])
    bases.set(day, Number(row[0].t))
  }
  let temp = 0
  const { orders, items } = generateOrders({
    dishes,
    customers,
    fromMs: since,
    toMs: now,
    rand: Math.random,
    nextOrderId: () => ++temp,
    nextItemId: () => 0,
    tokenBase: (d) => bases.get(d) ?? 0,
  })
  if (!orders.length) return
  const ids = (await query(`SELECT nextval(pg_get_serial_sequence('orders','id'))::int AS id FROM generate_series(1, $1::int)`, [orders.length])).map(
    (r) => r.id as number,
  )
  await insertGenerated(query, orders, items, (tempId) => ids[tempId - 1], new Map(dishes.map((d) => [d.id, d.name])))
}

async function advanceSampleTickets(query: QueryFn) {
  await query(
    `UPDATE orders SET
       status = CASE WHEN now() - created_at > interval '10 minutes' THEN 'collected'
                     WHEN now() - created_at > interval '7 minutes' THEN 'ready'
                     WHEN now() - created_at > interval '3 minutes' THEN 'preparing' ELSE status END,
       started_at = CASE WHEN now() - created_at > interval '3 minutes' THEN COALESCE(started_at, created_at + interval '2 minutes') ELSE started_at END,
       ready_at = CASE WHEN now() - created_at > interval '7 minutes' THEN COALESCE(ready_at, created_at + interval '7 minutes') ELSE ready_at END,
       collected_at = CASE WHEN now() - created_at > interval '10 minutes' THEN COALESCE(collected_at, created_at + interval '10 minutes') ELSE collected_at END
     WHERE simulated AND status IN ('new', 'preparing', 'ready')`,
  )
  await query(
    `UPDATE order_items SET done = TRUE WHERE NOT done AND order_id IN
       (SELECT id FROM orders WHERE simulated AND status IN ('ready', 'collected') AND created_at > now() - interval '1 day')`,
  )
}
