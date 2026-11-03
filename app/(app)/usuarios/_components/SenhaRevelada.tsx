'use client'

import { useState } from 'react'
import { Check, Copy } from 'lucide-react'

/** Senha provisória mostrada UMA vez: depois de fechar, ninguém (nem o admin) consegue vê-la de novo. */
export function SenhaRevelada({ email, senha, aoFechar }: { email: string; senha: string; aoFechar: () => void }) {
  const [copiado, setCopiado] = useState(false)
  return (
    <div role="status" className="alerta alerta-ok space-y-3">
      <p>
        Senha provisória de <strong>{email}</strong>. Repasse por um canal seguro. Ela não aparece de novo, e a
        pessoa vai trocá-la no primeiro acesso.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <code className="rounded-md border border-[var(--ok-border)] bg-[var(--surface)] px-3 py-1.5 text-base font-semibold tracking-wider text-[var(--fg)]">
          {senha}
        </code>
        <button
          type="button"
          className="btn btn-secundario h-8"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(senha)
              setCopiado(true)
            } catch {
              /* sem clipboard (http): a senha segue selecionável */
            }
          }}
        >
          {copiado ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
          {copiado ? 'Copiada' : 'Copiar'}
        </button>
        <button type="button" className="btn btn-fantasma h-8" onClick={aoFechar}>Já repassei</button>
      </div>
    </div>
  )
}
