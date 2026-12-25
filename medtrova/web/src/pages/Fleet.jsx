import { useEffect, useState } from 'react'
import { apiGet, exportCSV, fmtDate } from '../api.js'

const STATUS_PILL = { operational: 'good', under_maintenance: 'warn', decommissioned: '' }
const AMC_PILL = { active: 'good', expiring: 'warn', expired: 'bad' }

export default function Fleet({ user }) {
  const [data, setData] = useState(null)
  const [err, setErr] = useState(null)
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('all')
  const [amc, setAmc] = useState('all')

  useEffect(() => {
    apiGet('ops/assets', { portal: user.portal }).then(setData).catch((e) => setErr(e.message))
  }, [user.portal])

  if (err) return <div className="error">Failed to load: {err}</div>
  if (!data) return <div className="loading">Loading fleet…</div>

  const list = data.assets.filter((a) =>
    (status === 'all' || a.status === status) &&
    (amc === 'all' || a.amc_state === amc) &&
    (a.serial_no + a.model + a.hospital + a.city + a.category).toLowerCase().includes(q.toLowerCase()))

  const n = (s) => data.assets.filter((a) => a.status === s).length

  return (
    <main className="page">
      <h1>Installed Fleet</h1>
      <p className="sub">
        {data.assets.length} machines across client sites — {n('operational')} operational,{' '}
        {n('under_maintenance')} under maintenance, {n('decommissioned')} decommissioned.
      </p>
      <div className="toolbar">
        <input type="text" placeholder="Search serial, model, hospital…" value={q}
          onChange={(e) => setQ(e.target.value)} />
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">All statuses</option>
          <option value="operational">Operational</option>
          <option value="under_maintenance">Under maintenance</option>
          <option value="decommissioned">Decommissioned</option>
        </select>
        <select value={amc} onChange={(e) => setAmc(e.target.value)}>
          <option value="all">All AMC states</option>
          <option value="active">AMC active</option>
          <option value="expiring">AMC expiring ≤60d</option>
          <option value="expired">AMC expired</option>
        </select>
        <button className="btn small ghost" onClick={() => exportCSV(list, 'fleet')}
          disabled={!list.length}>Export CSV</button>
        <span className="count">{list.length} machines</span>
      </div>
      <div className="card">
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Serial</th><th>Model</th><th>Category</th><th>Brand</th>
                <th>Site</th><th>Installed</th><th>Status</th><th>AMC</th>
              </tr>
            </thead>
            <tbody>
              {!list.length && <tr><td colSpan={8} className="empty-cell">
                No machines match the current filters — adjust the status or AMC filter.</td></tr>}
              {list.map((a) => (
                <tr key={a.asset_id}>
                  <td style={{ fontFamily: 'Consolas, monospace', fontSize: 12.5 }}>{a.serial_no}</td>
                  <td>{a.model}</td>
                  <td style={{ color: 'var(--muted)' }}>{a.category}</td>
                  <td style={{ color: 'var(--muted)' }}>{a.brand}</td>
                  <td>{a.hospital}<span style={{ color: 'var(--muted)' }}> · {a.city}</span></td>
                  <td>{fmtDate(a.installed_on)}</td>
                  <td><span className={`pill ${STATUS_PILL[a.status]}`}>{a.status.replace('_', ' ')}</span></td>
                  <td>
                    <span className={`pill ${AMC_PILL[a.amc_state]}`}>
                      {a.amc_state === 'active' ? `to ${fmtDate(a.amc_expiry)}` : a.amc_state}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  )
}
