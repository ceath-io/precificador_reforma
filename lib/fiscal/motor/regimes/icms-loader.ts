// Loader do pacote normativo do ICMS (S0) — liga o catálogo (parameter_set ICMS-ALIQUOTAS-SC) ao motor.
// PURO: monta a TabelaIcms a partir da linha 'tabela' de parameter_values, validando a forma; a leitura do
// banco é INJETADA (o motor não importa Supabase). Espelha presumido-loader.ts / real-loader.ts.
import type { TabelaIcms } from './icms'

export const ICMS_PARAMETER_SET_CODE = 'ICMS-ALIQUOTAS-SC'

export interface ParameterValueRow {
  key: string
  value_json: unknown
}
export type FetchParameterValues = (code: string) => Promise<ParameterValueRow[]>

export class TabelaIcmsInvalida extends Error {
  constructor(msg: string) {
    super(`TABELA_ICMS_INVALIDA: ${msg}`)
    this.name = 'TabelaIcmsInvalida'
  }
}

function ehObjeto(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v)
}
function exigeStr(o: Record<string, unknown>, k: string, ctx: string): void {
  if (typeof o[k] !== 'string' || (o[k] as string).length === 0) {
    throw new TabelaIcmsInvalida(`${ctx}: campo "${k}" ausente ou não-string`)
  }
}
function exigeArrayStr(o: Record<string, unknown>, k: string, ctx: string): void {
  if (!Array.isArray(o[k]) || (o[k] as unknown[]).some((x) => typeof x !== 'string')) {
    throw new TabelaIcmsInvalida(`${ctx}: campo "${k}" deve ser array de strings`)
  }
}

function validarTabela(v: unknown): TabelaIcms {
  if (!ehObjeto(v)) throw new TabelaIcmsInvalida('tabela: value_json não é objeto')
  exigeStr(v, 'fonte', 'tabela')
  if (typeof v.basePorDentro !== 'boolean') throw new TabelaIcmsInvalida('tabela: basePorDentro deve ser boolean')
  exigeStr(v, 'fcp', 'tabela')
  exigeStr(v, 'reducaoCestaBasicaCargaEfetiva', 'tabela')

  if (!ehObjeto(v.internas)) throw new TabelaIcmsInvalida('tabela.internas ausente')
  for (const k of ['geral', 'entreContribuintes', 'superfluos', 'energiaComunicacao']) exigeStr(v.internas, k, 'internas')

  if (!ehObjeto(v.interestaduais)) throw new TabelaIcmsInvalida('tabela.interestaduais ausente')
  for (const k of ['com12', 'demais', 'importado']) exigeStr(v.interestaduais, k, 'interestaduais')
  exigeArrayStr(v.interestaduais, 'ufs12', 'interestaduais')

  if (!ehObjeto(v.classificacaoNcm)) throw new TabelaIcmsInvalida('tabela.classificacaoNcm ausente')
  for (const k of ['superfluos', 'cestaReduzida', 'cestaIsenta']) exigeArrayStr(v.classificacaoNcm, k, 'classificacaoNcm')

  return v as unknown as TabelaIcms
}

/** Monta a TabelaIcms a partir das linhas do parameter_set (PURO). Falha ALTO se faltar/malformar. */
export function montarTabelaIcms(rows: ParameterValueRow[]): TabelaIcms {
  const byKey = new Map<string, unknown>()
  for (const r of rows) {
    if (byKey.has(r.key)) {
      throw new TabelaIcmsInvalida(`chave duplicada "${r.key}" — parameter_set com >1 versão publicada? (ambiguidade)`)
    }
    byKey.set(r.key, r.value_json)
  }
  if (!byKey.has('tabela')) throw new TabelaIcmsInvalida('tabela ausente no parameter_set')
  return validarTabela(byKey.get('tabela'))
}

/** Carrega a TabelaIcms do catálogo via leitor injetado (só o parameter_set PUBLICADO). */
export async function carregarTabelaIcms(
  fetchValues: FetchParameterValues,
  code: string = ICMS_PARAMETER_SET_CODE,
): Promise<TabelaIcms> {
  const rows = await fetchValues(code)
  if (!rows || rows.length === 0) {
    throw new TabelaIcmsInvalida(`parameter_set "${code}" não encontrado ou sem valores publicados`)
  }
  return montarTabelaIcms(rows)
}
