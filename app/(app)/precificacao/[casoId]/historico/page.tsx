// POR QUE O NÚMERO MUDOU (spec v2 §18, fatia 6a) — o histórico de cálculos do caso.
//
// O gate de rota é o layout do módulo (`requirePermission 'precificacao:read'`), igual à
// página do caso. Sem migration: `precificacao_resultados` guarda isto desde a 1a.
//
// A tela NÃO restaura e NÃO exporta cálculo antigo (§18.4). Ressuscitar número velho como se fosse
// atual é a definição do defeito que a 5a e a §17.8 existem para impedir; aqui ele é histórico, e a
// tela o trata como tal.
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { VoltarLink } from '@/components/VoltarLink'
import { getCasoDetalhe, listarHistoricoDoCaso, TETO_HISTORICO } from '../../_lib/queries'
import { explicarPremissa, montarHistorico, VEREDITO_TEXTO } from '../../_lib/historico'
import { fmtBRL, fmtDataHora } from '../../_lib/format'

export const dynamic = 'force-dynamic'

export default async function HistoricoPage({ params }: { params: Promise<{ casoId: string }> }) {
  const { casoId } = await params
  const detalhe = await getCasoDetalhe(casoId)
  if (!detalhe) notFound()

  const resultados = await listarHistoricoDoCaso(casoId)
  const linhas = montarHistorico(resultados, detalhe.caso.input_hash)

  return (
    <div className="space-y-5 pb-10">
      <div className="space-y-1">
        <VoltarLink href={`/precificacao/${casoId}`} label="Voltar para o caso" />
        <h1 className="titulo-pagina">Histórico de cálculos</h1>
        <p className="text-sm text-[var(--muted)]">
          {detalhe.caso.nome} · cada recálculo grava uma linha nova e nunca apaga a anterior.
        </p>
      </div>

      {linhas.length === 0 ? (
        <div className="cartao p-10 text-center text-sm text-[var(--muted)]">
          Este caso ainda não foi calculado nenhuma vez.
        </div>
      ) : (
        <>
          <div className="overflow-x-auto border border-[var(--border)]">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-left text-xs text-[var(--muted)]">
                  <th className="px-3 py-2 font-medium">Quando</th>
                  <th className="px-3 py-2 font-medium">Motor</th>
                  <th className="px-3 py-2 text-right font-medium">Nota hoje</th>
                  <th className="px-3 py-2 text-right font-medium">Na reforma</th>
                  <th className="px-3 py-2 font-medium">Anos sem número</th>
                  <th className="px-3 py-2 font-medium">O que mudou desde o anterior</th>
                </tr>
              </thead>
              <tbody>
                {linhas.map((l, i) => (
                  <tr key={l.id} className={i % 2 === 1 ? 'bg-[var(--surface)]' : undefined}>
                    <td className="px-3 py-2 align-top tabular-nums text-[var(--fg)]">
                      {fmtDataHora(l.calculatedAt)}
                      {/* Os dois selos respondem perguntas diferentes: "é este que vale?" e "a entrada
                          ainda é esta?". Um cálculo pode estar no ar E superado — quando o caso foi
                          editado e ninguém recalculou —, e a tela do caso já pede recálculo nesse estado. */}
                      {l.noAr && (
                        <span className="ml-2 inline-block border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--fg)]">
                          é o que está no ar
                        </span>
                      )}
                      {l.superado && (
                        <span className="ml-2 inline-block border border-[var(--border)] px-1.5 py-0.5 text-[11px] text-[var(--muted)]">
                          entrada superada
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 align-top text-[var(--muted)]">{l.motorCurto}</td>
                    <td className="px-3 py-2 align-top text-right tabular-nums text-[var(--fg)]">
                      {fmtBRL(l.totalHoje)}
                    </td>
                    <td className="px-3 py-2 align-top text-right tabular-nums text-[var(--fg)]">
                      {l.anoFinal == null ? '—' : fmtBRL(l.totalFinal)}
                      {l.anoFinal != null && (
                        <div className="text-[11px] text-[var(--muted)]">em {l.anoFinal}</div>
                      )}
                    </td>
                    <td className="px-3 py-2 align-top text-[var(--muted)]">
                      {/* §17.9 num número: NUNCA somados. "quebrou" e "a lei ainda não fixou" não são a
                          mesma ausência, e um contador único apagaria justamente a distinção que a 17.9
                          acabou de consertar na tela do resultado. */}
                      {l.semNumeroFalha === 0 && l.semNumeroAguardando === 0 ? (
                        <span>nenhum</span>
                      ) : (
                        <>
                          {l.semNumeroFalha > 0 && (
                            <div className="text-amber-800 dark:text-amber-300">
                              {l.semNumeroFalha} com falha
                            </div>
                          )}
                          {l.semNumeroAguardando > 0 && <div>{l.semNumeroAguardando} aguardando a lei</div>}
                        </>
                      )}
                    </td>
                    <td className="px-3 py-2 align-top">
                      {l.veredito == null ? (
                        <span className="text-[var(--muted)]">primeiro cálculo do caso</span>
                      ) : (
                        <>
                          <div className="font-medium text-[var(--fg)]">
                            {VEREDITO_TEXTO[l.veredito].titulo}
                          </div>
                          {/* §19.3: no `premissa_mudou`, quando dá para NOMEAR, o nome substitui a
                              explicação genérica. Quando não dá — nenhuma versão de catálogo diferiu —
                              `explicarPremissa` devolve o texto de inferência por eliminação (§19.4),
                              que é o caso de a própria Calculadora ter mudado sem avisar. */}
                          <div className="mt-0.5 text-xs text-[var(--muted)]">
                            {l.veredito === 'premissa_mudou'
                              ? explicarPremissa(l.mudancasDePremissa)
                              : VEREDITO_TEXTO[l.veredito].explicacao}
                          </div>
                          {l.veredito !== 'nada_mudou' && (
                            <div className="mt-1 text-xs tabular-nums text-[var(--muted)]">
                              Nota hoje: {l.deltaHoje ?? '—'}
                              {l.deltaFinal != null && <> · Na reforma: {l.deltaFinal}</>}
                              {/* A âncora VARIA por cálculo (era 2033 antes da 5b, é 2028 hoje).
                                  Comparar 2033 com 2028 daria um Δ com cara de queda de preço que é só
                                  troca de ano — então, quando ela muda, a tela diz isso em vez de
                                  entregar um número que não quer dizer nada. */}
                              {l.ancoraMudouDe != null && (
                                <> · o ano de referência mudou de {l.ancoraMudouDe} para {l.anoFinal}</>
                              )}
                            </div>
                          )}
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {linhas.length >= TETO_HISTORICO && (
            <p className="text-xs text-[var(--muted)]">
              Mostrando os {TETO_HISTORICO} cálculos mais recentes. Há mais no banco.
            </p>
          )}

          <p className="text-xs text-[var(--muted)]">
            Esta tela não restaura nem exporta cálculo antigo — para levar um número ao papel, recalcule
            e exporte pelo caso.{' '}
            <Link href={`/precificacao/${casoId}`} className="text-[var(--accent)] hover:underline">
              Abrir o caso
            </Link>
          </p>
        </>
      )}
    </div>
  )
}
