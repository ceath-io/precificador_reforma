// Conector à Calculadora oficial de IBS/CBS/IS (Receita Federal) — parte PURA (sem I/O, testável).
// Monta o payload do POST /calculadora/regime-geral e extrai os totais da resposta; a chamada HTTP fica em
// _lib/calculadora-rtc.ts (server-only). A `dataHoraEmissao` dirige o phasing 2026→2033, então a projeção
// ano-a-ano chama a API com a data de cada ano.
//
// ATÉ 2026 a API é a FONTE AUTORITATIVA da alíquota: manda-se a operação e ela responde qual é.
// DE 2027 EM DIANTE **NÃO É MAIS** (§17, 15-set-2026). Ela passou a EXIGIR as alíquotas nominais no
// request e apenas as aplica — testada por sensibilidade, devolve exatamente o percentual que receber,
// e marca a resposta com `calculoSimulado: true`. O motivo não é capricho: o Senado ainda não fixou as
// alíquotas (prazo legal 15/12/2026), então ela parou de adivinhar. A API segue fazendo trabalho real
// (redutor do cClassTrib, CST, memória de cálculo) — só a ALÍQUOTA mudou de dono, e o dono agora é o
// catálogo (`parameter_sets`), nunca o código (REQ-010).
import { Money } from './money'

export const CALCULADORA_RTC_VERSAO = '1.0.0' // versão do layout do request (regime-geral)

/**
 * As três alíquotas nominais que a API passou a exigir de 2027 em diante (§17.2). Percentuais, no
 * formato que a API recebe: 9.11 = 9,11%. Os três são obrigatórios JUNTOS — mandar só um devolve o
 * mesmo 422 de não ter mandado nenhum.
 */
export interface AliquotasNominaisRTC {
  cbs: number
  ibsEstadual: number
  ibsMunicipal: number
}

export interface ItemOperacaoRTC {
  numero: number
  cClassTrib: string // classificação tributária (LC 214/2025)
  cst: string // CST do IBS/CBS
  baseCalculo: number // base de cálculo do item (R$)
  /**
   * OBRIGATÓRIO para fato gerador >= 01/01/2027 e **PROIBIDO** antes disso — a API tem erros distintos
   * para os dois casos (`aliquotas-nominais-nao-informadas` × `aliquotas-nominais-informadas-indevidamente`).
   * Quem decide é o CHAMADOR, pelo ano: mandar sempre derrubaria a coluna de 2026.
   */
  aliquotasNominais?: AliquotasNominaisRTC
}

/** O ano a partir do qual a API exige as alíquotas nominais (o mesmo gate do SPA oficial da Receita). */
export const ANO_ALIQUOTAS_NOMINAIS = 2027
export interface OperacaoRTC {
  municipio: number // código IBGE do município do fato gerador (ex.: 4204202 = Chapecó)
  dataHoraEmissao: string // ISO datetime — dirige o ano/phasing (ex.: "2030-06-01T12:00:00-03:00")
  itens: ItemOperacaoRTC[]
  id?: string // id da operação (default 'op1')
}
export interface ResultadoRTC {
  baseCalculo: string
  vIBS: string // IBS total (UF + Mun)
  vIBSUF: string
  vIBSMun: string
  vCBS: string
  total: string // vIBS + vCBS
  /** alíquotas do 1º item (só exibição): pIBSUF/pIBSMun/pCBS em %. */
  aliquotas?: { pIBSUF?: string; pIBSMun?: string; pCBS?: string }
  /**
   * A PRÓPRIA API diz se o número é oficial ou simulado: `false` quando a alíquota é dela (até 2026),
   * `true` quando é a que nós informamos (2027+). É o carimbo mais honesto que existe sobre a natureza
   * da coluna, e vem de graça na resposta — o documento não precisa deduzir pelo ano.
   */
  calculoSimulado?: boolean
}

export class RtcRespostaInvalida extends Error {
  constructor(msg: string) {
    super(`RTC_RESPOSTA_INVALIDA: ${msg}`)
    this.name = 'RtcRespostaInvalida'
  }
}

/** Monta o corpo do POST /calculadora/regime-geral (schema confirmado ao vivo na API piloto). */
export function montarPayloadRegimeGeral(op: OperacaoRTC): Record<string, unknown> {
  return {
    versao: CALCULADORA_RTC_VERSAO,
    municipio: op.municipio,
    id: op.id ?? 'op1',
    dataHoraEmissao: op.dataHoraEmissao,
    // `aliquotasNominais` vai DENTRO do item — na raiz a API devolve o mesmo 422 de campo ausente, o que
    // torna o erro mudo sobre a posição. Só é incluída quando o chamador a forneceu (§17.2).
    itens: op.itens.map((i) => ({
      numero: i.numero,
      cClassTrib: i.cClassTrib,
      cst: i.cst,
      baseCalculo: i.baseCalculo,
      ...(i.aliquotasNominais ? { aliquotasNominais: i.aliquotasNominais } : {}),
    })),
  }
}

function obj(v: unknown): Record<string, unknown> | undefined {
  return v !== null && typeof v === 'object' ? (v as Record<string, unknown>) : undefined
}
function str(v: unknown): string | undefined {
  return typeof v === 'string' ? v : typeof v === 'number' ? String(v) : undefined
}

/** Extrai os totais IBS/CBS de uma resposta do regime-geral (total.tribCalc.IBSCBSTot). Falha ALTO se faltar. */
export function parseRegimeGeral(resposta: unknown): ResultadoRTC {
  const tot = obj(obj(obj(obj(resposta)?.total)?.tribCalc)?.IBSCBSTot)
  if (!tot) throw new RtcRespostaInvalida('sem total.tribCalc.IBSCBSTot na resposta')
  const gIBS = obj(tot.gIBS)
  const gCBS = obj(tot.gCBS)
  const vBC = str(tot.vBCIBSCBS)
  const vIBS = str(gIBS?.vIBS)
  const vCBS = str(gCBS?.vCBS)
  if (vBC === undefined || vIBS === undefined || vCBS === undefined) {
    throw new RtcRespostaInvalida('campos de total (vBCIBSCBS / vIBS / vCBS) ausentes')
  }
  const vIBSUF = str(obj(gIBS?.gIBSUF)?.vIBSUF) ?? '0.00'
  const vIBSMun = str(obj(gIBS?.gIBSMun)?.vIBSMun) ?? '0.00'
  const total = Money.fromDecimalString(vIBS).add(Money.fromDecimalString(vCBS)).toDecimalString()

  const objetos = (resposta as { objetos?: unknown }).objetos
  const primeiro = Array.isArray(objetos) ? objetos[0] : undefined
  const g0 = obj(obj(obj(obj(primeiro)?.tribCalc)?.IBSCBS)?.gIBSCBS)
  const aliquotas = g0
    ? { pIBSUF: str(obj(g0.gIBSUF)?.pIBSUF), pIBSMun: str(obj(g0.gIBSMun)?.pIBSMun), pCBS: str(obj(g0.gCBS)?.pCBS) }
    : undefined

  // O carimbo da própria API sobre a natureza do número (§17.5). Ausente em respostas antigas → undefined,
  // e quem consome decide — nunca `false` por omissão, que afirmaria "é oficial" sem base.
  const simulado = (primeiro as { calculoSimulado?: unknown } | undefined)?.calculoSimulado
  const calculoSimulado = typeof simulado === 'boolean' ? simulado : undefined

  return { baseCalculo: vBC, vIBS, vIBSUF, vIBSMun, vCBS, total, aliquotas, calculoSimulado }
}
