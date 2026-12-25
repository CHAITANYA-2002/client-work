import { useState, type FormEvent } from 'react'
import { checkData, FACTS } from '../../desk/rules'
import { newId, useDesk } from '../../desk/store'
import type { Fact, Role, Rule, Severity } from '../../desk/types'
import { useBook } from '../../store'
import { Choice, Drawer, Tag } from '../../ui/kit'
import { ACCENTS, useSettings } from '../../ui/settings'
import { useToast } from '../../ui/Toasts'
import { when } from './Activity'

function RuleForm({ rule, onClose }: { rule: Rule | null; onClose: () => void }) {
  const { act } = useDesk()
  const toast = useToast()
  const [form, setForm] = useState({ name: rule?.name ?? '', fact: rule?.fact ?? ('quietDays' as Fact), limit: String(rule?.limit ?? 30), severity: rule?.severity ?? ('medium' as Severity), outcomes: (rule?.outcomes ?? ['Done']).join('\n') })
  const [error, setError] = useState('')
  const save = (event: FormEvent) => {
    event.preventDefault()
    const limit = Number(form.limit)
    const outcomes = [...new Set(form.outcomes.split('\n').map((o) => o.trim()).filter(Boolean))]
    if (form.name.trim() === '' || outcomes.length === 0) return setError('Give the rule a name and at least one result.')
    if (!Number.isInteger(limit) || limit < 1 || limit > 365) return setError('The number must be between 1 and 365.')
    act({ do: 'rule.save', rule: { id: rule?.id ?? newId('R-'), name: form.name.trim(), fact: form.fact, limit, severity: form.severity, outcomes, on: rule?.on ?? true, builtIn: rule?.builtIn ?? false } })
    toast('Rule saved')
    onClose()
  }
  return (
    <Drawer title={rule ? 'Change rule' : 'New rule'} onClose={onClose}>
      <form className="stack" onSubmit={save}>
        <label>Name<input autoFocus value={form.name} maxLength={80} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
        <label>Open a case when<select value={form.fact} disabled={rule?.builtIn} onChange={(e) => setForm({ ...form, fact: e.target.value as Fact })}>{(Object.keys(FACTS) as Fact[]).map((f) => <option key={f} value={f}>{FACTS[f].label}</option>)}</select></label>
        <label>{FACTS[form.fact].unit}<input type="number" min={1} max={365} value={form.limit} onChange={(e) => setForm({ ...form, limit: e.target.value })} /></label>
        <label>How serious<select value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value as Severity })}><option>high</option><option>medium</option><option>low</option></select></label>
        <label>Ways it can end, one on each line<textarea rows={4} value={form.outcomes} onChange={(e) => setForm({ ...form, outcomes: e.target.value })} /></label>
        {error && <p className="warning" role="alert">{error}</p>}
        <button type="submit" className="main-button">Save rule</button>
      </form>
    </Drawer>
  )
}

export function Rules() {
  const { desk, act } = useDesk()
  const toast = useToast()
  const [open, setOpen] = useState<Rule | 'new' | null>(null)
  return (
    <>
      <div className="heading-row"><h1>Rules</h1><button type="button" className="main-button" onClick={() => setOpen('new')}>New rule</button></div>
      <p className="lead">“Check every customer” on the Cases page uses these to open cases.</p>
      <ul className="due">
        {desk.rules.map((r) => (
          <li key={r.id}>
            <div><h2>{r.name}</h2><p>{FACTS[r.fact].label} {r.limit} {FACTS[r.fact].unit}.</p><p>Ends with: {r.outcomes.join(', ')}</p></div>
            <div className="due-side">
              <Tag text={r.severity} />
              <label className="switch"><input type="checkbox" checked={r.on} onChange={() => act({ do: 'rule.save', rule: { ...r, on: !r.on } })} /> {r.on ? 'On' : 'Off'}</label>
              <div className="table-bar"><button type="button" onClick={() => setOpen(r)}>Change</button>{!r.builtIn && <button type="button" onClick={() => { act({ do: 'rule.remove', id: r.id }); toast('Rule removed') }}>Remove</button>}</div>
            </div>
          </li>
        ))}
      </ul>
      {open && <RuleForm rule={open === 'new' ? null : open} onClose={() => setOpen(null)} />}
    </>
  )
}

export function DataCheck() {
  const { desk, act, now } = useDesk()
  const { customers } = useBook()
  const toast = useToast()
  const last = desk.runs[0]
  const run = () => {
    const result = checkData(desk, customers, now())
    act({ do: 'run.add', run: result })
    const count = result.results.reduce((sum, r) => sum + r.problems.length, 0)
    toast(count === 0 ? 'Everything adds up' : `${count} problems found`)
  }
  return (
    <>
      <div className="heading-row"><h1>Data check</h1><button type="button" className="main-button" onClick={run}>Check now</button></div>
      <p className="lead">Compares invoices, customers and owners with each other, and names anything that does not fit.</p>
      {!last ? <p className="empty">Not checked yet.</p> : (
        <ul className="due">{last.results.map((r) => <li key={r.name}><div><h2>{r.name}</h2><p>{r.checked} checked</p>{r.problems.slice(0, 10).map((p) => <p className="debit" key={p}>{p}</p>)}</div><b className={r.problems.length > 0 ? 'debit' : 'credit'}>{r.problems.length > 0 ? `${r.problems.length} wrong` : 'All good'}</b></li>)}</ul>
      )}
      {desk.runs.length > 0 && <><h2>Earlier checks</h2><ul className="rows">{desk.runs.map((r) => <li key={r.at}><span>{when(r.at)}</span><span>{r.results.reduce((s, x) => s + x.problems.length, 0)} problems</span></li>)}</ul></>}
    </>
  )
}

export function Team() {
  const { desk, act } = useDesk()
  const toast = useToast()
  const [name, setName] = useState('')
  const [role, setRole] = useState<Role>('Sales')
  const [leaving, setLeaving] = useState<string | null>(null)
  const [giveTo, setGiveTo] = useState('')
  const work = (id: string) => [...desk.leads, ...desk.cases, ...desk.tasks].filter((r) => r.ownerId === id).length
  const add = (event: FormEvent) => {
    event.preventDefault()
    if (name.trim() === '') return
    act({ do: 'user.add', user: { id: newId('u-'), name: name.trim(), role } })
    toast(`${name.trim()} added`)
    setName('')
  }
  return (
    <>
      <h1>Team</h1>
      <form className="tools" onSubmit={add}>
        <label className="grow">Name<input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} /></label>
        <label>Role<select value={role} onChange={(e) => setRole(e.target.value as Role)}><option>Admin</option><option>Sales</option><option>Support</option></select></label>
        <button type="submit" className="main-button">Add person</button>
      </form>
      <ul className="due">
        {desk.users.map((u) => (
          <li key={u.id}>
            <div><h2>{u.name}{u.id === desk.meId && ' (you)'}</h2><p>{u.role}, owns {work(u.id)} leads, cases and tasks</p></div>
            {u.id !== desk.meId && (leaving === u.id ? (
              <div className="tools">
                <label>Give their work to<select value={giveTo} onChange={(e) => setGiveTo(e.target.value)}><option value="">Nobody</option>{desk.users.filter((x) => x.id !== u.id).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
                <button type="button" onClick={() => { act({ do: 'user.remove', id: u.id, giveTo: giveTo || null }); setLeaving(null); toast(`${u.name} removed`) }}>Remove</button>
                <button type="button" onClick={() => setLeaving(null)}>Keep</button>
              </div>
            ) : (
              <div className="table-bar"><button type="button" onClick={() => { act({ do: 'me', id: u.id }); toast(`You are now ${u.name}`) }}>Work as {u.name.split(' ')[0]}</button><button type="button" onClick={() => { setGiveTo(desk.meId); setLeaving(u.id) }}>Remove</button></div>
            ))}
          </li>
        ))}
      </ul>
    </>
  )
}

export function SettingsPage() {
  const { settings, change } = useSettings()
  const { resetDesk } = useDesk()
  const toast = useToast()
  const [rate, setRate] = useState(String(settings.rate))
  const [asking, setAsking] = useState(false)
  const good = Number(rate) > 0 && Number(rate) < 10000
  return (
    <>
      <h1>Settings</h1>
      <section className="card stack wide-stack">
        <Choice legend="Light or dark" name="theme" value={settings.theme} options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} onChange={(theme) => change({ theme })} />
        <Choice legend="Colour" name="accent" value={settings.accent} options={ACCENTS.map((a) => ({ value: a, label: a[0].toUpperCase() + a.slice(1) }))} onChange={(accent) => change({ accent })} />
        <Choice legend="Show money in" name="display" value={settings.display} options={[{ value: 'INR', label: '₹ Rupees' }, { value: 'USD', label: '$ Dollars' }]} onChange={(display) => change({ display })} />
        <label>Rupees for one dollar<input inputMode="decimal" value={rate} aria-invalid={!good} onChange={(e) => { setRate(e.target.value); const next = Number(e.target.value); if (next > 0 && next < 10000) change({ rate: next }) }} /></label>
        <p className="small">You set this rate. Accrova does not look it up.</p>
      </section>
      <h2>Start again</h2>
      {asking ? (
        <div className="tools"><p>This removes every lead, reply, invoice and case you changed. You cannot undo it.</p><button type="button" onClick={() => { resetDesk(); setAsking(false); toast('Demo data is fresh again') }}>Reset</button><button type="button" onClick={() => setAsking(false)}>Keep my changes</button></div>
      ) : <button type="button" onClick={() => setAsking(true)}>Reset the demo work</button>}
    </>
  )
}
