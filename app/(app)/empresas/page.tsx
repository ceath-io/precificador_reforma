import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Building2, Plus, Search } from 'lucide-react'
import { EmpresaDoc } from '@/components/EmpresaDoc'
import { LinhaClicavel } from '@/components/LinhaClicavel'
import { can, requirePermission } from '@/lib/auth'
import { getDb } from '@/lib/db/server'
import { listarEmpresas, type FiltroSituacao } from '@/lib/empresas/repositorio'
import { ROTULO_REGIME } from '@/lib/empresas/validacao'

export const metadata = { title: 'Empresas' }

const SITUACOES: ReadonlyArray<{ valor: FiltroSituacao; rotulo: string }> = [
  { valor: 'ativas', rotulo: 'Ativas' },
  { valor: 'inativas', rotulo: 'Inativas' },
  { valor: 'todas', rotulo: 'Todas' },
]

export default async function PaginaEmpresas({
  searchParams,
}: { searchParams: Promise<{ busca?: string; situacao?: string }> }) {
  try {
    await requirePermission('empresas:read')
  } catch {
    redirect('/precificacao')
  }
  const sp = await searchParams
  const busca = (sp.busca ?? '').slice(0, 100)
  const situacao: FiltroSituacao = SITUACOES.some((s) => s.valor === sp.situacao) ? (sp.situacao as FiltroSituacao) : 'ativas'
  const [empresas, podeEditar] = await Promise.all([
    listarEmpresas(getDb(), { busca, situacao }),
    can('empresas:edit'),
  ])
  const filtrando = busca !== '' || situacao !== 'ativas'

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="titulo-pagina">Empresas</h1>
          <p className="mt-1.5 text-sm text-[var(--muted)]">
            As empresas para as quais você monta casos de precificação.
          </p>
        </div>
        {podeEditar && (
          <Link href="/empresas/nova" className="btn btn-primario">
            <Plus size={16} strokeWidth={2.25} aria-hidden /> Nova empresa
          </Link>
        )}
      </div>

      <form method="get" className="flex flex-wrap items-center gap-3" role="search">
        <div className="relative min-w-[16rem] flex-1">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" aria-hidden />
          <input
            name="busca"
            defaultValue={busca}
            placeholder="Buscar por nome ou CNPJ"
            aria-label="Buscar por nome ou CNPJ"
            className="campo pl-9"
          />
        </div>
        <div className="flex rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] p-0.5" role="group" aria-label="Situação">
          {SITUACOES.map((s) => (
            <button
              key={s.valor}
              type="submit"
              name="situacao"
              value={s.valor}
              aria-pressed={situacao === s.valor}
              className={`h-8 rounded-md px-3 text-sm font-medium transition-colors duration-150 ${
                situacao === s.valor ? 'bg-[var(--fg)] text-[var(--bg)]' : 'text-[var(--muted)] hover:text-[var(--fg)]'
              }`}
            >
              {s.rotulo}
            </button>
          ))}
        </div>
      </form>

      {empresas.length === 0 ? (
        <div className="cartao flex flex-col items-center px-6 py-16 text-center">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
            <Building2 size={20} aria-hidden />
          </span>
          {filtrando ? (
            <>
              <p className="mt-4 font-semibold">Nenhuma empresa encontrada</p>
              <p className="mt-1 max-w-sm text-sm text-[var(--muted)]">Ajuste a busca ou troque a situação.</p>
              <Link href="/empresas" className="btn btn-secundario mt-5">Limpar filtros</Link>
            </>
          ) : (
            <>
              <p className="mt-4 font-semibold">Nenhuma empresa cadastrada</p>
              <p className="mt-1 max-w-sm text-sm text-[var(--muted)]">
                Todo caso de precificação pertence a uma empresa. Cadastre a primeira para começar.
              </p>
              {podeEditar && (
                <Link href="/empresas/nova" className="btn btn-primario mt-5">
                  <Plus size={16} strokeWidth={2.25} aria-hidden /> Cadastrar empresa
                </Link>
              )}
            </>
          )}
        </div>
      ) : (
        <div className="cartao overflow-x-auto">
          <table className="tabela min-w-[48rem]">
            <thead>
              <tr>
                <th scope="col">Empresa</th>
                <th scope="col">CNPJ</th>
                <th scope="col">Regime</th>
                <th scope="col">Local</th>
                <th scope="col" className="text-right">Casos</th>
                <th scope="col"><span className="sr-only">Situação</span></th>
              </tr>
            </thead>
            <tbody>
              {empresas.map((e) => (
                <LinhaClicavel key={e.id} href={`/empresas/${e.id}`}>
                  <td className="max-w-[22rem]">
                    <Link href={`/empresas/${e.id}`} className="font-medium hover:text-[var(--accent)] hover:underline">
                      {e.razao_social}
                    </Link>
                    {e.nome_fantasia && <p className="truncate text-xs text-[var(--muted)]">{e.nome_fantasia}</p>}
                  </td>
                  <td><EmpresaDoc cnpj={e.cnpj} /></td>
                  <td className="whitespace-nowrap">
                    {e.regime_tributario ? ROTULO_REGIME[e.regime_tributario] : <span className="text-[var(--muted)]">Não informado</span>}
                  </td>
                  <td className="whitespace-nowrap text-[var(--muted)]">
                    {[e.municipio, e.uf].filter(Boolean).join(' / ') || '—'}
                  </td>
                  <td className="text-right tabular">{e.casos}</td>
                  <td className="text-right">{!e.ativa && <span className="selo">Inativa</span>}</td>
                </LinhaClicavel>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {empresas.length > 0 && (
        <p className="text-xs text-[var(--muted)]">
          {empresas.length} {empresas.length === 1 ? 'empresa' : 'empresas'}
        </p>
      )}
    </div>
  )
}
