// Projeção da Reforma ano-a-ano (2026→2033) — orquestra a Calculadora oficial: para cada ano, chama o
// conector com a data daquele ano (a `dataHoraEmissao` dirige o phasing na própria API oficial) e coleta
// IBS/CBS. PURO no sentido de não fazer I/O direto: a função `calc` (a chamada real à API) é INJETADA, então
// roda testável sem rede. É PROJEÇÃO (não apuração): a fonte das alíquotas é a API da Receita, não nós.
import type { OperacaoRTC, ResultadoRTC } from './reforma-rtc'

export const ANOS_REFORMA = [2026, 2027, 2028, 2029, 2030, 2031, 2032, 2033] as const

/** Operação base (sem a data — a projeção põe a de cada ano). */
export type OperacaoBaseReforma = Omit<OperacaoRTC, 'dataHoraEmissao'>

export interface LinhaProjecaoReforma {
  ano: number
  erro: boolean // true se a chamada daquele ano falhou (rede/API) — a projeção não derruba os demais anos
  motivo?: string // quando erro: a mensagem da falha (rede vs. resposta ilegível) — o chamador loga/decide
  baseCalculo?: string
  vIBS?: string
  vIBSUF?: string
  vIBSMun?: string
  vCBS?: string
  total?: string
  aliquotas?: ResultadoRTC['aliquotas']
}
export interface ProjecaoReforma {
  linhas: LinhaProjecaoReforma[] // ordenadas por ano
}

export class ProjecaoReformaInvalida extends Error {
  constructor(msg: string) {
    super(`PROJECAO_REFORMA_INVALIDA: ${msg}`)
    this.name = 'ProjecaoReformaInvalida'
  }
}

/** Data do fato gerador de um ano (meio do ano, fuso -03:00) — o que a API usa para escolher o phasing. */
export function dataFatoGerador(ano: number): string {
  return `${ano}-06-01T12:00:00-03:00`
}

/**
 * Projeta a carga IBS/CBS ano-a-ano chamando `calc` (a Calculadora oficial) uma vez por ano. Robusta: se um
 * ano falhar, marca `erro` naquela linha e segue com os demais (não perde a projeção inteira por um hiccup).
 */
export async function projetarReforma(
  op: OperacaoBaseReforma,
  anos: readonly number[],
  calc: (o: OperacaoRTC) => Promise<ResultadoRTC>,
): Promise<ProjecaoReforma> {
  if (anos.length === 0) throw new ProjecaoReformaInvalida('sem anos para projetar')
  const linhas = await Promise.all(
    anos.map(async (ano): Promise<LinhaProjecaoReforma> => {
      try {
        const r = await calc({ ...op, dataHoraEmissao: dataFatoGerador(ano) })
        return {
          ano, erro: false,
          baseCalculo: r.baseCalculo, vIBS: r.vIBS, vIBSUF: r.vIBSUF, vIBSMun: r.vIBSMun,
          vCBS: r.vCBS, total: r.total, aliquotas: r.aliquotas,
        }
      } catch (e) {
        // preserva o PORQUÊ (rede fora vs. resposta 200 ilegível/drift de contrato): o chamador loga e decide.
        return { ano, erro: true, motivo: (e as Error).message }
      }
    }),
  )
  linhas.sort((a, b) => a.ano - b.ano)
  return { linhas }
}
