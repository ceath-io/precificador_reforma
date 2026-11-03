'use client'

// Linha de tabela que abre o registro ao clicar em qualquer ponto dela — é o que as pessoas tentam
// primeiro numa lista. O teclado e o leitor de tela continuam usando os links de verdade da linha
// (nome e "Abrir"); o clique na linha é só um atalho para o mouse.

import { useRouter } from 'next/navigation'
import type { ReactNode } from 'react'

export function LinhaClicavel({ href, children }: { href: string; children: ReactNode }) {
  const router = useRouter()

  function abrir(e: React.MouseEvent<HTMLTableRowElement>) {
    // Clique em algo interativo da própria linha (link, botão de copiar CNPJ) segue o caminho dele.
    if ((e.target as HTMLElement).closest('a, button, input, select, textarea, label')) return
    // Quem arrasta para selecionar texto não quer ser levado embora.
    if (window.getSelection()?.toString()) return
    if (e.ctrlKey || e.metaKey) {
      window.open(href, '_blank', 'noopener')
      return
    }
    router.push(href)
  }

  return (
    <tr className="cursor-pointer" onClick={abrir}>
      {children}
    </tr>
  )
}
