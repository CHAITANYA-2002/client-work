import { useState } from 'react'
import { useDesk } from '../desk/store'
import type { CustomerRow } from '../lib/book'
import { dayName } from '../lib/dates'
import { reasonsFor } from '../lib/due'
import { href } from '../route'
import { useBook } from '../store'
import { DataTable, type Column } from '../ui/DataTable'
import { Choice, choices } from '../ui/kit'
import { useMoney } from '../ui/settings'
import { useToast } from '../ui/Toasts'
import { NewLead } from './work/Lead'

export function Customers() {
  const { customers, book, today } = useBook()
  const { desk, act, profiles } = useDesk()
  const { money } = useMoney()
  const toast = useToast()
  const [text, setText] = useState('')
  const [show, setShow] = useState('Paying')
  const [adding, setAdding] = useState(false)
  const profile = (c: CustomerRow) => profiles.find((p) => p.customer === c.customer)
  const worries = (c: CustomerRow) => {
    const known = profile(c)
    return known && c.monthly > 0 ? reasonsFor(known, today).map((r) => r.text) : []
  }
  const cases = (c: CustomerRow) => desk.cases.filter((k) => k.customer === c.customer && k.outcome === null).length
  const rows = customers
    .filter((c) => show === 'Everyone' || (show === 'Left' ? c.monthly === 0 : c.monthly > 0 && (show === 'Paying' || worries(c).length > 0)))
    .filter((c) => `${c.customer} ${c.plan} ${profile(c)?.contact ?? ''} ${profile(c)?.city ?? ''}`.toLowerCase().includes(text.trim().toLowerCase()))

  const all: Column<CustomerRow>[] = [
    { key: 'customer', label: 'Customer', value: (c) => c.customer, show: (c) => <a href={href('customers', c.customer)}>{c.customer}</a> },
    { key: 'plan', label: 'Plan', value: (c) => c.plan },
    { key: 'monthly', label: 'A month', num: true, money: true, value: (c) => c.monthly, show: (c) => (c.monthly > 0 ? money(c.monthly) : 'Left') },
    { key: 'worries', label: 'Worries', value: (c) => worries(c).join('. '), show: (c) => (worries(c).length > 0 ? <span className="debit">{worries(c).join('. ')}</span> : 'None') },
    { key: 'cases', label: 'Open cases', num: true, value: cases },
    { key: 'since', label: 'Since', value: (c) => c.since, show: (c) => dayName(c.since) },
    { key: 'contact', label: 'Person', hidden: true, value: (c) => profile(c)?.contact ?? '' },
    { key: 'city', label: 'City', hidden: true, value: (c) => profile(c)?.city ?? '' },
    { key: 'usage', label: 'Usage change', num: true, hidden: true, value: (c) => profile(c)?.usageChange ?? 0, show: (c) => (profile(c) ? `${profile(c)?.usageChange}%` : '') },
    { key: 'spoke', label: 'Last spoken to', hidden: true, value: (c) => profile(c)?.lastSpokeOn ?? '', show: (c) => dayName(profile(c)?.lastSpokeOn ?? c.since) },
    { key: 'renews', label: 'Renews', hidden: true, value: (c) => profile(c)?.renewsOn ?? '', show: (c) => dayName(profile(c)?.renewsOn ?? c.since) },
  ]
  // An imported CSV has no contacts or renewal dates, so those columns would be blank.
  const columns = all.filter((column) => book.profiles.length > 0 || !['worries', 'contact', 'city', 'usage', 'spoke', 'renews'].includes(column.key))

  return (
    <>
      <div className="heading-row"><h1>Customers</h1><button type="button" className="main-button" onClick={() => setAdding(true)}>Add lead</button></div>
      <div className="tools">
        <label className="grow">Find a name, plan, person or city<input type="search" value={text} onChange={(e) => setText(e.target.value)} /></label>
        <Choice legend="Show" name="show" value={show} options={choices(['Paying', 'With worries', 'Left', 'Everyone'])} onChange={setShow} />
      </div>
      <DataTable
        name="customers" rows={rows} columns={columns} rowKey={(c) => c.customer} sort={{ key: 'monthly', down: true }} empty="No customer matches. Clear the search or choose Everyone."
        bulk={(chosen, done) => (
          <button type="button" onClick={() => {
            act({ do: 'case.add', cases: chosen.map((c) => ({ customer: c.customer, title: 'Check in with them', severity: 'low', ruleId: null, openedOn: today, ownerId: desk.meId, nextOn: today, outcome: null })) })
            toast(`${chosen.length} cases opened`)
            done()
          }}>Open a case for each</button>
        )}
      />
      {adding && <NewLead pipe="enquiry" onClose={() => setAdding(false)} />}
    </>
  )
}
