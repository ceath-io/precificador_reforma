import Image from 'next/image'
import Link from 'next/link'
import { SeletorTema } from '@/components/tema/SeletorTema'
import { ROTULO_PAPEL, papelTem, type Papel } from '@/lib/auth/permissoes'
import { PRODUTO_NOME } from '@/lib/marca/organizacao'
import { MenuUsuario } from './MenuUsuario'
import { NavPrincipal, type ItemNav } from './NavPrincipal'

/** Barra preta da InovaSala — igual nos dois temas. O menu só lista o que o papel pode abrir. */
export function Cabecalho({ nome, email, papel }: { nome: string; email: string; papel: Papel }) {
  const itens: ItemNav[] = [{ href: '/precificacao', rotulo: 'Casos' }]
  if (papelTem(papel, 'empresas:read')) itens.push({ href: '/empresas', rotulo: 'Empresas' })
  if (papelTem(papel, 'usuarios:admin')) itens.push({ href: '/usuarios', rotulo: 'Usuários' })

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--header-border)] bg-[var(--header-bg)] text-[var(--header-fg)]">
      <div className="mx-auto flex h-14 max-w-7xl items-stretch gap-6 px-4 sm:px-6 lg:px-8">
        <Link href="/precificacao" className="flex shrink-0 items-center gap-3" aria-label={`${PRODUTO_NOME} · InovaSala — início`}>
          <Image src="/marca/inovasala-wordmark-branco.png" alt="" width={480} height={69} priority className="h-[15px] w-auto" />
          {/* No celular estreito o nome do produto sai: logo + tema + avatar já ocupam a barra. */}
          <span aria-hidden className="hidden h-5 w-px bg-[var(--header-border)] min-[440px]:block" />
          <span className="hidden font-display text-[0.9375rem] font-semibold tracking-[-0.01em] min-[440px]:inline">{PRODUTO_NOME}</span>
        </Link>
        <div className="hidden min-w-0 flex-1 sm:block">
          <NavPrincipal itens={itens} />
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
          <SeletorTema />
          <MenuUsuario nome={nome} email={email} papel={ROTULO_PAPEL[papel]} />
        </div>
      </div>
      <div className="h-11 border-t border-[var(--header-border)] px-2 sm:hidden">
        <NavPrincipal itens={itens} />
      </div>
    </header>
  )
}
