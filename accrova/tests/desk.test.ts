import { describe, expect, it } from 'vitest'
import { byOperator, chatsOver, chatStats } from '../src/desk/chat'
import { collectedBy, invoiceState, invoiceTotal, nextInvoiceId } from '../src/desk/money'
import { isOpen, nextStep, PIPES, scoreOf, summarise, trialEnds } from '../src/desk/pipes'
import { deskReducer } from '../src/desk/reducer'
import { heldDay } from '../src/desk/keys'
import { checkData, liveProfiles, newCases } from '../src/desk/rules'
import { emptyDesk, sampleDesk } from '../src/desk/sample'
import type { Lead } from '../src/desk/types'
import { toCustomers, toEntries } from '../src/lib/book'
import { sampleBook } from '../src/lib/sample'
import { monthsBefore } from '../src/lib/metrics'
import { toPages } from '../src/lib/book'
import { PAGES_IN_NAV } from '../src/nav'
import { parse } from '../src/route'
import { wrap } from '../src/ui/rich'
import { convert } from '../src/ui/settings'

const TODAY = '2026-12-25'
const book = sampleBook(TODAY)
const customers = toCustomers(toEntries(book.changes), book.changes)
const desk = sampleDesk(book, TODAY)
const lead: Lead = {
  id: 'L-1', pipe: 'trial', name: 'Uma', company: 'Two Rivers Bakery', email: 'uma@tworivers.example', city: 'Pune', source: 'Google', plan: 'Shop', worth: 3999,
  stage: 'Using it', ownerId: 'u2', createdOn: '2026-12-14', createdAt: '2026-12-14T18:00', repliedAfterMins: 20, nextOn: '2026-12-28', trial: { startedOn: '2026-12-14', days: 14, actions: 90, steps: 3 },
}

describe('sample desk', () => {
  it('is the same every time and never dated ahead', () => {
    expect(sampleDesk(book, TODAY)).toEqual(desk)
    expect(desk.invoices.every((i) => i.issuedOn <= TODAY && (i.paidOn ?? '') <= TODAY)).toBe(true)
    expect(desk.chats.every((c) => c.startedAt.slice(0, 10) <= TODAY)).toBe(true)
    expect(desk.leads.every((l) => l.createdOn <= TODAY)).toBe(true)
  })
  it('has unique ids everywhere', () => {
    for (const rows of [desk.leads, desk.invoices, desk.threads, desk.chats, desk.cases, desk.tasks, desk.activities]) {
      expect(new Set(rows.map((r) => r.id)).size).toBe(rows.length)
      expect(rows.length).toBeGreaterThan(0)
    }
  })
  it('passes its own data check', () => {
    expect(checkData(desk, customers, `${TODAY}T10:00`).results.flatMap((r) => r.problems)).toEqual([])
  })
  it('works on the first and last day of a month', () => {
    for (const day of ['2027-01-01', '2027-02-28', '2028-02-29']) {
      const other = sampleDesk(sampleBook(day), day)
      expect(other.invoices.every((i) => i.issuedOn <= day)).toBe(true)
      expect(other.leads.every((l) => PIPES.find((p) => p.id === l.pipe)?.stages.includes(l.stage))).toBe(true)
    }
  })
})

describe('leads', () => {
  it('explains its score', () => {
    const score = scoreOf(lead, TODAY, 5000)
    expect(score.points).toBe(14 + 12 + 0 + 10 + 24)
    expect(score.heat).toBe('Hot')
    expect(score.why).toContain('Finished 3 of 4 setup steps')
  })
  it('suggests the most urgent step first', () => {
    expect(nextStep({ ...lead, ownerId: null, repliedAfterMins: null }, TODAY)).toBe('Give this lead an owner')
    expect(nextStep({ ...lead, nextOn: '2026-12-23' }, TODAY)).toBe('Follow-up is 2 days late')
    expect(nextStep(lead, TODAY)).toBe('Trial ends in 3 days. Send the price')
    expect(nextStep({ ...lead, stage: 'Converted' }, TODAY)).toBe('Nothing to do')
    expect(trialEnds(lead)).toBe('2026-12-28')
  })
  it('adds up a pipeline', () => {
    const sum = summarise([lead, { ...lead, stage: 'Converted' }, { ...lead, stage: 'Ended' }, { ...lead, ownerId: null }], TODAY)
    expect(sum).toMatchObject({ open: 2, worth: 7998, won: 1, lost: 1, winRate: 0.5, noOwner: 1 })
    expect(summarise([], TODAY)).toMatchObject({ open: 0, winRate: null, replyMins: null })
  })
})

describe('invoices', () => {
  const invoice = { ...desk.invoices[0], lines: [{ text: 'a', amount: 0.1 }, { text: 'b', amount: 0.2 }], status: 'open' as const, dueOn: '2026-12-24', paidOn: null }
  it('adds lines exactly and calls a missed date late', () => {
    expect(invoiceTotal(invoice)).toBe(0.3)
    expect(invoiceState(invoice, TODAY)).toBe('Late')
    expect(invoiceState({ ...invoice, dueOn: TODAY }, TODAY)).toBe('Open')
    expect(invoiceState({ ...invoice, status: 'void' }, TODAY)).toBe('Cancelled')
  })
  it('takes refunds off what was collected', () => {
    const paid = { ...invoice, lines: [{ text: 'a', amount: 100 }], paidOn: '2026-12-02' }
    const rows = collectedBy([{ ...paid, status: 'paid' }, { ...paid, status: 'refunded' }], '2026-12', 2)
    expect(rows).toEqual([{ month: '2026-11', gross: 0, refunds: 0, net: 0 }, { month: '2026-12', gross: 200, refunds: 100, net: 100 }])
  })
  it('numbers the next invoice', () => {
    expect(nextInvoiceId([])).toBe('INV-1001')
    expect(nextInvoiceId([{ ...invoice, id: 'INV-1207' }, invoice])).toBe('INV-1208')
  })
})

describe('rules and cases', () => {
  it('opens each case once', () => {
    const fresh = { ...desk, cases: [] }
    const first = newCases(fresh, book.profiles, customers, TODAY)
    expect(first.length).toBeGreaterThan(0)
    const after = deskReducer(fresh, { do: 'case.add', cases: first })
    expect(newCases(after, book.profiles, customers, TODAY)).toEqual([])
    expect(new Set(after.cases.map((c) => c.id)).size).toBe(first.length)
  })
  it('skips customers who left and rules that are off', () => {
    const none = customers.map((c) => ({ ...c, monthly: 0 }))
    expect(newCases({ ...desk, cases: [] }, book.profiles, none, TODAY)).toEqual([])
    expect(newCases({ ...desk, cases: [], rules: desk.rules.map((r) => ({ ...r, on: false })) }, book.profiles, customers, TODAY)).toEqual([])
  })
  it('names what is wrong in the data', () => {
    const bad = { ...desk, invoices: [{ ...desk.invoices[0], customer: 'Nobody' }], leads: [{ ...lead, ownerId: 'u99' }] }
    const problems = checkData(bad, customers, 'now').results.flatMap((r) => r.problems)
    expect(problems).toHaveLength(2)
  })
})

describe('chat figures', () => {
  it('leaves missed chats out of the waiting time', () => {
    const [a] = desk.chats.filter((c) => c.operatorId)
    const stats = chatStats([{ ...a, open: false, waitSecs: 30, rating: 4 }, { ...a, open: false, operatorId: null, waitSecs: 0, rating: null }])
    expect(stats).toMatchObject({ total: 2, missed: 1, missRate: 0.5, waitSecs: 30, rating: 4 })
    expect(chatStats([])).toMatchObject({ total: 0, missRate: null, waitSecs: null })
  })
  it('groups weeks from Monday and loses nothing', () => {
    const weeks = chatsOver(desk.chats, 'week')
    expect(weeks.reduce((sum, w) => sum + w.total, 0)).toBe(desk.chats.length)
    expect(weeks.every((w) => new Date(`${w.key}T00:00:00Z`).getUTCDay() === 1)).toBe(true)
    expect(byOperator(desk.chats, desk.users).length).toBe(2)
  })
})

describe('changes to the desk', () => {
  it('never edits the old desk', () => {
    const before = JSON.stringify(desk)
    const next = deskReducer(desk, { do: 'lead.edit', id: desk.leads[0].id, change: { stage: 'Lost' } })
    expect(JSON.stringify(desk)).toBe(before)
    expect(next.leads[0].stage).toBe('Lost')
    expect(next.touched).toBe(true)
  })
  it('moves a replied thread to the top and marks it read', () => {
    const id = desk.threads[3].id
    const next = deskReducer(desk, { do: 'thread.reply', id, text: 'Done', at: `${TODAY}T12:00` })
    expect(next.threads[0]).toMatchObject({ id, unread: false })
    expect(next.threads[0].messages.at(-1)).toMatchObject({ from: 'us', by: 'Ira Menon', text: 'Done' })
  })
  it('hands work over when someone leaves, and keeps the person using Accrova', () => {
    const next = deskReducer(desk, { do: 'user.remove', id: 'u2', giveTo: 'u3' })
    expect(next.users.map((u) => u.id)).not.toContain('u2')
    expect([...next.leads, ...next.cases, ...next.tasks].some((r) => r.ownerId === 'u2')).toBe(false)
    expect(deskReducer(desk, { do: 'user.remove', id: 'u1', giveTo: null })).toBe(desk)
  })
  it('will not remove a built-in rule', () => {
    expect(deskReducer(desk, { do: 'rule.remove', id: 'late' }).rules).toHaveLength(desk.rules.length)
  })
  it('works from an empty desk', () => {
    const next = deskReducer(emptyDesk(TODAY), { do: 'task.add', task: { title: 'Call', about: '', dueOn: TODAY, ownerId: null, done: false } })
    expect(next.tasks[0].id).toBe('T-1')
    expect(isOpen(lead)).toBe(true)
  })
})

describe('screens and settings', () => {
  it('every menu item opens its own page', () => {
    for (const { page } of PAGES_IN_NAV) expect(parse(`#/${page}`).page).toBe(page)
    expect(new Set(PAGES_IN_NAV.map((n) => n.page)).size).toBe(PAGES_IN_NAV.length)
  })
  it('converts money both ways and leaves the same currency alone', () => {
    expect(convert(8500, 'INR', 'USD', 85)).toBe(100)
    expect(convert(499, 'INR', 'USD', 85)).toBe(5.87)
    expect(convert(20, 'USD', 'INR', 85)).toBe(1700)
    expect(convert(1499.5, 'INR', 'INR', 85)).toBe(1499.5)
  })
  it('formats only what was chosen', () => {
    expect(wrap('pay today', 4, 9, 'bold')).toBe('pay **today**')
    expect(wrap('one\ntwo', 0, 7, 'list')).toBe('- one\n- two')
    expect(wrap('', 0, 0, 'slant')).toBe('_text_')
  })
  it('compares only when there is enough history', () => {
    const pages = toPages(toEntries(book.changes), TODAY)
    expect(monthsBefore(pages, 9)).toHaveLength(9)
    expect(monthsBefore(pages, 12)).toBeNull()
  })
})

describe('things a review caught', () => {
  const late = desk.invoices.find((i) => i.status === 'open' && i.dueOn < TODAY)
  it('stops calling a payment late once it is paid', () => {
    if (!late) throw new Error('the sample needs a late invoice')
    const days = (d: typeof desk) => liveProfiles(book.profiles, d, TODAY).find((p) => p.customer === late.customer)?.overdueDays
    expect(days(desk)).toBeGreaterThan(0)
    expect(days(deskReducer(desk, { do: 'invoice.edit', ids: [late.id], change: { status: 'paid', paidOn: TODAY } }))).toBe(0)
  })
  it('counts a call as speaking to them, but not a note', () => {
    const who = book.profiles[0].customer
    const spoke = (type: 'Call' | 'Note') => liveProfiles(book.profiles, deskReducer({ ...desk, activities: [] }, { do: 'activity.add', activity: { at: `${TODAY}T10:00`, type, who, text: '' } }), TODAY)[0].lastSpokeOn
    expect(spoke('Call')).toBe(TODAY)
    expect(spoke('Note')).toBe(book.profiles[0].lastSpokeOn)
  })
  it('opens a case for a late invoice even when there are no profiles', () => {
    const own = { ...emptyDesk(TODAY), invoices: [{ ...desk.invoices[0], customer: 'A', status: 'open' as const, dueOn: '2026-12-01', paidOn: null }] }
    const row = { customer: 'A', plan: 'Pro', monthly: 10, since: '2026-01-01', lastChange: '2026-01-01' }
    expect(newCases(own, [], [row], TODAY).map((c) => c.ruleId)).toEqual(['late'])
  })
  it('keeps a missed chat missed, and times a live one', () => {
    const [chat] = desk.chats
    const missed = { ...chat, id: 'x', open: false, operatorId: null }
    const live = { ...chat, id: 'y', open: true, operatorId: null, startedAt: `${TODAY}T10:00` }
    const reply = (id: string) => deskReducer({ ...desk, chats: [missed, live] }, { do: 'chat.reply', id, text: 'Hi', at: `${TODAY}T10:02` }).chats
    expect(chatStats([live]).missed).toBe(0)
    expect(reply('x')[0].operatorId).toBeNull()
    expect(reply('y')[1]).toMatchObject({ operatorId: 'u1', waitSecs: 120 })
  })
  it('times the first reply from when the lead arrived', () => {
    const waiting = { ...desk, leads: [{ ...lead, repliedAfterMins: null }] }
    const at = '2026-12-14T18:05'
    expect(deskReducer(waiting, { do: 'activity.add', activity: { at, type: 'Call', who: lead.company, text: '' } }).leads[0].repliedAfterMins).toBe(5)
    expect(deskReducer(waiting, { do: 'activity.add', activity: { at, type: 'Note', who: lead.company, text: '' } }).leads[0].repliedAfterMins).toBeNull()
  })
  it('scores leads against what this business usually earns', () => {
    const dollars = { ...lead, worth: 47 }
    expect(scoreOf(dollars, TODAY, 60).points).toBe(scoreOf(lead, TODAY, 5000).points)
  })
  it('holds the sample day only after someone has worked in it', () => {
    expect(heldDay('{"touched":true,"day":"2026-12-01"}')).toBe('2026-12-01')
    for (const text of [null, '{', '{"touched":false,"day":"2026-12-01"}', '{"touched":true,"day":"x"}']) expect(heldDay(text)).toBeNull()
  })
})
