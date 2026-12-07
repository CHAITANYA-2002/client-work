import type { Dashboard } from './analytics'

export type Insight = { tone: 'good' | 'warn' | 'info'; title: string; text: string }

const hourName = (h: number) => `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? 'AM' : 'PM'}`

/** Plain-language observations a canteen manager can act on today. */
export function buildInsights(d: Dashboard): Insight[] {
  const out: Insight[] = []

  const byHour = new Array(24).fill(0)
  for (const c of d.heat) byHour[c.hour] += c.orders
  const totalHeat = byHour.reduce((a, b) => a + b, 0)
  if (totalHeat) {
    const peak = byHour.indexOf(Math.max(...byHour))
    out.push({
      tone: 'info',
      title: `Rush hour: ${hourName(peak)}–${hourName((peak + 1) % 24)}`,
      text: `${Math.round((byHour[peak] / totalHeat) * 100)}% of all orders land in this hour. Open the second counter and pre-plate the top 3 dishes 15 minutes before.`,
    })
  }

  const rated = d.dishes.filter((x) => x.ratings >= 5 && x.rating)
  if (rated.length > 3) {
    const low = rated.reduce((a, b) => ((a.rating ?? 5) < (b.rating ?? 5) ? a : b))
    const high = rated.reduce((a, b) => ((a.rating ?? 0) > (b.rating ?? 0) ? a : b))
    if ((low.rating ?? 5) < 3.9) out.push({ tone: 'warn', title: `${low.name} is rated ${low.rating!.toFixed(1)}★`, text: `Lowest on the menu over ${low.ratings} ratings (30 days). Worth a taste check with the chef.` })
    out.push({ tone: 'good', title: `${high.name} is the favourite · ${high.rating!.toFixed(1)}★`, text: `Best-rated dish this month. Feature it on the token screen and keep it in stock through the rush.` })
  }

  const rising = d.dishes.filter((x) => x.prev_qty >= 10).map((x) => ({ ...x, change: (x.qty - x.prev_qty) / x.prev_qty })).sort((a, b) => b.change - a.change)
  if (rising[0] && rising[0].change > 0.12) out.push({ tone: 'good', title: `${rising[0].name} is picking up`, text: `Up ${Math.round(rising[0].change * 100)}% versus the previous period. Plan a larger batch.` })
  const falling = rising[rising.length - 1]
  if (falling && falling.change < -0.15) out.push({ tone: 'warn', title: `${falling.name} is slowing down`, text: `Down ${Math.round(-falling.change * 100)}% versus the previous period. Reduce the batch or try a combo.` })

  const sold = d.dishes.filter((x) => !x.available)
  if (sold.length) out.push({ tone: 'warn', title: `${sold.length} dish${sold.length > 1 ? 'es' : ''} sold out right now`, text: `${sold.map((x) => x.name).join(', ')}. Employees see this live in the app, so nobody orders what you can't serve.` })

  if (d.now.orders) {
    const cashless = d.payments.filter((p) => p.mode !== 'cash').reduce((s, p) => s + p.orders, 0) / Math.max(1, d.payments.reduce((s, p) => s + p.orders, 0))
    out.push({
      tone: 'info',
      title: `${Math.round(d.now.app * 100)}% ordered from their desk`,
      text: `Every app order is one less person in the queue. ${Math.round(cashless * 100)}% of bills were cashless (UPI, card, wallet).`,
    })
  }
  return out.slice(0, 6)
}
