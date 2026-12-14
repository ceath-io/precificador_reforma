// Alíquotas do SIMPLES NACIONAL p/ PRECIFICAÇÃO POR OPERAÇÃO (spec v2 §5.1/§5.2, AC-103) — PURO/determinístico.
// HOJE o tributo INCLUDED do vendedor Simples é o DAS efetivo da faixa (§5.1). Na reforma, o "Simples POR FORA"
// (§5.2) subtrai do DAS as PARCELAS da alíquota efetiva dos tributos que SAEM do DAS — PIS, COFINS e IPI
// (2027, corte seco — §13.3 S2, Anexo II), ICMS × (1 − fracaoIcmsVigente) (2029→2033, ADCT 128) e ISS ×
// (1 − fracaoIssVigente) (2029→2033, ADCT 129 — §14.3 S3, Anexos III/IV/V) — e o
// [6i, D-6i-5: a conta do DAS por ano mora em `dasDoAno`, abaixo; o IPI não "sai" mais em 2027 porque a indústria
// passa ao Anexo I, que não o tem.]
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
import { Money, Rate, RATE_SCALE, divRound } from '../money'
import { fracaoIcmsVigente, fracaoIssVigente, pisCofinsVigente } from '../reforma-transicao'
import { calcularSimples } from '../regimes/simples'
import type { AnexoSimples, LinhaTributoSimples, TabelaSimples } from '../regimes/simples'
import type { AliquotasSimplesPrecificacao, RegimeItem } from './tipos'

const RATE_UNIT = BigInt(10) ** RATE_SCALE // 1,0 em escala 10
const RATE_ZERO = Rate.fromScaled(BigInt(0))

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
 * devolvem Rate 0 (mesma regra do ICMS ausente). De 2027 em diante a indústria vai ao Anexo I (6i, `desde2027`).
 * S3 (§14.3): a parcela de ISS existe nas repartições dos Anexos III/IV/V (serviço) — mesma mecânica de
 * ausente → 0; sai do DAS por-fora GRADUAL (× (1 − fracaoIssVigente), ADCT 129 — ≠ corte seco do IPI).
 * Teto ISS 5%/rateio da 5ª faixa e sublimite (repartição 0) já vêm resolvidos do motor de regimes: a linha
 * ISS de `calcularSimples` traz a alíquota efetiva JÁ travada/zerada — aqui só se converte (AC-304).
 */
export function aliquotasSimplesPrecificacao(
  tabela: TabelaSimples, anexo: AnexoSimples, rbt12: Money,
): AliquotasSimplesPrecificacao {
  const daTabela = aliquotasDaTabela(tabela, anexo, rbt12)
  return anexo === 'II' ? { ...daTabela, desde2027: aliquotasDaTabela(tabela, 'I', rbt12) } : daTabela
}

function aliquotasDaTabela(tabela: TabelaSimples, anexo: AnexoSimples, rbt12: Money): AliquotasSimplesPrecificacao {
  const res = calcularSimples(tabela, { anexo, rbt12, receitaMes: RECEITA_DUMMY })
  // 6i: com o teto do ISS aplicado, as parcelas efetivas não bastam para repartir o DAS de 2029 em diante — o teto
  // cai com a régua do ADCT 129 e a diferença volta às participações DA TABELA (ver parcelaIbsCbsNoDas)
  const teto = tabela.anexos[anexo].tetoIss
  const reparticao = tabela.anexos[anexo].faixas.find((f) => f.faixa === res.faixa)?.reparticao
  const participacao = (tributo: TributoRepartido): Rate => Rate.fromFractionString(reparticao?.[tributo] ?? '0')
  return {
    faixa: res.faixa,
    aliqEfetiva: Rate.fromFractionString(res.aliquotaEfetiva),
    parcelaIcms: parcelaDe(res.linhas, 'ICMS'),
    parcelaPis: parcelaDe(res.linhas, 'PIS'),
    parcelaCofins: parcelaDe(res.linhas, 'COFINS'),
    parcelaIpi: parcelaDe(res.linhas, 'IPI'),
    parcelaIss: parcelaDe(res.linhas, 'ISS'),
    sublimiteExcedido: res.sublimiteExcedido,
    ...(res.tetoIssAplicado && teto
      ? {
          tetoIss: {
            fixo: Rate.fromFractionString(teto.issEfetivoFixo),
            participacaoIss: participacao('ISS'),
            participacaoPisCofins: Rate.fromScaled(participacao('PIS').scaled + participacao('COFINS').scaled),
          },
        }
      : {}),
  }
}

/**
 * 6i (D-6i-5) — a tabela que vale no ano. De 2027 em diante a venda de mercadoria industrializada é tributada pelo
 * Anexo I (LC 123 art. 18 §4º I e §5º, red. do art. 517 da LC 214, com efeito pelo art. 544 III); o Anexo II fica só
 * para o produto com IPI mantido (ADCT 126 III "a", a Zona Franca), fora do escopo do motor. Vale para o DAS da própria
 * empresa e para o crédito na compra do fornecedor.
 */
export function aliquotasDoAno(s: AliquotasSimplesPrecificacao, ano: number): AliquotasSimplesPrecificacao {
  return (pisCofinsVigente(ano) ? undefined : s.desde2027) ?? s
}

/**
 * 6i (D-6i-5) — o que a receita em ST ou monofásica NÃO recolhe no DAS em cada ano (LC 123 art. 18 §4º-A I): só o que
 * já foi recolhido por substituto ou de forma concentrada, e só enquanto aquele tributo existe.
 *   ST          → o ICMS que ainda vigora. O IBS que ocupa o lugar dele (2029-2033) ninguém recolheu antes: fica no DAS
 *   monofásico  → o PIS e a COFINS até 2026. As leis do regime concentrado (10.147 e 10.485) são revogadas em 2027
 *                 (LC 214 art. 542 XI e XVI), e a CBS incide na revenda. O combustível continua monofásico (LC 214
 *                 art. 172) e não é tratado aqui
 */
export function segregadoNoAno(s: AliquotasSimplesPrecificacao, regime: RegimeItem, ano: number): Rate {
  const doAno = aliquotasDoAno(s, ano)
  if (regime === 'st') {
    // complemento da parcela que vira IBS (mesma conta, mesmo arredondamento): as duas somam o ICMS inteiro
    const viraIbs = divRound(doAno.parcelaIcms.scaled * (RATE_UNIT - fracaoIcmsVigente(ano).scaled), RATE_UNIT)
    return Rate.fromScaled(doAno.parcelaIcms.scaled - viraIbs)
  }
  if (regime === 'monofasico' && pisCofinsVigente(ano)) {
    return Rate.fromScaled(doAno.parcelaPis.scaled + doAno.parcelaCofins.scaled)
  }
  return RATE_ZERO
}

/**
 * 6i (D-6i-5) — a alíquota do DAS da própria empresa no ano: a efetiva da faixa menos o que a segregação tira e, com o
 * IBS e a CBS por fora, menos "as parcelas a eles relativas", que "não serão cobradas pelo regime único" (LC 123
 * art. 13 §9º) — as mesmas que o cliente credita quando a empresa está por dentro. Piso zero.
 */
export function dasDoAno(s: AliquotasSimplesPrecificacao, regime: RegimeItem, porFora: boolean, ano: number): Rate {
  const scaled = aliquotasDoAno(s, ano).aliqEfetiva.scaled
    - segregadoNoAno(s, regime, ano).scaled
    - (porFora ? parcelaIbsCbsNoDas(s, ano).scaled : BigInt(0))
  return Rate.fromScaled(scaled < BigInt(0) ? BigInt(0) : scaled)
}

/**
 * 6i (D-6i-2 e D-6i-3) — quanto de IBS e de CBS está DENTRO do DAS no ano, em fração da receita. É o crédito de quem
 * compra de um optante do Simples por dentro: "em montante equivalente ao devido por meio desse regime" (LC 214
 * art. 47 §9º II), pela alíquota efetiva da faixa dos Anexos I a V (LC 123 art. 23 §§1º-A e 2º) — nunca a cheia.
 *
 * A partilha nova da LC 123 (Anexos XVIII a XXII da LC 214, red. LC 227/2026) é a de 2018 redistribuída: a CBS (com o
 * 0,1% do IBS em 2027-2028) ocupa o lugar do PIS e da COFINS, e o IBS ocupa, ano a ano, o que o ICMS e o ISS perdem
 * (ADCT 128 e 129). Por isso sai das MESMAS parcelas, sem tabela nova, com f = fração do ICMS/ISS ainda vigente:
 *   até 2026          → 0 (o DAS ainda não tem IBS nem CBS)
 *   2027 em diante    → (PIS + COFINS) + (ICMS ou ISS) × (1 − f)
 *   com o teto do ISS → (efetiva − fixo × f) × (PIS + COFINS + ISS × (1 − f)) ÷ (1 − ISS × f), com as participações da
 *                       tabela: o teto legal cai com a régua (5% → 4,5% → … → 3% → extinto) e a diferença vai,
 *                       proporcional, aos tributos federais e ao IBS. Com f = 1 é a própria parcela de hoje.
 * Fica de fora, na 6ª faixa, o ICMS e o ISS (acima do sublimite não estão no DAS: parcela 0). A segregação de ST e
 * monofásico não mexe aqui: ela tira o ICMS que ainda existe e o PIS/COFINS até 2026, nunca o IBS nem a CBS.
 * UMA divisão por grandeza.
 */
export function parcelaIbsCbsNoDas(daFaixa: AliquotasSimplesPrecificacao, ano: number): Rate {
  if (pisCofinsVigente(ano)) return RATE_ZERO
  const s = aliquotasDoAno(daFaixa, ano)
  const fIss = fracaoIssVigente(ano).scaled
  if (s.tetoIss && fIss < RATE_UNIT) {
    const { fixo, participacaoIss, participacaoPisCofins } = s.tetoIss
    const livre = s.aliqEfetiva.scaled * RATE_UNIT - fixo.scaled * fIss // escala 20
    const participa = participacaoPisCofins.scaled * RATE_UNIT + participacaoIss.scaled * (RATE_UNIT - fIss) // escala 20
    const reparte = RATE_UNIT * RATE_UNIT - participacaoIss.scaled * fIss // escala 20
    return Rate.fromScaled(divRound(livre * participa, reparte * RATE_UNIT))
  }
  const fIcms = fracaoIcmsVigente(ano).scaled
  const quaseIbs = s.parcelaIcms.scaled * (RATE_UNIT - fIcms) + (s.parcelaIss?.scaled ?? BigInt(0)) * (RATE_UNIT - fIss)
  return Rate.fromScaled(s.parcelaPis.scaled + s.parcelaCofins.scaled + divRound(quaseIbs, RATE_UNIT))
}
