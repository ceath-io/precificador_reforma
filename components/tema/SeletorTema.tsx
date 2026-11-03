'use client'

import { Monitor, Moon, Sun } from 'lucide-react'
import { useTema, type Tema } from './ThemeProvider'

const OPCOES: ReadonlyArray<{ valor: Tema; rotulo: string; Icone: typeof Sun }> = [
  { valor: 'claro', rotulo: 'Tema claro', Icone: Sun },
  { valor: 'escuro', rotulo: 'Tema escuro', Icone: Moon },
  { valor: 'sistema', rotulo: 'Seguir o sistema', Icone: Monitor },
]

/** Controle segmentado de 3 posições (claro · escuro · sistema) — vive no cabeçalho preto. */
export function SeletorTema() {
  const { tema, definirTema } = useTema()
  return (
    <div
      role="radiogroup"
      aria-label="Tema da interface"
      className="flex items-center rounded-full border border-[var(--header-border)] bg-white/[0.04] p-0.5"
    >
      {OPCOES.map(({ valor, rotulo, Icone }) => {
        const ativo = tema === valor
        return (
          <button
            key={valor}
            type="button"
            role="radio"
            aria-checked={ativo}
            aria-label={rotulo}
            title={rotulo}
            onClick={() => definirTema(valor)}
            className={`grid h-7 w-7 place-items-center rounded-full transition-colors duration-150 ${
              ativo
                ? 'bg-[var(--accent-strong)] text-[var(--accent-fg)]'
                : 'text-[var(--header-muted)] hover:text-[var(--header-fg)]'
            }`}
          >
            <Icone size={14} strokeWidth={2.25} aria-hidden />
          </button>
        )
      })}
    </div>
  )
}
