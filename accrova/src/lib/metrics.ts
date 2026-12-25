import { toCustomers } from './book'
import { addMonths, monthOf } from './dates'
import type { Change, Entry, MonthPage } from './types'

export interface Kpi {
  key: 'mrr' | 'customers' | 'average' | 'churn' | 'retention'
  value: number | null
  /** The figure it is compared with. Null when the book is too young to have one. */
  before: number | null
  trend: number[]
}

const TREND = 12

/** Share of a month's opening balance lost to leavers and downgrades. */
export function churnOf(page: MonthPage): number | null {
  return page.opening > 0 ? -(page.totals.left + page.totals.downgraded) / page.opening : null
}

function paidIn(entries: Entry[], month: string): Map<string, number> {
  const paid = new Map<string, number>()
  for (const entry of entries) {
    if (monthOf(entry.date) <= month) paid.set(entry.customer, (paid.get(entry.customer) ?? 0) + entry.amount)
  }
  return paid
}

/** What customers of a year ago pay now, against what they paid then. New customers are left out. */
export function retentionAt(entries: Entry[], month: string): number | null {
  const then = [...paidIn(entries, addMonths(month, -12))].filter(([, amount]) => amount > 0)
  if (then.length === 0) return null
  const now = paidIn(entries, month)
  const before = then.reduce((sum, [, amount]) => sum + amount, 0)
  return then.reduce((sum, [name]) => sum + Math.max(0, now.get(name) ?? 0), 0) / before
}

const average = (page: MonthPage | undefined): number | null =>
  page && page.customers > 0 ? page.closing / page.customers : null

const numbers = (values: (number | null)[]): number[] => values.filter((value): value is number => value !== null)

/** Balances are as of today. Rates use the last finished month, as a running month looks better than it is. */
export function toKpis(entries: Entry[], pages: MonthPage[], today: string): Kpi[] {
  const now = pages.at(-1)
  const last = pages.at(-2)
  const recent = pages.slice(-TREND)
  const finished = pages.filter((page) => page.month < monthOf(today))
  const churns = finished.slice(-TREND).map(churnOf)
  const retention = finished.slice(-TREND).map((page) => retentionAt(entries, page.month))
  return [
    { key: 'mrr', value: now?.closing ?? null, before: last?.closing ?? null, trend: recent.map((p) => p.closing) },
    { key: 'customers', value: now?.customers ?? null, before: last?.customers ?? null, trend: recent.map((p) => p.customers) },
    { key: 'average', value: average(now), before: average(last), trend: numbers(recent.map(average)) },
    { key: 'churn', value: churns.at(-1) ?? null, before: churns.at(-2) ?? null, trend: numbers(churns) },
    { key: 'retention', value: retention.at(-1) ?? null, before: retention.at(-2) ?? null, trend: numbers(retention) },
  ]
}

export interface PlanShare {
  plan: string
  customers: number
  monthly: number
  share: number
}

export function toPlans(entries: Entry[], changes: Change[]): PlanShare[] {
  const paying = toCustomers(entries, changes).filter((row) => row.monthly > 0)
  const total = paying.reduce((sum, row) => sum + row.monthly, 0)
  return [...new Set(paying.map((row) => row.plan))]
    .map((plan) => {
      const rows = paying.filter((row) => row.plan === plan)
      const monthly = rows.reduce((sum, row) => sum + row.monthly, 0)
      return { plan, customers: rows.length, monthly, share: monthly / total }
    })
    .sort((a, b) => b.monthly - a.monthly)
}

export interface Step {
  label: string
  from: number
  to: number
  kind: 'total' | 'up' | 'down'
}

/** The bars of the movement chart: opening, each kind of change, closing. */
export function toSteps(page: MonthPage, labels: Record<string, string>, closingLabel: string): Step[] {
  const moves = (['joined', 'returned', 'upgraded', 'downgraded', 'left'] as const).filter((k) => page.totals[k] !== 0)
  const steps = moves.reduce<Step[]>((done, kind) => {
    const from = done.at(-1)?.to ?? page.opening
    const to = from + page.totals[kind]
    return [...done, { label: labels[kind], from, to, kind: to >= from ? 'up' : 'down' }]
  }, [])
  return [
    { label: 'Opening', from: 0, to: page.opening, kind: 'total' },
    ...steps,
    { label: closingLabel, from: 0, to: page.closing, kind: 'total' },
  ]
}

/** The same stretch of months just before the ones shown, or null when the data does not go back that far. */
export function monthsBefore(pages: MonthPage[], count: number): MonthPage[] | null {
  return pages.length >= count * 2 ? pages.slice(-count * 2, -count) : null
}
