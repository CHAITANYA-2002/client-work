'use client'

import { useEffect } from 'react'

export function AutoPrint({ button = false }: { button?: boolean }) {
  useEffect(() => {
    if (!button) setTimeout(() => window.print(), 300)
  }, [button])
  if (!button) return null
  return (
    <button onClick={() => window.print()} className="btn btn-dark">
      Print
    </button>
  )
}
