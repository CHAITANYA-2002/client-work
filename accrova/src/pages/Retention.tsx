import type { CSSProperties } from 'react'
import { CHECKPOINTS, toBatches } from '../lib/book'
import { percent } from '../lib/format'
import { useBook } from '../store'

const QUARTER: Record<string, string> = { Q1: 'Jan to Mar', Q2: 'Apr to Jun', Q3: 'Jul to Sep', Q4: 'Oct to Dec' }

export function Retention() {
  const { entries, today } = useBook()
  const batches = toBatches(entries, today)

  return (
    <>
      <h1>Retention</h1>
      <p className="lead">
        Customers are grouped by when they joined. Each column shows how many were still paying that many months later.
      </p>
      <div className="scroll">
        <table className="ledger stayed">
          <thead>
            <tr>
              <th scope="col">Joined in</th>
              <th scope="col" className="num">Customers</th>
              {CHECKPOINTS.map((gap) => (
                <th scope="col" className="num" key={gap}>{gap} months</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {batches.map((batch) => (
              <tr key={batch.quarter}>
                <th scope="row">{QUARTER[batch.quarter.slice(5)]} {batch.quarter.slice(0, 4)}</th>
                <td className="num">{batch.joined}</td>
                {batch.stayed.map((share, i) => (
                  <td className="num heat" key={CHECKPOINTS[i]} style={share === null ? undefined : { '--heat': percent(share * share * 0.5) } as CSSProperties}>
                    {share === null ? (
                      <span className="early">too early</span>
                    ) : (
                      percent(share)
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
