import { describe, expect, it } from 'vitest'
import { fmtQty, foodCostPercent, mergeLines, roundQty, shoppingListText, stockStatus, suggestReorder, unitRate } from './stock-math'

describe('stock maths', () => {
  it('rounds and prints quantities without noise', () => {
    expect(roundQty(0.1 + 0.2)).toBe(0.3)
    expect(fmtQty(2.5, 'kg')).toBe('2.5 kg')
    expect(fmtQty(12, 'pcs')).toBe('12 pcs')
    expect(fmtQty(1.23456)).toBe('1.235')
  })

  it('flags out, low and ok stock', () => {
    expect(stockStatus(0, 5)).toBe('out')
    expect(stockStatus(-1, 5)).toBe('out')
    expect(stockStatus(5, 5)).toBe('low')
    expect(stockStatus(5.1, 5)).toBe('ok')
    expect(stockStatus(3, 0)).toBe('ok')
  })

  it('suggests buying back up to twice the minimum', () => {
    expect(suggestReorder(4, 10, 'kg')).toBe(16)
    expect(suggestReorder(3.3, 5, 'kg')).toBe(7)
    expect(suggestReorder(10.5, 48, 'pcs')).toBe(86)
    expect(suggestReorder(-2, 5, 'pkt')).toBe(10)
    expect(suggestReorder(30, 10, 'kg')).toBe(0)
  })

  it('merges repeated lines on one bill', () => {
    expect(
      mergeLines([
        { itemId: 1, qty: 2.5, amount: 100_00 },
        { itemId: 2, qty: 1, amount: 50_00 },
        { itemId: 1, qty: 0.5, amount: 20_00 },
      ]),
    ).toEqual([
      { itemId: 1, qty: 3, amount: 120_00 },
      { itemId: 2, qty: 1, amount: 50_00 },
    ])
  })

  it('works out unit rate and food cost', () => {
    expect(unitRate(250_00, 2.5)).toBe(100_00)
    expect(unitRate(100, 0)).toBe(0)
    expect(foodCostPercent(40_000_00, 100_000_00)).toBe(40)
    expect(foodCostPercent(10, 0)).toBeNull()
  })

  it('writes a WhatsApp shopping list grouped by supplier', () => {
    const text = shoppingListText(
      [
        { name: 'Paneer', qty: 10, unit: 'kg', vendor: 'Dairy', estimate: 3600_00 },
        { name: 'Onion', qty: 20, unit: 'kg', vendor: '', estimate: 640_00 },
        { name: 'Milk', qty: 30.5, unit: 'L', vendor: 'Dairy', estimate: 1769_00 },
      ],
      'Canteen',
      'Mon, 21 Dec 2026',
    )
    expect(text).toContain('*Canteen · Shopping list · Mon, 21 Dec 2026*')
    expect(text).toContain('_Dairy_\n• Paneer: 10 kg\n• Milk: 30.5 L')
    expect(text).toContain('_Any supplier_\n• Onion: 20 kg')
    expect(text).toContain('Approx. ₹6,009')
    expect(shoppingListText([], 'C', 'd')).toBe('')
  })
})
