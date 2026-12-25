import { useMemo, useState } from 'react'
import type { CustomerRow } from '../lib/book'
import { writeTable } from '../lib/csv'
import { dayName } from '../lib/dates'
import { saveCsv } from '../lib/download'
import { money } from '../lib/format'
import { href } from '../route'
import { useBook } from '../store'
import { useToast } from '../ui/Toasts'

type Show = 'paying' | 'left' | 'all'
type Order = 'money' | 'name' | 'newest'

const SHOW: { value: Show; label: string }[] = [
  { value: 'paying', label: 'Paying' },
  { value: 'left', label: 'Left' },
  { value: 'all', label: 'Everyone' },
]

const SORT: Record<Order, (a: CustomerRow, b: CustomerRow) => number> = {
  money: (a, b) => b.monthly - a.monthly || a.customer.localeCompare(b.customer),
  name: (a, b) => a.customer.localeCompare(b.customer),
  newest: (a, b) => b.since.localeCompare(a.since),
}

export function Customers() {
  const { customers, book } = useBook()
  const toast = useToast()
  const [query, setQuery] = useState('')
  const [show, setShow] = useState<Show>('paying')
  const [order, setOrder] = useState<Order>('money')

  const rows = useMemo(() => {
    const text = query.trim().toLowerCase()
    return customers
      .filter((row) => show === 'all' || row.monthly > 0 === (show === 'paying'))
      .filter((row) => `${row.customer} ${row.plan}`.toLowerCase().includes(text))
      .sort(SORT[order])
  }, [customers, query, show, order])

  const exportRows = () => {
    saveCsv('helix-customers.csv', writeTable(['customer', 'plan', 'since', 'monthly'], rows.map((r) => [r.customer, r.plan, r.since, r.monthly])))
    toast(`Saved ${rows.length} customers`)
  }

  return (
    <>
      <h1>Customers</h1>
      <div className="tools">
        <label>
          Find a name or plan
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <fieldset className="choice">
          <legend>Show</legend>
          {SHOW.map(({ value, label }) => (
            <label key={value}>
              <input type="radio" name="show" checked={show === value} onChange={() => setShow(value)} />
              <span>{label}</span>
            </label>
          ))}
        </fieldset>
        <label>
          Order
          <select value={order} onChange={(e) => setOrder(e.target.value as Order)}>
            <option value="money">Pays the most</option>
            <option value="newest">Newest first</option>
            <option value="name">Name</option>
          </select>
        </label>
        <button type="button" disabled={rows.length === 0} onClick={exportRows}>Export CSV</button>
      </div>
      <p role="status">
        {rows.length} shown, {money(rows.reduce((sum, row) => sum + row.monthly, 0), book.currency)} a month
      </p>
      {rows.length === 0 ? (
        <p>No customer matches. Clear the search or choose Everyone.</p>
      ) : (
        <div className="scroll">
          <table className="ledger">
            <thead>
              <tr>
                <th scope="col">Customer</th>
                <th scope="col">Plan</th>
                <th scope="col">Since</th>
                <th scope="col" className="num">A month</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.customer}>
                  <td>
                    <a href={href('customers', row.customer)}>{row.customer}</a>
                  </td>
                  <td>{row.plan}</td>
                  <td>{dayName(row.since)}</td>
                  <td className="num">{row.monthly > 0 ? money(row.monthly, book.currency) : 'Left'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
