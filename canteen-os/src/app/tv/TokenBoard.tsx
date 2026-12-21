'use client'

import { useEffect, useRef, useState } from 'react'
import { Maximize } from 'lucide-react'
import { Logo } from '@/components/Logo'
import { ShiftClock } from '@/components/ShiftClock'
import { chime, usePoll } from '@/lib/client'

type Board = { canteen: string; preparing: number[]; ready: number[] }

export function TokenBoard({ qr, outletId }: { qr: string; outletId: number }) {
  const { data } = usePoll<Board>(`/api/tv?outlet=${outletId}`, 3000)
  const seen = useRef<Set<number> | null>(null)
  const [fresh, setFresh] = useState<Set<number>>(new Set())

  useEffect(() => {
    if (!data) return
    const ready = new Set(data.ready)
    if (seen.current) {
      const added = data.ready.filter((t) => !seen.current!.has(t))
      if (added.length) {
        chime()
        setFresh(new Set(added))
        const timer = setTimeout(() => setFresh(new Set()), 12_000)
        seen.current = ready
        return () => clearTimeout(timer)
      }
    }
    seen.current = ready
  }, [data])

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-night text-white">
      <header className="flex items-center gap-4 px-8 py-5">
        <Logo dark sub={data?.canteen} />
        <div className="ml-auto flex items-center gap-4">
          <ShiftClock dark />
          <button onClick={() => document.documentElement.requestFullscreen?.()} className="rounded-lg p-2 text-white/40 hover:bg-white/10 hover:text-white" aria-label="Full screen">
            <Maximize size={18} />
          </button>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-[1fr_1.6fr] gap-6 px-8 pb-6">
        <section className="flex min-h-0 flex-col rounded-3xl bg-night-2 p-6">
          <h2 className="text-xl font-bold text-white/70">Preparing</h2>
          <p className="text-sm text-white/40">तैयार हो रहा है</p>
          <div className="mt-6 flex flex-wrap content-start gap-3 overflow-hidden">
            {data?.preparing.map((t) => (
              <span key={t} className="rounded-2xl bg-white/5 px-5 py-3 font-display text-4xl font-semibold text-white/75">
                {t}
              </span>
            ))}
            {data && data.preparing.length === 0 && <p className="text-white/30">—</p>}
          </div>
        </section>

        <section className="flex min-h-0 flex-col rounded-3xl bg-leaf p-6">
          <h2 className="text-2xl font-extrabold">Ready · please collect</h2>
          <p className="text-sm text-white/70">आपका खाना तैयार है</p>
          <div className="mt-6 grid grid-cols-3 content-start gap-4 overflow-hidden xl:grid-cols-4">
            {data?.ready.map((t) => (
              <span key={t} className={`pop-in font-display grid place-items-center rounded-3xl py-6 text-7xl font-semibold ${fresh.has(t) ? 'pulse-ring bg-saffron text-ink' : 'bg-[#fffdf8] text-leaf-2'}`}>
                {t}
              </span>
            ))}
          </div>
          {data && data.ready.length === 0 && <p className="mt-6 text-white/60">Tokens appear here the moment the kitchen marks them ready.</p>}
        </section>
      </div>

      <footer className="flex items-center gap-5 border-t border-white/10 px-8 py-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={qr} alt="" className="h-16 w-16 rounded-lg bg-card p-1" />
        <div>
          <div className="font-bold">Skip the queue next time</div>
          <div className="text-sm text-white/55">Scan to order from your desk · pay by wallet or at the counter · walk in when your token is ready.</div>
        </div>
      </footer>
    </div>
  )
}
