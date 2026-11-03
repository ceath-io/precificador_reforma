// Motor de PRECIFICAÇÃO (P1) — PURO e determinístico. Dado o custo econômico líquido do vendedor e o
// tributo de SAÍDA como FUNÇÃO do preço (injetado — na Reforma vem da Calculadora oficial via IBS/CBS,
// mas a assinatura é genérica p/ suportar regimes não-lineares depois), resolve o preço para um objetivo e
// entrega as DUAS lentes do comparativo pedido pelo Mauro:
//   • VENDEDOR (quem vende): margem/lucro do vendedor sobre o preço financeiro.
//   • COMPRADOR (quem compra, B2B): como o IBS/CBS é não-cumulativo, o comprador CREDITA o imposto → o que
//     importa a ele é o CUSTO ECONÔMICO LÍQUIDO = preço − crédito. B2C não credita (crédito = 0).
//
// Dinheiro sempre em Money (centavos bigint, half-up G02); NUNCA float autoritativo. Solver = bisseção
// determinística (tol R$ 0,01, sem otimização estocástica); erro explícito se não convergir (§7/§12 do spec).

import { Money, Rate, RATE_SCALE, divRound } from './money'

const RATE_UNIT = BigInt(10) ** RATE_SCALE
const TOL = BigInt(1) // 1 centavo (§7: tolerância de preço = R$ 0,01)
const MAX_EXPANSOES = 80 // dobras do teto ao procurar o bracket
const MAX_BISSECOES = 128 // com bracket em centavos, ~50 já bastam; teto de segurança

export type ObjetivoPreco = 'keep_price' | 'keep_margin_percent' | 'keep_unit_profit'
export type ClienteTipo = 'b2b' | 'b2c'

/** Tributo de saída e crédito do comprador como FUNÇÃO do preço bruto (injetados — sem rede, testáveis). */
export interface DepsPrecificacao {
  tributoSaida: (preco: Money) => Money // IBS/CBS (e/ou tributos de saída do regime) sobre o preço
  creditoComprador: (preco: Money) => Money // crédito transferível ao comprador B2B (0 se B2C)
}

export interface EntradaPrecificacao {
  custoLiquido: Money // custo econômico líquido do vendedor (custo bruto − créditos recuperáveis do vendedor)
  objetivo: ObjetivoPreco
  precoHoje?: Money // preço financeiro atual — obrigatório em keep_price; opcional como chute inicial
  margemAlvo?: Rate // keep_margin_percent: margem-alvo sobre o preço (ex.: 0,30 = 30%). Ex.: a margem de hoje.
  lucroAlvo?: Money // keep_unit_profit: lucro unitário-alvo em R$
}

export interface ResultadoPrecificacao {
  objetivo: ObjetivoPreco
  precoNovo: Money
  tributoSaida: Money
  receitaLiquida: Money // preço − tributo de saída (o que sobra para o vendedor cobrir custo + lucro)
  custoLiquido: Money
  lucroUnitario: Money // receita líquida − custo líquido (visão VENDEDOR)
  margem: Rate // lucro / preço (visão VENDEDOR)
  creditoComprador: Money // crédito de IBS/CBS transferível (B2B)
  custoCompradorLiquido: Money // preço − crédito (visão COMPRADOR)
  solverIteracoes: number
  memoria: Record<string, string>
}

export class PrecificacaoInvalida extends Error {
  constructor(msg: string) {
    super(`PRECIFICACAO_INVALIDA: ${msg}`)
    this.name = 'PrecificacaoInvalida'
  }
}
export class SolverNaoConvergiu extends Error {
  constructor(msg: string) {
    super(`SOLVER_NAO_CONVERGIU: ${msg}`)
    this.name = 'SolverNaoConvergiu'
  }
}

/** margem = lucro / preço (fração escala 10). Exige preço > 0. */
function margemDe(lucro: Money, preco: Money): Rate {
  if (preco.minor <= BigInt(0)) throw new PrecificacaoInvalida('margem exige preço > 0')
  return Rate.fromScaled(divRound(lucro.minor * RATE_UNIT, preco.minor))
}

/** Avalia as grandezas num preço candidato. */
function avaliar(preco: Money, custoLiquido: Money, deps: DepsPrecificacao) {
  const tributoSaida = deps.tributoSaida(preco)
  const receitaLiquida = preco.sub(tributoSaida)
  const lucroUnitario = receitaLiquida.sub(custoLiquido)
  const creditoComprador = deps.creditoComprador(preco)
  const custoCompradorLiquido = preco.sub(creditoComprador)
  return { tributoSaida, receitaLiquida, lucroUnitario, creditoComprador, custoCompradorLiquido }
}

/** Divisão inteira com teto (a,b > 0). */
function divCeil(a: bigint, b: bigint): bigint {
  return (a + b - BigInt(1)) / b
}

/**
 * MENOR preço (em centavos) cuja métrica ATINGE/ULTRAPASSA o alvo.
 *
 * A bisseção acha rápido a fronteira do bracket [lo=false, hi=true]. Mas o predicado NEM SEMPRE é monotônico:
 * como o tributo de saída é arredondado half-up POR LINHA, a margem vira uma "serra" perto do cruzamento
 * (atinge→não-atinge→atinge), então o `hi` da bisseção pode ficar 1..N centavos ACIMA do mínimo real. Por
 * isso, depois da bisseção, um BACK-SCAN determinístico varre `janelaBackscan` centavos abaixo de `hi` e
 * adota o menor preço que ainda atinge — honrando "MENOR preço". Para predicados monotônicos (keep_unit_profit),
 * passe janelaBackscan=0 (sem varredura). Bisseção até 1 centavo; erro se o alvo for inatingível (assíntota).
 */
function resolverPreco(
  atingiu: (preco: Money) => boolean,
  chuteInicial: Money,
  janelaBackscan: bigint = BigInt(0),
): { preco: Money; iteracoes: number } {
  let lo = Money.fromMinor(BigInt(0)) // preço 0 nunca atinge (guarda: métrica false em preço ≤ 0)
  let hiMinor = chuteInicial.minor > BigInt(0) ? chuteInicial.minor : BigInt(10000) // ≥ R$100 p/ começar
  let hi = Money.fromMinor(hiMinor)
  let expansoes = 0
  while (!atingiu(hi)) {
    hiMinor *= BigInt(2)
    hi = Money.fromMinor(hiMinor)
    expansoes += 1
    if (expansoes > MAX_EXPANSOES) {
      throw new SolverNaoConvergiu('a métrica nunca atinge o alvo (margem/lucro inatingível para este tributo)')
    }
  }
  let bissecoes = 0
  while (hi.minor - lo.minor > TOL) {
    const mid = Money.fromMinor((lo.minor + hi.minor) / BigInt(2))
    if (atingiu(mid)) hi = mid
    else lo = mid
    bissecoes += 1
    if (bissecoes > MAX_BISSECOES) throw new SolverNaoConvergiu('bisseção excedeu o limite de iterações')
  }
  // back-scan p/ predicado não-monotônico: varre a janela abaixo de hi e fica com o MENOR preço válido.
  let precoMin = hi
  let varridas = 0
  if (janelaBackscan > BigInt(0)) {
    const limite = hi.minor - janelaBackscan > BigInt(1) ? hi.minor - janelaBackscan : BigInt(1)
    for (let p = hi.minor - BigInt(1); p >= limite; p -= BigInt(1)) {
      varridas += 1
      if (atingiu(Money.fromMinor(p))) precoMin = Money.fromMinor(p)
    }
  }
  return { preco: precoMin, iteracoes: expansoes + bissecoes + varridas }
}

// Teto de segurança da janela de back-scan (centavos). Só é atingido com margem-alvo colada na assíntota
// (denominador quase zero), caso degenerado próximo da não-convergência — aí a minimalidade é aproximada.
const JANELA_BACKSCAN_MAX = BigInt(200000)

/**
 * Dimensiona a janela de back-scan p/ keep_margin: 1 centavo de erro de arredondamento no tributo desloca o
 * cruzamento em ~ RATE_UNIT/(1 − aliqEfetiva − alvo) centavos. Estima a alíquota efetiva sondando o tributo
 * num preço de referência alto (exato p/ tributo LINEAR = caso da Reforma; aproximado + folga p/ não-linear).
 */
function janelaBackscanMargem(alvo: Rate, deps: DepsPrecificacao): bigint {
  const ref = Money.fromMinor(BigInt(1000000)) // R$10.000 — referência estável p/ a alíquota efetiva
  const aScaled = divRound(deps.tributoSaida(ref).minor * RATE_UNIT, ref.minor)
  const denom = RATE_UNIT - aScaled - alvo.scaled
  if (denom <= BigInt(0)) return JANELA_BACKSCAN_MAX
  const janela = divCeil(RATE_UNIT, denom) + BigInt(8) // folga p/ não-linearidade/arredondamento
  return janela > JANELA_BACKSCAN_MAX ? JANELA_BACKSCAN_MAX : janela
}

/** Precifica um serviço para um objetivo, entregando as lentes vendedor (margem) e comprador (custo líquido). */
export function precificarServico(entrada: EntradaPrecificacao, deps: DepsPrecificacao): ResultadoPrecificacao {
  const { custoLiquido, objetivo } = entrada
  if (custoLiquido.minor < BigInt(0)) throw new PrecificacaoInvalida('custo líquido negativo')

  let precoNovo: Money
  let iteracoes = 0
  const memoria: Record<string, string> = { objetivo }

  if (objetivo === 'keep_price') {
    if (!entrada.precoHoje || entrada.precoHoje.minor <= BigInt(0)) {
      throw new PrecificacaoInvalida('keep_price exige preço de hoje > 0')
    }
    precoNovo = entrada.precoHoje
    memoria.preco_fixado = precoNovo.toDecimalString()
  } else if (objetivo === 'keep_margin_percent') {
    const alvo = entrada.margemAlvo
    if (!alvo) throw new PrecificacaoInvalida('keep_margin_percent exige margem-alvo')
    // atinge quando margem(preço) ≥ alvo  ⟺  lucro·1e10 ≥ alvo.scaled·preço  (bigint puro, sem float)
    const atingiu = (preco: Money) => {
      if (preco.minor <= BigInt(0)) return false
      const { lucroUnitario } = avaliar(preco, custoLiquido, deps)
      return lucroUnitario.minor * RATE_UNIT >= alvo.scaled * preco.minor
    }
    // margem é NÃO-monotônica (serra do arredondamento) → back-scan p/ o menor preço real.
    const r = resolverPreco(atingiu, entrada.precoHoje ?? custoLiquido, janelaBackscanMargem(alvo, deps))
    precoNovo = r.preco
    iteracoes = r.iteracoes
    memoria.margem_alvo = alvo.scaled.toString()
    memoria.solver = `bisseção + back-scan ${iteracoes} it (tol R$0,01)`
  } else {
    // keep_unit_profit
    const alvo = entrada.lucroAlvo
    if (!alvo) throw new PrecificacaoInvalida('keep_unit_profit exige lucro-alvo')
    const atingiu = (preco: Money) => {
      if (preco.minor <= BigInt(0)) return false
      const { lucroUnitario } = avaliar(preco, custoLiquido, deps)
      return lucroUnitario.minor >= alvo.minor
    }
    const r = resolverPreco(atingiu, entrada.precoHoje ?? custoLiquido)
    precoNovo = r.preco
    iteracoes = r.iteracoes
    memoria.lucro_alvo = alvo.toDecimalString()
    memoria.solver = `bisseção ${iteracoes} it (tol R$0,01)`
  }

  const g = avaliar(precoNovo, custoLiquido, deps)
  const margem = margemDe(g.lucroUnitario, precoNovo)
  memoria.preco_novo = precoNovo.toDecimalString()
  memoria.tributo_saida = g.tributoSaida.toDecimalString()
  memoria.receita_liquida = g.receitaLiquida.toDecimalString()
  memoria.lucro_unitario = g.lucroUnitario.toDecimalString()
  memoria.credito_comprador = g.creditoComprador.toDecimalString()
  memoria.custo_comprador_liquido = g.custoCompradorLiquido.toDecimalString()

  return {
    objetivo,
    precoNovo,
    tributoSaida: g.tributoSaida,
    receitaLiquida: g.receitaLiquida,
    custoLiquido,
    lucroUnitario: g.lucroUnitario,
    margem,
    creditoComprador: g.creditoComprador,
    custoCompradorLiquido: g.custoCompradorLiquido,
    solverIteracoes: iteracoes,
    memoria,
  }
}

/**
 * Helper: deps para a Reforma (IBS/CBS LINEAR na base = preço). `aliquotaSaida` = (vIBS+vCBS)/base efetivo
 * (lido da Calculadora oficial); `creditoCompradorFrac` = fração creditável ao comprador (B2B ~1,0; B2C 0).
 */
export function depsReformaLinear(aliquotaSaida: Rate, creditoCompradorFrac: Rate): DepsPrecificacao {
  return {
    tributoSaida: (preco) => preco.applyRate(aliquotaSaida),
    creditoComprador: (preco) => preco.applyRate(aliquotaSaida).applyRate(creditoCompradorFrac),
  }
}

/** Margem do vendedor HOJE, para usar como margem-alvo ("manter a margem de hoje"). */
export function margemHoje(precoHoje: Money, tributoHoje: Money, custoLiquido: Money): Rate {
  const lucro = precoHoje.sub(tributoHoje).sub(custoLiquido)
  return margemDe(lucro, precoHoje)
}
