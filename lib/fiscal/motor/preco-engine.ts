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
//
// BASE REDUZIDA (6f, 30-nov-2026): um tributo pode ter base MENOR que o preço econômico — a lei tira dela o
// valor de outros tributos que estão DENTRO do preço (PIS/COFINS sem o ICMS, STF Tema 69; IBS/CBS sem ICMS,
// ISS, PIS e COFINS de 2026 a 2032, LC 214 art. 12 §2º V). Quem diz QUAIS é a camada de cima, por
// `EspecTributo.excluiDaBase`; o engine só aplica. Como os tributos excluídos também são fração do preço, a
// alíquota EFETIVA sobre o preço é alíquota × (1 − Σ efetivas dos excluídos) — e a conta continua sendo UMA
// divisão por grandeza, agora com fator/denom em escala 30 (10³⁰), exata. Sem exclusão, escala 30 é a mesma
// razão da escala 10 multiplicada em cima e embaixo por 10²⁰: todo número sai IDÊNTICO ao de antes.

import { Money, Rate, RATE_SCALE, divRound, sumMoney } from './money'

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
  /**
   * Códigos dos tributos INCLUDED cujo VALOR sai da base deste: base = preço econômico − Σ deles.
   * Ausente/vazio = base cheia (o preço econômico, como sempre foi). Código que não está na coluna, ou que
   * está POR FORA, não muda nada — só o que está dentro do preço pode sair dele.
   */
  excluiDaBase?: readonly string[]
  /** O porquê da base reduzida, para a memória de cálculo (ex.: "STF, Tema 69"). */
  fundamentoBase?: string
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
  /** base do cálculo p/ a ótica do comprador (interno; denom e efetivas em escala 30, `efetivas` alinhada
   *  a `tributos`). NÃO exibir. */
  _calc: { custoCent: bigint; denom: bigint; efetivas: bigint[] }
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

/** 1,0 em escala 30: a escala de trabalho de quem tem base reduzida (alíquota × (1 − Σ efetivas), exata). */
const UNIDADE_30 = RATE_UNIT * RATE_UNIT * RATE_UNIT

/** Alíquotas EFETIVAS sobre o preço econômico (escala 30) e, de cada tributo, a parte do preço que fica FORA
 *  da sua base (escala 30). Sem exclusão: efetiva = alíquota × 10²⁰ e fora = 0. */
export interface BasesEfetivas {
  efetivas: bigint[]
  foraDaBase: bigint[]
  /** de cada tributo, os ÍNDICES dos tributos que de fato saíram da sua base (presentes, INCLUDED, efetiva > 0) */
  excluidos: number[][]
}

/**
 * Resolve as bases reduzidas (`excluiDaBase`). Só tributo INCLUDED sai da base de outro (o que está por fora
 * não faz parte do preço econômico). Encadeamento permitido: o excluído pode ter a sua própria base reduzida
 * (IBS/CBS tira o PIS/COFINS, que já é sem o ICMS) — a efetiva dele entra pronta. Ciclo, base negativa ou
 * conta que deixaria de ser exata (encadeamento de 3+ níveis) → PrecoInvalido, nunca número aproximado.
 */
export function resolverBases(tributos: EspecTributo[]): BasesEfetivas {
  const indicesPorCodigo = new Map<string, number[]>()
  tributos.forEach((t, i) => indicesPorCodigo.set(t.codigo, [...(indicesPorCodigo.get(t.codigo) ?? []), i]))
  const efetivas: Array<bigint | undefined> = tributos.map(() => undefined)
  const foraDaBase: bigint[] = tributos.map(() => BigInt(0))
  const excluidos: number[][] = tributos.map(() => [])
  const visitando = new Set<number>()

  const efetiva = (i: number): bigint => {
    const pronta = efetivas[i]
    if (pronta !== undefined) return pronta
    const t = tributos[i]
    if (visitando.has(i)) throw new PrecoInvalido('INVALID_TAX_BASE', `exclusão de base circular em ${t.codigo}`)
    visitando.add(i)
    let fora = BigInt(0)
    for (const codigo of t.excluiDaBase ?? []) {
      for (const j of indicesPorCodigo.get(codigo) ?? []) {
        if (j === i || tributos[j].modo !== 'INCLUDED') continue
        const ej = efetiva(j)
        if (ej === BigInt(0)) continue // alíquota 0 (ICMS zerado por ST/isento): nada sai
        fora += ej
        excluidos[i].push(j)
      }
    }
    if (fora > UNIDADE_30) {
      throw new PrecoInvalido('INVALID_TAX_BASE', `base de ${t.codigo} negativa: os tributos excluídos passam de 100%`)
    }
    const numerador = t.aliquota.scaled * (UNIDADE_30 - fora) // escala 40
    if (numerador % RATE_UNIT !== BigInt(0)) {
      throw new PrecoInvalido('INVALID_TAX_BASE', `base de ${t.codigo} encadeada fundo demais para a conta exata`)
    }
    visitando.delete(i)
    foraDaBase[i] = fora
    const v = numerador / RATE_UNIT
    efetivas[i] = v
    return v
  }

  return { efetivas: tributos.map((_, i) => efetiva(i)), foraDaBase, excluidos }
}

/**
 * A BASE que se mostra: o preço econômico menos os VALORES (já arredondados) dos tributos que saíram dela —
 * como a nota fiscal faz, e como a pessoa confere ("1.547,87 − ICMS 278,62 = 1.269,25"). O VALOR do tributo
 * continua sendo a divisão exata (G02), e por isso base × alíquota pode diferir dele em 1 centavo.
 */
export function basesParaExibir(precoEconomico: Money, componentes: ComponenteTributo[], excluidos: number[][]): Money[] {
  return componentes.map((_, i) =>
    excluidos[i].length === 0 ? precoEconomico : precoEconomico.sub(sumMoney(excluidos[i].map((j) => componentes[j].valor))),
  )
}

/**
 * Forma o preço em camadas. Denominador = 1 − comissão − taxa − rateio − margem − Σ(alíquotas EFETIVAS
 * INCLUDED). OUTSIDE entram por cima do preço econômico, cada um sobre a SUA base (o preço econômico menos
 * o que `excluiDaBase` tira). Erro se o denominador for ≤ 0 (margem/percentuais impossíveis).
 */
export function formarPreco(entrada: EntradaPreco): ResultadoPreco {
  const { custo, comissaoRate, taxaFinanceiraRate, rateioFixasRate, margemAlvoRate, tributos } = entrada
  if (custo.minor <= BigInt(0)) throw new PrecoInvalido('INVALID_COST', 'custo deve ser > 0')

  const { efetivas, excluidos } = resolverBases(tributos)
  const somaIncluded = tributos.reduce(
    (acc, t, i) => (t.modo === 'INCLUDED' ? acc + efetivas[i] : acc),
    BigInt(0),
  )
  const comercialMaisMargem =
    comissaoRate.scaled + taxaFinanceiraRate.scaled + rateioFixasRate.scaled + margemAlvoRate.scaled
  const denom = UNIDADE_30 - comercialMaisMargem * RATE_UNIT * RATE_UNIT - somaIncluded // escala 30
  if (denom <= BigInt(0)) {
    throw new PrecoInvalido('INVALID_MARGIN_DENOMINATOR', 'percentuais + margem + tributos incluídos ≥ 100%')
  }

  const custoCent = custo.minor
  const precoEconomico = centavos(custoCent, UNIDADE_30, denom)

  let porForaSum = BigInt(0)
  const semBase: ComponenteTributo[] = tributos.map((t, i) => {
    if (t.modo === 'OUTSIDE') porForaSum += efetivas[i]
    return {
      codigo: t.codigo,
      base: precoEconomico, // tributo incide sobre o preço econômico — a base reduzida entra logo abaixo
      aliquota: t.aliquota,
      valor: centavos(custoCent, efetivas[i], denom), // = preço econômico × alíquota efetiva, exato
      modo: t.modo,
      recuperabilidade: t.recuperabilidade,
      ruleVersion: t.ruleVersion,
    }
  })
  const bases = basesParaExibir(precoEconomico, semBase, excluidos)
  const componentes = semBase.map((c, i) => ({ ...c, base: bases[i] }))

  const totalTributos = centavos(custoCent, porForaSum, denom)
  const totalOperacao = centavos(custoCent, UNIDADE_30 + porForaSum, denom)

  const memoria: PassoMemoria[] = [
    { rotulo: 'Custo econômico', valor: custo.toDecimalString() },
    { rotulo: 'Preço econômico', valor: precoEconomico.toDecimalString() },
    ...componentes.flatMap((c, i) => passosDoTributo(tributos[i], c, excluidos[i].map((j) => tributos[j].codigo))),
    { rotulo: 'Total da operação', valor: totalOperacao.toDecimalString() },
  ]

  return {
    estrategia: derivarEstrategia(tributos),
    precoEconomico,
    tributos: componentes,
    totalTributos,
    totalOperacao,
    memoria,
    _calc: { custoCent, denom, efetivas },
  }
}

/** A linha do tributo na memória — e, quando a base é reduzida, a linha da base antes, com o fundamento.
 *  `codigosExcluidos` são só os que DE FATO saíram (presentes na coluna, no preço e com alíquota > 0). */
export function passosDoTributo(t: EspecTributo, c: ComponenteTributo, codigosExcluidos: string[]): PassoMemoria[] {
  const passo = {
    rotulo: `Tributo ${c.codigo} (${c.modo === 'OUTSIDE' ? 'por fora' : 'no preço'})`,
    valor: c.valor.toDecimalString(),
  }
  if (codigosExcluidos.length === 0) return [passo]
  const excluidos = [...new Set(codigosExcluidos)].join(' − ')
  const fundamento = t.fundamentoBase ? ` — ${t.fundamentoBase}` : ''
  return [{ rotulo: `Base de ${c.codigo} (preço econômico − ${excluidos}${fundamento})`, valor: c.base.toDecimalString() }, passo]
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
  const { custoCent, denom, efetivas } = resultado._calc
  let porForaSum = BigInt(0) // escala 30 (alíquotas EFETIVAS — base reduzida já aplicada)
  let recFatorHi = BigInt(0) // Σ frac×efetiva, escala 40
  resultado.tributos.forEach((c, i) => {
    if (c.modo !== 'OUTSIDE') return
    porForaSum += efetivas[i]
    if (c.recuperabilidade === 'NAO_RECUPERAVEL') return // natureza não recuperável → nunca credita
    const frac = elegibilidade[c.codigo]
    if (!frac) return
    if (frac.scaled < BigInt(0)) throw new PrecoInvalido('INVALID_CREDIT_FRACTION', `fração creditável negativa em ${c.codigo}`)
    if (frac.scaled > RATE_UNIT) throw new PrecoInvalido('CREDIT_EXCEEDS_ELIGIBLE_AMOUNT', `fração > 100% em ${c.codigo}`)
    recFatorHi += frac.scaled * efetivas[i]
  })
  const denomHi = denom * RATE_UNIT // escala 40 (denom × RATE_UNIT) p/ casar com os fatores escala-40
  const porForaHi = porForaSum * RATE_UNIT
  const recuperavel = Money.fromMinor(divRound(custoCent * recFatorHi, denomHi))
  const naoRecuperavel = Money.fromMinor(divRound(custoCent * (porForaHi - recFatorHi), denomHi))
  // custo líquido = total − recuperável (fator escala-40 exato, sem subtrair valores já arredondados)
  const custoLiqFator = (UNIDADE_30 + porForaSum) * RATE_UNIT - recFatorHi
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
