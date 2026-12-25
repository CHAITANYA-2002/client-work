import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useDesk } from '../../desk/store'
import type { Thread } from '../../desk/types'
import { href } from '../../route'
import { useBook } from '../../store'
import { Drawer } from '../../ui/kit'
import { Rich, wrap } from '../../ui/rich'
import { useToast } from '../../ui/Toasts'
import { when } from './Activity'
import { Who } from './Who'

const LABELS: Thread['label'][] = ['Billing', 'Trial', 'Help', 'Sales']
const READY = [
  { name: 'Thank you, checking', text: 'Thank you for writing. I am checking this now and will reply today.' },
  { name: 'Payment reminder', text: 'This is a gentle reminder that your last invoice is still open. **You can pay by UPI or card.** Please tell me if anything is wrong with it.' },
  { name: 'Offer a call', text: 'Would a short call help? I am free:\n- today after 4 pm\n- tomorrow before noon' },
]

function Composer({ value, onChange, rows = 5 }: { value: string; onChange: (text: string) => void; rows?: number }) {
  const box = useRef<HTMLTextAreaElement>(null)
  const format = (kind: 'bold' | 'slant' | 'list') => {
    if (!box.current) return
    onChange(wrap(value, box.current.selectionStart, box.current.selectionEnd, kind))
    box.current.focus()
  }
  return (
    <div className="composer">
      <div className="table-bar">
        <button type="button" onClick={() => format('bold')}><b>Bold</b></button>
        <button type="button" onClick={() => format('slant')}><em>Slanted</em></button>
        <button type="button" onClick={() => format('list')}>List</button>
        <select aria-label="Use a ready reply" value="" onChange={(e) => { const ready = READY.find((r) => r.name === e.target.value); if (ready) onChange(value ? `${value}\n${ready.text}` : ready.text) }}>
          <option value="">Ready replies</option>
          {READY.map((r) => <option key={r.name}>{r.name}</option>)}
        </select>
      </div>
      <label>Message<textarea ref={box} rows={rows} value={value} maxLength={5000} onChange={(e) => onChange(e.target.value)} /></label>
    </div>
  )
}

function Compose({ onClose }: { onClose: () => void }) {
  const { desk, act, nameOf, now } = useDesk()
  const { customers } = useBook()
  const toast = useToast()
  const [to, setTo] = useState('')
  const [subject, setSubject] = useState('')
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const send = (event: FormEvent) => {
    event.preventDefault()
    if (to.trim() === '' || subject.trim() === '' || text.trim() === '') return setError('Fill in who it is for, the subject and the message.')
    const lead = desk.leads.find((l) => l.company === to.trim())
    act({ do: 'thread.add', thread: {
      who: to.trim(), email: lead?.email ?? 'Address not saved', subject: subject.trim(), label: 'Sales', unread: false, starred: false, archived: false,
      messages: [{ from: 'us', by: nameOf(desk.meId), at: now(), text: text.trim() }],
    } })
    toast('Message saved in the demo inbox')
    onClose()
  }
  return (
    <Drawer title="New message" onClose={onClose}>
      <form className="stack" onSubmit={send}>
        <label>To<input autoFocus list="people" value={to} maxLength={120} onChange={(e) => setTo(e.target.value)} /></label>
        <datalist id="people">{[...new Set([...customers.map((c) => c.customer), ...desk.leads.map((l) => l.company)])].map((n) => <option key={n} value={n} />)}</datalist>
        <label>Subject<input value={subject} maxLength={150} onChange={(e) => setSubject(e.target.value)} /></label>
        <Composer value={text} onChange={setText} rows={9} />
        {error && <p className="warning" role="alert">{error}</p>}
        <button type="submit" className="main-button">Send</button>
        <p className="small">This is a demo: no email leaves your browser.</p>
      </form>
    </Drawer>
  )
}

export function Inbox({ item }: { item: string | null }) {
  const { desk, act, now } = useDesk()
  const { today } = useBook()
  const toast = useToast()
  const [box, setBox] = useState('Inbox')
  const [label, setLabel] = useState('All')
  const [text, setText] = useState('')
  const [reply, setReply] = useState('')
  const [writing, setWriting] = useState(false)
  const open = desk.threads.find((t) => t.id === item)
  // Reading a message marks it read, however it was opened. Going back to the list clears nothing.
  useEffect(() => {
    setReply('')
    if (item) act({ do: 'thread.edit', id: item, change: { unread: false } })
  }, [item, act])
  const threads = desk.threads.filter((t) =>
    (box === 'Archive' ? t.archived : !t.archived) && (box !== 'Unread' || t.unread || t.id === item) && (box !== 'Starred' || t.starred) && (box !== 'Waiting for us' || t.messages.at(-1)?.from === 'them') &&
    (label === 'All' || t.label === label) && `${t.who} ${t.subject} ${t.messages.map((m) => m.text).join(' ')}`.toLowerCase().includes(text.trim().toLowerCase()))

  const send = (event: FormEvent) => {
    event.preventDefault()
    if (!open || reply.trim() === '') return
    act({ do: 'thread.reply', id: open.id, text: reply.trim(), at: now() })
    act({ do: 'activity.add', activity: { at: now(), type: 'Email', who: open.who, text: `Replied: ${open.subject}` } })
    setReply('')
    toast('Reply saved in the demo inbox')
  }

  return (
    <>
      <div className="heading-row"><h1>Inbox</h1><button type="button" className="main-button" onClick={() => setWriting(true)}>New message</button></div>
      <div className="tools">
        <label className="grow">Find in messages<input type="search" value={text} onChange={(e) => setText(e.target.value)} /></label>
        <label>Show<select value={box} onChange={(e) => setBox(e.target.value)}>{['Inbox', 'Unread', 'Waiting for us', 'Starred', 'Archive'].map((b) => <option key={b}>{b}</option>)}</select></label>
        <label>Label<select value={label} onChange={(e) => setLabel(e.target.value)}>{['All', ...LABELS].map((l) => <option key={l}>{l}</option>)}</select></label>
      </div>
      <div className={`mail ${open ? 'reading' : ''}`}>
        <ul className="mail-list" aria-label="Messages">
          {threads.length === 0 && <li className="empty">No messages here.</li>}
          {threads.map((t) => (
            <li key={t.id}>
              <a href={href('inbox', t.id)} aria-current={t.id === item ? 'true' : undefined} className={t.unread ? 'unread' : undefined}>
                <b>{t.who}</b><time>{t.messages.at(-1)?.at.slice(0, 10) === today ? t.messages.at(-1)?.at.slice(11, 16) : when(t.messages.at(-1)?.at ?? '').replace(/ \d{4},.*/, '')}</time>
                <span>{t.subject}</span><small>{t.starred ? 'Starred, ' : ''}{t.label}</small>
              </a>
            </li>
          ))}
        </ul>
        <article className="card">
          {!open ? <p className="empty">Choose a message to read it.</p> : (
            <>
              <a className="back" href={href('inbox')}>Back to messages</a>
              <h2>{open.subject}</h2>
              <p><Who name={open.who} />, {open.email}</p>
              <div className="table-bar">
                <button type="button" onClick={() => act({ do: 'thread.edit', id: open.id, change: { starred: !open.starred } })}>{open.starred ? 'Remove star' : 'Star'}</button>
                <button type="button" onClick={() => { act({ do: 'thread.edit', id: open.id, change: { unread: true } }); window.location.hash = href('inbox') }}>Mark unread</button>
                <button type="button" onClick={() => { act({ do: 'thread.edit', id: open.id, change: { archived: !open.archived } }); toast(open.archived ? 'Moved to the inbox' : 'Archived') }}>{open.archived ? 'Move to inbox' : 'Archive'}</button>
              </div>
              {open.messages.map((m, i) => <section key={i} className={`message ${m.from}`}><p className="small">{m.by}, {when(m.at)}</p><Rich text={m.text} /></section>)}
              <form onSubmit={send}>
                <Composer value={reply} onChange={setReply} />
                <div className="table-bar"><button type="submit" className="main-button" disabled={reply.trim() === ''}>Send reply</button><p className="small">Demo: no email is sent.</p></div>
              </form>
            </>
          )}
        </article>
      </div>
      {writing && <Compose onClose={() => setWriting(false)} />}
    </>
  )
}
