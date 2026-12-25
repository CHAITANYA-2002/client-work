import { useState, type ChangeEvent, type FormEvent } from 'react'
import { MAX_BYTES, readCsv } from '../lib/csv'
import type { Currency } from '../lib/types'
import { href } from '../route'
import { useBook } from '../store'
import { useToast } from '../ui/Toasts'

const EXAMPLE = `date,customer,plan,monthly
2026-01-05,Tin Roof Sweets,Shop,3999
2026-03-12,Tin Roof Sweets,Chain,11999
2026-02-02,Raintree Tailors,Counter,1499
2026-06-20,Raintree Tailors,Counter,0`

export function Import() {
  const { book, openOwn, startAgain, today } = useBook()
  const toast = useToast()
  const [text, setText] = useState('')
  const [currency, setCurrency] = useState<Currency>('INR')
  const [errors, setErrors] = useState<string[]>([])
  const [asking, setAsking] = useState(false)

  const pick = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (file.size > MAX_BYTES) {
      setErrors(['That file is over 2 MB. Split it first.'])
      return
    }
    try {
      setText(await file.text())
      setErrors([])
    } catch {
      setErrors(['The browser could not read that file. Try choosing it again.'])
    }
  }

  const open = (event: FormEvent) => {
    event.preventDefault()
    const result = readCsv(text, today)
    setErrors(result.errors)
    if (result.errors.length > 0) return
    openOwn(result.changes, currency)
    toast(`Imported ${result.changes.length} rows`)
    window.location.hash = href('overview')
  }

  return (
    <>
      <h1>Import your data</h1>
      <p className="lead">
        Paste a CSV and every page uses it. The data stays in this browser and is not sent anywhere.
      </p>
      {book.source === 'own' && (
        <div className="tools">
          {asking ? (
            <>
              <p>This deletes your data and its notes from this browser. You cannot undo it.</p>
              <button type="button" onClick={() => { startAgain(); setAsking(false) }}>Delete my data</button>
              <button type="button" onClick={() => setAsking(false)}>Keep it</button>
            </>
          ) : (
            <>
              <p>You are using your own data. Import a newer CSV to update it: notes stay with their customers.</p>
              <button type="button" onClick={() => setAsking(true)}>Go back to the sample</button>
            </>
          )}
        </div>
      )}
      <h2>One row for each change</h2>
      <p>
        Write a row when someone joins, changes what they pay, or leaves. Put 0 as the monthly amount when they leave.
      </p>
      <form className="import" onSubmit={open}>
        <label>
          CSV text
          <textarea
            rows={9} value={text} placeholder={EXAMPLE} spellCheck={false}
            aria-invalid={errors.length > 0} aria-describedby={errors.length > 0 ? 'csv-errors' : undefined}
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        <div className="tools">
          <label>
            Or choose a file
            <input type="file" accept=".csv,text/csv" onChange={pick} />
          </label>
          <label>
            Money is in
            <select value={currency} onChange={(e) => setCurrency(e.target.value as Currency)}>
              <option value="INR">Rupees</option>
              <option value="USD">US dollars</option>
            </select>
          </label>
          <button type="button" onClick={() => { setText(EXAMPLE); setErrors([]) }}>Fill in the example</button>
          <button type="submit" className="main-button">Use this data</button>
        </div>
        {errors.length > 0 && (
          <div id="csv-errors" className="warning" role="alert">
            <p>Nothing was imported. Fix {errors.length === 1 ? 'this' : 'these'} first:</p>
            <ul>{errors.slice(0, 8).map((error) => <li key={error}>{error}</li>)}</ul>
            {errors.length > 8 && <p>And {errors.length - 8} more.</p>}
          </div>
        )}
      </form>
    </>
  )
}
