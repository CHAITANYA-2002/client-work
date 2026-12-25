import { addDays, addMonths, monthOf } from './dates'
import type { Book, Change, Profile } from './types'

/**
 * A made-up company that sells billing software to shops. Shop names are places and
 * objects joined to a trade, so none of them is meant to be a real business.
 */
const PLACES = [
  'Old Well', 'Blue Gate', 'Seven Steps', 'Lantern Lane', 'Tin Roof', 'Peepal Corner', 'Third Bell',
  'Raintree', 'Brass Lamp', 'Long Verandah', 'Red Shutter', 'Mango Court', 'Stone Arch', 'Kite Terrace',
]
const TRADES = [
  'Stationers', 'Print Works', 'Tiffins', 'Tile House', 'Cycle Store', 'Seed Shop', 'Opticals',
  'Book Depot', 'Sweets', 'Hardware', 'Tailors',
]
const CONTACTS = ['Meera', 'Imran', 'Kavya', 'Joseph', 'Harpreet', 'Nandini', 'Sameer', 'Lakshmi', 'Tenzin', 'Farah']
const CITIES = ['Jaipur', 'Kochi', 'Indore', 'Pune', 'Guwahati', 'Surat', 'Mysuru', 'Lucknow']
const PLANS = [
  { name: 'Counter', price: 1499 },
  { name: 'Shop', price: 3999 },
  { name: 'Chain', price: 11999 },
]
const EXTRA_COUNTER = 499
const MONTHS_BACK = 17
const CUSTOMERS = 84
const FOUNDING = 16

/** mulberry32: a small public-domain generator, so the sample is the same on every visit. */
export function seeded(seed: number): () => number {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
  }
}

export function sampleBook(today: string): Book {
  const random = seeded(1947)
  const between = (low: number, high: number) => low + Math.floor(random() * (high - low + 1))
  const dayIn = (month: string) => `${month}-${String(between(1, 27)).padStart(2, '0')}`
  const start = addMonths(monthOf(today), -MONTHS_BACK)
  const changes: Change[] = []
  const profiles: Profile[] = []

  for (let i = 0; i < CUSTOMERS; i += 1) {
    const customer = `${PLACES[i % PLACES.length]} ${TRADES[(i * 5 + Math.floor(i / PLACES.length)) % TRADES.length]}`
    const joinsAt = i < FOUNDING ? 0 : 1 + Math.floor(((i - FOUNDING) * MONTHS_BACK) / (CUSTOMERS - FOUNDING))
    let tier = random() < 0.52 ? 0 : random() < 0.78 ? 1 : 2
    let counters = between(0, 3)
    let paying = true
    const write = (month: string) =>
      changes.push({
        date: dayIn(month),
        customer,
        plan: PLANS[tier].name,
        monthly: paying ? PLANS[tier].price + counters * EXTRA_COUNTER : 0,
      })

    write(addMonths(start, joinsAt))
    for (let m = joinsAt + 1; m <= MONTHS_BACK; m += 1) {
      const roll = random()
      const month = addMonths(start, m)
      if (!paying) {
        if (roll < 0.05) {
          paying = true
          write(month)
        }
      } else if (roll < 0.022) {
        paying = false
        write(month)
      } else if (roll < 0.05 && counters > 0) {
        counters -= 1
        write(month)
      } else if (roll < 0.12) {
        counters += between(1, 2)
        write(month)
      } else if (roll < 0.14 && tier < 2) {
        tier += 1
        write(month)
      }
    }

    profiles.push({
      customer,
      contact: CONTACTS[between(0, CONTACTS.length - 1)],
      city: CITIES[between(0, CITIES.length - 1)],
      renewsOn: addDays(today, between(3, 330)),
      usageChange: random() < 0.25 ? -between(20, 65) : between(-12, 24),
      lastSpokeOn: addDays(today, -between(2, 80)),
      overdueDays: random() < 0.14 ? between(3, 28) : 0,
    })
  }

  return {
    source: 'sample',
    currency: 'INR',
    changes: changes.filter((change) => change.date <= today),
    profiles,
  }
}
