import { useMemo, useState, type ReactNode } from 'react'
import { writeTable } from '../lib/csv'
import { saveCsv } from '../lib/download'
import { useMoney } from './settings'
import { useToast } from './Toasts'

export interface Column<T> {
  key: string
  label: string
  /** Used for sorting and for the CSV file. */
  value: (row: T) => string | number
  show?: (row: T) => ReactNode
  /** For the CSV file, when the sort value is not what people read. */
  csv?: (row: T) => string | number
  /** An amount in the book's currency. Shown and exported in the currency chosen at the top. */
  money?: boolean
  num?: boolean
  hidden?: boolean // off until chosen under Columns
}

interface Props<T> {
  name: string
  rows: T[]
  columns: Column<T>[]
  rowKey: (row: T) => string
  sort?: { key: string; down?: boolean }
  empty: string
  /** Buttons for the ticked rows. Leave out for a table without ticks. */
  bulk?: (rows: T[], done: () => void) => ReactNode
}

const SIZES = [15, 30, 100]

export function DataTable<T>({ name, rows, columns, rowKey, sort, empty, bulk }: Props<T>) {
  const toast = useToast()
  const { amount, code } = useMoney()
  const [order, setOrder] = useState(sort ?? { key: columns[0].key })
  const [size, setSize] = useState(SIZES[0])
  const [page, setPage] = useState(0)
  const [ticked, setTicked] = useState<string[]>([])
  const [off, setOff] = useState(() => columns.filter((c) => c.hidden).map((c) => c.key))

  const sorted = useMemo(() => {
    const column = columns.find((c) => c.key === order.key) ?? columns[0]
    const sign = order.down ? -1 : 1
    return [...rows].sort((a, b) => {
      const [x, y] = [column.value(a), column.value(b)]
      if (typeof x === 'number' && typeof y === 'number') return (x - y) * sign
      // Blank cells go last, whichever way the column is sorted.
      if (x === '' || y === '') return x === y ? 0 : x === '' ? 1 : -1
      return String(x).localeCompare(String(y)) * sign
    })
  }, [rows, columns, order])

  const pages = Math.max(1, Math.ceil(sorted.length / size))
  const at = Math.min(page, pages - 1)
  const shown = sorted.slice(at * size, (at + 1) * size)
  const seen = columns.filter((c) => !off.includes(c.key))
  const chosen = sorted.filter((row) => ticked.includes(rowKey(row)))
  const allHere = shown.length > 0 && shown.every((row) => ticked.includes(rowKey(row)))

  const exportRows = () => {
    const list = chosen.length > 0 ? chosen : sorted
    saveCsv(`accrova-${name}.csv`, writeTable(
      seen.map((c) => (c.money ? `${c.label} (${code})` : c.label)),
      list.map((row) => seen.map((c) => (c.csv ? c.csv(row) : c.money ? amount(Number(c.value(row))) : c.value(row)))),
    ))
    toast(`Saved ${list.length} rows`)
  }
  const tickPage = () => {
    const here = shown.map(rowKey)
    setTicked(allHere ? ticked.filter((id) => !here.includes(id)) : [...new Set([...ticked, ...here])])
  }

  return (
    <section>
      <div className="table-bar">
        <p role="status">{chosen.length > 0 ? `${chosen.length} chosen` : `${rows.length} ${rows.length === 1 ? 'row' : 'rows'}`}</p>
        {chosen.length > 0 && bulk?.(chosen, () => setTicked([]))}
        <details className="columns">
          <summary>Columns</summary>
          <div>
            {columns.slice(1).map((c) => (
              <label key={c.key}>
                <input type="checkbox" checked={!off.includes(c.key)} onChange={() => setOff(off.includes(c.key) ? off.filter((k) => k !== c.key) : [...off, c.key])} />
                {c.label}
              </label>
            ))}
          </div>
        </details>
        <button type="button" disabled={rows.length === 0} onClick={exportRows}>Export CSV</button>
      </div>
      {rows.length === 0 ? <p className="empty">{empty}</p> : (
        <div className="scroll">
          <table className="ledger">
            <thead>
              <tr>
                {bulk && <th scope="col" className="tick"><input type="checkbox" aria-label="Choose all on this page" checked={allHere} onChange={tickPage} /></th>}
                {seen.map((c) => (
                  <th key={c.key} scope="col" className={c.num ? 'num' : undefined} aria-sort={order.key === c.key ? (order.down ? 'descending' : 'ascending') : undefined}>
                    <button type="button" onClick={() => setOrder({ key: c.key, down: order.key === c.key ? !order.down : c.num })}>
                      {c.label}<i aria-hidden="true">{order.key === c.key ? (order.down ? '↓' : '↑') : ''}</i>
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => (
                <tr key={rowKey(row)}>
                  {bulk && (
                    <td className="tick">
                      <input
                        type="checkbox" aria-label={`Choose ${columns[0].value(row)}`} checked={ticked.includes(rowKey(row))}
                        onChange={() => setTicked(ticked.includes(rowKey(row)) ? ticked.filter((id) => id !== rowKey(row)) : [...ticked, rowKey(row)])}
                      />
                    </td>
                  )}
                  {seen.map((c) => <td key={c.key} className={c.num ? 'num' : undefined}>{c.show ? c.show(row) : c.value(row)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {rows.length > SIZES[0] && (
        <div className="pager">
          <button type="button" disabled={at === 0} onClick={() => setPage(at - 1)}>Back</button>
          <span>Page {at + 1} of {pages}</span>
          <button type="button" disabled={at >= pages - 1} onClick={() => setPage(at + 1)}>Next</button>
          <label>
            Rows
            <select value={size} onChange={(e) => { setSize(Number(e.target.value)); setPage(0) }}>
              {SIZES.map((n) => <option key={n}>{n}</option>)}
            </select>
          </label>
        </div>
      )}
    </section>
  )
}
