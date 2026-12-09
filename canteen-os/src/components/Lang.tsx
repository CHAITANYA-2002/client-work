'use client'

import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { LANG_COOKIE, translate, type Lang, type Vars } from '@/lib/i18n'

type Ctx = { lang: Lang; t: (text: string, vars?: Vars) => string; setLang: (l: Lang) => void }

const LangContext = createContext<Ctx>({ lang: 'en', t: (text, vars) => translate('en', text, vars), setLang: () => {} })

export function LangProvider({ initial, children }: { initial: Lang; children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initial)
  const setLang = useCallback((l: Lang) => {
    setLangState(l)
    document.cookie = `${LANG_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`
    document.documentElement.lang = l
  }, [])
  const value = useMemo<Ctx>(() => ({ lang, setLang, t: (text, vars) => translate(lang, text, vars) }), [lang, setLang])
  // The wrapper carries lang so Hindi gets its own type rules (see globals.css) and screen readers switch voice.
  return (
    <LangContext.Provider value={value}>
      <div lang={lang} className="contents">
        {children}
      </div>
    </LangContext.Provider>
  )
}

export function useT() {
  return useContext(LangContext)
}

/** Switches between English and Hindi. Shows the language you would switch to, in that language. */
export function LangToggle({ dark = false, size = 'sm' }: { dark?: boolean; size?: 'sm' | 'lg' }) {
  const { lang, setLang } = useT()
  const next: Lang = lang === 'en' ? 'hi' : 'en'
  const tone = dark ? 'border-white/20 text-white hover:bg-white/10' : 'border-line bg-card text-ink-2 hover:bg-paper'
  const box = size === 'lg' ? 'px-3 py-2 text-sm sm:px-5 sm:py-3 sm:text-base' : 'px-2.5 py-1.5 text-xs'
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation()
        setLang(next)
      }}
      className={`shrink-0 rounded-full border font-semibold ${tone} ${box}`}
      aria-label={next === 'hi' ? 'हिंदी में देखें' : 'View in English'}
      lang={next}
    >
      {next === 'hi' ? 'हिंदी' : 'English'}
    </button>
  )
}
