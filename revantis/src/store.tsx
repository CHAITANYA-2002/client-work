import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { toCustomers, toEntries, toPages, type CustomerRow } from './lib/book'
import { todayIso } from './lib/dates'
import { sampleBook } from './lib/sample'
import { NOTHING, notesFor, parseSaved, withOwn, type Notes, type Saved } from './lib/saved'
import type { Book, Change, Currency, Entry, MonthPage, Note } from './lib/types'

interface BookState {
  today: string
  book: Book
  entries: Entry[]
  pages: MonthPage[]
  customers: CustomerRow[]
  notes: Notes
  saveFailed: boolean
  addNote: (customer: string, note: Note) => void
  openOwn: (changes: Change[], currency: Currency) => void
  startAgain: () => void
}

const KEY = 'revantis.v1'
const Context = createContext<BookState | null>(null)

/** Storage can be blocked by the browser, which throws. */
function load(): Saved {
  try {
    return parseSaved(localStorage.getItem(KEY))
  } catch {
    return NOTHING
  }
}

function store(saved: Saved): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(saved))
    return true
  } catch {
    return false
  }
}

export function BookProvider({ children }: { children: ReactNode }) {
  const [today, setToday] = useState(() => todayIso())
  const [saved, setSaved] = useState(load)
  const [saveFailed, setSaveFailed] = useState(false)

  useEffect(() => {
    // Another tab may change the book, and a tab left open overnight needs the new date.
    const onStorage = (event: StorageEvent) => {
      if (event.key === KEY || event.key === null) setSaved(load())
    }
    const onReturn = () => {
      if (!document.hidden) setToday(todayIso())
    }
    window.addEventListener('storage', onStorage)
    document.addEventListener('visibilitychange', onReturn)
    return () => {
      window.removeEventListener('storage', onStorage)
      document.removeEventListener('visibilitychange', onReturn)
    }
  }, [])

  const update = useCallback((next: Saved) => {
    setSaved(next)
    setSaveFailed(!store(next))
  }, [])

  const value = useMemo<BookState>(() => {
    const book: Book = saved.own ? { source: 'own', profiles: [], ...saved.own } : sampleBook(today)
    const entries = toEntries(book.changes)
    return {
      today,
      book,
      entries,
      pages: toPages(entries, today),
      customers: toCustomers(entries, book.changes),
      notes: saved.notes,
      saveFailed,
      addNote: (customer, note) =>
        update({ ...saved, notes: { ...saved.notes, [customer]: [note, ...notesFor(saved.notes, customer)] } }),
      openOwn: (changes, currency) => update(withOwn(saved, changes, currency)),
      startAgain: () => update(NOTHING),
    }
  }, [saved, saveFailed, today, update])

  return <Context.Provider value={value}>{children}</Context.Provider>
}

export function useBook(): BookState {
  const value = useContext(Context)
  if (!value) throw new Error('useBook must be used inside BookProvider')
  return value
}
