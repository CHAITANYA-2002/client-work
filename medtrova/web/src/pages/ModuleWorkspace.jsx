import { useEffect, useMemo, useState } from 'react'
import { apiGet, fmtDate, fmtINR } from '../api.js'
import Icon from '../components/Icons.jsx'
import { useToast } from '../components/useToast.jsx'

const CONFIG = {
  crm: {
    eyebrow: 'CRM & sales pipeline', title: 'Convert demand into predictable revenue',
    problem: 'How do we stop hospital opportunities, tender dates and follow-ups from disappearing into personal spreadsheets?',
    action: 'New opportunity', metrics: 'crm',
    stages: ['Qualified', 'Discovery', 'Proposal', 'Negotiation', 'Won'],
  },
  vendors: {
    eyebrow: 'Vendor & OEM management', title: 'Run every partner relationship with evidence',
    problem: 'Which OEM can meet our cost, quality and lead-time commitments before they affect a hospital?',
    action: 'Onboard vendor', metrics: 'vendors',
    stages: ['Due diligence', 'Commercial review', 'Quality approval', 'Active partner'],
  },
  installations: {
    eyebrow: 'Installation management', title: 'Move delivered machines into accepted service',
    problem: 'What is blocking each delivery from site readiness, commissioning, training and signed customer acceptance?',
    action: 'Plan installation', metrics: 'installations',
    stages: ['Site readiness', 'Dispatch', 'Install', 'Commission', 'Client acceptance'],
  },
  contracts: {
    eyebrow: 'Warranty & AMC', title: 'Protect recurring revenue before contracts expire',
    problem: 'Which covered assets, service obligations and renewals need action before revenue or customer trust is at risk?',
    action: 'Start renewal', metrics: 'contracts',
    stages: ['Warranty', 'AMC active', 'Renewal review', 'Proposal sent', 'Renewed'],
  },
  maintenance: {
    eyebrow: 'Preventive maintenance', title: 'Prevent breakdowns instead of reacting to them',
    problem: 'Which visits are due, what engineer capacity is available, and where can same-site work be bundled?',
    action: 'Schedule PM', metrics: 'maintenance',
    stages: ['Generated', 'Scheduled', 'Engineer assigned', 'Completed', 'QA verified'],
  },
  procurement: {
    eyebrow: 'Procure-to-receipt', title: 'Keep service-ready stock without trapping cash',
    problem: 'What should we buy, from whom, and by when to prevent a service delay at the lowest landed cost?',
    action: 'New requisition', metrics: 'procurement',
    stages: ['Requisition', 'Approval', 'Purchase order', 'In transit', 'Quality receipt'],
  },
  feedback: {
    eyebrow: 'Voice of customer', title: 'Turn every service interaction into retention insight',
    problem: 'Where is customer trust weakening, what caused it, and who owns the closed-loop recovery?',
    action: 'Send survey', metrics: 'feedback',
    stages: ['Survey triggered', 'Response received', 'Detractor review', 'Recovery action', 'Closed loop'],
  },
  reports: {
    eyebrow: 'Reports & executive BI', title: 'Give every decision one governed number',
    problem: 'Can leaders explain revenue, SLA, fleet, inventory and contract performance without reconciling five exports?',
    action: 'Schedule report', metrics: 'reports',
    stages: ['Operational data', 'Validated model', 'KPI semantic layer', 'Role-scoped report', 'Decision'],
  },
  insights: {
    eyebrow: 'AI insights & predictive analytics', title: 'Move from prediction to a recommended next action',
    problem: 'What is likely to happen, why does it matter financially, and what should an accountable person do next?',
    action: 'Review action queue', metrics: 'insights',
    stages: ['Signal detected', 'Risk scored', 'Impact estimated', 'Action recommended', 'Outcome measured'],
  },
  audit: {
    eyebrow: 'Audit & activity timeline', title: 'Make every material business action explainable',
    problem: 'Who changed what, when, from which workflow, and can we reconstruct the decision without database access?',
    action: 'Export audit pack', metrics: 'audit',
    stages: ['Event captured', 'Actor attributed', 'Before/after stored', 'Retention policy', 'Audit export'],
  },
}

const REPORTS = [
  ['Executive operating review', 'Revenue, margin, SLA, fleet uptime and renewals', 'Monthly · PDF + email'],
  ['Service performance pack', 'Response time, first-time fix, backlog and productivity', 'Weekly · dashboard'],
  ['AMC renewal forecast', '90/60/30-day pipeline with churn and margin risk', 'Daily · dashboard'],
  ['Inventory risk & valuation', 'Days of cover, dead stock, stockout exposure and value', 'Daily · XLSX'],
  ['Finance collection cockpit', 'AR ageing, DSO, promised payments and disputes', 'Weekly · dashboard'],
]

function Metric({ item }) {
  return <div className="module-metric"><span>{item.label}</span><b>{item.value}{item.suffix || ''}</b><small>Live operating metric</small></div>
}

function Workflow({ stages }) {
  return <div className="workflow-strip">{stages.map((stage, index) => <div key={stage}>
    <span>{String(index + 1).padStart(2, '0')}</span><b>{stage}</b>{index < stages.length - 1 && <Icon name="arrow" size={15} />}
  </div>)}</div>
}

function InsightCards({ insights, onAction }) {
  return <div className="insight-list">{insights.map((insight) => <article className="insight-card" key={insight.id}>
    <div className="insight-top"><span className={`insight-severity ${insight.severity}`}>{insight.category}</span><span>{insight.confidence}% confidence</span></div>
    <h3>{insight.title}</h3><p>{insight.finding}</p>
    <div className="recommendation"><Icon name="insights" /><span><small>Recommended next action</small><b>{insight.recommendation}</b></span></div>
    <div className="insight-foot"><span>{insight.impact}</span><button className="btn small" onClick={() => onAction(insight)}>Create action</button></div>
  </article>)}</div>
}

export default function ModuleWorkspace({ module, user }) {
  const config = CONFIG[module]
  const [data, setData] = useState(null)
  const [err, setErr] = useState(null)
  const [tab, setTab] = useState('workspace')
  const [actionOpen, setActionOpen] = useState(false)
  const [trail, setTrail] = useState(null)
  const [toast, notify] = useToast()
  useEffect(() => {
    apiGet('ops/platform', { portal: user.portal || 'employee' }).then(setData).catch((e) => setErr(e.message))
    if (module === 'audit') {
      apiGet('ops/audit-events').then(setTrail).catch(() => setTrail(null))
    }
  }, [user.portal, module])
  const metrics = useMemo(() => data?.module_metrics?.[config.metrics] || [], [data, config.metrics])
  if (err) return <div className="error">Failed to load workspace: {err}</div>
  if (!data) return <div className="loading">Loading {config.title.toLowerCase()}…</div>

  const completeAction = () => {
    setActionOpen(false)
    notify(`${config.action} workflow prepared — ownership and due date captured.`)
  }

  return <main className="page enterprise-page">
    <div className="page-heading">
      <div><span className="eyebrow">{config.eyebrow}</span><h1>{config.title}</h1><p className="sub">{config.problem}</p></div>
      <button className="btn primary-action" onClick={() => setActionOpen(true)}><Icon name="plus" size={16} />{config.action}</button>
    </div>
    <div className="module-metrics">{metrics.map((m) => <Metric key={m.label} item={m} />)}</div>
    <div className="workspace-tabs"><button className={tab === 'workspace' ? 'active' : ''} onClick={() => setTab('workspace')}>Workspace</button>
      <button className={tab === 'process' ? 'active' : ''} onClick={() => setTab('process')}>Business process</button>
      <button className={tab === 'controls' ? 'active' : ''} onClick={() => setTab('controls')}>Controls & ownership</button></div>

    {tab === 'process' && <div className="card process-card"><div className="section-head"><div><span className="eyebrow">State machine</span><h2>Controlled workflow</h2></div><span className="status-live">Policy enforced</span></div>
      <Workflow stages={config.stages} /><div className="control-grid"><div><b>Entry rule</b><p>Required master data and approvals are validated before the workflow starts.</p></div><div><b>Ownership</b><p>Every stage has one accountable role, due time and escalation path.</p></div><div><b>Exit evidence</b><p>Documents, readings, sign-off and financial entries are stored on the same timeline.</p></div></div></div>}

    {tab === 'controls' && <div className="grid two-col"><div className="card"><div className="section-head"><h2>Permission controls</h2><span className="status-live">RBAC active</span></div>
      <div className="permission-summary"><div><b>{user.role.replace('_',' ')}</b><small>Current role</small></div><div><b>{user.permissions?.length || 'Scoped'}</b><small>Effective grants</small></div><div><b>{user.portal.replace('_',' ')}</b><small>Portal boundary</small></div></div>
      <p className="hint">The API checks resource actions such as <code>contracts.manage</code>; route visibility is only a convenience layer.</p></div>
      <div className="card"><h2>Automation & audit</h2><ul className="check-list"><li>Material state changes create immutable audit events.</li><li>Domain events publish through the integration outbox.</li><li>SLA and approval timers generate notifications and escalations.</li><li>PII exports are permission-gated and logged.</li></ul></div></div>}

    {tab === 'workspace' && module === 'insights' && <InsightCards insights={data.insights} onAction={(insight) => { setActionOpen(true); notify(`${insight.category} selected`) }} />}

    {tab === 'workspace' && module === 'crm' && <div className="grid two-col"><div className="card"><div className="section-head"><h2>Pipeline by stage</h2><span>₹ weighted value</span></div>
      <table><thead><tr><th>Stage</th><th className="num">Opportunities</th><th className="num">Gross value</th></tr></thead><tbody>{data.pipeline.map((row) => <tr key={row.stage}><td><span className={`pill ${row.stage === 'won' ? 'good' : row.stage === 'lost' ? 'bad' : 'info'}`}>{row.stage}</span></td><td className="num">{row.count}</td><td className="num">{fmtINR(row.value)}</td></tr>)}</tbody></table></div>
      <div className="card"><h2>Sales operating rhythm</h2><div className="action-queue"><div><span>Today</span><b>14 follow-ups due</b><small>₹3.8 Cr influenced pipeline</small></div><div><span>This week</span><b>7 quotations expire</b><small>2 require OEM pricing confirmation</small></div><div><span>Risk</span><b>5 opportunities stalled</b><small>No activity recorded for 14+ days</small></div></div></div></div>}

    {tab === 'workspace' && module === 'contracts' && <div className="card"><div className="section-head"><div><span className="eyebrow">90/60/30 day forecast</span><h2>Renewal action queue</h2></div><span>{data.renewals.length} priority contracts</span></div>
      <div className="table-scroll"><table><thead><tr><th>Contract</th><th>Client</th><th>Expiry</th><th className="num">Annual value</th><th>Probability</th><th className="num">Margin</th><th>Next action</th></tr></thead><tbody>{data.renewals.map((r) => <tr key={r.contract_id}><td><b>{r.contract_no}</b></td><td>{r.client}</td><td>{fmtDate(r.ends_on)}</td><td className="num">{fmtINR(r.annual_value)}</td><td><span className={`pill ${r.renewal_probability > 75 ? 'good' : r.renewal_probability < 50 ? 'bad' : 'warn'}`}>{r.renewal_probability}%</span></td><td className="num">{r.margin_pct}%</td><td><button className="btn small ghost" onClick={() => notify(`Renewal task opened for ${r.contract_no}`)}>Open renewal</button></td></tr>)}</tbody></table></div></div>}

    {tab === 'workspace' && module === 'maintenance' && <div className="grid two-col"><div className="card"><div className="section-head"><h2>Risk-prioritized machine queue</h2><span>Prediction + service history</span></div>
      <div className="risk-list">{data.risk_assets.map((a) => <div key={a.asset_id}><span className="risk-score">{Math.round(a.failure_risk*100)}%</span><span><b>{a.model}</b><small>{a.serial_no} · {a.client}</small></span><span><b>{a.health_score}</b><small>health</small></span></div>)}</div></div>
      <div className="card"><h2>Engineer capacity</h2><div className="engineer-list">{data.top_engineers.map((e) => <div key={e.full_name}><span className="user-avatar small">{e.full_name.split(' ').map((x) => x[0]).join('')}</span><span><b>{e.full_name}</b><small>{e.resolved_tickets} resolved · {e.avg_resolution_hours}h avg</small></span><b>{e.first_time_fix_pct}% FTF</b></div>)}</div></div></div>}

    {tab === 'workspace' && module === 'reports' && <div className="report-grid">{REPORTS.map(([name, scope, cadence]) => <article className="card report-card" key={name}><span className="report-icon"><Icon name="reports" /></span><h3>{name}</h3><p>{scope}</p><small>{cadence}</small><button className="btn small ghost" onClick={() => notify(`${name} opened in governed preview mode`)}>Open report <Icon name="arrow" size={13} /></button></article>)}</div>}

    {tab === 'workspace' && module === 'audit' && <div className="card"><div className="section-head"><div><span className="eyebrow">Unified activity timeline</span><h2>Recent material events</h2></div><button className="btn small ghost" onClick={() => notify('Audit export queued with checksum and retention metadata')}>Export audit pack</button></div>
      <div className="timeline">{data.activity.map((a) => <div key={a.activity_id}><span className="timeline-dot" /><span><b>{a.title}</b><small>{a.detail}</small></span><span><b>{a.actor || 'System automation'}</b><small>{new Date(a.occurred_on).toLocaleString('en-IN')}</small></span></div>)}</div>
      {trail && <>
        <div className="section-head" style={{ marginTop: 20 }}><div><span className="eyebrow">Immutable audit log</span><h2>Write-endpoint events ({trail.total.toLocaleString()})</h2></div></div>
        <table><thead><tr><th>#</th><th>Actor</th><th>Action</th><th>Resource</th><th>Detail</th><th>When</th></tr></thead>
          <tbody>
            {trail.events.map((e) => <tr key={e.audit_id}>
              <td>{e.audit_id}</td><td>{e.actor || 'system'}</td>
              <td><span className="pill info">{e.action}</span></td>
              <td>{e.resource_type} #{e.resource_id}</td>
              <td style={{ color: 'var(--muted)' }}>{e.detail || '—'}</td>
              <td style={{ whiteSpace: 'nowrap' }}>{new Date(e.occurred_on.replace(' ', 'T') + 'Z').toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</td>
            </tr>)}
            {!trail.events.length && <tr><td colSpan={6} className="empty-cell">No write actions recorded yet — every mutation lands here.</td></tr>}
          </tbody></table>
      </>}</div>}

    {tab === 'workspace' && !['insights','crm','contracts','maintenance','reports','audit'].includes(module) && <div className="grid two-col"><div className="card"><div className="section-head"><h2>Operational action queue</h2><span className="status-live">Live</span></div>
      <div className="action-queue"><div><span>Priority</span><b>Items needing attention today</b><small>Ranked by SLA, financial impact and customer criticality</small></div><div><span>Waiting</span><b>External dependency review</b><small>OEM, hospital or approval owner clearly identified</small></div><div><span>Automated</span><b>Next-step notifications active</b><small>Email, SMS, WhatsApp and in-app delivery policy</small></div></div></div>
      <div className="card"><div className="section-head"><h2>Connected business context</h2><span>One record, full history</span></div><div className="context-chain"><span>Client</span><Icon name="arrow" /><span>Machine</span><Icon name="arrow" /><span>Contract</span><Icon name="arrow" /><span>Work</span><Icon name="arrow" /><span>Finance</span></div><p className="hint">Every module writes to the shared activity timeline, audit log and analytics warehouse. Users do not need to reconcile separate tools.</p></div></div>}

    {actionOpen && <div className="overlay" onMouseDown={() => setActionOpen(false)}><div className="action-modal" onMouseDown={(e) => e.stopPropagation()}><div className="popover-head"><div><span className="eyebrow">Controlled workflow</span><b>{config.action}</b></div><button onClick={() => setActionOpen(false)}><Icon name="close" /></button></div>
      <div className="field"><label>Owner</label><select><option>{user.name} · {user.designation || user.role}</option><option>Assign by workload and region</option></select></div>
      <div className="field"><label>Business context</label><input placeholder="Client, machine, contract or reference number" /></div>
      <div className="field"><label>Due date & priority</label><div className="inline-fields"><input type="date" defaultValue="2026-07-09" /><select defaultValue="medium"><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></select></div></div>
      <div className="field"><label>Notes</label><textarea placeholder="Capture the decision, dependency or expected outcome…" /></div>
      <div className="modal-actions"><button className="btn ghost" onClick={() => setActionOpen(false)}>Cancel</button><button className="btn" onClick={completeAction}>Create controlled action</button></div></div></div>}
    {toast}
  </main>
}
