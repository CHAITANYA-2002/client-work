import { useState, type FormEvent } from 'react'
import { useDesk } from '../../desk/store'
import { ACTIVITY_TYPES, type Activity, type ActivityType } from '../../desk/types'
import { dayName } from '../../lib/dates'
import { DataTable, type Column } from '../../ui/DataTable'
import { useToast } from '../../ui/Toasts'
import { Who } from './Who'

export const when = (at: string): string => `${dayName(at.slice(0, 10))}, ${at.slice(11, 16)}`

export function ActivityForm({ who }: { who: string }) {
  const { act, now } = useDesk()
  const toast = useToast()
  const [type, setType] = useState<ActivityType>('Call')
  const [text, setText] = useState('')
  const save = (event: FormEvent) => {
    event.preventDefault()
    act({ do: 'activity.add', activity: { at: now(), type, who, text: text.trim() || `${type} logged` } })
    setText('')
    toast(`${type} saved`)
  }
  return (
    <form className="tools" onSubmit={save}>
      <label>What you did<select value={type} onChange={(e) => setType(e.target.value as ActivityType)}>{ACTIVITY_TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
      <label className="grow">Details<input value={text} maxLength={300} onChange={(e) => setText(e.target.value)} /></label>
      <button type="submit" className="main-button">Save</button>
    </form>
  )
}

export function ActivityList({ rows }: { rows: Activity[] }) {
  const { nameOf } = useDesk()
  if (rows.length === 0) return <p>Nothing here yet.</p>
  return <ul className="notes">{rows.slice(0, 30).map((a) => <li key={a.id}><b>{a.type}</b> by {nameOf(a.byId)}, {when(a.at)}<p>{a.text}</p></li>)}</ul>
}

export function Activities() {
  const { desk, nameOf } = useDesk()
  const [text, setText] = useState('')
  const [type, setType] = useState('All')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const rows = desk.activities.filter((a) =>
    (type === 'All' || a.type === type) && (from === '' || a.at.slice(0, 10) >= from) && (to === '' || a.at.slice(0, 10) <= to) &&
    `${a.who} ${a.text}`.toLowerCase().includes(text.trim().toLowerCase()))
  const columns: Column<Activity>[] = [
    { key: 'who', label: 'About', value: (a) => a.who, show: (a) => <Who name={a.who} /> },
    { key: 'type', label: 'Type', value: (a) => a.type },
    { key: 'text', label: 'Details', value: (a) => a.text },
    { key: 'by', label: 'By', value: (a) => nameOf(a.byId) },
    { key: 'at', label: 'When', value: (a) => a.at, show: (a) => when(a.at) },
  ]
  return (
    <>
      <h1>Activity</h1>
      <div className="tools">
        <label className="grow">Find<input type="search" value={text} onChange={(e) => setText(e.target.value)} /></label>
        <label>Type<select value={type} onChange={(e) => setType(e.target.value)}>{['All', ...ACTIVITY_TYPES].map((t) => <option key={t}>{t}</option>)}</select></label>
        <label>From<input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} /></label>
        <label>To<input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} /></label>
      </div>
      <DataTable name="activity" rows={rows} columns={columns} rowKey={(a) => a.id} sort={{ key: 'at', down: true }} empty="Nothing matches. Calls, notes and replies you log appear here." />
    </>
  )
}
