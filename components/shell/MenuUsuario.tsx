'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { ChevronDown, KeyRound, LogOut } from 'lucide-react'
import { sair } from '@/app/(app)/conta/actions'

function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean)
  const a = partes[0]?.[0] ?? '?'
  const b = partes.length > 1 ? partes[partes.length - 1][0] : ''
  return (a + b).toUpperCase()
}

export function MenuUsuario({ nome, email, papel }: { nome: string; email: string; papel: string }) {
  const [aberto, setAberto] = useState(false)
  const raiz = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!aberto) return
    const fora = (e: MouseEvent) => {
      if (raiz.current && !raiz.current.contains(e.target as Node)) setAberto(false)
    }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setAberto(false)
    document.addEventListener('mousedown', fora)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', fora)
      document.removeEventListener('keydown', esc)
    }
  }, [aberto])

  return (
    <div ref={raiz} className="relative">
      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={aberto}
        className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2 text-[var(--header-fg)] transition-colors duration-150 hover:bg-white/[0.06]"
      >
        <span className="grid h-7 w-7 place-items-center rounded-full bg-[#292524] text-[11px] font-semibold tracking-wide text-[var(--header-fg)]">
          {iniciais(nome)}
        </span>
        <span className="hidden max-w-[10rem] truncate text-sm md:inline">{nome.split(' ')[0]}</span>
        <ChevronDown size={14} className="text-[var(--header-muted)]" aria-hidden />
      </button>
      {aberto && (
        <div
          role="menu"
          className="absolute right-0 top-[calc(100%+8px)] z-50 w-64 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)] shadow-[var(--sombra-2)]"
        >
          <div className="border-b border-[var(--border)] px-4 py-3">
            <p className="truncate text-sm font-semibold">{nome}</p>
            <p className="truncate text-xs text-[var(--muted)]">{email}</p>
            <p className="mt-2"><span className="selo">{papel}</span></p>
          </div>
          <div className="p-1.5">
            <Link
              role="menuitem"
              href="/conta/senha"
              onClick={() => setAberto(false)}
              className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm hover:bg-[var(--surface-2)]"
            >
              <KeyRound size={15} className="text-[var(--muted)]" aria-hidden /> Trocar senha
            </Link>
            <form action={sair}>
              <button
                role="menuitem"
                type="submit"
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-[var(--surface-2)]"
              >
                <LogOut size={15} className="text-[var(--muted)]" aria-hidden /> Sair
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
