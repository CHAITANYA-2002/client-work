import { useEffect, useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { apiGet } from '../api.js'

const ISSUE_HELP = {
  unparseable_date: 'Date string matched none of the four known source formats',
  negative_cost: 'Total cost below zero — likely a reversal posted to the wrong field',
  impossible_los: 'Length of stay above the 60-day plausibility cap',
  negative_los: 'Discharge timestamp precedes admission',
  impossible_hours: 'Worked hours above 24h in a single shift',
  missing_amount: 'Invoice with no billed amount',
  orphan_invoice: 'Invoice references an admission the ETL rejected upstream',
}

export default function DataQuality({ role }) {
  const [data, setData] = useState(null)
  const [err, setErr] = useState(null)

  useEffect(() => {
    apiGet('review-queue', { role }).then(setData).catch((e) => setErr(e.message))
  }, [role])

  if (err) return <div className="error">Failed to load: {err}</div>
  if (!data) return <div className="loading">Loading review queue…</div>

  const run = data.latest_run
  const pct = run ? ((100 * run.loaded_rows) / run.source_rows).toFixed(1) : '—'

  return (
    <main className="page">
      <h1>Data Quality</h1>
      <p className="sub">
        What the ETL did with the last extract — and what it refused to load.
        Flagged records are parked here for manual review instead of poisoning the KPIs.
      </p>

      {run && (
        <div className="stat-strip">
          <div className="stat"><div className="v">{run.source_rows.toLocaleString()}</div><div className="l">source rows</div></div>
          <div className="stat"><div className="v">{run.loaded_rows.toLocaleString()}</div><div className="l">loaded ({pct}%)</div></div>
          <div className="stat"><div className="v">{run.imputed_rows.toLocaleString()}</div><div className="l">imputed (dept median)</div></div>
          <div className="stat"><div className="v">{run.flagged_rows.toLocaleString()}</div><div className="l">flagged for review</div></div>
          <div className="stat"><div className="v">{run.notes.match(/\d+/)?.[0] ?? '—'}</div><div className="l">duplicates dropped</div></div>
        </div>
      )}

      <div className="grid two-col" style={{ marginBottom: 16 }}>
        <div className="card">
          <h3>Open review items (first {data.items.length})</h3>
          <div style={{ maxHeight: 420, overflowY: 'auto' }}>
            <table>
              <thead><tr><th>#</th><th>Source</th><th>Issue</th><th>Detail</th></tr></thead>
              <tbody>
                {data.items.map((it) => (
                  <tr key={it.review_id}>
                    <td>{it.review_id}</td>
                    <td>{it.source_file}<span style={{ color: 'var(--muted)' }}>:{it.source_row}</span></td>
                    <td><span className="pill warn">{it.issue_type}</span></td>
                    <td style={{ color: 'var(--muted)' }}>{it.issue_detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div>
          <div className="card" style={{ marginBottom: 16 }}>
            <h3>Issues by type</h3>
            <ResponsiveContainer width="100%" height={210}>
              <BarChart data={data.summary} layout="vertical" margin={{ left: 30 }}>
                <CartesianGrid strokeDasharray="3 6" stroke="#1e2c48" horizontal={false} />
                <XAxis type="number" stroke="#8fa3c0" fontSize={11.5} tickLine={false} />
                <YAxis type="category" dataKey="issue_type" stroke="#8fa3c0" fontSize={11.5}
                  width={110} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={{ background: '#14213a', border: '1px solid #1e2c48', borderRadius: 10, fontSize: 13 }} />
                <Bar dataKey="n" name="Records" fill="#fbbf24" radius={[0, 5, 5, 0]} barSize={16} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="card">
            <h3>Issue glossary</h3>
            <table>
              <tbody>
                {data.summary.map((s) => (
                  <tr key={s.issue_type}>
                    <td style={{ whiteSpace: 'nowrap' }}><span className="pill">{s.issue_type}</span></td>
                    <td style={{ color: 'var(--muted)' }}>{ISSUE_HELP[s.issue_type] ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </main>
  )
}
