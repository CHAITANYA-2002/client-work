import { useCallback, useEffect, useState } from 'react'
import { apiGet, apiPatch, fmtINR, hasPermission } from '../api.js'
import { useToast } from '../components/useToast.jsx'

export default function Inventory({ user }) {
  const [data, setData] = useState(null)
  const [err, setErr] = useState(null)
  const [toast, notify] = useToast()
  const canAdjust = hasPermission(user, 'inventory.manage')

  const load = useCallback(() => {
    apiGet('ops/parts', { portal: user.portal }).then(setData).catch((e) => setErr(e.message))
  }, [user.portal])

  useEffect(load, [load])

  const adjust = async (p, delta) => {
    try {
      await apiPatch(`ops/parts/${p.part_id}/stock`, { delta })
      load()
    } catch (e) { notify(e.message, true) }
  }

  if (err) return <div className="error">Failed to load: {err}</div>
  if (!data) return <div className="loading">Loading spare parts…</div>

  const low = data.parts.filter((p) => p.stock_qty <= p.reorder_level)

  return (
    <main className="page">
      <h1>Spare-Parts Inventory</h1>
      <p className="sub">
        {data.parts.length} SKUs · {low.length} at or below reorder point.
        Usage counts come from parts consumed on service tickets in the last 90 days.
      </p>
      <div className="card">
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Code</th><th>Part</th><th>Category</th>
                <th className="num">In stock</th><th className="num">Reorder at</th>
                <th className="num">Used (90d)</th><th className="num">Unit cost</th>
                <th>Status</th>{canAdjust && <th>Adjust</th>}
              </tr>
            </thead>
            <tbody>
              {data.parts.map((p) => (
                <tr key={p.part_id}>
                  <td style={{ fontFamily: 'Consolas, monospace', fontSize: 12.5 }}>{p.part_code}</td>
                  <td>{p.name}</td>
                  <td style={{ color: 'var(--muted)' }}>{p.category}</td>
                  <td className="num"><b>{p.stock_qty}</b></td>
                  <td className="num" style={{ color: 'var(--muted)' }}>{p.reorder_level}</td>
                  <td className="num">{p.used_90d}</td>
                  <td className="num">{fmtINR(p.unit_cost)}</td>
                  {canAdjust && <td>
                    {p.stock_qty === 0 ? <span className="pill bad">out of stock</span>
                      : p.stock_qty <= p.reorder_level ? <span className="pill warn">reorder</span>
                        : <span className="pill good">ok</span>}
                  </td>}
                  <td>
                    <div className="row-actions">
                      <button className="btn small ghost" disabled={p.stock_qty === 0}
                        onClick={() => adjust(p, -1)}>−1</button>
                      <button className="btn small ghost" onClick={() => adjust(p, +5)}>+5</button>
                    </div>
                  </td>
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
