import { useRef, useState } from 'react'

export function useToast() {
  const [toast, setToast] = useState(null)
  const timer = useRef(null)
  const show = (msg, err = false) => {
    clearTimeout(timer.current)
    setToast({ msg, err })
    timer.current = setTimeout(() => setToast(null), 3200)
  }
  const node = toast ? <div className={`toast ${toast.err ? 'err' : ''}`}>{toast.msg}</div> : null
  return [node, show]
}
