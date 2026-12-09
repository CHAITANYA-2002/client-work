'use client'

import { useState } from 'react'
import { ChevronLeft, Store, Wallet } from 'lucide-react'
import { useT } from '@/components/Lang'
import { FoodMark } from '@/components/Logo'
import { rupees } from '@/lib/client'
import type { KLine } from './Kiosk'
import { Stepper } from './KioskMenu'
import { PinPad } from './PinPad'

type Props = {
  lines: KLine[]
  total: number
  onAdd: (id: number, delta: number) => void
  onBack: () => void
  onPlace: (payment: 'counter' | 'wallet', employee?: { code: string; pin: string }) => Promise<void>
}

export function KioskPay({ lines, total, onAdd, onBack, onPlace }: Props) {
  const { t } = useT()
  const [mode, setMode] = useState<'counter' | 'wallet' | null>(null)
  const [code, setCode] = useState('')
  const [pin, setPin] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(payment: 'counter' | 'wallet') {
    setBusy(true)
    setError(null)
    try {
      await onPlace(payment, payment === 'wallet' ? { code, pin } : undefined)
    } catch (e) {
      setError(e instanceof Error ? e.message : t('Could not place the order. Please order at the counter.'))
      setPin('')
    } finally {
      setBusy(false)
    }
  }

  if (lines.length === 0) {
    return (
      <div className="grid min-h-dvh place-items-center px-6 text-center">
        <div>
          <h1 className="text-3xl font-semibold sm:text-4xl">{t('Your order is empty')}</h1>
          <button onClick={onBack} className="btn btn-primary mt-6 rounded-2xl px-8 py-4 text-lg">
            {t('Back to the menu')}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_520px]">
      <section className="flex flex-col p-4 sm:p-8">
        <button onClick={onBack} className="flex items-center gap-2 self-start rounded-full border border-line px-5 py-3 text-base font-semibold">
          <ChevronLeft size={20} /> {t('Add more')}
        </button>
        <h1 className="mt-5 text-3xl font-semibold sm:mt-6 sm:text-5xl">{t('Review your order')}</h1>
        <ul className="mt-4 divide-y divide-line-2 sm:mt-6">
          {lines.map((l) => (
            <li key={l.dish.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-4 sm:flex-nowrap sm:gap-4">
              <FoodMark veg={l.dish.veg} />
              <span className="min-w-0 flex-1 basis-40">
                <span className="font-display block text-lg font-semibold sm:text-2xl">{l.dish.name}</span>
                <span className="num text-mute">{t('{amount} each', { amount: rupees(l.dish.price) })}</span>
              </span>
              <Stepper qty={l.qty} max={l.dish.stock} name={l.dish.name} onAdd={(d) => onAdd(l.dish.id, d)} />
              <span className="num ml-auto w-20 text-right text-lg font-semibold sm:w-24 sm:text-xl">{rupees(l.dish.price * l.qty)}</span>
            </li>
          ))}
        </ul>
        <div className="mt-6 flex items-end justify-between border-t border-line pt-5 sm:mt-auto sm:pt-6">
          <span className="text-sm text-mute sm:text-base">{t('Prices include GST')}</span>
          <span className="text-right">
            <span className="block text-sm text-mute">{t('To pay')}</span>
            <span className="num font-display text-4xl font-semibold sm:text-5xl">{rupees(total)}</span>
          </span>
        </div>
      </section>

      <section className="flex flex-col bg-night p-5 pb-8 text-[#fffdf8] sm:p-8">
        <h2 className="text-2xl font-semibold sm:text-4xl">{t('How would you like to pay?')}</h2>
        <div className="mt-5 space-y-3 sm:mt-6">
          <Choice active={mode === 'counter'} icon={<Store size={28} />} title={t('Pay at the counter')} hint={t('UPI, cash or card when you collect')} onClick={() => setMode('counter')} />
          <Choice active={mode === 'wallet'} icon={<Wallet size={28} />} title={t('Canteen wallet')} hint={t('Employees · enter your ID and PIN')} onClick={() => setMode('wallet')} />
        </div>

        {mode === 'wallet' && (
          <div className="mt-6">
            <label className="eyebrow text-saffron" htmlFor="kiosk-emp">
              {t('Employee ID')}
            </label>
            <input
              id="kiosk-emp"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/\s/g, '').slice(0, 20))}
              autoComplete="off"
              autoCapitalize="characters"
              placeholder="E10001"
              className="mt-2 w-full rounded-2xl border border-white/15 bg-white/5 px-4 py-3 font-mono text-xl sm:px-5 sm:py-4 sm:text-2xl outline-none focus:border-saffron"
            />
            <div className="eyebrow mt-5 text-saffron">PIN</div>
            <PinPad value={pin} onChange={setPin} dark />
          </div>
        )}

        {error && <p className="mt-5 rounded-2xl bg-chili/20 px-4 py-3 text-base text-[#ffd9d4]">{error}</p>}

        <button
          onClick={() => mode && submit(mode)}
          disabled={busy || !mode || (mode === 'wallet' && (code.length < 2 || pin.length < 4))}
          className="mt-6 w-full rounded-2xl bg-saffron py-4 text-lg font-bold text-night disabled:opacity-40 sm:mt-auto sm:py-5 sm:text-xl"
        >
          {busy ? t('Placing your order…') : mode === 'wallet' ? t('Pay {amount} & get token', { amount: rupees(total) }) : t('Place order · {amount}', { amount: rupees(total) })}
        </button>
      </section>
    </div>
  )
}

function Choice({ active, icon, title, hint, onClick }: { active: boolean; icon: React.ReactNode; title: string; hint: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className={`flex w-full items-center gap-3 rounded-3xl border p-4 text-left sm:gap-4 sm:p-5 ${active ? 'border-saffron bg-saffron/10' : 'border-white/15'}`}>
      <span className={active ? 'text-saffron' : 'text-white/60'}>{icon}</span>
      <span className="flex-1">
        <span className="block text-lg font-semibold sm:text-xl">{title}</span>
        <span className="text-sm text-white/60">{hint}</span>
      </span>
      <span className={`grid h-7 w-7 place-items-center rounded-full border-2 ${active ? 'border-saffron' : 'border-white/30'}`}>{active && <span className="h-3.5 w-3.5 rounded-full bg-saffron" />}</span>
    </button>
  )
}
