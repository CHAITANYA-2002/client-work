import { useState, type FormEvent } from 'react'
import { byOperator, chatsOver, chatStats, type Bucket } from '../../desk/chat'
import { useDesk } from '../../desk/store'
import type { Chat } from '../../desk/types'
import { dayName, monthName } from '../../lib/dates'
import { percent } from '../../lib/format'
import { useBook } from '../../store'
import { LineChart } from '../../ui/charts'
import { DataTable, type Column } from '../../ui/DataTable'
import { Choice, Drawer, Figures, Tag } from '../../ui/kit'
import { useToast } from '../../ui/Toasts'
import { when } from './Activity'
import { Who } from './Who'

const stateOf = (c: Chat): string => (c.open ? 'Live now' : c.operatorId ? 'Answered' : 'Missed')
const secs = (value: number | null) => (value === null ? 'None' : `${Math.round(value)} sec`)

function ChatDrawer({ chat, onClose }: { chat: Chat; onClose: () => void }) {
  const { act, now } = useDesk()
  const toast = useToast()
  const [text, setText] = useState('')
  const send = (event: FormEvent) => {
    event.preventDefault()
    if (text.trim() === '') return
    act({ do: 'chat.reply', id: chat.id, text: text.trim(), at: now() })
    setText('')
  }
  return (
    <Drawer title={`Chat with ${chat.who}`} onClose={onClose}>
      <p><Who name={chat.who} />, {when(chat.startedAt)} <Tag text={stateOf(chat)} /></p>
      <div className="bubbles">{chat.messages.map((m, i) => <p key={i} className={m.from}>{m.text}<small>{m.by}</small></p>)}</div>
      <form className="tools" onSubmit={send}>
        <label className="grow">Your message<input autoFocus value={text} maxLength={500} onChange={(e) => setText(e.target.value)} /></label>
        <button type="submit" className="main-button">Send</button>
      </form>
      {chat.open && <button type="button" onClick={() => { act({ do: 'chat.close', id: chat.id }); toast('Chat ended'); onClose() }}>End chat</button>}
      <p className="small">Demo: the customer does not see this.</p>
    </Drawer>
  )
}

export function Chats() {
  const { desk, nameOf } = useDesk()
  const { today } = useBook()
  const [bucket, setBucket] = useState<Bucket>('week')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [show, setShow] = useState('All')
  const [openId, setOpenId] = useState<string | null>(null)
  const inRange = desk.chats.filter((c) => (from === '' || c.startedAt.slice(0, 10) >= from) && (to === '' || c.startedAt.slice(0, 10) <= to))
  const stats = chatStats(inRange)
  const over = chatsOver(inRange, bucket)
  const labels = over.map((o) => (bucket === 'month' ? monthName(o.key) : dayName(o.key)))
  const open = desk.chats.find((c) => c.id === openId)
  const comments = inRange.filter((c) => c.comment !== '').slice(0, 6)
  const rated = inRange.filter((c) => c.rating !== null)

  const columns: Column<Chat>[] = [
    { key: 'who', label: 'Customer', value: (c) => c.who, show: (c) => <button type="button" className="link" onClick={() => setOpenId(c.id)}>{c.who}</button> },
    { key: 'state', label: 'Status', value: stateOf, show: (c) => <Tag text={stateOf(c)} /> },
    { key: 'by', label: 'Answered by', value: (c) => (c.operatorId ? nameOf(c.operatorId) : '') },
    { key: 'at', label: 'Started', value: (c) => c.startedAt, show: (c) => when(c.startedAt) },
    { key: 'wait', label: 'Waited (seconds)', num: true, value: (c) => c.waitSecs, show: (c) => (c.operatorId ? secs(c.waitSecs) : '') },
    { key: 'mins', label: 'Length (minutes)', num: true, value: (c) => c.minutes, show: (c) => (c.operatorId ? `${c.minutes} min` : '') },
    { key: 'rating', label: 'Rating', num: true, value: (c) => c.rating ?? 0, show: (c) => (c.rating ? `${c.rating} of 5` : '') },
  ]

  return (
    <>
      <h1>Live chat</h1>
      <div className="tools">
        <Choice legend="Group by" name="bucket" value={bucket} options={[{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }]} onChange={setBucket} />
        <label>From<input type="date" value={from} max={to || today} onChange={(e) => setFrom(e.target.value)} /></label>
        <label>To<input type="date" value={to} min={from || undefined} max={today} onChange={(e) => setTo(e.target.value)} /></label>
      </div>
      <Figures items={[
        { label: 'Chats', value: stats.total }, { label: 'Missed', value: stats.missed, note: stats.missRate === null ? undefined : percent(stats.missRate) },
        { label: 'Average wait', value: secs(stats.waitSecs) }, { label: 'Average rating', value: stats.rating === null ? 'None' : `${stats.rating.toFixed(1)} of 5` },
      ]} />
      {over.length > 0 && (
        <div className="grid two gap">
          <section className="card"><h2>Chats over time</h2>
            <LineChart labels={labels} height={200} summary="Chats over time" axis={String} show={String} series={[{ name: 'Missed', values: over.map((o) => o.missed), tone: 'quiet' }, { name: 'All chats', values: over.map((o) => o.total), tone: 'main' }]} />
            <p className="key"><i className="quiet" /> Missed <i className="main" /> All chats</p></section>
          <section className="card"><h2>Average wait, in seconds</h2>
            <LineChart labels={labels} height={200} summary="Average wait over time" axis={String} show={(v) => `${v} sec`} series={[{ name: 'Wait', values: over.map((o) => o.wait), tone: 'main' }]} /></section>
          <section className="card"><h2>Who answers</h2>
            <ul className="rows">{byOperator(inRange, desk.users).map((r) => <li key={r.user.id}><span>{r.user.name}</span><span>{r.total} chats, {secs(r.waitSecs)} wait, {r.rating === null ? 'no ratings' : `${r.rating.toFixed(1)} of 5`}</span></li>)}</ul></section>
          <section className="card"><h2>Ratings</h2>
            <ul className="plans">{[5, 4, 3, 2, 1].map((n) => { const count = rated.filter((c) => c.rating === n).length; return <li key={n}><span>{n} of 5</span><b>{count}</b><i><em style={{ width: percent(rated.length > 0 ? count / rated.length : 0) }} /></i></li> })}</ul></section>
          {comments.length > 0 && <section className="card full"><h2>What people said</h2><ul className="notes">{comments.map((c) => <li key={c.id}><b>{c.rating} of 5</b> from <Who name={c.who} /><p>{c.comment}</p></li>)}</ul></section>}
        </div>
      )}
      <div className="tools"><Choice legend="Show" name="chat-show" value={show} options={['All', 'Live now', 'Missed', 'Answered'].map((v) => ({ value: v, label: v }))} onChange={setShow} /></div>
      <DataTable name="chats" rows={inRange.filter((c) => show === 'All' || stateOf(c) === show)} columns={columns} rowKey={(c) => c.id} sort={{ key: 'at', down: true }} empty="No chats here." />
      {open && <ChatDrawer key={open.id} chat={open} onClose={() => setOpenId(null)} />}
    </>
  )
}
