import { addDays, daysBetween } from '../lib/dates'
import type { Lead, Pipe } from './types'

export interface PipeInfo {
  id: Pipe
  label: string
  stages: string[]
  won: string
  lost: string
}

export const PIPES: PipeInfo[] = [
  { id: 'enquiry', label: 'Enquiries', stages: ['New', 'Contacted', 'Demo booked', 'Offer sent', 'Won', 'Lost'], won: 'Won', lost: 'Lost' },
  { id: 'signup', label: 'Sign-ups', stages: ['New', 'Verified', 'Set up', 'Paying', 'Dropped'], won: 'Paying', lost: 'Dropped' },
  { id: 'trial', label: 'Trials', stages: ['Started', 'Using it', 'Ready to buy', 'Converted', 'Ended'], won: 'Converted', lost: 'Ended' },
  { id: 'winback', label: 'Win-back', stages: ['Left', 'Contacted', 'Offer sent', 'Came back', 'Not now'], won: 'Came back', lost: 'Not now' },
]

export const TRIAL_STEPS = ['Added products', 'Printed a bill', 'Added staff', 'Connected UPI']

export const pipeInfo = (pipe: Pipe): PipeInfo => PIPES.find((p) => p.id === pipe) ?? PIPES[0]

export function isOpen(lead: Lead): boolean {
  const info = pipeInfo(lead.pipe)
  return lead.stage !== info.won && lead.stage !== info.lost
}

export function trialDay(lead: Lead, today: string): number | null {
  return lead.trial ? Math.max(1, daysBetween(lead.trial.startedOn, today) + 1) : null
}

export function trialEnds(lead: Lead): string | null {
  return lead.trial ? addDays(lead.trial.startedOn, lead.trial.days) : null
}

export interface Score {
  points: number
  heat: 'Hot' | 'Warm' | 'Cold'
  why: string[]
}

/** Adds up plain facts, so anyone can see why a lead is hot. `typical` is what a customer usually pays. */
export function scoreOf(lead: Lead, today: string, typical: number): Score {
  const age = daysBetween(lead.createdOn, today)
  const stage = pipeInfo(lead.pipe).stages.indexOf(lead.stage)
  const parts: [number, string][] = [
    [Math.min(3, stage) * 14, `Reached “${lead.stage}”`],
    [lead.worth >= typical * 2 ? 20 : lead.worth >= typical * 0.6 ? 12 : 4, `Interested in ${lead.plan}`],
    [age <= 3 ? 20 : age <= 10 ? 10 : 0, age <= 3 ? 'Arrived in the last 3 days' : 'Arrived in the last 10 days'],
    [lead.repliedAfterMins !== null && lead.repliedAfterMins <= 60 ? 10 : 0, 'Got a reply within an hour'],
    [lead.trial ? lead.trial.steps * 8 : 0, `Finished ${lead.trial?.steps} of ${TRIAL_STEPS.length} setup steps`],
  ]
  const points = Math.min(100, parts.reduce((sum, [value]) => sum + value, 0))
  return { points, heat: points >= 60 ? 'Hot' : points >= 35 ? 'Warm' : 'Cold', why: parts.filter(([value]) => value > 0).map(([, text]) => text) }
}

const days = (count: number): string => `${count} day${count === 1 ? '' : 's'}`

/** The next thing to do, from fixed rules rather than a guess. */
export function nextStep(lead: Lead, today: string): string {
  if (!isOpen(lead)) return 'Nothing to do'
  if (lead.ownerId === null) return 'Give this lead an owner'
  if (lead.repliedAfterMins === null) return 'Send the first reply'
  if (lead.nextOn !== null && lead.nextOn < today) return `Follow-up is ${days(daysBetween(lead.nextOn, today))} late`
  const ends = trialEnds(lead)
  if (ends !== null && lead.trial) {
    if (ends < today) return 'The trial is over. Ask for a decision'
    if (lead.trial.steps < 2) return `Help them with “${TRIAL_STEPS[lead.trial.steps]}”`
    if (daysBetween(today, ends) <= 3) return ends === today ? 'Trial ends today. Send the price' : `Trial ends in ${days(daysBetween(today, ends))}. Send the price`
    return 'Check how the trial is going'
  }
  if (lead.stage === 'Demo booked') return 'Prepare the demo'
  if (lead.stage === 'Offer sent') return 'Ask what they think of the offer'
  return lead.nextOn === null ? 'Set a follow-up date' : 'Follow up on the date set'
}

export interface PipeSummary {
  open: number
  worth: number
  won: number
  lost: number
  winRate: number | null
  late: number
  unanswered: number
  noOwner: number
  replyMins: number | null
}

export function summarise(leads: Lead[], today: string): PipeSummary {
  const open = leads.filter(isOpen)
  const won = leads.filter((l) => l.stage === pipeInfo(l.pipe).won).length
  const lost = leads.filter((l) => l.stage === pipeInfo(l.pipe).lost).length
  const replies = leads.map((l) => l.repliedAfterMins).filter((m): m is number => m !== null).sort((a, b) => a - b)
  return {
    open: open.length,
    worth: open.reduce((sum, l) => sum + l.worth, 0),
    won,
    lost,
    winRate: won + lost > 0 ? won / (won + lost) : null,
    late: open.filter((l) => l.nextOn !== null && l.nextOn < today).length,
    unanswered: open.filter((l) => l.repliedAfterMins === null).length,
    noOwner: open.filter((l) => l.ownerId === null).length,
    replyMins: replies.length > 0 ? replies[Math.floor(replies.length / 2)] : null,
  }
}
