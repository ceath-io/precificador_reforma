// Loader do pacote normativo do LUCRO PRESUMIDO (S1b) — liga o catálogo (parameter_set
// PRESUMIDO-LEI-9249, seed 0264) à calculadora. PURO: monta a TabelaPresumido a partir das linhas de
// parameter_values ('parametros' + 'presuncao'), validando a forma; a leitura do banco é INJETADA (o
// motor não importa Supabase). Espelha simples-loader.ts.
//
// Query do chamador (orquestrador) — set PUBLICADO de MAIOR versão:
//   select pv.key, pv.value_json from planejamento_tributario.parameter_values pv
//     join planejamento_tributario.parameter_sets ps on ps.id = pv.parameter_set_id
//    where ps.code = $1 and ps.status = 'publicado'
//      and ps.version = (select max(version) from planejamento_tributario.parameter_sets
//                         where code = $1 and status = 'publicado');
import {
  CATEGORIAS_PRESUNCAO,
  type TabelaPresumido, type ParametrosPresumido, type PresuncaoCategoria, type CategoriaPresuncao,
} from './presumido'

export const PRESUMIDO_PARAMETER_SET_CODE = 'PRESUMIDO-LEI-9249'

export interface ParameterValueRow {
  key: string
  value_json: unknown
}
export type FetchParameterValues = (code: string) => Promise<ParameterValueRow[]>

export class TabelaPresumidoInvalida extends Error {
  constructor(msg: string) {
    super(`TABELA_PRESUMIDO_INVALIDA: ${msg}`)
    this.name = 'TabelaPresumidoInvalida'
  }
}

function ehObjeto(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v)
}
function exigeStr(o: Record<string, unknown>, k: string, ctx: string): void {
  if (typeof o[k] !== 'string' || (o[k] as string).length === 0) {
    throw new TabelaPresumidoInvalida(`${ctx}: campo "${k}" ausente ou não-string`)
  }
}

function validarParametros(v: unknown): ParametrosPresumido {
  if (!ehObjeto(v)) throw new TabelaPresumidoInvalida('parametros: value_json não é objeto')
  for (const k of ['irpjAliquota', 'irpjAdicionalAliquota', 'irpjAdicionalLimiteMensal', 'csllAliquota', 'pisAliquota', 'cofinsAliquota']) {
    exigeStr(v, k, 'parametros')
  }
  return v as unknown as ParametrosPresumido
}

function validarPresuncao(v: unknown): Record<CategoriaPresuncao, PresuncaoCategoria> {
  if (!ehObjeto(v)) throw new TabelaPresumidoInvalida('presuncao: value_json não é objeto')
  const chaves = Object.keys(v)
  if (chaves.length === 0) throw new TabelaPresumidoInvalida('presuncao: vazio')
  for (const cat of chaves) {
    if (!(CATEGORIAS_PRESUNCAO as readonly string[]).includes(cat)) {
      throw new TabelaPresumidoInvalida(`presuncao: categoria desconhecida "${cat}" (fora do conjunto canônico)`)
    }
    const par = v[cat]
    if (!ehObjeto(par)) throw new TabelaPresumidoInvalida(`presuncao["${cat}"] não é objeto`)
    exigeStr(par, 'irpj', `presuncao["${cat}"]`)
    exigeStr(par, 'csll', `presuncao["${cat}"]`)
  }
  // exige o conjunto canônico COMPLETO — catálogo default incompleto falha no LOAD, não tarde no cálculo.
  for (const cat of CATEGORIAS_PRESUNCAO) {
    if (!(cat in v)) throw new TabelaPresumidoInvalida(`presuncao: categoria canônica ausente "${cat}"`)
  }
  return v as unknown as Record<CategoriaPresuncao, PresuncaoCategoria>
}

/** Monta a TabelaPresumido a partir das linhas do parameter_set (PURO). Falha ALTO se faltar/malformar. */
export function montarTabelaPresumido(rows: ParameterValueRow[]): TabelaPresumido {
  const byKey = new Map<string, unknown>()
  for (const r of rows) {
    if (byKey.has(r.key)) {
      throw new TabelaPresumidoInvalida(`chave duplicada "${r.key}" — parameter_set com >1 versão publicada? (ambiguidade)`)
    }
    byKey.set(r.key, r.value_json)
  }
  if (!byKey.has('parametros')) throw new TabelaPresumidoInvalida('parametros ausente no parameter_set')
  if (!byKey.has('presuncao')) throw new TabelaPresumidoInvalida('presuncao ausente no parameter_set')
  return {
    parametros: validarParametros(byKey.get('parametros')),
    presuncao: validarPresuncao(byKey.get('presuncao')),
  }
}

/** Carrega a TabelaPresumido do catálogo via leitor injetado (só o parameter_set PUBLICADO). */
export async function carregarTabelaPresumido(
  fetchValues: FetchParameterValues,
  code: string = PRESUMIDO_PARAMETER_SET_CODE,
): Promise<TabelaPresumido> {
  const rows = await fetchValues(code)
  if (!rows || rows.length === 0) {
    throw new TabelaPresumidoInvalida(`parameter_set "${code}" não encontrado ou sem valores publicados`)
  }
  return montarTabelaPresumido(rows)
}
