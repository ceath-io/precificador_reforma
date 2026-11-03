// MOTOR DE PREÇO EM CAMADAS (spec precificacao-tributaria). Separa, sem confundir:
//   preço econômico ≠ tributo ≠ total da nota ≠ crédito ≠ custo líquido.
//
// Duas famílias de tributo convivem (transição): INCLUDED (legado, dentro do preço — ISS/PIS-COFINS
// cumulativos) e OUTSIDE (IBS/CBS "por fora", em cima do preço econômico). O preço econômico se forma pelo
// DIVISOR só com os percentuais comerciais + margem + os tributos INCLUDED; os OUTSIDE entram por cima.
//
// PRECISÃO (NFR-001): dinheiro em decimal EXATO, nunca float. Cada grandeza monetária é UMA divisão racional
// arredondada a centavos DE UMA VEZ (sem passo intermediário) — assim o total do Cenário B fecha 135,38 (não
// 135,39) e não há erro de arredondamento duplo. Toda grandeza tem a forma  custo_centavos × fator ÷ denom,
// com fator/denom em escala 10 (o denom sai de 1 − comercial − margem − Σ INCLUDED). Alíquotas NÃO são
// hard-coded aqui: entram como regra (com ruleVersion) — o catálogo versionado é a fonte.

import { Money, Rate, RATE_SCALE, divRound } from './money'

const RATE_UNIT = BigInt(10) ** RATE_SCALE // 1,0 em escala 10

export type ModoTributo = 'INCLUDED' | 'OUTSIDE'
export type Recuperabilidade = 'RECUPERAVEL' | 'NAO_RECUPERAVEL' | 'CONDICIONAL'
export type EstrategiaPreco = 'LEGACY_INCLUDED_TAX' | 'IVA_OUTSIDE' | 'TRANSICAO_MISTA'

/** Regra de um tributo que incide na operação (entrada). Alíquota vem do catálogo, com sua versão. */
export interface EspecTributo {
  codigo: string
  aliquota: Rate
  modo: ModoTributo
  recuperabilidade: Recuperabilidade
  ruleVersion: string
}

/** Componente tributário calculado (saída, valores exibíveis em Money). */
export interface ComponenteTributo {
  codigo: string
  base: Money
  aliquota: Rate
  valor: Money
  modo: ModoTributo
  recuperabilidade: Recuperabilidade
  ruleVersion: string
}

export interface EntradaPreco {
  custo: Money // custo econômico do vendedor (já líquido dos créditos de ENTRADA dele)
  comissaoRate: Rate
  taxaFinanceiraRate: Rate
  rateioFixasRate: Rate
  margemAlvoRate: Rate
  tributos: EspecTributo[]
}

export interface PassoMemoria {
  rotulo: string
  valor: string
}

export interface ResultadoPreco {
  estrategia: EstrategiaPreco
  precoEconomico: Money
  tributos: ComponenteTributo[]
  totalTributos: Money // soma dos tributos POR FORA (os INCLUDED já estão no preço)
  totalOperacao: Money // invoiceTotal = preço econômico + tributos por fora
  memoria: PassoMemoria[]
  /** base do cálculo p/ a ótica do comprador (interno; escala do denominador). NÃO exibir. */
  _calc: { custoCent: bigint; denomScaled: bigint }
}

export class PrecoInvalido extends Error {
  constructor(public readonly code: string, msg: string) {
    super(`${code}: ${msg}`)
    this.name = 'PrecoInvalido'
  }
}

/** custo_centavos × fator(escala 10) ÷ denom(escala 10) → Money, com UM arredondamento. */
function centavos(custoCent: bigint, fatorScaled: bigint, denomScaled: bigint): Money {
  return Money.fromMinor(divRound(custoCent * fatorScaled, denomScaled))
}

function derivarEstrategia(tributos: EspecTributo[]): EstrategiaPreco {
  const temIncluded = tributos.some((t) => t.modo === 'INCLUDED')
  const temOutside = tributos.some((t) => t.modo === 'OUTSIDE')
  if (temIncluded && temOutside) return 'TRANSICAO_MISTA'
  if (temOutside) return 'IVA_OUTSIDE'
  return 'LEGACY_INCLUDED_TAX'
}

/**
 * Forma o preço em camadas. Denominador = 1 − comissão − taxa − rateio − margem − Σ(alíquotas INCLUDED).
 * OUTSIDE entram por cima do preço econômico. Erro se o denominador for ≤ 0 (margem/percentuais impossíveis).
 */
export function formarPreco(entrada: EntradaPreco): ResultadoPreco {
  const { custo, comissaoRate, taxaFinanceiraRate, rateioFixasRate, margemAlvoRate, tributos } = entrada
  if (custo.minor <= BigInt(0)) throw new PrecoInvalido('INVALID_COST', 'custo deve ser > 0')

  const somaIncluded = tributos
    .filter((t) => t.modo === 'INCLUDED')
    .reduce((acc, t) => acc + t.aliquota.scaled, BigInt(0))
  const denomScaled =
    RATE_UNIT - comissaoRate.scaled - taxaFinanceiraRate.scaled - rateioFixasRate.scaled - margemAlvoRate.scaled - somaIncluded
  if (denomScaled <= BigInt(0)) {
    throw new PrecoInvalido('INVALID_MARGIN_DENOMINATOR', 'percentuais + margem + tributos incluídos ≥ 100%')
  }

  const custoCent = custo.minor
  const precoEconomico = centavos(custoCent, RATE_UNIT, denomScaled)

  let porForaRateSum = BigInt(0)
  const componentes: ComponenteTributo[] = tributos.map((t) => {
    if (t.modo === 'OUTSIDE') porForaRateSum += t.aliquota.scaled
    return {
      codigo: t.codigo,
      base: precoEconomico, // tributo incide sobre o preço econômico
      aliquota: t.aliquota,
      valor: centavos(custoCent, t.aliquota.scaled, denomScaled), // = preço econômico × alíquota, exato
      modo: t.modo,
      recuperabilidade: t.recuperabilidade,
      ruleVersion: t.ruleVersion,
    }
  })

  const totalTributos = centavos(custoCent, porForaRateSum, denomScaled)
  const totalOperacao = centavos(custoCent, RATE_UNIT + porForaRateSum, denomScaled)

  const memoria: PassoMemoria[] = [
    { rotulo: 'Custo econômico', valor: custo.toDecimalString() },
    { rotulo: 'Preço econômico', valor: precoEconomico.toDecimalString() },
    ...componentes.map((c) => ({
      rotulo: `Tributo ${c.codigo} (${c.modo === 'OUTSIDE' ? 'por fora' : 'no preço'})`,
      valor: c.valor.toDecimalString(),
    })),
    { rotulo: 'Total da operação', valor: totalOperacao.toDecimalString() },
  ]

  return {
    estrategia: derivarEstrategia(tributos),
    precoEconomico,
    tributos: componentes,
    totalTributos,
    totalOperacao,
    memoria,
    _calc: { custoCent, denomScaled },
  }
}

export interface ResultadoComprador {
  tributoRecuperavel: Money
  tributoNaoRecuperavel: Money
  custoLiquidoAquisicao: Money
}

/**
 * Custo do COMPRADOR. `elegibilidade` = fração creditável (0..1) por código de tributo; ausente = 0.
 * Só tributos POR FORA e cuja natureza permite (RECUPERAVEL/CONDICIONAL — NAO_RECUPERAVEL nunca credita,
 * BR-002) geram crédito. Tudo em UMA divisão exata (custo × fator ÷ denom), arredondando na borda — por isso
 * o Cenário C dá 123,08 (não 123,07). Regime do comprador muda o crédito, NÃO o preço (REQ-008).
 */
export function custoComprador(
  resultado: ResultadoPreco,
  elegibilidade: Record<string, Rate> = {},
): ResultadoComprador {
  const { custoCent, denomScaled } = resultado._calc
  let porForaRateSum = BigInt(0) // escala 10
  let recFatorHi = BigInt(0) // Σ frac×alíquota, escala 20 (produto de dois escala-10)
  for (const c of resultado.tributos) {
    if (c.modo !== 'OUTSIDE') continue
    porForaRateSum += c.aliquota.scaled
    if (c.recuperabilidade === 'NAO_RECUPERAVEL') continue // natureza não recuperável → nunca credita
    const frac = elegibilidade[c.codigo]
    if (!frac) continue
    if (frac.scaled < BigInt(0)) throw new PrecoInvalido('INVALID_CREDIT_FRACTION', `fração creditável negativa em ${c.codigo}`)
    if (frac.scaled > RATE_UNIT) throw new PrecoInvalido('CREDIT_EXCEEDS_ELIGIBLE_AMOUNT', `fração > 100% em ${c.codigo}`)
    recFatorHi += frac.scaled * c.aliquota.scaled
  }
  const denomHi = denomScaled * RATE_UNIT // escala 20 (denom × RATE_UNIT) p/ casar com os fatores escala-20
  const porForaHi = porForaRateSum * RATE_UNIT
  const recuperavel = Money.fromMinor(divRound(custoCent * recFatorHi, denomHi))
  const naoRecuperavel = Money.fromMinor(divRound(custoCent * (porForaHi - recFatorHi), denomHi))
  // custo líquido = total − recuperável (fator escala-20 exato, sem subtrair valores já arredondados)
  const custoLiqFator = (RATE_UNIT + porForaRateSum) * RATE_UNIT - recFatorHi
  const custoLiquidoAquisicao = Money.fromMinor(divRound(custoCent * custoLiqFator, denomHi))
  return { tributoRecuperavel: recuperavel, tributoNaoRecuperavel: naoRecuperavel, custoLiquidoAquisicao }
}

export interface ValorAgregado {
  debitoLiquido: Money // tributo de saída − crédito de entrada recuperável
  valorAgregado: Money // base de saída − base de entrada
}

/**
 * Cadeia do valor agregado (Cenário E): o débito REAL do vendedor é o tributo de saída menos o crédito da
 * ENTRADA recuperável. Prova a não-cumulatividade: 10% sobre o valor agregado.
 */
export function debitoValorAgregado(args: {
  baseEntrada: Money
  tributoEntradaRecuperavel: Money
  baseSaida: Money
  tributoSaida: Money
}): ValorAgregado {
  return {
    debitoLiquido: args.tributoSaida.sub(args.tributoEntradaRecuperavel),
    valorAgregado: args.baseSaida.sub(args.baseEntrada),
  }
}
