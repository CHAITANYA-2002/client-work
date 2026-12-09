'use client'

import { Hand } from 'lucide-react'
import { LangToggle, useT } from '@/components/Lang'
import { LogoMark } from '@/components/Logo'

type Shift = { label: string; hours: string } | null

export function Welcome({ canteen, shift, onStart, onLogo }: { canteen: string; shift: Shift; onStart: () => void; onLogo: () => void }) {
  const { t } = useT()
  return (
    <div onClick={onStart} className="relative flex min-h-dvh cursor-pointer flex-col overflow-hidden bg-leaf-2 px-6 py-7 sm:px-10 sm:py-10 text-[#fffdf8]">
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
          <div className="eyebrow text-saffron">{t('Self-order')}</div>
          <div className="font-display text-xl sm:text-2xl">{canteen}</div>
        </div>
        <div className="ml-auto">
          <LangToggle dark size="lg" />
        </div>
      </header>

      <div className="relative my-auto max-w-3xl py-8">
        {shift && <div className="eyebrow text-saffron">{t('{shift} is being served · {hours}', { shift: t(shift.label), hours: shift.hours })}</div>}
        <h1 className="mt-4 text-[46px] font-semibold leading-[1.02] sm:mt-5 sm:text-[72px] lg:text-[96px]">
          {t('Order here.')}
          <br />
          <span className="italic text-saffron">{t('Skip the line.')}</span>
        </h1>
        <p className="mt-5 max-w-xl text-base leading-relaxed text-white/70 sm:mt-6 sm:text-xl">{t('Pick your food, get a token, and collect it at the counter when your number shows on the screen.')}</p>
        <div className="mt-8 inline-flex items-center gap-3 rounded-full bg-saffron py-3.5 pl-4 pr-6 text-lg font-bold sm:mt-12 sm:gap-4 sm:py-5 sm:pl-6 sm:pr-8 sm:text-2xl text-night shadow-[0_20px_50px_-20px_rgba(194,154,91,0.9)]">
          <span className="pulse-ring grid h-10 w-10 place-items-center sm:h-12 sm:w-12 rounded-full bg-night text-saffron">
            <Hand size={24} />
          </span>
          {t('Touch to start your order')}
        </div>
      </div>

      <footer className="relative grid gap-3 border-t border-white/10 pt-5 text-sm text-white/60 sm:grid-cols-3 sm:gap-6 sm:pt-6">
        {[
          ['01', 'Choose dishes'],
          ['02', 'Pay at the counter or from your wallet'],
          ['03', 'Collect when your token is called'],
        ].map(([n, text]) => (
          <div key={n} className="flex items-center gap-3">
            <span className="font-display text-2xl text-saffron sm:text-3xl">{n}</span>
            {t(text)}
          </div>
        ))}
      </footer>
    </div>
  )
}
