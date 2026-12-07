'use client'

import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { Check } from 'lucide-react'
import { rupees } from '@/lib/client'

export type Done = { token: number; total: number; wallet: number | null; name: string | null; payment: 'counter' | 'wallet'; minutes: number }

const BACK_IN = 30

export function KioskDone({ done, upi, canteen, onFinish }: { done: Done; upi: string; canteen: string; onFinish: () => void }) {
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
    <div className="flex min-h-screen flex-col items-center justify-center bg-leaf-2 px-10 text-center text-[#fffdf8]">
      <span className="pop-in grid h-20 w-20 place-items-center rounded-full border border-saffron/50 text-saffron">
        <Check size={40} strokeWidth={2.5} />
      </span>
      <div className="eyebrow mt-8 text-saffron">{done.name ? `Thank you, ${done.name}` : 'Order received'}</div>
      <div className="font-display mt-3 text-[150px] font-semibold leading-none text-saffron">#{done.token}</div>
      <p className="font-display mt-2 text-3xl">Your token number</p>
      <p className="mt-4 max-w-xl text-lg leading-relaxed text-white/75">
        Ready in about {done.minutes} minutes. Collect at the counter when this number shows on the screen.
        {done.payment === 'wallet' && done.wallet !== null && ` Paid from your wallet. Balance ${rupees(done.wallet)}.`}
      </p>

      {done.payment === 'counter' && (
        <div className="mt-8 flex items-center gap-6 rounded-3xl bg-[#fffdf8] p-5 text-left text-ink">
          {qr && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={qr} alt="UPI payment QR" className="h-40 w-40" />
          )}
          <div className="max-w-xs">
            <div className="font-display text-3xl font-semibold">Pay {rupees(done.total)}</div>
            <p className="mt-2 text-sm text-ink-2">Scan now with any UPI app to save time, and show the payment at pickup. Or pay by cash or card at the counter.</p>
          </div>
        </div>
      )}

      <button onClick={onFinish} className="mt-10 rounded-full bg-saffron px-12 py-5 text-xl font-bold text-night">
        Done · next customer ({left})
      </button>
    </div>
  )
}
