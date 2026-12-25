import { addMonths, monthOf } from './dates'
import type { MonthPage } from './types'

export interface Pace {
  /** Money from new and returning customers in a month. */
  fresh: number
  /** Share of the opening balance lost to leavers and downgrades in a month. */
  lossRate: number
  /** Share of the opening balance gained from upgrades in a month. */
  growthRate: number
}

export interface UsualPace extends Pace {
  /** True when a real rate was above the limit and had to be held down. */
  held: boolean
}

/** A young book can show wild rates. Anything above this is no guide to a whole year. */
export const MAX_RATE = 0.15

const LOOK_BACK = 6

const mean = (values: number[]): number =>
  values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length

/** The pace of the last six finished months. The running month is left out because it is not over. */
export function paceOf(pages: MonthPage[], today: string): UsualPace {
  const recent = pages
    .filter((page) => page.month < monthOf(today) && page.opening > 0)
    .slice(-LOOK_BACK)
  const openings = recent.reduce((sum, page) => sum + page.opening, 0)
  const share = (amount: number) => (openings === 0 ? 0 : amount / openings)
  const lossRate = share(recent.reduce((sum, p) => sum - p.totals.left - p.totals.downgraded, 0))
  const growthRate = share(recent.reduce((sum, p) => sum + p.totals.upgraded, 0))
  return {
    fresh: Math.round(mean(recent.map((p) => p.totals.joined + p.totals.returned))),
    lossRate: Math.min(lossRate, MAX_RATE),
    growthRate: Math.min(growthRate, MAX_RATE),
    held: lossRate > MAX_RATE || growthRate > MAX_RATE,
  }
}

export interface Ahead {
  month: string
  balance: number
}

/** Rolls the balance forward month by month at a steady pace. */
export function lookAhead(start: number, from: string, pace: Pace, months = 12): Ahead[] {
  return Array.from({ length: months }).reduce<Ahead[]>((rows, _, index) => {
    const before = rows[index - 1]?.balance ?? start
    const balance = Math.max(0, before * (1 - pace.lossRate + pace.growthRate) + pace.fresh)
    return [...rows, { month: addMonths(from, index + 1), balance: Math.round(balance) }]
  }, [])
}
