'use client'

import { useState } from 'react'

const SEQ = ['#eef3ee', '#d5e4da', '#b3cfbe', '#8bb49d', '#62967c', '#3f785f', '#285e48', '#153e2f']

function rupeesShort(paise: number) {
  const r = paise / 100
  if (r >= 1e5) return `₹${(r / 1e5).toFixed(1)}L`
  if (r >= 1e3) return `₹${(r / 1e3).toFixed(1)}k`
  return `₹${Math.round(r)}`
}

type Tip = { x: number; y: number; lines: string[] } | null

function Tooltip({ tip }: { tip: Tip }) {
  if (!tip) return null
  return (
    <div className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-lg bg-ink px-2.5 py-1.5 text-xs text-white shadow-lg" style={{ left: tip.x, top: tip.y - 8 }}>
      {tip.lines.map((l, i) => (
        <div key={i} className={i === 0 ? 'font-semibold' : 'num text-white/80'}>
          {l}
        </div>
      ))}
    </div>
  )
}

/** Daily revenue, one bar per day. Today is the darker bar. */
export function RevenueBars({ data, today }: { data: { day: string; label: string; revenue: number; orders: number }[]; today: string }) {
  const [tip, setTip] = useState<Tip>(null)
  const [hover, setHover] = useState<string | null>(null)
  const W = 720
  const H = 220
  const pad = { l: 44, r: 8, t: 10, b: 24 }
  const max = Math.max(1, ...data.map((d) => d.revenue))
  const step = Math.pow(10, Math.floor(Math.log10(max)))
  const top = Math.ceil(max / step) * step
  const bw = (W - pad.l - pad.r) / Math.max(1, data.length)
  const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - v / top)
  const ticks = [0, top / 2, top]

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Revenue per day">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="#efe9dd" />
            <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" fontSize="10" fill="#736a5d">
              {rupeesShort(t)}
            </text>
          </g>
        ))}
        {data.map((d, i) => {
          const x = pad.l + i * bw + 1
          const h = Math.max(0, y(0) - y(d.revenue))
          const isToday = d.day === today
          return (
            <g key={d.day}>
              <rect x={x} y={y(d.revenue)} width={Math.max(2, bw - 2)} height={h} rx={Math.min(4, bw / 3)} fill={isToday ? '#153e2f' : hover === d.day ? '#1f5641' : '#5e8f78'} />
              <rect
                x={pad.l + i * bw}
                y={pad.t}
                width={bw}
                height={H - pad.t - pad.b}
                fill="transparent"
                onMouseEnter={(e) => {
                  setHover(d.day)
                  const box = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect()
                  setTip({ x: ((x + bw / 2) / W) * box.width, y: (y(d.revenue) / H) * box.height, lines: [d.label, `${rupeesShort(d.revenue)} · ${d.orders} orders`] })
                }}
                onMouseLeave={() => {
                  setHover(null)
                  setTip(null)
                }}
              />
              {(i % 5 === 0 || isToday) && (
                <text x={x + bw / 2} y={H - 6} textAnchor="middle" fontSize="10" fill={isToday ? '#1c1913' : '#736a5d'} fontWeight={isToday ? 700 : 400}>
                  {isToday ? 'Today' : d.label}
                </text>
              )}
            </g>
          )
        })}
      </svg>
      <Tooltip tip={tip} />
    </div>
  )
}

const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const DOW_INDEX = [1, 2, 3, 4, 5, 6, 0]

/** Orders by weekday × hour (sequential blue: darker = busier). */
export function PeakHeatmap({ cells, weeks }: { cells: { dow: number; hour: number; orders: number }[]; weeks: number }) {
  const [tip, setTip] = useState<Tip>(null)
  const map = new Map(cells.map((c) => [`${c.dow}-${c.hour}`, c.orders / weeks]))
  const max = Math.max(1, ...map.values())
  const cw = 26
  const ch = 22
  const left = 34
  const W = left + 24 * cw
  const H = 7 * ch + 18
  const label = (h: number) => `${h % 12 === 0 ? 12 : h % 12}${h < 12 ? 'a' : 'p'}`

  return (
    <div className="relative overflow-x-auto">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full min-w-[560px]" role="img" aria-label="Orders by weekday and hour">
        {DOW_INDEX.map((dow, r) => (
          <g key={dow}>
            <text x={left - 6} y={r * ch + ch / 2 + 4} textAnchor="end" fontSize="10" fill="#736a5d">
              {DOW[r]}
            </text>
            {Array.from({ length: 24 }).map((_, h) => {
              const v = map.get(`${dow}-${h}`) ?? 0
              const step = Math.min(SEQ.length - 1, Math.floor((v / max) * (SEQ.length - 0.01)))
              return (
                <rect
                  key={h}
                  x={left + h * cw + 1}
                  y={r * ch + 1}
                  width={cw - 2}
                  height={ch - 2}
                  rx="3"
                  fill={v === 0 ? '#f6f1e8' : SEQ[step]}
                  onMouseEnter={(e) => {
                    const box = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect()
                    setTip({ x: ((left + h * cw + cw / 2) / W) * box.width, y: ((r * ch) / H) * box.height, lines: [`${DOW[r]} ${label(h)}–${label((h + 1) % 24)}`, `~${v.toFixed(1)} orders`] })
                  }}
                  onMouseLeave={() => setTip(null)}
                />
              )
            })}
          </g>
        ))}
        {[0, 3, 6, 9, 12, 15, 18, 21].map((h) => (
          <text key={h} x={left + h * cw + cw / 2} y={H - 4} textAnchor="middle" fontSize="10" fill="#736a5d">
            {label(h)}
          </text>
        ))}
      </svg>
      <div className="mt-2 flex items-center justify-end gap-1.5 text-[11px] text-mute">
        Quiet
        {SEQ.map((c) => (
          <span key={c} className="h-2.5 w-4 rounded-sm" style={{ background: c }} />
        ))}
        Busy
      </div>
      <Tooltip tip={tip} />
    </div>
  )
}

/** Simple ranked horizontal bars with labels on the left and values on the right. */
export function RankBars({ rows, color = '#1f5641' }: { rows: { label: string; value: number; display: string; sub?: string; icon?: string }[]; color?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value))
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.label} title={`${r.label}: ${r.display}${r.sub ? ` · ${r.sub}` : ''}`}>
          <div className="flex items-baseline justify-between gap-2 text-sm">
            <span className="truncate font-medium">
              {r.icon && <span className="mr-1.5">{r.icon}</span>}
              {r.label}
            </span>
            <span className="num shrink-0 font-semibold">
              {r.display}
              {r.sub && <span className="ml-1.5 text-xs font-normal text-mute">{r.sub}</span>}
            </span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-line-2">
            <div className="h-2 rounded-full" style={{ width: `${(r.value / max) * 100}%`, background: color }} />
          </div>
        </li>
      ))}
    </ul>
  )
}
