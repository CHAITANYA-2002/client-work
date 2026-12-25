import { useEffect, useMemo, useRef, useState } from 'react'
import { money } from './lib/format'
import type { Command } from './lib/search'
import { CustomerPage } from './pages/Customer'
import { Customers } from './pages/Customers'
import { Forecast } from './pages/Forecast'
import { Import } from './pages/Import'
import { Movements } from './pages/Movements'
import { Overview } from './pages/Overview'
import { Renewals } from './pages/Renewals'
import { Retention } from './pages/Retention'
import { href, useRoute, type Page, type Route } from './route'
import { useBook } from './store'
import { Icon, Mark } from './ui/icons'
import { Palette } from './ui/Palette'
import { useTheme } from './ui/theme'

const NAV: { page: Page; label: string; hint: string }[] = [
  { page: 'overview', label: 'Overview', hint: 'Key figures and charts' },
  { page: 'movements', label: 'Movements', hint: 'Every change, month by month' },
  { page: 'customers', label: 'Customers', hint: 'Who pays what' },
  { page: 'renewals', label: 'Renewals', hint: 'Who to call first' },
  { page: 'retention', label: 'Retention', hint: 'Who stayed' },
  { page: 'forecast', label: 'Forecast', hint: 'The next 12 months' },
  { page: 'import', label: 'Import', hint: 'Use your own data' },
]

function Screen({ route }: { route: Route }) {
  if (route.page === 'customers' && route.item) return <CustomerPage key={route.item} name={route.item} />
  if (route.page === 'customers') return <Customers />
  if (route.page === 'movements') return <Movements month={route.item} />
  if (route.page === 'renewals') return <Renewals />
  if (route.page === 'retention') return <Retention />
  if (route.page === 'forecast') return <Forecast />
  if (route.page === 'import') return <Import />
  return <Overview />
}

export function App() {
  const route = useRoute()
  const { book, customers, saveFailed } = useBook()
  const [theme, flipTheme] = useTheme()
  const [searching, setSearching] = useState(false)
  const main = useRef<HTMLElement>(null)
  const first = useRef(true)
  const place = route.page === 'movements' ? route.page : `${route.page}/${route.item ?? ''}`
  const title = route.page === 'customers' && route.item ? route.item : NAV.find((n) => n.page === route.page)?.label

  useEffect(() => {
    document.title = `${title} · Helix`
  }, [title])

  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    window.scrollTo(0, 0)
    main.current?.focus({ preventScroll: true })
  }, [place])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearching((open) => !open)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const commands = useMemo<Command[]>(() => {
    const go = (to: string) => () => { window.location.hash = to }
    return [
      ...NAV.map((n) => ({ id: n.page, label: n.label, hint: n.hint, run: go(href(n.page)) })),
      { id: 'theme', label: theme === 'dark' ? 'Use light mode' : 'Use dark mode', hint: 'Appearance', run: flipTheme },
      ...customers.map((c) => ({
        id: `customer-${c.customer}`,
        label: c.customer,
        hint: c.monthly > 0 ? `${c.plan}, ${money(c.monthly, book.currency)} a month` : 'Left',
        run: go(href('customers', c.customer)),
      })),
    ]
  }, [customers, book.currency, theme, flipTheme])

  return (
    <div className="app">
      <header className="side">
        <a className="brand" href={href('overview')}><Mark />Helix</a>
        <nav aria-label="Main">
          {NAV.map(({ page, label }) => (
            <a key={page} href={href(page)} aria-current={route.page === page ? 'page' : undefined}>
              <Icon name={page} />{label}
            </a>
          ))}
        </nav>
        <p className="source">{book.source === 'sample' ? 'Sample data. Every shop here is made up.' : 'Your own data, kept in this browser.'}</p>
      </header>
      <div className="body">
        <div className="bar">
          <button type="button" className="find" onClick={() => setSearching(true)}>
            <Icon name="search" /><span>Search</span><kbd>Ctrl K</kbd>
          </button>
          <button type="button" className="square" onClick={flipTheme} aria-label={theme === 'dark' ? 'Use light mode' : 'Use dark mode'}>
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
          </button>
        </div>
        <main ref={main} tabIndex={-1}>
          {saveFailed && (
            <p className="warning" role="alert">
              This browser would not save your last change. It will be gone when you close the page.
            </p>
          )}
          <Screen route={route} />
        </main>
      </div>
      {searching && <Palette commands={commands} onClose={() => setSearching(false)} />}
    </div>
  )
}
