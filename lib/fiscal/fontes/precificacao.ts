import 'server-only'

// Server-only: extrai a ALÍQUOTA EFETIVA de IBS/CBS de um ano consultando a Calculadora oficial (conector
// #187). Como IBS/CBS é LINEAR na base, uma chamada com base de referência dá a alíquota = (vIBS+vCBS)/base,
// que o motor de precificação (transição) usa. A lógica pura fica no motor; aqui só a chamada + a extração.
// Spec v2 (precificação por operação, §5.2/§6): a chamada é IDÊNTICA p/ mercadoria — a API do regime-geral é
// dirigida por cClassTrib/CST/município/data (NCM é metadado do caso, não input da API) — e a tela nova lista
// IBS e CBS SEPARADOS (catálogo de comércio tem 2 linhas): `aliqEfetivaIbsCbsSeparada` faz UMA chamada (mesma
// base de referência) e reparte via `aliquotasDeResultadoRTC` (motor puro). `aliqEfetivaIbsCbs` fica intacta.
import { calcularIbsCbs } from './calculadora-rtc'
import { dataFatoGerador } from '@/lib/fiscal/motor/reforma-projecao'
import { Money, Rate, RATE_SCALE, divRound } from '@/lib/fiscal/motor/money'
import { aliquotasDeResultadoRTC } from '@/lib/fiscal/motor/preco-operacao/ibscbs'
import type { AliquotasIbsCbs } from '@/lib/fiscal/motor/preco-operacao/ibscbs'
import type { AliquotasNominaisRTC, ResultadoRTC } from '@/lib/fiscal/motor/reforma-rtc'

const RATE_UNIT = BigInt(10) ** RATE_SCALE
const BASE_REF = 10000 // R$10.000 — base de referência estável p/ ler a alíquota efetiva (IBS/CBS é linear)

export interface OperacaoServico {
  municipio: number
  cClassTrib: string
  cst: string
  /**
   * §17.2 — de 2027 em diante a API EXIGE as três alíquotas nominais no item, e antes de 2027 as PROÍBE.
   * Quem decide é o chamador (a camada de run, que conhece o ano e o catálogo); aqui só se repassa o que
   * vier. Ausente = a API resolve a alíquota sozinha, que é o comportamento correto até 2026.
   */
  aliquotasNominais?: AliquotasNominaisRTC
}
/** Nome genérico (spec v2): mercadoria usa os MESMOS parâmetros — a API não recebe NCM. Alias de OperacaoServico. */
export type OperacaoIbsCbs = OperacaoServico

/** UMA consulta à Calculadora na base de referência do ano — os mesmos parâmetros p/ as duas leituras abaixo. */
function consultarReferencia(ano: number, op: OperacaoIbsCbs): Promise<ResultadoRTC> {
  return calcularIbsCbs({
    municipio: op.municipio,
    dataHoraEmissao: dataFatoGerador(ano),
    itens: [{
      numero: 1,
      cClassTrib: op.cClassTrib,
      cst: op.cst,
      baseCalculo: BASE_REF,
      ...(op.aliquotasNominais ? { aliquotasNominais: op.aliquotasNominais } : {}),
    }],
  })
}

/** Alíquota efetiva IBS/CBS de um ano (fração), da Calculadora oficial: (vIBS+vCBS)/base numa base de referência. */
export async function aliqEfetivaIbsCbs(ano: number, op: OperacaoServico): Promise<Rate> {
  const res = await consultarReferencia(ano, op)
  const total = Money.fromDecimalString(res.vIBS).add(Money.fromDecimalString(res.vCBS))
  const base = Money.fromDecimalString(res.baseCalculo)
  if (base.minor <= BigInt(0)) throw new Error('calculadora devolveu base zero')
  return Rate.fromScaled(divRound(total.minor * RATE_UNIT, base.minor))
}

/**
 * IBS e CBS SEPARADOS (+ total = soma exata) de um ano — UMA chamada à Calculadora, mesma base de referência de
 * `aliqEfetivaIbsCbs`; alimenta as linhas IBS | CBS do catálogo de comércio (spec v2 §5.2/§6). Base ≤ 0 lança
 * `IbsCbsInvalido('RTC_BASE_ZERO')` (motor); falha de rede/HTTP propaga do conector.
 */
export async function aliqEfetivaIbsCbsSeparada(ano: number, op: OperacaoIbsCbs): Promise<AliquotasIbsCbs> {
  return aliquotasDeResultadoRTC(await consultarReferencia(ano, op))
}
