import { useState, type FormEvent } from 'react'
import { newCases } from '../../desk/rules'
import { useDesk } from '../../desk/store'
import type { Case, Severity } from '../../desk/types'
import { dayName } from '../../lib/dates'
import { useBook } from '../../store'
import { DataTable, type Column } from '../../ui/DataTable'
import { Choice, Drawer, OwnerSelect, Tag } from '../../ui/kit'
import { useMoney } from '../../ui/settings'
import { useToast } from '../../ui/Toasts'
import { ActivityForm, ActivityList } from './Activity'
import { Who } from './Who'

export function CaseDrawer({ item, onClose }: { item: Case; onClose: () => void }) {
  const { desk, act } = useDesk()
  const toast = useToast()
  const outcomes = desk.rules.find((r) => r.id === item.ruleId)?.outcomes ?? ['Done', 'No answer']
  const [outcome, setOutcome] = useState(outcomes[0])
  const edit = (change: Partial<Omit<Case, 'id'>>) => act({ do: 'case.edit', id: item.id, change })
  return (
    <Drawer title={item.title} onClose={onClose}>
      <p><Who name={item.customer} />. Opened {dayName(item.openedOn)}. <Tag text={item.severity} /></p>
      <div className="tools">
        <OwnerSelect value={item.ownerId ?? ''} onChange={(id) => edit({ ownerId: id || null })} />
        <label>Next follow-up<input type="date" value={item.nextOn ?? ''} disabled={item.outcome !== null} onChange={(e) => edit({ nextOn: e.target.value || null })} /></label>
        <label>How serious<select value={item.severity} onChange={(e) => edit({ severity: e.target.value as Severity })}><option>high</option><option>medium</option><option>low</option></select></label>
      </div>
      {item.outcome === null ? (
        <div className="tools">
          <label>How it ended<select value={outcome} onChange={(e) => setOutcome(e.target.value)}>{outcomes.map((o) => <option key={o}>{o}</option>)}</select></label>
          <button type="button" className="main-button" onClick={() => { edit({ outcome, nextOn: null }); toast('Case closed') }}>Close case</button>
        </div>
      ) : (
        <div className="tools"><p>Closed: {item.outcome}</p><button type="button" onClick={() => { edit({ outcome: null }); toast('Case opened again') }}>Open again</button></div>
      )}
      <h3>History</h3>
      <ActivityForm who={item.customer} />
      <ActivityList rows={desk.activities.filter((a) => a.who === item.customer)} />
    </Drawer>
  )
}

function NewCase({ onClose }: { onClose: () => void }) {
  const { customers, today } = useBook()
  const { desk, act } = useDesk()
  const toast = useToast()
  const names = customers.map((c) => c.customer).sort()
  const [customer, setCustomer] = useState(names[0] ?? '')
  const [title, setTitle] = useState('')
  const [severity, setSeverity] = useState<Severity>('medium')
  const [ownerId, setOwnerId] = useState(desk.meId)
  const save = (event: FormEvent) => {
    event.preventDefault()
    if (title.trim() === '' || customer === '') return
    act({ do: 'case.add', cases: [{ customer, title: title.trim(), severity, ruleId: null, openedOn: today, ownerId: ownerId || null, nextOn: today, outcome: null }] })
    toast('Case opened')
    onClose()
  }
  return (
    <Drawer title="Open a case" onClose={onClose}>
      <form className="stack" onSubmit={save}>
        <label>Customer<select value={customer} onChange={(e) => setCustomer(e.target.value)}>{names.map((n) => <option key={n}>{n}</option>)}</select></label>
        <label>What is wrong<input autoFocus required value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} /></label>
        <label>How serious<select value={severity} onChange={(e) => setSeverity(e.target.value as Severity)}><option>high</option><option>medium</option><option>low</option></select></label>
        <OwnerSelect value={ownerId} onChange={setOwnerId} />
        <button type="submit" className="main-button">Open case</button>
      </form>
    </Drawer>
  )
}

export function Cases({ item }: { item: string | null }) {
  const { desk, act, nameOf, profiles } = useDesk()
  const { customers, today } = useBook()
  const { money } = useMoney()
  const toast = useToast()
  const [show, setShow] = useState('Open')
  const [kind, setKind] = useState('All')
  const [owner, setOwner] = useState('all')
  const [text, setText] = useState('')
  const [openId, setOpenId] = useState<string | null>(item)
  const [adding, setAdding] = useState(false)
  const kinds = [...new Set(desk.cases.map((c) => c.title))]
  const rows = desk.cases.filter((c) =>
    (show === 'All' || (show === 'Open') === (c.outcome === null)) && (kind === 'All' || c.title === kind) && (owner === 'all' || (c.ownerId ?? '') === owner) && `${c.customer} ${c.title}`.toLowerCase().includes(text.trim().toLowerCase()))
  const worth = (c: Case) => customers.find((r) => r.customer === c.customer)?.monthly ?? 0
  const open = desk.cases.find((c) => c.id === openId)
  const rank = { high: 3, medium: 2, low: 1 }

  const columns: Column<Case>[] = [
    { key: 'title', label: 'Case', value: (c) => c.title, show: (c) => <button type="button" className="link" onClick={() => setOpenId(c.id)}>{c.title}</button> },
    { key: 'customer', label: 'Customer', value: (c) => c.customer, show: (c) => <Who name={c.customer} /> },
    { key: 'severity', label: 'Serious', num: false, value: (c) => rank[c.severity], csv: (c) => c.severity, show: (c) => <Tag text={c.severity} /> },
    { key: 'worth', label: 'A month', num: true, money: true, value: worth, show: (c) => money(worth(c)) },
    { key: 'owner', label: 'Owner', value: (c) => nameOf(c.ownerId) },
    { key: 'opened', label: 'Opened', value: (c) => c.openedOn, show: (c) => dayName(c.openedOn) },
    { key: 'next', label: 'Follow-up', value: (c) => c.nextOn ?? '', show: (c) => (c.nextOn ? <span className={c.nextOn < today ? 'debit' : ''}>{dayName(c.nextOn)}</span> : 'None') },
    { key: 'outcome', label: 'Result', value: (c) => c.outcome ?? 'Open' },
  ]
  const run = () => {
    const found = newCases(desk, profiles, customers, today)
    if (found.length > 0) act({ do: 'case.add', cases: found })
    toast(found.length > 0 ? `${found.length} new cases opened` : 'Checked everyone. Nothing new.')
  }

  return (
    <>
      <div className="heading-row"><h1>Cases</h1><div className="table-bar"><button type="button" onClick={run}>Check every customer</button><button type="button" className="main-button" disabled={customers.length === 0} onClick={() => setAdding(true)}>Open a case</button></div></div>
      <div className="tools">
        <label className="grow">Find<input type="search" value={text} onChange={(e) => setText(e.target.value)} /></label>
        <Choice legend="Show" name="cases" value={show} options={['Open', 'Closed', 'All'].map((v) => ({ value: v, label: v }))} onChange={setShow} />
        <label>Kind<select value={kind} onChange={(e) => setKind(e.target.value)}>{['All', ...kinds].map((k) => <option key={k}>{k}</option>)}</select></label>
        <OwnerSelect all value={owner} onChange={setOwner} />
      </div>
      <DataTable
        name="cases" rows={rows} columns={columns} rowKey={(c) => c.id} sort={{ key: 'severity', down: true }} empty="No case matches."
        bulk={(chosen, done) => <button type="button" onClick={() => { chosen.forEach((c) => act({ do: 'case.edit', id: c.id, change: { ownerId: desk.meId } })); toast(`${chosen.length} cases are now yours`); done() }}>Take these</button>}
      />
      {open && <CaseDrawer key={open.id} item={open} onClose={() => setOpenId(null)} />}
      {adding && <NewCase onClose={() => setAdding(false)} />}
    </>
  )
}
