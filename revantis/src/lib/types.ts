/** One line of input: from `date`, this customer pays `monthly`. Zero means they left. */
export interface Change {
  date: string // YYYY-MM-DD
  customer: string
  plan: string
  monthly: number
}

export type EntryKind = 'joined' | 'returned' | 'upgraded' | 'downgraded' | 'left'

/** A printed passbook line, worked out from a Change. */
export interface Entry {
  date: string
  customer: string
  plan: string
  kind: EntryKind
  amount: number // signed: credit above zero, debit below
  balance: number // recurring revenue after this line
}

export interface MonthPage {
  month: string // YYYY-MM
  opening: number
  totals: Record<EntryKind, number>
  closing: number
  customers: number
  entries: Entry[]
}

/** What the team knows about a customer beyond the money. Optional for imported books. */
export interface Profile {
  customer: string
  contact: string
  city: string
  renewsOn: string
  usageChange: number // percent, last 30 days against the 30 before
  lastSpokeOn: string
  overdueDays: number
}

export type Outcome = 'spoke' | 'no-answer' | 'will-renew' | 'will-leave'

export interface Note {
  at: string
  outcome: Outcome
  text: string
}

export type Currency = 'INR' | 'USD'

export interface Book {
  source: 'sample' | 'own'
  currency: Currency
  changes: Change[]
  profiles: Profile[]
}
