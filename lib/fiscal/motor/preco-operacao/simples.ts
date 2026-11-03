// Alíquotas do SIMPLES NACIONAL p/ PRECIFICAÇÃO POR OPERAÇÃO (spec v2 §5.1/§5.2, AC-103) — PURO/determinístico.
// HOJE o tributo INCLUDED do vendedor Simples é o DAS efetivo da faixa (§5.1). Na reforma, o "Simples POR FORA"
// (§5.2) subtrai do DAS as PARCELAS da alíquota efetiva dos tributos que SAEM do DAS — PIS, COFINS e IPI
// (2027, corte seco — §13.3 S2, Anexo II), ICMS × (1 − fracaoIcmsVigente) (2029→2033, ADCT 128) e ISS ×
// (1 − fracaoIssVigente) (2029→2033, ADCT 129 — §14.3 S3, Anexos III/IV/V) — e o
// comprador B2B de vendedor Simples credita HOJE
// `preço × parcela ICMS` (LC 123 art. 23; §5.5). Este arquivo NÃO recalcula nada: delega a `calcularSimples`
// (regimes/simples.ts — TABELA do catálogo injetada, NUNCA hardcoded) e só converte as strings-fração do
// resultado em Rate (round-trip EXATO: `rateStr` imprime até 10 casas = escala do Rate; cada parcela já é
// alíq. efetiva × repartição com UM arredondamento, G02/G04). A receita do mês é um DUMMY > 0: as alíquotas
// (efetiva e por tributo) independem dela — só o DAS em R$ (que aqui não interessa) depende.
// Regras:
//  • tributo AUSENTE da repartição do anexo (ex.: ICMS no Anexo III) ou com repartição 0 (ICMS na 6ª faixa —
//    sublimite, LC 123 art. 13-A) → parcela = Rate 0; `sublimiteExcedido=true` avisa que o ICMS é recolhido
//    FORA do DAS (o chamador trata/avisa — a carga total não é o DAS).
//  • erros do motor (`SimplesInputInvalido`: RBT12 negativo/acima da última faixa, anexo desconhecido,
//    catálogo inconsistente) PROPAGAM — sem fallback silencioso (v1 §12).
import { Money, Rate } from '../money'
import { calcularSimples } from '../regimes/simples'
import type { AnexoSimples, LinhaTributoSimples, TabelaSimples } from '../regimes/simples'
import type { AliquotasSimplesPrecificacao } from './tipos'

/** Receita dummy: as alíquotas efetivas (DAS e por tributo) não dependem dela — só o valor em R$, não usado. */
const RECEITA_DUMMY = Money.fromDecimalString('100.00')

type TributoRepartido = 'ICMS' | 'PIS' | 'COFINS' | 'IPI' | 'ISS'

/** Parcela da alíquota efetiva de um tributo da repartição (ausente → 0, ex.: ICMS fora do DAS). */
function parcelaDe(linhas: LinhaTributoSimples[], tributo: TributoRepartido): Rate {
  const linha = linhas.find((l) => l.tributo === tributo)
  return linha ? Rate.fromFractionString(linha.aliquotaEfetiva) : Rate.fromScaled(BigInt(0))
}

/**
 * DAS efetivo da faixa (tributo INCLUDED de hoje) + parcelas ICMS/PIS/COFINS/IPI/ISS da repartição (o que sai
 * do DAS na reforma, Simples por fora) + faixa e flag de sublimite — a partir da tabela do catálogo e do RBT12.
 * S2 (§13.3): a parcela de IPI existe SÓ na repartição do Anexo II (indústria) — anexos sem IPI na tabela
 * devolvem Rate 0 (mesma regra do ICMS ausente), e ela sai do DAS por-fora em corte seco a partir de 2027.
 * S3 (§14.3): a parcela de ISS existe nas repartições dos Anexos III/IV/V (serviço) — mesma mecânica de
 * ausente → 0; sai do DAS por-fora GRADUAL (× (1 − fracaoIssVigente), ADCT 129 — ≠ corte seco do IPI).
 * Teto ISS 5%/rateio da 5ª faixa e sublimite (repartição 0) já vêm resolvidos do motor de regimes: a linha
 * ISS de `calcularSimples` traz a alíquota efetiva JÁ travada/zerada — aqui só se converte (AC-304).
 */
export function aliquotasSimplesPrecificacao(
  tabela: TabelaSimples, anexo: AnexoSimples, rbt12: Money,
): AliquotasSimplesPrecificacao {
  const res = calcularSimples(tabela, { anexo, rbt12, receitaMes: RECEITA_DUMMY })
  return {
    faixa: res.faixa,
    aliqEfetiva: Rate.fromFractionString(res.aliquotaEfetiva),
    parcelaIcms: parcelaDe(res.linhas, 'ICMS'),
    parcelaPis: parcelaDe(res.linhas, 'PIS'),
    parcelaCofins: parcelaDe(res.linhas, 'COFINS'),
    parcelaIpi: parcelaDe(res.linhas, 'IPI'),
    parcelaIss: parcelaDe(res.linhas, 'ISS'),
    sublimiteExcedido: res.sublimiteExcedido,
  }
}
