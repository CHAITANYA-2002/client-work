'use client'

import { Printer, X } from 'lucide-react'
import { useT } from '@/components/Lang'
import { clock, postJson, rupees, usePoll } from '@/lib/client'

type Recent = { id: number; token: number; status: string; channel: string; created_at: string; total: number; payment_mode: string; paid: boolean; customer: string | null; items: string }

export const STATUS_STYLE: Record<string, string> = {
  new: 'bg-sky/10 text-sky',
  preparing: 'bg-saffron-soft text-brass-ink',
  ready: 'bg-leaf-soft text-leaf',
  collected: 'bg-line-2 text-mute',
  cancelled: 'bg-chili-soft text-chili',
}

const STATUS_LABEL: Record<string, string> = { new: 'New', preparing: 'Preparing', ready: 'Ready', collected: 'Collected', cancelled: 'Cancelled' }

export function RecentOrders({ onClose }: { onClose: () => void }) {
  const { t } = useT()
  const { data, refresh } = usePoll<{ orders: Recent[] }>('/api/orders/recent', 5000)

  async function act(id: number, action: 'collect' | 'cancel') {
    if (action === 'cancel' && !confirm(t('Cancel this order? Stock goes back, and wallet money is refunded.'))) return
    try {
      await postJson(`/api/orders/${id}`, { action, reason: action === 'cancel' ? 'Cancelled at counter' : undefined })
      refresh()
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Failed')
    }
  }

  return (
    <div className="fixed inset-0 z-30 flex justify-end bg-ink/30" onClick={onClose}>
      <aside className="pop-in flex h-full w-full max-w-md flex-col bg-card shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="font-bold">{t("Today's orders")}</h2>
          <button onClick={onClose} className="rounded-lg p-1.5 text-mute hover:bg-paper" aria-label={t('Close')}>
            <X size={18} />
          </button>
        </div>
        <ul className="flex-1 divide-y divide-line overflow-auto">
          {!data && <li className="p-5 text-sm text-mute">{t('Loading…')}</li>}
          {data?.orders.map((o) => (
            <li key={o.id} className="px-5 py-3">
              <div className="flex items-center gap-3">
                <span className="font-mono text-lg font-extrabold">#{o.token}</span>
                <span className={`chip ${STATUS_STYLE[o.status]}`}>{t(STATUS_LABEL[o.status] ?? o.status)}</span>
                <span className="ml-auto num text-sm font-bold">{rupees(o.total)}</span>
              </div>
              <p className="mt-1 truncate text-sm text-ink-2">{o.items}</p>
              <div className="mt-1.5 flex items-center gap-2 text-xs text-mute">
                <span>{clock(o.created_at)}</span>·<span>{o.customer ?? t('Walk-in')}</span>·<span className="uppercase">{o.payment_mode === 'counter' ? t('Pay at counter') : o.payment_mode}</span>
                {o.channel !== 'counter' && <span className="chip bg-sky/10 text-sky">{t(o.channel === 'app' ? 'App' : 'Kiosk')}</span>}
                <span className="ml-auto flex gap-1">
                  {o.status === 'ready' && (
                    <button onClick={() => act(o.id, 'collect')} className="rounded-md bg-leaf px-2 py-1 font-semibold text-white">
                      {o.paid ? t('Handed over') : t('Paid & handed')}
                    </button>
                  )}
                  {['new', 'preparing'].includes(o.status) && (
                    <button onClick={() => act(o.id, 'cancel')} className="rounded-md border border-line px-2 py-1 font-semibold text-chili">
                      {t('Cancel')}
                    </button>
                  )}
                  <a href={`/bill/${o.id}`} target="_blank" className="rounded-md border border-line p-1 text-ink-2" aria-label="Print bill">
                    <Printer size={14} />
                  </a>
                </span>
              </div>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  )
}
