import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

interface Toast {
  id: number
  text: string
}

const Context = createContext<(text: string) => void>(() => undefined)
const SHOWN_MS = 4000
export const PANEL_EVENT = 'accrova:panel'

/** While a side panel is open everything behind it is switched off, so messages must sit inside it. */
const host = (): Element => document.querySelector('dialog[open]') ?? document.body

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const [place, setPlace] = useState<Element>(host)
  useEffect(() => {
    const onPanel = () => setPlace(host())
    window.addEventListener(PANEL_EVENT, onPanel)
    return () => window.removeEventListener(PANEL_EVENT, onPanel)
  }, [])
  const show = useCallback((text: string) => {
    const id = Date.now() + Math.random()
    setToasts((now) => [...now.slice(-2), { id, text }])
    window.setTimeout(() => setToasts((now) => now.filter((toast) => toast.id !== id)), SHOWN_MS)
  }, [])

  return (
    <Context.Provider value={show}>
      {children}
      {createPortal(
        <div className="toasts" role="status">
          {toasts.map((toast) => <p key={toast.id}>{toast.text}</p>)}
        </div>,
        place,
      )}
    </Context.Provider>
  )
}

export const useToast = () => useContext(Context)
