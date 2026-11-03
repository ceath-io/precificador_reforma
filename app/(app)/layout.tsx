import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { type ReactNode } from 'react'
import { Cabecalho } from '@/components/shell/Cabecalho'
import { getUsuario } from '@/lib/auth'

export default async function LayoutAreaLogada({ children }: { children: ReactNode }) {
  const usuario = await getUsuario()
  if (!usuario) redirect('/login')

  // Senha provisória (criada/redefinida pelo admin): nenhuma tela antes de trocar. As actions também
  // recusam (requirePermission) — esta é só a camada de navegação.
  const caminho = (await headers()).get('x-caminho') ?? ''
  if (usuario.deve_trocar_senha && caminho !== '/conta/senha') redirect('/conta/senha')

  return (
    <div className="flex min-h-screen flex-col">
      <Cabecalho nome={usuario.nome} email={usuario.email} papel={usuario.papel} />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">{children}</main>
    </div>
  )
}
