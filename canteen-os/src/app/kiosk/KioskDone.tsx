'use client'

import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { Check } from 'lucide-react'
import { useT } from '@/components/Lang'
import { rupees } from '@/lib/client'

export type Done = { token: number; total: number; wallet: number | null; name: string | null; payment: 'counter' | 'wallet'; minutes: number }

const BACK_IN = 30

export function KioskDone({ done, upi, canteen, onFinish }: { done: Done; upi: string; canteen: string; onFinish: () => void }) {
  const { t } = useT()
  const [left, setLeft] = useState(BACK_IN)
  const [qr, setQr] = useState<string | null>(null)

  useEffect(() => {
    const t = setInterval(() => setLeft((s) => s - 1), 1000)
    return () => clearInterval(t)
  }, [])
  useEffect(() => {
    if (left <= 0) onFinish()
  }, [left, onFinish])

  useEffect(() => {
    if (done.payment !== 'counter') return
    const url = `upi://pay?pa=${encodeURIComponent(upi)}&pn=${encodeURIComponent(canteen)}&am=${(done.total / 100).toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Token ${done.token}`)}`
    QRCode.toDataURL(url, { margin: 1, width: 260 }).then(setQr)
  }, [done, upi, canteen])

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-leaf-2 px-6 py-10 text-center sm:px-10 text-[#fffdf8]">
      <span className="pop-in grid h-16 w-16 place-items-center sm:h-20 sm:w-20 rounded-full border border-saffron/50 text-saffron">
        <Check size={40} strokeWidth={2.5} />
      </span>
      <div className="eyebrow mt-6 text-saffron sm:mt-8">{done.name ? t('Thank you, {name}', { name: done.name }) : t('Order received')}</div>
      <div className="font-display mt-3 text-[96px] font-semibold leading-none text-saffron sm:text-[150px]">#{done.token}</div>
      <p className="font-display mt-2 text-2xl sm:text-3xl">{t('Your token number')}</p>
      <p className="mt-4 max-w-xl text-base leading-relaxed text-white/75 sm:text-lg">
        {t('Ready in about {n} minutes. Collect at the counter when this number shows on the screen.', { n: done.minutes })}
        {done.payment === 'wallet' && done.wallet !== null && ` ${t('Paid from your wallet. Balance {amount}.', { amount: rupees(done.wallet) })}`}
      </p>

      {done.payment === 'counter' && (
        <div className="mt-6 flex flex-col items-center gap-4 rounded-3xl bg-[#fffdf8] p-5 text-center text-ink sm:mt-8 sm:flex-row sm:gap-6 sm:text-left">
          {qr && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={qr} alt="UPI payment QR" className="h-40 w-40" />
          )}
          <div className="max-w-xs">
            <div className="font-display text-2xl font-semibold sm:text-3xl">{t('Pay {amount}', { amount: rupees(done.total) })}</div>
            <p className="mt-2 text-sm text-ink-2">{t('Scan now with any UPI app to save time, and show the payment at pickup. Or pay by cash or card at the counter.')}</p>
          </div>
        </div>
      )}

      <button onClick={onFinish} className="mt-8 rounded-full bg-saffron px-8 py-4 text-lg font-bold text-night sm:mt-10 sm:px-12 sm:py-5 sm:text-xl">
        {t('Done · next customer ({n})', { n: left })}
      </button>
    </div>
  )
}
