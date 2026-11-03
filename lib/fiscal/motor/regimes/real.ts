// Calculadora do LUCRO REAL — RegimeCalculator puro do §7. Aritmética 100% em money.ts (G02);
// arredondamento por linha (G04). Espelha regimes/presumido.ts no estilo.
//
// CONTRATO (decisão do Mauro): o motor recebe o lucro JÁ APURADO — as adições/exclusões do LALUR/LACS
// ficam FORA do engine (são caso-a-caso e o contador as apura). Entram como input:
//   • lucroReal   = base do IRPJ já ajustada (lucro líquido ± adições/exclusões), ANTES da compensação de
//                   prejuízo. Pode ser ≤ 0 (prejuízo do período → base 0, sem imposto).
//   • baseCsll    = base da CSLL já ajustada, ANTES da compensação de base negativa (pode diferir do IRPJ).
//   • prejuizoAcumuladoIrpj / baseNegativaAcumuladaCsll = saldos de períodos anteriores a compensar,
//                   sujeitos à TRAVA DOS 30% (art. 15 Lei 9.065/95): a compensação não excede 30% do lucro.
//   • receitaBruta + baseCreditosPisCofins = PIS/COFINS NÃO-CUMULATIVO (Lei 10.637/02 e 10.833/03):
//                   débito = receita × alíquota; crédito = base de créditos × alíquota; a recolher = débito
//                   − crédito (excesso de crédito vira SALDO CREDOR, não abate outros tributos).
//   • irrfFonte   = IRRF a compensar (crédito EXCLUSIVO do IRPJ; excesso = saldo credor).
// FORA DE ESCOPO (contrato): retenções de CSLL/PIS/COFINS que a empresa SOFRE como prestadora (CSRF 4,65%,
// IN 459) — são crédito contra esses tributos e ficam para a fase de retenções/reconciliação, não aqui.
//
// IRPJ = base × 15% + adicional 10% sobre a parcela que excede R$ 20.000 × meses. CSLL = base × 9%.
// Períodos: Real pode ser trimestral ou anual (com antecipações) — o motor calcula para o período informado
// (meses) e o adicional usa 20.000 × meses, como no Presumido. O selo definitivo é uma apuração real de Real.
import { Money, Rate, RATE_SCALE, sumMoney } from '../money'
import type { TaxCode } from '../contracts'

const RATE_UNIT = BigInt(10) ** RATE_SCALE

export interface ParametrosReal {
  irpjAliquota: string
  irpjAdicionalAliquota: string
  irpjAdicionalLimiteMensal: string // R$ decimal (ex.: "20000.00")
  csllAliquota: string
  pisAliquota: string // NÃO-cumulativo (ex.: "0.0165")
  cofinsAliquota: string // NÃO-cumulativo (ex.: "0.076")
  limiteCompensacaoPrejuizo: string // trava dos 30% (ex.: "0.30")
}
export interface TabelaReal {
  parametros: ParametrosReal
}

export interface EntradaReal {
  /** meses do período de apuração (trimestre = 3) — usado no limite do adicional. */
  meses: number
  /** base do IRPJ já ajustada (LALUR), antes da compensação de prejuízo. Pode ser ≤ 0. */
  lucroReal: string
  /** base da CSLL já ajustada, antes da compensação de base negativa. Pode ser ≤ 0. */
  baseCsll: string
  /** prejuízo fiscal (IRPJ) acumulado a compensar — trava de 30% do lucro. */
  prejuizoAcumuladoIrpj?: string
  /** base negativa da CSLL acumulada a compensar — trava de 30% da base. */
  baseNegativaAcumuladaCsll?: string
  /** receita bruta do período (base do débito de PIS/COFINS não-cumulativo). Ausente ⇒ PIS/COFINS = 0. */
  receitaBruta?: string
  /** base dos créditos de PIS/COFINS não-cumulativo (insumos etc.). */
  baseCreditosPisCofins?: string
  /** IRRF retido a compensar — abate o IRPJ devido (após adicional). */
  irrfFonte?: string
  /** estimativas mensais de IRPJ já recolhidas no ano (regime ANUAL por estimativa / balanço de
   *  redução-suspensão): compensam o devido ACUMULADO; o excesso é saldo dos recolhimentos. */
  antecipacoesIrpj?: string
  /** idem para a CSLL. */
  antecipacoesCsll?: string
}

export interface LinhaReal {
  tributo: TaxCode
  base: string
  aliquota: string
  valor: string
}
export interface DeducaoImposto {
  tipo: string
  tributo: TaxCode
  valor: string
}
export interface ResultadoReal {
  lucroReal: string
  baseIrpj: string // após compensação de prejuízo (trava 30%)
  baseCsll: string // após compensação de base negativa (trava 30%)
  linhas: LinhaReal[] // débitos: IRPJ, IRPJ_ADICIONAL, CSLL, PIS, COFINS
  deducoes: DeducaoImposto[] // IRRF (IRPJ) + créditos PIS/COFINS não-cumulativo
  irpjARecolher: string
  csllARecolher: string
  pisARecolher: string
  cofinsARecolher: string
  total: string // soma BRUTA das linhas de débito
  totalARecolher: string // soma dos "a recolher" por tributo (nunca negativo)
  memoria: Record<string, unknown>
}

export class RealInputInvalido extends Error {
  constructor(msg: string) {
    super(`REAL_INPUT_INVALIDO: ${msg}`)
    this.name = 'RealInputInvalido'
  }
}

function parseRateNaoNeg(s: string, campo: string): Rate {
  let r: Rate
  try {
    r = Rate.fromFractionString(s)
  } catch {
    throw new RealInputInvalido(`campo "${campo}" não é fração válida: ${s}`)
  }
  if (r.scaled < BigInt(0)) throw new RealInputInvalido(`campo "${campo}" não pode ser negativo: ${s}`)
  if (r.scaled > RATE_UNIT) throw new RealInputInvalido(`campo "${campo}" acima de 1,0 — use fração (0.15 = 15%): ${s}`)
  return r
}
function parseMoney(s: string, campo: string): Money {
  try {
    return Money.fromDecimalString(s)
  } catch {
    throw new RealInputInvalido(`campo "${campo}" não é valor monetário válido: ${s}`)
  }
}
function parseMoneyNaoNeg(s: string, campo: string): Money {
  const m = parseMoney(s, campo)
  if (m.minor < BigInt(0)) throw new RealInputInvalido(`campo "${campo}" não pode ser negativo: ${s}`)
  return m
}
function rateStr(r: Rate): string {
  const neg = r.scaled < BigInt(0)
  const a = neg ? -r.scaled : r.scaled
  const int = a / RATE_UNIT
  const frac = (a % RATE_UNIT).toString().padStart(Number(RATE_SCALE), '0').replace(/0+$/, '')
  return `${neg ? '-' : ''}${int}${frac ? '.' + frac : ''}`
}
const maxZero = (m: Money) => (m.minor < BigInt(0) ? Money.zero() : m)

/** Calcula o bloco federal do Lucro Real (IRPJ + adicional, CSLL, PIS/COFINS não-cumulativo). */
export function calcularReal(tabela: TabelaReal, entrada: EntradaReal): ResultadoReal {
  if (!Number.isInteger(entrada.meses) || entrada.meses <= 0) {
    throw new RealInputInvalido('meses do período deve ser inteiro > 0')
  }
  const p = tabela.parametros

  const irpjAliq = parseRateNaoNeg(p.irpjAliquota, 'irpjAliquota')
  const adicAliq = parseRateNaoNeg(p.irpjAdicionalAliquota, 'irpjAdicionalAliquota')
  const csllAliq = parseRateNaoNeg(p.csllAliquota, 'csllAliquota')
  const pisAliq = parseRateNaoNeg(p.pisAliquota, 'pisAliquota')
  const cofinsAliq = parseRateNaoNeg(p.cofinsAliquota, 'cofinsAliquota')
  const trava = parseRateNaoNeg(p.limiteCompensacaoPrejuizo, 'limiteCompensacaoPrejuizo')
  const limiteAdic = parseMoneyNaoNeg(p.irpjAdicionalLimiteMensal, 'irpjAdicionalLimiteMensal').applyRate(
    Rate.fromScaled(BigInt(entrada.meses) * RATE_UNIT),
  )

  // ── IRPJ: compensação de prejuízo limitada a 30% do lucro real (só quando lucro > 0) ──
  const lucroReal = parseMoney(entrada.lucroReal, 'lucroReal')
  const prejuizoIrpj = entrada.prejuizoAcumuladoIrpj !== undefined
    ? parseMoneyNaoNeg(entrada.prejuizoAcumuladoIrpj, 'prejuizoAcumuladoIrpj') : Money.zero()
  let compIrpj = Money.zero()
  if (lucroReal.minor > BigInt(0)) {
    const travaIrpj = lucroReal.applyRate(trava)
    compIrpj = prejuizoIrpj.lt(travaIrpj) ? prejuizoIrpj : travaIrpj
  }
  const baseIrpj = maxZero(lucroReal.sub(compIrpj))

  // ── CSLL: compensação de base negativa limitada a 30% da base (só quando base > 0) ──
  const baseCsllBruta = parseMoney(entrada.baseCsll, 'baseCsll')
  const baseNegCsll = entrada.baseNegativaAcumuladaCsll !== undefined
    ? parseMoneyNaoNeg(entrada.baseNegativaAcumuladaCsll, 'baseNegativaAcumuladaCsll') : Money.zero()
  let compCsll = Money.zero()
  if (baseCsllBruta.minor > BigInt(0)) {
    const travaCsll = baseCsllBruta.applyRate(trava)
    compCsll = baseNegCsll.lt(travaCsll) ? baseNegCsll : travaCsll
  }
  const baseCsll = maxZero(baseCsllBruta.sub(compCsll))

  const irpj = baseIrpj.applyRate(irpjAliq)
  const excedenteAdic = baseIrpj.gt(limiteAdic) ? baseIrpj.sub(limiteAdic) : Money.zero()
  const adicional = excedenteAdic.applyRate(adicAliq)
  const csll = baseCsll.applyRate(csllAliq)

  // ── PIS/COFINS NÃO-CUMULATIVO: débito − crédito (excesso de crédito = saldo credor) ──
  const receitaBruta = entrada.receitaBruta !== undefined ? parseMoneyNaoNeg(entrada.receitaBruta, 'receitaBruta') : Money.zero()
  const baseCreditos = entrada.baseCreditosPisCofins !== undefined
    ? parseMoneyNaoNeg(entrada.baseCreditosPisCofins, 'baseCreditosPisCofins') : Money.zero()
  const pisDebito = receitaBruta.applyRate(pisAliq)
  const pisCredito = baseCreditos.applyRate(pisAliq)
  const pisARecolher = maxZero(pisDebito.sub(pisCredito))
  const pisSaldoCredor = maxZero(pisCredito.sub(pisDebito))
  const cofinsDebito = receitaBruta.applyRate(cofinsAliq)
  const cofinsCredito = baseCreditos.applyRate(cofinsAliq)
  const cofinsARecolher = maxZero(cofinsDebito.sub(cofinsCredito))
  const cofinsSaldoCredor = maxZero(cofinsCredito.sub(cofinsDebito))

  // ── Deduções do imposto devido: IRRF (exclusivo do IRPJ) + ANTECIPAÇÕES (estimativas já pagas) ──
  // No regime anual por estimativa (redução/suspensão), o devido é ACUMULADO no ano e as estimativas já
  // recolhidas o compensam; o excesso é saldo dos recolhimentos (não fica negativo, não vaza entre tributos).
  const irpjDevido = irpj.add(adicional)
  const irrfRetido = entrada.irrfFonte !== undefined ? parseMoneyNaoNeg(entrada.irrfFonte, 'irrfFonte') : Money.zero()
  const irrfUsado = irrfRetido.gt(irpjDevido) ? irpjDevido : irrfRetido
  const irrfSaldoCredor = irrfRetido.sub(irrfUsado)
  const irpjAposIrrf = irpjDevido.sub(irrfUsado)
  const antecipIrpj = entrada.antecipacoesIrpj !== undefined ? parseMoneyNaoNeg(entrada.antecipacoesIrpj, 'antecipacoesIrpj') : Money.zero()
  const antecipIrpjUsada = antecipIrpj.gt(irpjAposIrrf) ? irpjAposIrrf : antecipIrpj
  const antecipIrpjSaldo = antecipIrpj.sub(antecipIrpjUsada)
  const irpjARecolher = irpjAposIrrf.sub(antecipIrpjUsada)
  const antecipCsll = entrada.antecipacoesCsll !== undefined ? parseMoneyNaoNeg(entrada.antecipacoesCsll, 'antecipacoesCsll') : Money.zero()
  const antecipCsllUsada = antecipCsll.gt(csll) ? csll : antecipCsll
  const antecipCsllSaldo = antecipCsll.sub(antecipCsllUsada)
  const csllARecolher = csll.sub(antecipCsllUsada)

  const linhas: LinhaReal[] = [
    { tributo: 'IRPJ', base: baseIrpj.toDecimalString(), aliquota: rateStr(irpjAliq), valor: irpj.toDecimalString() },
    { tributo: 'IRPJ_ADICIONAL', base: excedenteAdic.toDecimalString(), aliquota: rateStr(adicAliq), valor: adicional.toDecimalString() },
    { tributo: 'CSLL', base: baseCsll.toDecimalString(), aliquota: rateStr(csllAliq), valor: csll.toDecimalString() },
    { tributo: 'PIS', base: receitaBruta.toDecimalString(), aliquota: rateStr(pisAliq), valor: pisDebito.toDecimalString() },
    { tributo: 'COFINS', base: receitaBruta.toDecimalString(), aliquota: rateStr(cofinsAliq), valor: cofinsDebito.toDecimalString() },
  ]
  const total = sumMoney(linhas.map((l) => Money.fromDecimalString(l.valor)))

  // `deducoes` lista o valor EFETIVAMENTE USADO contra cada tributo (capado no débito), igual ao IRRF.
  // Assim vale a identidade total(bruto) − Σdeducoes = totalARecolher (a mesma do Presumido). O excesso de
  // crédito (saldo credor) fica só na memória — não abate outros tributos. [fold review MÉDIA]
  const pisCreditoUsado = pisCredito.gt(pisDebito) ? pisDebito : pisCredito
  const cofinsCreditoUsado = cofinsCredito.gt(cofinsDebito) ? cofinsDebito : cofinsCredito
  const deducoes: DeducaoImposto[] = []
  if (irrfUsado.minor > BigInt(0)) deducoes.push({ tipo: 'IRRF_A_COMPENSAR', tributo: 'IRPJ', valor: irrfUsado.toDecimalString() })
  if (antecipIrpjUsada.minor > BigInt(0)) deducoes.push({ tipo: 'ANTECIPACAO_ESTIMATIVA', tributo: 'IRPJ', valor: antecipIrpjUsada.toDecimalString() })
  if (antecipCsllUsada.minor > BigInt(0)) deducoes.push({ tipo: 'ANTECIPACAO_ESTIMATIVA', tributo: 'CSLL', valor: antecipCsllUsada.toDecimalString() })
  if (pisCreditoUsado.minor > BigInt(0)) deducoes.push({ tipo: 'CREDITO_NAO_CUMULATIVO', tributo: 'PIS', valor: pisCreditoUsado.toDecimalString() })
  if (cofinsCreditoUsado.minor > BigInt(0)) deducoes.push({ tipo: 'CREDITO_NAO_CUMULATIVO', tributo: 'COFINS', valor: cofinsCreditoUsado.toDecimalString() })

  const totalARecolher = sumMoney([irpjARecolher, csllARecolher, pisARecolher, cofinsARecolher])

  return {
    lucroReal: lucroReal.toDecimalString(),
    baseIrpj: baseIrpj.toDecimalString(),
    baseCsll: baseCsll.toDecimalString(),
    linhas,
    deducoes,
    irpjARecolher: irpjARecolher.toDecimalString(),
    csllARecolher: csllARecolher.toDecimalString(),
    pisARecolher: pisARecolher.toDecimalString(),
    cofinsARecolher: cofinsARecolher.toDecimalString(),
    total: total.toDecimalString(),
    totalARecolher: totalARecolher.toDecimalString(),
    memoria: {
      regime: 'real',
      meses: entrada.meses,
      formula: 'IRPJ=(lucroReal − min(prejuízo,30%×lucro))×15% + adic 10%>limite − IRRF; CSLL análoga a 9%; PIS/COFINS não-cumulativo = (receita − créditos)×alíq',
      limite_adicional: limiteAdic.toDecimalString(),
      irpj_devido: irpjDevido.toDecimalString(),
      compensacao_prejuizo_irpj: compIrpj.toDecimalString(),
      compensacao_base_negativa_csll: compCsll.toDecimalString(),
      irrf: irrfRetido.minor > BigInt(0)
        ? { retido: irrfRetido.toDecimalString(), aplicado: irrfUsado.toDecimalString(), saldo_credor: irrfSaldoCredor.toDecimalString() }
        : null,
      antecipacoes: (antecipIrpj.minor > BigInt(0) || antecipCsll.minor > BigInt(0))
        ? {
            irpj: { pago: antecipIrpj.toDecimalString(), usado: antecipIrpjUsada.toDecimalString(), saldo: antecipIrpjSaldo.toDecimalString() },
            csll: { pago: antecipCsll.toDecimalString(), usado: antecipCsllUsada.toDecimalString(), saldo: antecipCsllSaldo.toDecimalString() },
          }
        : null,
      pis: { debito: pisDebito.toDecimalString(), credito: pisCredito.toDecimalString(), a_recolher: pisARecolher.toDecimalString(), saldo_credor: pisSaldoCredor.toDecimalString() },
      cofins: { debito: cofinsDebito.toDecimalString(), credito: cofinsCredito.toDecimalString(), a_recolher: cofinsARecolher.toDecimalString(), saldo_credor: cofinsSaldoCredor.toDecimalString() },
      rounding: 'half_up por linha [G02/G04]',
    },
  }
}
