import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'

interface Toast {
  id: number
  text: string
}

const Context = createContext<(text: string) => void>(() => undefined)
const SHOWN_MS = 4000

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const show = useCallback((text: string) => {
    const id = Date.now() + Math.random()
    setToasts((now) => [...now.slice(-2), { id, text }])
    window.setTimeout(() => setToasts((now) => now.filter((toast) => toast.id !== id)), SHOWN_MS)
  }, [])

  return (
    <Context.Provider value={show}>
      {children}
      <div className="toasts" role="status">
        {toasts.map((toast) => (
          <p key={toast.id}>{toast.text}</p>
        ))}
      </div>
    </Context.Provider>
  )
}

export const useToast = () => useContext(Context)
