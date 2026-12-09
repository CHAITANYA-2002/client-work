'use client'

import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { Banknote, CreditCard, Smartphone, Wallet, X } from 'lucide-react'
import { useT } from '@/components/Lang'
import { rupees } from '@/lib/client'
import type { PickedCustomer } from './CustomerPicker'

export type PayMode = 'upi' | 'cash' | 'card' | 'wallet'

export const PAY_OPTIONS: { key: PayMode; label: string; icon: typeof Wallet; employeeOnly?: boolean }[] = [
  { key: 'upi', label: 'UPI', icon: Smartphone },
  { key: 'cash', label: 'Cash', icon: Banknote },
  { key: 'card', label: 'Card', icon: CreditCard },
  { key: 'wallet', label: 'Wallet', icon: Wallet, employeeOnly: true },
]

type Props = {
  mode: PayMode
  total: number
  upiId: string
  canteen: string
  customer: PickedCustomer | null
  busy: boolean
  error: string | null
  onClose: () => void
  onConfirm: () => void
}

export function PayModal({ mode, total, upiId, canteen, customer, busy, error, onClose, onConfirm }: Props) {
  const { t } = useT()
  const [qr, setQr] = useState<string | null>(null)
  const [tendered, setTendered] = useState('')
  const rupeeTotal = total / 100

  useEffect(() => {
    if (mode !== 'upi') return
    const url = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(canteen)}&am=${rupeeTotal.toFixed(2)}&cu=INR&tn=${encodeURIComponent('Canteen bill')}`
    QRCode.toDataURL(url, { margin: 1, width: 240 }).then(setQr)
  }, [mode, upiId, canteen, rupeeTotal])

  const change = Number(tendered || 0) - rupeeTotal
  const option = PAY_OPTIONS.find((p) => p.key === mode)!
  const short = mode === 'wallet' && customer && customer.wallet < total ? t('Wallet balance is low. Recharge first or pick another payment.') : null
  const canConfirm = !short && !(mode === 'cash' && tendered !== '' && change < 0)

  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-ink/50 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="pop-in w-full max-w-md rounded-2xl bg-card p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <option.icon size={20} className="text-leaf" /> {t('{mode} payment', { mode: t(option.label) })}
          </h2>
          <button onClick={onClose} className="rounded-lg p-1.5 text-mute hover:bg-paper" aria-label={t('Close')}>
            <X size={18} />
          </button>
        </div>
        <div className="mt-4 rounded-xl bg-paper p-4 text-center">
          <div className="text-xs font-semibold uppercase tracking-wide text-mute">{t('Amount')}</div>
          <div className="num mt-1 text-4xl font-extrabold">{rupees(total)}</div>
        </div>

        {mode === 'upi' && (
          <div className="mt-4 flex flex-col items-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {qr ? <img src={qr} alt="UPI QR" className="h-52 w-52" /> : <div className="h-52 w-52 animate-pulse rounded-xl bg-paper" />}
            <p className="mt-2 text-xs text-mute">
              {t('Customer scans with any UPI app · pays to')} <span className="font-mono">{upiId}</span>
            </p>
          </div>
        )}

        {mode === 'cash' && (
          <div className="mt-4">
            <label className="text-xs font-semibold text-mute">{t('Cash received')}</label>
            <input value={tendered} onChange={(e) => setTendered(e.target.value.replace(/[^\d]/g, ''))} inputMode="numeric" className="field mt-1 num text-lg" placeholder={String(rupeeTotal)} autoFocus />
            <div className="mt-2 flex gap-2">
              {[rupeeTotal, 50, 100, 200, 500].filter((v, i, a) => v >= rupeeTotal && a.indexOf(v) === i).map((v) => (
                <button key={v} onClick={() => setTendered(String(v))} className="btn btn-ghost flex-1 px-2 py-1.5 text-xs">
                  ₹{v}
                </button>
              ))}
            </div>
            {tendered !== '' && (
              <p className={`mt-3 text-sm font-semibold ${change < 0 ? 'text-chili' : 'text-leaf'}`}>
                {change < 0 ? t('₹{n} short', { n: -change }) : t('Return change: ₹{n}', { n: change })}
              </p>
            )}
          </div>
        )}

        {mode === 'card' && <p className="mt-4 text-sm text-ink-2">{t('Swipe or tap the card on the machine, then confirm once it says approved.')}</p>}

        {mode === 'wallet' && customer && (
          <div className="mt-4 rounded-xl border border-line p-3 text-sm">
            <div className="flex justify-between">
              <span className="text-mute">{t('Wallet balance')}</span>
              <b className="num">{rupees(customer.wallet)}</b>
            </div>
            <div className="mt-1 flex justify-between">
              <span className="text-mute">{t('After this bill')}</span>
              <b className="num">{rupees(customer.wallet - total)}</b>
            </div>
          </div>
        )}

        {(short || error) && <p className="mt-4 rounded-lg bg-chili-soft px-3 py-2 text-sm text-chili">{short ?? error}</p>}

        <button onClick={onConfirm} disabled={busy || !canConfirm} className="btn btn-primary mt-5 w-full py-3.5 text-base">
          {busy ? t('Placing order…') : mode === 'upi' ? t('Payment received · Place order') : mode === 'card' ? t('Card approved · Place order') : t('Confirm & place order')}
        </button>
      </div>
    </div>
  )
}
