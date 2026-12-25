import { useState } from 'react'
import { monthName, monthOf } from '../lib/dates'
import { money, percent, shortMoney } from '../lib/format'
import { lookAhead, MAX_RATE, paceOf, type Pace } from '../lib/whatif'
import { useBook } from '../store'
import { LineChart } from '../ui/charts'

interface SliderProps {
  label: string
  value: number
  max: number
  step: number
  shown: string
  onChange: (value: number) => void
}

function Slider({ label, value, max, step, shown, onChange }: SliderProps) {
  return (
    <label className="slider">
      <span>{label}</span>
      <output>{shown}</output>
      <input
        type="range"
        min={0}
        max={max}
        step={step}
        value={value}
        aria-valuetext={shown}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  )
}

export function Forecast() {
  const { pages, today, book } = useBook()
  const usual = paceOf(pages, today)
  const [pace, setPace] = useState<Pace>(usual)
  const start = pages.at(-1)?.closing ?? 0
  const same = lookAhead(start, monthOf(today), usual)
  const ahead = lookAhead(start, monthOf(today), pace)
  const end = ahead[ahead.length - 1]
  const gap = end.balance - same[same.length - 1].balance
  const freshMax = Math.max(usual.fresh * 3, 10000)

  return (
    <>
      <h1>Forecast</h1>
      <p className="lead">
        In {monthName(end.month)} you would be at {money(end.balance, book.currency)} a month.{' '}
        {gap === 0
          ? 'That is your pace over the last six finished months.'
          : `That is ${money(Math.abs(gap), book.currency)} ${gap > 0 ? 'more' : 'less'} than carrying on as you are.`}
      </p>
      {usual.held && (
        <p>
          Some months in this data moved by more than {percent(MAX_RATE)}, which would not last a year, so your usual
          pace is held at {percent(MAX_RATE)}.
        </p>
      )}
      <div className="what-if">
        <form className="card" onSubmit={(e) => e.preventDefault()}>
          <Slider
            label="New customers bring, each month" value={pace.fresh} max={freshMax} step={freshMax / 200}
            shown={money(Math.round(pace.fresh), book.currency)} onChange={(fresh) => setPace({ ...pace, fresh })}
          />
          <Slider
            label="Lost each month" value={pace.lossRate} max={MAX_RATE} step={0.001}
            shown={percent(pace.lossRate, 1)} onChange={(lossRate) => setPace({ ...pace, lossRate })}
          />
          <Slider
            label="Gained from people paying more" value={pace.growthRate} max={MAX_RATE} step={0.001}
            shown={percent(pace.growthRate, 1)} onChange={(growthRate) => setPace({ ...pace, growthRate })}
          />
          <button type="button" onClick={() => setPace(usual)}>Back to your usual pace</button>
        </form>
        <div>
          <section className="card">
            <h2>The next 12 months</h2>
            <LineChart
              labels={ahead.map((r) => monthName(r.month))} height={260}
              series={[
                { name: 'As you are', values: same.map((r) => r.balance), tone: 'quiet' },
                { name: 'With these changes', values: ahead.map((r) => r.balance), tone: 'main' },
              ]}
              summary={`Forecast reaching ${money(end.balance, book.currency)} in ${monthName(end.month)}`}
              show={(value) => money(value, book.currency)} axis={(value) => shortMoney(value, book.currency)}
            />
            <p className="key"><i className="quiet" /> As you are <i className="main" /> With these changes</p>
          </section>
          <div className="scroll">
          <table className="ledger">
            <thead>
              <tr>
                <th scope="col">Month</th>
                <th scope="col" className="num">As you are</th>
                <th scope="col" className="num">With these changes</th>
              </tr>
            </thead>
            <tbody>
              {ahead.map((row, i) => (
                <tr key={row.month}>
                  <td>{monthName(row.month)}</td>
                  <td className="num">{money(same[i].balance, book.currency)}</td>
                  <td className="num">
                    {money(row.balance, book.currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
      </div>
    </>
  )
}
