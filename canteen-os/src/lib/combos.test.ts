import { describe, expect, it } from 'vitest'
import type { MenuDish } from '@/components/types'
import { liveCombos } from './combos'

function dish(id: number, name: string, price: number, extra: Partial<MenuDish> = {}): MenuDish {
  return {
    id, category_id: 1, name, description: '', emoji: '🍽️', price, veg: true, station: 'hot', prep_min: 3, calories: 0,
    shifts: ['breakfast', 'lunch', 'snacks', 'dinner', 'night'], tags: [], available: true, stock: null, ...extra,
  }
}

const chai = dish(1, 'Cutting Chai', 1500)
const samosa = dish(2, 'Samosa (2)', 3000)
const paneer = dish(3, 'Paneer Butter Masala', 16000, { shifts: ['lunch', 'dinner'] })
const naan = dish(4, 'Butter Naan', 4000, { shifts: ['lunch', 'dinner'] })

describe('liveCombos', () => {
  it('prices a combo as the sum of its dishes', () => {
    const [c] = liveCombos([chai, samosa], 'snacks')
    expect(c.key).toBe('chai-samosa')
    expect(c.total).toBe(4500)
    expect(c.title).toBe('Cutting Chai + Samosa (2)')
  })

  it('counts quantities above one in price and title', () => {
    const c = liveCombos([paneer, naan], 'lunch').find((x) => x.key === 'paneer-naan')!
    expect(c.total).toBe(16000 + 2 * 4000)
    expect(c.title).toBe('Paneer Butter Masala + Butter Naan ×2')
  })

  it('hides a combo when any dish is sold out, out of shift, or short of stock', () => {
    expect(liveCombos([chai, { ...samosa, available: false }], 'snacks')).toEqual([])
    expect(liveCombos([paneer, naan], 'breakfast').find((x) => x.key === 'paneer-naan')).toBeUndefined()
    expect(liveCombos([paneer, { ...naan, stock: 1 }], 'lunch').find((x) => x.key === 'paneer-naan')).toBeUndefined()
  })

  it('respects veg-only and the limit', () => {
    expect(liveCombos([chai, { ...samosa, veg: false }], 'snacks', true)).toEqual([])
    expect(liveCombos([chai, samosa, paneer, naan], 'lunch', false, 1)).toHaveLength(1)
  })
})
