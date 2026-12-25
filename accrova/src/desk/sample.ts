import { toCustomers, toEntries } from '../lib/book'
import { addDays, addMonths, daysBetween, monthOf } from '../lib/dates'
import { seeded } from '../lib/sample'
import type { Book } from '../lib/types'
import { PIPES } from './pipes'
import { FIRST_RULES, liveProfiles, newCases } from './rules'
import type { Activity, ActivityType, Chat, Desk, Invoice, Lead, Message, Pipe, Task, Thread, User } from './types'

export const TEAM: User[] = [
  { id: 'u1', name: 'Ira Menon', role: 'Admin' },
  { id: 'u2', name: 'Kabir Sood', role: 'Sales' },
  { id: 'u3', name: 'Zoya Ansari', role: 'Sales' },
  { id: 'u4', name: 'Dev Pillai', role: 'Support' },
]

const PEOPLE = ['Aarti', 'Bilal', 'Chitra', 'Daniel', 'Esha', 'Gopal', 'Hina', 'Jatin', 'Keerthi', 'Mohan', 'Naina', 'Omkar', 'Pooja', 'Rehan', 'Sonal', 'Tarun', 'Uma', 'Vikram']
const SHOPS = ['Copper Door Cafe', 'North Stairs Pharmacy', 'Paper Crane Gifts', 'Green Awning Grocers', 'Two Rivers Bakery', 'Corner Loom Fabrics', 'High Window Salon', 'Yellow Cart Foods', 'Quiet Street Books', 'Old Mill Electricals', 'Sunday Market Shoes', 'Blue Tarp Nursery']
const CITIES = ['Jaipur', 'Kochi', 'Indore', 'Pune', 'Surat', 'Mysuru', 'Lucknow']
const SOURCES = ['Website', 'Google', 'WhatsApp', 'Friend told them', 'Instagram']
const PLANS: [string, number][] = [['Counter', 1499], ['Shop', 3999], ['Chain', 11999]]

const MAIL: { subject: string; label: Thread['label']; them: string; us: string }[] = [
  { subject: 'Question about our last invoice', label: 'Billing', them: 'Hello, our last invoice has one more counter than we use. Can you check it?', us: 'Thank you for telling us. I am checking the counters on your account and will write back today.' },
  { subject: 'Can we add a second shop?', label: 'Sales', them: 'We are opening a second shop next month. What would it cost to run both on one account?', us: 'Congratulations on the new shop! The Chain plan covers both. I can show it to you on a short call.' },
  { subject: 'Printer stopped after the update', label: 'Help', them: 'The bill printer stopped working this morning. We are writing bills by hand. Please help.', us: 'Sorry about that. Please turn the printer off and on once, then open Settings and choose it again.' },
  { subject: 'More time on the trial', label: 'Trial', them: 'We were busy with the festival and could not test properly. Can we get one more week?', us: 'Yes, of course. I have added seven more days to your trial.' },
  { subject: 'Need a GST copy of the bill', label: 'Billing', them: 'Our accountant needs the invoice with our GST number on it. Could you send it again?', us: 'Sure. Please send me the GST number and I will make a new copy.' },
]

const REMARKS: [number, string][] = [[5, 'Quick and polite.'], [5, 'Solved it in two minutes.'], [4, 'Good help, a little wait.'], [3, 'Had to explain twice.'], [5, ''], [4, ''], [2, 'Waited too long.']]

/** `now` only places the live chats, so none of them starts in the future. */
export function sampleDesk(book: Book, today: string, now = `${today}T12:00`): Desk {
  const random = seeded(2026)
  const between = (low: number, high: number) => low + Math.floor(random() * (high - low + 1))
  const pick = <T,>(list: T[]): T => list[between(0, list.length - 1)]
  const time = (day: string) => `${day}T${String(between(9, 18)).padStart(2, '0')}:${String(between(0, 59)).padStart(2, '0')}`
  const customers = toCustomers(toEntries(book.changes), book.changes)
  const paying = customers.filter((c) => c.monthly > 0)
  const seller = () => pick(['u2', 'u3'])
  const month = monthOf(today)

  const invoices: Invoice[] = []
  for (let back = 11; back >= 0; back -= 1) {
    const day = `${addMonths(month, -back)}-01`
    for (const customer of customers) {
      const upTo = book.changes.filter((c) => c.customer === customer.customer && c.date <= day)
      const now = [...upTo].sort((a, b) => a.date.localeCompare(b.date)).at(-1)
      if (!now || now.monthly === 0) continue
      const late = back === 0 ? (book.profiles.find((p) => p.customer === customer.customer)?.overdueDays ?? 0) : 0
      const wanted = late > 0 ? addDays(today, -late - 7) : day
      const issuedOn = wanted > today ? day : wanted
      const dueOn = addDays(issuedOn, 7)
      const paidOn = addDays(issuedOn, between(0, 7))
      const roll = random()
      const status: Invoice['status'] = late > 0 ? (roll < 0.4 ? 'failed' : 'open') : paidOn > today ? 'open' : roll < 0.012 ? 'refunded' : 'paid'
      invoices.push({
        id: `INV-${1001 + invoices.length}`,
        customer: customer.customer,
        issuedOn,
        dueOn,
        lines: [{ text: `${now.plan} plan, one month`, amount: now.monthly }],
        status,
        paidOn: status === 'paid' || status === 'refunded' ? paidOn : null,
        reminders: late > 10 ? 1 : 0,
      })
    }
  }

  const amounts: Record<Pipe, number> = { enquiry: 16, signup: 14, trial: 15, winback: 9 }
  const gone = customers.filter((c) => c.monthly === 0)
  const leads: Lead[] = PIPES.flatMap((pipe) =>
    Array.from({ length: amounts[pipe.id] }, (_, i): Lead => {
      const back = pipe.id === 'winback' ? gone[i % Math.max(1, gone.length)] : undefined
      const name = pick(PEOPLE)
      const city = pick(CITIES)
      const company = back?.customer ?? `${SHOPS[(i * 5 + PIPES.indexOf(pipe) * 3) % SHOPS.length]}${i >= SHOPS.length ? ` ${city}` : ''}`
      const [plan, worth] = pick(PLANS)
      const stage = pipe.stages[Math.min(pipe.stages.length - 1, Math.floor(random() ** 0.85 * pipe.stages.length))]
      const over = stage === pipe.won || stage === pipe.lost
      const age = pipe.id === 'trial' ? between(0, over ? 28 : 15) : between(0, 26)
      const createdOn = addDays(today, -age)
      const started = pipe.stages.indexOf(stage)
      return {
        id: `L-${PIPES.indexOf(pipe) + 1}${String(i + 1).padStart(2, '0')}`,
        pipe: pipe.id, name, company, city, source: pipe.id === 'winback' ? 'Past customer' : pick(SOURCES), plan, worth, stage, createdOn, createdAt: `${createdOn}T09:00`,
        email: `${name.toLowerCase()}@${company.toLowerCase().replace(/[^a-z]/g, '')}.example`,
        ownerId: started === 0 && random() < 0.4 ? null : seller(),
        repliedAfterMins: started === 0 && random() < 0.5 ? null : between(4, 300),
        nextOn: over ? null : random() < 0.2 ? null : addDays(today, between(-3, 9)),
        trial: pipe.id === 'trial' ? { startedOn: createdOn, days: 14, actions: between(0, 60) * (started + 1), steps: Math.min(4, started + between(0, 1)) } : null,
      }
    }),
  )

  const threads: Thread[] = Array.from({ length: 18 }, (_, i): Thread => {
    const mail = MAIL[i % MAIL.length]
    const lead = leads.filter((l) => l.pipe !== 'winback')[i * 2]
    const customer = paying[(i * 7) % paying.length].customer
    const contact = book.profiles.find((p) => p.customer === customer)?.contact ?? 'Owner'
    const fromLead = mail.label === 'Trial' || mail.label === 'Sales'
    const day = addDays(today, -1 - Math.floor(i * 0.8))
    const first: Message = { from: 'them', by: fromLead ? lead.name : contact, at: time(day), text: mail.them }
    const answered = i > 4 && random() < 0.7
    return {
      id: `M-${i + 1}`,
      who: fromLead ? lead.company : customer,
      email: fromLead ? lead.email : `${contact.toLowerCase()}@${customer.toLowerCase().replace(/[^a-z]/g, '')}.example`,
      subject: mail.subject, label: mail.label, unread: i < 5, starred: i % 6 === 1, archived: false,
      messages: answered ? [first, { from: 'us', by: pick(TEAM).name, at: `${day}T18:${String(between(30, 59))}`, text: mail.us }] : [first],
    }
  }).sort((a, b) => (b.messages.at(-1)?.at ?? '').localeCompare(a.messages.at(-1)?.at ?? ''))

  const chats: Chat[] = Array.from({ length: 96 }, (_, i): Chat => {
    const day = addDays(today, -1 - Math.floor((i / 96) * 88))
    const missed = random() < 0.13
    const who = paying[(i * 11) % paying.length].customer
    const [rating, comment] = pick(REMARKS)
    const live = i < 3
    const minute = Math.max(0, Number(now.slice(11, 13)) * 60 + Number(now.slice(14, 16)) - 3 - i * 4)
    const startedAt = live ? `${today}T${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}` : time(day)
    const mail = pick(MAIL)
    return {
      id: `C-${i + 1}`, who, operatorId: missed ? null : i % 3 === 0 ? 'u2' : 'u4', startedAt,
      waitSecs: missed ? 0 : between(8, 95), minutes: missed ? 0 : between(2, 19),
      rating: !missed && !live && random() < 0.6 ? rating : null, comment: !missed && !live ? comment : '', open: live,
      messages: missed || live ? [{ from: 'them', by: who, at: startedAt, text: mail.them }] : [
        { from: 'them', by: who, at: startedAt, text: mail.them }, { from: 'us', by: i % 3 === 0 ? 'Kabir Sood' : 'Dev Pillai', at: startedAt, text: mail.us },
      ],
    }
  }).map((chat) => (chat.rating === null ? { ...chat, comment: '' } : chat))

  const says: Record<ActivityType, string> = {
    Call: 'Called to ask how things are going', Email: 'Sent the price list', Meeting: 'Met at the shop', Demo: 'Showed billing and stock',
    WhatsApp: 'Shared a short video', Chat: 'Answered a question on chat', Note: 'Owner prefers calls after 6 pm',
  }
  const kinds = Object.keys(says) as ActivityType[]
  const activities: Activity[] = Array.from({ length: 60 }, (_, i): Activity => {
    const type = kinds[(i * 3) % kinds.length]
    const who = i % 2 === 0 ? paying[(i * 5) % paying.length].customer : leads[(i * 3) % leads.length].company
    return { id: `A-${i + 1}`, at: time(addDays(today, -Math.floor(i / 2) - 1)), type, who, text: says[type], byId: pick(TEAM).id }
  }).sort((a, b) => b.at.localeCompare(a.at))

  const jobs = ['Send the new price list', 'Call about the renewal', 'Book a training visit', 'Check the printer order', 'Collect the signed form', 'Share the staff guide']
  const tasks: Task[] = jobs.map((title, i) => ({
    id: `T-${i + 1}`, title, about: paying[(i * 9) % paying.length].customer, dueOn: addDays(today, i - 2), ownerId: TEAM[i % TEAM.length].id, done: i === 0,
  }))

  const desk: Desk = { day: today, touched: false, meId: 'u1', users: TEAM, leads, invoices, threads, chats, cases: [], tasks, activities, rules: FIRST_RULES, runs: [] }
  const opened = newCases(desk, liveProfiles(book.profiles, desk, today), customers, today)
  const cases = opened.map((c, i) => {
    const openedOn = addDays(today, -(i % 9))
    const closed = i % 5 === 4
    const rule = FIRST_RULES.find((r) => r.id === c.ruleId)
    return { ...c, id: `K-${i + 1}`, openedOn, ownerId: i % 4 === 0 ? null : TEAM[1 + (i % 3)].id, nextOn: closed ? null : addDays(today, (i % 6) - 1), outcome: closed ? (rule?.outcomes[0] ?? 'Done') : null }
  })
  return { ...desk, cases: cases.filter((c) => daysBetween(c.openedOn, today) >= 0) }
}

/** Imported data brings no leads, mail or chats, so the desk starts empty but every tool still works. */
export function emptyDesk(today: string): Desk {
  return { day: today, touched: false, meId: 'u1', users: [{ id: 'u1', name: 'You', role: 'Admin' }], leads: [], invoices: [], threads: [], chats: [], cases: [], tasks: [], activities: [], rules: FIRST_RULES, runs: [] }
}
