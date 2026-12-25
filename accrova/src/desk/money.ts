import { addMonths, monthOf } from '../lib/dates'
import type { Invoice } from './types'

export const invoiceTotal = (invoice: Invoice): number => Math.round(invoice.lines.reduce((sum, line) => sum + line.amount, 0) * 100) / 100

export const isOverdue = (invoice: Invoice, today: string): boolean =>
  (invoice.status === 'open' || invoice.status === 'failed') && invoice.dueOn < today

/** What a person sees: an open invoice past its date is late. */
export function invoiceState(invoice: Invoice, today: string): 'Paid' | 'Open' | 'Late' | 'Failed' | 'Refunded' | 'Cancelled' {
  if (invoice.status === 'failed') return 'Failed'
  if (isOverdue(invoice, today)) return 'Late'
  return ({ paid: 'Paid', open: 'Open', refunded: 'Refunded', void: 'Cancelled' } as const)[invoice.status]
}

export interface Collected {
  month: string
  gross: number
  refunds: number
  net: number
}

export function collectedBy(invoices: Invoice[], lastMonth: string, count: number): Collected[] {
  return Array.from({ length: count }, (_, i) => {
    const month = addMonths(lastMonth, i - count + 1)
    const paid = invoices.filter((v) => v.paidOn !== null && monthOf(v.paidOn) === month)
    const gross = paid.reduce((sum, v) => sum + invoiceTotal(v), 0)
    const refunds = paid.filter((v) => v.status === 'refunded').reduce((sum, v) => sum + invoiceTotal(v), 0)
    return { month, gross, refunds, net: gross - refunds }
  })
}

export function nextInvoiceId(invoices: Invoice[]): string {
  const highest = invoices.reduce((max, v) => Math.max(max, Number(v.id.replace(/\D/g, '')) || 0), 1000)
  return `INV-${highest + 1}`
}
