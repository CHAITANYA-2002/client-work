import { describe, expect, it } from 'vitest'
import { toBatches, toCustomers, toEntries, toPages } from '../src/lib/book'
import { readCsv, splitCsv, writeCsv } from '../src/lib/csv'
import { addDays, addMonths, daysBetween, isDate, monthsBetween, todayIso } from '../src/lib/dates'
import { reasonsFor, toDue } from '../src/lib/due'
import { sampleBook } from '../src/lib/sample'
import type { Change, Profile } from '../src/lib/types'
import { churnOf, retentionAt, toKpis, toPlans, toSteps } from '../src/lib/metrics'
import { findCommands } from '../src/lib/search'
import { NOTHING, notesFor, parseSaved, withOwn } from '../src/lib/saved'
import { href, parse } from '../src/route'
import { ticksFor } from '../src/ui/charts'
import { lookAhead, paceOf } from '../src/lib/whatif'

const TODAY = '2026-12-25'
const change = (date: string, customer: string, monthly: number, plan = 'Shop'): Change => ({
  date,
  customer,
  plan,
  monthly,
})
const STORY = [
  change('2026-01-05', 'A', 100),
  change('2026-01-20', 'B', 50),
  change('2026-02-10', 'A', 150),
  change('2026-04-01', 'B', 0),
  change('2026-05-01', 'B', 40),
  change('2026-05-09', 'A', 120),
]

describe('dates', () => {
  it('crosses year ends', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01')
    expect(addMonths('2026-01', -1)).toBe('2025-12')
    expect(monthsBetween('2025-11', '2026-02')).toBe(3)
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(daysBetween('2026-12-25', '2027-01-01')).toBe(7)
  })
  it('refuses days that do not exist', () => {
    expect(isDate('2026-02-30')).toBe(false)
    expect(isDate('2028-02-29')).toBe(true)
    expect(isDate('30/04/2026')).toBe(false)
    expect(isDate('0026-01-05')).toBe(false)
  })
  it('uses the local day', () => {
    expect(todayIso(new Date(2026, 0, 3, 0, 30))).toBe('2026-01-03')
  })
})

describe('movements', () => {
  it('names each entry and keeps a running balance', () => {
    const entries = toEntries(STORY)
    expect(entries.map((e) => e.kind)).toEqual(['joined', 'joined', 'upgraded', 'left', 'returned', 'downgraded'])
    expect(entries.map((e) => e.balance)).toEqual([100, 150, 200, 150, 190, 160])
  })
  it('sorts by date and skips lines that move no money', () => {
    const entries = toEntries([change('2026-02-01', 'A', 100, 'Chain'), change('2026-01-01', 'A', 100)])
    expect(entries).toHaveLength(1)
    expect(entries[0].date).toBe('2026-01-01')
  })
  it('ignores a customer who starts at zero', () => {
    expect(toEntries([change('2026-01-01', 'A', 0)])).toEqual([])
  })
  it('gives quiet months their own page and carries the balance', () => {
    const pages = toPages(toEntries(STORY), '2026-06-15')
    expect(pages.map((p) => p.month)).toEqual(['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06'])
    expect(pages[2]).toMatchObject({ opening: 200, closing: 200, customers: 2, entries: [] })
    expect(pages[3]).toMatchObject({ closing: 150, customers: 1 })
    expect(pages[5]).toMatchObject({ closing: 160, customers: 2 })
  })
  it('keeps paise exact', () => {
    const entries = toEntries([change('2026-01-01', 'A', 0.1), change('2026-01-02', 'B', 0.2), change('2026-01-03', 'B', 0)])
    expect(entries.map((e) => e.balance)).toEqual([0.1, 0.3, 0.1])
  })
  it('shows the new plan after a swap at the same price', () => {
    const changes = [change('2026-01-01', 'A', 100), change('2026-02-01', 'A', 100, 'Chain')]
    expect(toCustomers(toEntries(changes), changes)[0].plan).toBe('Chain')
  })
  it('has no pages without entries', () => {
    expect(toPages([], TODAY)).toEqual([])
  })
  it('knows where each customer stands', () => {
    expect(toCustomers(toEntries(STORY), STORY)).toContainEqual({
      customer: 'A', plan: 'Shop', monthly: 120, since: '2026-01-05', lastChange: '2026-05-09',
    })
  })
})

describe('who stayed', () => {
  it('counts people still paying and waits until the checkpoint month is over', () => {
    const [batch] = toBatches(toEntries(STORY), '2026-10-02')
    expect(batch).toEqual({ quarter: '2026-Q1', joined: 2, stayed: [0.5, 1, null, null] })
  })
})

describe('renewals', () => {
  const profile: Profile = {
    customer: 'A', contact: 'Meera', city: 'Pune', renewsOn: '2027-01-10',
    usageChange: 5, lastSpokeOn: '2026-12-20', overdueDays: 0,
  }
  it('has no reasons for a steady customer', () => {
    expect(reasonsFor(profile, TODAY)).toEqual([])
  })
  it('lists each reason and puts the worst first', () => {
    const late = { ...profile, customer: 'B', overdueDays: 20 }
    const quiet = { ...profile, customer: 'C', lastSpokeOn: '2026-10-01' }
    const rows = toDue([profile, quiet, late], new Map([['A', 900], ['B', 10], ['C', 10]]), TODAY)
    expect(rows.map((r) => [r.profile.customer, r.worry])).toEqual([
      ['B', 'call today'], ['C', 'keep an eye'], ['A', 'steady'],
    ])
  })
  it('leaves out people who left, are past due, or renew much later', () => {
    const far = { ...profile, customer: 'F', renewsOn: '2027-06-01' }
    const past = { ...profile, customer: 'P', renewsOn: '2026-12-01' }
    expect(toDue([profile, far, past], new Map([['A', 0], ['F', 5], ['P', 5]]), TODAY)).toEqual([])
  })
})

describe('what if', () => {
  it('leaves the running month out of the pace', () => {
    const pages = toPages(toEntries([...STORY, change('2026-06-02', 'C', 9999)]), '2026-06-15')
    expect(paceOf(pages, '2026-06-15').fresh).toBe(10)
  })
  it('rolls the balance forward', () => {
    const rows = lookAhead(1000, '2026-12', { fresh: 100, lossRate: 0.1, growthRate: 0 }, 2)
    expect(rows).toEqual([{ month: '2027-01', balance: 1000 }, { month: '2027-02', balance: 1000 }])
  })
  it('holds a wild young book to a sane rate', () => {
    const changes = [change('2026-07-01', 'A', 1499), change('2026-10-01', 'A', 11999)]
    const pace = paceOf(toPages(toEntries(changes), TODAY), TODAY)
    expect(pace).toMatchObject({ growthRate: 0.15, held: true })
  })
  it('copes with an empty book', () => {
    expect(paceOf([], TODAY)).toEqual({ fresh: 0, lossRate: 0, growthRate: 0, held: false })
  })
})

describe('csv', () => {
  it('reads quotes, commas, rupee signs and Windows line ends', () => {
    const { changes, errors } = readCsv('\uFEFFDate,Customer,Plan,Monthly\r\n2026-04-30,"Tin Roof, ""Main""",Shop,"₹1,499.50"\r\n', TODAY)
    expect(errors).toEqual([])
    expect(changes).toEqual([change('2026-04-30', 'Tin Roof, "Main"', 1499.5)])
  })
  it('names every bad row and imports nothing', () => {
    const { changes, errors } = readCsv('date,customer,plan,monthly\n2026-01-01,A,Shop,10\n2026-02-30,A,Shop,10\n2026-01-01,,Shop,10\n2026-01-01,B,Shop,-5', TODAY)
    expect(changes).toEqual([])
    expect(errors.map((e) => e.slice(0, 5))).toEqual(['Row 3', 'Row 4', 'Row 5'])
  })
  it('refuses rows dated ahead of today', () => {
    expect(readCsv('date,customer,plan,monthly\n2026-12-26,A,Shop,10', TODAY).errors[0]).toContain('has not happened yet')
  })
  it('explains a missing column and an empty file', () => {
    expect(readCsv('date,customer\n', TODAY).errors[0]).toContain('plan, monthly')
    expect(readCsv('date,customer,plan,monthly\n', TODAY).errors[0]).toContain('no rows')
  })
  it('stops formulas in exported names', () => {
    const { rows: [, line] } = splitCsv(writeCsv(toEntries([change('2026-01-01', '=HYPERLINK("x")', 10)])))
    expect(line[1]).toBe('\'=HYPERLINK("x")')
  })
})

describe('csv mistakes that must not import quietly', () => {
  const read = (rows: string, head = 'date,customer,plan,monthly') => readCsv(`${head}\n${rows}`, TODAY)
  it('spots an amount split by its own comma', () => {
    expect(read('2026-01-05,A,Shop,1,499').errors[0]).toContain('more cells than columns')
  })
  it('keeps an inch mark as text and still reads the next row', () => {
    const { changes } = read('2026-01-05,A,Shop,100,wants 12" screen\n2026-01-06,B,Shop,50,', 'date,customer,plan,monthly,notes')
    expect(changes.map((c) => c.customer)).toEqual(['A', 'B'])
  })
  it('refuses a quote that never closes', () => {
    expect(read('2026-01-05,"A,Shop,100\n2026-01-06,B,Shop,50').errors[0]).toContain('never closed')
  })
  it('accepts thousands and lakhs but not a decimal comma', () => {
    const amount = (text: string) => read(`2026-01-05,A,Shop,"${text}"`).changes[0]?.monthly
    expect(['1,499', '14,99,000', '1,499,000.50', '1499'].map(amount)).toEqual([1499, 1499000, 1499000.5, 1499])
    expect(['1499,50', '1,49', ',499'].map(amount)).toEqual([undefined, undefined, undefined])
  })
  it('refuses two rows for one customer on one day', () => {
    expect(read('2026-01-05,A,Chain,11999\n2026-01-05,A,Shop,0').errors[0]).toContain('already has a row')
  })
  it('refuses someone leaving who never paid', () => {
    expect(read('2026-01-05,Tin Roof,Shop,100\n2026-02-05,tin roof,Shop,0').errors[0]).toContain('Row 3: tin roof')
  })
  it('reads a newest-first file', () => {
    expect(read('2026-03-01,A,Shop,0\n2026-01-05,A,Shop,100').errors).toEqual([])
  })
})

describe('saved book', () => {
  const note = { at: '2026-12-01', outcome: 'spoke' as const, text: '' }
  it('refuses damaged storage', () => {
    for (const text of [null, '{', '[]', '{"own":null}', '{"own":null,"notes":{"A":[null]}}', '{"own":{"currency":"INR","changes":[{}]},"notes":{}}']) {
      expect(parseSaved(text)).toEqual(NOTHING)
    }
    const good = { own: { currency: 'INR' as const, changes: STORY }, notes: { A: [note] } }
    expect(parseSaved(JSON.stringify(good))).toEqual(good)
  })
  it('keeps notes when a book is updated, but not from the sample', () => {
    const own = { own: { currency: 'INR' as const, changes: STORY }, notes: { A: [note], Gone: [note] } }
    expect(withOwn(own, STORY, 'INR').notes).toEqual({ A: [note] })
    expect(withOwn({ own: null, notes: { A: [note] } }, STORY, 'INR').notes).toEqual({})
  })
  it('treats a customer called constructor like any other', () => {
    expect(notesFor({}, 'constructor')).toEqual([])
  })
})

describe('addresses', () => {
  it('goes there and back, and survives nonsense', () => {
    expect(parse(href('customers', 'A/B & 50%'))).toEqual({ page: 'customers', item: 'A/B & 50%' })
    expect(parse('#/nowhere')).toEqual({ page: 'overview', item: null })
    expect(parse('#/customers/%E0%A4%A')).toEqual({ page: 'customers', item: null })
  })
})

describe('sample', () => {
  const book = sampleBook(TODAY)
  const entries = toEntries(book.changes)
  it('is the same every time and never dated ahead', () => {
    expect(sampleBook(TODAY)).toEqual(book)
    expect(book.changes.every((c) => c.date <= TODAY)).toBe(true)
  })
  it('gives every shop its own name and one profile', () => {
    expect(new Set(book.profiles.map((p) => p.customer)).size).toBe(book.profiles.length)
  })
  it('adds up: the last page equals what customers pay today', () => {
    const paid = toCustomers(entries, book.changes).reduce((sum, row) => sum + row.monthly, 0)
    expect(toPages(entries, TODAY).at(-1)?.closing).toBe(paid)
    expect(paid).toBeGreaterThan(0)
  })
  it('works on the first day of a month', () => {
    expect(toPages(toEntries(sampleBook('2027-01-01').changes), '2027-01-01').at(-1)?.month).toBe('2027-01')
  })
})

describe('key figures', () => {
  const pages = toPages(toEntries(STORY), '2026-06-15')
  it('works out what a month lost', () => {
    expect(churnOf(pages[3])).toBe(0.25)
    expect(churnOf(pages[0])).toBeNull()
  })
  it('compares today with last month, and rates with finished months only', () => {
    const kpis = toKpis(toEntries(STORY), pages, '2026-06-15')
    expect(kpis[0]).toMatchObject({ key: 'mrr', value: 160, before: 160 })
    expect(kpis[3]).toMatchObject({ key: 'churn', value: 0.2, before: 0.25 })
    expect(kpis[4].value).toBeNull()
  })
  it('keeps new customers out of retention', () => {
    const entries = toEntries([change('2025-01-05', 'A', 100), change('2025-01-05', 'B', 100), change('2025-08-01', 'B', 0), change('2025-09-01', 'A', 150), change('2025-10-01', 'New', 900)])
    expect(retentionAt(entries, '2026-01')).toBe(0.75)
    expect(retentionAt(entries, '2025-06')).toBeNull()
  })
  it('splits revenue by plan and it adds up', () => {
    const book = sampleBook(TODAY)
    const plans = toPlans(toEntries(book.changes), book.changes)
    expect(plans.reduce((sum, plan) => sum + plan.share, 0)).toBeCloseTo(1)
    expect(plans.reduce((sum, plan) => sum + plan.monthly, 0)).toBe(toPages(toEntries(book.changes), TODAY).at(-1)?.closing)
  })
  it('has no plans or figures without data', () => {
    expect(toPlans([], [])).toEqual([])
    expect(toKpis([], [], TODAY).every((kpi) => kpi.value === null)).toBe(true)
  })
  it('walks the movement bars from opening to closing', () => {
    const page = pages[4]
    const steps = toSteps(page, { joined: 'Joined', returned: 'Came back', upgraded: 'Paid more', downgraded: 'Paid less', left: 'Left' }, 'Closing')
    expect(steps.map((s) => [s.label, s.from, s.to, s.kind])).toEqual([
      ['Opening', 0, 150, 'total'], ['Came back', 150, 190, 'up'], ['Paid less', 190, 160, 'down'], ['Closing', 0, 160, 'total'],
    ])
  })
  it('uses round numbers on the axis', () => {
    expect(ticksFor(361805)).toEqual([0, 100000, 200000, 300000, 400000])
    expect(ticksFor(0)).toEqual([0])
  })
})

describe('quick search', () => {
  const command = (label: string, hint = '') => ({ id: label, label, hint, run: () => undefined })
  const all = [command('Overview'), command('Tin Roof Sweets', 'Shop'), command('Red Tin Hardware', 'Chain')]
  it('puts names that start with the text first and needs every word', () => {
    expect(findCommands(all, 'tin').map((c) => c.label)).toEqual(['Tin Roof Sweets', 'Red Tin Hardware'])
    expect(findCommands(all, 'chain tin').map((c) => c.label)).toEqual(['Red Tin Hardware'])
    expect(findCommands(all, 'zzz')).toEqual([])
    expect(findCommands(all, '')).toHaveLength(3)
  })
})
