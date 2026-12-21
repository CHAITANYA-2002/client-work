// Grocery stock maths shared by the server and the browser. Quantities are decimals in the item's own
// unit (2.5 kg, 12 L); money is integer paise, like everywhere else in the app.

export const UNITS = ['kg', 'g', 'L', 'ml', 'pcs', 'pkt', 'dozen', 'box', 'tray', 'cylinder'] as const

/** Units that are bought and counted whole: nobody buys half a packet. */
export const WHOLE_UNITS: readonly string[] = ['pcs', 'pkt', 'dozen', 'box', 'tray', 'cylinder']
export type Unit = (typeof UNITS)[number]

export const STOCK_CATEGORIES = [
  'Grains & flour',
  'Dal & pulses',
  'Oil & ghee',
  'Spices & masala',
  'Vegetables & fruit',
  'Dairy',
  'Meat & eggs',
  'Packaged & drinks',
  'Disposables & cleaning',
  'Gas & fuel',
] as const
export type StockCategory = (typeof STOCK_CATEGORIES)[number]

export type MoveKind = 'purchase' | 'use' | 'waste' | 'count'

export const MOVE_LABEL: Record<MoveKind, string> = {
  purchase: 'Purchased',
  use: 'Used in kitchen',
  waste: 'Wasted',
  count: 'Stock count fix',
}

/** Quantities keep three decimals at most (1.255 kg), which is what the database stores. */
export function roundQty(qty: number) {
  return Math.round(qty * 1000) / 1000
}

/** "2.5 kg", "12 pcs", "0.25 L": no trailing zeros. */
export function fmtQty(qty: number, unit?: string) {
  const text = roundQty(qty).toLocaleString('en-IN', { maximumFractionDigits: 3 })
  return unit ? `${text} ${unit}` : text
}

export type StockStatus = 'out' | 'low' | 'ok'

export function stockStatus(qty: number, minQty: number): StockStatus {
  if (qty <= 0) return 'out'
  if (minQty > 0 && qty <= minQty) return 'low'
  return 'ok'
}

/**
 * How much to buy for a low item: enough to get back to twice the minimum, so the next order is
 * not needed the very next day. Whole units for anything counted in pieces.
 */
export function suggestReorder(qty: number, minQty: number, unit: string) {
  const need = Math.max(minQty * 2 - Math.max(qty, 0), 0)
  const whole = WHOLE_UNITS.includes(unit)
  return whole ? Math.ceil(need) : Math.ceil(need * 2) / 2
}

export type PurchaseLine = { itemId: number; qty: number; amount: number }

/** One line per item: a bill that lists the same item twice adds the quantities and amounts. */
export function mergeLines(lines: PurchaseLine[]): PurchaseLine[] {
  const byItem = new Map<number, PurchaseLine>()
  for (const l of lines) {
    const prev = byItem.get(l.itemId)
    byItem.set(l.itemId, prev ? { itemId: l.itemId, qty: roundQty(prev.qty + l.qty), amount: prev.amount + l.amount } : { ...l, qty: roundQty(l.qty) })
  }
  return [...byItem.values()]
}

/** Paise per unit, from what the bill says the line cost. */
export function unitRate(amount: number, qty: number) {
  return qty > 0 ? Math.round(amount / qty) : 0
}

/** Share of sales spent on ingredients actually used. Null when there were no sales. */
export function foodCostPercent(usedValue: number, sales: number) {
  return sales > 0 ? (usedValue / sales) * 100 : null
}

export type ShoppingItem = { name: string; qty: number; unit: string; vendor: string; estimate: number }

/** A plain-text shopping list, grouped by supplier, ready to paste into WhatsApp. */
export function shoppingListText(items: ShoppingItem[], canteen: string, day: string) {
  if (!items.length) return ''
  const groups = new Map<string, ShoppingItem[]>()
  for (const i of items) groups.set(i.vendor || 'Any supplier', [...(groups.get(i.vendor || 'Any supplier') ?? []), i])
  const total = items.reduce((s, i) => s + i.estimate, 0)
  const lines = [`*${canteen} · Shopping list · ${day}*`]
  for (const [vendor, list] of groups) {
    lines.push('', `_${vendor}_`)
    for (const i of list) lines.push(`• ${i.name}: ${fmtQty(i.qty, i.unit)}`)
  }
  lines.push('', `Approx. ₹${Math.round(total / 100).toLocaleString('en-IN')}`)
  return lines.join('\n')
}
