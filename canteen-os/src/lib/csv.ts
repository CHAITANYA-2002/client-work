import { NextResponse } from 'next/server'

/** Quotes a CSV cell and defuses spreadsheet formulas (=, +, -, @ at the start). */
export function cell(v: unknown) {
  let s = v === null || v === undefined ? '' : String(v)
  if (/^[=+\-@]/.test(s)) s = `'${s}`
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** A CSV download that opens cleanly in Excel (BOM for the ₹ sign and Hindi names). */
export function csv(name: string, header: string[], rows: unknown[][]) {
  const body = [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n')
  return new NextResponse(`\uFEFF${body}`, {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}.csv"`, 'Cache-Control': 'no-store' },
  })
}
