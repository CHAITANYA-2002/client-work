import type { Activity, Case, Chat, CheckRun, Desk, Invoice, Lead, Rule, Task, Thread, User } from './types'

export type Action =
  | { do: 'lead.add'; lead: Omit<Lead, 'id'> }
  | { do: 'lead.edit'; id: string; change: Partial<Omit<Lead, 'id'>> }
  | { do: 'invoice.add'; invoice: Invoice }
  | { do: 'invoice.edit'; ids: string[]; change: Partial<Pick<Invoice, 'status' | 'paidOn'>> }
  | { do: 'invoice.remind'; ids: string[] }
  | { do: 'thread.add'; thread: Omit<Thread, 'id'> }
  | { do: 'thread.edit'; id: string; change: Partial<Pick<Thread, 'unread' | 'starred' | 'archived'>> }
  | { do: 'thread.reply'; id: string; text: string; at: string }
  | { do: 'chat.reply'; id: string; text: string; at: string }
  | { do: 'chat.close'; id: string }
  | { do: 'case.add'; cases: Omit<Case, 'id'>[] }
  | { do: 'case.edit'; id: string; change: Partial<Omit<Case, 'id'>> }
  | { do: 'task.add'; task: Omit<Task, 'id'> }
  | { do: 'task.toggle'; id: string }
  | { do: 'activity.add'; activity: Omit<Activity, 'id' | 'byId'> }
  | { do: 'rule.save'; rule: Rule }
  | { do: 'rule.remove'; id: string }
  | { do: 'user.add'; user: User }
  | { do: 'user.remove'; id: string; giveTo: string | null }
  | { do: 'me'; id: string }
  | { do: 'run.add'; run: CheckRun }

/** The next free number after a prefix. */
function nextId(prefix: string, rows: { id: string }[], ahead = 0): string {
  const highest = rows.reduce((max, row) => Math.max(max, row.id.startsWith(prefix) ? Number(row.id.slice(prefix.length)) || 0 : 0), 0)
  return `${prefix}${highest + 1 + ahead}`
}

const edit = <T extends { id: string }>(rows: T[], id: string, change: Partial<NoInfer<T>>): T[] =>
  rows.map((row) => (row.id === id ? { ...row, ...change } : row))

const minutes = (from: string, to: string): number => Math.max(1, Math.round((Date.parse(to) - Date.parse(from)) / 60_000))

/** The first call, message or reply to a lead sets how long they waited. */
function answered(leads: Lead[], isTheirs: (lead: Lead) => boolean, at: string): Lead[] {
  return leads.map((l) => (l.repliedAfterMins === null && isTheirs(l) ? { ...l, repliedAfterMins: minutes(l.createdAt, at) } : l))
}

/** An ended chat that was missed stays missed: a later reply does not change what the customer saw. */
function replyToChat(chat: Chat, meId: string, name: string, text: string, at: string): Chat {
  const messages: Chat['messages'] = [...chat.messages, { from: 'us', by: name, at, text }]
  if (!chat.open || chat.operatorId !== null) return { ...chat, messages }
  return { ...chat, messages, operatorId: meId, waitSecs: minutes(chat.startedAt, at) * 60 }
}

function change(desk: Desk, action: Action): Desk {
  const me = desk.users.find((u) => u.id === desk.meId)
  switch (action.do) {
    case 'lead.add':
      return { ...desk, leads: [{ ...action.lead, id: nextId('L-', desk.leads) }, ...desk.leads] }
    case 'lead.edit':
      return { ...desk, leads: edit(desk.leads, action.id, action.change) }
    case 'invoice.add':
      return { ...desk, invoices: [...desk.invoices, action.invoice] }
    case 'invoice.edit':
      return { ...desk, invoices: desk.invoices.map((v) => (action.ids.includes(v.id) ? { ...v, ...action.change } : v)) }
    case 'invoice.remind':
      return { ...desk, invoices: desk.invoices.map((v) => (action.ids.includes(v.id) ? { ...v, reminders: v.reminders + 1 } : v)) }
    case 'thread.add':
      return { ...desk, threads: [{ ...action.thread, id: nextId('M-', desk.threads) }, ...desk.threads] }
    case 'thread.edit':
      return { ...desk, threads: edit(desk.threads, action.id, action.change) }
    case 'thread.reply': {
      const thread = desk.threads.find((t) => t.id === action.id)
      if (!thread) return desk
      const next: Thread = { ...thread, unread: false, messages: [...thread.messages, { from: 'us', by: me?.name ?? 'You', at: action.at, text: action.text }] }
      const leads = answered(desk.leads, (l) => l.email.includes('@') && l.email === thread.email, action.at)
      return { ...desk, leads, threads: [next, ...desk.threads.filter((t) => t.id !== action.id)] }
    }
    case 'chat.reply':
      return { ...desk, chats: desk.chats.map((c) => (c.id === action.id ? replyToChat(c, desk.meId, me?.name ?? 'You', action.text, action.at) : c)) }
    case 'chat.close':
      return { ...desk, chats: edit(desk.chats, action.id, { open: false }) }
    case 'case.add':
      return { ...desk, cases: [...action.cases.map((c, i) => ({ ...c, id: nextId('K-', desk.cases, i) })), ...desk.cases] }
    case 'case.edit':
      return { ...desk, cases: edit(desk.cases, action.id, action.change) }
    case 'task.add':
      return { ...desk, tasks: [...desk.tasks, { ...action.task, id: nextId('T-', desk.tasks) }] }
    case 'task.toggle':
      return { ...desk, tasks: desk.tasks.map((t) => (t.id === action.id ? { ...t, done: !t.done } : t)) }
    case 'activity.add':
      return { ...desk, leads: action.activity.type === 'Note' ? desk.leads : answered(desk.leads, (l) => l.company === action.activity.who, action.activity.at), activities: [{ ...action.activity, id: nextId('A-', desk.activities), byId: desk.meId }, ...desk.activities] }
    case 'rule.save': {
      const { rule } = action
      return desk.rules.some((r) => r.id === rule.id) ? { ...desk, rules: edit(desk.rules, rule.id, rule) } : { ...desk, rules: [...desk.rules, rule] }
    }
    case 'rule.remove':
      return { ...desk, rules: desk.rules.filter((r) => r.id !== action.id || r.builtIn) }
    case 'user.add':
      return { ...desk, users: [...desk.users, action.user] }
    case 'user.remove': {
      if (action.id === desk.meId || desk.users.length === 1) return desk
      const hand = <T extends { ownerId: string | null }>(rows: T[]): T[] => rows.map((r) => (r.ownerId === action.id ? { ...r, ownerId: action.giveTo } : r))
      return { ...desk, users: desk.users.filter((u) => u.id !== action.id), leads: hand(desk.leads), cases: hand(desk.cases), tasks: hand(desk.tasks) }
    }
    case 'me':
      return desk.users.some((u) => u.id === action.id) ? { ...desk, meId: action.id } : desk
    case 'run.add':
      return { ...desk, runs: [action.run, ...desk.runs].slice(0, 10) }
  }
}

export function deskReducer(desk: Desk, action: Action): Desk {
  if (action.do === 'thread.edit' && action.change.unread === false && !desk.threads.some((t) => t.id === action.id && t.unread)) return desk
  const next = change(desk, action)
  return next === desk ? desk : { ...next, touched: true }
}
