import { describe, expect, it } from 'vitest'
import { generateOrders, mulberry32, type SimDish } from './sim'
import { istInstant } from './time'

const dishes: SimDish[] = [
  { id: 1, price: 11000, station: 'hot', shifts: ['lunch', 'dinner'], prep: 4, pop: 5, q: 4.2, available: true },
  { id: 2, price: 1200, station: 'drinks', shifts: ['breakfast', 'lunch', 'snacks', 'dinner', 'night'], prep: 1, pop: 8, q: 4.5, available: true },
  { id: 3, price: 4000, station: 'snacks', shifts: ['night', 'snacks'], prep: 4, pop: 5, q: 4.6, available: false },
]

function run(fromMs: number, toMs: number, wallets?: Map<number, number>) {
  let o = 0
  let i = 0
  return generateOrders({
    dishes,
    customers: [{ id: 1, kind: 'employee' }, { id: 2, kind: 'employee' }],
    fromMs,
    toMs,
    rand: mulberry32(7),
    nextOrderId: () => ++o,
    nextItemId: () => ++i,
    tokenBase: () => 0,
    wallets,
  })
}

describe('generateOrders', () => {
  const from = istInstant('2026-12-01', 0).getTime()
  const to = istInstant('2026-12-03', 0).getTime()

  it('makes a day of traffic with daily tokens starting at 1', () => {
    const { orders } = run(from, to)
    expect(orders.length).toBeGreaterThan(300)
    const first = orders.filter((x) => x.day === '2026-12-02')
    expect(first[0].token).toBe(1)
    expect(first.map((x) => x.token)).toEqual(first.map((_, k) => k + 1))
  })

  it('never sells a dish that is sold out', () => {
    const { items } = run(from, to)
    expect(items.some((x) => x.dish_id === 3)).toBe(false)
  })

  it('order total equals its lines', () => {
    const { orders, items } = run(from, to)
    for (const order of orders.slice(0, 50)) {
      const sum = items.filter((x) => x.order_id === order.id).reduce((s, x) => s + x.price * x.qty, 0)
      expect(sum).toBe(order.total)
    }
  })

  it('keeps wallets from going negative', () => {
    const wallets = new Map([[1, 0], [2, 0]])
    const { txns } = run(from, to, wallets)
    expect(txns.length).toBeGreaterThan(0)
    for (const value of wallets.values()) expect(value).toBeGreaterThanOrEqual(0)
    const net = txns.reduce((s, t) => s + t.amount, 0)
    expect(net).toBe([...wallets.values()].reduce((a, b) => a + b, 0))
  })

  it('leaves the newest orders in the kitchen', () => {
    const { orders } = run(from, to)
    const last = orders[orders.length - 1]
    expect(['new', 'preparing', 'ready', 'collected']).toContain(last.status)
    expect(orders.slice(0, -20).every((x) => x.status === 'collected' || x.status === 'cancelled')).toBe(true)
  })
})
