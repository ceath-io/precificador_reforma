// Tabelas PUBLICADAS dos regimes (Simples, Presumido, Real) lidas do catálogo normativo.
//
// No sistema de origem isto vivia em simples-run/presumido-run/real-run (deps dos orquestradores do Planejamento
// Tributário, que também PERSISTIAM runs). A precificação só usa o `carregarTabela` — é o que fica aqui,
// com a MESMA regra: o parameter_set publicado de MAIOR versão do código (sem ambiguidade), e a montagem
// é a do motor puro (montarTabela*), intocada.
import type { Db } from '@/lib/db/tipos'
import {
  montarTabelaPresumido, PRESUMIDO_PARAMETER_SET_CODE,
} from '@/lib/fiscal/motor/regimes/presumido-loader'
import { montarTabelaReal, REAL_PARAMETER_SET_CODE } from '@/lib/fiscal/motor/regimes/real-loader'
import { montarTabelaSimples, SIMPLES_PARAMETER_SET_CODE } from '@/lib/fiscal/motor/regimes/simples-loader'

export interface LinhaParametro {
  key: string
  value_json: unknown
}

/** Linhas do set publicado de maior versão de `code`. Sem set publicado → erro (fail-fast, nunca vazio). */
export async function valoresDoSetPublicado(db: Db, code: string): Promise<LinhaParametro[]> {
  const { rows: sets } = await db.query<{ id: string }>(
    `select id from precificacao.parameter_sets
      where code = $1 and status = 'publicado'
      order by version desc limit 1`,
    [code],
  )
  const setId = sets[0]?.id
  if (!setId) throw new Error(`parameter_set "${code}" publicado não encontrado`)
  const { rows } = await db.query<LinhaParametro>(
    'select key, value_json from precificacao.parameter_values where parameter_set_id = $1 order by ordem, key',
    [setId],
  )
  return rows
}

export async function carregarTabelaSimples(db: Db, code: string = SIMPLES_PARAMETER_SET_CODE) {
  return montarTabelaSimples((await valoresDoSetPublicado(db, code)) as Parameters<typeof montarTabelaSimples>[0])
}

export async function carregarTabelaPresumido(db: Db, code: string = PRESUMIDO_PARAMETER_SET_CODE) {
  return montarTabelaPresumido((await valoresDoSetPublicado(db, code)) as Parameters<typeof montarTabelaPresumido>[0])
}

export async function carregarTabelaReal(db: Db, code: string = REAL_PARAMETER_SET_CODE) {
  return montarTabelaReal((await valoresDoSetPublicado(db, code)) as Parameters<typeof montarTabelaReal>[0])
}
