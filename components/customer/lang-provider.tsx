'use client'

import { createContext, useContext, useState } from 'react'
import { dictionaries, type Dict } from '@/lib/i18n'
import { formatBDT, num, type Lang } from '@/lib/money'

type Ctx = {
  lang: Lang
  t: Dict
  setLang: (l: Lang) => void
  money: (poisha: number) => string
  n: (v: number) => string
  pick: (en: string, bn: string) => string
}

const LangContext = createContext<Ctx | null>(null)

export function LangProvider({ initial, children }: { initial: Lang; children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initial)
  const setLang = (l: Lang) => {
    setLangState(l)
    document.cookie = `rq_lang=${l}; path=/; max-age=31536000; samesite=lax`
  }
  const value: Ctx = {
    lang,
    t: dictionaries[lang],
    setLang,
    money: (p) => formatBDT(p, lang),
    n: (v) => num(v, lang),
    pick: (e, b) => (lang === 'bn' && b ? b : e),
  }
  return (
    <LangContext.Provider value={value}>
      <div lang={lang}>{children}</div>
    </LangContext.Provider>
  )
}

export function useLang() {
  const ctx = useContext(LangContext)
  if (!ctx) throw new Error('useLang must be used inside LangProvider')
  return ctx
}

export function LangToggle() {
  const { lang, setLang } = useLang()
  return (
    <div role="group" aria-label="Language" className="flex items-center rounded-full border bg-card p-0.5 text-xs font-medium">
      {(['en', 'bn'] as const).map((l) => (
        <button
          key={l}
          type="button"
          aria-pressed={lang === l}
          onClick={() => setLang(l)}
          className={`rounded-full px-2.5 py-1 transition-colors ${lang === l ? 'bg-brand text-brand-foreground' : 'text-muted-foreground'}`}
        >
          {l === 'en' ? 'EN' : 'বাং'}
        </button>
      ))}
    </div>
  )
}
