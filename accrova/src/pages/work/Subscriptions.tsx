import { useState } from 'react'
import { isOverdue } from '../../desk/money'
import { useDesk } from '../../desk/store'
import type { CustomerRow } from '../../lib/book'
import { addMonths, dayName, monthOf } from '../../lib/dates'
import { href } from '../../route'
import { useBook } from '../../store'
import { DataTable, type Column } from '../../ui/DataTable'
import { Choice, choices, Figures, Tag } from '../../ui/kit'
import { useMoney } from '../../ui/settings'
import { useToast } from '../../ui/Toasts'

type State = 'Active' | 'Payment late' | 'Left'

export function Subscriptions({ plan }: { plan: string | null }) {
  const { customers, book, today } = useBook()
  const { desk, act } = useDesk()
  const { money } = useMoney()
  const toast = useToast()
  const [show, setShow] = useState('All')
  const [text, setText] = useState('')
  const late = new Set(desk.invoices.filter((i) => isOverdue(i, today)).map((i) => i.customer))
  const stateOf = (c: CustomerRow): State => (c.monthly === 0 ? 'Left' : late.has(c.customer) ? 'Payment late' : 'Active')
  const nextBill = `${addMonths(monthOf(today), 1)}-01`
  const renews = (c: CustomerRow) => book.profiles.find((p) => p.customer === c.customer)?.renewsOn ?? ''
  const rows = customers.filter((c) => (show === 'All' || stateOf(c) === show) && (!plan || c.plan === plan) && c.customer.toLowerCase().includes(text.trim().toLowerCase()))
  const paying = customers.filter((c) => c.monthly > 0)

  const columns: Column<CustomerRow>[] = [
    { key: 'customer', label: 'Customer', value: (c) => c.customer, show: (c) => <a href={href('customers', c.customer)}>{c.customer}</a> },
    { key: 'plan', label: 'Plan', value: (c) => c.plan },
    { key: 'state', label: 'Status', value: stateOf, show: (c) => <Tag text={stateOf(c)} /> },
    { key: 'monthly', label: 'A month', num: true, money: true, value: (c) => c.monthly, show: (c) => (c.monthly > 0 ? money(c.monthly) : '') },
    { key: 'yearly', label: 'A year', num: true, money: true, hidden: true, value: (c) => c.monthly * 12, show: (c) => (c.monthly > 0 ? money(c.monthly * 12) : '') },
    { key: 'since', label: 'Since', value: (c) => c.since, show: (c) => dayName(c.since) },
    { key: 'bill', label: 'Next bill', value: (c) => (c.monthly > 0 ? nextBill : ''), show: (c) => (c.monthly > 0 ? dayName(nextBill) : 'None') },
    { key: 'renews', label: 'Renews', value: renews, show: (c) => (c.monthly > 0 && renews(c) ? dayName(renews(c)) : 'Not set') },
    { key: 'change', label: 'Last change', hidden: true, value: (c) => c.lastChange, show: (c) => dayName(c.lastChange) },
  ]

  return (
    <>
      <h1>Subscriptions</h1>
      {plan && <p>Only the {plan} plan. <a href={href('subscriptions')}>Show every plan</a></p>}
      <Figures items={[
        { label: 'Active', value: paying.length - paying.filter((c) => late.has(c.customer)).length },
        { label: 'Payment late', value: paying.filter((c) => late.has(c.customer)).length },
        { label: 'Left, all time', value: customers.length - paying.length },
        { label: 'A year at this rate', value: money(paying.reduce((s, c) => s + c.monthly, 0) * 12) },
      ]} />
      <div className="tools">
        <label className="grow">Find a customer<input type="search" value={text} onChange={(e) => setText(e.target.value)} /></label>
        <Choice legend="Status" name="sub" value={show} options={choices(['All', 'Active', 'Payment late', 'Left'])} onChange={setShow} />
      </div>
      <DataTable
        name="subscriptions" rows={rows} columns={columns} rowKey={(c) => c.customer} sort={{ key: 'monthly', down: true }} empty="No subscription matches."
        bulk={(chosen, done) => (
          <button type="button" onClick={() => {
            const live = chosen.filter((c) => c.monthly > 0)
            act({ do: 'case.add', cases: live.map((c) => ({ customer: c.customer, title: 'Check in with them', severity: 'low', ruleId: null, openedOn: today, ownerId: desk.meId, nextOn: today, outcome: null })) })
            toast(`${live.length} cases opened`)
            done()
          }}>Open a case for each</button>
        )}
      />
    </>
  )
}
