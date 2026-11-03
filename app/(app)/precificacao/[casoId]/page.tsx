import Link from 'next/link'
import { notFound } from 'next/navigation'
import { z } from 'zod'
import { can } from '@/lib/auth'
import { VoltarLink } from '@/components/VoltarLink'
import { EmpresaDoc } from '@/components/EmpresaDoc'
import { ENGINE_VERSION_PRECO_OPERACAO } from '@/lib/fiscal/motor/preco-operacao/colunas'
import { getCasoDetalhe, listarEntradasNfeDaEmpresa } from '../_lib/queries'
import { MUNICIPIO_PADRAO_PREMISSA } from '../_lib/precificacao-run'
import { REGIME_LABEL, STATUS_CASO_LABEL } from '../_lib/format'
import { CasoEditor } from '../_components/CasoEditor'

export const dynamic = 'force-dynamic'

// O gate de rota é o layout do módulo (requirePermission 'precificacao:read').
export default async function CasoPrecificacaoPage({ params }: { params: Promise<{ casoId: string }> }) {
  const { casoId } = await params
  if (!z.string().uuid().safeParse(casoId).success) notFound()
  const detalhe = await getCasoDetalhe(casoId)
  if (!detalhe) notFound()

  // Compras da empresa p/ o picker "Adicionar da NF-e" (fatia 1b) — em paralelo com o can().
  const [podeEditarPerm, entradasNfe] = await Promise.all([
    can('precificacao:edit'),
    listarEntradasNfeDaEmpresa(detalhe.caso.empresa_id),
  ])
  // Arquivado é terminal: some a edição mesmo p/ quem tem a permissão (a função SQL devolve CASO_ARQUIVADO).
  const podeEditar = podeEditarPerm && detalhe.caso.status !== 'arquivado'
  const st = STATUS_CASO_LABEL[detalhe.caso.status]

  return (
    <div className="space-y-6 pb-10">
      <div className="space-y-3">
        <VoltarLink href="/precificacao" label="Casos" />
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="titulo-pagina">{detalhe.caso.nome}</h1>
          <span className={st.cls}>{st.label}</span>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          {detalhe.empresa ? (
            <Link href={`/empresas/${detalhe.empresa.id}`} className="font-medium hover:text-[var(--accent)] hover:underline">
              {detalhe.empresa.nome_empresa}
            </Link>
          ) : (
            <span className="text-[var(--muted)]">Empresa não encontrada</span>
          )}
          <EmpresaDoc cnpj={detalhe.empresa?.cnpj} />
          <span className="text-[var(--muted)]">· {REGIME_LABEL[detalhe.caso.regime_vendedor]}</span>
        </div>
      </div>

      {detalhe.resultadoDesatualizado && (
        <p className="alerta alerta-aviso">O resultado abaixo é de uma versão anterior dos dados — recalcule.</p>
      )}

      <CasoEditor
        detalhe={detalhe}
        podeEditar={podeEditar}
        entradasNfe={entradasNfe}
        podeExportar
        engineAtual={ENGINE_VERSION_PRECO_OPERACAO}
        municipioPadrao={MUNICIPIO_PADRAO_PREMISSA}
      />
    </div>
  )
}
