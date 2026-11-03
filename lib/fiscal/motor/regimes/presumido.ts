// Calculadora do LUCRO PRESUMIDO — bloco FEDERAL + ISS. RegimeCalculator puro do §7. DATA-DRIVEN:
// a tabela (presunção por atividade + alíquotas fixas) entra como parâmetro (catálogo S8), e a presunção
// de CADA atividade pode ser SOBREPOSTA no input (particularidade — decisão do Mauro). Aritmética 100%
// em money.ts (G02); arredondamento por linha (G04). SEM ICMS/IPI aqui — apuração própria por
// débito/crédito por NCM é a fase S2 (módulo à parte).
//
// S2a "grau cliente A" (24-ago): estende o motor com mecânicas de apuração real, TODAS opcionais (ausência =
// comportamento S1 idêntico, byte-a-byte, p/ não regredir o que está deployado):
//   • receitaFinanceira: rendas de aplicações financeiras — presunção 100% no IRPJ E na CSLL; entram na base
//     do IRPJ 15% e do adicional 10% (a RFB mostra "em separado" mas SOMA ao imposto devido); FORA de
//     PIS/COFINS e do majorável da LC 224/25. O IRRF retido sobre elas abate o IRPJ (ver irrfFonte).
//   • irrfFonte: IRRF a compensar (retido na fonte) — abate o IRPJ DEVIDO (após adicional), não a base.
//   • descontos: deduções da BASE (descontos concedidos) — cada um com sua presunção (reduz base e majorável).
//   • lc224: majoração de 10% na PRESUNÇÃO (LC 224/2025) sobre a receita bruta que excede o limite
//     proporcional (R$ 5.000.000/ano ⇒ meses/12). Rateio proporcional por atividade (bucket de presunção),
//     FLOOR/truncamento no bloco (convenção da RFB). Ver [[reference_lc224_presumido]]. Toggle por análise.
//   • basePisCofins: base do PIS/COFINS (mensal/regime de caixa da imobiliária) — quando ausente, usa a
//     receita das atividades (comportamento S1). PIS/COFINS NUNCA incidem sobre a receita financeira.
//
// Regras (Lei 9.249/95 + 9.430/96 + LC 224/25):
//  • Base presumida IRPJ = Σ(receita_atividade × % presunção IRPJ) − deduções + financeira×100% + adicional LC224.
//    Base CSLL análoga (financeira entra na base normal). IRPJ = base × 15%; ADICIONAL = 10% sobre a parcela
//    que exceder R$ 20.000 × meses (trimestral R$ 60.000). CSLL = base × 9%. IRPJ/CSLL TRIMESTRAIS.
//  • PIS 0,65% + COFINS 3% sobre a base cumulativa (mensal). ISS = receita de serviço × alíquota do município.
// CONTRATO: receita já segregada por atividade; períodos coerentes (o orquestrador garante). A base presumida
// é arredondada a centavos POR ATIVIDADE e somada (convenção da ECF); o golden do DARF (cliente A) sela a
// convenção final — bate ao centavo (IRPJ a recolher 140.707,45 / CSLL 75.104,75, 2ºT/2026).
import { Money, Rate, RATE_SCALE, divRound, sumMoney } from '../money'
import type { TaxCode, EligibilityStatus } from '../contracts'

const RATE_UNIT = BigInt(10) ** RATE_SCALE

// Categorias de presunção (Lei 9.249 art. 15/20). Os % vêm da tabela (catálogo); a categoria é escolha
// do usuário por atividade. Casos de borda (ex.: CSLL de transporte de passageiros) o usuário ajusta via
// override — e o golden do contador (DARF real) sela os valores finais.
export type CategoriaPresuncao =
  | 'revenda_combustivel'
  | 'comercio_industria'
  | 'transporte_carga'
  | 'transporte_passageiros'
  | 'servico_hospitalar'
  | 'servico_pequeno_porte'
  | 'servico_geral'
  | 'profissao_regulamentada'

// As categorias em runtime (= chaves esperadas no parameter_set). `satisfies` barra typo/extra; a asserção
// abaixo falha a compilação se o union ganhar um valor que não esteja aqui — mantém lista e union em sincronia.
// Usada pelo loader para EXIGIR o conjunto canônico completo (catálogo incompleto falha no load, não tarde).
export const CATEGORIAS_PRESUNCAO = [
  'revenda_combustivel', 'comercio_industria', 'transporte_carga', 'transporte_passageiros',
  'servico_hospitalar', 'servico_pequeno_porte', 'servico_geral', 'profissao_regulamentada',
] as const satisfies readonly CategoriaPresuncao[]
type _CoberturaCategoria = CategoriaPresuncao extends (typeof CATEGORIAS_PRESUNCAO)[number] ? true : never
export const _CATEGORIAS_PRESUNCAO_COMPLETO: _CoberturaCategoria = true

export interface PresuncaoCategoria {
  irpj: string // fração da base presumida de IRPJ
  csll: string // fração da base presumida de CSLL
}
export interface ParametrosPresumido {
  irpjAliquota: string
  irpjAdicionalAliquota: string
  irpjAdicionalLimiteMensal: string // R$ decimal (ex.: "20000.00")
  csllAliquota: string
  pisAliquota: string
  cofinsAliquota: string
  /** LC 224/25: fração de acréscimo na presunção (ex.: "0.10" = +10%). Exigido só quando lc224 é aplicado. */
  lc224MajoracaoFrac?: string
  /** LC 224/25: limite ANUAL de receita bruta (ex.: "5000000.00"); o período usa meses/12. Idem. */
  lc224LimiteAnual?: string
  /** ELEGIBILIDADE: limite ANUAL de receita bruta p/ optar pelo Presumido (Lei 12.814/13: "78000000.00").
   * Opcional no catálogo — ausente (v1/v2) → o motor usa o default LIMITE_PRESUMIDO_ANUAL. */
  limiteElegibilidadeAnual?: string
}
export interface TabelaPresumido {
  parametros: ParametrosPresumido
  presuncao: Record<CategoriaPresuncao, PresuncaoCategoria>
}

export interface AtividadePresumido {
  categoria: CategoriaPresuncao
  receita: string // R$ decimal — receita da atividade no período
  /** overrides de presunção (particularidade); se ausentes, usa a tabela da categoria. */
  presuncaoIrpj?: string
  presuncaoCsll?: string
  /** alíquota de ISS (fração) quando a atividade é serviço tributado pelo município. */
  issAliquota?: string
}
/** Dedução da base (ex.: descontos concedidos) — abatida na presunção informada (reduz base e majorável). */
export interface DescontoPresumido {
  valor: string
  presuncaoIrpj: string
  presuncaoCsll: string
}
/** Majoração LC 224/25 (a mera presença liga o cálculo — toggle por análise). */
export interface Lc224Entrada {
  /** excedente já consumido em períodos anteriores do ano (aumenta o limite do período). Default 0. */
  acumuladoAnterior?: string
}
export interface EntradaPresumido {
  /** meses do período de apuração (trimestre = 3) — usado no limite do adicional e no rateio da LC 224/25. */
  meses: number
  atividades: AtividadePresumido[]
  // ── extensões grau cliente A (todas opcionais; ausência = comportamento S1) ──────────────────────────
  /** rendas de aplicações financeiras: presunção 100% IRPJ+CSLL; fora de PIS/COFINS e do majorável LC224. */
  receitaFinanceira?: string
  /** IRRF retido na fonte a compensar — abate o IRPJ devido (após adicional). */
  irrfFonte?: string
  /** deduções da base (descontos concedidos). */
  descontos?: DescontoPresumido[]
  /** majoração LC 224/25 (presença = aplicar). Exige lc224MajoracaoFrac + lc224LimiteAnual na tabela. */
  lc224?: Lc224Entrada
  /** base do PIS/COFINS (mensal/caixa). Ausente ⇒ usa a receita das atividades (comportamento S1). */
  basePisCofins?: string
}

export interface LinhaPresumido {
  tributo: TaxCode
  base: string
  aliquota: string
  valor: string
}
/** Dedução do imposto (crédito/retenção que abate o devido, ex.: IRRF a compensar). */
export interface DeducaoImposto {
  tipo: string
  tributo: TaxCode
  valor: string
}
export interface ResultadoPresumido {
  receitaTotal: string // receita das atividades (NÃO inclui a financeira)
  receitaFinanceira: string
  baseIrpj: string // consolidada (inclui financeira 100% + adicional LC224)
  baseCsll: string // consolidada
  linhas: LinhaPresumido[]
  deducoes: DeducaoImposto[]
  irpjARecolher: string // IRPJ + adicional − deduções do IRPJ (nunca negativo)
  csllARecolher: string
  total: string // soma BRUTA das linhas de tributo (imposto devido, sem deduções)
  totalARecolher: string // total − deduções do imposto
  memoria: Record<string, unknown>
}

export class PresumidoInputInvalido extends Error {
  constructor(msg: string) {
    super(`PRESUMIDO_INPUT_INVALIDO: ${msg}`)
    this.name = 'PresumidoInputInvalido'
  }
}

function parseRateNaoNeg(s: string, campo: string): Rate {
  let r: Rate
  try {
    r = Rate.fromFractionString(s)
  } catch {
    throw new PresumidoInputInvalido(`campo "${campo}" não é fração válida: ${s}`)
  }
  if (r.scaled < BigInt(0)) throw new PresumidoInputInvalido(`campo "${campo}" não pode ser negativo: ${s}`)
  // teto de sanidade: presunções/alíquotas são FRAÇÕES (0.08 = 8%) e nunca passam de 1,0. Barra o
  // fat-finger "32" (=3200%) que inflaria a base num run imutável sem sinal. [fold review MÉDIA]
  if (r.scaled > RATE_UNIT) {
    throw new PresumidoInputInvalido(`campo "${campo}" acima de 1,0 — use fração (0.08 = 8%), não percentual: ${s}`)
  }
  return r
}
function parseMoneyNaoNeg(s: string, campo: string): Money {
  let m: Money
  try {
    m = Money.fromDecimalString(s)
  } catch {
    throw new PresumidoInputInvalido(`campo "${campo}" não é valor monetário válido: ${s}`)
  }
  if (m.minor < BigInt(0)) throw new PresumidoInputInvalido(`campo "${campo}" não pode ser negativo: ${s}`)
  return m
}
function rateStr(r: Rate): string {
  const neg = r.scaled < BigInt(0)
  const a = neg ? -r.scaled : r.scaled
  const int = a / RATE_UNIT
  const frac = (a % RATE_UNIT).toString().padStart(Number(RATE_SCALE), '0').replace(/0+$/, '')
  return `${neg ? '-' : ''}${int}${frac ? '.' + frac : ''}`
}
/** Produto de duas frações (escala 10 × escala 10 → escala 10, half-up na 11ª casa). */
function multiplyRate(a: Rate, b: Rate): Rate {
  return Rate.fromScaled(divRound(a.scaled * b.scaled, RATE_UNIT))
}
/** Rateio de um total inteiro (centavos) entre pesos, MAIOR-RESTO (partes somam o todo, sem drift) [G02]. */
function rateioMaiorResto(total: Money, pesos: Money[]): Money[] {
  for (const p of pesos) {
    if (p.minor < BigInt(0)) throw new PresumidoInputInvalido('rateio com peso negativo (inconsistência interna)')
  }
  const T = total.minor
  const S = pesos.reduce((acc, p) => acc + p.minor, BigInt(0))
  if (S <= BigInt(0) || T <= BigInt(0)) return pesos.map(() => Money.zero())
  const base = pesos.map((p) => (p.minor * T) / S) // floor
  let resto = T - base.reduce((a, b) => a + b, BigInt(0))
  const ordem = pesos
    .map((p, i) => ({ i, r: (p.minor * T) % S }))
    .sort((x, y) => (y.r > x.r ? 1 : y.r < x.r ? -1 : x.i - y.i))
  const out = base.slice()
  let k = 0
  while (resto > BigInt(0) && k < ordem.length) {
    out[ordem[k].i] += BigInt(1)
    resto -= BigInt(1)
    k++
  }
  return out.map((m) => Money.fromMinor(m))
}

/** Calcula o bloco federal + ISS do Lucro Presumido para o período. */
export function calcularPresumido(tabela: TabelaPresumido, entrada: EntradaPresumido): ResultadoPresumido {
  if (!Number.isInteger(entrada.meses) || entrada.meses <= 0) {
    throw new PresumidoInputInvalido('meses do período deve ser inteiro > 0')
  }
  if (!entrada.atividades || entrada.atividades.length === 0) {
    throw new PresumidoInputInvalido('informe ao menos uma atividade')
  }

  const p = tabela.parametros
  const basesIrpj: Money[] = []
  const basesCsll: Money[] = []
  const receitas: Money[] = []
  const receitasComIss: Money[] = [] // base do ISS = só as atividades com alíquota de ISS
  let issTotal = Money.zero()
  const detalheAtiv: Array<Record<string, unknown>> = []
  // buckets de presunção (chave = par de frações normalizadas) → receita líquida, p/ o rateio da LC 224/25.
  const buckets = new Map<string, { presIrpj: Rate; presCsll: Rate; receita: Money }>()
  const bucketKey = (ri: Rate, rc: Rate) => `${ri.scaled}|${rc.scaled}`

  for (const [i, a] of entrada.atividades.entries()) {
    const preset = tabela.presuncao[a.categoria]
    if (!preset && (a.presuncaoIrpj === undefined || a.presuncaoCsll === undefined)) {
      throw new PresumidoInputInvalido(`categoria desconhecida "${a.categoria}" (atividade ${i}) e sem override de presunção`)
    }
    const receita = parseMoneyNaoNeg(a.receita, `receita[${i}]`)
    const presIrpjStr = a.presuncaoIrpj ?? preset.irpj
    const presCsllStr = a.presuncaoCsll ?? preset.csll
    const presIrpj = parseRateNaoNeg(presIrpjStr, `presuncaoIrpj[${i}]`)
    const presCsll = parseRateNaoNeg(presCsllStr, `presuncaoCsll[${i}]`)

    const baseIrpjAtiv = receita.applyRate(presIrpj)
    const baseCsllAtiv = receita.applyRate(presCsll)
    receitas.push(receita)
    basesIrpj.push(baseIrpjAtiv)
    basesCsll.push(baseCsllAtiv)

    const bk = bucketKey(presIrpj, presCsll)
    const b = buckets.get(bk)
    if (b) b.receita = b.receita.add(receita)
    else buckets.set(bk, { presIrpj, presCsll, receita })

    let issAtiv = Money.zero()
    if (a.issAliquota !== undefined) {
      issAtiv = receita.applyRate(parseRateNaoNeg(a.issAliquota, `issAliquota[${i}]`))
      issTotal = issTotal.add(issAtiv)
      receitasComIss.push(receita)
    }
    detalheAtiv.push({
      categoria: a.categoria, receita: receita.toDecimalString(),
      presuncao_irpj: presIrpjStr, presuncao_csll: presCsllStr,
      presuncao_fonte: a.presuncaoIrpj !== undefined || a.presuncaoCsll !== undefined ? 'override' : 'tabela',
      base_irpj: baseIrpjAtiv.toDecimalString(), base_csll: baseCsllAtiv.toDecimalString(),
      iss: issAtiv.toDecimalString(),
    })
  }

  const receitaTotal = sumMoney(receitas) // receita das atividades (sem financeira)
  const baseIrpjAtividades = sumMoney(basesIrpj)
  const baseCsllAtividades = sumMoney(basesCsll)

  // ── Deduções da base (descontos concedidos) — abatidas na presunção informada ──────────────────────
  let deducaoBaseIrpj = Money.zero()
  let deducaoBaseCsll = Money.zero()
  let totalDescontos = Money.zero()
  const detalheDescontos: Array<Record<string, unknown>> = []
  for (const [i, d] of (entrada.descontos ?? []).entries()) {
    const valor = parseMoneyNaoNeg(d.valor, `descontos[${i}].valor`)
    const presIrpj = parseRateNaoNeg(d.presuncaoIrpj, `descontos[${i}].presuncaoIrpj`)
    const presCsll = parseRateNaoNeg(d.presuncaoCsll, `descontos[${i}].presuncaoCsll`)
    const dIrpj = valor.applyRate(presIrpj)
    const dCsll = valor.applyRate(presCsll)
    deducaoBaseIrpj = deducaoBaseIrpj.add(dIrpj)
    deducaoBaseCsll = deducaoBaseCsll.add(dCsll)
    totalDescontos = totalDescontos.add(valor)
    // subtrai a receita do bucket correspondente (reduz o majorável da LC 224/25).
    const bk = bucketKey(presIrpj, presCsll)
    const b = buckets.get(bk)
    if (b) b.receita = b.receita.sub(valor)
    else buckets.set(bk, { presIrpj, presCsll, receita: valor.neg() })
    detalheDescontos.push({ valor: valor.toDecimalString(), base_irpj: dIrpj.toDecimalString(), base_csll: dCsll.toDecimalString() })
  }

  // ── Receita financeira (aplicações) — presunção 100% no IRPJ e na CSLL ──────────────────────────────
  const receitaFinanceira = entrada.receitaFinanceira !== undefined
    ? parseMoneyNaoNeg(entrada.receitaFinanceira, 'receitaFinanceira')
    : Money.zero()
  // presunção 100% (fração 1) — Rate 1.0
  const baseFinanceira = receitaFinanceira // ×100% = o próprio valor

  // ── Majoração LC 224/25 (opcional) ──────────────────────────────────────────────────────────────────
  let baseAdicIrpj = Money.zero()
  let baseAdicCsll = Money.zero()
  let memoriaLc224: Record<string, unknown> | null = null
  if (entrada.lc224) {
    if (p.lc224MajoracaoFrac === undefined || p.lc224LimiteAnual === undefined) {
      throw new PresumidoInputInvalido('lc224 aplicado mas a tabela não tem lc224MajoracaoFrac/lc224LimiteAnual')
    }
    const majFrac = parseRateNaoNeg(p.lc224MajoracaoFrac, 'lc224MajoracaoFrac')
    const limiteAnual = parseMoneyNaoNeg(p.lc224LimiteAnual, 'lc224LimiteAnual')
    // limite do período = limite anual × meses / 12 (proporcional, exato em centavos).
    const limitePeriodo = Money.fromMinor(divRound(limiteAnual.minor * BigInt(entrada.meses), BigInt(12)))
    const acumulado = entrada.lc224.acumuladoAnterior !== undefined
      ? parseMoneyNaoNeg(entrada.lc224.acumuladoAnterior, 'lc224.acumuladoAnterior')
      : Money.zero()
    // receita majorável = receita das atividades − descontos (EXCLUI a financeira e o ISS).
    const receitaMajoravel = receitaTotal.sub(totalDescontos)
    const limiteEfetivo = limitePeriodo.add(acumulado)
    const excedente = receitaMajoravel.gt(limiteEfetivo) ? receitaMajoravel.sub(limiteEfetivo) : Money.zero()

    const bucketsArr = Array.from(buckets.values())
    for (const b of bucketsArr) {
      if (b.receita.minor < BigInt(0)) {
        throw new PresumidoInputInvalido('desconto excede a receita da atividade (bucket com receita negativa)')
      }
    }
    const detalheBuckets: Array<Record<string, unknown>> = []
    if (excedente.minor > BigInt(0)) {
      const pesos = bucketsArr.map((b) => b.receita)
      const fatias = rateioMaiorResto(excedente, pesos)
      bucketsArr.forEach((b, idx) => {
        const exc = fatias[idx]
        // percentual adicional = presunção × majoração (ex.: 8% × 10% = 0,8%); FLOOR no bloco (RFB).
        const adicIrpj = exc.applyRate(multiplyRate(b.presIrpj, majFrac), 'trunc')
        const adicCsll = exc.applyRate(multiplyRate(b.presCsll, majFrac), 'trunc')
        baseAdicIrpj = baseAdicIrpj.add(adicIrpj)
        baseAdicCsll = baseAdicCsll.add(adicCsll)
        detalheBuckets.push({
          presuncao_irpj: rateStr(b.presIrpj), presuncao_csll: rateStr(b.presCsll),
          receita_bucket: b.receita.toDecimalString(), excedente_rateado: exc.toDecimalString(),
          base_adic_irpj: adicIrpj.toDecimalString(), base_adic_csll: adicCsll.toDecimalString(),
        })
      })
    }
    memoriaLc224 = {
      limite_anual: limiteAnual.toDecimalString(), limite_periodo: limitePeriodo.toDecimalString(),
      acumulado_anterior: acumulado.toDecimalString(), receita_majoravel: receitaMajoravel.toDecimalString(),
      excedente: excedente.toDecimalString(), majoracao_frac: rateStr(majFrac),
      base_adic_irpj: baseAdicIrpj.toDecimalString(), base_adic_csll: baseAdicCsll.toDecimalString(),
      rounding: 'trunc (floor) por bucket', buckets: detalheBuckets,
    }
  }

  // ── Bases consolidadas (nunca negativas) ────────────────────────────────────────────────────────────
  const baseIrpj = baseIrpjAtividades.sub(deducaoBaseIrpj).add(baseFinanceira).add(baseAdicIrpj)
  const baseCsll = baseCsllAtividades.sub(deducaoBaseCsll).add(baseFinanceira).add(baseAdicCsll)
  // descontos não podem exceder a base presumida — input malformado FALHA ALTO em vez de zerar em silêncio
  // (uniforme com e sem LC 224/25). [fold review MÉDIA]
  if (baseIrpj.minor < BigInt(0) || baseCsll.minor < BigInt(0)) {
    throw new PresumidoInputInvalido('base consolidada negativa: descontos excedem a base presumida das atividades')
  }

  const irpjAliq = parseRateNaoNeg(p.irpjAliquota, 'irpjAliquota')
  const csllAliq = parseRateNaoNeg(p.csllAliquota, 'csllAliquota')
  const pisAliq = parseRateNaoNeg(p.pisAliquota, 'pisAliquota')
  const cofinsAliq = parseRateNaoNeg(p.cofinsAliquota, 'cofinsAliquota')
  const adicAliq = parseRateNaoNeg(p.irpjAdicionalAliquota, 'irpjAdicionalAliquota')
  const limiteAdic = parseMoneyNaoNeg(p.irpjAdicionalLimiteMensal, 'irpjAdicionalLimiteMensal').applyRate(
    Rate.fromScaled(BigInt(entrada.meses) * RATE_UNIT), // × meses (multiplicador inteiro exato)
  )

  const irpj = baseIrpj.applyRate(irpjAliq)
  const excedenteAdic = baseIrpj.gt(limiteAdic) ? baseIrpj.sub(limiteAdic) : Money.zero()
  const adicional = excedenteAdic.applyRate(adicAliq)
  const csll = baseCsll.applyRate(csllAliq)

  // PIS/COFINS: base própria (mensal/caixa) quando informada; senão a receita das atividades (S1). Nunca a financeira.
  const basePisCofins = entrada.basePisCofins !== undefined
    ? parseMoneyNaoNeg(entrada.basePisCofins, 'basePisCofins')
    : receitaTotal
  const pis = basePisCofins.applyRate(pisAliq)
  const cofins = basePisCofins.applyRate(cofinsAliq)

  const linhas: LinhaPresumido[] = [
    { tributo: 'IRPJ', base: baseIrpj.toDecimalString(), aliquota: rateStr(irpjAliq), valor: irpj.toDecimalString() },
    { tributo: 'IRPJ_ADICIONAL', base: excedenteAdic.toDecimalString(), aliquota: rateStr(adicAliq), valor: adicional.toDecimalString() },
    { tributo: 'CSLL', base: baseCsll.toDecimalString(), aliquota: rateStr(csllAliq), valor: csll.toDecimalString() },
    { tributo: 'PIS', base: basePisCofins.toDecimalString(), aliquota: rateStr(pisAliq), valor: pis.toDecimalString() },
    { tributo: 'COFINS', base: basePisCofins.toDecimalString(), aliquota: rateStr(cofinsAliq), valor: cofins.toDecimalString() },
    // base do ISS = só as receitas de serviço tributadas pelo município (não a receita total).
    { tributo: 'ISS', base: sumMoney(receitasComIss).toDecimalString(), aliquota: '', valor: issTotal.toDecimalString() },
  ]
  const total = sumMoney(linhas.map((l) => Money.fromDecimalString(l.valor)))

  // ── Deduções do imposto (IRRF a compensar — crédito EXCLUSIVO do IRPJ) ───────────────────────────────
  // Aplica só até zerar o IRPJ devido; o excesso é SALDO CREDOR e NÃO abate CSLL/PIS/COFINS. [fold review ALTA]
  const irpjDevido = irpj.add(adicional)
  const irrfRetido = entrada.irrfFonte !== undefined ? parseMoneyNaoNeg(entrada.irrfFonte, 'irrfFonte') : Money.zero()
  const irrfUsado = irrfRetido.gt(irpjDevido) ? irpjDevido : irrfRetido
  const irrfSaldoCredor = irrfRetido.sub(irrfUsado)
  const deducoes: DeducaoImposto[] = []
  if (irrfUsado.minor > BigInt(0)) {
    deducoes.push({ tipo: 'IRRF_A_COMPENSAR', tributo: 'IRPJ', valor: irrfUsado.toDecimalString() })
  }
  const irpjARecolher = irpjDevido.sub(irrfUsado) // = max(0, irpjDevido − IRRF); nunca negativo
  const csllARecolher = csll
  const totalARecolher = total.sub(irrfUsado) // total ≥ irpjDevido ≥ irrfUsado ⇒ nunca negativo

  return {
    receitaTotal: receitaTotal.toDecimalString(),
    receitaFinanceira: receitaFinanceira.toDecimalString(),
    baseIrpj: baseIrpj.toDecimalString(),
    baseCsll: baseCsll.toDecimalString(),
    linhas,
    deducoes,
    irpjARecolher: irpjARecolher.toDecimalString(),
    csllARecolher: csllARecolher.toDecimalString(),
    total: total.toDecimalString(),
    totalARecolher: totalARecolher.toDecimalString(),
    memoria: {
      regime: 'presumido',
      meses: entrada.meses,
      formula: 'base = Σ(receita×presunção) − descontos + financeira×100% + adic LC224; IRPJ=base×15% + adic 10%>limite − IRRF; CSLL=base×9%; PIS/COFINS sobre base cumulativa; ISS por município',
      limite_adicional: limiteAdic.toDecimalString(),
      irpj_devido: irpjDevido.toDecimalString(),
      irrf: irrfRetido.minor > BigInt(0)
        ? { retido: irrfRetido.toDecimalString(), aplicado: irrfUsado.toDecimalString(), saldo_credor: irrfSaldoCredor.toDecimalString() }
        : null,
      base_pis_cofins: basePisCofins.toDecimalString(),
      rounding: 'half_up por linha [G02/G04]; LC 224/25 = trunc',
      atividades: detalheAtiv,
      descontos: detalheDescontos,
      lc224: memoriaLc224,
    },
  }
}

// ──────────────────────────────────────────────────────────────────────────────
// Elegibilidade ao LUCRO PRESUMIDO (S-elig). PURA. Espelha checkElegibilidadeSimples (simples.ts).
// Regra (Lei 9.718/98 art. 13-14; limite Lei 12.814/13): pode optar pelo Presumido quem teve receita bruta
// no ANO-CALENDÁRIO ANTERIOR ≤ R$78.000.000 (ou proporcional no início — fase 2) E não exerce atividade
// OBRIGADA ao Lucro Real (bancos, seguradoras, factoring, lucros no exterior, benefícios fiscais…).
// Sem a receita anual → 'undetermined' (não chuta). O Lucro Real, por contraste, é SEMPRE elegível.
// ──────────────────────────────────────────────────────────────────────────────
export const LIMITE_PRESUMIDO_ANUAL = '78000000.00' // R$78 mi/ano (Lei 12.814/2013 art. 7º)

export interface EntradaElegibilidadePresumido {
  /**
   * receita bruta (R$ decimal): normalmente o ANO-CALENDÁRIO ANTERIOR COMPLETO; quando `inicioAtividade`,
   * a receita ACUMULADA do ano corrente (contra o limite PROPORCIONAL). Ausente → elegibilidade indeterminada.
   */
  receitaBrutaAnual?: string
  /** atividade OBRIGADA ao Lucro Real (art. 14 Lei 9.718) — vedação ao Presumido. CALLER-TRUSTED: a função
   * não detecta banco/factoring; quem popula a flag (loader/UI) responde por marcá-la. */
  atividadeVedada?: boolean
  /** limite anual (R$ decimal); default LIMITE_PRESUMIDO_ANUAL. */
  limiteAnual?: string
  /** 1º ano-calendário (sem ano anterior completo) → limite PROPORCIONAL (R$6,5M × meses). */
  inicioAtividade?: boolean
  /** meses de atividade no ano (1-12); exigido no início p/ proporcionalizar (senão → indeterminado). */
  mesesAtividade?: number
}

export function checkElegibilidadePresumido(
  entrada: EntradaElegibilidadePresumido,
): { status: EligibilityStatus; motivos: string[] } {
  // Ordem: vedada DOMINA (inelegível mesmo sem receita). Depois indeterminada. Depois o teto.
  if (entrada.atividadeVedada === true) {
    return { status: 'ineligible', motivos: ['Atividade obrigada ao Lucro Real (art. 14, Lei 9.718/98)'] }
  }
  if (entrada.receitaBrutaAnual === undefined) {
    return { status: 'undetermined', motivos: ['Receita bruta anual não informada — elegibilidade não confirmada'] }
  }
  // Receita malformada/negativa NÃO derruba o cálculo (que é válido) — vira 'undetermined' (não chuta).
  let receita: Money
  try {
    receita = Money.fromDecimalString(entrada.receitaBrutaAnual)
  } catch {
    return { status: 'undetermined', motivos: [`Receita bruta anual inválida (${entrada.receitaBrutaAnual}) — elegibilidade não avaliada`] }
  }
  if (receita.minor < BigInt(0)) {
    return { status: 'undetermined', motivos: ['Receita bruta anual negativa — elegibilidade não avaliada'] }
  }

  const limiteAnual = Money.fromDecimalString(entrada.limiteAnual ?? LIMITE_PRESUMIDO_ANUAL)
  let limite = limiteAnual
  let ctx = ''
  if (entrada.inicioAtividade === true) {
    const meses = entrada.mesesAtividade
    if (meses === undefined || !Number.isInteger(meses) || meses < 1 || meses > 12) {
      return { status: 'undetermined', motivos: ['Início de atividade sem meses de atividade (1-12) — limite proporcional não avaliado'] }
    }
    // Limite PROPORCIONAL = (limite anual ÷ 12) × meses = R$6,5M × meses (Lei 9.718 art. 13 §2, half-up).
    limite = Money.fromMinor(divRound(limiteAnual.minor * BigInt(meses), BigInt(12), 'half_up'))
    ctx = ` (proporcional a ${meses} ${meses === 1 ? 'mês' : 'meses'} de início de atividade)`
  }

  if (receita.gt(limite)) {
    return {
      status: 'ineligible',
      motivos: [`Receita bruta ${receita.toDecimalString()} acima do limite do Presumido (${limite.toDecimalString()})${ctx} — obrigada ao Lucro Real`],
    }
  }
  return { status: 'eligible', motivos: [] }
}
