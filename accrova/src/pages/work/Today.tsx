import { useState, type FormEvent } from 'react'
import { isOpen, nextStep } from '../../desk/pipes'
import { useDesk } from '../../desk/store'
import { dayName } from '../../lib/dates'
import { href } from '../../route'
import { useBook } from '../../store'
import { Figures, OwnerSelect, Tag } from '../../ui/kit'
import { useToast } from '../../ui/Toasts'
import { CaseDrawer } from './Cases'
import { LeadDrawer } from './Lead'
import { Who } from './Who'

export function Today() {
  const { desk, act, nameOf } = useDesk()
  const { today } = useBook()
  const toast = useToast()
  const [owner, setOwner] = useState('all')
  const [title, setTitle] = useState('')
  const [dueOn, setDueOn] = useState(today)
  const [open, setOpen] = useState<string | null>(null)
  const mine = (id: string | null) => owner === 'all' || (id ?? '') === owner
  const due = (day: string | null) => day !== null && day <= today
  const cases = desk.cases.filter((c) => c.outcome === null && due(c.nextOn) && mine(c.ownerId))
  const leads = desk.leads.filter((l) => isOpen(l) && mine(l.ownerId) && (due(l.nextOn) || l.repliedAfterMins === null))
  const tasks = desk.tasks.filter((t) => mine(t.ownerId)).sort((a, b) => Number(a.done) - Number(b.done) || a.dueOn.localeCompare(b.dueOn))
  const mail = desk.threads.filter((t) => t.unread && !t.archived)
  const live = desk.chats.filter((c) => c.open)
  const openCase = desk.cases.find((c) => c.id === open)
  const openLead = desk.leads.find((l) => l.id === open)

  const add = (event: FormEvent) => {
    event.preventDefault()
    if (title.trim() === '' || dueOn === '') return
    act({ do: 'task.add', task: { title: title.trim(), about: '', dueOn, ownerId: owner === 'all' ? desk.meId : owner || null, done: false } })
    setTitle('')
    toast('Task added')
  }

  return (
    <>
      <h1>Today</h1>
      <p className="lead">{dayName(today)}. Everything that needs someone now.</p>
      <Figures items={[
        { label: 'Cases to follow up', value: cases.length }, { label: 'Leads to follow up', value: leads.length },
        { label: 'Unread messages', value: <a href={href('inbox')}>{mail.length}</a> }, { label: 'Live chats', value: <a href={href('chats')}>{live.length}</a> },
      ]} />
      <div className="tools"><OwnerSelect all label="Work for" value={owner} onChange={setOwner} /></div>
      <div className="grid two">
        <section className="card">
          <h2>Tasks</h2>
          <form className="tools" onSubmit={add}>
            <label className="grow">New task<input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} /></label>
            <label>Due<input type="date" value={dueOn} onChange={(e) => setDueOn(e.target.value)} /></label>
            <button type="submit" className="main-button">Add</button>
          </form>
          <ul className="tasks">
            {tasks.map((t) => (
              <li key={t.id} className={t.done ? 'done' : undefined}>
                <label><input type="checkbox" checked={t.done} onChange={() => act({ do: 'task.toggle', id: t.id })} /><span>{t.title}{t.about && <> for <Who name={t.about} /></>}</span></label>
                <small className={!t.done && t.dueOn < today ? 'debit' : ''}>{t.dueOn === today ? 'Today' : dayName(t.dueOn)}, {nameOf(t.ownerId)}</small>
              </li>
            ))}
            {tasks.length === 0 && <li>No tasks.</li>}
          </ul>
        </section>
        <section className="card">
          <h2>Leads</h2>
          <ul className="rows">{leads.map((l) => <li key={l.id}><span><button type="button" className="link" onClick={() => setOpen(l.id)}>{l.company}</button><small>{nextStep(l, today)}</small></span><span>{nameOf(l.ownerId)}</span></li>)}{leads.length === 0 && <li>Nobody to follow up.</li>}</ul>
        </section>
        <section className="card full">
          <h2>Cases</h2>
          <ul className="rows">{cases.map((c) => <li key={c.id}><span><button type="button" className="link" onClick={() => setOpen(c.id)}>{c.title}</button><small>{c.customer}</small></span><span>{nameOf(c.ownerId)}</span><Tag text={c.severity} /></li>)}{cases.length === 0 && <li>No cases are due.</li>}</ul>
        </section>
      </div>
      {openCase && <CaseDrawer key={openCase.id} item={openCase} onClose={() => setOpen(null)} />}
      {openLead && <LeadDrawer key={openLead.id} lead={openLead} onMove={(stage) => act({ do: 'lead.edit', id: openLead.id, change: { stage } })} onClose={() => setOpen(null)} />}
    </>
  )
}
