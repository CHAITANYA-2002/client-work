import { useState, type FormEvent } from 'react'
import { invoiceState, invoiceTotal } from '../desk/money'
import { useDesk } from '../desk/store'
import { addMonths, dayName, monthOf } from '../lib/dates'
import { reasonsFor } from '../lib/due'
import { KIND_LABEL, OUTCOME_LABEL } from '../lib/format'
import { notesFor } from '../lib/saved'
import type { Outcome } from '../lib/types'
import { href } from '../route'
import { useBook } from '../store'
import { Choice, choices, Figures, Tag } from '../ui/kit'
import { useMoney } from '../ui/settings'
import { useToast } from '../ui/Toasts'
import { ActivityForm, ActivityList, when } from './work/Activity'
import { CaseDrawer } from './work/Cases'

const OUTCOMES = Object.keys(OUTCOME_LABEL) as Outcome[]
const TABS = ['History', 'Invoices', 'Cases', 'Messages', 'Activity', 'Notes'] as const

function NoteForm({ name }: { name: string }) {
  const { addNote, today } = useBook()
  const toast = useToast()
  const [outcome, setOutcome] = useState<Outcome>('spoke')
  const [text, setText] = useState('')
  const save = (event: FormEvent) => {
    event.preventDefault()
    addNote(name, { at: today, outcome, text: text.trim() })
    setText('')
    toast('Note saved')
  }
  return (
    <form className="tools" onSubmit={save}>
      <label>What happened<select value={outcome} onChange={(e) => setOutcome(e.target.value as Outcome)}>{OUTCOMES.map((value) => <option key={value} value={value}>{OUTCOME_LABEL[value]}</option>)}</select></label>
      <label className="grow">Note, if any<input value={text} maxLength={300} onChange={(e) => setText(e.target.value)} /></label>
      <button type="submit" className="main-button">Save note</button>
    </form>
  )
}

export function CustomerPage({ name }: { name: string }) {
  const { customers, entries, notes, today } = useBook()
  const { desk, act, nameOf, profiles } = useDesk()
  const { money } = useMoney()
  const toast = useToast()
  const [tab, setTab] = useState<(typeof TABS)[number]>('History')
  const [openId, setOpenId] = useState<string | null>(null)
  const row = customers.find((c) => c.customer === name)
  if (!row) {
    return (
      <>
        <h1>No such customer</h1>
        <p>There is nobody called “{name}”. <a href={href('customers')}>See all customers</a></p>
      </>
    )
  }

  const own = entries.filter((entry) => entry.customer === name)
  const steps = own.map((_, i) => own.slice(0, i + 1).reduce((sum, line) => sum + line.amount, 0))
  const profile = profiles.find((p) => p.customer === name)
  const reasons = profile && row.monthly > 0 ? reasonsFor(profile, today) : []
  const log = notesFor(notes, name)
  const invoices = desk.invoices.filter((i) => i.customer === name).sort((a, b) => b.issuedOn.localeCompare(a.issuedOn))
  const cases = desk.cases.filter((c) => c.customer === name)
  const threads = desk.threads.filter((t) => t.who === name)
  const chats = desk.chats.filter((c) => c.who === name)
  const paid = invoices.filter((i) => i.status === 'paid' && i.paidOn !== null && monthOf(i.paidOn) > addMonths(monthOf(today), -12)).reduce((sum, i) => sum + invoiceTotal(i), 0)
  const openCase = desk.cases.find((c) => c.id === openId)
  const counts: Record<(typeof TABS)[number], number> = {
    History: own.length, Invoices: invoices.length, Cases: cases.length, Messages: threads.length + chats.length, Activity: desk.activities.filter((a) => a.who === name).length, Notes: log.length,
  }

  return (
    <>
      <p className="crumb"><a href={href('customers')}>All customers</a></p>
      <div className="heading-row">
        <h1>{name}</h1>
        <button type="button" onClick={() => {
          act({ do: 'case.add', cases: [{ customer: name, title: 'Check in with them', severity: 'medium', ruleId: null, openedOn: today, ownerId: desk.meId, nextOn: today, outcome: null }] })
          setTab('Cases')
          toast('Case opened')
        }}>Open a case</button>
      </div>
      <p className="lead">
        {row.monthly > 0
          ? `Pays ${money(row.monthly)} a month on ${row.plan}. With you since ${dayName(row.since)}.`
          : `Left on ${dayName(row.lastChange)}. First joined on ${dayName(row.since)}.`}
      </p>
      <Figures items={[
        { label: 'Paid in the last 12 months', value: money(paid) },
        { label: 'Open cases', value: cases.filter((c) => c.outcome === null).length },
        { label: 'Renews', value: profile && row.monthly > 0 ? dayName(profile.renewsOn) : 'Not set' },
        { label: 'Worries', value: reasons.length, note: reasons.map((r) => r.text).join('. ') || undefined },
      ]} />
      {profile && <p>Speak to {profile.contact} in {profile.city}. Last spoken to on {dayName(profile.lastSpokeOn)}. Usage {profile.usageChange < 0 ? 'down' : 'up'} {Math.abs(profile.usageChange)}%.</p>}

      <div className="tools"><Choice legend="Show" name="customer-tab" value={tab} options={choices(TABS).map((t) => ({ ...t, label: `${t.label} ${counts[t.value]}` }))} onChange={setTab} /></div>

      {tab === 'History' && (
        <div className="scroll">
          <table className="ledger">
            <thead><tr><th scope="col">Date</th><th scope="col">Change</th><th scope="col" className="num">Amount</th><th scope="col" className="num">Pays a month</th></tr></thead>
            <tbody>
              {own.map((entry, i) => (
                <tr key={`${entry.date}-${i}`}>
                  <td>{dayName(entry.date)}</td>
                  <td>{KIND_LABEL[entry.kind]}, {entry.plan}</td>
                  <td className={`num ${entry.amount > 0 ? 'credit' : 'debit'}`}>{entry.amount > 0 ? '+' : ''}{money(entry.amount)}</td>
                  <td className="num">{money(Math.round(steps[i] * 100) / 100)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {tab === 'Invoices' && (invoices.length === 0 ? <p className="empty">No invoices.</p> : (
        <ul className="rows card">{invoices.map((i) => <li key={i.id}><a href={href('invoices', i.id)}>{i.id}</a><span>{dayName(i.issuedOn)}</span><Tag text={invoiceState(i, today)} /><b>{money(invoiceTotal(i))}</b></li>)}</ul>
      ))}
      {tab === 'Cases' && (cases.length === 0 ? <p className="empty">No cases.</p> : (
        <ul className="rows card">{cases.map((c) => <li key={c.id}><button type="button" className="link" onClick={() => setOpenId(c.id)}>{c.title}</button><span>{nameOf(c.ownerId)}</span><Tag text={c.severity} /><b>{c.outcome ?? 'Open'}</b></li>)}</ul>
      ))}
      {tab === 'Messages' && (threads.length + chats.length === 0 ? <p className="empty">No messages.</p> : (
        <ul className="rows card">
          {threads.map((t) => <li key={t.id}><a href={href('inbox', t.id)}>{t.subject}</a><span>{when(t.messages.at(-1)?.at ?? '')}</span></li>)}
          {chats.map((c) => <li key={c.id}><span>Chat: {c.messages[0]?.text}</span><span>{when(c.startedAt)}</span></li>)}
        </ul>
      ))}
      {tab === 'Activity' && <><ActivityForm who={name} /><ActivityList rows={desk.activities.filter((a) => a.who === name)} /></>}
      {tab === 'Notes' && (
        <>
          <NoteForm name={name} />
          {log.length === 0 ? <p>No notes yet.</p> : <ul className="notes">{log.map((note, i) => <li key={log.length - i}><b>{OUTCOME_LABEL[note.outcome]}</b> on {dayName(note.at)}{note.text && <p>{note.text}</p>}</li>)}</ul>}
        </>
      )}
      {openCase && <CaseDrawer key={openCase.id} item={openCase} onClose={() => setOpenId(null)} />}
    </>
  )
}
