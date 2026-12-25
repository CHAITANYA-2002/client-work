import { toPlans } from '../../lib/metrics'
import { percent } from '../../lib/format'
import { href } from '../../route'
import { useBook } from '../../store'
import { DataTable, type Column } from '../../ui/DataTable'
import { useMoney } from '../../ui/settings'

interface Row {
  plan: string
  customers: number
  monthly: number
  share: number
  joined: number
  left: number
}

export function Plans() {
  const { entries, book, customers } = useBook()
  const { money } = useMoney()
  const live = toPlans(entries, book.changes)
  const rows: Row[] = [...new Set(customers.map((c) => c.plan))].map((plan) => ({
    plan, customers: 0, monthly: 0, share: 0, ...live.find((p) => p.plan === plan),
    joined: entries.filter((e) => e.plan === plan && (e.kind === 'joined' || e.kind === 'returned')).length,
    left: customers.filter((c) => c.plan === plan && c.monthly === 0).length,
  }))
  const columns: Column<Row>[] = [
    { key: 'plan', label: 'Plan', value: (p) => p.plan, show: (p) => <a href={href('subscriptions', p.plan)}>{p.plan}</a> },
    { key: 'customers', label: 'Paying now', num: true, value: (p) => p.customers },
    { key: 'monthly', label: 'A month', num: true, money: true, value: (p) => p.monthly, show: (p) => money(p.monthly) },
    { key: 'average', label: 'Average', num: true, money: true, value: (p) => (p.customers > 0 ? p.monthly / p.customers : 0), show: (p) => (p.customers > 0 ? money(Math.round(p.monthly / p.customers)) : 'None') },
    { key: 'share', label: 'Share of revenue', num: true, value: (p) => p.share, csv: (p) => percent(p.share), show: (p) => percent(p.share) },
    { key: 'joined', label: 'Joined on it', num: true, value: (p) => p.joined },
    { key: 'left', label: 'Left from it', num: true, value: (p) => p.left },
  ]
  return (
    <>
      <h1>Plans</h1>
      <p className="lead">What each plan brings in. Open a plan to see who is on it.</p>
      <DataTable name="plans" rows={rows} columns={columns} rowKey={(p) => p.plan} sort={{ key: 'monthly', down: true }} empty="There are no plans yet." />
    </>
  )
}
