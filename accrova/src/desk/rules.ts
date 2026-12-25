import type { CustomerRow } from '../lib/book'
import { daysBetween } from '../lib/dates'
import type { Profile } from '../lib/types'
import { invoiceTotal, isOverdue } from './money'
import type { Case, CheckRun, Desk, Fact, Rule } from './types'

export const FACTS: Record<Fact, { label: string; unit: string; below?: boolean }> = {
  overdueDays: { label: 'Payment is late by', unit: 'days or more' },
  usageDrop: { label: 'Usage fell by', unit: '% or more' },
  quietDays: { label: 'Nobody has spoken to them for', unit: 'days or more' },
  renewsIn: { label: 'Renewal is within', unit: 'days', below: true },
  missedChats: { label: 'Missed chats this month reach', unit: 'or more' },
}

export const FIRST_RULES: Rule[] = [
  { id: 'late', name: 'Payment is late', fact: 'overdueDays', limit: 5, severity: 'high', outcomes: ['Paid', 'New date agreed', 'Leaving'], on: true, builtIn: true },
  { id: 'usage', name: 'Usage has dropped', fact: 'usageDrop', limit: 35, severity: 'high', outcomes: ['Problem fixed', 'Training given', 'Leaving'], on: true, builtIn: true },
  { id: 'quiet', name: 'Nobody has called', fact: 'quietDays', limit: 60, severity: 'low', outcomes: ['Spoke to them', 'No answer'], on: true, builtIn: true },
  { id: 'renewal', name: 'Renewal is close', fact: 'renewsIn', limit: 14, severity: 'medium', outcomes: ['Will renew', 'Changed plan', 'Leaving'], on: true, builtIn: true },
  { id: 'chat', name: 'Missed their chat', fact: 'missedChats', limit: 1, severity: 'medium', outcomes: ['Replied', 'No answer'], on: true, builtIn: true },
]

const daysLate = (customer: string, desk: Desk, today: string): number =>
  Math.max(0, ...desk.invoices.filter((i) => i.customer === customer && isOverdue(i, today)).map((i) => daysBetween(i.dueOn, today)))

/** Brings profiles up to date with the desk: what is still unpaid, and who was spoken to since. */
export function liveProfiles(profiles: Profile[], desk: Desk, today: string): Profile[] {
  const spoke = new Map<string, string>()
  for (const a of desk.activities) {
    const day = a.at.slice(0, 10)
    if (a.type !== 'Note' && day > (spoke.get(a.who) ?? '')) spoke.set(a.who, day)
  }
  return profiles.map((p) => {
    const last = spoke.get(p.customer) ?? ''
    return { ...p, overdueDays: daysLate(p.customer, desk, today), lastSpokeOn: last > p.lastSpokeOn ? last : p.lastSpokeOn }
  })
}

/** Null means it cannot be known, as an imported book has no usage, contacts or renewal dates. */
function valueOf(fact: Fact, customer: string, profile: Profile | undefined, desk: Desk, today: string): number | null {
  if (fact === 'overdueDays') return daysLate(customer, desk, today)
  if (fact === 'missedChats') {
    return desk.chats.filter((c) => c.who === customer && !c.open && c.operatorId === null && c.startedAt.slice(0, 7) === today.slice(0, 7)).length
  }
  if (!profile) return null
  if (fact === 'usageDrop') return -profile.usageChange
  if (fact === 'quietDays') return daysBetween(profile.lastSpokeOn, today)
  if (fact === 'renewsIn') {
    const days = daysBetween(today, profile.renewsOn)
    return days < 0 ? null : days
  }
  return null
}

function hits(rule: Rule, customer: string, profile: Profile | undefined, desk: Desk, today: string): boolean {
  const value = valueOf(rule.fact, customer, profile, desk, today)
  if (value === null) return false
  return FACTS[rule.fact].below ? value <= rule.limit : value >= rule.limit
}

/** Cases that should be opened now. One open case per customer and rule, so running twice adds nothing. */
export function newCases(desk: Desk, profiles: Profile[], customers: CustomerRow[], today: string): Omit<Case, 'id'>[] {
  const paying = customers.filter((c) => c.monthly > 0).map((c) => c.customer)
  const known = new Map(profiles.map((p) => [p.customer, p]))
  const open = new Set(desk.cases.filter((c) => c.outcome === null).map((c) => `${c.customer}|${c.ruleId}`))
  return desk.rules.filter((rule) => rule.on).flatMap((rule) =>
    paying
      .filter((name) => !open.has(`${name}|${rule.id}`) && hits(rule, name, known.get(name), desk, today))
      .map((name) => ({ customer: name, title: rule.name, severity: rule.severity, ruleId: rule.id, openedOn: today, ownerId: null, nextOn: today, outcome: null })),
  )
}

/** Compares the parts of the data with each other and names every row that does not fit. */
export function checkData(desk: Desk, customers: CustomerRow[], at: string): CheckRun {
  const known = new Set(customers.map((c) => c.customer))
  const team = new Set(desk.users.map((u) => u.id))
  const seen = new Set<string>()
  const twice = desk.invoices.filter((i) => {
    const key = `${i.customer}|${i.issuedOn}|${invoiceTotal(i)}`
    if (seen.has(key)) return true
    seen.add(key)
    return false
  })
  const owned = [...desk.leads, ...desk.cases, ...desk.tasks]
  return {
    at,
    results: [
      { name: 'Every invoice belongs to a customer', checked: desk.invoices.length, problems: desk.invoices.filter((i) => !known.has(i.customer)).map((i) => `${i.id} is for ${i.customer}, who is not a customer`) },
      { name: 'No invoice was made twice', checked: desk.invoices.length, problems: twice.map((i) => `${i.id} repeats another invoice for ${i.customer}`) },
      { name: 'Paid invoices have a payment date', checked: desk.invoices.filter((i) => i.status === 'paid').length, problems: desk.invoices.filter((i) => i.status === 'paid' && !i.paidOn).map((i) => `${i.id} has no payment date`) },
      { name: 'Every owner is on the team', checked: owned.length, problems: owned.filter((o) => o.ownerId !== null && !team.has(o.ownerId)).map((o) => `${o.id} belongs to someone who has left`) },
    ],
  }
}
