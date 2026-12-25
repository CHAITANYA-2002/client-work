import { useMemo, useState } from 'react'
import { collectedBy, invoiceState, invoiceTotal } from '../desk/money'
import { PIPES } from '../desk/pipes'
import { useDesk } from '../desk/store'
import { monthName, monthOf, shortMonth } from '../lib/dates'
import { toDue } from '../lib/due'
import { KIND_LABEL, percent } from '../lib/format'
import { monthsBefore, toKpis, toPlans, toSteps, type Kpi } from '../lib/metrics'
import { href } from '../route'
import { useBook } from '../store'
import { LineChart, Spark, StepChart } from '../ui/charts'
import { Choice, Tag } from '../ui/kit'
import { useMoney } from '../ui/settings'

const LABEL: Record<Kpi['key'], string> = {
  mrr: 'Monthly revenue',
  customers: 'Paying customers',
  average: 'Average per customer',
  churn: 'Revenue lost in a month',
  retention: 'Kept from a year ago',
}

function KpiCard({ kpi, finished }: { kpi: Kpi; finished: string }) {
  const { money } = useMoney()
  const rate = kpi.key === 'churn' || kpi.key === 'retention'
  const show = (value: number) => {
    if (rate) return percent(value, 1)
    return kpi.key === 'customers' ? String(value) : money(Math.round(value))
  }
  const change = kpi.value !== null && kpi.before !== null ? kpi.value - kpi.before : null
  const good = change === null || Math.abs(change) < 1e-9 ? '' : change > 0 === (kpi.key !== 'churn') ? 'credit' : 'debit'
  const size = change === null ? '' : rate ? `${Math.abs(change * 100).toFixed(1)} points` : show(Math.abs(change))
  return (
    <article className="card kpi">
      <h2>{LABEL[kpi.key]}</h2>
      <p className="value">{kpi.value === null ? 'Too early' : show(kpi.value)}</p>
      <p className="small">
        {change === null ? 'Needs more months' : good === '' ? 'No change' : (
          <><b className={good}>{change > 0 ? 'Up' : 'Down'} {size}</b> {rate ? `in ${finished}` : 'this month'}</>
        )}
      </p>
      <Spark values={kpi.trend} />
    </article>
  )
}

export function Overview() {
  const { book, entries, pages, customers, today } = useBook()
  const { desk, profiles } = useDesk()
  const { money, shortMoney } = useMoney()
  const [range, setRange] = useState('12')
  const [compare, setCompare] = useState(false)
  const kpis = useMemo(() => toKpis(entries, pages, today), [entries, pages, today])
  const plans = useMemo(() => toPlans(entries, book.changes), [entries, book.changes])
  const page = pages.at(-1)
  if (!page) return <p>There is no data yet. <a href={href('import')}>Import a CSV</a></p>

  const shown = pages.slice(-Number(range))
  const earlier = compare ? monthsBefore(pages, shown.length) : null
  const collected = collectedBy(desk.invoices, monthOf(today), Math.min(12, Number(range)))
  const trials = desk.leads.filter((l) => l.pipe === 'trial')
  const funnel = PIPES[2].stages.slice(0, 4).map((stage, i) => ({ stage, count: trials.filter((l) => l.stage !== PIPES[2].lost && PIPES[2].stages.indexOf(l.stage) >= i).length }))
  const states = ['Paid', 'Open', 'Late', 'Failed', 'Refunded', 'Cancelled'].map((state) => {
    const rows = desk.invoices.filter((i) => i.issuedOn >= `${shown[0].month}-01` && invoiceState(i, today) === state)
    return { state, count: rows.length, total: rows.reduce((sum, i) => sum + invoiceTotal(i), 0) }
  }).filter((row) => row.count > 0)
  const finished = shortMonth(pages.filter((p) => p.month < monthOf(today)).at(-1)?.month ?? page.month)
  const top = [...customers].filter((c) => c.monthly > 0).sort((a, b) => b.monthly - a.monthly).slice(0, 5)
  const due = toDue(profiles, new Map(customers.map((c) => [c.customer, c.monthly])), today).slice(0, 4)

  return (
    <>
      <div className="heading-row">
        <h1>Overview</h1>
        <div className="table-bar">
          <Choice legend="Months shown" name="range" value={range} options={['3', '6', '9', '12', '18'].map((n) => ({ value: n, label: n }))} onChange={setRange} />
          <label className="switch"><input type="checkbox" checked={compare} onChange={(e) => setCompare(e.target.checked)} /> Compare</label>
        </div>
      </div>
      <section className="kpis" aria-label="Key figures">
        {kpis.map((kpi) => <KpiCard key={kpi.key} kpi={kpi} finished={finished} />)}
      </section>

      <div className="grid">
        <section className="card wide">
          <h2>Monthly revenue</h2>
          <LineChart
            labels={shown.map((p) => monthName(p.month))} series={[
              ...(earlier ? [{ name: `${shown.length} months before`, values: earlier.map((p) => p.closing), tone: 'quiet' as const }] : []),
              { name: 'Revenue', values: shown.map((p) => p.closing), tone: 'main' as const },
            ]}
            summary={`Monthly revenue from ${money(shown[0].closing)} in ${monthName(shown[0].month)} to ${money(page.closing)} today`}
            show={money} axis={shortMoney}
          />
          {earlier && <p className="key"><i className="quiet" /> The {shown.length} months before <i className="main" /> These months</p>}
          {compare && !earlier && <p className="small">There is not enough data to compare {shown.length} months. Choose 9 or fewer.</p>}
        </section>
        <section className="card">
          <h2>By plan</h2>
          <ul className="plans">
            {plans.slice(0, 6).map((plan) => (
              <li key={plan.plan}>
                <span>{plan.plan}</span><b>{money(plan.monthly)}</b>
                <i><em style={{ width: percent(plan.share, 1) }} /></i>
                <small>{plan.customers} customers, {percent(plan.share)} of revenue</small>
              </li>
            ))}
          </ul>
        </section>
        <section className="card wide">
          <div className="heading-row">
            <h2>What changed in {monthName(page.month)}</h2>
            <a href={href('movements')}>See every change</a>
          </div>
          <StepChart steps={toSteps(page, KIND_LABEL, page.month === monthOf(today) ? 'Today' : 'Closing')} show={money} axis={shortMoney} />
        </section>
        <section className="card">
          <div className="heading-row"><h2>Biggest customers</h2><a href={href('customers')}>See all</a></div>
          <ul className="rows">
            {top.map((c) => (
              <li key={c.customer}><a href={href('customers', c.customer)}>{c.customer}</a><b>{money(c.monthly)}</b></li>
            ))}
          </ul>
        </section>
        {desk.invoices.length > 0 && (
          <section className="card wide">
            <div className="heading-row"><h2>Money collected</h2><a href={href('invoices')}>See invoices</a></div>
            <LineChart
              labels={collected.map((c) => monthName(c.month))} height={210} show={money} axis={shortMoney} summary="Money collected each month, before and after refunds"
              series={[{ name: 'Before refunds', values: collected.map((c) => c.gross), tone: 'quiet' }, { name: 'After refunds', values: collected.map((c) => c.net), tone: 'main' }]}
            />
            <p className="key"><i className="quiet" /> Before refunds <i className="main" /> After refunds</p>
          </section>
        )}
        {states.length > 0 && (
          <section className="card">
            <h2>Invoices in these months</h2>
            <ul className="rows">{states.map((row) => <li key={row.state}><Tag text={row.state} /><span>{row.count}</span><b>{money(row.total)}</b></li>)}</ul>
          </section>
        )}
        {trials.length > 0 && (
          <section className="card full">
            <div className="heading-row"><h2>From trial to customer</h2><a href={href('pipeline', 'trial')}>See trials</a></div>
            <ol className="funnel">
              {funnel.map((step) => <li key={step.stage}><b>{step.count}</b><span>{step.stage}</span><i style={{ height: `${Math.max(4, (step.count / Math.max(1, funnel[0].count)) * 100)}%` }} /><small>{percent(step.count / Math.max(1, funnel[0].count))}</small></li>)}
            </ol>
          </section>
        )}
        {due.length > 0 && (
          <section className="card full">
            <div className="heading-row"><h2>Renewals to look at first</h2><a href={href('renewals')}>See all</a></div>
            <ul className="rows due-rows">
              {due.map((row) => (
                <li key={row.profile.customer}>
                  <a href={href('customers', row.profile.customer)}>{row.profile.customer}</a>
                  <span>{row.reasons.map((r) => r.text).join('. ') || 'Nothing looks wrong'}</span>
                  <span>{row.daysLeft === 0 ? 'Today' : `${row.daysLeft} days left`}</span>
                  <b>{money(row.monthly)}</b>
                  <span className={`stamp ${row.worry.replace(/ /g, '-')}`}>{row.worry}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  )
}
