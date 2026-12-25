import { useCallback, useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { apiGet, apiPatch, exportCSV, fmtDate, fmtINR, hasPermission } from '../api.js'
import { useToast } from '../components/useToast.jsx'

const ORDER_PILL = {
  quote: '', confirmed: 'info', shipped: 'violet',
  installed: 'good', closed: 'good', cancelled: 'bad',
}
const NEXT_STATUS = { quote: 'confirmed', confirmed: 'shipped', shipped: 'installed', installed: 'closed' }
const INV_PILL = { paid: 'good', due: 'info', overdue: 'bad' }

export default function Orders({ user }) {
  const location = useLocation()
  const [tab, setTab] = useState(location.pathname === '/finance' ? 'invoices' : 'orders')
  const [orders, setOrders] = useState(null)
  const [inv, setInv] = useState(null)
  const [err, setErr] = useState(null)
  const [toast, notify] = useToast()
  const canAdvance = hasPermission(user, 'sales.manage')
  const canPay = hasPermission(user, 'finance.manage')
  const seesInvoices = hasPermission(user, 'finance.view')

  const load = useCallback(() => {
    apiGet('ops/orders', { portal: user.portal }).then(setOrders).catch((e) => setErr(e.message))
    if (hasPermission(user, 'finance.view')) {
      apiGet('ops/invoices', { portal: user.portal }).then(setInv).catch(() => {})
    }
  }, [user.role])

  useEffect(load, [load])

  const advance = async (o) => {
    try {
      await apiPatch(`ops/orders/${o.order_id}/status`, { status: NEXT_STATUS[o.status] })
      notify(`Order #${o.order_id} → ${NEXT_STATUS[o.status]}`)
      load()
    } catch (e) { notify(e.message, true) }
  }

  const pay = async (i) => {
    try {
      await apiPatch(`ops/invoices/${i.invoice_id}/pay`)
      notify(`Payment recorded for invoice #${i.invoice_id}`)
      load()
    } catch (e) { notify(e.message, true) }
  }

  if (err) return <div className="error">Failed to load: {err}</div>
  if (!orders) return <div className="loading">Loading orders…</div>

  return (
    <main className="page">
      <h1>Orders &amp; Billing</h1>
      <p className="sub">Procurement pipeline from quote to installation, and the invoices behind it.</p>

      <div className="tabs">
        {seesInvoices && <>
          <button className={tab === 'orders' ? 'active' : ''} onClick={() => setTab('orders')}>Orders</button>
          <button className={tab === 'invoices' ? 'active' : ''} onClick={() => setTab('invoices')}>Invoices &amp; AR</button>
        </>}
        <span className="spacer" />
        <button className="btn small ghost" onClick={() =>
          tab === 'orders' ? exportCSV(orders.orders, 'orders') : exportCSV(inv?.invoices || [], 'invoices')}>
          Export CSV</button>
      </div>

      {tab === 'orders' && (
        <div className="card">
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>#</th><th>Hospital</th><th>Items</th><th>Ordered</th>
                  <th className="num">Value</th><th>Status</th>
                  {canAdvance && <th>Advance</th>}
                </tr>
              </thead>
              <tbody>
                {orders.orders.map((o) => (
                  <tr key={o.order_id}>
                    <td>{o.order_id}</td>
                    <td>{o.hospital}<span style={{ color: 'var(--muted)' }}> · {o.city}</span></td>
                    <td style={{ color: 'var(--muted)', fontSize: 12.5 }}>{o.items}</td>
                    <td>{fmtDate(o.ordered_on)}</td>
                    <td className="num">{fmtINR(o.total_amount)}</td>
                    <td><span className={`pill ${ORDER_PILL[o.status]}`}>{o.status}</span></td>
                    {canAdvance && (
                      <td>
                        {NEXT_STATUS[o.status] && (
                          <button className="btn small ghost" onClick={() => advance(o)}>
                            → {NEXT_STATUS[o.status]}
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'invoices' && inv && (
        <>
          <div className="stat-strip">
            {['current', '1-30d', '31-60d', '60d+'].map((b) => {
              const row = inv.aging.find((x) => x.bucket === b)
              return (
                <div className="stat" key={b}>
                  <div className="v" style={{ color: b === 'current' ? 'var(--text)' : b === '60d+' ? 'var(--rose)' : 'var(--amber)' }}>
                    {fmtINR(row?.amount ?? 0)}
                  </div>
                  <div className="l">AR {b === 'current' ? 'not yet due' : `overdue ${b}`} ({row?.invoices ?? 0})</div>
                </div>
              )
            })}
          </div>
          <div className="card">
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>#</th><th>Hospital</th><th className="num">Amount</th>
                    <th>Issued</th><th>Due</th><th>Status</th>
                    {canPay && <th>Action</th>}
                  </tr>
                </thead>
                <tbody>
                  {inv.invoices.map((i) => (
                    <tr key={i.invoice_id}>
                      <td>{i.invoice_id}</td>
                      <td>{i.hospital}</td>
                      <td className="num">{fmtINR(i.amount)}</td>
                      <td>{fmtDate(i.issued_on)}</td>
                      <td>{fmtDate(i.due_on)}</td>
                      <td>
                        <span className={`pill ${INV_PILL[i.state]}`}>
                          {i.state === 'paid' ? `paid ${fmtDate(i.paid_on)}` : i.state}
                        </span>
                      </td>
                      {canPay && (
                        <td>{i.state !== 'paid' &&
                          <button className="btn small" onClick={() => pay(i)}>Record payment</button>}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
      {toast}
    </main>
  )
}
