// Loader do pacote normativo do LUCRO REAL — liga o catálogo (parameter_set REAL-LEI-9430) à calculadora.
// PURO: monta a TabelaReal a partir da linha de parameter_values ('parametros'), validando a forma; a
// leitura do banco é INJETADA (o motor não importa Supabase). Espelha presumido-loader.ts — mas o Real
// NÃO tem 'presuncao' (só alíquotas fixas + trava dos 30%).
//
// Query do chamador (orquestrador) — set PUBLICADO de MAIOR versão:
//   select pv.key, pv.value_json from planejamento_tributario.parameter_values pv
//     join planejamento_tributario.parameter_sets ps on ps.id = pv.parameter_set_id
//    where ps.code = $1 and ps.status = 'publicado'
//      and ps.version = (select max(version) from planejamento_tributario.parameter_sets
//                         where code = $1 and status = 'publicado');
import type { TabelaReal, ParametrosReal } from './real'

export const REAL_PARAMETER_SET_CODE = 'REAL-LEI-9430'

export interface ParameterValueRow {
  key: string
  value_json: unknown
}
export type FetchParameterValues = (code: string) => Promise<ParameterValueRow[]>

export class TabelaRealInvalida extends Error {
  constructor(msg: string) {
    super(`TABELA_REAL_INVALIDA: ${msg}`)
    this.name = 'TabelaRealInvalida'
  }
}

function ehObjeto(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v)
}
function exigeStr(o: Record<string, unknown>, k: string, ctx: string): void {
  if (typeof o[k] !== 'string' || (o[k] as string).length === 0) {
    throw new TabelaRealInvalida(`${ctx}: campo "${k}" ausente ou não-string`)
  }
}

function validarParametros(v: unknown): ParametrosReal {
  if (!ehObjeto(v)) throw new TabelaRealInvalida('parametros: value_json não é objeto')
  for (const k of [
    'irpjAliquota', 'irpjAdicionalAliquota', 'irpjAdicionalLimiteMensal',
    'csllAliquota', 'pisAliquota', 'cofinsAliquota', 'limiteCompensacaoPrejuizo',
  ]) {
    exigeStr(v, k, 'parametros')
  }
  return v as unknown as ParametrosReal
}

/** Monta a TabelaReal a partir das linhas do parameter_set (PURO). Falha ALTO se faltar/malformar. */
export function montarTabelaReal(rows: ParameterValueRow[]): TabelaReal {
  const byKey = new Map<string, unknown>()
  for (const r of rows) {
    if (byKey.has(r.key)) {
      throw new TabelaRealInvalida(`chave duplicada "${r.key}" — parameter_set com >1 versão publicada? (ambiguidade)`)
    }
    byKey.set(r.key, r.value_json)
  }
  if (!byKey.has('parametros')) throw new TabelaRealInvalida('parametros ausente no parameter_set')
  return { parametros: validarParametros(byKey.get('parametros')) }
}

/** Carrega a TabelaReal do catálogo via leitor injetado (só o parameter_set PUBLICADO). */
export async function carregarTabelaReal(
  fetchValues: FetchParameterValues,
  code: string = REAL_PARAMETER_SET_CODE,
): Promise<TabelaReal> {
  const rows = await fetchValues(code)
  if (!rows || rows.length === 0) {
    throw new TabelaRealInvalida(`parameter_set "${code}" não encontrado ou sem valores publicados`)
  }
  return montarTabelaReal(rows)
}
