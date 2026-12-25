import { useEffect, useRef, useState, type DragEvent } from 'react'
import { isOpen, nextStep, pipeInfo, PIPES, summarise, trialDay, trialEnds } from '../../desk/pipes'
import { useDesk } from '../../desk/store'
import type { Lead, Pipe } from '../../desk/types'
import { dayName } from '../../lib/dates'
import { percent } from '../../lib/format'
import { href } from '../../route'
import { useBook } from '../../store'
import { DataTable, type Column } from '../../ui/DataTable'
import { Choice, choices, Figures, OwnerSelect, Tag } from '../../ui/kit'
import { useMoney } from '../../ui/settings'
import { useToast } from '../../ui/Toasts'
import { LeadDrawer, NewLead } from './Lead'

type View = 'Board' | 'Table'
type Focus = 'Health' | 'Work' | 'Money'

export function replyTime(mins: number | null): string {
  if (mins === null) return 'No reply yet'
  return mins < 60 ? `${mins} min` : `${Math.round(mins / 6) / 10} h`
}

function Card({ lead, moved, onOpen, onMove }: { lead: Lead; moved: boolean; onOpen: () => void; onMove: (stage: string) => void }) {
  const { today } = useBook()
  const { nameOf, scoreLead } = useDesk()
  const { money } = useMoney()
  const picker = useRef<HTMLSelectElement>(null)
  // The card is drawn again in its new column, so the keyboard has to follow it there.
  useEffect(() => {
    if (moved) picker.current?.focus()
  }, [moved])
  const score = scoreLead(lead)
  const day = trialDay(lead, today)
  return (
    <li draggable className="lead-card" onDragStart={(e) => { e.dataTransfer.setData('text/plain', lead.id); e.dataTransfer.effectAllowed = 'move' }}>
      <button type="button" className="lead-open" onClick={onOpen}>{lead.company}</button>
      <p>{lead.name}, {lead.plan}</p>
      <p className="lead-line"><b>{money(lead.worth)}</b><Tag text={score.heat} /></p>
      {day !== null && lead.trial && isOpen(lead) && (
        <div className="progress" title={`Day ${day} of ${lead.trial.days}`}>
          <i style={{ width: `${Math.min(100, (day / lead.trial.days) * 100)}%` }} /><span>{day > lead.trial.days ? 'Trial is over' : `Day ${day} of ${lead.trial.days}`}</span>
        </div>
      )}
      <p className="step">{nextStep(lead, today)}</p>
      <label className="move">
        <span>{lead.ownerId ? nameOf(lead.ownerId) : 'No owner'}</span>
        <select ref={picker} aria-label={`Move ${lead.company} to`} value={lead.stage} onChange={(e) => onMove(e.target.value)}>
          {pipeInfo(lead.pipe).stages.map((stage) => <option key={stage}>{stage}</option>)}
        </select>
      </label>
    </li>
  )
}

export function Pipeline({ item }: { item: string | null }) {
  const pipe: Pipe = PIPES.find((p) => p.id === item)?.id ?? 'enquiry'
  const info = pipeInfo(pipe)
  const { today } = useBook()
  const { desk, act, nameOf, scoreLead } = useDesk()
  const { money } = useMoney()
  const toast = useToast()
  const [view, setView] = useState<View>('Board')
  const [focus, setFocus] = useState<Focus>('Health')
  const [text, setText] = useState('')
  const [heat, setHeat] = useState('Any')
  const [owner, setOwner] = useState('all')
  const [openId, setOpenId] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [over, setOver] = useState<string | null>(null)
  const [movedId, setMovedId] = useState<string | null>(null)

  const mine = desk.leads.filter((l) => l.pipe === pipe && (owner === 'all' || (l.ownerId ?? '') === owner))
  const leads = mine
    .filter((l) => heat === 'Any' || scoreLead(l).heat === heat)
    .filter((l) => `${l.name} ${l.company} ${l.email} ${l.plan} ${l.city}`.toLowerCase().includes(text.trim().toLowerCase()))
  const sum = summarise(mine, today)
  const open = desk.leads.find((l) => l.id === openId)

  const move = (id: string, stage: string) => {
    const lead = desk.leads.find((l) => l.id === id)
    if (!lead || lead.stage === stage || lead.pipe !== pipe) return
    act({ do: 'lead.edit', id, change: { stage, ...(stage === info.won || stage === info.lost ? { nextOn: null } : {}) } })
    toast(`${lead.company} moved to ${stage}`)
  }
  const drop = (event: DragEvent, stage: string) => {
    event.preventDefault()
    setOver(null)
    move(event.dataTransfer.getData('text/plain'), stage)
  }

  const figures = {
    Health: [
      { label: 'Open leads', value: sum.open },
      { label: 'Won', value: sum.won },
      { label: 'Lost', value: sum.lost },
      { label: 'Win rate', value: sum.winRate === null ? 'Too early' : percent(sum.winRate) },
    ],
    Work: [
      { label: 'Waiting for a first reply', value: sum.unanswered },
      { label: 'Follow-ups late', value: sum.late },
      { label: 'No owner', value: sum.noOwner },
      { label: 'Usual first reply', value: replyTime(sum.replyMins) },
    ],
    Money: [
      { label: 'Open, a month', value: money(sum.worth) },
      { label: 'Average lead', value: sum.open > 0 ? money(Math.round(sum.worth / sum.open)) : 'None' },
      { label: 'Hot leads, a month', value: money(mine.filter((l) => isOpen(l) && scoreLead(l).heat === 'Hot').reduce((s, l) => s + l.worth, 0)) },
      { label: 'Won, a month', value: money(mine.filter((l) => l.stage === info.won).reduce((s, l) => s + l.worth, 0)) },
    ],
  }

  const columns: Column<Lead>[] = [
    { key: 'company', label: 'Lead', value: (l) => l.company, show: (l) => <button type="button" className="link" onClick={() => setOpenId(l.id)}>{l.company}</button> },
    { key: 'name', label: 'Person', value: (l) => l.name },
    { key: 'stage', label: 'Stage', value: (l) => info.stages.indexOf(l.stage), show: (l) => l.stage, csv: (l) => l.stage },
    { key: 'score', label: 'Score', num: true, value: (l) => scoreLead(l).points, show: (l) => <>{scoreLead(l).points} <Tag text={scoreLead(l).heat} /></> },
    ...(pipe === 'trial' ? [
      { key: 'day', label: 'Day', num: true, value: (l: Lead) => trialDay(l, today) ?? 0 },
      { key: 'ends', label: 'Ends', value: (l: Lead) => trialEnds(l) ?? '', show: (l: Lead) => dayName(trialEnds(l) ?? today) },
      { key: 'steps', label: 'Setup', num: true, value: (l: Lead) => l.trial?.steps ?? 0, show: (l: Lead) => `${l.trial?.steps ?? 0} of 4` },
      { key: 'actions', label: 'Bills made', num: true, value: (l: Lead) => l.trial?.actions ?? 0 },
    ] : []),
    { key: 'worth', label: 'A month', num: true, money: true, value: (l) => l.worth, show: (l) => money(l.worth) },
    { key: 'reply', label: 'First reply', num: true, value: (l) => l.repliedAfterMins ?? 99999, show: (l) => replyTime(l.repliedAfterMins), csv: (l) => replyTime(l.repliedAfterMins) },
    { key: 'owner', label: 'Owner', value: (l) => nameOf(l.ownerId) },
    { key: 'next', label: 'Next follow-up', value: (l) => l.nextOn ?? '', show: (l) => (l.nextOn ? <span className={l.nextOn < today ? 'debit' : ''}>{dayName(l.nextOn)}</span> : 'Not set') },
    { key: 'todo', label: 'What to do', value: (l) => nextStep(l, today) },
    { key: 'source', label: 'Source', value: (l) => l.source, hidden: true },
    { key: 'city', label: 'City', value: (l) => l.city, hidden: true },
    { key: 'email', label: 'Email', value: (l) => l.email, hidden: true },
    { key: 'created', label: 'Arrived', value: (l) => l.createdOn, hidden: true },
  ]

  return (
    <>
      <div className="heading-row"><h1>Pipeline</h1><button type="button" className="main-button" onClick={() => setAdding(true)}>Add lead</button></div>
      <nav className="tabs" aria-label="Pipelines">
        {PIPES.map((p) => (
          <a key={p.id} href={href('pipeline', p.id)} aria-current={p.id === pipe ? 'page' : undefined}>
            {p.label} <b>{desk.leads.filter((l) => l.pipe === p.id && isOpen(l)).length}</b>
          </a>
        ))}
      </nav>
      <Choice legend="Look at" name="focus" value={focus} options={choices(['Health', 'Work', 'Money'] as const)} onChange={setFocus} />
      <Figures items={figures[focus]} />
      <div className="tools">
        <label className="grow">Find a lead<input type="search" value={text} onChange={(e) => setText(e.target.value)} /></label>
        <OwnerSelect all value={owner} onChange={setOwner} />
        <Choice legend="Score" name="heat" value={heat} options={choices(['Any', 'Hot', 'Warm', 'Cold'])} onChange={setHeat} />
        <Choice legend="View" name="view" value={view} options={choices(['Board', 'Table'] as const)} onChange={setView} />
      </div>
      {view === 'Table' ? (
        <DataTable key={pipe} name={`leads-${pipe}`} rows={leads} columns={columns} rowKey={(l) => l.id} sort={{ key: 'score', down: true }} empty="No lead matches. Clear the filters or add one." />
      ) : (
        <div className="board">
          {info.stages.map((stage) => {
            const cards = leads.filter((l) => l.stage === stage)
            return (
              <section
                key={stage} aria-label={stage} className={over === stage ? 'over' : undefined}
                onDragOver={(e) => { e.preventDefault(); if (over !== stage) setOver(stage) }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null) }}
                onDrop={(e) => drop(e, stage)}
              >
                <h2>{stage} <b>{cards.length}</b><small>{money(cards.reduce((s, l) => s + l.worth, 0))}</small></h2>
                <ul>{cards.map((l) => <Card key={l.id} lead={l} onOpen={() => setOpenId(l.id)} moved={movedId === l.id} onMove={(to) => { setMovedId(l.id); move(l.id, to) }} />)}</ul>
              </section>
            )
          })}
        </div>
      )}
      {open && <LeadDrawer key={open.id} lead={open} onMove={(to) => move(open.id, to)} onClose={() => setOpenId(null)} />}
      {adding && <NewLead pipe={pipe} onClose={() => setAdding(false)} />}
    </>
  )
}
