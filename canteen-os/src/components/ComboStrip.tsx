'use client'

import { useState } from 'react'
import { Check, Plus } from 'lucide-react'
import { rupees } from '@/lib/client'
import type { Combo } from '@/lib/combos'
import { useT } from './Lang'

/** A row of one-tap combos. `big` is the kiosk size. */
export function ComboStrip({ combos, onAdd, big = false }: { combos: Combo[]; onAdd: (c: Combo) => void; big?: boolean }) {
  const { t } = useT()
  const [flash, setFlash] = useState<string | null>(null)
  if (!combos.length) return null

  function add(c: Combo) {
    onAdd(c)
    setFlash(c.key)
    setTimeout(() => setFlash((k) => (k === c.key ? null : k)), 1400)
  }

  return (
    <section className={big ? 'mb-6' : 'mt-7'}>
      <div className={big ? '' : 'px-5'}>
        <h2 className={big ? 'text-2xl font-semibold sm:text-3xl' : 'text-xl font-semibold'}>{t('Quick combos')}</h2>
        <p className="mt-0.5 text-xs text-mute">{t('One tap adds the whole combo')}</p>
      </div>
      <div className={`mt-3 flex gap-3 overflow-x-auto pb-1 ${big ? '' : 'px-5'}`}>
        {combos.map((c) => {
          const added = flash === c.key
          return (
            <button
              key={c.key}
              onClick={() => add(c)}
              className={`card flex shrink-0 flex-col text-left transition active:scale-[0.98] ${big ? 'w-64 p-4' : 'w-52 p-3'}`}
            >
              <span className="flex -space-x-3">
                {c.lines.map((l) =>
                  l.dish.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      key={l.dish.id}
                      src={l.dish.image}
                      alt=""
                      loading="lazy"
                      className={`rounded-full border-2 border-card bg-line-2 object-cover ${big ? 'h-16 w-16' : 'h-12 w-12'}`}
                    />
                  ) : (
                    <span key={l.dish.id} className={`grid place-items-center rounded-full border-2 border-card bg-line-2 ${big ? 'h-16 w-16 text-3xl' : 'h-12 w-12 text-2xl'}`}>
                      {l.dish.emoji}
                    </span>
                  ),
                )}
              </span>
              <span className={`font-display mt-2.5 line-clamp-2 font-semibold leading-snug ${big ? 'text-lg' : 'text-[15px]'}`}>{c.title}</span>
              <span className="mt-auto flex items-center justify-between pt-3">
                <span className={`num font-semibold ${big ? 'text-lg' : 'text-sm'}`}>{rupees(c.total)}</span>
                <span
                  className={`flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-extrabold tracking-[0.1em] ${added ? 'bg-leaf text-[#fffdf8]' : 'border border-leaf/30 text-leaf'}`}
                >
                  {added ? <Check size={13} /> : <Plus size={13} />} {added ? t('Added') : t('ADD')}
                </span>
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
