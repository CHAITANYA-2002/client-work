import { useEffect, useRef } from 'react'
import { money } from './lib/format'
import { CustomerPage } from './pages/Customer'
import { Customers } from './pages/Customers'
import { Passbook } from './pages/Passbook'
import { Renewals } from './pages/Renewals'
import { Stayed } from './pages/Stayed'
import { WhatIf } from './pages/WhatIf'
import { YourBook } from './pages/YourBook'
import { href, useRoute, type Page, type Route } from './route'
import { useBook } from './store'

const NAV: { page: Page; label: string }[] = [
  { page: 'passbook', label: 'Passbook' },
  { page: 'customers', label: 'Customers' },
  { page: 'renewals', label: 'Renewals' },
  { page: 'stayed', label: 'Who stayed' },
  { page: 'what-if', label: 'What if' },
  { page: 'your-book', label: 'Your book' },
]

function Screen({ route }: { route: Route }) {
  if (route.page === 'customers' && route.item) return <CustomerPage key={route.item} name={route.item} />
  if (route.page === 'customers') return <Customers />
  if (route.page === 'renewals') return <Renewals />
  if (route.page === 'stayed') return <Stayed />
  if (route.page === 'what-if') return <WhatIf />
  if (route.page === 'your-book') return <YourBook />
  return <Passbook month={route.item} />
}

export function App() {
  const route = useRoute()
  const { book, pages, saveFailed } = useBook()
  const main = useRef<HTMLElement>(null)
  const first = useRef(true)
  const place = route.page === 'passbook' ? route.page : `${route.page}/${route.item ?? ''}`

  useEffect(() => {
    const label = route.item && route.page === 'customers' ? route.item : NAV.find((n) => n.page === route.page)?.label
    document.title = `${label} · Mahina`
  }, [route.page, route.item])

  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    window.scrollTo(0, 0)
    main.current?.focus({ preventScroll: true })
  }, [place])

  return (
    <div className="book">
      <header className="cover">
        <a className="brand" href={href('passbook')}>
          <span lang="hi">महीना</span>
          <b>Mahina</b>
        </a>
        <nav aria-label="Main">
          {NAV.map(({ page, label }) => (
            <a key={page} href={href(page)} aria-current={route.page === page ? 'page' : undefined}>
              {label}
            </a>
          ))}
        </nav>
        <dl className="cover-balance">
          <dt>Balance today</dt>
          <dd>{money(pages.at(-1)?.closing ?? 0, book.currency)}</dd>
          <dd className="small">{book.source === 'sample' ? 'Sample book, made-up shops' : 'Your own book'}</dd>
        </dl>
      </header>
      <main ref={main} tabIndex={-1}>
        {saveFailed && (
          <p className="warning" role="alert">
            This browser would not save your last change. It will be gone when you close the page.
          </p>
        )}
        <Screen route={route} />
      </main>
    </div>
  )
}
