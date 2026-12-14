// FORMAÇÃO DO PREÇO POR OPERAÇÃO + CUSTO DO COMPRADOR (spec v2 — docs/ai-spec/precificacao-tributaria/20:
// §5.4 objetivo/solver, §5.5 comprador B2B, §6 saída; BR-102, BR-105; AC-101, AC-102, AC-107).
// PURO/determinístico: nada de Supabase/fetch/Date. Dinheiro em Money (centavos bigint), frações em Rate
// (escala 10); UMA divisão exata por grandeza (ADR-PT-006); somas de componentes NUNCA re-arredondam (G04).
//
// DECISÃO (mapa de convenções, gotcha "dois solvers, semânticas diferentes"): os dourados AC-101/102 batem com
// `formarPreco` (matriz comercial no DIVISOR; tributos OUTSIDE por cima do preço econômico) e NÃO com
// `precificarServico` (sem comissão/taxa/rateio; tributo como fração do preço final). Por isso esta camada
// usa `formarPreco` como único motor de formação:
//   • keep_margin_percent → formarPreco(custoLiquido, matriz, tributos)   — margem-alvo no divisor (BR-105)
//   • keep_unit_profit    → formarPreco(custoLiquido + lucroAlvo, matriz com margem 0, tributos)
//                            — o lucro fixo em R$ entra no numerador; preço sai numa divisão exata (1300,96)
//   • keep_price          → preço econômico FIXADO = precoHoje; cada tributo = preço × alíquota (um
//                            arredondamento por componente); total da nota = preço + Σ OUTSIDE.
//   • keep_invoice_total  → 6i (D-6i-1): TOTAL DA NOTA FIXADO = precoHoje; os tributos por fora saem de dentro
//                            dele: preço exato = total ÷ (1 + Σ efetivas OUTSIDE), cada tributo é uma divisão a
//                            partir do preço exato, e o preço econômico é o total − Σ OUTSIDE já arredondados.
// Lentes derivadas (nos três objetivos): tributos NO PREÇO (INCLUDED) × POR FORA (OUTSIDE); receita líquida =
// preço econômico − Σ no preço; comissão/taxa/rateio = preço econômico × %; lucro = receita líquida − comercial
// − custo líquido; margem s/ preço econômico (BR-105) e s/ total da nota (informativa, §6).
// 6h (D-6h-4, CALC-7): total da nota = preço econômico + cada tributo por fora JÁ ARREDONDADO, como a NF-e, nos
// TRÊS objetivos. Antes, nos objetivos por divisor, era o `totalOperacao` do engine (custo × (1 + Σ OUTSIDE) ÷
// denom, uma divisão própria): com IBS e CBS em duas linhas, a conta "preço + IBS + CBS" da tabela não fechava
// por R$ 0,01 e o mesmo preço dava totais diferentes conforme o objetivo. O engine segue com o critério dele (o
// Cenário B, 135,38, é dele); esta camada usa a soma.
//
// Comprador (§5.5; BR-102: o regime do comprador NÃO muda o preço do vendedor, só o crédito):
//   • B2C → crédito 0 (AC-107); cliente no SIMPLES → crédito 0 (compra dentro do DAS, não credita).
//   • HOJE, cliente REGULAR: vendedor PRESUMIDO/REAL → ICMS destacado no preço; vendedor SIMPLES → preço ×
//     parcela de ICMS da faixa (LC 123 art. 23 — o comprador credita só o ICMS embutido no DAS; parcela já
//     SEGREGADA: 0 quando a receita é ST).
//   • `creditaPisCofins` (A4/DP-8): crédito do ADQUIRENTE no Lucro Real = (preço econômico − ICMS destacado +
//     IPI por fora que ele não recupera) × `pisCofinsCompradorRate` (6f: Lei 14.592/2023 tira o ICMS destacado
//     da base do crédito; 6h/CALC-8: o IPI não recuperado integra o custo de aquisição, e só o ICMS sai da base —
//     a mesma regra do crédito do vendedor; o ICMS-ST nunca entra, STJ Tema 1.231; Lei 10.833 art. 3º §1º —
//     independe do regime do VENDEDOR; ADI RFB 15/2007;
//     fonte única REAL-LEI-9430, injetada) — NÃO o PISCOFINS embutido do vendedor. Só enquanto a coluna
//     ainda tem PIS/COFINS vigente (hoje e 2026); de 2027 em diante = 0.
//   • IPI por fora do industrial (§13.3 S2, HOJE/2026 — recuperabilidade CONDICIONAL): NÃO creditado em
//     NENHUM ramo na v1 (dependeria de o comprador ser industrial — S4); memória registra a limitação.
//   • 6h (D-6h-1): ICMS-ST retido pelo fabricante SUBSTITUTO (por fora, NAO_RECUPERAVEL) nunca credita, e o
//     comprador substituído também não credita o ICMS próprio destacado — a saída dele não terá ICMS (a
//     tributação da cadeia se encerrou com o ST). Vale hoje e na transição; o mesmo para o art. 23 do Simples.
//   • REFORMA, cliente REGULAR: crédito do ICMS INCLUDED remanescente na transição (A2 — pleno 2026–2028,
//     reduzido 2029–2032 pelo catálogo; inclui o ICMS-sublimite do Simples) + crédito CHEIO do IBS/CBS por
//     fora (só os RECUPERAVEL — BR-002: NAO_RECUPERAVEL nunca credita; CONDICIONAL não na v1); e, EM
//     PARALELO (nunca em else — o IS por fora não pode apagá-lo), vendedor Simples POR DENTRO → preço ×
//     parcela de IBS/CBS que a empresa recolhe no DAS no ano (6i, D-6i-3: LC 214 art. 47 §9º II; LC 123 art. 23
//     §§1º-A e 2º — até a 6h era a alíquota cheia × uma fração digitada, que só o chamador antigo ainda manda). 6h (CALC-1): vendedor do Simples (por dentro ou por fora) → também o ICMS do DAS
//     (LC 123 art. 23) enquanto o ICMS existir = preço × parcela de ICMS (segregada) × fração vigente do ICMS
//     no ano (ADCT 128: inteira até 2028, 0,9..0,6 de 2029 a 2032, nada em 2033) — 2026 volta a ≡ HOJE.
//   custo líquido do comprador = total da nota − crédito.
// `custoComprador` do preco-engine NÃO serve aqui: só credita OUTSIDE (o §5.5 credita ICMS INCLUDED hoje) e
// `ColunaPreco` não carrega o `_calc` interno do engine.

import { Money, Rate, RATE_SCALE, divRound, sumMoney } from '../money'
import {
  formarPreco, resolverBases, passosDoTributo, basesParaExibir,
  type EspecTributo, type ComponenteTributo, type PassoMemoria, type EstrategiaPreco, type ResultadoPreco,
} from '../preco-engine'
import type {
  EntradaPrecificarOperacao, ColunaPreco, ResultadoComprador, Cliente, Lado, RegimeVendedor,
  SimplesModoReforma, MatrizComercial, Objetivo,
} from './tipos'

const RATE_UNIT = BigInt(10) ** RATE_SCALE // 1,0 em escala 10
const UNIDADE_30 = RATE_UNIT * RATE_UNIT * RATE_UNIT // 1,0 em escala 30 (alíquota efetiva do engine)

export class PrecificacaoOperacaoInvalida extends Error {
  constructor(public readonly code: string, msg: string) {
    super(`${code}: ${msg}`)
    this.name = 'PrecificacaoOperacaoInvalida'
  }
}

/** Rate → fração em texto (até 10 casas, sem zeros à direita) p/ a memória de cálculo. */
function rateParaTexto(r: Rate): string {
  const neg = r.scaled < BigInt(0)
  const a = neg ? -r.scaled : r.scaled
  const int = a / RATE_UNIT
  const frac = (a % RATE_UNIT).toString().padStart(Number(RATE_SCALE), '0').replace(/0+$/, '')
  return `${neg ? '-' : ''}${int}${frac ? '.' + frac : ''}`
}

/** lucro ÷ base como Rate (escala 10) — UMA divisão (mesmo critério de `margemDe` em precificacao.ts). */
function margemDe(lucro: Money, base: Money): Rate {
  if (base.minor <= BigInt(0)) throw new PrecificacaoOperacaoInvalida('PRECO_INVALIDO', 'margem exige base > 0')
  return Rate.fromScaled(divRound(lucro.minor * RATE_UNIT, base.minor))
}

/** Espelha `derivarEstrategia` (privada no engine) p/ os caminhos de valor fixado, que não passam pelo formarPreco. */
function derivarEstrategia(tributos: EspecTributo[]): EstrategiaPreco {
  const temIncluded = tributos.some((t) => t.modo === 'INCLUDED')
  const temOutside = tributos.some((t) => t.modo === 'OUTSIDE')
  if (temIncluded && temOutside) return 'TRANSICAO_MISTA'
  if (temOutside) return 'IVA_OUTSIDE'
  return 'LEGACY_INCLUDED_TAX'
}

/** Base comum dos três objetivos antes das lentes (preço econômico + componentes + total da nota). */
interface BaseFormacao {
  estrategia: EstrategiaPreco
  precoEconomico: Money
  componentes: ComponenteTributo[]
  totalNota: Money
  memoria: PassoMemoria[]
}

/** keep_margin_percent / keep_unit_profit: preço pelo divisor do engine (uma divisão exata por grandeza). */
function precoPeloDivisor(
  e: EntradaPrecificarOperacao,
  objetivo: Exclude<Objetivo, 'keep_price' | 'keep_invoice_total'>,
): BaseFormacao {
  const { custoLiquido, matriz, tributos } = e
  const comum = {
    comissaoRate: matriz.comissao,
    taxaFinanceiraRate: matriz.taxaFinanceira,
    rateioFixasRate: matriz.rateioFixas,
    tributos,
  }
  let res: ResultadoPreco
  const memoria: PassoMemoria[] = []
  if (objetivo === 'keep_margin_percent') {
    memoria.push({ rotulo: 'Objetivo', valor: `keep_margin_percent (margem-alvo ${rateParaTexto(matriz.margemAlvo)} no divisor — BR-105)` })
    res = formarPreco({ custo: custoLiquido, ...comum, margemAlvoRate: matriz.margemAlvo }) // PrecoInvalido propaga
  } else {
    const lucroAlvo = e.lucroAlvo
    if (!lucroAlvo) {
      throw new PrecificacaoOperacaoInvalida('OBJETIVO_SEM_PARAMETRO', 'keep_unit_profit exige lucroAlvo')
    }
    memoria.push(
      { rotulo: 'Objetivo', valor: 'keep_unit_profit (lucro-alvo em R$ entra no numerador; margem 0 no divisor)' },
      { rotulo: 'Lucro-alvo', valor: lucroAlvo.toDecimalString() },
    )
    res = formarPreco({ custo: custoLiquido.add(lucroAlvo), ...comum, margemAlvoRate: Rate.fromScaled(BigInt(0)) })
  }
  // 6h (D-6h-4, CALC-7): o total da nota é o preço mais os tributos por fora JÁ arredondados (como a NF-e), e
  // não a divisão própria do engine — a linha "Total da operação" da memória passa a mostrar a mesma soma
  const totalNota = res.precoEconomico.add(sumMoney(res.tributos.filter((c) => c.modo === 'OUTSIDE').map((c) => c.valor)))
  const memoriaEngine = res.memoria.map((p) => (p.rotulo === 'Total da operação' ? { ...p, valor: totalNota.toDecimalString() } : p))
  return {
    estrategia: res.estrategia,
    precoEconomico: res.precoEconomico,
    componentes: res.tributos,
    totalNota,
    memoria: [...memoria, ...memoriaEngine],
  }
}

/** keep_price: preço econômico fixado; tributos = base × alíquota (um arredondamento por componente, G04).
 *  A base é o preço — ou ele menos o que `excluiDaBase` tira (6f: Tema 69 e LC 214 art. 12 §2º V), pela
 *  mesma alíquota efetiva do engine (escala 30; sem exclusão, idêntico a preço × alíquota). */
function precoFixado(e: EntradaPrecificarOperacao): BaseFormacao {
  const { precoHoje, tributos, custoLiquido } = e
  if (!precoHoje) throw new PrecificacaoOperacaoInvalida('OBJETIVO_SEM_PARAMETRO', 'keep_price exige precoHoje')
  if (precoHoje.minor <= BigInt(0)) throw new PrecificacaoOperacaoInvalida('PRECO_INVALIDO', 'keep_price exige precoHoje > 0')
  const precoEconomico = precoHoje
  const { efetivas, excluidos, valores, constantes, somados } = resolverBases(tributos) // PrecoInvalido propaga
  const semBase: ComponenteTributo[] = tributos.map((t, i) => {
    // efetiva × P − K (6g: K ≠ 0 só com exclusão por valor, ex. ICMS-ST fora do PIS/COFINS), UMA divisão. Com o
    // preço FIXADO pela pessoa abaixo do valor excluído (venda com prejuízo, ex.: preço menor que o ST da compra), a
    // base não tem tributo: piso 0 — o prejuízo aparece no lucro, como em todo keep_price, e o caso não cai.
    let valor = divRound(precoEconomico.minor * efetivas[i] - constantes[i], UNIDADE_30)
    if (valor < BigInt(0) && constantes[i] !== BigInt(0)) valor = BigInt(0)
    return {
      codigo: t.codigo,
      base: precoEconomico,
      aliquota: t.aliquota,
      valor: Money.fromMinor(valor),
      modo: t.modo,
      recuperabilidade: t.recuperabilidade,
      ruleVersion: t.ruleVersion,
    }
  })
  const bases = basesParaExibir(precoEconomico, semBase, excluidos, valores, somados)
  const componentes = semBase.map((c, i) => ({ ...c, base: bases[i] }))
  const porFora = sumMoney(componentes.filter((c) => c.modo === 'OUTSIDE').map((c) => c.valor))
  const totalNota = precoEconomico.add(porFora)
  const memoria: PassoMemoria[] = [
    { rotulo: 'Objetivo', valor: 'keep_price (preço econômico fixado; tributos por fora somam em cima)' },
    { rotulo: 'Custo econômico', valor: custoLiquido.toDecimalString() },
    { rotulo: 'Preço econômico (fixado)', valor: precoEconomico.toDecimalString() },
    ...componentes.flatMap((c, i) => passosDoTributo(
      tributos[i], c, excluidos[i].map((j) => tributos[j].codigo), somados[i].map((j) => tributos[j].codigo),
    )),
    { rotulo: 'Total da operação', valor: totalNota.toDecimalString() },
  ]
  return { estrategia: derivarEstrategia(tributos), precoEconomico, componentes, totalNota, memoria }
}

/**
 * 6i (D-6i-1) — keep_invoice_total: o TOTAL DA NOTA é o fixo, e o preço econômico é o que resta dele depois dos
 * tributos por fora. Vale em toda coluna: sem tributo por fora (comércio e serviço hoje, Simples por dentro), o preço
 * é o próprio total; no industrial de hoje, o IPI e o ICMS-ST também saem de dentro.
 *
 * Cada tributo por fora é T = efetiva × P − K ÷ 10³⁰ (bases legais da 6f; K só com exclusão por valor), e
 * total = P + Σ T, logo P exato = (total + Σ K) ÷ (1 + Σ efetivas). Cada grandeza é UMA divisão a partir do P exato
 * (G02) — e o preço econômico NÃO é o arredondamento dele: é o total menos os tributos por fora JÁ arredondados. Assim
 * "preço + IBS + CBS" dá o total fechado no centavo (D-6h-4), e quem absorve o centavo é o preço (a diferença para o P
 * exato arredondado é a soma dos erros de arredondamento dos tributos: 1 ou 2 centavos no limite).
 * Prejuízo não é erro: aparece no lucro, como no keep_price.
 */
function totalFixado(e: EntradaPrecificarOperacao): BaseFormacao {
  const { precoHoje: totalNota, tributos, custoLiquido } = e
  if (!totalNota) throw new PrecificacaoOperacaoInvalida('OBJETIVO_SEM_PARAMETRO', 'keep_invoice_total exige o total da nota (precoHoje)')
  if (totalNota.minor <= BigInt(0)) throw new PrecificacaoOperacaoInvalida('PRECO_INVALIDO', 'keep_invoice_total exige total da nota > 0')
  const { efetivas, excluidos, valores, constantes, somados } = resolverBases(tributos) // PrecoInvalido propaga
  const somaPorFora = (valoresPorTributo: bigint[]): bigint =>
    tributos.reduce((acc, t, i) => (t.modo === 'OUTSIDE' ? acc + valoresPorTributo[i] : acc), BigInt(0))
  // preço exato = num ÷ denom, em centavos: num em centavos × 10³⁰, denom em escala 30
  const num = totalNota.minor * UNIDADE_30 + somaPorFora(constantes)
  const denom = UNIDADE_30 + somaPorFora(efetivas)
  const valoresDosTributos = tributos.map((t, i) => {
    // piso 0 só com exclusão por valor, como no keep_price (total fechado abaixo do ICMS-ST tirado da base)
    const valor = divRound(efetivas[i] * num - constantes[i] * denom, denom * UNIDADE_30)
    return Money.fromMinor(valor < BigInt(0) && constantes[i] !== BigInt(0) ? BigInt(0) : valor)
  })
  const porFora = sumMoney(valoresDosTributos.filter((_, i) => tributos[i].modo === 'OUTSIDE'))
  const precoEconomico = totalNota.sub(porFora)
  if (precoEconomico.minor <= BigInt(0)) {
    throw new PrecificacaoOperacaoInvalida('PRECO_INVALIDO', 'o total da nota não cobre os tributos por fora')
  }
  const semBase: ComponenteTributo[] = tributos.map((t, i) => ({
    codigo: t.codigo,
    base: precoEconomico,
    aliquota: t.aliquota,
    valor: valoresDosTributos[i],
    modo: t.modo,
    recuperabilidade: t.recuperabilidade,
    ruleVersion: t.ruleVersion,
  }))
  const bases = basesParaExibir(precoEconomico, semBase, excluidos, valores, somados)
  const componentes = semBase.map((c, i) => ({ ...c, base: bases[i] }))
  const memoria: PassoMemoria[] = [
    { rotulo: 'Objetivo', valor: 'keep_invoice_total (total da nota fixado; os tributos por fora saem de dentro dele)' },
    { rotulo: 'Custo econômico', valor: custoLiquido.toDecimalString() },
    { rotulo: 'Total da nota (fixado)', valor: totalNota.toDecimalString() },
    ...componentes.flatMap((c, i) => passosDoTributo(
      tributos[i], c, excluidos[i].map((j) => tributos[j].codigo), somados[i].map((j) => tributos[j].codigo),
    )),
    { rotulo: 'Preço econômico (total da nota − tributos por fora)', valor: precoEconomico.toDecimalString() },
    { rotulo: 'Total da operação', valor: totalNota.toDecimalString() },
  ]
  return { estrategia: derivarEstrategia(tributos), precoEconomico, componentes, totalNota, memoria }
}

/**
 * Forma o preço de UMA coluna (HOJE ou um ano da reforma) para o objetivo pedido e deriva as lentes do §6.
 * `tributos` já vêm com a alíquota do ano resolvida (catálogo + dinâmicas): INCLUDED no divisor, OUTSIDE por cima.
 * Erros: PrecificacaoOperacaoInvalida (OBJETIVO_SEM_PARAMETRO, PRECO_INVALIDO); PrecoInvalido do engine propaga
 * (INVALID_COST, INVALID_MARGIN_DENOMINATOR).
 */
export function precificarOperacao(e: EntradaPrecificarOperacao): ColunaPreco {
  const { custoLiquido, matriz, objetivo } = e
  const base = objetivo === 'keep_price'
    ? precoFixado(e)
    : objetivo === 'keep_invoice_total' ? totalFixado(e) : precoPeloDivisor(e, objetivo)
  return montarColuna(base, custoLiquido, matriz)
}

function montarColuna(base: BaseFormacao, custoLiquido: Money, matriz: MatrizComercial): ColunaPreco {
  const { estrategia, precoEconomico, componentes, totalNota } = base
  const tributosNoPreco = componentes.filter((c) => c.modo === 'INCLUDED')
  const tributosPorFora = componentes.filter((c) => c.modo === 'OUTSIDE')
  // somas de componentes já arredondados — NUNCA re-arredondar (G04)
  const totalTributosNoPreco = sumMoney(tributosNoPreco.map((c) => c.valor))
  const totalTributosPorFora = sumMoney(tributosPorFora.map((c) => c.valor))
  const receitaLiquida = precoEconomico.sub(totalTributosNoPreco)
  const comissao = precoEconomico.applyRate(matriz.comissao)
  const taxaFinanceira = precoEconomico.applyRate(matriz.taxaFinanceira)
  const rateioFixas = precoEconomico.applyRate(matriz.rateioFixas)
  const lucroUnitario = receitaLiquida.sub(comissao).sub(taxaFinanceira).sub(rateioFixas).sub(custoLiquido)
  const margemSobrePrecoEconomico = margemDe(lucroUnitario, precoEconomico) // BR-105
  const margemSobreTotal = margemDe(lucroUnitario, totalNota) // informativa (§6)

  const memoria: PassoMemoria[] = [
    ...base.memoria,
    { rotulo: 'Σ tributos no preço', valor: totalTributosNoPreco.toDecimalString() },
    { rotulo: 'Σ tributos por fora', valor: totalTributosPorFora.toDecimalString() },
    { rotulo: 'Receita líquida (preço econômico − Σ no preço)', valor: receitaLiquida.toDecimalString() },
    { rotulo: `Comissão (${rateParaTexto(matriz.comissao)} × preço econômico)`, valor: comissao.toDecimalString() },
    { rotulo: `Taxa financeira (${rateParaTexto(matriz.taxaFinanceira)} × preço econômico)`, valor: taxaFinanceira.toDecimalString() },
    { rotulo: `Rateio de fixas (${rateParaTexto(matriz.rateioFixas)} × preço econômico)`, valor: rateioFixas.toDecimalString() },
    { rotulo: 'Custo líquido do vendedor', valor: custoLiquido.toDecimalString() },
    { rotulo: 'Lucro unitário (receita líquida − comercial − custo líquido)', valor: lucroUnitario.toDecimalString() },
    { rotulo: 'Margem s/ preço econômico (BR-105)', valor: rateParaTexto(margemSobrePrecoEconomico) },
    { rotulo: 'Margem s/ total da nota (informativa)', valor: rateParaTexto(margemSobreTotal) },
  ]

  return {
    estrategia,
    precoEconomico,
    tributosNoPreco,
    tributosPorFora,
    totalTributosNoPreco,
    totalTributosPorFora,
    totalNota,
    receitaLiquida,
    comissao,
    taxaFinanceira,
    rateioFixas,
    lucroUnitario,
    margemSobrePrecoEconomico,
    margemSobreTotal,
    memoria,
  }
}

// ─── Comprador (§5.5) ─────────────────────────────────────────────────────────────────────────────

export interface ContextoComprador {
  lado: Lado
  vendedorRegime: RegimeVendedor
  /** obrigatório quando vendedorRegime = 'SIMPLES' (parcela de ICMS da faixa = repartição do DAS,
   *  já SEGREGADA — 0 quando a receita é ST, LC 123 art. 18 §4-A) */
  vendedorSimples?: { modoReforma: SimplesModoReforma; parcelaIcms: Rate }
  /** 6i (D-6i-3), lado reforma e vendedor do Simples POR DENTRO: a parcela de IBS e CBS no DAS da própria empresa no
   *  ano, já segregada (LC 214 art. 47 §9º II) — o crédito do cliente é preço econômico × ela. Zero em 2026. */
  parcelaIbsCbsNoDasAno?: Rate
  /** lado reforma: IBS+CBS combinada do ano (Calculadora) — só o chamador antigo do crédito embutido a usa (abaixo);
   *  ausente (ex.: 2026 compensável) → sem crédito embutido */
  aliqIbsCbsAno?: Rate
  /** @deprecated 6i: fração digitada da alíquota cheia (até a 6h). Presente, vale no lugar de `parcelaIbsCbsNoDasAno`. */
  creditoSimplesPorDentroFrac?: Rate
  /** Crédito do ADQUIRENTE no Lucro Real (§5.5/DP-8, A4): pis+cofins NÃO-CUMULATIVOS somados — fonte única
   *  REAL-LEI-9430, injetada pela camada de run; independe do regime do VENDEDOR (Lei 10.833 art. 3º §1º;
   *  ADI RFB 15/2007). Exigido quando cliente REGULAR com `creditaPisCofins` e a coluna ainda tem PIS/COFINS. */
  pisCofinsCompradorRate?: Rate
  /** Gate do crédito acima no lado REFORMA: PIS/COFINS ainda vigente no ano da coluna (true só em 2026).
   *  Ausente → deriva da presença do componente PISCOFINS INCLUDED na coluna. Ignorado no lado hoje. */
  pisCofinsVigenteAno?: boolean
  /** 6h (CALC-1): lado REFORMA — fração do ICMS que ainda existe no ano (ADCT 128: 1 até 2028, 0,9..0,6 de 2029
   *  a 2032, 0 em 2033). Governa o crédito do ICMS do DAS (LC 123 art. 23) do comprador de vendedor do Simples.
   *  Ausente = 1 (2026 e chamador antigo). Ignorado no lado hoje (sempre inteiro). */
  fracaoIcmsVigenteAno?: Rate
  /** 6h (D-6h-1): a venda é do fabricante SUBSTITUTO (regime da venda `st` na fabricação) — o comprador é o
   *  substituído e não credita ICMS (nem o próprio destacado, nem o ST, nem o do DAS). Ausente = venda comum. */
  saidaSubstituta?: boolean
}

/** Soma dos valores dos componentes com o código pedido (0 se ausente — ex.: ICMS de saída zerado por ST). */
function valorDoComponente(componentes: ComponenteTributo[], codigo: string): Money {
  return sumMoney(componentes.filter((c) => c.codigo === codigo).map((c) => c.valor))
}

function exigirSimples(ctx: ContextoComprador): NonNullable<ContextoComprador['vendedorSimples']> {
  if (!ctx.vendedorSimples) {
    throw new PrecificacaoOperacaoInvalida('CONTEXTO_SIMPLES_AUSENTE', 'vendedor SIMPLES exige vendedorSimples (modoReforma + parcelaIcms)')
  }
  return ctx.vendedorSimples
}

/**
 * A4/DP-8 — crédito do ADQUIRENTE no Lucro Real: preço econômico × pisCofinsCompradorRate (Lei 10.833
 * art. 3º §1º — independe do regime do VENDEDOR; vale até na compra de optante do Simples, ADI RFB 15/2007).
 * Substitui o uso do valor do componente PISCOFINS do vendedor. Só enquanto a coluna ainda tem PIS/COFINS
 * vigente: lado hoje sempre; lado reforma → `pisCofinsVigenteAno` (2026) ou presença do PISCOFINS INCLUDED.
 */
function creditoPisCofinsAdquirente(coluna: ColunaPreco, ctx: ContextoComprador, memoria: PassoMemoria[]): Money {
  const vigente = ctx.lado === 'hoje'
    || ctx.pisCofinsVigenteAno === true
    || coluna.tributosNoPreco.some((c) => c.codigo === 'PISCOFINS')
  if (!vigente) {
    memoria.push({ rotulo: 'Crédito PIS/COFINS do adquirente', valor: '0.00 (PIS/COFINS extintos na coluna — §5.3)' })
    return Money.zero()
  }
  if (!ctx.pisCofinsCompradorRate) {
    throw new PrecificacaoOperacaoInvalida(
      'PISCOFINS_COMPRADOR_AUSENTE',
      'cliente credita PIS/COFINS exige pisCofinsCompradorRate (pis+cofins não-cumulativos, fonte única REAL-LEI-9430 — §5.5/DP-8)',
    )
  }
  // 6f: o ICMS destacado não entra na base do crédito (Lei 10.833 art. 3º §2º III e Lei 10.637 art. 3º
  // §2º III, na redação da Lei 14.592/2023 — o espelho, na entrada, do STF Tema 69 na saída). Vendedor do
  // Simples não destaca ICMS (componente ausente = 0), e a base segue o preço econômico.
  // 6h (CALC-8): o IPI por fora que o comprador NÃO recupera (a v1 não modela o comprador industrial) é custo de
  // aquisição e fica na base — a lei só tira o ICMS; é a mesma regra do crédito do vendedor (custo-liquido.ts).
  // O ICMS-ST retido pelo substituto não entra (STJ, Tema 1.231).
  const icmsDestacado = valorDoComponente(coluna.tributosNoPreco, 'ICMS')
  const ipiNaoRecuperado = sumMoney(coluna.tributosPorFora.filter((c) => c.codigo === 'IPI').map((c) => c.valor))
  const base = coluna.precoEconomico.sub(icmsDestacado).add(ipiNaoRecuperado)
  const credito = base.applyRate(ctx.pisCofinsCompradorRate)
  const comIpi = ipiNaoRecuperado.gt(Money.zero())
  memoria.push(
    {
      rotulo: 'Regra',
      valor: comIpi
        ? 'crédito NÃO-CUMULATIVO do adquirente no Lucro Real = (preço econômico − ICMS destacado + IPI não recuperado) × alíquota do adquirente (Lei 10.833 art. 3º §1º e §2º III, Lei 14.592/2023 — o IPI que ele não recupera é custo de aquisição; independe do regime do vendedor; ADI RFB 15/2007) [DP-8]'
        : 'crédito NÃO-CUMULATIVO do adquirente no Lucro Real = (preço econômico − ICMS destacado) × alíquota do adquirente (Lei 10.833 art. 3º §1º e §2º III, Lei 14.592/2023 — independe do regime do vendedor; ADI RFB 15/2007) [DP-8]',
    },
    {
      rotulo: comIpi
        ? 'Base do crédito PIS/COFINS (preço econômico − ICMS destacado + IPI não recuperado)'
        : 'Base do crédito PIS/COFINS (preço econômico − ICMS destacado)',
      valor: base.toDecimalString(),
    },
    { rotulo: 'Alíquota PIS/COFINS do adquirente (injetada)', valor: rateParaTexto(ctx.pisCofinsCompradorRate) },
    { rotulo: 'Crédito PIS/COFINS do adquirente', valor: credito.toDecimalString() },
  )
  return credito
}

/** 6h (D-6h-1): memória de quem compra do fabricante substituto — ICMS nenhum a creditar. */
function avisarSaidaSubstituta(coluna: ColunaPreco, memoria: PassoMemoria[]): void {
  const st = valorDoComponente(coluna.tributosPorFora, 'ICMSST')
  memoria.push({
    rotulo: 'Regra',
    valor: `venda do fabricante substituto: o comprador substituído não credita o ICMS próprio destacado nem o ICMS-ST retido${st.gt(Money.zero()) ? ` (${st.toDecimalString()}, custo dele)` : ''} — a saída dele não tem ICMS, a cadeia se encerrou no ST (LC 87 art. 6º; STJ Tema 1.231)`,
  })
}

/** 6h (CALC-1): crédito do ICMS do DAS (LC 123 art. 23) do comprador regular de vendedor do Simples na REFORMA:
 *  preço econômico × parcela de ICMS (JÁ segregada — 0 na revenda ST) × fração do ICMS vigente no ano, UMA divisão.
 *  É a mesma régua do `dasDoAno` (ADCT 128): inteira até 2028, 0,9..0,6 de 2029 a 2032, nada em 2033. */
function creditoIcmsDoDasNaReforma(coluna: ColunaPreco, ctx: ContextoComprador, memoria: PassoMemoria[]): Money {
  const simples = exigirSimples(ctx)
  const fracao = ctx.fracaoIcmsVigenteAno ?? Rate.fromScaled(RATE_UNIT)
  const credito = Money.fromMinor(divRound(coluna.precoEconomico.minor * simples.parcelaIcms.scaled * fracao.scaled, RATE_UNIT * RATE_UNIT))
  if (credito.gt(Money.zero())) {
    memoria.push(
      { rotulo: 'Regra', valor: 'vendedor Simples: comprador credita o ICMS do DAS enquanto o ICMS existir = preço econômico × parcela de ICMS da faixa × fração vigente do ICMS no ano (LC 123 art. 23; ADCT 128)' },
      { rotulo: 'Parcela de ICMS da faixa', valor: rateParaTexto(simples.parcelaIcms) },
      { rotulo: 'Fração vigente do ICMS no ano', valor: rateParaTexto(fracao) },
      { rotulo: 'Crédito ICMS (DAS)', valor: credito.toDecimalString() },
    )
  }
  return credito
}

/** §13.3 (S2) — limitação v1: tributo por fora CONDICIONAL (IPI da saída do industrial, HOJE/2026) NÃO é
 *  creditado ao comprador — o crédito de IPI exige comprador industrial (RIPI art. 226), perfil que a v1 não
 *  modela (S4). A memória registra a limitação sempre que a coluna carrega um por-fora CONDICIONAL. */
function avisarCondicionalNaoCreditado(coluna: ColunaPreco, memoria: PassoMemoria[]): void {
  if (coluna.tributosPorFora.some((c) => c.recuperabilidade === 'CONDICIONAL')) {
    memoria.push({ rotulo: 'Regra', valor: 'IPI por fora não creditado ao comprador (v1 — cliente industrial creditaria; S4)' })
  }
}

/**
 * O crédito de IBS/CBS de quem compra de um vendedor do Simples POR DENTRO (nada por fora a creditar): o que a empresa
 * recolhe no DAS = preço econômico × parcela de IBS/CBS do DAS no ano (6i, D-6i-3: LC 214 art. 47 §9º II; LC 123
 * art. 23 §§1º-A e 2º). `undefined` = não é o caso desta coluna (outro regime, por fora, hoje ou 2026).
 * Chamador antigo (`creditoSimplesPorDentroFrac` presente): IBS/CBS do ano × a fração digitada, como até a 6h.
 */
function creditoEmbutidoNoDas(coluna: ColunaPreco, ctx: ContextoComprador, memoria: PassoMemoria[]): Money | undefined {
  if (ctx.vendedorRegime !== 'SIMPLES' || exigirSimples(ctx).modoReforma !== 'por_dentro') return undefined
  if (ctx.creditoSimplesPorDentroFrac) {
    if (ctx.aliqIbsCbsAno === undefined) return undefined
    memoria.push(
      { rotulo: 'Regra', valor: 'vendedor Simples por dentro: crédito limitado à fração embutida = preço econômico × IBS/CBS do ano × fração (LC 214 art. 41; tabelas do CGSN pendentes — fração é entrada)' },
      { rotulo: 'IBS/CBS do ano', valor: rateParaTexto(ctx.aliqIbsCbsAno) },
      { rotulo: 'Fração creditável (Simples por dentro)', valor: rateParaTexto(ctx.creditoSimplesPorDentroFrac) },
    )
    return coluna.precoEconomico.applyRate(ctx.aliqIbsCbsAno).applyRate(ctx.creditoSimplesPorDentroFrac)
  }
  if (!ctx.parcelaIbsCbsNoDasAno) return undefined
  const credito = coluna.precoEconomico.applyRate(ctx.parcelaIbsCbsNoDasAno)
  memoria.push(
    { rotulo: 'Regra', valor: 'vendedor Simples por dentro: o cliente credita o IBS/CBS que a empresa recolhe no DAS = preço econômico × parcela de IBS/CBS do DAS no ano (LC 214 art. 47 §9º II; LC 123 art. 23 §1º-A)' },
    { rotulo: 'Parcela de IBS/CBS no DAS', valor: rateParaTexto(ctx.parcelaIbsCbsNoDasAno) },
    { rotulo: 'Crédito IBS/CBS (DAS)', valor: credito.toDecimalString() },
  )
  return credito
}

function creditoDoComprador(coluna: ColunaPreco, cliente: Cliente, ctx: ContextoComprador, memoria: PassoMemoria[]): Money {
  if (cliente.tipo === 'b2c') {
    memoria.push({ rotulo: 'Regra', valor: 'B2C não credita (§5.5, AC-107)' })
    return Money.zero()
  }
  if (cliente.regime === 'SIMPLES') {
    memoria.push({ rotulo: 'Regra', valor: 'cliente no Simples Nacional não credita (compra dentro do DAS)' })
    return Money.zero()
  }

  if (ctx.lado === 'hoje') {
    let credito: Money
    if (ctx.saidaSubstituta) {
      // 6h (D-6h-1): comprador do fabricante substituto — nenhum ICMS a creditar (nem o do DAS, no Simples)
      credito = Money.zero()
      avisarSaidaSubstituta(coluna, memoria)
    } else if (ctx.vendedorRegime === 'SIMPLES') {
      const simples = exigirSimples(ctx)
      credito = coluna.precoEconomico.applyRate(simples.parcelaIcms)
      memoria.push(
        { rotulo: 'Regra', valor: 'vendedor Simples: comprador credita o ICMS embutido no DAS = preço econômico × parcela de ICMS da faixa (LC 123 art. 23)' },
        { rotulo: 'Parcela de ICMS da faixa', valor: rateParaTexto(simples.parcelaIcms) },
      )
      // 6f: acima do sublimite (LC 123 art. 13-A) o ICMS sai do DAS (parcela 0) e é recolhido e DESTACADO por
      // fora — a linha sintética INCLUDED 'ICMS'. Ele credita como o de qualquer contribuinte, aqui e na reforma
      // (A2); sem isto HOJE não creditava e 2026 creditava, quebrando 2026 ≡ HOJE. Sem sublimite: componente 0.
      const icmsSublimite = valorDoComponente(coluna.tributosNoPreco, 'ICMS')
      if (icmsSublimite.gt(Money.zero())) {
        memoria.push({ rotulo: 'Crédito ICMS (sublimite, recolhido fora do DAS — LC 123 art. 13-A)', valor: icmsSublimite.toDecimalString() })
        credito = credito.add(icmsSublimite)
      }
    } else {
      credito = valorDoComponente(coluna.tributosNoPreco, 'ICMS')
      memoria.push(
        { rotulo: 'Regra', valor: 'cliente REGULAR credita o ICMS destacado no preço (§5.5)' },
        { rotulo: 'Crédito ICMS', valor: credito.toDecimalString() },
      )
    }
    // §13.3 (S2): por-fora CONDICIONAL hoje = IPI da saída do industrial — creditável SÓ se o comprador for
    // industrial (usa o insumo em industrialização), condição que a v1 NÃO modela: o ramo hoje ignora o
    // por-fora de propósito, e a memória registra a limitação (o S4 trará o crédito por perfil do cliente).
    avisarCondicionalNaoCreditado(coluna, memoria)
    // A4: o crédito de PIS/COFINS é o do ADQUIRENTE (não o embutido do vendedor) — vale p/ qualquer vendedor
    if (cliente.creditaPisCofins) credito = credito.add(creditoPisCofinsAdquirente(coluna, ctx, memoria))
    return credito
  }

  // lado reforma
  let credito = Money.zero()
  // A2: o ICMS INCLUDED remanescente na transição (pleno 2026–2028 via catálogo; reduzido 2029–2032; e o
  // ICMS-sublimite do Simples) credita como hoje — componente ausente = 0
  const icmsIncluded = ctx.saidaSubstituta ? Money.zero() : valorDoComponente(coluna.tributosNoPreco, 'ICMS')
  if (ctx.saidaSubstituta) avisarSaidaSubstituta(coluna, memoria)
  if (icmsIncluded.gt(Money.zero())) {
    memoria.push(
      { rotulo: 'Regra', valor: 'cliente REGULAR credita o ICMS INCLUDED remanescente na transição — mesma regra de hoje (§5.5)' },
      { rotulo: 'Crédito ICMS', valor: icmsIncluded.toDecimalString() },
    )
    credito = credito.add(icmsIncluded)
  }
  // 6h (CALC-1): o ICMS do DAS do vendedor do Simples segue creditável enquanto o ICMS existir (LC 123 art. 23;
  // ADCT 128) — sem isto o crédito caía a zero já em 2026 e quebrava 2026 ≡ HOJE no comprador
  if (ctx.vendedorRegime === 'SIMPLES' && !ctx.saidaSubstituta) {
    credito = credito.add(creditoIcmsDoDasNaReforma(coluna, ctx, memoria))
  }
  // As DUAS parcelas da reforma são INDEPENDENTES (não um if/else): a presença de QUALQUER linha por fora não
  // pode desligar o crédito embutido do Simples por dentro. Era o defeito: o IS (S2, por fora e NUNCA
  // creditável — presente também nos sets de serviço) fazia `tributosPorFora.length > 0` vencer o ramo, somar
  // 0 recuperável e apagar o crédito embutido do comprador B2B (LC 214 art. 41).
  // SEM risco de crédito em dobro: no `por_fora` o vendedor não é `por_dentro` (mutuamente exclusivos), e no
  // `por_dentro` as linhas IBS/CBS são REMOVIDAS do preço (colunas.ts) — o que resta por fora é
  // NAO_RECUPERAVEL. Logo as duas parcelas nunca alcançam o mesmo tributo.
  if (coluna.tributosPorFora.length > 0) {
    // BR-002: NAO_RECUPERAVEL (ex.: IS) nunca credita, mesmo por fora. CONDICIONAL (§13.3 S2: IPI por fora na
    // estrutura de HOJE/2026) TAMBÉM não credita aqui: depende de o comprador ser industrial, condição que a
    // v1 não modela (S4) — e é o que mantém 2026 ≡ HOJE também no crédito do comprador (A1/A2).
    const recuperaveis = coluna.tributosPorFora.filter((c) => c.recuperabilidade === 'RECUPERAVEL')
    memoria.push({
      rotulo: 'Regra',
      valor: `cliente REGULAR credita o IBS/CBS por fora integralmente (LC 214 art. 47): Σ ${recuperaveis.map((c) => c.codigo).join(' + ') || '—'}`,
    })
    avisarCondicionalNaoCreditado(coluna, memoria)
    credito = credito.add(sumMoney(recuperaveis.map((c) => c.valor)))
  }
  const embutido = creditoEmbutidoNoDas(coluna, ctx, memoria)
  if (embutido) credito = credito.add(embutido)
  // mesma condição do encadeamento anterior: só quando NENHUM dos ramos entrou e nada foi creditado
  if (coluna.tributosPorFora.length === 0 && !embutido && credito.eq(Money.zero()) && !cliente.creditaPisCofins && !ctx.saidaSubstituta) {
    memoria.push({ rotulo: 'Regra', valor: 'sem tributo creditável nesta coluna → sem crédito' })
  }
  // A4: idem ao lado hoje — só enquanto PIS/COFINS vigente na coluna (2026); de 2027 em diante = 0
  if (cliente.creditaPisCofins) credito = credito.add(creditoPisCofinsAdquirente(coluna, ctx, memoria))
  return credito
}

/**
 * Custo do COMPRADOR para uma coluna já precificada (§5.5). O preço do vendedor NÃO muda (BR-102): só o
 * crédito e, por consequência, o custo líquido = total da nota − crédito.
 */
export function custoCompradorOperacao(coluna: ColunaPreco, cliente: Cliente, ctx: ContextoComprador): ResultadoComprador {
  const memoria: PassoMemoria[] = [
    { rotulo: 'Comprador', valor: `${cliente.tipo} / ${cliente.regime} · lado ${ctx.lado} · vendedor ${ctx.vendedorRegime}` },
  ]
  const creditoComprador = creditoDoComprador(coluna, cliente, ctx, memoria)
  const custoCompradorLiquido = coluna.totalNota.sub(creditoComprador)
  memoria.push(
    { rotulo: 'Crédito do comprador', valor: creditoComprador.toDecimalString() },
    { rotulo: 'Custo líquido do comprador (total da nota − crédito)', valor: custoCompradorLiquido.toDecimalString() },
  )
  return { creditoComprador, custoCompradorLiquido, memoria }
}
