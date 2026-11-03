// Calculadora do SIMPLES NACIONAL (S9c-b) — RegimeCalculator puro do §7 do 21-tax-engine-spec.
// PURO e DATA-DRIVEN: a TABELA (parâmetros + faixas + repartição + teto ISS) entra como parâmetro (vem do
// catálogo S8/parameter_set via loader; NUNCA hardcoded aqui — spec §7). Aritmética 100% em money.ts
// (G02: centavos, Rate escala 10, half-up). Composição G04: DAS arredonda 1× na linha; a repartição do
// DAS entre tributos é RATEIO por MAIOR-RESTO (as parcelas somam exatamente o DAS).
//
// Fórmula (LC 123, art. 18): alíquota efetiva = (RBT12 × alíq nominal − dedução) ÷ RBT12; DAS do mês =
// receita do mês × alíquota efetiva; cada tributo = repartição da faixa × DAS. Regras especiais:
//  • Fator R (§5º-J/§5º-M): atividade do §5º-I → folha/receita ≥ limiar (28%) ⇒ Anexo III, senão Anexo V.
//  • Teto de ISS 5% (Anexos III/IV, 5ª faixa): acima do limiar, ISS = receita × 5% (EXATO) e o restante do
//    DAS é rateado aos federais pelos coeficientes do rodapé (vêm na tabela; somam 1).
//  • 6ª faixa: ICMS/ISS saem do DAS (repartição = 0 na tabela) — sublimite; recolhidos fora.
//  • Anexo IV: sem CPP no DAS (a CPP é recolhida à parte; a tabela do IV não tem coluna CPP).
//
// CONTRATO DE ENTRADA (o orquestrador S9c garante; esta função NÃO faz):
//  • receitaMes = base JÁ SEGREGADA do anexo (sem monofásico/ICMS-ST/exportação/isentas — §9 tratará);
//  • rbt12 = receita bruta dos 12 meses JÁ PROPORCIONALIZADA em início de atividade (LC 123 art. 18 §§1-2);
//  • retenções na fonte (ISS retido, IRRF, etc.) NÃO são deduzidas — o DAS é BRUTO; a dedução de
//    retenções é sprint futuro (§9), ainda não implementada no orquestrador;
//  • MEI (valor fixo) NÃO é roteado para cá; e quando sublimiteExcedido, `das` não é a carga total
//    (ICMS/ISS "por fora" entram na apresentação/precificação).
// VERIFICAÇÃO: o teste diferencial valida a política G04 (bigint × oráculo Decimal), NÃO a saída oficial
// do PGDAS-D — golden fixtures aprovadas por contador são o selo final (pendente).
import { Money, Rate, divRound, RATE_SCALE } from '../money'
import type { TaxCode } from '../contracts'

const RATE_UNIT = BigInt(10) ** RATE_SCALE
const TETO_ISS_LEGAL = Rate.fromFractionString('0.05') // ISS efetivo máximo do Simples (art. 18)

export type AnexoSimples = 'I' | 'II' | 'III' | 'IV' | 'V'

/** Parâmetros normativos versionados (do catálogo), não constantes de código. */
export interface ParametrosSimples {
  tetoRbt12: string // R$ decimal — teto de receita do Simples
  sublimiteIcmsIss: string // R$ decimal — acima: ICMS/ISS fora do DAS
  fatorRLimiar: string // fração — limiar folha/receita do Fator R
}
/** Uma faixa do anexo: teto de RBT12, alíquota nominal, dedução e a repartição (frações que somam 1). */
export interface FaixaSimples {
  faixa: number
  rbt12Ate: string
  aliquotaNominal: string
  deduzir: string
  reparticao: Partial<Record<TaxCode, string>>
}
/** Teto de ISS 5% de uma faixa: acima do limiar, ISS=fixo e restante rateado aos federais por coef. */
export interface TetoIssSimples {
  faixa: number
  limiarAliquotaEfetiva: string
  issEfetivoFixo: string
  coefExcedente: Partial<Record<TaxCode, string>> // frações; somam 1
}
export interface TabelaAnexoSimples {
  anexo: AnexoSimples
  tributos: TaxCode[]
  faixas: FaixaSimples[]
  tetoIss?: TetoIssSimples
}
export interface TabelaSimples {
  parametros: ParametrosSimples
  anexos: Record<AnexoSimples, TabelaAnexoSimples>
}

export interface LinhaTributoSimples {
  tributo: TaxCode
  aliquotaEfetiva: string
  valor: string
}
export interface ResultadoSimples {
  anexo: AnexoSimples
  faixa: number
  aliquotaEfetiva: string
  das: string
  linhas: LinhaTributoSimples[]
  sublimiteExcedido: boolean
  tetoIssAplicado: boolean
  memoria: Record<string, unknown>
}
export interface ElegibilidadeSimples {
  status: 'eligible' | 'ineligible' | 'undetermined'
  receitaDentroDoTeto: boolean
  sublimiteIcmsIssExcedido: boolean
  motivos: string[]
}

export class SimplesInputInvalido extends Error {
  constructor(msg: string) {
    super(`SIMPLES_INPUT_INVALIDO: ${msg}`)
    this.name = 'SimplesInputInvalido'
  }
}

// ── helpers de Rate ───────────────────────────────────────────────────────────
function rateFromRatio(numer: bigint, denomCents: bigint): Rate {
  if (denomCents <= BigInt(0)) throw new SimplesInputInvalido('denominador (RBT12) deve ser > 0')
  return Rate.fromScaled(divRound(numer, denomCents, 'half_up'))
}
function mulRate(a: Rate, b: Rate): Rate {
  return Rate.fromScaled(divRound(a.scaled * b.scaled, RATE_UNIT, 'half_up'))
}
function subRate(a: Rate, b: Rate): Rate {
  return Rate.fromScaled(a.scaled - b.scaled)
}
function rateStr(r: Rate): string {
  const neg = r.scaled < BigInt(0)
  const a = neg ? -r.scaled : r.scaled
  const int = a / RATE_UNIT
  const frac = (a % RATE_UNIT).toString().padStart(Number(RATE_SCALE), '0').replace(/0+$/, '')
  return `${neg ? '-' : ''}${int}${frac ? '.' + frac : ''}`
}

/** Fator R (§5º-J/§5º-M): folha/receita ≥ limiar (params) ⇒ Anexo III, senão V. */
export function resolverAnexoFatorR(
  folha12m: Money, rbt12: Money, params: ParametrosSimples,
): { anexo: 'III' | 'V'; fatorR: string } {
  const fr = rateFromRatio(folha12m.minor * RATE_UNIT, rbt12.minor)
  const limiar = Rate.fromFractionString(params.fatorRLimiar)
  return { anexo: fr.scaled >= limiar.scaled ? 'III' : 'V', fatorR: rateStr(fr) }
}

/**
 * Elegibilidade: aqui só o critério NUMÉRICO de receita é avaliado. Vedações legais (atividade vedada,
 * sócio PJ, débitos, etc.) NÃO são checadas — por isso, dentro do teto, o status é 'undetermined' (não
 * 'eligible'): a decisão final depende das vedações versionadas (orquestrador/declaração do usuário).
 */
export function checkElegibilidadeSimples(rbt12: Money, params: ParametrosSimples): ElegibilidadeSimples {
  const motivos: string[] = []
  const acimaTeto = rbt12.gt(Money.fromDecimalString(params.tetoRbt12))
  const sublimite = rbt12.gt(Money.fromDecimalString(params.sublimiteIcmsIss))
  if (acimaTeto) motivos.push(`RBT12 ${rbt12.toDecimalString()} excede o teto do Simples (${params.tetoRbt12})`)
  else motivos.push('Dentro do teto de receita; vedações legais não-numéricas não avaliadas aqui (undetermined)')
  if (sublimite) motivos.push(`RBT12 acima do sublimite (${params.sublimiteIcmsIss}): ICMS/ISS fora do DAS`)
  return {
    status: acimaTeto ? 'ineligible' : 'undetermined',
    receitaDentroDoTeto: !acimaTeto,
    sublimiteIcmsIssExcedido: sublimite,
    motivos,
  }
}

function selecionarFaixa(anexo: TabelaAnexoSimples, rbt12: Money): FaixaSimples {
  for (const f of anexo.faixas) {
    if (!rbt12.gt(Money.fromDecimalString(f.rbt12Ate))) return f
  }
  throw new SimplesInputInvalido(`RBT12 ${rbt12.toDecimalString()} acima da última faixa do anexo ${anexo.anexo}`)
}

/** alíquota efetiva = (RBT12 × alíq nominal − dedução) ÷ RBT12, SEM arredondamento intermediário (G02). */
function aliquotaEfetiva(rbt12: Money, faixa: FaixaSimples): Rate {
  const aliqNom = Rate.fromFractionString(faixa.aliquotaNominal)
  const ded = Money.fromDecimalString(faixa.deduzir)
  // numerador em (centavos × RATE_UNIT): RBT12_c × alíqNom.scaled − ded_c × RATE_UNIT. Nada arredondado.
  const numer = rbt12.minor * aliqNom.scaled - ded.minor * RATE_UNIT
  if (numer <= BigInt(0)) return Rate.fromScaled(BigInt(0))
  return rateFromRatio(numer, rbt12.minor)
}

/** Valida que uma lista de frações soma ~1 (tolerância = nº de itens, em unidades de escala 10). */
function validarSomaUm(fracoes: Rate[], contexto: string): void {
  const soma = fracoes.reduce((acc, r) => acc + r.scaled, BigInt(0))
  const desvio = soma > RATE_UNIT ? soma - RATE_UNIT : RATE_UNIT - soma
  if (desvio > BigInt(fracoes.length)) {
    throw new SimplesInputInvalido(`${contexto}: frações somam ${rateStr(Rate.fromScaled(soma))} (≠ 1) — dado do catálogo inválido`)
  }
}

/**
 * Rateia um valor entre tributos por proporções (frações que somam ~1) via MAIOR-RESTO: as parcelas somam
 * EXATAMENTE o valor (G04). Ordem de entrada desempata resto igual (determinístico).
 */
function ratearMaiorResto(valor: Money, proporcoes: Array<[TaxCode, Rate]>): Array<[TaxCode, Money]> {
  const total = valor.minor
  const pisos = proporcoes.map(([t, r]) => {
    const exato = total * r.scaled
    return { tributo: t, piso: exato / RATE_UNIT, resto: exato % RATE_UNIT }
  })
  const alocado = pisos.reduce((acc, p) => acc + p.piso, BigInt(0))
  let falta = total - alocado
  const ordem = pisos
    .map((p, i) => ({ i, resto: p.resto }))
    .sort((a, b) => (a.resto === b.resto ? a.i - b.i : a.resto > b.resto ? -1 : 1))
  let k = 0
  while (falta > BigInt(0) && k < ordem.length) {
    pisos[ordem[k].i].piso += BigInt(1)
    falta -= BigInt(1)
    k++
  }
  k = ordem.length - 1
  while (falta < BigInt(0) && k >= 0) {
    if (pisos[ordem[k].i].piso > BigInt(0)) {
      pisos[ordem[k].i].piso -= BigInt(1)
      falta += BigInt(1)
    }
    k--
  }
  return pisos.map((p) => [p.tributo, Money.fromMinor(p.piso)])
}

export interface EntradaSimples {
  anexo: AnexoSimples
  rbt12: Money
  receitaMes: Money
}

/** Calcula o DAS do mês e a repartição por tributo para um anexo já resolvido (Fator R antes, se §5º-I). */
export function calcularSimples(tabela: TabelaSimples, entrada: EntradaSimples): ResultadoSimples {
  const { anexo, rbt12, receitaMes } = entrada
  if (rbt12.minor < BigInt(0) || receitaMes.minor < BigInt(0)) {
    throw new SimplesInputInvalido('RBT12 e receita do mês não podem ser negativos')
  }
  const anx = tabela.anexos[anexo]
  if (!anx) throw new SimplesInputInvalido(`anexo desconhecido: ${anexo}`)

  const faixa = selecionarFaixa(anx, rbt12)
  const aliqEf = aliquotaEfetiva(rbt12, faixa)
  const das = receitaMes.applyRate(aliqEf) // 1 arredondamento na linha (G04)
  const sublimite = rbt12.gt(Money.fromDecimalString(tabela.parametros.sublimiteIcmsIss))

  const teto = anx.tetoIss
  const aplicaTeto = !!teto && faixa.faixa === teto.faixa && aliqEf.scaled > Rate.fromFractionString(teto.limiarAliquotaEfetiva).scaled

  const linhas: LinhaTributoSimples[] = []
  if (aplicaTeto && teto) {
    // ISS travado EXATO em receita × 5%; o restante do DAS rateado aos federais pelos coef (somam 1).
    const issFixo = Rate.fromFractionString(teto.issEfetivoFixo)
    const excedente = subRate(aliqEf, issFixo)
    const issValor = receitaMes.applyRate(issFixo)
    const federais = anx.tributos.filter((t) => t !== 'ISS')
    const coefs: Array<[TaxCode, Rate]> = federais.map((t) => {
      const c = teto.coefExcedente[t]
      if (c === undefined) throw new SimplesInputInvalido(`teto ISS sem coeficiente p/ ${t} no anexo ${anexo}`)
      return [t, Rate.fromFractionString(c)]
    })
    validarSomaUm(coefs.map(([, r]) => r), `coefExcedente do teto ISS (anexo ${anexo})`)
    const valoresFed = new Map(ratearMaiorResto(das.sub(issValor), coefs).map(([t, v]) => [t, v]))
    for (const t of anx.tributos) {
      if (t === 'ISS') {
        linhas.push({ tributo: t, aliquotaEfetiva: rateStr(issFixo), valor: issValor.toDecimalString() })
      } else {
        const coef = Rate.fromFractionString(teto.coefExcedente[t] as string)
        linhas.push({ tributo: t, aliquotaEfetiva: rateStr(mulRate(excedente, coef)), valor: (valoresFed.get(t) ?? Money.zero()).toDecimalString() })
      }
    }
  } else {
    // normal: rateia o DAS pela repartição da faixa (frações somam 1). ISS efetivo não pode passar de 5%
    // sem uma regra de teto (senão é dado do catálogo inconsistente).
    const props: Array<[TaxCode, Rate]> = anx.tributos.map((t) => {
      const rep = faixa.reparticao[t]
      if (rep === undefined) throw new SimplesInputInvalido(`repartição ausente p/ ${t} na faixa ${faixa.faixa} do anexo ${anexo}`)
      return [t, Rate.fromFractionString(rep)]
    })
    validarSomaUm(props.map(([, r]) => r), `repartição da faixa ${faixa.faixa} (anexo ${anexo})`)
    const issProp = props.find(([t]) => t === 'ISS')
    if (issProp && mulRate(aliqEf, issProp[1]).scaled > TETO_ISS_LEGAL.scaled) {
      throw new SimplesInputInvalido(`ISS efetivo > 5% na faixa ${faixa.faixa} do anexo ${anexo} sem regra de teto — dado do catálogo inconsistente`)
    }
    const valores = new Map(ratearMaiorResto(das, props).map(([t, v]) => [t, v]))
    for (const [t, prop] of props) {
      linhas.push({ tributo: t, aliquotaEfetiva: rateStr(mulRate(aliqEf, prop)), valor: (valores.get(t) ?? Money.zero()).toDecimalString() })
    }
  }

  return {
    anexo,
    faixa: faixa.faixa,
    aliquotaEfetiva: rateStr(aliqEf),
    das: das.toDecimalString(),
    linhas,
    sublimiteExcedido: sublimite,
    tetoIssAplicado: aplicaTeto,
    memoria: {
      regime: 'simples',
      anexo,
      faixa: faixa.faixa,
      entradas: { rbt12: rbt12.toDecimalString(), receita_mes: receitaMes.toDecimalString() },
      formula: '(RBT12 × alíq_nominal − dedução) ÷ RBT12 = alíq_efetiva; DAS = receita × alíq_efetiva',
      aliquota_nominal: faixa.aliquotaNominal,
      deduzir: faixa.deduzir,
      aliquota_efetiva: rateStr(aliqEf),
      rounding: 'half_up por linha; repartição por maior-resto (soma = DAS) [G02/G04]; sem arredondamento intermediário na alíquota efetiva',
      teto_iss_aplicado: aplicaTeto,
      sublimite_excedido: sublimite,
      das: das.toDecimalString(),
    },
  }
}
