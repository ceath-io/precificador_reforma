import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { z } from 'zod'
import { EmpresaDoc } from '@/components/EmpresaDoc'
import { VoltarLink } from '@/components/VoltarLink'
import { can, requirePermission } from '@/lib/auth'
import { getDb } from '@/lib/db/server'
import { obterEmpresa } from '@/lib/empresas/repositorio'
import { listarCasos } from '../../precificacao/_lib/queries'
import { TabelaCasos } from '../../precificacao/_components/TabelaCasos'
import { FormEmpresa } from '../_components/FormEmpresa'
import { BotaoSituacao } from './BotaoSituacao'

export const metadata = { title: 'Empresa' }

export default async function PaginaEmpresa({
  params, searchParams,
}: { params: Promise<{ id: string }>; searchParams: Promise<{ criada?: string }> }) {
  try {
    await requirePermission('empresas:read')
  } catch {
    redirect('/precificacao')
  }
  const { id } = await params
  if (!z.string().uuid().safeParse(id).success) notFound()
  const [empresa, podeEditar, podeVerCasos, sp] = await Promise.all([
    obterEmpresa(getDb(), id), can('empresas:edit'), can('precificacao:read'), searchParams,
  ])
  if (!empresa) notFound()
  const casos = podeVerCasos ? await listarCasos({ empresaId: empresa.id }) : []

  return (
    <div className="space-y-6">
      <VoltarLink href="/empresas" label="Empresas" />
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="titulo-pagina">{empresa.razao_social}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <EmpresaDoc cnpj={empresa.cnpj} />
            {empresa.ativa ? <span className="selo selo-ok">Ativa</span> : <span className="selo">Inativa</span>}
          </div>
        </div>
        {empresa.ativa && (
          <Link href={`/precificacao/novo?empresa=${empresa.id}`} className="btn btn-secundario">
            Novo caso para esta empresa
          </Link>
        )}
      </div>

      {sp.criada === '1' && <p role="status" className="alerta alerta-ok">Empresa cadastrada.</p>}

      {podeVerCasos && (
        <section className="space-y-3" aria-labelledby="titulo-casos">
          <h2 id="titulo-casos" className="text-sm font-semibold">
            Casos de precificação <span className="font-normal text-[var(--muted)]">· {casos.length}</span>
          </h2>
          {casos.length > 0 ? (
            <TabelaCasos casos={casos} mostrarEmpresa={false} />
          ) : (
            <p className="cartao px-6 py-5 text-sm text-[var(--muted)]">
              Nenhum caso para esta empresa ainda.
              {empresa.ativa && ' Use “Novo caso para esta empresa” para calcular o primeiro preço.'}
            </p>
          )}
        </section>
      )}

      <section className="max-w-3xl space-y-3" aria-labelledby="titulo-cadastro">
        <h2 id="titulo-cadastro" className="text-sm font-semibold">Dados cadastrais</h2>
        <div className="cartao p-6 sm:p-8">
          <FormEmpresa
            empresaId={empresa.id}
            podeEditar={podeEditar}
            iniciais={{
              razao_social: empresa.razao_social,
              nome_fantasia: empresa.nome_fantasia ?? '',
              cnpj: empresa.cnpj,
              regime_tributario: empresa.regime_tributario ?? '',
              uf: empresa.uf ?? '',
              municipio: empresa.municipio ?? '',
              municipio_ibge: empresa.municipio_ibge ?? '',
              inscricao_estadual: empresa.inscricao_estadual ?? '',
              observacoes: empresa.observacoes ?? '',
            }}
          />
        </div>
      </section>

      {podeEditar && (
        <section className="cartao max-w-3xl p-6 sm:p-8" aria-labelledby="titulo-situacao">
          <h2 id="titulo-situacao" className="text-sm font-semibold">Situação</h2>
          <p className="mb-4 mt-1 text-sm text-[var(--muted)]">
            Empresas não são apagadas: os casos e cálculos guardados dependem delas. Inative quando deixar de atender.
          </p>
          <BotaoSituacao id={empresa.id} ativa={empresa.ativa} />
        </section>
      )}
    </div>
  )
}
