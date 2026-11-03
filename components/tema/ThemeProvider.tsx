'use client'

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'

export type Tema = 'claro' | 'escuro' | 'sistema'
export const COOKIE_TEMA = 'tema'

interface ContextoTema {
  tema: Tema
  definirTema: (t: Tema) => void
}

const Ctx = createContext<ContextoTema>({ tema: 'sistema', definirTema: () => {} })
export const useTema = () => useContext(Ctx)

/** `.dark` + data-theme no <html>. Sem data-theme = segue o sistema (o CSS resolve por @media). */
function aplicar(t: Tema) {
  const el = document.documentElement
  const escuro = t === 'escuro' || (t === 'sistema' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  el.classList.toggle('dark', escuro)
  if (t === 'sistema') el.removeAttribute('data-theme')
  else el.setAttribute('data-theme', t === 'escuro' ? 'dark' : 'light')
}

export function ThemeProvider({ temaInicial, children }: { temaInicial: Tema; children: ReactNode }) {
  const [tema, setTema] = useState<Tema>(temaInicial)

  const definirTema = useCallback((t: Tema) => {
    setTema(t)
    aplicar(t)
    // Cookie lido pelo servidor no próximo request: a página já nasce no tema certo (sem piscar).
    document.cookie = `${COOKIE_TEMA}=${t};path=/;max-age=${60 * 60 * 24 * 365};samesite=lax`
  }, [])

  useEffect(() => {
    if (tema !== 'sistema') return
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const h = () => aplicar('sistema')
    h()
    mq.addEventListener('change', h)
    return () => mq.removeEventListener('change', h)
  }, [tema])

  return <Ctx.Provider value={{ tema, definirTema }}>{children}</Ctx.Provider>
}
