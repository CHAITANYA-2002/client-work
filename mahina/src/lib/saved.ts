import { isDate } from './dates'
import { OUTCOME_LABEL } from './format'
import type { Change, Currency, Note } from './types'

export type Notes = Record<string, Note[]>

export interface Saved {
  own: { currency: Currency; changes: Change[] } | null
  notes: Notes
}

export const NOTHING: Saved = { own: null, notes: {} }

function isChange(value: unknown): value is Change {
  const change = value as Change | null
  return (
    typeof change?.date === 'string' &&
    isDate(change.date) &&
    typeof change.customer === 'string' &&
    typeof change.plan === 'string' &&
    Number.isFinite(change.monthly)
  )
}

function isNote(value: unknown): value is Note {
  const note = value as Note | null
  return (
    typeof note?.at === 'string' &&
    isDate(note.at) &&
    typeof note.text === 'string' &&
    typeof note.outcome === 'string' &&
    Object.hasOwn(OUTCOME_LABEL, note.outcome)
  )
}

/** Reads what the browser kept. Anything damaged is refused, and the sample opens instead. */
export function parseSaved(text: string | null): Saved {
  try {
    const saved = JSON.parse(text ?? 'null') as Saved | null
    if (!saved || typeof saved.notes !== 'object' || saved.notes === null) return NOTHING
    if (!Object.values(saved.notes).every((list) => Array.isArray(list) && list.every(isNote))) return NOTHING
    if (saved.own === null) return saved
    const known = saved.own?.currency === 'INR' || saved.own?.currency === 'USD'
    return known && Array.isArray(saved.own.changes) && saved.own.changes.every(isChange) ? saved : NOTHING
  } catch {
    return NOTHING
  }
}

/** Own keys only, so a customer called "constructor" is just a customer. */
export function notesFor(notes: Notes, customer: string): Note[] {
  return Object.hasOwn(notes, customer) ? notes[customer] : []
}

/** Opens an imported book. Updating a book keeps the notes of customers who are still in it. */
export function withOwn(saved: Saved, changes: Change[], currency: Currency): Saved {
  const names = new Set(changes.map((change) => change.customer))
  const kept = saved.own ? Object.entries(saved.notes).filter(([name]) => names.has(name)) : []
  return { own: { changes, currency }, notes: Object.fromEntries(kept) }
}
