import { useEffect, useState } from 'react'
import { apiGet } from '../api.js'

export default function Dictionary() {
  const [data, setData] = useState(null)
  const [err, setErr] = useState(null)

  useEffect(() => {
    apiGet('data-dictionary').then(setData).catch((e) => setErr(e.message))
  }, [])

  if (err) return <div className="error">Failed to load: {err}</div>
  if (!data) return <div className="loading">Loading dictionary…</div>

  const tables = Object.entries(data.tables).filter(([, t]) => t.object_type === 'table')
  const views = Object.entries(data.tables).filter(([, t]) => t.object_type === 'view')

  return (
    <main className="page">
      <h1>Data Dictionary</h1>
      <p className="sub">
        Generated live from the warehouse catalogue — the documentation the client's
        internal team owns and extends.
      </p>

      <div className="privacy" style={{ marginBottom: 22 }}>
        <b style={{ color: 'var(--accent)' }}>Privacy boundary · </b>{data.privacy_note}
      </div>

      <div className="grid half" style={{ marginBottom: 16 }}>
        <div className="card">
          <h3>KPI calculation logic</h3>
          <table>
            <tbody>
              {Object.entries(data.kpi_definitions).map(([k, def]) => (
                <tr key={k}>
                  <td style={{ whiteSpace: 'nowrap', verticalAlign: 'top' }}><code>{k}</code></td>
                  <td style={{ color: 'var(--muted)' }}>{def}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="card">
          <h3>KPI views ({views.length})</h3>
          {views.map(([name, t]) => (
            <div key={name} className="dict-table">
              <code>{name}</code>{' '}
              <span style={{ color: 'var(--muted)', fontSize: 13 }}>
                — {t.columns.map((c) => c.name).join(', ')}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <h3>Warehouse tables ({tables.length})</h3>
        <table>
          <thead><tr><th>Table</th><th>Columns</th></tr></thead>
          <tbody>
            {tables.map(([name, t]) => (
              <tr key={name}>
                <td style={{ whiteSpace: 'nowrap', verticalAlign: 'top' }}><code>{name}</code></td>
                <td style={{ color: 'var(--muted)' }}>
                  {t.columns.map((c) => `${c.name} (${c.type.toLowerCase()})`).join(' · ')}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  )
}
