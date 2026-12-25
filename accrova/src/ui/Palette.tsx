import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { findCommands, type Command } from '../lib/search'

export function Palette({ commands, onClose }: { commands: Command[]; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [text, setText] = useState('')
  const [at, setAt] = useState(0)
  const found = findCommands(commands, text)

  useEffect(() => {
    const box = dialog.current
    if (box && !box.open) box.showModal()
  }, [])

  const run = (command: Command | undefined) => {
    if (!command) return
    onClose()
    command.run()
  }

  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      if (found.length > 0) setAt((at + step + found.length) % found.length)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      run(found[at])
    }
  }

  return (
    <dialog
      ref={dialog} className="palette" aria-label="Search Accrova" onClose={onClose}
      onClick={(event) => { if (event.target === dialog.current) onClose() }}
    >
      <input
        autoFocus role="combobox" aria-expanded="true" aria-controls="palette-list" aria-label="Search pages and customers"
        aria-activedescendant={found[at] ? `cmd-${at}` : undefined} placeholder="Search pages, customers and actions"
        value={text} onKeyDown={onKey} onChange={(event) => { setText(event.target.value); setAt(0) }}
      />
      <ul id="palette-list" role="listbox" aria-label="Results">
        {found.map((command, i) => (
          <li
            key={command.id} id={`cmd-${i}`} role="option" aria-selected={i === at}
            onPointerMove={() => setAt(i)} onClick={() => run(command)}
          >
            <span>{command.label}</span>
            <small>{command.hint}</small>
          </li>
        ))}
      </ul>
      {found.length === 0 && <p>Nothing matches “{text}”.</p>}
    </dialog>
  )
}
