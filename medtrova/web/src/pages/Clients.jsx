import { useEffect, useState } from 'react'
import { apiGet, exportCSV, fmtDate, fmtINR } from '../api.js'

export default function Clients() {
  const [data, setData] = useState(null)
  const [err, setErr] = useState(null)
  const [q, setQ] = useState('')

  useEffect(() => {
    apiGet('ops/hospitals').then(setData).catch((e) => setErr(e.message))
  }, [])

  if (err) return <div className="error">Failed to load: {err}</div>
  if (!data) return <div className="loading">Loading clients…</div>

  const list = data.hospitals.filter((h) =>
    (h.name + h.city).toLowerCase().includes(q.toLowerCase()))

  return (
    <main className="page">
      <h1>Client Hospitals</h1>
      <p className="sub">Every partner site we supply and service, ranked by lifetime billing.</p>
      <div className="toolbar">
        <input type="text" placeholder="Search name or city…" value={q}
          onChange={(e) => setQ(e.target.value)} />
        <button className="btn small ghost" onClick={() => exportCSV(list, 'clients')}
          disabled={!list.length}>Export CSV</button>
        <span className="count">{list.length} of {data.hospitals.length} clients</span>
      </div>
      <div className="card">
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Hospital</th><th>City</th><th>Tier</th><th>Contact</th>
                <th>Partner since</th><th className="num">Machines</th>
                <th className="num">Open tickets</th><th className="num">Lifetime billed</th>
              </tr>
            </thead>
            <tbody>
              {list.map((h) => (
                <tr key={h.hospital_id}>
                  <td>{h.name}</td>
                  <td style={{ color: 'var(--muted)' }}>{h.city}</td>
                  <td><span className={`pill ${h.tier === 'A' ? 'good' : h.tier === 'B' ? 'info' : ''}`}>Tier {h.tier}</span></td>
                  <td style={{ color: 'var(--muted)' }}>{h.contact_name} · {h.contact_phone}</td>
                  <td>{fmtDate(h.partner_since)}</td>
                  <td className="num">{h.assets}</td>
                  <td className="num">
                    {h.open_tickets > 0
                      ? <span className="pill warn">{h.open_tickets}</span>
                      : <span style={{ color: 'var(--muted)' }}>0</span>}
                  </td>
                  <td className="num">{fmtINR(h.lifetime_billed)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  )
}
