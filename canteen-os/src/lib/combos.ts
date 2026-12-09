import type { MenuDish } from '@/components/types'
import type { ShiftKey } from './shifts'

// One-tap pairings. Each adds its dishes at their normal prices, so billing and GST stay unchanged.
const COMBOS: { key: string; items: [name: string, qty: number][] }[] = [
  { key: 'chai-samosa', items: [['Cutting Chai', 1], ['Samosa (2)', 1]] },
  { key: 'poha-chai', items: [['Poha', 1], ['Masala Chai', 1]] },
  { key: 'idli-coffee', items: [['Idli Sambar (3)', 1], ['Filter Coffee', 1]] },
  { key: 'dosa-coffee', items: [['Masala Dosa', 1], ['Filter Coffee', 1]] },
  { key: 'chole-lassi', items: [['Chole Bhature', 1], ['Sweet Lassi', 1]] },
  { key: 'paneer-naan', items: [['Paneer Butter Masala', 1], ['Butter Naan', 2]] },
  { key: 'biryani-chaas', items: [['Chicken Dum Biryani', 1], ['Masala Chaas', 1]] },
  { key: 'rajma-chaas', items: [['Rajma Chawal Bowl', 1], ['Masala Chaas', 1]] },
  { key: 'burger-fries', items: [['Veg Burger', 1], ['French Fries', 1], ['Cold Coffee', 1]] },
  { key: 'maggi-chai', items: [['Maggi Masala', 1], ['Cutting Chai', 1]] },
]

export type Combo = { key: string; lines: { dish: MenuDish; qty: number }[]; total: number; title: string }

/** Combos whose every dish is on the menu, in stock and served in the current shift. */
export function liveCombos(dishes: MenuDish[], now: ShiftKey | null, vegOnly = false, limit = 4): Combo[] {
  const byName = new Map(dishes.map((d) => [d.name, d]))
  const out: Combo[] = []
  for (const c of COMBOS) {
    const lines = c.items.map(([name, qty]) => ({ dish: byName.get(name), qty }))
    const ok = lines.every(
      (l) => l.dish && l.dish.available && (!now || l.dish.shifts.includes(now)) && (l.dish.stock === null || l.dish.stock >= l.qty) && (!vegOnly || l.dish.veg),
    )
    if (!ok) continue
    const full = lines as { dish: MenuDish; qty: number }[]
    out.push({
      key: c.key,
      lines: full,
      total: full.reduce((s, l) => s + l.dish.price * l.qty, 0),
      title: full.map((l) => (l.qty > 1 ? `${l.dish.name} ×${l.qty}` : l.dish.name)).join(' + '),
    })
    if (out.length >= limit) break
  }
  return out
}
