import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { DESK_KEY, dropDesk, heldDay, readDesk } from './desk/keys'
import { toCustomers, toEntries, toPages, type CustomerRow } from './lib/book'
import { todayIso } from './lib/dates'
import { sampleBook } from './lib/sample'
import { NOTHING, notesFor, parseSaved, withOwn, type Notes, type Saved } from './lib/saved'
import type { Book, Change, Currency, Entry, MonthPage, Note } from './lib/types'

interface BookState {
  today: string
  /** Goes up when the data behind everything is swapped, here or in another tab. */
  version: number
  newDay: () => void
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

const KEY = 'accrova.v2'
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
  const [saved, setSaved] = useState(load)
  const [version, setVersion] = useState(0)
  const isSample = saved.own === null
  const dayFor = useCallback((sample: boolean) => (sample ? (heldDay(readDesk('sample')) ?? todayIso()) : todayIso()), [])
  const [today, setToday] = useState(() => dayFor(isSample))
  const newDay = useCallback(() => setToday(dayFor(isSample)), [dayFor, isSample])
  const [saveFailed, setSaveFailed] = useState(false)

  useEffect(() => {
    // Another tab may change the book, and a tab left open overnight needs the new date.
    const onStorage = (event: StorageEvent) => {
      if (event.key === KEY || event.key === null) {
        setSaved(load())
        setVersion((v) => v + 1)
      } else if (event.key === `${DESK_KEY}.sample`) newDay()
    }
    const onReturn = () => {
      if (!document.hidden) newDay()
    }
    window.addEventListener('storage', onStorage)
    document.addEventListener('visibilitychange', onReturn)
    return () => {
      window.removeEventListener('storage', onStorage)
      document.removeEventListener('visibilitychange', onReturn)
    }
  }, [newDay])

  useEffect(() => newDay(), [newDay])

  const update = useCallback((next: Saved) => {
    setSaved(next)
    setSaveFailed(!store(next))
  }, [])

  const value = useMemo<BookState>(() => {
    const book: Book = saved.own ? { source: 'own', profiles: [], ...saved.own } : sampleBook(today)
    const entries = toEntries(book.changes)
    return {
      today,
      version,
      newDay,
      book,
      entries,
      pages: toPages(entries, today),
      customers: toCustomers(entries, book.changes),
      notes: saved.notes,
      saveFailed,
      addNote: (customer, note) =>
        update({ ...saved, notes: { ...saved.notes, [customer]: [note, ...notesFor(saved.notes, customer)] } }),
      openOwn: (changes, currency) => {
        // Amounts typed in rupees must not turn into dollars.
        if (saved.own?.currency !== currency) dropDesk('own')
        update(withOwn(saved, changes, currency))
        setVersion((v) => v + 1)
      },
      startAgain: () => {
        dropDesk('own')
        update(NOTHING)
        setVersion((v) => v + 1)
      },
    }
  }, [saved, saveFailed, today, version, newDay, update])

  return <Context.Provider value={value}>{children}</Context.Provider>
}

export function useBook(): BookState {
  const value = useContext(Context)
  if (!value) throw new Error('useBook must be used inside BookProvider')
  return value
}
