import { useState, type FormEvent } from 'react'
import { dayName } from '../lib/dates'
import { reasonsFor } from '../lib/due'
import { KIND_LABEL, money, OUTCOME_LABEL } from '../lib/format'
import { notesFor } from '../lib/saved'
import type { Outcome } from '../lib/types'
import { href } from '../route'
import { useBook } from '../store'
import { useToast } from '../ui/Toasts'

const OUTCOMES = Object.keys(OUTCOME_LABEL) as Outcome[]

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
      <label>
        What happened
        <select value={outcome} onChange={(e) => setOutcome(e.target.value as Outcome)}>
          {OUTCOMES.map((value) => (
            <option key={value} value={value}>
              {OUTCOME_LABEL[value]}
            </option>
          ))}
        </select>
      </label>
      <label className="grow">
        Note, if any
        <input value={text} maxLength={300} onChange={(e) => setText(e.target.value)} />
      </label>
      <button type="submit" className="main-button">
        Save note
      </button>
    </form>
  )
}

export function CustomerPage({ name }: { name: string }) {
  const { customers, entries, book, notes, today } = useBook()
  const row = customers.find((c) => c.customer === name)
  if (!row) {
    return (
      <>
        <h1>No such customer</h1>
        <p>
          There is nobody called “{name}”. <a href={href('customers')}>See all customers</a>
        </p>
      </>
    )
  }

  const own = entries.filter((entry) => entry.customer === name)
  const steps = own.map((_, i) => own.slice(0, i + 1).reduce((sum, line) => sum + line.amount, 0))
  const profile = book.profiles.find((p) => p.customer === name)
  const reasons = profile && row.monthly > 0 ? reasonsFor(profile, today) : []
  const log = notesFor(notes, name)

  return (
    <>
      <p>
        <a href={href('customers')}>All customers</a>
      </p>
      <h1>{name}</h1>
      <p className="lead">
        {row.monthly > 0
          ? `Pays ${money(row.monthly, book.currency)} a month on ${row.plan}. With you since ${dayName(row.since)}.`
          : `Left on ${dayName(row.lastChange)}. First joined on ${dayName(row.since)}.`}
      </p>
      {profile && row.monthly > 0 && (
        <section className="card slip" aria-label="About this customer">
          <div className="slip-row"><span>Speak to</span><b>{profile.contact}, {profile.city}</b></div>
          <div className="slip-row"><span>Renews on</span><b>{dayName(profile.renewsOn)}</b></div>
          <div className="slip-row"><span>Last spoken to</span><b>{dayName(profile.lastSpokeOn)}</b></div>
          <div className="slip-row">
            <span>Worries</span>
            <b className={reasons.length > 0 ? 'debit' : ''}>
              {reasons.length > 0 ? reasons.map((r) => r.text).join('. ') : 'None'}
            </b>
          </div>
        </section>
      )}

      <h2>Their history</h2>
      <div className="scroll">
        <table className="ledger">
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Entry</th>
              <th scope="col" className="num">Change</th>
              <th scope="col" className="num">Pays a month</th>
            </tr>
          </thead>
          <tbody>
            {own.map((entry, i) => (
              <tr key={`${entry.date}-${i}`}>
                <td>{dayName(entry.date)}</td>
                <td>{KIND_LABEL[entry.kind]}, {entry.plan}</td>
                <td className={`num ${entry.amount > 0 ? 'credit' : 'debit'}`}>
                  {entry.amount > 0 ? '+' : ''}
                  {money(entry.amount, book.currency)}
                </td>
                <td className="num">{money(Math.round(steps[i] * 100) / 100, book.currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>Notes</h2>
      <NoteForm name={name} />
      {log.length === 0 ? (
        <p>No notes yet.</p>
      ) : (
        <ul className="notes">
          {log.map((note, i) => (
            <li key={log.length - i}>
              <b>{OUTCOME_LABEL[note.outcome]}</b> on {dayName(note.at)}
              {note.text && <p>{note.text}</p>}
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
