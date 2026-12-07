export type ShiftKey = 'breakfast' | 'lunch' | 'snacks' | 'dinner' | 'night'

// A 24x7 office: the menu follows the shift. Minutes after midnight, IST.
export const SHIFTS: { key: ShiftKey; label: string; from: number; to: number; hours: string }[] = [
  { key: 'breakfast', label: 'Breakfast', from: 7 * 60, to: 11 * 60, hours: '7–11 AM' },
  { key: 'lunch', label: 'Lunch', from: 11 * 60, to: 16 * 60, hours: '11 AM–4 PM' },
  { key: 'snacks', label: 'Evening snacks', from: 16 * 60, to: 19 * 60, hours: '4–7 PM' },
  { key: 'dinner', label: 'Dinner', from: 19 * 60, to: 23 * 60 + 30, hours: '7–11:30 PM' },
  { key: 'night', label: 'Night shift', from: 23 * 60 + 30, to: 7 * 60, hours: '11:30 PM–7 AM' },
]

export function shiftAt(minutes: number): (typeof SHIFTS)[number] {
  return SHIFTS.find((s) => (s.from < s.to ? minutes >= s.from && minutes < s.to : minutes >= s.from || minutes < s.to)) ?? SHIFTS[4]
}

export const STATIONS: { key: string; label: string }[] = [
  { key: 'hot', label: 'Hot kitchen' },
  { key: 'tandoor', label: 'Tandoor' },
  { key: 'south', label: 'South Indian' },
  { key: 'chinese', label: 'Chinese' },
  { key: 'snacks', label: 'Snacks & grill' },
  { key: 'drinks', label: 'Beverages' },
]

export const PAYMENT_MODES: { key: string; label: string }[] = [
  { key: 'upi', label: 'UPI' },
  { key: 'cash', label: 'Cash' },
  { key: 'card', label: 'Card' },
  { key: 'wallet', label: 'Wallet' },
  { key: 'counter', label: 'Pay at counter' },
]

export const DEPTS = ['Voice Ops', 'Non-Voice Ops', 'Quality', 'Training', 'WFM', 'HR', 'IT', 'Finance', 'Admin & Facilities', 'Leadership']

export const DISH_TAGS = [
  { key: 'chef', label: "Chef's special", short: 'Chef special' },
  { key: 'spicy', label: 'Spicy', short: 'Spicy' },
  { key: 'healthy', label: 'Healthy pick', short: 'Healthy' },
  { key: 'new', label: 'New on menu', short: 'New' },
] as const
