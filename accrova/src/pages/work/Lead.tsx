import { useState, type FormEvent } from 'react'
import { nextStep, pipeInfo, PIPES, trialDay, trialEnds, TRIAL_STEPS } from '../../desk/pipes'
import { useDesk } from '../../desk/store'
import type { Lead, Pipe } from '../../desk/types'
import { addDays, dayName } from '../../lib/dates'
import { useBook } from '../../store'
import { Drawer, OwnerSelect, Tag } from '../../ui/kit'
import { useMoney } from '../../ui/settings'
import { useToast } from '../../ui/Toasts'
import { ActivityForm, ActivityList } from './Activity'

export function LeadDrawer({ lead, onMove, onClose }: { lead: Lead; onMove: (stage: string) => void; onClose: () => void }) {
  const { today } = useBook()
  const { desk, act, scoreLead } = useDesk()
  const { money } = useMoney()
  const toast = useToast()
  const score = scoreLead(lead)
  const log = desk.activities.filter((a) => a.who === lead.company)
  const day = trialDay(lead, today)
  const reply = lead.email.includes('@') ? desk.threads.find((t) => t.email === lead.email) : undefined

  return (
    <Drawer title={lead.company} onClose={onClose}>
      <p className="lead">{lead.name} in {lead.city}. Interested in {lead.plan}, {money(lead.worth)} a month.</p>
      <p className="callout"><b>Next:</b> {nextStep(lead, today)}</p>
      <div className="tools">
        <label>Stage<select value={lead.stage} onChange={(e) => onMove(e.target.value)}>{pipeInfo(lead.pipe).stages.map((s) => <option key={s}>{s}</option>)}</select></label>
        <OwnerSelect value={lead.ownerId ?? ''} onChange={(id) => act({ do: 'lead.edit', id: lead.id, change: { ownerId: id || null } })} />
        <label>Next follow-up<input type="date" value={lead.nextOn ?? ''} onChange={(e) => act({ do: 'lead.edit', id: lead.id, change: { nextOn: e.target.value || null } })} /></label>
      </div>
      <section className="slip-plain">
        <div className="slip-row"><span>Email</span><b>{reply ? <a href={`#/inbox/${reply.id}`}>{lead.email}</a> : lead.email}</b></div>
        <div className="slip-row"><span>Came from</span><b>{lead.source}, {dayName(lead.createdOn)}</b></div>
        <div className="slip-row"><span>Score</span><b>{score.points} <Tag text={score.heat} /></b></div>
        <div className="slip-row"><span>Because</span><b>{score.why.join('. ') || 'No good signs yet'}</b></div>
      </section>
      {lead.trial && day !== null && (
        <>
          <h3>Trial</h3>
          <p>{day > lead.trial.days ? 'The trial is over.' : `Day ${day} of ${lead.trial.days}, ends ${dayName(trialEnds(lead) ?? today)}.`} {lead.trial.actions} bills made.</p>
          <ul className="checks">
            {TRIAL_STEPS.map((step, i) => <li key={step} className={i < (lead.trial?.steps ?? 0) ? 'done' : ''}>{step}<small>{i < (lead.trial?.steps ?? 0) ? 'Done' : 'Not yet'}</small></li>)}
          </ul>
          <button type="button" onClick={() => {
            if (!lead.trial) return
            act({ do: 'lead.edit', id: lead.id, change: { trial: { ...lead.trial, days: lead.trial.days + 7 } } })
            toast('Seven days added to the trial')
          }}>Add 7 days</button>
        </>
      )}
      <h3>History</h3>
      <ActivityForm who={lead.company} />
      <ActivityList rows={log} />
    </Drawer>
  )
}

export function NewLead({ pipe, onClose }: { pipe: Pipe; onClose: () => void }) {
  const { today, book, customers } = useBook()
  const { desk, act, now } = useDesk()
  const toast = useToast()
  const plans = [...new Set(customers.map((c) => c.plan))].sort()
  const [form, setForm] = useState({ company: '', name: '', email: '', city: '', plan: plans.includes('Shop') ? 'Shop' : (plans[0] ?? 'Not sure yet'), worth: book.source === 'sample' ? '3999' : '', source: 'Website', pipe, ownerId: desk.meId })
  const [error, setError] = useState('')
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value })

  const save = (event: FormEvent) => {
    event.preventDefault()
    const worth = Number(form.worth)
    if (form.company.trim() === '' || form.name.trim() === '') return setError('Write the business and the person’s name.')
    if (form.email !== '' && !/^\S+@\S+\.\S+$/.test(form.email)) return setError('That email address does not look right.')
    if (form.worth.trim() === '' || !Number.isFinite(worth) || worth < 0) return setError('The monthly amount must be a number.')
    act({ do: 'lead.add', lead: {
      pipe: form.pipe, name: form.name.trim(), company: form.company.trim(), email: form.email.trim() || 'No email', city: form.city.trim() || 'City not known', source: form.source, plan: form.plan, worth,
      stage: pipeInfo(form.pipe).stages[0], ownerId: form.ownerId || null, createdOn: today, createdAt: now(), repliedAfterMins: null, nextOn: addDays(today, 1),
      trial: form.pipe === 'trial' ? { startedOn: today, days: 14, actions: 0, steps: 0 } : null,
    } })
    toast(`${form.company.trim()} added`)
    onClose()
  }

  return (
    <Drawer title="Add a lead" onClose={onClose}>
      <form className="stack" onSubmit={save}>
        <label>Business<input autoFocus value={form.company} maxLength={80} onChange={set('company')} /></label>
        <label>Person<input value={form.name} maxLength={60} onChange={set('name')} /></label>
        <label>Email, if known<input type="email" value={form.email} maxLength={120} onChange={set('email')} /></label>
        <label>City, if known<input value={form.city} maxLength={60} onChange={set('city')} /></label>
        <label>Pipeline<select value={form.pipe} onChange={(e) => setForm({ ...form, pipe: e.target.value as Pipe })}>{PIPES.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select></label>
        <label>Interested in<select value={form.plan} onChange={set('plan')}>{(plans.length > 0 ? plans : ['Not sure yet']).map((p) => <option key={p}>{p}</option>)}</select></label>
        <label>Worth a month, in {book.currency === 'INR' ? 'rupees' : 'dollars'}<input inputMode="decimal" value={form.worth} onChange={set('worth')} /></label>
        <label>Came from<select value={form.source} onChange={set('source')}>{['Website', 'Google', 'WhatsApp', 'Friend told them', 'Instagram', 'Phone'].map((s) => <option key={s}>{s}</option>)}</select></label>
        <OwnerSelect value={form.ownerId} onChange={(ownerId) => setForm({ ...form, ownerId })} />
        {error && <p className="warning" role="alert">{error}</p>}
        <button type="submit" className="main-button">Add lead</button>
      </form>
    </Drawer>
  )
}
