import { useMemo } from 'react'
import { monthName, monthOf, shortMonth } from '../lib/dates'
import { toDue } from '../lib/due'
import { KIND_LABEL, money, percent, shortMoney } from '../lib/format'
import { toKpis, toPlans, toSteps, type Kpi } from '../lib/metrics'
import type { Currency } from '../lib/types'
import { href } from '../route'
import { useBook } from '../store'
import { LineChart, Spark, StepChart } from '../ui/charts'

const LABEL: Record<Kpi['key'], string> = {
  mrr: 'Monthly revenue',
  customers: 'Paying customers',
  average: 'Average per customer',
  churn: 'Revenue lost in a month',
  retention: 'Kept from a year ago',
}

function KpiCard({ kpi, currency, finished }: { kpi: Kpi; currency: Currency; finished: string }) {
  const rate = kpi.key === 'churn' || kpi.key === 'retention'
  const show = (value: number) => {
    if (rate) return percent(value, 1)
    return kpi.key === 'customers' ? String(value) : money(Math.round(value), currency)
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
  const { currency } = book
  const kpis = useMemo(() => toKpis(entries, pages, today), [entries, pages, today])
  const plans = useMemo(() => toPlans(entries, book.changes), [entries, book.changes])
  const page = pages.at(-1)
  if (!page) return <p>There is no data yet. <a href={href('import')}>Import a CSV</a></p>

  const shown = pages.slice(-18)
  const finished = shortMonth(pages.filter((p) => p.month < monthOf(today)).at(-1)?.month ?? page.month)
  const top = [...customers].filter((c) => c.monthly > 0).sort((a, b) => b.monthly - a.monthly).slice(0, 5)
  const due = toDue(book.profiles, new Map(customers.map((c) => [c.customer, c.monthly])), today).slice(0, 4)
  const axis = (value: number) => shortMoney(value, currency)

  return (
    <>
      <h1>Overview</h1>
      <section className="kpis" aria-label="Key figures">
        {kpis.map((kpi) => <KpiCard key={kpi.key} kpi={kpi} currency={currency} finished={finished} />)}
      </section>

      <div className="grid">
        <section className="card wide">
          <h2>Monthly revenue</h2>
          <LineChart
            labels={shown.map((p) => monthName(p.month))} series={[{ name: 'Revenue', values: shown.map((p) => p.closing), tone: 'main' }]}
            summary={`Monthly revenue from ${money(shown[0].closing, currency)} in ${monthName(shown[0].month)} to ${money(page.closing, currency)} today`}
            show={(value) => money(value, currency)} axis={axis}
          />
        </section>
        <section className="card">
          <h2>By plan</h2>
          <ul className="plans">
            {plans.slice(0, 6).map((plan) => (
              <li key={plan.plan}>
                <span>{plan.plan}</span><b>{money(plan.monthly, currency)}</b>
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
          <StepChart steps={toSteps(page, KIND_LABEL, page.month === monthOf(today) ? 'Today' : 'Closing')} show={(value) => money(value, currency)} axis={axis} />
        </section>
        <section className="card">
          <div className="heading-row"><h2>Biggest customers</h2><a href={href('customers')}>See all</a></div>
          <ul className="rows">
            {top.map((c) => (
              <li key={c.customer}><a href={href('customers', c.customer)}>{c.customer}</a><b>{money(c.monthly, currency)}</b></li>
            ))}
          </ul>
        </section>
        {due.length > 0 && (
          <section className="card full">
            <div className="heading-row"><h2>Renewals to look at first</h2><a href={href('renewals')}>See all</a></div>
            <ul className="rows due-rows">
              {due.map((row) => (
                <li key={row.profile.customer}>
                  <a href={href('customers', row.profile.customer)}>{row.profile.customer}</a>
                  <span>{row.reasons.map((r) => r.text).join('. ') || 'Nothing looks wrong'}</span>
                  <span>{row.daysLeft === 0 ? 'Today' : `${row.daysLeft} days left`}</span>
                  <b>{money(row.monthly, currency)}</b>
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
