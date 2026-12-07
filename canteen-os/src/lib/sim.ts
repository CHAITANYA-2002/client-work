// Pure sample-data generator for the sales demo: realistic canteen traffic for a 24x7 office.
// No database access here, so it can be unit tested and reused for the history seed and live top-ups.
import { HOURLY } from './catalog'
import { shiftAt } from './shifts'
import { istInstant, istNow, weekday } from './time'

export type SimDish = { id: number; price: number; station: string; shifts: string[]; prep: number; pop: number; q: number; available: boolean }
export type SimCustomer = { id: number; kind: string }

export type SimOrder = {
  id: number
  token: number
  day: string
  created_at: string
  customer_id: number | null
  channel: string
  status: string
  total: number
  payment_mode: string
  started_at: string | null
  ready_at: string | null
  collected_at: string | null
  rating: number | null
}
export type SimItem = { id: number; order_id: number; dish_id: number; price: number; qty: number; station: string; done: boolean }
export type SimTxn = { customer_id: number; amount: number; kind: string; order_id: number | null; note: string; created_at: string }

export type SimInput = {
  dishes: SimDish[]
  customers: SimCustomer[]
  fromMs: number
  toMs: number
  rand: () => number
  nextOrderId: () => number
  nextItemId: () => number
  /** Token already used per day, so new tokens carry on from there. */
  tokenBase: (day: string) => number
  /** Running wallet balances (paise). When given, some orders are paid from the wallet. */
  wallets?: Map<number, number>
  ordersPerDay?: number
}

export function mulberry32(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function pickWeighted<T>(items: T[], weight: (t: T) => number, rand: () => number): T {
  const total = items.reduce((s, t) => s + weight(t), 0)
  let r = rand() * total
  for (const item of items) {
    r -= weight(item)
    if (r <= 0) return item
  }
  return items[items.length - 1]
}

function pickPayment(channel: string, employee: boolean, rand: () => number): string {
  const r = rand()
  if (channel === 'app') return r < 0.6 ? 'wallet' : 'upi'
  if (!employee) return r < 0.6 ? 'upi' : r < 0.9 ? 'cash' : 'card'
  return r < 0.48 ? 'upi' : r < 0.66 ? 'cash' : r < 0.75 ? 'card' : 'wallet'
}

const MIN = 60_000

/** Timestamps (ms) of every order between fromMs and toMs, oldest first. */
function orderTimes(fromMs: number, toMs: number, perDay: number, rand: () => number): number[] {
  const out: number[] = []
  const hourSum = HOURLY.reduce((a, b) => a + b, 0)
  let day = istNow(new Date(fromMs)).day
  const lastDay = istNow(new Date(toMs)).day
  while (day <= lastDay) {
    const wd = weekday(day)
    const factor = (wd === 0 ? 0.5 : wd === 6 ? 0.6 : 1) * (0.88 + rand() * 0.24)
    for (let h = 0; h < 24; h++) {
      const expected = (perDay * factor * HOURLY[h]) / hourSum
      const count = Math.max(0, Math.round(expected + (rand() - 0.5) * Math.sqrt(expected) * 2))
      for (let i = 0; i < count; i++) {
        const t = istInstant(day, h * 60 + rand() * 60).getTime()
        if (t >= fromMs && t < toMs) out.push(t)
      }
    }
    const next = new Date(`${day}T00:00:00Z`)
    next.setUTCDate(next.getUTCDate() + 1)
    day = next.toISOString().slice(0, 10)
  }
  return out.sort((a, b) => a - b)
}

function statusFor(ageMin: number): string {
  if (ageMin < 3) return 'new'
  if (ageMin < 7) return 'preparing'
  if (ageMin < 10) return 'ready'
  return 'collected'
}

export function generateOrders(input: SimInput) {
  const { dishes, customers, rand } = input
  const orders: SimOrder[] = []
  const items: SimItem[] = []
  const txns: SimTxn[] = []
  const employees = customers.filter((c) => c.kind === 'employee')
  const used = new Map<string, number>()
  const iso = (ms: number) => new Date(ms).toISOString()

  for (const t of orderTimes(input.fromMs, input.toMs, input.ordersPerDay ?? 330, rand)) {
    const { day, minutes, hour } = istNow(new Date(t))
    const shift = shiftAt(minutes).key
    const menu = dishes.filter((d) => d.available && d.shifts.includes(shift))
    if (!menu.length) continue

    const lines = new Map<number, number>()
    const lineCount = rand() < 0.5 ? 1 : rand() < 0.7 ? 2 : 3
    for (let i = 0; i < lineCount; i++) {
      const dish = pickWeighted(menu, (d) => d.pop, rand)
      const qty = dish.price <= 15 ? 2 + Math.floor(rand() * 3) : dish.station === 'drinks' && rand() < 0.3 ? 2 : 1
      lines.set(dish.id, (lines.get(dish.id) ?? 0) + qty)
    }
    const picked = [...lines].map(([id, qty]) => ({ dish: dishes.find((d) => d.id === id)!, qty }))
    const total = picked.reduce((s, l) => s + l.dish.price * l.qty, 0)

    const isEmployee = employees.length > 0 && rand() < 0.78
    // Squaring skews toward a core of regulars, like a real canteen.
    const customer = isEmployee ? employees[Math.floor(rand() * rand() * employees.length)] : null
    const channel = customer && rand() < 0.45 ? 'app' : 'counter'
    let payment = pickPayment(channel, !!customer, rand)
    if (payment === 'wallet' && !input.wallets) payment = 'upi'

    const orderId = input.nextOrderId()
    if (payment === 'wallet' && customer && input.wallets) {
      let balance = input.wallets.get(customer.id) ?? 0
      if (balance < total) {
        const topUp = (rand() < 0.5 ? 500 : 1000) * 100
        balance += topUp
        txns.push({ customer_id: customer.id, amount: topUp, kind: 'recharge', order_id: null, note: rand() < 0.5 ? 'UPI at counter' : 'Cash at counter', created_at: iso(t - 2 * MIN) })
      }
      input.wallets.set(customer.id, balance - total)
      txns.push({ customer_id: customer.id, amount: -total, kind: 'order', order_id: orderId, note: '', created_at: iso(t) })
    }

    const busy = HOURLY[hour] >= 14 ? 1.5 : 1
    const prep = Math.max(...picked.map((l) => l.dish.prep))
    const startMs = t + (0.5 + rand() * 1.5) * MIN
    const readyMs = startMs + Math.max(1, prep * busy * (0.8 + rand() * 0.6)) * MIN
    const collectMs = readyMs + (1 + rand() * 4) * MIN
    const ageMin = (input.toMs - t) / MIN
    let status = statusFor(ageMin)
    if (status === 'collected' && rand() < 0.01) status = 'cancelled'
    const main = picked.reduce((a, b) => (a.dish.price * a.qty >= b.dish.price * b.qty ? a : b)).dish
    const rated = status === 'collected' && channel === 'app' && rand() < 0.4
    const rating = rated ? Math.min(5, Math.max(1, Math.round(main.q + (rand() - 0.5) * 2))) : null

    const token = (used.get(day) ?? input.tokenBase(day)) + 1
    used.set(day, token)
    const started = status !== 'new' && status !== 'cancelled'
    orders.push({
      id: orderId,
      token,
      day,
      created_at: iso(t),
      customer_id: customer?.id ?? null,
      channel,
      status,
      total,
      payment_mode: payment,
      started_at: started ? iso(startMs) : null,
      ready_at: status === 'ready' || status === 'collected' ? iso(readyMs) : null,
      collected_at: status === 'collected' ? iso(collectMs) : null,
      rating,
    })
    for (const l of picked) {
      items.push({ id: input.nextItemId(), order_id: orderId, dish_id: l.dish.id, price: l.dish.price, qty: l.qty, station: l.dish.station, done: status === 'ready' || status === 'collected' })
    }
  }
  return { orders, items, txns }
}
