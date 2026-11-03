// Adapter do banco para o resolvedor de regras tributárias (S2). Fora de 'server-only' e recebendo o banco por
// PARÂMETRO para ser testável (PGlite nos testes). Lê os parameter_sets
// PUBLICADOS do código de precificação + suas linhas e devolve SetCatalogo[] — a resolução por vigência é do
// motor puro (preco-catalogo.ts).
import type { Db } from '@/lib/db/tipos'
import { RegraTributoInvalida, type SetCatalogo } from '@/lib/fiscal/motor/preco-catalogo'
import type { RegimeVendedor } from '@/lib/fiscal/motor/preco-operacao/tipos'

// Códigos por regime (decisão do Mauro: um parameter_set por regime). O caller passa o código do regime —
// não há default genérico (o seed usa só os sufixados; um default sem sufixo casaria com NADA).
export const PRECO_TRIBUTOS_CODE_PRESUMIDO = 'PRECIFICACAO-TRIBUTOS-PRESUMIDO'
export const PRECO_TRIBUTOS_CODE_REAL = 'PRECIFICACAO-TRIBUTOS-REAL'

// Spec v2 (fatia 1a) — COMÉRCIO (revenda), um set por regime do VENDEDOR (seed 0323, §5.1/§8). O Simples tem set
// próprio (linha DAS + IBS/CBS); por dentro × por fora é atributo do caso, resolvido na camada de run.
export const PRECO_TRIBUTOS_CODE_COMERCIO_SIMPLES = 'PRECIFICACAO-TRIBUTOS-COMERCIO-SIMPLES'
export const PRECO_TRIBUTOS_CODE_COMERCIO_PRESUMIDO = 'PRECIFICACAO-TRIBUTOS-COMERCIO-PRESUMIDO'
export const PRECO_TRIBUTOS_CODE_COMERCIO_REAL = 'PRECIFICACAO-TRIBUTOS-COMERCIO-REAL'

const CODIGO_COMERCIO_POR_REGIME: Readonly<Record<RegimeVendedor, string>> = {
  SIMPLES: PRECO_TRIBUTOS_CODE_COMERCIO_SIMPLES,
  PRESUMIDO: PRECO_TRIBUTOS_CODE_COMERCIO_PRESUMIDO,
  REAL: PRECO_TRIBUTOS_CODE_COMERCIO_REAL,
}

/** Código do parameter_set de COMÉRCIO do regime do vendedor (pura). Regime fora do enum (ex.: texto vindo do banco)
 *  → erro de domínio INCOMPLETE_TAX_CONTEXT, nunca um código inventado. */
export function codigoCatalogoComercio(regime: RegimeVendedor): string {
  const code = CODIGO_COMERCIO_POR_REGIME[regime]
  if (!code) throw new RegraTributoInvalida('INCOMPLETE_TAX_CONTEXT', `regime sem catálogo de comércio: ${String(regime)}`)
  return code
}

// Spec v2 (fatia 2a) — INDÚSTRIA (fabricação), um set por regime do VENDEDOR (seed 0325, §13.3): a família
// difere do comércio pela linha IPI por fora ≤2026 (PRESUMIDO/REAL) e pela linha IS ≥2027 (os três).
export const PRECO_TRIBUTOS_CODE_INDUSTRIA_SIMPLES = 'PRECIFICACAO-TRIBUTOS-INDUSTRIA-SIMPLES'
export const PRECO_TRIBUTOS_CODE_INDUSTRIA_PRESUMIDO = 'PRECIFICACAO-TRIBUTOS-INDUSTRIA-PRESUMIDO'
export const PRECO_TRIBUTOS_CODE_INDUSTRIA_REAL = 'PRECIFICACAO-TRIBUTOS-INDUSTRIA-REAL'

const CODIGO_INDUSTRIA_POR_REGIME: Readonly<Record<RegimeVendedor, string>> = {
  SIMPLES: PRECO_TRIBUTOS_CODE_INDUSTRIA_SIMPLES,
  PRESUMIDO: PRECO_TRIBUTOS_CODE_INDUSTRIA_PRESUMIDO,
  REAL: PRECO_TRIBUTOS_CODE_INDUSTRIA_REAL,
}

/** Código do parameter_set de INDÚSTRIA do regime do vendedor (pura) — molde exato do comércio: regime fora
 *  do enum → INCOMPLETE_TAX_CONTEXT, nunca um código inventado (o seed 0325 só tem os sufixados). */
export function codigoCatalogoIndustria(regime: RegimeVendedor): string {
  const code = CODIGO_INDUSTRIA_POR_REGIME[regime]
  if (!code) throw new RegraTributoInvalida('INCOMPLETE_TAX_CONTEXT', `regime sem catálogo de indústria: ${String(regime)}`)
  return code
}

// Spec v2 (fatia 3a) — SERVIÇO (prestação), um set por regime do VENDEDOR (seed 0327, §14.3): a família
// difere pela linha ISS INCLUDED 'input' até 2032 (rampa 2029-32 = fatorVigencia do catálogo) + IS ≥2027;
// sem ICMS/IPI (prestador puro não é contribuinte — §14.2).
export const PRECO_TRIBUTOS_CODE_SERVICO_SIMPLES = 'PRECIFICACAO-TRIBUTOS-SERVICO-SIMPLES'
export const PRECO_TRIBUTOS_CODE_SERVICO_PRESUMIDO = 'PRECIFICACAO-TRIBUTOS-SERVICO-PRESUMIDO'
export const PRECO_TRIBUTOS_CODE_SERVICO_REAL = 'PRECIFICACAO-TRIBUTOS-SERVICO-REAL'

const CODIGO_SERVICO_POR_REGIME: Readonly<Record<RegimeVendedor, string>> = {
  SIMPLES: PRECO_TRIBUTOS_CODE_SERVICO_SIMPLES,
  PRESUMIDO: PRECO_TRIBUTOS_CODE_SERVICO_PRESUMIDO,
  REAL: PRECO_TRIBUTOS_CODE_SERVICO_REAL,
}

/** Código do parameter_set de SERVIÇO do regime do vendedor (pura) — molde exato da indústria: regime fora
 *  do enum → INCOMPLETE_TAX_CONTEXT, nunca um código inventado (o seed 0327 só tem os sufixados). */
export function codigoCatalogoServico(regime: RegimeVendedor): string {
  const code = CODIGO_SERVICO_POR_REGIME[regime]
  if (!code) throw new RegraTributoInvalida('INCOMPLETE_TAX_CONTEXT', `regime sem catálogo de serviço: ${String(regime)}`)
  return code
}

export async function carregarSetsPreco(db: Db, code: string): Promise<SetCatalogo[]> {
  const { rows: linhasSets } = await db.query<{
    id: string; code: string; version: number; status: string; valid_from: string | null; valid_to: string | null
  }>(
    `select id, code, version, status, valid_from, valid_to
       from precificacao.parameter_sets
      where code = $1 and status = 'publicado'
      order by version desc`,
    [code],
  )
  if (linhasSets.length === 0) return []

  const ids = linhasSets.map((s) => s.id)
  const { rows: linhasValues } = await db.query<{ parameter_set_id: string; key: string; value_json: unknown }>(
    `select parameter_set_id, key, value_json
       from precificacao.parameter_values
      where parameter_set_id = any($1::uuid[])
      order by ordem, key`,
    [ids],
  )

  return linhasSets.map((s) => ({
    code: s.code,
    version: s.version,
    status: s.status,
    validFrom: s.valid_from,
    validTo: s.valid_to,
    linhas: linhasValues.filter((v) => v.parameter_set_id === s.id).map((v) => ({ key: v.key, valueJson: v.value_json })),
  }))
}
