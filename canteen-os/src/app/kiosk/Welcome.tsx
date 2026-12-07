'use client'

import { Hand } from 'lucide-react'
import { LogoMark } from '@/components/Logo'

type Shift = { label: string; hours: string } | null

export function Welcome({ canteen, shift, onStart, onLogo }: { canteen: string; shift: Shift; onStart: () => void; onLogo: () => void }) {
  return (
    <div onClick={onStart} className="relative flex min-h-screen cursor-pointer flex-col overflow-hidden bg-leaf-2 px-10 py-10 text-[#fffdf8]">
      <div className="pointer-events-none absolute -right-40 -top-40 h-[640px] w-[640px] rounded-full border border-saffron/20" />
      <div className="pointer-events-none absolute -bottom-56 -left-40 h-[560px] w-[560px] rounded-full border border-saffron/15" />
      <header className="relative flex items-center gap-4">
        <button
          onClick={(e) => {
            e.stopPropagation()
            onLogo()
          }}
          aria-label={canteen}
        >
          <LogoMark size={56} />
        </button>
        <div>
          <div className="eyebrow text-saffron">Self-order</div>
          <div className="font-display text-2xl">{canteen}</div>
        </div>
      </header>

      <div className="relative my-auto max-w-3xl">
        {shift && <div className="eyebrow text-saffron">{shift.label} is being served · {shift.hours}</div>}
        <h1 className="mt-5 text-[72px] font-semibold leading-[1.02] sm:text-[96px]">
          Order here.
          <br />
          <span className="italic text-saffron">Skip the line.</span>
        </h1>
        <p className="mt-6 max-w-xl text-xl leading-relaxed text-white/70">Pick your food, get a token, and collect it at the counter when your number shows on the screen.</p>
        <div className="mt-12 inline-flex items-center gap-4 rounded-full bg-saffron py-5 pl-6 pr-8 text-2xl font-bold text-night shadow-[0_20px_50px_-20px_rgba(194,154,91,0.9)]">
          <span className="pulse-ring grid h-12 w-12 place-items-center rounded-full bg-night text-saffron">
            <Hand size={24} />
          </span>
          Touch to start your order
        </div>
      </div>

      <footer className="relative grid grid-cols-3 gap-6 border-t border-white/10 pt-6 text-sm text-white/60">
        {[
          ['01', 'Choose dishes'],
          ['02', 'Pay at the counter or from your wallet'],
          ['03', 'Collect when your token is called'],
        ].map(([n, t]) => (
          <div key={n} className="flex items-center gap-3">
            <span className="font-display text-3xl text-saffron">{n}</span>
            {t}
          </div>
        ))}
      </footer>
    </div>
  )
}
