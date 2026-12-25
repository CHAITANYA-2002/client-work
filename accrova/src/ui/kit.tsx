import { Component, useEffect, useRef, type ReactNode } from 'react'
import { useDesk } from '../desk/store'
import { PANEL_EVENT } from './Toasts'

/** A panel that slides in from the right. Escape and a click outside both close it. */
export function Drawer({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const opener = document.activeElement
    if (box.current && !box.current.open) box.current.showModal()
    window.dispatchEvent(new Event(PANEL_EVENT))
    return () => {
      window.dispatchEvent(new Event(PANEL_EVENT))
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true })
    }
  }, [])
  return (
    <dialog ref={box} className="drawer" aria-label={title} onClose={onClose} onClick={(e) => { if (e.target === box.current) box.current.close() }}>
      <div className="drawer-body">
        <header>
          <h2>{title}</h2>
          <button type="button" onClick={() => box.current?.close()}>Close</button>
        </header>
        {children}
      </div>
    </dialog>
  )
}

interface ChoiceProps<T extends string> {
  legend: string
  name: string
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
}

export function Choice<T extends string>({ legend, name, value, options, onChange }: ChoiceProps<T>) {
  return (
    <fieldset className="choice">
      <legend>{legend}</legend>
      {options.map((option) => (
        <label key={option.value}>
          <input type="radio" name={name} checked={value === option.value} onChange={() => onChange(option.value)} />
          <span>{option.label}</span>
        </label>
      ))}
    </fieldset>
  )
}

export const choices = <T extends string>(values: readonly T[]): { value: T; label: string }[] => values.map((value) => ({ value, label: value }))

export function OwnerSelect({ value, onChange, label = 'Owner', all }: { value: string; onChange: (id: string) => void; label?: string; all?: boolean }) {
  const { desk } = useDesk()
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {all && <option value="all">Everyone</option>}
        <option value="">Nobody</option>
        {desk.users.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}
      </select>
    </label>
  )
}

const TONES: Record<string, string> = {
  Paid: 'good', Hot: 'bad', Late: 'bad', Failed: 'bad', high: 'bad', Warm: 'watch', medium: 'watch', Open: 'watch', Refunded: 'watch', Won: 'good', Paying: 'good',
  Converted: 'good', 'Came back': 'good', Active: 'good', 'Payment late': 'bad', Missed: 'bad', 'Live now': 'good',
}

export function Tag({ text }: { text: string }) {
  return <span className={`tag ${TONES[text] ?? ''}`}>{text}</span>
}

export function Figures({ items }: { items: { label: string; value: ReactNode; note?: string }[] }) {
  return (
    <dl className="figures">
      {items.map((item) => (
        <div className="card" key={item.label}>
          <dt>{item.label}</dt>
          <dd>{item.value}</dd>
          {item.note && <dd className="small">{item.note}</dd>}
        </div>
      ))}
    </dl>
  )
}

/** If a screen breaks, the rest of the page says so and offers a way back. */
export class Guard extends Component<{ children: ReactNode; onReset: () => void }, { broken: boolean }> {
  state = { broken: false }
  static getDerivedStateFromError() {
    return { broken: true }
  }
  render() {
    if (!this.state.broken) return this.props.children
    return (
      <div className="warning" role="alert">
        <p>This screen stopped working. The data saved in this browser may be damaged.</p>
        <button type="button" onClick={() => { this.props.onReset(); window.location.hash = ''; window.location.reload() }}>Reset the demo data</button>
      </div>
    )
  }
}
