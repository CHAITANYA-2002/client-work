import { isDate } from '../lib/dates'

export const DESK_KEY = 'accrova.desk.v1'

/** Browsers can block storage, and then every call throws. */
function quietly<T>(run: () => T, otherwise: T): T {
  try {
    return run()
  } catch {
    return otherwise
  }
}

export const readDesk = (source: string): string | null => quietly(() => localStorage.getItem(`${DESK_KEY}.${source}`), null)
export const writeDesk = (source: string, text: string): boolean => quietly(() => { localStorage.setItem(`${DESK_KEY}.${source}`, text); return true }, false)
export const dropDesk = (source: string): void => quietly(() => localStorage.removeItem(`${DESK_KEY}.${source}`), undefined)

/** Clears everything this app keeps, for when the saved data is damaged. */
export function forgetAll(): void {
  quietly(() => {
    for (const key of Object.keys(localStorage)) if (key.startsWith('accrova.')) localStorage.removeItem(key)
  }, undefined)
}

/**
 * The sample is made around one day. Once someone has worked in it, that day stays, so the
 * invoices, renewals and follow-ups they changed keep fitting together. Reset moves it on.
 */
export function heldDay(text: string | null): string | null {
  return quietly(() => {
    const desk = JSON.parse(text ?? 'null') as { touched?: unknown; day?: unknown } | null
    return desk?.touched === true && typeof desk.day === 'string' && isDate(desk.day) ? desk.day : null
  }, null)
}
