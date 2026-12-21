'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Trash2 } from 'lucide-react'
import { deletePurchaseAction, setPaidAction } from '../actions'

export function BillActions({ id, paid, label }: { id: number; paid: boolean; label: string }) {
  const router = useRouter()
  const [pending, start] = useTransition()

  function run(fn: () => Promise<{ error?: string }>) {
    start(async () => {
      const res = await fn()
      if (res.error) alert(res.error)
      router.refresh()
    })
  }

  return (
    <div className="flex items-center justify-end gap-1.5">
      <button
        disabled={pending}
        onClick={() => run(() => setPaidAction(id, !paid))}
        className={`chip cursor-pointer ${paid ? 'bg-leaf-soft text-leaf' : 'bg-chili-soft text-chili'}`}
        title={paid ? 'Mark as not paid' : 'Mark as paid'}
      >
        {paid ? 'Paid' : 'Due · mark paid'}
      </button>
      <button
        disabled={pending}
        onClick={() => confirm(`Delete ${label}? Its items are taken back out of stock.`) && run(() => deletePurchaseAction(id))}
        aria-label="Delete bill"
        className="rounded-lg p-1.5 text-mute hover:bg-paper hover:text-chili"
      >
        <Trash2 size={14} />
      </button>
    </div>
  )
}
