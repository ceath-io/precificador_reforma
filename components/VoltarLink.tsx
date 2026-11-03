import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'

interface Props {
  /** Destino — base do módulo ou passo anterior (ex.: "/contratos", "/orcamentos/123"). */
  href: string
  /** Rótulo do link. Padrão: "Voltar". Ex.: "Voltar para contratos". */
  label?: string
  className?: string
}

/**
 * Link de retorno padrão do sistema — leva à base do módulo ou ao passo anterior.
 * Server-component safe (apenas renderiza um <Link>); usável em páginas server e
 * em componentes client. Estilo coerente com a identidade (cantos retos, cores da
 * marca via tokens). Use no topo das telas de detalhe / novo / sub-passos.
 */
export function VoltarLink({ href, label = 'Voltar', className = '' }: Props) {
  return (
    <Link
      href={href}
      className={`inline-flex items-center gap-1.5 text-sm text-[var(--muted)] hover:text-[var(--fg)] transition-colors ${className}`}
    >
      <ArrowLeft className="w-4 h-4" aria-hidden="true" />
      {label}
    </Link>
  )
}

export default VoltarLink
