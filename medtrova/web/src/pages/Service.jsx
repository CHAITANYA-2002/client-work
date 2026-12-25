import { useCallback, useEffect, useState } from 'react'
import { apiGet, apiPatch, apiPost, exportCSV, fmtDate, hasPermission } from '../api.js'
import { useToast } from '../components/useToast.jsx'

const PRIO_PILL = { critical: 'bad', high: 'warn', medium: 'info', low: '' }
const STATUS_PILL = { open: 'bad', in_progress: 'warn', resolved: 'good', closed: '' }

export default function Service({ user }) {
  const [data, setData] = useState(null)
  const [techs, setTechs] = useState([])
  const [err, setErr] = useState(null)
  const [status, setStatus] = useState('active')
  const [showNew, setShowNew] = useState(false)
  const [assets, setAssets] = useState(null)
  const [form, setForm] = useState({ asset_id: '', type: 'breakdown', priority: 'medium', issue: '' })
  const [toast, notify] = useToast()
  const canCreate = hasPermission(user, 'service.manage')
  // Hospital users raise tickets; acting on them is the provider's job.
  const actor = canCreate && user.portal !== 'client'
  const isEngineer = user.role === 'technician'

  const load = useCallback(() => {
    apiGet('ops/tickets', { portal: user.portal }).then(setData).catch((e) => setErr(e.message))
    if (canCreate && user.portal !== 'client' && !isEngineer) {
      apiGet('ops/technicians', { portal: user.portal }).then((d) => setTechs(d.technicians)).catch(() => {})
    }
  }, [user.role])

  useEffect(load, [load])

  const act = async (id, body) => {
    try {
      await apiPatch(`ops/tickets/${id}`, body)
      notify(body.action === 'assign' ? 'Technician assigned' : `Ticket ${body.action}d`)
      load()
    } catch (e) {
      notify(e.message, true)
    }
  }

  const openNew = async () => {
    setShowNew(!showNew)
    if (!assets) {
      try {
        const d = await apiGet('ops/assets', { portal: user.portal })
        setAssets(d.assets.filter((a) => a.status !== 'decommissioned'))
      } catch (e) { notify(e.message, true) }
    }
  }

  const createTicket = async () => {
    try {
      const r = await apiPost('ops/tickets', { ...form, asset_id: +form.asset_id })
      notify(`Ticket #${r.ticket_id} opened`)
      setShowNew(false)
      setForm({ asset_id: '', type: 'breakdown', priority: 'medium', issue: '' })
      load()
    } catch (e) {
      notify(e.message, true)
    }
  }

  if (err) return <div className="error">Failed to load: {err}</div>
  if (!data) return <div className="loading">Loading service queue…</div>

  const list = data.tickets.filter((t) =>
    status === 'all' ? true
      : status === 'active' ? (t.status === 'open' || t.status === 'in_progress')
        : t.status === status)

  return (
    <main className="page">
      <h1>Service Management</h1>
      <p className="sub">
        Breakdown, preventive and installation tickets across the installed fleet.
        SLA clocks: critical 24h · high 48h · medium 72h · low 120h.
      </p>

      <div className="toolbar">
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="active">Active (open + in progress)</option>
          <option value="open">Open</option>
          <option value="in_progress">In progress</option>
          <option value="resolved">Resolved</option>
          <option value="closed">Closed</option>
          <option value="all">All</option>
        </select>
        {canCreate && <button className="btn small" onClick={openNew}>{showNew ? 'Cancel' : '+ New ticket'}</button>}
        <button className="btn small ghost" onClick={() => exportCSV(list, 'service-tickets')}
          disabled={!list.length}>Export CSV</button>
        <span className="count">{list.length} tickets</span>
      </div>

      {showNew && (
        <div className="card" style={{ marginBottom: 16 }}>
          <h3>Open a ticket</h3>
          <div className="inline-form">
            <div className="field">
              <label>Machine</label>
              <select value={form.asset_id} onChange={(e) => setForm({ ...form, asset_id: e.target.value })}>
                <option value="">{assets ? 'Select machine…' : 'Loading…'}</option>
                {(assets || []).map((a) => (
                  <option key={a.asset_id} value={a.asset_id}>
                    {a.serial_no} — {a.model} @ {a.hospital}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Type</label>
              <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                <option value="breakdown">Breakdown</option>
                <option value="preventive">Preventive</option>
                <option value="installation">Installation</option>
              </select>
            </div>
            <div className="field">
              <label>Priority</label>
              <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                <option value="critical">Critical (24h)</option>
                <option value="high">High (48h)</option>
                <option value="medium">Medium (72h)</option>
                <option value="low">Low (120h)</option>
              </select>
            </div>
            <div className="field" style={{ flex: 1, minWidth: 220 }}>
              <label>Issue</label>
              <input value={form.issue} placeholder="Describe the issue…"
                onChange={(e) => setForm({ ...form, issue: e.target.value })} />
            </div>
            <button className="btn" disabled={!form.asset_id} onClick={createTicket}>Open ticket</button>
          </div>
        </div>
      )}

      <div className="card">
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>#</th><th>Machine</th><th>Site</th><th>Issue</th><th>Priority</th>
                <th>Opened</th><th>Status</th><th>Technician</th>
                {canCreate && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {list.map((t) => (
                <tr key={t.ticket_id}>
                  <td>{t.ticket_id}</td>
                  <td>{t.model}<div style={{ color: 'var(--muted)', fontSize: 11.5, fontFamily: 'Consolas, monospace' }}>{t.serial_no}</div></td>
                  <td style={{ color: 'var(--muted)' }}>{t.hospital}</td>
                  <td>{t.issue}<div style={{ color: 'var(--muted)', fontSize: 11.5 }}>{t.type} · SLA {t.sla_hours}h{t.hours_to_resolve != null && ` · resolved in ${t.hours_to_resolve}h`}</div></td>
                  <td><span className={`pill ${PRIO_PILL[t.priority]}`}>{t.priority}</span></td>
                  <td>{fmtDate(t.opened_on)}</td>
                  <td><span className={`pill ${STATUS_PILL[t.status]}`}>{t.status.replace('_', ' ')}</span></td>
                  <td style={{ color: 'var(--muted)' }}>{t.technician ?? '—'}</td>
                  {actor && (
                    <td>
                      <div className="row-actions">
                        {t.status === 'open' && (isEngineer
                          ? <button className="btn small" title="Assign this ticket to yourself"
                              onClick={() => act(t.ticket_id, { action: 'assign', technician_id: user.id })}>Take ticket</button>
                          : <select defaultValue="" onChange={(e) => e.target.value &&
                              act(t.ticket_id, { action: 'assign', technician_id: +e.target.value })}>
                              <option value="" disabled>Assign…</option>
                              {techs.map((x) => (
                                <option key={x.user_id} value={x.user_id}>
                                  {x.full_name} ({x.active_tickets})
                                </option>
                              ))}
                            </select>)}
                        {t.status === 'in_progress' && (!isEngineer || t.assigned_to === user.id) &&
                          <button className="btn small" onClick={() => act(t.ticket_id, { action: 'resolve' })}>Resolve</button>}
                        {t.status === 'resolved' && !isEngineer &&
                          <button className="btn small ghost" onClick={() => act(t.ticket_id, { action: 'close' })}>Close</button>}
                      </div>
                    </td>
                  )}
                  {!actor && canCreate && <td style={{ color: 'var(--muted)', fontSize: 12 }}>provider-managed</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {toast}
    </main>
  )
}
