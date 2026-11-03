// Loader do pacote normativo do SIMPLES (S9c-c) — liga o catálogo (parameter_set SIMPLES-NACIONAL-2018,
// seed 0258) à calculadora. PURO: monta a TabelaSimples a partir das linhas de parameter_values (uma por
// anexo + 'parametros'), validando a forma; a leitura do banco é INJETADA (o motor não importa Supabase,
// pra rodar igual no worker tsx e no server). O value_json de cada linha já é o tipo do motor
// (TabelaAnexoSimples / ParametrosSimples), gravado pelo seed 0258 → remonta direto.
//
// Query que o chamador (orquestrador S9c-d) deve rodar como FetchParameterValues — FIXAR UMA versão (a
// maior publicada); trazer linhas de >1 versão faria o loader remontar ambíguo. montarTabelaSimples ainda
// rejeita chave duplicada como rede de segurança (ambiguidade falha alto).
//   select pv.key, pv.value_json
//     from planejamento_tributario.parameter_values pv
//     join planejamento_tributario.parameter_sets ps on ps.id = pv.parameter_set_id
//    where ps.code = $1 and ps.status = 'publicado'
//      and ps.version = (select max(version) from planejamento_tributario.parameter_sets
//                         where code = $1 and status = 'publicado');
import type { TabelaSimples, TabelaAnexoSimples, ParametrosSimples, AnexoSimples } from './simples'

export const SIMPLES_PARAMETER_SET_CODE = 'SIMPLES-NACIONAL-2018'
const ANEXOS: AnexoSimples[] = ['I', 'II', 'III', 'IV', 'V']

export interface ParameterValueRow {
  key: string
  value_json: unknown
}
export type FetchParameterValues = (code: string) => Promise<ParameterValueRow[]>

export class TabelaSimplesInvalida extends Error {
  constructor(msg: string) {
    super(`TABELA_SIMPLES_INVALIDA: ${msg}`)
    this.name = 'TabelaSimplesInvalida'
  }
}

function ehObjeto(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v)
}
function exigeStr(o: Record<string, unknown>, k: string, ctx: string): void {
  if (typeof o[k] !== 'string' || (o[k] as string).length === 0) {
    throw new TabelaSimplesInvalida(`${ctx}: campo "${k}" ausente ou não-string`)
  }
}

function validarParametros(v: unknown): ParametrosSimples {
  if (!ehObjeto(v)) throw new TabelaSimplesInvalida('parametros: value_json não é objeto')
  for (const k of ['tetoRbt12', 'sublimiteIcmsIss', 'fatorRLimiar']) exigeStr(v, k, 'parametros')
  return v as unknown as ParametrosSimples
}

function validarFaixa(ax: AnexoSimples, tributos: string[], f: unknown): void {
  if (!ehObjeto(f)) throw new TabelaSimplesInvalida(`anexo_${ax}: faixa não é objeto`)
  if (typeof f.faixa !== 'number') throw new TabelaSimplesInvalida(`anexo_${ax}: "faixa" não-numérico`)
  const ctx = `anexo_${ax} faixa ${String(f.faixa)}`
  for (const k of ['rbt12Ate', 'aliquotaNominal', 'deduzir']) exigeStr(f, k, ctx)
  if (!ehObjeto(f.reparticao)) throw new TabelaSimplesInvalida(`${ctx}: "reparticao" ausente/não-objeto`)
  for (const t of tributos) {
    if (typeof (f.reparticao as Record<string, unknown>)[t] !== 'string') {
      throw new TabelaSimplesInvalida(`${ctx}: repartição sem "${t}" (string)`)
    }
  }
}

function validarTetoIss(ax: AnexoSimples, teto: unknown): void {
  if (!ehObjeto(teto)) throw new TabelaSimplesInvalida(`anexo_${ax}: tetoIss não é objeto`)
  if (typeof teto.faixa !== 'number') throw new TabelaSimplesInvalida(`anexo_${ax}: tetoIss.faixa não-numérico`)
  for (const k of ['limiarAliquotaEfetiva', 'issEfetivoFixo']) exigeStr(teto, k, `anexo_${ax} tetoIss`)
  if (!ehObjeto(teto.coefExcedente)) throw new TabelaSimplesInvalida(`anexo_${ax}: tetoIss.coefExcedente ausente/não-objeto`)
  for (const [k, val] of Object.entries(teto.coefExcedente as Record<string, unknown>)) {
    if (typeof val !== 'string') throw new TabelaSimplesInvalida(`anexo_${ax}: tetoIss.coefExcedente["${k}"] não-string`)
  }
}

function validarAnexo(ax: AnexoSimples, v: unknown): TabelaAnexoSimples {
  if (!ehObjeto(v)) throw new TabelaSimplesInvalida(`anexo_${ax}: value_json não é objeto`)
  if (v.anexo !== ax) throw new TabelaSimplesInvalida(`anexo_${ax}: campo "anexo" = ${JSON.stringify(v.anexo)} (esperado ${ax})`)
  if (!Array.isArray(v.tributos) || v.tributos.length === 0 || !v.tributos.every((t) => typeof t === 'string')) {
    throw new TabelaSimplesInvalida(`anexo_${ax}: "tributos" ausente/vazio/não-strings`)
  }
  if (!Array.isArray(v.faixas) || v.faixas.length === 0) throw new TabelaSimplesInvalida(`anexo_${ax}: "faixas" ausente/vazio`)
  const tributos = v.tributos as string[]
  for (const f of v.faixas) validarFaixa(ax, tributos, f)
  if (v.tetoIss !== undefined) validarTetoIss(ax, v.tetoIss)
  return v as unknown as TabelaAnexoSimples
}

/**
 * Monta a TabelaSimples a partir das linhas do parameter_set (PURO). Exige a linha 'parametros' e as 5
 * linhas 'anexo_I'..'anexo_V'; valida a forma mínima de cada uma. Falha ALTO se faltar/malformar (nunca
 * devolve tabela parcial silenciosa).
 */
export function montarTabelaSimples(rows: ParameterValueRow[]): TabelaSimples {
  const byKey = new Map<string, unknown>()
  for (const r of rows) {
    if (byKey.has(r.key)) {
      throw new TabelaSimplesInvalida(`chave duplicada "${r.key}" — parameter_set com >1 versão publicada? (ambiguidade)`)
    }
    byKey.set(r.key, r.value_json)
  }
  const parametros = validarParametros(byKey.get('parametros'))
  const anexos = {} as Record<AnexoSimples, TabelaAnexoSimples>
  for (const ax of ANEXOS) {
    const v = byKey.get(`anexo_${ax}`)
    if (v === undefined) throw new TabelaSimplesInvalida(`anexo_${ax} ausente no parameter_set`)
    anexos[ax] = validarAnexo(ax, v)
  }
  return { parametros, anexos }
}

/**
 * Carrega a TabelaSimples do catálogo via um leitor injetado (que consulta só o parameter_set PUBLICADO).
 * Mantém o motor desacoplado de Supabase — o chamador passa a função de leitura.
 */
export async function carregarTabelaSimples(
  fetchValues: FetchParameterValues,
  code: string = SIMPLES_PARAMETER_SET_CODE,
): Promise<TabelaSimples> {
  const rows = await fetchValues(code)
  if (!rows || rows.length === 0) {
    throw new TabelaSimplesInvalida(`parameter_set "${code}" não encontrado ou sem valores publicados`)
  }
  return montarTabelaSimples(rows)
}
