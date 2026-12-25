import { useEffect, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Link } from 'react-router-dom'
import { apiGet, fmtINR } from '../api.js'
import Icon from '../components/Icons.jsx'

const PORTAL_COPY = {
  employee: ['Enterprise command center', 'Operate revenue, equipment, service and customer commitments from one place.'],
  client: ['Hospital service workspace', 'See your installed machines, service commitments, planned maintenance and account history.'],
  vendor: ['OEM partner workspace', 'Track downstream installed base, orders, quality signals and shared customer commitments.'],
  super_admin: ['SaaS control plane', 'Monitor tenants, platform scale, access controls and operational health across the product.'],
}
const COLORS = ['#28b6a5', '#5b8def', '#a277ff']

function Kpi({ label, value, sub, tone = '', icon }) {
  return <div className={`executive-kpi ${tone}`}><span className="kpi-icon"><Icon name={icon} /></span><div><span>{label}</span><b>{value}</b><small>{sub}</small></div></div>
}

export default function OpsOverview({ user }) {
  const [data, setData] = useState(null)
  const [err, setErr] = useState(null)
  useEffect(() => { apiGet('ops/platform', { portal: user.portal || 'employee' }).then(setData).catch((e) => setErr(e.message)) }, [user.portal])
  if (err) return <div className="error">Failed to load command center: {err}</div>
  if (!data) return <div className="loading">Assembling your command center…</div>

  const copy = PORTAL_COPY[user.portal] || PORTAL_COPY.employee
  const fleet = data.fleet
  const tickets = data.tickets
  const finance = data.finance
  const pie = [{ name: 'Operational', value: fleet.operational || 0 }, { name: 'Under maintenance', value: fleet.down || 0 },
    { name: 'Other', value: Math.max(0, (fleet.total || 0) - (fleet.operational || 0) - (fleet.down || 0)) }]
  const pipeline = data.pipeline.filter((x) => !['lost'].includes(x.stage)).map((x) => ({ ...x, short: x.stage[0].toUpperCase() + x.stage.slice(1), crore: +(x.value / 1e7).toFixed(2) }))
  const unread = data.notifications.filter((x) => !x.read_on).length

  return <main className="page enterprise-page overview-page">
    <div className="overview-welcome">
      <div><span className="eyebrow">{copy[0]}</span><h1>Good morning, {user.name.split(' ')[0]}</h1><p>{copy[1]}</p></div>
      <div className="as-of"><span className="status-live">Live operations</span><small>Updated 2 Jul 2026 · 11:30 IST</small></div>
    </div>

    <div className="executive-kpis">
      <Kpi icon="assets" label="Fleet uptime" value={`${fleet.total ? (100*(fleet.operational||0)/fleet.total).toFixed(1) : 0}%`} sub={`${data.record_counts.machines.toLocaleString('en-IN')} installed machines`} />
      <Kpi icon="service" label="Active service" value={tickets.active || 0} sub={`${tickets.critical || 0} critical · ${tickets.sla_pct || 0}% SLA`} tone={tickets.critical ? 'danger' : ''} />
      <Kpi icon="contract" label="Revenue billed" value={fmtINR(finance.billed)} sub={`${fmtINR(finance.outstanding)} outstanding`} />
      <Kpi icon="clients" label="Client network" value={data.record_counts.clients} sub={`${data.record_counts.branches} branches · ${data.record_counts.vendors} OEMs`} />
      <Kpi icon="bell" label="Action center" value={unread} sub="unread risk & workflow alerts" tone={unread ? 'warning' : ''} />
    </div>

    <div className="grid dashboard-main-grid">
      <section className="card chart-card">
        <div className="section-head"><div><span className="eyebrow">Commercial</span><h2>Pipeline by stage</h2></div><Link to="/crm">Open CRM <Icon name="arrow" size={13} /></Link></div>
        <ResponsiveContainer width="100%" height={245}><BarChart data={pipeline} margin={{ top: 10, right: 8, left: -10, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 5" vertical={false} stroke="var(--border)" /><XAxis dataKey="short" tick={{ fill: 'var(--muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis tickFormatter={(v) => `₹${v}Cr`} tick={{ fill: 'var(--muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip formatter={(v) => [`₹${v} Cr`, 'Pipeline']} contentStyle={{ background: 'var(--surface-elevated)', border: '1px solid var(--border)', borderRadius: 10 }} />
          <Bar dataKey="crore" radius={[6,6,0,0]} fill="#4f88ff" /></BarChart></ResponsiveContainer>
      </section>
      <section className="card fleet-card"><div className="section-head"><div><span className="eyebrow">Installed base</span><h2>Fleet status</h2></div><Link to="/fleet">View machines <Icon name="arrow" size={13} /></Link></div>
        <div className="fleet-visual"><div className="donut-wrap"><ResponsiveContainer width="100%" height={190}><PieChart><Pie data={pie} dataKey="value" innerRadius={60} outerRadius={80} paddingAngle={2} stroke="none">{pie.map((_, i) => <Cell key={i} fill={COLORS[i]} />)}</Pie><Tooltip contentStyle={{ background: 'var(--surface-elevated)', border: '1px solid var(--border)', borderRadius: 10 }} /></PieChart></ResponsiveContainer><span><b>{fleet.total}</b><small>machines</small></span></div>
          <div className="legend-list">{pie.map((item, i) => <div key={item.name}><i style={{ background: COLORS[i] }} /><span>{item.name}</span><b>{item.value}</b></div>)}<div><i className="risk" /><span>High failure risk</span><b>{fleet.high_risk || 0}</b></div></div></div>
      </section>
      <section className="card action-center">
        <div className="section-head"><div><span className="eyebrow">Prescriptive intelligence</span><h2>What needs a decision</h2></div><Link to="/insights">View all insights <Icon name="arrow" size={13} /></Link></div>
        <div className="decision-list">{data.insights.slice(0,4).map((item) => <article key={item.id}><i className={`severity-bar ${item.severity}`} /><span><small>{item.category} · {item.confidence}% confidence</small><b>{item.title}</b><p>{item.recommendation}</p></span><button aria-label="Open insight"><Icon name="arrow" size={15} /></button></article>)}</div>
      </section>
    </div>

    <div className="grid dashboard-lower-grid">
      <section className="card"><div className="section-head"><div><span className="eyebrow">Predictive maintenance</span><h2>Highest-risk machines</h2></div><Link to="/maintenance">Open planner <Icon name="arrow" size={13} /></Link></div>
        <div className="risk-list compact">{data.risk_assets.slice(0,5).map((a) => <div key={a.asset_id}><span className="risk-score">{Math.round(a.failure_risk*100)}%</span><span><b>{a.model}</b><small>{a.client} · {a.serial_no}</small></span><span><b>{a.health_score}</b><small>health</small></span></div>)}</div>
      </section>
      <section className="card"><div className="section-head"><div><span className="eyebrow">Accountable execution</span><h2>Recent activity</h2></div><Link to="/audit">Full timeline <Icon name="arrow" size={13} /></Link></div>
        <div className="mini-timeline">{data.activity.slice(0,5).map((a) => <div key={a.activity_id}><i /><span><b>{a.title}</b><small>{a.actor || 'System'} · {new Date(a.occurred_on).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</small></span></div>)}</div>
      </section>
      <section className="card scale-card"><div className="section-head"><div><span className="eyebrow">Enterprise demo scale</span><h2>One operating model</h2></div></div>
        <div className="scale-grid">{Object.entries(data.record_counts).map(([key,value]) => <div key={key}><b>{value.toLocaleString('en-IN')}</b><span>{key.replace('_',' ')}</span></div>)}</div>
        <p className="hint">Synthetic data spans several years and feeds both operational workflows and the separate analytics star schema.</p>
      </section>
    </div>
  </main>
}
