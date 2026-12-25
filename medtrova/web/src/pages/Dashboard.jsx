import { useEffect, useState } from 'react'
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart,
  Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { apiGet, fmtDay, fmtMonth, fmtMoney } from '../api.js'
import KpiCard from '../components/KpiCard.jsx'

const C = { teal: '#2dd4bf', blue: '#60a5fa', amber: '#fbbf24', violet: '#a78bfa', rose: '#fb7185' }
const PIE_COLORS = [C.teal, C.blue, C.amber]

const tooltipStyle = {
  contentStyle: { background: '#14213a', border: '1px solid #1e2c48', borderRadius: 10, fontSize: 13 },
  labelStyle: { color: '#8fa3c0' },
}
const axis = { stroke: '#8fa3c0', fontSize: 11.5, tickLine: false, axisLine: { stroke: '#1e2c48' } }
const grid = <CartesianGrid strokeDasharray="3 6" stroke="#1e2c48" vertical={false} />

const KPI_LABELS = {
  bed_occupancy: ['Bed Occupancy %', C.teal],
  avg_discharge_time: ['Avg Discharge Time (days)', C.blue],
  billing_cycle: ['Billing Cycle (days)', C.amber],
  staff_utilization: ['Staff Utilization %', C.violet],
  cost_per_patient: ['Cost per Patient ($)', C.rose],
}

function Chart({ title, hint, children }) {
  return (
    <div className="card">
      <h3>{title}</h3>
      <ResponsiveContainer width="100%" height={250}>{children}</ResponsiveContainer>
      {hint && <div className="hint">{hint}</div>}
    </div>
  )
}

export default function Dashboard({ role }) {
  const [data, setData] = useState(null)
  const [err, setErr] = useState(null)

  useEffect(() => {
    let alive = true
    setData(null)
    const wantOps = role !== 'finance'
    const wantFin = role !== 'operations'
    Promise.all([
      apiGet('kpis', { role }),
      apiGet('trends/monthly', { role }),
      wantOps ? apiGet('occupancy/departments', { role }) : null,
      wantOps ? apiGet('discharge/departments', { role }) : null,
      wantOps ? apiGet('staffing/utilization', { role }) : null,
      wantFin ? apiGet('billing/payer-mix', { role }) : null,
      wantFin ? apiGet('cost/departments', { role }) : null,
    ]).then(([kpis, trends, occ, los, staff, payer, cost]) => {
      if (alive) setData({ kpis, trends, occ, los, staff, payer, cost })
    }).catch((e) => alive && setErr(e.message))
    return () => { alive = false }
  }, [role])

  if (err) return <div className="error">Failed to load: {err}</div>
  if (!data) return <div className="loading">Loading {role} view…</div>

  const { kpis, trends, occ, los, staff, payer, cost } = data

  return (
    <main className="page">
      <h1>{role[0].toUpperCase() + role.slice(1)} view</h1>
      <p className="sub">
        30-day window ending {kpis.as_of} · KPIs scoped to the <b>{role}</b> role by the API
      </p>

      <div className="grid kpi-row" style={{ marginBottom: 16 }}>
        {kpis.kpis.map((k) => <KpiCard key={k.key} kpi={k} />)}
      </div>

      {/* ---------------- operations ---------------- */}
      {role === 'operations' && (
        <>
          <div className="grid two-col" style={{ marginBottom: 16 }}>
            <Chart title="Hospital-wide occupancy — last 60 days"
              hint="A patient occupies a bed on every calendar day between admit and discharge.">
              <AreaChart data={occ.daily}>
                {grid}
                <XAxis dataKey="date_key" tickFormatter={fmtDay} {...axis} minTickGap={28} />
                <YAxis domain={[0, 100]} unit="%" {...axis} width={44} />
                <Tooltip {...tooltipStyle} labelFormatter={fmtDay} />
                <Area dataKey="occupancy_pct" name="Occupancy" stroke={C.teal}
                  fill={C.teal} fillOpacity={0.12} strokeWidth={2} />
              </AreaChart>
            </Chart>
            <div className="card">
              <h3>Occupancy by department — 30d avg</h3>
              <table>
                <thead><tr><th>Department</th><th className="num">Beds</th><th className="num">Census</th><th className="num">Occupancy</th></tr></thead>
                <tbody>
                  {occ.departments.map((d) => (
                    <tr key={d.dept_name}>
                      <td>{d.dept_name}</td>
                      <td className="num">{d.bed_capacity}</td>
                      <td className="num">{d.avg_census}</td>
                      <td className="num">
                        <span className={`pill ${d.occupancy_pct > 92 ? 'bad' : d.occupancy_pct > 85 ? 'warn' : ''}`}>
                          {d.occupancy_pct}%
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div className="grid half">
            <Chart title="Staff utilization by department — 30d">
              <BarChart data={staff.by_department}>
                {grid}
                <XAxis dataKey="dept_name" {...axis} interval={0} angle={-14} textAnchor="end" height={52} />
                <YAxis domain={[0, 110]} unit="%" {...axis} width={44} />
                <Tooltip {...tooltipStyle} />
                <Bar dataKey="utilization_pct" name="Utilization" fill={C.violet} radius={[5, 5, 0, 0]} />
              </BarChart>
            </Chart>
            <Chart title="Avg length of stay by department — 30d">
              <BarChart data={los.departments}>
                {grid}
                <XAxis dataKey="dept_name" {...axis} interval={0} angle={-14} textAnchor="end" height={52} />
                <YAxis unit="d" {...axis} width={40} />
                <Tooltip {...tooltipStyle} />
                <Bar dataKey="avg_los_days" name="Avg LOS (days)" fill={C.blue} radius={[5, 5, 0, 0]} />
              </BarChart>
            </Chart>
          </div>
        </>
      )}

      {/* ---------------- finance ---------------- */}
      {role === 'finance' && (
        <>
          <div className="grid two-col" style={{ marginBottom: 16 }}>
            <Chart title="Billed vs collected — monthly"
              hint={`Outstanding: ${payer.outstanding.invoices.toLocaleString()} invoices · ${fmtMoney(payer.outstanding.amount)} unpaid`}>
              <BarChart data={payer.monthly}>
                {grid}
                <XAxis dataKey="ym" tickFormatter={fmtMonth} {...axis} minTickGap={24} />
                <YAxis tickFormatter={fmtMoney} {...axis} width={58} />
                <Tooltip {...tooltipStyle} labelFormatter={fmtMonth} formatter={(v) => fmtMoney(v)} />
                <Legend wrapperStyle={{ fontSize: 12.5 }} />
                <Bar dataKey="billed" name="Billed" fill={C.blue} radius={[4, 4, 0, 0]} />
                <Bar dataKey="collected" name="Collected" fill={C.teal} radius={[4, 4, 0, 0]} />
              </BarChart>
            </Chart>
            <Chart title="Payer mix — billed, last 60d">
              <PieChart>
                <Pie data={payer.payers} dataKey="billed" nameKey="payer_name"
                  innerRadius={55} outerRadius={88} paddingAngle={3} stroke="none">
                  {payer.payers.map((p, i) => <Cell key={p.payer_name} fill={PIE_COLORS[i % 3]} />)}
                </Pie>
                <Tooltip {...tooltipStyle} formatter={(v) => fmtMoney(v)} />
                <Legend wrapperStyle={{ fontSize: 12.5 }} />
              </PieChart>
            </Chart>
          </div>
          <div className="grid half">
            <Chart title="Billing cycle trend — days from invoice to payment">
              <LineChart data={trends.series.billing_cycle}>
                {grid}
                <XAxis dataKey="ym" tickFormatter={fmtMonth} {...axis} minTickGap={24} />
                <YAxis unit="d" {...axis} width={40} />
                <Tooltip {...tooltipStyle} labelFormatter={fmtMonth} />
                <Line dataKey="value" name="Avg cycle (days)" stroke={C.amber} strokeWidth={2} dot={false} />
              </LineChart>
            </Chart>
            <Chart title="Cost per patient by department — 30d">
              <BarChart data={cost.departments}>
                {grid}
                <XAxis dataKey="dept_name" {...axis} interval={0} angle={-14} textAnchor="end" height={52} />
                <YAxis tickFormatter={fmtMoney} {...axis} width={56} />
                <Tooltip {...tooltipStyle} formatter={(v) => fmtMoney(v)} />
                <Bar dataKey="cost_per_patient" name="Cost / patient" fill={C.rose} radius={[5, 5, 0, 0]} />
              </BarChart>
            </Chart>
          </div>
        </>
      )}

      {/* ---------------- leadership ---------------- */}
      {role === 'leadership' && (
        <>
          <div className="grid half" style={{ marginBottom: 16 }}>
            {Object.entries(trends.series).map(([key, series]) => {
              const [label, color] = KPI_LABELS[key]
              return (
                <Chart key={key} title={`${label} — 12 months`}>
                  <LineChart data={series}>
                    {grid}
                    <XAxis dataKey="ym" tickFormatter={fmtMonth} {...axis} minTickGap={24} />
                    <YAxis {...axis} width={52}
                      tickFormatter={key === 'cost_per_patient' ? fmtMoney : undefined} />
                    <Tooltip {...tooltipStyle} labelFormatter={fmtMonth}
                      formatter={key === 'cost_per_patient' ? (v) => fmtMoney(v) : undefined} />
                    <Line dataKey="value" name={label} stroke={color} strokeWidth={2} dot={false} />
                  </LineChart>
                </Chart>
              )
            })}
            <div className="card">
              <h3>Department summary — 30d</h3>
              <table>
                <thead><tr><th>Department</th><th className="num">Occupancy</th><th className="num">Avg LOS</th><th className="num">Cost / patient</th></tr></thead>
                <tbody>
                  {occ.departments.map((d) => {
                    const l = los.departments.find((x) => x.dept_name === d.dept_name)
                    const c = cost.departments.find((x) => x.dept_name === d.dept_name)
                    return (
                      <tr key={d.dept_name}>
                        <td>{d.dept_name}</td>
                        <td className="num">{d.occupancy_pct}%</td>
                        <td className="num">{l ? `${l.avg_los_days}d` : '—'}</td>
                        <td className="num">{c ? fmtMoney(c.cost_per_patient) : '—'}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </main>
  )
}
