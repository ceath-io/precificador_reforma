import Link from 'next/link'
import { Calculator, Plus } from 'lucide-react'
import { can } from '@/lib/auth'
import { listarCasos } from './_lib/queries'
import { TabelaCasos } from './_components/TabelaCasos'

export const dynamic = 'force-dynamic'

export default async function PrecificacaoPage() {
  const [casos, podeEditar] = await Promise.all([listarCasos(), can('precificacao:edit')])

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="titulo-pagina">Casos de precificação</h1>
          <p className="mt-1.5 text-sm text-[var(--muted)]">
            Preço de venda hoje × Reforma (2026→2033), a partir do custo real da operação. Abra um caso para
            ver o último cálculo, o histórico e exportar o PDF.
          </p>
        </div>
        {podeEditar && (
          <Link href="/precificacao/novo" className="btn btn-primario">
            <Plus size={16} strokeWidth={2.25} aria-hidden /> Novo caso
          </Link>
        )}
      </div>

      {casos.length === 0 ? (
        <div className="cartao flex flex-col items-center px-6 py-16 text-center">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
            <Calculator size={20} aria-hidden />
          </span>
          <p className="mt-4 font-semibold">Nenhum caso de precificação ainda</p>
          <p className="mt-1 max-w-md text-sm text-[var(--muted)]">
            Um caso é um produto ou serviço de uma empresa: o custo da compra, os créditos e o preço de venda
            hoje e em cada ano da transição.
          </p>
          {podeEditar && (
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <Link href="/precificacao/novo" className="btn btn-primario">
                <Plus size={16} strokeWidth={2.25} aria-hidden /> Criar o primeiro caso
              </Link>
              <Link href="/empresas" className="btn btn-secundario">Ver empresas</Link>
            </div>
          )}
        </div>
      ) : (
        <TabelaCasos casos={casos} />
      )}
    </>
  )
}
