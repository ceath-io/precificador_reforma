// A tabela de casos — a mesma na lista geral (/precificacao) e na página de cada empresa.
// Cada linha abre o caso com o último cálculo: clicando em qualquer ponto dela, no nome ou em "Abrir".

import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { EmpresaDoc } from '@/components/EmpresaDoc'
import { LinhaClicavel } from '@/components/LinhaClicavel'
import type { CasoListItem } from '../_lib/types'
import { NATUREZA_LABEL, OBJETIVO_LABEL, REGIME_LABEL, STATUS_CASO_LABEL, fmtBRL, fmtData } from '../_lib/format'

export function TabelaCasos({ casos, mostrarEmpresa = true }: { casos: CasoListItem[]; mostrarEmpresa?: boolean }) {
  return (
    <div className="cartao overflow-x-auto">
      <table className={`tabela ${mostrarEmpresa ? 'min-w-[68rem]' : 'min-w-[52rem]'}`}>
        <thead>
          <tr>
            <th scope="col">Produto</th>
            {mostrarEmpresa && <th scope="col">Empresa</th>}
            <th scope="col">Regime</th>
            <th scope="col">Naturezas</th>
            {/* 5a (§16.6): o TOTAL DA NOTA, não o preço econômico — na reforma o IVA sai de dentro
                do preço e vai por fora, então só o total é comparável entre os dois mundos.
                5b (§17.4): o ano da 2ª coluna VARIA por caso (é o último calculável), então ele vai
                na célula, não no cabeçalho — enquanto o Senado não fixar 2029+, é 2028. */}
            <th scope="col" className="text-right">Nota hoje</th>
            <th scope="col" className="text-right">Na reforma</th>
            <th scope="col" className="text-right">Δ</th>
            <th scope="col">Status</th>
            <th scope="col">Atualizado</th>
            <th scope="col"><span className="sr-only">Abrir</span></th>
          </tr>
        </thead>
        <tbody>
          {casos.map((c) => {
            const st = STATUS_CASO_LABEL[c.status]
            const href = `/precificacao/${c.id}`
            return (
              <LinhaClicavel key={c.id} href={href}>
                <td className="max-w-[18rem]">
                  <Link href={href} className="font-medium hover:text-[var(--accent)] hover:underline">
                    {c.nome}
                  </Link>
                  <div className="text-xs text-[var(--muted)]">{OBJETIVO_LABEL[c.objetivo]}</div>
                </td>
                {mostrarEmpresa && (
                  <td className="max-w-[16rem]">
                    <div className="truncate">{c.empresa?.nome_empresa ?? '—'}</div>
                    <EmpresaDoc cnpj={c.empresa?.cnpj} />
                  </td>
                )}
                <td className="whitespace-nowrap">{REGIME_LABEL[c.regime_vendedor]}</td>
                <td className="text-[var(--muted)]">
                  {c.naturezas.map((n) => NATUREZA_LABEL[n]).join(' + ') || '—'}
                </td>
                {/* Sem número honesto vai TRAÇO + o motivo em texto: número esmaecido é lido
                    como número (§16.3). O chip diz por quê. */}
                {c.resumo.mostraNumero ? (
                  <>
                    <td className="whitespace-nowrap text-right tabular">{fmtBRL(c.resumo.totalHoje)}</td>
                    <td className="whitespace-nowrap text-right tabular" title={c.resumo.motivoFinal ?? undefined}>
                      {c.resumo.totalFinal == null ? '—' : fmtBRL(c.resumo.totalFinal)}
                      {c.resumo.anoFinal != null && (
                        <div className="text-[11px] text-[var(--muted)]">em {c.resumo.anoFinal}</div>
                      )}
                    </td>
                    <td className="whitespace-nowrap text-right tabular text-[var(--muted)]">
                      {c.resumo.deltaPct ?? '—'}
                      {c.resumo.chip && <span className="selo ml-2">{c.resumo.chip}</span>}
                    </td>
                  </>
                ) : (
                  <td className="text-right text-[var(--muted)]" colSpan={3}>
                    —{c.resumo.chip && <span className="selo ml-2">{c.resumo.chip}</span>}
                  </td>
                )}
                <td><span className={st.cls}>{st.label}</span></td>
                <td className="whitespace-nowrap text-[var(--muted)] tabular">{fmtData(c.updated_at)}</td>
                <td className="w-0 text-right">
                  <Link href={href} className="btn btn-secundario h-8 px-3" aria-label={`Abrir ${c.nome}`}>
                    Abrir <ChevronRight size={15} aria-hidden />
                  </Link>
                </td>
              </LinhaClicavel>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
