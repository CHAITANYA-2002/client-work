import { useEffect, useId, useRef, useState, type PointerEvent, type RefObject } from 'react'
import type { Step } from '../lib/metrics'

const TOP = 14
const BOTTOM = 26
const LEFT = 58

function useWidth(): [RefObject<HTMLDivElement>, number] {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(640)
  useEffect(() => {
    if (!box.current) return
    const watch = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)))
    watch.observe(box.current)
    return () => watch.disconnect()
  }, [])
  return [box, width]
}

/** Round axis steps: 1, 2 or 5 times a power of ten. */
export function ticksFor(max: number, count = 4): number[] {
  if (max <= 0) return [0]
  const rough = max / count
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 5, 10].map((n) => n * power).find((n) => n >= rough) ?? rough
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step)
}

export interface Series {
  name: string
  values: number[]
  tone: 'main' | 'quiet'
}

interface LineProps {
  labels: string[]
  series: Series[]
  summary: string
  height?: number
  show: (value: number) => string
  axis: (value: number) => string
}

export function LineChart({ labels, series, summary, height = 250, show, axis }: LineProps) {
  const [box, width] = useWidth()
  const [at, setAt] = useState<number | null>(null)
  const fill = useId()
  const ticks = ticksFor(Math.max(...series.flatMap((s) => s.values), 0))
  const top = ticks[ticks.length - 1] || 1
  const x = (i: number) => LEFT + (labels.length === 1 ? 0 : (i / (labels.length - 1)) * (width - LEFT - 10))
  const y = (value: number) => TOP + (1 - value / top) * (height - TOP - BOTTOM)
  const path = (values: number[]) => values.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('')
  const every = Math.ceil(labels.length / Math.max(2, Math.floor(width / 125)))

  const move = (event: PointerEvent<SVGSVGElement>) => {
    const inside = event.clientX - event.currentTarget.getBoundingClientRect().left - LEFT
    const index = Math.round((inside / (width - LEFT - 10)) * (labels.length - 1))
    setAt(Math.min(labels.length - 1, Math.max(0, index)))
  }

  return (
    <div className="chart" ref={box}>
      <svg width={width} height={height} role="img" aria-label={summary} onPointerMove={move} onPointerLeave={() => setAt(null)}>
        <defs>
          <linearGradient id={fill} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--accent)" stopOpacity="0.22" />
            <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((tick) => (
          <g key={tick}>
            <line className="grid-line" x1={LEFT} x2={width - 10} y1={y(tick)} y2={y(tick)} />
            <text x={LEFT - 10} y={y(tick) + 4} textAnchor="end">{axis(tick)}</text>
          </g>
        ))}
        {labels.map((label, i) => (labels.length - 1 - i) % every === 0 && (
          <text key={label} x={x(i)} y={height - 6} textAnchor={i === labels.length - 1 ? 'end' : 'middle'}>{label}</text>
        ))}
        {series.map((s) => (
          <g key={s.name}>
            {s.tone === 'main' && (
              <path d={`${path(s.values)}L${x(s.values.length - 1)} ${y(0)}L${x(0)} ${y(0)}Z`} fill={`url(#${fill})`} />
            )}
            <path className={`line ${s.tone}`} d={path(s.values)} />
          </g>
        ))}
        {at !== null && (
          <g>
            <line className="cursor-line" x1={x(at)} x2={x(at)} y1={TOP} y2={height - BOTTOM} />
            {series.map((s) => <circle key={s.name} className={s.tone} cx={x(at)} cy={y(s.values[at])} r="4.5" />)}
          </g>
        )}
      </svg>
      {at !== null && (
        <div className="tip" style={{ left: Math.min(Math.max(x(at), 90), width - 90) }}>
          <b>{labels[at]}</b>
          {series.map((s) => <span key={s.name}>{series.length > 1 && `${s.name}: `}{show(s.values[at])}</span>)}
        </div>
      )}
    </div>
  )
}

/** Opening and closing are far larger than the changes, so the scale starts near them and says so. */
export function StepChart({ steps, show, axis }: { steps: Step[]; show: (value: number) => string; axis: (value: number) => string }) {
  const [box, width] = useWidth()
  const height = 250
  const ends = steps.flatMap((s) => (s.kind === 'total' ? [s.to] : [s.from, s.to]))
  const high = Math.max(...ends)
  const low = Math.min(...ends)
  const floor = Math.max(0, low - Math.max((high - low) * 0.6, high * 0.01))
  const y = (value: number) => 26 + (1 - (Math.max(value, floor) - floor) / (high - floor || 1)) * (height - 26 - BOTTOM)
  const slot = width / steps.length
  const bar = Math.min(64, slot * 0.62)
  const summary = steps.map((s) => `${s.label} ${show(s.kind === 'total' ? s.to : s.to - s.from)}`).join(', ')

  return (
    <div className="chart" ref={box}>
      <svg width={width} height={height} role="img" aria-label={summary}>
        {steps.map((s, i) => {
          const left = i * slot + (slot - bar) / 2
          const from = s.kind === 'total' ? floor : s.from
          const upper = y(Math.max(from, s.to))
          const change = s.to - s.from
          return (
            <g key={s.label}>
              <rect className={`step ${s.kind}`} x={left} y={upper} width={bar} height={Math.max(2, y(Math.min(from, s.to)) - upper)} rx="3" />
              {i < steps.length - 1 && <line className="join" x1={left + bar} x2={left + slot} y1={y(s.to)} y2={y(s.to)} />}
              <text className="figure" x={left + bar / 2} y={upper - 8} textAnchor="middle">
                {s.kind === 'total' ? axis(s.to) : `${change > 0 ? '+' : '−'}${axis(Math.abs(change))}`}
              </text>
              <text x={left + bar / 2} y={height - 6} textAnchor="middle">{s.label}</text>
            </g>
          )
        })}
      </svg>
      {floor > 0 && <p className="small">The scale starts at {axis(floor)}, so the small changes can be seen.</p>}
    </div>
  )
}

export function Spark({ values }: { values: number[] }) {
  if (values.length < 2) return <svg className="spark" viewBox="0 0 100 28" aria-hidden="true" />
  const low = Math.min(...values)
  const span = Math.max(...values) - low || 1
  const points = values.map((v, i) => `${((i / (values.length - 1)) * 100).toFixed(1)},${(25 - ((v - low) / span) * 22).toFixed(1)}`)
  return (
    <svg className="spark" viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={points.join(' ')} vectorEffect="non-scaling-stroke" />
    </svg>
  )
}
