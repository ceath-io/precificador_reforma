'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

export interface ItemNav {
  href: string
  rotulo: string
}

/** Abas do cabeçalho. Ativa = texto claro + traço laranja na base da barra. */
export function NavPrincipal({ itens }: { itens: ItemNav[] }) {
  const caminho = usePathname()
  return (
    <nav aria-label="Principal" className="flex h-full items-stretch gap-1 overflow-x-auto">
      {itens.map((item) => {
        const ativo = caminho === item.href || caminho.startsWith(`${item.href}/`)
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={ativo ? 'page' : undefined}
            className={`relative flex items-center whitespace-nowrap px-3 text-sm font-medium transition-colors duration-150 ${
              ativo ? 'text-[var(--header-fg)]' : 'text-[var(--header-muted)] hover:text-[var(--header-fg)]'
            }`}
          >
            {item.rotulo}
            <span
              aria-hidden
              className={`absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-[var(--accent-strong)] transition-opacity duration-150 ${
                ativo ? 'opacity-100' : 'opacity-0'
              }`}
            />
          </Link>
        )
      })}
    </nav>
  )
}
