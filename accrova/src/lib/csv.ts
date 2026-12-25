import { isDate } from './dates'
import type { Change, Entry } from './types'

export const MAX_ROWS = 5000
export const MAX_BYTES = 2_000_000
const COLUMNS = ['date', 'customer', 'plan', 'monthly'] as const

export interface CsvResult {
  changes: Change[]
  errors: string[]
}

/** Splits CSV text into rows, honouring quoted fields, doubled quotes and line breaks in quotes. */
export function splitCsv(text: string): { rows: string[][]; unclosed: boolean } {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  const source = text.replace(/^\uFEFF/, '')

  for (let i = 0; i < source.length; i += 1) {
    const char = source[i]
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') {
        field += '"'
        i += 1
      } else if (char === '"') quoted = false
      else field += char
    } else if (char === '"' && field.trim() === '') {
      // Only a quote at the start of a cell opens one. 12" screen is just text.
      quoted = true
      field = ''
    } else if (char === ',') {
      row.push(field)
      field = ''
    } else if (char === '\n') {
      rows.push([...row, field])
      row = []
      field = ''
    } else if (char !== '\r') field += char
  }
  if (field !== '' || row.length > 0) rows.push([...row, field])
  return { rows, unclosed: quoted }
}

// Plain digits, thousands (1,499,000) or lakhs (14,99,000). 1499,50 is refused, not guessed at.
const AMOUNT = /^(\d+|\d{1,3}(,\d{3})+|\d{1,2}(,\d{2})*,\d{3})(\.\d{1,2})?$/

function readAmount(text: string): number | null {
  const clean = text.replace(/[₹$\s]/g, '')
  return AMOUNT.test(clean) ? Number(clean.replace(/,/g, '')) : null
}

interface Row extends Change {
  line: number
}

/** Finds rows that read well on their own but contradict each other. */
function checkStory(rows: Row[]): string[] {
  const paying = new Map<string, Row>()
  const errors: string[] = []
  for (const row of [...rows].sort((a, b) => a.date.localeCompare(b.date) || a.line - b.line)) {
    const before = paying.get(row.customer)
    if (before?.date === row.date) {
      errors.push(`Row ${row.line}: ${row.customer} already has a row on ${row.date}. Keep one row a day`)
    } else if (row.monthly === 0 && !before?.monthly) {
      errors.push(`Row ${row.line}: ${row.customer} leaves here but was not paying before. Check the spelling`)
    }
    paying.set(row.customer, row)
  }
  return errors
}

/** Reads a subscriptions CSV. Any bad row is named, and nothing is imported until all are fixed. */
export function readCsv(text: string, today: string): CsvResult {
  const { rows, unclosed } = splitCsv(text)
  if (unclosed) return { changes: [], errors: ['A quote mark is opened and never closed'] }
  const header = (rows[0] ?? []).map((name) => name.trim().toLowerCase())
  const missing = COLUMNS.filter((name) => !header.includes(name))
  if (missing.length > 0) {
    return { changes: [], errors: [`The first row must name these columns: ${missing.join(', ')}`] }
  }
  if (rows.length - 1 > MAX_ROWS) {
    return { changes: [], errors: [`This file has more than ${MAX_ROWS} rows. Split it first.`] }
  }

  const at = (row: string[], name: (typeof COLUMNS)[number]) => (row[header.indexOf(name)] ?? '').trim()
  const read: Row[] = []
  const errors: string[] = []

  rows.slice(1).forEach((row, index) => {
    if (row.every((cell) => cell.trim() === '')) return
    const date = at(row, 'date')
    const customer = at(row, 'customer')
    const monthly = readAmount(at(row, 'monthly'))
    const where = `Row ${index + 2}`
    if (row.slice(header.length).some((cell) => cell.trim() !== '')) {
      errors.push(`${where}: there are more cells than columns. Put quotes around amounts like "1,499"`)
    } else if (!isDate(date)) errors.push(`${where}: "${date}" is not a date like 2026-04-30`)
    else if (date > today) errors.push(`${where}: ${date} has not happened yet`)
    else if (customer === '') errors.push(`${where}: the customer name is empty`)
    else if (monthly === null) errors.push(`${where}: "${at(row, 'monthly')}" is not an amount`)
    else read.push({ line: index + 2, date, customer, plan: at(row, 'plan') || 'No plan', monthly })
  })

  if (errors.length === 0 && read.length === 0) errors.push('There are no rows under the header')
  const problems = errors.length > 0 ? errors : checkStory(read)
  if (problems.length > 0) return { changes: [], errors: problems }
  return { changes: read.map(({ line: _line, ...change }) => change), errors: [] }
}

/** Quotes a cell, and stops a spreadsheet from running a name that starts like a formula. */
function cell(value: string | number): string {
  if (typeof value === 'number') return String(value)
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
  return `"${safe.replace(/"/g, '""')}"`
}

export function writeTable(header: string[], rows: (string | number)[][]): string {
  return [header.join(','), ...rows.map((row) => row.map(cell).join(','))].join('\r\n')
}

export function writeCsv(entries: Entry[]): string {
  return writeTable(
    ['date', 'customer', 'plan', 'change', 'amount', 'balance'],
    entries.map((e) => [e.date, e.customer, e.plan, e.kind, e.amount, e.balance]),
  )
}
