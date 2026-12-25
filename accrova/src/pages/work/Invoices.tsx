import { useState, type FormEvent } from 'react'
import { collectedBy, invoiceState, invoiceTotal, isOverdue, nextInvoiceId } from '../../desk/money'
import { useDesk } from '../../desk/store'
import type { Invoice } from '../../desk/types'
import { addDays, dayName, daysBetween, monthName, monthOf } from '../../lib/dates'
import { href } from '../../route'
import { useBook } from '../../store'
import { LineChart } from '../../ui/charts'
import { DataTable, type Column } from '../../ui/DataTable'
import { Drawer, Figures, Tag } from '../../ui/kit'
import { useMoney } from '../../ui/settings'
import { useToast } from '../../ui/Toasts'
import { Who } from './Who'

const STATES = ['All', 'Paid', 'Open', 'Late', 'Failed', 'Refunded', 'Cancelled']
const canPay = (i: Invoice) => i.status === 'open' || i.status === 'failed'

function InvoiceDrawer({ invoice, onClose }: { invoice: Invoice; onClose: () => void }) {
  const { today } = useBook()
  const { act } = useDesk()
  const { money } = useMoney()
  const toast = useToast()
  const set = (status: Invoice['status'], said: string) => {
    act({ do: 'invoice.edit', ids: [invoice.id], change: { status, ...(status === 'paid' ? { paidOn: today } : {}) } })
    toast(`${invoice.id} ${said}`)
  }
  return (
    <Drawer title={invoice.id} onClose={onClose}>
      <div className="paper">
        <p><Who name={invoice.customer} /> <Tag text={invoiceState(invoice, today)} /></p>
        <p>Issued {dayName(invoice.issuedOn)}, due {dayName(invoice.dueOn)}{invoice.paidOn && `, paid ${dayName(invoice.paidOn)}`}</p>
        {invoice.lines.map((line, i) => <div className="slip-row" key={i}><span>{line.text}</span><b>{money(line.amount)}</b></div>)}
        <div className="slip-row strong"><span>Total</span><b>{money(invoiceTotal(invoice))}</b></div>
      </div>
      {invoice.reminders > 0 && <p>{invoice.reminders === 1 ? '1 reminder' : `${invoice.reminders} reminders`} noted.</p>}
      <div className="tools">
        {canPay(invoice) && <button type="button" className="main-button" onClick={() => set('paid', 'marked as paid')}>Mark as paid</button>}
        {canPay(invoice) && <button type="button" onClick={() => { act({ do: 'invoice.remind', ids: [invoice.id] }); toast('Reminder noted') }}>Note a reminder</button>}
        {canPay(invoice) && <button type="button" onClick={() => set('void', 'cancelled')}>Cancel invoice</button>}
        {invoice.status === 'paid' && <button type="button" onClick={() => set('refunded', 'marked as refunded')}>Mark as refunded</button>}
        <button type="button" onClick={() => window.print()}>Print</button>
      </div>
      <p className="small">This is a demo: no money moves and no email is sent.</p>
    </Drawer>
  )
}

function NewInvoice({ onClose }: { onClose: () => void }) {
  const { customers, today, book } = useBook()
  const { desk, act } = useDesk()
  const { money } = useMoney()
  const toast = useToast()
  const names = customers.map((c) => c.customer).sort()
  const [customer, setCustomer] = useState(names[0] ?? '')
  const [dueOn, setDueOn] = useState(addDays(today, 7))
  const [lines, setLines] = useState([{ text: '', amount: '' }])
  const [error, setError] = useState('')
  const total = lines.reduce((sum, l) => sum + (Number(l.amount) || 0), 0)

  const save = (event: FormEvent) => {
    event.preventDefault()
    const ready = lines.filter((l) => l.text.trim() !== '' || l.amount !== '').map((l) => ({ text: l.text.trim(), amount: Number(l.amount) }))
    if (!customer) return setError('Choose a customer.')
    if (ready.length === 0 || ready.some((l) => l.text === '' || !Number.isFinite(l.amount) || l.amount <= 0)) return setError('Every line needs a description and an amount above zero.')
    if (!dueOn || dueOn < today) return setError('The due date cannot be in the past.')
    const id = nextInvoiceId(desk.invoices)
    act({ do: 'invoice.add', invoice: { id, customer, issuedOn: today, dueOn, lines: ready, status: 'open', paidOn: null, reminders: 0 } })
    toast(`${id} made`)
    onClose()
  }
  return (
    <Drawer title="New invoice" onClose={onClose}>
      <form className="stack" onSubmit={save}>
        <label>Customer<select value={customer} onChange={(e) => setCustomer(e.target.value)}>{names.map((n) => <option key={n}>{n}</option>)}</select></label>
        <label>Due on<input type="date" min={today} value={dueOn} onChange={(e) => setDueOn(e.target.value)} /></label>
        {lines.map((line, i) => (
          <div className="line" key={i}>
            <label>What for<input value={line.text} maxLength={120} onChange={(e) => setLines(lines.map((l, k) => (k === i ? { ...l, text: e.target.value } : l)))} /></label>
            <label>Amount, {book.currency}<input inputMode="decimal" value={line.amount} onChange={(e) => setLines(lines.map((l, k) => (k === i ? { ...l, amount: e.target.value } : l)))} /></label>
          </div>
        ))}
        <button type="button" onClick={() => setLines([...lines, { text: '', amount: '' }])}>Add a line</button>
        <p><b>Total {money(total)}</b></p>
        {error && <p className="warning" role="alert">{error}</p>}
        <button type="submit" className="main-button">Make invoice</button>
      </form>
    </Drawer>
  )
}

export function Invoices({ item }: { item: string | null }) {
  const { today, customers } = useBook()
  const { desk, act } = useDesk()
  const { money, shortMoney } = useMoney()
  const toast = useToast()
  const [state, setState] = useState('All')
  const [text, setText] = useState('')
  const [month, setMonth] = useState('')
  const [adding, setAdding] = useState(false)
  const open = desk.invoices.find((i) => i.id === item)
  const months = [...new Set(desk.invoices.map((i) => monthOf(i.issuedOn)))].sort().reverse()
  const rows = desk.invoices.filter((i) => (state === 'All' || invoiceState(i, today) === state) && (month === '' || monthOf(i.issuedOn) === month) && `${i.id} ${i.customer}`.toLowerCase().includes(text.trim().toLowerCase()))
  const collected = collectedBy(desk.invoices, monthOf(today), 12)
  const now = collected[collected.length - 1]
  const sum = (list: Invoice[]) => list.reduce((s, i) => s + invoiceTotal(i), 0)
  const late = desk.invoices.filter((i) => isOverdue(i, today))

  const columns: Column<Invoice>[] = [
    { key: 'id', label: 'Invoice', value: (i) => i.id, show: (i) => <a href={href('invoices', i.id)}>{i.id}</a> },
    { key: 'customer', label: 'Customer', value: (i) => i.customer },
    { key: 'state', label: 'Status', value: (i) => invoiceState(i, today), show: (i) => <Tag text={invoiceState(i, today)} /> },
    { key: 'total', label: 'Amount', num: true, money: true, value: invoiceTotal, show: (i) => money(invoiceTotal(i)) },
    { key: 'issued', label: 'Issued', value: (i) => i.issuedOn, show: (i) => dayName(i.issuedOn) },
    { key: 'due', label: 'Due', value: (i) => i.dueOn, show: (i) => dayName(i.dueOn) },
    { key: 'late', label: 'Days late', num: true, value: (i) => (isOverdue(i, today) ? daysBetween(i.dueOn, today) : 0), show: (i) => (isOverdue(i, today) ? daysBetween(i.dueOn, today) : '') },
    { key: 'paid', label: 'Paid on', value: (i) => i.paidOn ?? '', show: (i) => (i.paidOn ? dayName(i.paidOn) : '') },
    { key: 'reminders', label: 'Reminders', num: true, hidden: true, value: (i) => i.reminders },
  ]

  return (
    <>
      <div className="heading-row"><h1>Invoices</h1><button type="button" className="main-button" disabled={customers.length === 0} onClick={() => setAdding(true)}>New invoice</button></div>
      <Figures items={[
        { label: `Collected in ${monthName(now.month)}`, value: money(now.net), note: now.refunds > 0 ? `After ${money(now.refunds)} refunded` : undefined },
        { label: 'Waiting', value: money(sum(desk.invoices.filter((i) => i.status === 'open' && !isOverdue(i, today)))) },
        { label: 'Late', value: money(sum(late)), note: `${late.length} invoices` },
        { label: 'Payments that failed', value: desk.invoices.filter((i) => i.status === 'failed').length },
      ]} />
      {desk.invoices.length > 0 && (
        <section className="card gap">
          <h2>Money collected each month</h2>
          <LineChart
            labels={collected.map((c) => monthName(c.month))} height={200} summary={`Money collected each month, ${money(now.net)} in ${monthName(now.month)}`}
            series={[{ name: 'Collected', values: collected.map((c) => c.gross), tone: 'quiet' }, { name: 'After refunds', values: collected.map((c) => c.net), tone: 'main' }]} show={money} axis={shortMoney}
          />
        </section>
      )}
      <div className="tools">
        <label className="grow">Find a number or customer<input type="search" value={text} onChange={(e) => setText(e.target.value)} /></label>
        <label>Status<select value={state} onChange={(e) => setState(e.target.value)}>{STATES.map((s) => <option key={s}>{s}</option>)}</select></label>
        <label>Month<select value={month} onChange={(e) => setMonth(e.target.value)}><option value="">All</option>{months.map((m) => <option key={m} value={m}>{monthName(m)}</option>)}</select></label>
      </div>
      <DataTable
        name="invoices" rows={rows} columns={columns} rowKey={(i) => i.id} sort={{ key: 'issued', down: true }} empty="No invoice matches."
        bulk={(chosen, done) => {
          const ids = chosen.filter(canPay).map((i) => i.id)
          return (
            <>
              <button type="button" disabled={ids.length === 0} onClick={() => { act({ do: 'invoice.edit', ids, change: { status: 'paid', paidOn: today } }); toast(`${ids.length} marked as paid`); done() }}>Mark as paid</button>
              <button type="button" disabled={ids.length === 0} onClick={() => { act({ do: 'invoice.remind', ids }); toast(`${ids.length} reminders noted`); done() }}>Note a reminder</button>
            </>
          )
        }}
      />
      {open && <InvoiceDrawer key={open.id} invoice={open} onClose={() => { window.location.hash = href('invoices') }} />}
      {adding && <NewInvoice onClose={() => setAdding(false)} />}
    </>
  )
}
