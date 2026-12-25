import { daysBetween } from './dates'
import type { Profile } from './types'

export interface Reason {
  text: string
  weight: number
}

export interface DueRow {
  profile: Profile
  monthly: number
  daysLeft: number
  reasons: Reason[]
  worry: 'call today' | 'keep an eye' | 'steady'
}

export const DUE_WINDOW = 60

/** Every reason is a plain fact about the customer, so the list can be argued with. */
export function reasonsFor(profile: Profile, today: string): Reason[] {
  const quietDays = daysBetween(profile.lastSpokeOn, today)
  const reasons: (Reason | null)[] = [
    profile.overdueDays > 0
      ? { text: `Payment ${profile.overdueDays} days late`, weight: profile.overdueDays > 14 ? 3 : 2 }
      : null,
    profile.usageChange <= -20
      ? { text: `Usage down ${Math.abs(profile.usageChange)}%`, weight: profile.usageChange <= -40 ? 3 : 2 }
      : null,
    quietDays > 45 ? { text: `Nobody has spoken to them in ${quietDays} days`, weight: 1 } : null,
  ]
  return reasons.filter((reason): reason is Reason => reason !== null)
}

function worryOf(reasons: Reason[]): DueRow['worry'] {
  const weight = reasons.reduce((sum, reason) => sum + reason.weight, 0)
  if (weight >= 3) return 'call today'
  return weight > 0 ? 'keep an eye' : 'steady'
}

const ORDER: Record<DueRow['worry'], number> = { 'call today': 0, 'keep an eye': 1, steady: 2 }

/** Paying customers renewing inside the window, most worrying first, then the biggest money. */
export function toDue(profiles: Profile[], monthlyOf: Map<string, number>, today: string): DueRow[] {
  return profiles
    .map((profile) => {
      const reasons = reasonsFor(profile, today)
      return {
        profile,
        monthly: monthlyOf.get(profile.customer) ?? 0,
        daysLeft: daysBetween(today, profile.renewsOn),
        reasons,
        worry: worryOf(reasons),
      }
    })
    .filter((row) => row.monthly > 0 && row.daysLeft >= 0 && row.daysLeft <= DUE_WINDOW)
    .sort((a, b) => ORDER[a.worry] - ORDER[b.worry] || b.monthly - a.monthly)
}
