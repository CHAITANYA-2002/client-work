'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useShift } from '@/components/ShiftClock'
import type { Menu, MenuDish } from '@/components/types'
import { postJson, usePoll } from '@/lib/client'
import { ExitKiosk } from './ExitKiosk'
import { KioskDone, type Done } from './KioskDone'
import { KioskMenu } from './KioskMenu'
import { KioskPay } from './KioskPay'
import { Welcome } from './Welcome'
import { flyToCart } from '@/lib/fx'

type Stage = 'welcome' | 'menu' | 'pay' | 'done'
export type KLine = { dish: MenuDish; qty: number }

const IDLE_MS = 90_000

export function Kiosk({ canteen, site, upi, outletId }: { canteen: string; site: string; upi: string; outletId: number }) {
  const { data: menu, refresh } = usePoll<Menu>(`/api/menu?outlet=${outletId}`, 15_000)
  const shift = useShift()
  const [stage, setStage] = useState<Stage>('welcome')
  const [cart, setCart] = useState<Map<number, number>>(new Map())
  const [done, setDone] = useState<Done | null>(null)
  const [exiting, setExiting] = useState(false)
  const last = useRef(Date.now())

  const reset = useCallback(() => {
    setCart(new Map())
    setDone(null)
    setStage('welcome')
    window.scrollTo({ top: 0 })
  }, [])

  // Walk-away protection: a half-built order clears itself after 90 seconds without a touch.
  useEffect(() => {
    const touch = () => (last.current = Date.now())
    window.addEventListener('pointerdown', touch)
    const t = setInterval(() => {
      if (stage !== 'welcome' && stage !== 'done' && Date.now() - last.current > IDLE_MS) reset()
    }, 5000)
    return () => {
      window.removeEventListener('pointerdown', touch)
      clearInterval(t)
    }
  }, [stage, reset])

  const lines: KLine[] = [...cart]
    .map(([id, qty]) => ({ dish: menu?.dishes.find((d) => d.id === id), qty }))
    .filter((l): l is KLine => !!l.dish && l.dish.available)
  const total = lines.reduce((s, l) => s + l.dish.price * l.qty, 0)

  function add(id: number, delta: number) {
    if (delta > 0) flyToCart()
    setCart((c) => {
      const next = new Map(c)
      const dish = menu?.dishes.find((d) => d.id === id)
      const cap = dish?.stock ?? 50
      const qty = Math.min((next.get(id) ?? 0) + delta, cap, 50)
      if (qty <= 0) next.delete(id)
      else next.set(id, qty)
      return next
    })
  }

  async function place(payment: 'counter' | 'wallet', employee?: { code: string; pin: string }) {
    const res = await postJson<{ token: number; total: number; wallet: number | null; name: string | null }>('/api/kiosk/orders', {
      lines: lines.map((l) => ({ dishId: l.dish.id, qty: l.qty })),
      payment,
      employee,
    })
    setDone({ ...res, payment, minutes: Math.max(...lines.map((l) => l.dish.prep_min), 1) + 2 })
    setCart(new Map())
    setStage('done')
    refresh()
  }

  const secretTap = useSecretTaps(() => setExiting(true))

  return (
    <div className="min-h-screen select-none bg-paper">
      {stage === 'welcome' && <Welcome canteen={canteen} shift={shift} onStart={() => setStage('menu')} onLogo={secretTap} />}
      {stage === 'menu' && (
        <KioskMenu
          canteen={canteen}
          site={site}
          menu={menu}
          now={shift?.key ?? null}
          shiftLabel={shift?.label ?? ''}
          cart={cart}
          lines={lines}
          total={total}
          onAdd={add}
          onCombo={(items) => items.forEach((i) => add(i.id, i.qty))}
          onCheckout={() => setStage('pay')}
          onStartOver={reset}
          onLogo={secretTap}
        />
      )}
      {stage === 'pay' && <KioskPay lines={lines} total={total} onAdd={add} onBack={() => setStage('menu')} onPlace={place} />}
      {stage === 'done' && done && <KioskDone done={done} upi={upi} canteen={canteen} onFinish={reset} />}
      {exiting && <ExitKiosk onClose={() => setExiting(false)} />}
    </div>
  )
}

/** Five quick taps on the logo open the staff exit (invisible to customers). */
function useSecretTaps(onOpen: () => void) {
  const taps = useRef<number[]>([])
  return () => {
    const now = Date.now()
    taps.current = [...taps.current.filter((t) => now - t < 3000), now]
    if (taps.current.length >= 5) {
      taps.current = []
      onOpen()
    }
  }
}
