// Tipos da tabela de ICMS (catálogo S0) + MOTOR de apuração (S1). O motor `calcularIcms` faz o débito×crédito
// MENSAL por UF a partir do ICMS DESTACADO nas operações (o que bate a EFD-ICMS/IPI bloco E), com SALDO CREDOR
// TRANSPORTADO entre competências (art. 24 LC 87/96). Puro (sem banco); aritmética em money.ts (G02). Usa a
// tabela do catálogo (`ICMS-ALIQUOTAS-SC`) para computar a ALÍQUOTA ESPERADA por operação — camada de
// conferência/planejamento (divergência destacado × esperado), sem alterar a apuração real.
//
// Escopo (decisão do Mauro, 25-ago): SANTA CATARINA + interestaduais (7/12/4). ST/DIFAL/FCP-destino/
// monofásico/multi-UF = fases posteriores. Alíquotas do RICMS/SC — STARTER a confirmar pelo contador.
// FCP em SC = 0 (SC é um dos estados sem Fundo de Combate à Pobreza). ICMS "por dentro" (integra a base).
import { Money, sumMoney } from '../money'

/** Alíquotas internas de SC por natureza da operação. */
export interface AliquotasInternasIcms {
  geral: string // 0.17 — consumidor final / regra geral
  entreContribuintes: string // 0.12 — entre contribuintes p/ revenda/industrialização + essenciais
  superfluos: string // 0.25 — bebidas alcoólicas, cigarros, cosméticos, armas
  energiaComunicacao: string // 0.17 — reduzido de 25% (STF Tema 745, desde 2024)
}
/** Alíquotas interestaduais (saídas de SC). A UF de destino decide 12% × 7%; importado = 4%. */
export interface AliquotasInterestaduaisIcms {
  com12: string // 0.12 — destinos em ufs12
  demais: string // 0.07 — demais destinos (N/NE/CO + ES)
  importado: string // 0.04 — mercadoria importada / CI > 40% (Res. Senado 13/2012)
  ufs12: string[] // UFs de destino com alíquota 12% (Sul/Sudeste exceto ES)
}
/** Classificação por NCM que muda a alíquota interna. Vazio ⇒ o motor usa geral/entreContribuintes. */
export interface ClassificacaoNcmIcms {
  superfluos: string[] // NCMs a 25%
  cestaReduzida: string[] // NCMs com redução de base (carga efetiva reduzida)
  cestaIsenta: string[] // NCMs isentos (0%)
}
export interface TabelaIcms {
  fonte: string // referência normativa + aviso de starter
  internas: AliquotasInternasIcms
  interestaduais: AliquotasInterestaduaisIcms
  fcp: string // 0.00 em SC
  basePorDentro: boolean // true — o ICMS integra a própria base
  reducaoCestaBasicaCargaEfetiva: string // carga efetiva alvo da cesta básica reduzida (ex.: 0.07)
  classificacaoNcm: ClassificacaoNcmIcms
}

// ── MOTOR DE APURAÇÃO (S1) ────────────────────────────────────────────────────────────────────────────
/** Uma operação (item de nota) já normalizada — espelha operacoes_fiscais + operacao_tributos_origem. */
export interface OperacaoIcms {
  direcao: 'entrada' | 'saida'
  /** ICMS DESTACADO na nota (autoridade da apuração — bate a EFD). */
  valorIcms: string
  /** entrada com direito a crédito? default true; false = uso/consumo, ativo, isenta, ST retido. */
  creditavel?: boolean
  // ── opcionais p/ a ALÍQUOTA ESPERADA (conferência/planejamento) ──
  ncm?: string
  cst?: string
  baseIcms?: string
  ufOrigem?: string
  ufDestino?: string
  clienteTipo?: 'b2b' | 'b2c'
  importado?: boolean
}
export interface EntradaIcms {
  competencia: string // AAAA-MM
  uf: string // UF do estabelecimento (a apuração é por UF)
  operacoes: OperacaoIcms[]
  /** saldo credor transportado do período anterior (art. 24 LC 87/96). */
  saldoCredorAnterior?: string
}
export interface LinhaIcms {
  natureza: 'debito' | 'credito'
  quantidade: number
  valor: string
}
export interface ResultadoIcms {
  competencia: string
  uf: string
  debitos: string // Σ ICMS destacado das saídas
  creditos: string // Σ ICMS destacado das entradas creditáveis
  saldoCredorAnterior: string
  saldoApurado: string // débitos − créditos − saldoCredorAnterior
  icmsARecolher: string // max(0, saldoApurado)
  saldoCredorTransportar: string // max(0, −saldoApurado)
  linhas: LinhaIcms[]
  memoria: Record<string, unknown>
}

export class IcmsInputInvalido extends Error {
  constructor(msg: string) {
    super(`ICMS_INPUT_INVALIDO: ${msg}`)
    this.name = 'IcmsInputInvalido'
  }
}

function parseMoneyNaoNeg(s: string, campo: string): Money {
  let m: Money
  try {
    m = Money.fromDecimalString(s)
  } catch {
    throw new IcmsInputInvalido(`campo "${campo}" não é valor monetário válido: ${s}`)
  }
  if (m.minor < BigInt(0)) throw new IcmsInputInvalido(`campo "${campo}" não pode ser negativo: ${s}`)
  return m
}
const casaPrefixo = (ncm: string, lista: string[]) => lista.some((p) => ncm.startsWith(p))

/** Alíquota ESPERADA de uma saída, segundo a tabela do catálogo (conferência/planejamento).
 *  Assume ORIGEM = SC (a lista ufs12 é de destinos a partir de SC). O 4% de importado (Res. 13/2012) só
 *  vale em operação INTERESTADUAL — nunca interna. [fold review MÉDIA] */
export function aliquotaEsperadaIcms(tab: TabelaIcms, op: OperacaoIcms): string {
  if (op.ufOrigem && op.ufDestino && op.ufOrigem !== op.ufDestino) {
    // interestadual: importado tem precedência; senão 12% (destino em ufs12) ou 7%.
    if (op.importado) return tab.interestaduais.importado
    return tab.interestaduais.ufs12.includes(op.ufDestino) ? tab.interestaduais.com12 : tab.interestaduais.demais
  }
  // interna (o 4% de importado NÃO se aplica): classifica por NCM.
  const ncm = op.ncm ?? ''
  if (casaPrefixo(ncm, tab.classificacaoNcm.superfluos)) return tab.internas.superfluos
  if (op.clienteTipo === 'b2c' && casaPrefixo(ncm, tab.classificacaoNcm.cestaIsenta)) return '0' // isento no varejo
  if (casaPrefixo(ncm, tab.classificacaoNcm.cestaReduzida)) return tab.reducaoCestaBasicaCargaEfetiva
  if (op.clienteTipo === 'b2b') return tab.internas.entreContribuintes
  return tab.internas.geral
}

/** Apuração mensal do ICMS por UF: débito (saídas) × crédito (entradas) + saldo credor transportado.
 *  CONTRATO: as operações já vêm NORMALIZADAS e SEGREGADAS por UF/competência, e a creditabilidade de cada
 *  entrada (op.creditavel) já foi DERIVADA de CST/CFOP na camada de agregação (S3) — o motor não infere. */
export function calcularIcms(tab: TabelaIcms, entrada: EntradaIcms): ResultadoIcms {
  if (!/^\d{4}-\d{2}$/.test(entrada.competencia)) throw new IcmsInputInvalido('competencia deve ser AAAA-MM')
  if (!/^[A-Z]{2}$/.test(entrada.uf)) throw new IcmsInputInvalido('uf deve ter 2 letras maiúsculas (ex.: SC)')

  const debSaidas: Money[] = []
  const credEntradas: Money[] = []
  let nDeb = 0
  let nCred = 0
  const detalhe: Array<Record<string, unknown>> = []

  for (const [i, op] of entrada.operacoes.entries()) {
    const icms = parseMoneyNaoNeg(op.valorIcms, `operacoes[${i}].valorIcms`)
    if (op.direcao === 'saida') {
      debSaidas.push(icms)
      nDeb++
      // conferência da alíquota esperada (não altera a apuração): compara destacado vs esperado
      if (op.baseIcms && op.ncm) {
        const esperada = aliquotaEsperadaIcms(tab, op)
        detalhe.push({ i, ncm: op.ncm, esperada, icms_destacado: icms.toDecimalString() })
      }
    } else {
      if (op.creditavel !== false) {
        credEntradas.push(icms)
        nCred++
      }
    }
  }

  const debitos = sumMoney(debSaidas)
  const creditos = sumMoney(credEntradas)
  const saldoCredorAnterior = entrada.saldoCredorAnterior !== undefined
    ? parseMoneyNaoNeg(entrada.saldoCredorAnterior, 'saldoCredorAnterior')
    : Money.zero()
  const saldoApurado = debitos.sub(creditos).sub(saldoCredorAnterior)
  const positivo = saldoApurado.minor > BigInt(0)
  const icmsARecolher = positivo ? saldoApurado : Money.zero()
  const saldoCredorTransportar = positivo ? Money.zero() : Money.fromMinor(-saldoApurado.minor)

  const linhas: LinhaIcms[] = [
    { natureza: 'debito', quantidade: nDeb, valor: debitos.toDecimalString() },
    { natureza: 'credito', quantidade: nCred, valor: creditos.toDecimalString() },
  ]

  return {
    competencia: entrada.competencia,
    uf: entrada.uf,
    debitos: debitos.toDecimalString(),
    creditos: creditos.toDecimalString(),
    saldoCredorAnterior: saldoCredorAnterior.toDecimalString(),
    saldoApurado: saldoApurado.toDecimalString(),
    icmsARecolher: icmsARecolher.toDecimalString(),
    saldoCredorTransportar: saldoCredorTransportar.toDecimalString(),
    linhas,
    memoria: {
      regime: 'icms',
      formula: 'saldo = Σ ICMS destacado saídas − Σ ICMS destacado entradas creditáveis − saldo credor anterior; a recolher = max(0, saldo); credor a transportar = max(0, −saldo)',
      base: 'ICMS destacado (bate EFD bloco E); alíquota esperada = conferência, não altera a apuração',
      saidas_conferidas: detalhe.length,
      conferencia_saidas: detalhe,
      rounding: 'somas exatas de centavos [G02]; sem re-arredondamento',
    },
  }
}
