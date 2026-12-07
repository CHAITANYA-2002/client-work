'use client'

import { useTransition } from 'react'
import { cancelOrderAction } from '../actions'

export function CancelButton({ id }: { id: number }) {
  const [pending, start] = useTransition()
  return (
    <button
      disabled={pending}
      onClick={() => confirm('Cancel this order? Stock goes back and any wallet payment is refunded.') && start(() => cancelOrderAction(id))}
      className="ml-3 text-xs font-semibold text-chili disabled:opacity-40"
    >
      Cancel
    </button>
  )
}
