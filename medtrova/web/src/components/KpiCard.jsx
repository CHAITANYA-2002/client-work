import { fmtMoney } from '../api.js'

// "good" direction differs per KPI: a falling cost is green,
// a falling occupancy is contextual, so we colour by improvement.
const LOWER_IS_BETTER = new Set(['avg_discharge_time', 'billing_cycle', 'cost_per_patient'])

export default function KpiCard({ kpi }) {
  const { key, label, unit, value, delta_pct: delta, good } = kpi
  const display = unit === '$' ? fmtMoney(value) : value ?? '—'
  let cls = 'flat', arrow = '→'
  if (delta != null && Math.abs(delta) >= 0.05) {
    const improved = LOWER_IS_BETTER.has(key) ? delta < 0 : delta > 0
    cls = improved ? 'up' : 'down'
    arrow = delta > 0 ? '▲' : '▼'
  }
  return (
    <div className="card kpi">
      <div className="label">{label}</div>
      <div className="value">
        {display}
        {unit !== '$' && <small>{unit}</small>}
      </div>
      <div className={`delta ${cls}`}>
        {delta == null ? 'no prior period' : `${arrow} ${Math.abs(delta)}% vs prev 30d`}
      </div>
      <div className="target">target: {good}</div>
    </div>
  )
}
