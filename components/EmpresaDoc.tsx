'use client'

// CNPJ da empresa nas listas: exibe com máscara (fácil de ler) e copia sem pontuação (fácil de colar).

import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { montarDoc } from '@/lib/empresa/doc'

interface Props {
  cnpj: string | null | undefined
  cpf?: string | null | undefined
  className?: string
}

export function EmpresaDoc({ cnpj, cpf, className }: Props) {
  const [copiado, setCopiado] = useState(false)
  const { texto, raw, tipo } = montarDoc(null, cnpj, cpf)

  async function copiar(e: React.MouseEvent) {
    e.preventDefault()
    e.stopPropagation()
    if (!raw) return
    try {
      await navigator.clipboard.writeText(raw)
      setCopiado(true)
      window.setTimeout(() => setCopiado(false), 1200)
    } catch {
      /* clipboard indisponível (http sem TLS, permissão negada) — o texto continua selecionável */
    }
  }

  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap text-xs text-[var(--muted)] tabular ${className ?? ''}`}>
      <span className="truncate">{texto}</span>
      {raw && (
        <button
          type="button"
          onClick={copiar}
          aria-label={`Copiar ${tipo === 'cpf' ? 'CPF' : 'CNPJ'} sem pontuação`}
          title={copiado ? 'Copiado' : 'Copiar sem pontuação'}
          className="inline-flex shrink-0 items-center rounded p-0.5 text-[var(--muted)] opacity-60 transition-opacity hover:text-[var(--accent)] hover:opacity-100"
        >
          {copiado ? <Check size={12} className="text-[var(--ok-fg)]" /> : <Copy size={12} />}
        </button>
      )}
    </span>
  )
}
