import { KINDS } from '../lib/book'
import { writeCsv } from '../lib/csv'
import { dayName, monthName, monthOf, shortMonth } from '../lib/dates'
import { KIND_LABEL, money } from '../lib/format'
import type { Currency, MonthPage } from '../lib/types'
import { href } from '../route'
import { useBook } from '../store'

function MonthPicker({ pages, picked, currency }: { pages: MonthPage[]; picked: string; currency: Currency }) {
  const shown = pages.slice(-18)
  const top = Math.max(...shown.map((page) => page.closing), 1)
  return (
    <nav className="months" aria-label="Choose a month">
      {shown.map((page) => (
        <a
          key={page.month}
          href={href('passbook', page.month)}
          aria-current={page.month === picked ? 'true' : undefined}
          aria-label={`${monthName(page.month)}, closed at ${money(page.closing, currency)}`}
          title={`${monthName(page.month)}: ${money(page.closing, currency)}`}
        >
          <b>
            <i style={{ height: `${(page.closing / top) * 100}%` }} />
          </b>
          <span>{shortMonth(page.month)}</span>
        </a>
      ))}
    </nav>
  )
}

function saveMonth(page: MonthPage): void {
  const url = URL.createObjectURL(new Blob([`\uFEFF${writeCsv(page.entries)}`], { type: 'text/csv' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `revantis-${page.month}.csv`
  link.click()
  URL.revokeObjectURL(url)
}

export function Passbook({ month }: { month: string | null }) {
  const { pages, book, today } = useBook()
  const page = pages.find((p) => p.month === month) ?? pages.at(-1)
  if (!page) return <p>This book has no entries yet.</p>
  const { currency } = book
  const change = page.closing - page.opening
  const running = page.month === monthOf(today)

  return (
    <>
      <h1>{monthName(page.month)}</h1>
      <p className="lead">
        {page.customers === 1 ? '1 customer pays' : `${page.customers} customers pay`} you every month.{' '}
        {change === 0
          ? 'The balance did not move.'
          : `The balance went ${change > 0 ? 'up' : 'down'} by ${money(Math.abs(change), currency)}${running ? ' so far' : ''}.`}
      </p>
      {pages.length > 12 && (
        <div className="tools">
          <label>
            Go to a month
            <select value={page.month} onChange={(e) => { window.location.hash = href('passbook', e.target.value) }}>
              {[...pages].reverse().map((p) => (
                <option key={p.month} value={p.month}>{monthName(p.month)}</option>
              ))}
            </select>
          </label>
        </div>
      )}
      <MonthPicker pages={pages} picked={page.month} currency={currency} />

      <section className="slip" aria-label="Month summary">
        <div className="slip-row strong">
          <span>Opening balance</span>
          <b>{money(page.opening, currency)}</b>
        </div>
        {KINDS.filter((kind) => page.totals[kind] !== 0).map((kind) => (
          <div className="slip-row" key={kind}>
            <span>
              {KIND_LABEL[kind]} <small>{page.entries.filter((e) => e.kind === kind).length}</small>
            </span>
            <b className={page.totals[kind] > 0 ? 'credit' : 'debit'}>
              {page.totals[kind] > 0 ? '+' : ''}
              {money(page.totals[kind], currency)}
            </b>
          </div>
        ))}
        <div className="slip-row strong total">
          <span>{running ? 'Balance today' : 'Closing balance'}</span>
          <b>{money(page.closing, currency)}</b>
        </div>
      </section>

      <div className="heading-row">
        <h2>Every entry</h2>
        {page.entries.length > 0 && (
          <button type="button" onClick={() => saveMonth(page)}>
            Save as CSV
          </button>
        )}
      </div>
      {page.entries.length === 0 ? (
        <p>Nobody joined, left or changed plan this month.</p>
      ) : (
        <div className="scroll">
          <table className="ledger">
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Customer</th>
                <th scope="col">Entry</th>
                <th scope="col" className="num">Less</th>
                <th scope="col" className="num">More</th>
                <th scope="col" className="num">Balance</th>
              </tr>
            </thead>
            <tbody>
              {page.entries.map((entry, i) => (
                <tr key={`${entry.date}-${i}`}>
                  <td>{dayName(entry.date).replace(/ \d{4}$/, '')}</td>
                  <td>
                    <a href={href('customers', entry.customer)}>{entry.customer}</a>
                  </td>
                  <td>
                    {KIND_LABEL[entry.kind]}, {entry.plan}
                  </td>
                  <td className="num debit">{entry.amount < 0 ? money(-entry.amount, currency) : ''}</td>
                  <td className="num credit">{entry.amount > 0 ? money(entry.amount, currency) : ''}</td>
                  <td className="num">{money(entry.balance, currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
