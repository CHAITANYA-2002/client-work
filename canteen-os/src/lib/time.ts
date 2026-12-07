// Dates are plain 'YYYY-MM-DD' strings in India time (IST, UTC+5:30). Servers run in UTC.
const IST_OFFSET_MIN = 330

export function istNow(date = new Date()) {
  const ist = new Date(date.getTime() + IST_OFFSET_MIN * 60_000)
  return { day: ist.toISOString().slice(0, 10), minutes: ist.getUTCHours() * 60 + ist.getUTCMinutes(), hour: ist.getUTCHours() }
}

/** The UTC instant for an IST day + minutes after midnight. */
export function istInstant(day: string, minutes: number): Date {
  return new Date(Date.parse(`${day}T00:00:00Z`) + (minutes - IST_OFFSET_MIN) * 60_000)
}

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export function weekday(day: string): number {
  return new Date(`${day}T00:00:00Z`).getUTCDay()
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function shortDate(day: string) {
  const d = new Date(`${day}T00:00:00Z`)
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`
}

export function prettyDate(day: string) {
  const d = new Date(`${day}T00:00:00Z`)
  return `${DAYS[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`
}

export function monthLabel(month: string) {
  const [y, m] = month.split('-').map(Number)
  return `${MONTHS[m - 1]} ${y}`
}

export function dayName(day: string) {
  return DAYS[weekday(day)]
}

/** Clock text in IST for an ISO timestamp. */
export function istClock(iso: string) {
  const ist = new Date(Date.parse(iso) + IST_OFFSET_MIN * 60_000)
  const h24 = ist.getUTCHours()
  const h = h24 % 12 === 0 ? 12 : h24 % 12
  return `${h}:${String(ist.getUTCMinutes()).padStart(2, '0')} ${h24 < 12 ? 'AM' : 'PM'}`
}

export function hourLabel(h: number) {
  const hh = h % 12 === 0 ? 12 : h % 12
  return `${hh}${h < 12 ? 'a' : 'p'}`
}
