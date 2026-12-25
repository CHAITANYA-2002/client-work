import { useEffect, useMemo, useRef, useState } from 'react'
import { isOpen } from './desk/pipes'
import { forgetAll } from './desk/keys'
import { useDesk } from './desk/store'
import { dayName, todayIso } from './lib/dates'
import type { Command } from './lib/search'
import { NAV, PAGES_IN_NAV } from './nav'
import { CustomerPage } from './pages/Customer'
import { Customers } from './pages/Customers'
import { Forecast } from './pages/Forecast'
import { Import } from './pages/Import'
import { Movements } from './pages/Movements'
import { Overview } from './pages/Overview'
import { Renewals } from './pages/Renewals'
import { Retention } from './pages/Retention'
import { Activities } from './pages/work/Activity'
import { Cases } from './pages/work/Cases'
import { Chats } from './pages/work/Chats'
import { Inbox } from './pages/work/Inbox'
import { Invoices } from './pages/work/Invoices'
import { Pipeline } from './pages/work/Pipeline'
import { Plans } from './pages/work/Plans'
import { DataCheck, Rules, SettingsPage, Team } from './pages/work/Setup'
import { Subscriptions } from './pages/work/Subscriptions'
import { Today } from './pages/work/Today'
import { href, useRoute, type Page, type Route } from './route'
import { SignIn } from './SignIn'
import { useBook } from './store'
import { Icon, Mark } from './ui/icons'
import { Choice, Guard } from './ui/kit'
import { Palette } from './ui/Palette'
import { useMoney, useSettings } from './ui/settings'

function Screen({ route: { page, item } }: { route: Route }) {
  switch (page) {
    case 'overview': return <Overview />
    case 'today': return <Today />
    case 'pipeline': return <Pipeline key={item ?? 'first'} item={item} />
    case 'inbox': return <Inbox item={item} />
    case 'chats': return <Chats />
    case 'activity': return <Activities />
    case 'customers': return item ? <CustomerPage key={item} name={item} /> : <Customers />
    case 'renewals': return <Renewals />
    case 'cases': return <Cases key={item ?? 'all'} item={item} />
    case 'subscriptions': return <Subscriptions key={item ?? 'all'} plan={item} />
    case 'invoices': return <Invoices item={item} />
    case 'plans': return <Plans />
    case 'movements': return <Movements month={item} />
    case 'retention': return <Retention />
    case 'forecast': return <Forecast />
    case 'rules': return <Rules />
    case 'check': return <DataCheck />
    case 'team': return <Team />
    case 'import': return <Import />
    case 'settings': return <SettingsPage />
  }
}

/** Pages where opening an item keeps the list in place, so the scroll must not jump. */
const STAYS: Page[] = ['movements', 'inbox', 'invoices']

export function App() {
  const route = useRoute()
  const { book, customers, saveFailed, today } = useBook()
  const { desk, nameOf } = useDesk()
  const { settings, change } = useSettings()
  const { money } = useMoney()
  const [searching, setSearching] = useState(false)
  const [menu, setMenu] = useState(false)
  const [out, setOut] = useState(false)
  const main = useRef<HTMLElement>(null)
  const first = useRef(true)
  const place = STAYS.includes(route.page) ? route.page : `${route.page}/${route.item ?? ''}`
  const title = route.page === 'customers' && route.item ? route.item : PAGES_IN_NAV.find((n) => n.page === route.page)?.label

  useEffect(() => {
    document.title = out ? 'Sign in · Accrova' : `${title} · Accrova`
  }, [title, out])

  useEffect(() => {
    setMenu(false)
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
      ...PAGES_IN_NAV.map((n) => ({ id: n.page, label: n.label, hint: n.hint, run: go(href(n.page)) })),
      { id: 'theme', label: settings.theme === 'dark' ? 'Use light mode' : 'Use dark mode', hint: 'Appearance', run: () => change({ theme: settings.theme === 'dark' ? 'light' : 'dark' }) },
      { id: 'currency', label: settings.display === 'INR' ? 'Show dollars' : 'Show rupees', hint: 'Currency', run: () => change({ display: settings.display === 'INR' ? 'USD' : 'INR' }) },
      ...customers.map((c) => ({ id: `customer-${c.customer}`, label: c.customer, hint: c.monthly > 0 ? `${c.plan}, ${money(c.monthly)} a month` : 'Left', run: go(href('customers', c.customer)) })),
      ...desk.leads.filter(isOpen).map((l) => ({ id: l.id, label: l.company, hint: `Lead, ${l.stage}`, run: go(href('pipeline', l.pipe)) })),
      ...desk.invoices.slice(-200).map((i) => ({ id: i.id, label: i.id, hint: i.customer, run: go(href('invoices', i.id)) })),
    ]
  }, [customers, desk.leads, desk.invoices, settings.theme, settings.display, change, money])

  if (out) return <SignIn onDone={() => setOut(false)} />

  const waiting: Partial<Record<Page, number>> = {
    inbox: desk.threads.filter((t) => t.unread && !t.archived).length,
    chats: desk.chats.filter((c) => c.open).length,
    cases: desk.cases.filter((c) => c.outcome === null).length,
  }

  return (
    <div className="app">
      <header className={`side ${menu ? 'open' : ''}`}>
        <div className="side-top">
          <a className="brand" href={href('overview')}><Mark />Accrova</a>
          <button type="button" className="square menu-button" aria-expanded={menu} aria-label="Menu" onClick={() => setMenu(!menu)}><Icon name="menu" /></button>
        </div>
        <nav aria-label="Main">
          {NAV.map(({ group, items }) => (
            <section key={group} aria-label={group}>
              <h2>{group}</h2>
              {items.map(({ page, label }) => (
                <a key={page} href={href(page)} aria-current={route.page === page ? 'page' : undefined} onClick={() => setMenu(false)}>
                  <Icon name={page} /><span>{label}</span>{(waiting[page] ?? 0) > 0 && <b>{waiting[page]}</b>}
                </a>
              ))}
            </section>
          ))}
        </nav>
        <div className="who">
          <p><b>{nameOf(desk.meId)}</b>{book.source === 'own' ? 'Your own data' : today === todayIso() ? 'Sample data, made-up shops' : `Sample data from ${dayName(today)}`}</p>
          <button type="button" onClick={() => setOut(true)}>Sign out</button>
        </div>
      </header>
      <div className="body">
        <div className="bar">
          <button type="button" className="find" onClick={() => setSearching(true)}><Icon name="search" /><span>Search</span><kbd>Ctrl K</kbd></button>
          <Choice legend="Currency" name="bar-currency" value={settings.display} options={[{ value: 'INR', label: '₹ INR' }, { value: 'USD', label: '$ USD' }]} onChange={(display) => change({ display })} />
          <button type="button" className="square" onClick={() => change({ theme: settings.theme === 'dark' ? 'light' : 'dark' })} aria-label={settings.theme === 'dark' ? 'Use light mode' : 'Use dark mode'}>
            <Icon name={settings.theme === 'dark' ? 'sun' : 'moon'} />
          </button>
        </div>
        <main ref={main} tabIndex={-1}>
          {saveFailed && <p className="warning" role="alert">This browser would not save your last change. It will be gone when you close the page.</p>}
          <Guard key={place} onReset={forgetAll}><Screen route={route} /></Guard>
        </main>
      </div>
      {searching && <Palette commands={commands} onClose={() => setSearching(false)} />}
    </div>
  )
}
