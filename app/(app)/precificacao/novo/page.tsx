import Link from 'next/link'
import { redirect } from 'next/navigation'
import { can } from '@/lib/auth'
import { VoltarLink } from '@/components/VoltarLink'
import { listarEmpresasParaPrecificacao, regimeInicialDaEmpresa } from '../_lib/queries'
import type { RegimeVendedor } from '../_lib/types'
import { NovoCasoForm } from '../_components/NovoCasoForm'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Novo caso' }

export default async function NovoCasoPage({ searchParams }: { searchParams: Promise<{ empresa?: string }> }) {
  if (!(await can('precificacao:edit'))) redirect('/precificacao')

  const [empresas, { empresa }, podeCadastrar] = await Promise.all([
    listarEmpresasParaPrecificacao(),
    searchParams,
    can('empresas:edit'),
  ])
  // regimeInicialDaEmpresa vive nas queries (server-only) — pré-computa o mapa e passa ao form client.
  const regimeSugerido: Record<string, RegimeVendedor | null> = Object.fromEntries(
    empresas.map((e) => [e.id, regimeInicialDaEmpresa(e.regime_tributario)]),
  )

  return (
    <div className="mx-auto max-w-3xl space-y-6 pb-10">
      <VoltarLink href="/precificacao" label="Casos" />
      <div>
        <h1 className="titulo-pagina">Novo caso de precificação</h1>
        <p className="mt-1.5 text-sm text-[var(--muted)]">
          Escolha a empresa e dê um nome ao produto — o caso é criado com uma linha de custo inicial
          para você editar na tela seguinte.
        </p>
      </div>
      {empresas.length === 0 && podeCadastrar && (
        <p className="alerta alerta-aviso">
          Nenhuma empresa ativa cadastrada.{' '}
          <Link href="/empresas/nova" className="font-semibold underline">Cadastre a primeira empresa</Link> para criar o caso.
        </p>
      )}
      <NovoCasoForm empresas={empresas} regimeSugerido={regimeSugerido} empresaInicial={empresa} />
    </div>
  )
}
