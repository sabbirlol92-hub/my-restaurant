'use client'

import { createContext, useContext } from 'react'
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

// English only: any saved language cookie is ignored.
export function LangProvider({ children }: { initial?: Lang; children: React.ReactNode }) {
  const value: Ctx = { lang: 'en', t: dictionaries.en, setLang: () => {}, money: (p) => formatBDT(p, 'en'), n: (v) => num(v, 'en'), pick: (e) => e }
  return (
    <LangContext.Provider value={value}>
      <div lang="en">{children}</div>
    </LangContext.Provider>
  )
}

export function useLang() {
  const ctx = useContext(LangContext)
  if (!ctx) throw new Error('useLang must be used inside LangProvider')
  return ctx
}

export function LangToggle() {
  return null
}
