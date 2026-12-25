import { addMonths, monthOf, monthsBetween } from './dates'
import type { Change, Entry, EntryKind, MonthPage } from './types'

export const KINDS: EntryKind[] = ['joined', 'returned', 'upgraded', 'downgraded', 'left']

const NO_TOTALS: Record<EntryKind, number> = {
  joined: 0,
  returned: 0,
  upgraded: 0,
  downgraded: 0,
  left: 0,
}

/** Keeps paise exact when an imported book has decimals. */
const round = (value: number): number => Math.round(value * 100) / 100

function kindOf(before: number | undefined, after: number): EntryKind {
  if (before === undefined) return 'joined'
  if (before === 0) return 'returned'
  if (after === 0) return 'left'
  return after > before ? 'upgraded' : 'downgraded'
}

/** Turns raw changes into passbook lines. Lines that move no money are not printed. */
export function toEntries(changes: Change[]): Entry[] {
  const paying = new Map<string, number>()
  const entries: Entry[] = []
  let balance = 0

  for (const change of [...changes].sort((a, b) => a.date.localeCompare(b.date))) {
    const before = paying.get(change.customer)
    const amount = round(change.monthly - (before ?? 0))
    if (amount === 0) continue
    balance = round(balance + amount)
    entries.push({
      date: change.date,
      customer: change.customer,
      plan: change.plan,
      kind: kindOf(before, change.monthly),
      amount,
      balance,
    })
    paying.set(change.customer, change.monthly)
  }
  return entries
}

/** One page per month, from the first entry up to `today`, quiet months included. */
export function toPages(entries: Entry[], today: string): MonthPage[] {
  if (entries.length === 0) return []
  const byMonth = new Map<string, Entry[]>()
  for (const entry of entries) {
    const month = monthOf(entry.date)
    byMonth.set(month, [...(byMonth.get(month) ?? []), entry])
  }

  const first = monthOf(entries[0].date)
  const lastEntry = monthOf(entries[entries.length - 1].date)
  const last = lastEntry > monthOf(today) ? lastEntry : monthOf(today)
  const pages: MonthPage[] = []
  let opening = 0
  let customers = 0

  for (let i = 0; i <= monthsBetween(first, last); i += 1) {
    const month = addMonths(first, i)
    const lines = byMonth.get(month) ?? []
    const totals = lines.reduce(
      (sum, line) => ({ ...sum, [line.kind]: round(sum[line.kind] + line.amount) }),
      NO_TOTALS,
    )
    const closing = round(opening + lines.reduce((sum, line) => sum + line.amount, 0))
    customers += lines.filter((l) => l.kind === 'joined' || l.kind === 'returned').length
    customers -= lines.filter((l) => l.kind === 'left').length
    pages.push({ month, opening, totals, closing, customers, entries: lines })
    opening = closing
  }
  return pages
}

export interface CustomerRow {
  customer: string
  plan: string
  monthly: number
  since: string
  lastChange: string
}

/** Where every customer stands. The plan comes from the changes, as a swap at the same price prints no line. */
export function toCustomers(entries: Entry[], changes: Change[]): CustomerRow[] {
  const plans = new Map(
    [...changes]
      .sort((a, b) => a.date.localeCompare(b.date))
      .filter((change) => change.monthly > 0)
      .map((change) => [change.customer, change.plan]),
  )
  const rows = new Map<string, CustomerRow>()
  for (const entry of entries) {
    const row = rows.get(entry.customer)
    rows.set(entry.customer, {
      customer: entry.customer,
      plan: plans.get(entry.customer) ?? entry.plan,
      monthly: round((row?.monthly ?? 0) + entry.amount),
      since: row?.since ?? entry.date,
      lastChange: entry.date,
    })
  }
  return [...rows.values()]
}

export interface Batch {
  quarter: string // e.g. 2026-Q1
  joined: number
  /** Share still paying 3, 6, 9 and 12 months after joining. Null until all have reached it. */
  stayed: (number | null)[]
}

export const CHECKPOINTS = [3, 6, 9, 12]

function quarterOf(date: string): string {
  return `${date.slice(0, 4)}-Q${Math.ceil(Number(date.slice(5, 7)) / 3)}`
}

function lastMonthOfQuarter(quarter: string): string {
  return `${quarter.slice(0, 4)}-${String(Number(quarter.slice(6)) * 3).padStart(2, '0')}`
}

function wasPaying(lines: Entry[], month: string): boolean {
  const upTo = lines.filter((line) => monthOf(line.date) <= month)
  return round(upTo.reduce((sum, line) => sum + line.amount, 0)) > 0
}

/** Groups customers by the quarter they joined and checks who was still paying later. */
export function toBatches(entries: Entry[], today: string): Batch[] {
  const lines = new Map<string, Entry[]>()
  for (const entry of entries) {
    lines.set(entry.customer, [...(lines.get(entry.customer) ?? []), entry])
  }
  const quarters = new Map<string, Entry[][]>()
  for (const own of lines.values()) {
    const quarter = quarterOf(own[0].date)
    quarters.set(quarter, [...(quarters.get(quarter) ?? []), own])
  }

  return [...quarters.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([quarter, members]) => ({
      quarter,
      joined: members.length,
      stayed: CHECKPOINTS.map((gap) => {
        // The checkpoint month must be over, or people could still leave in it.
        if (addMonths(lastMonthOfQuarter(quarter), gap) >= monthOf(today)) return null
        const still = members.filter((own) => wasPaying(own, addMonths(monthOf(own[0].date), gap)))
        return still.length / members.length
      }),
    }))
}
