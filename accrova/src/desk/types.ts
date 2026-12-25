/** Everything the team works on around the money: leads, invoices, mail, chats, cases and tasks. */
export type Role = 'Admin' | 'Sales' | 'Support'

export interface User {
  id: string
  name: string
  role: Role
}

export type Pipe = 'enquiry' | 'signup' | 'trial' | 'winback'

export interface Lead {
  id: string
  pipe: Pipe
  name: string
  company: string
  email: string
  city: string
  source: string
  plan: string
  worth: number // expected monthly revenue
  stage: string
  ownerId: string | null
  createdOn: string
  createdAt: string // YYYY-MM-DDTHH:MM
  repliedAfterMins: number | null
  nextOn: string | null
  trial: { startedOn: string; days: number; actions: number; steps: number } | null
}

export type InvoiceStatus = 'paid' | 'open' | 'failed' | 'refunded' | 'void'

export interface Invoice {
  id: string
  customer: string
  issuedOn: string
  dueOn: string
  lines: { text: string; amount: number }[]
  status: InvoiceStatus
  paidOn: string | null
  reminders: number
}

export interface Message {
  from: 'them' | 'us'
  by: string
  at: string // YYYY-MM-DDTHH:MM
  text: string
}

export interface Thread {
  id: string
  who: string
  email: string
  subject: string
  label: 'Billing' | 'Trial' | 'Help' | 'Sales'
  unread: boolean
  starred: boolean
  archived: boolean
  messages: Message[]
}

export interface Chat {
  id: string
  who: string
  operatorId: string | null // null when nobody answered
  startedAt: string
  waitSecs: number
  minutes: number
  rating: number | null
  comment: string
  open: boolean
  messages: Message[]
}

export type Severity = 'high' | 'medium' | 'low'

export interface Case {
  id: string
  customer: string
  title: string
  severity: Severity
  ruleId: string | null
  openedOn: string
  ownerId: string | null
  nextOn: string | null
  outcome: string | null // set when it is closed
}

export interface Task {
  id: string
  title: string
  about: string
  dueOn: string
  ownerId: string | null
  done: boolean
}

export const ACTIVITY_TYPES = ['Call', 'Email', 'Meeting', 'Demo', 'WhatsApp', 'Chat', 'Note'] as const
export type ActivityType = (typeof ACTIVITY_TYPES)[number]

export interface Activity {
  id: string
  at: string
  type: ActivityType
  who: string
  text: string
  byId: string
}

export type Fact = 'overdueDays' | 'usageDrop' | 'quietDays' | 'renewsIn' | 'missedChats'

export interface Rule {
  id: string
  name: string
  fact: Fact
  limit: number
  severity: Severity
  outcomes: string[]
  on: boolean
  builtIn: boolean
}

export interface CheckRun {
  at: string
  results: { name: string; checked: number; problems: string[] }[]
}

export interface Desk {
  day: string
  touched: boolean
  meId: string
  users: User[]
  leads: Lead[]
  invoices: Invoice[]
  threads: Thread[]
  chats: Chat[]
  cases: Case[]
  tasks: Task[]
  activities: Activity[]
  rules: Rule[]
  runs: CheckRun[]
}
