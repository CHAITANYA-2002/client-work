import { dayName } from '../lib/dates'
import { DUE_WINDOW, toDue } from '../lib/due'
import { OUTCOME_LABEL } from '../lib/format'
import { notesFor } from '../lib/saved'
import { href } from '../route'
import { useBook } from '../store'
import { useDesk } from '../desk/store'
import { useMoney } from '../ui/settings'

export function Renewals() {
  const { book, customers, notes, today } = useBook()
  const { money } = useMoney()
  const { profiles } = useDesk()
  const rows = toDue(profiles, new Map(customers.map((c) => [c.customer, c.monthly])), today)
  const urgent = rows.filter((row) => row.worry === 'call today')

  if (book.source === 'own') {
    return (
      <>
        <h1>Renewals</h1>
        <p className="lead">
          Your CSV has no renewal dates, so there is nothing to list here. The sample data shows how this page works.{' '}
          <a href={href('import')}>Go back to the sample</a>
        </p>
      </>
    )
  }

  return (
    <>
      <h1>Renewals</h1>
      <p className="lead">
        {rows.length === 1 ? '1 customer renews' : `${rows.length} customers renew`} in the next {DUE_WINDOW} days.{' '}
        {urgent.length > 0
          ? `Call ${urgent.length} of them today: ${money(urgent.reduce((s, r) => s + r.monthly, 0))} a month depends on it.`
          : 'None of them needs a call today.'}
      </p>
      <ol className="due">
        {rows.map((row) => {
          const last = notesFor(notes, row.profile.customer)[0]
          return (
            <li key={row.profile.customer}>
              <div>
                <h2><a href={href('customers', row.profile.customer)}>{row.profile.customer}</a></h2>
                <p>
                  {row.profile.contact}, {row.profile.city}. Renews {dayName(row.profile.renewsOn)},{' '}
                  {row.daysLeft === 0 ? 'today' : `in ${row.daysLeft} day${row.daysLeft === 1 ? '' : 's'}`}.
                </p>
                <p>{row.reasons.length > 0 ? `${row.reasons.map((r) => r.text).join('. ')}.` : 'Nothing looks wrong.'}</p>
                {last && <p className="logged">{OUTCOME_LABEL[last.outcome]}, {dayName(last.at)}</p>}
              </div>
              <div className="due-side">
                <b>{money(row.monthly)}</b>
                <span className={`stamp ${row.worry.replace(/ /g, '-')}`}>{row.worry}</span>
              </div>
            </li>
          )
        })}
      </ol>
    </>
  )
}
