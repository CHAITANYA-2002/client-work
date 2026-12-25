import type { Currency, EntryKind, Outcome } from './types'

const LOCALE: Record<Currency, string> = { INR: 'en-IN', USD: 'en-US' }

export function money(value: number, currency: Currency): string {
  return new Intl.NumberFormat(LOCALE[currency], {
    style: 'currency',
    currency,
    maximumFractionDigits: Number.isInteger(value) ? 0 : 2,
  }).format(value)
}

/** ₹3.6L or $42K, for chart axes. */
export function shortMoney(value: number, currency: Currency): string {
  return new Intl.NumberFormat(LOCALE[currency], {
    style: 'currency',
    currency,
    notation: 'compact',
    minimumFractionDigits: 0,
    maximumFractionDigits: value >= 100000 ? 2 : 1,
  }).format(value)
}

export function percent(value: number, digits = 0): string {
  return `${(value * 100).toFixed(digits)}%`
}

export const KIND_LABEL: Record<EntryKind, string> = {
  joined: 'Joined',
  returned: 'Came back',
  upgraded: 'Paid more',
  downgraded: 'Paid less',
  left: 'Left',
}

export const OUTCOME_LABEL: Record<Outcome, string> = {
  spoke: 'Spoke to them',
  'no-answer': 'No answer',
  'will-renew': 'Will renew',
  'will-leave': 'Will leave',
}
