// Contrato mínimo de acesso ao banco, comum ao `pg` (produção) e ao PGlite (testes).
//
// Por que um contrato e não o Pool direto: o código do módulo recebe o banco POR PARÂMETRO (o mesmo
// molde de injeção que no sistema de origem recebia o client do Supabase), e assim os testes rodam o SQL de
// verdade contra um Postgres em memória (PGlite), sem Docker e sem fake que mente.

export interface ResultadoQuery<R> {
  rows: R[]
}

export interface Db {
  query<R = Record<string, unknown>>(texto: string, params?: unknown[]): Promise<ResultadoQuery<R>>
  /** Executa um SCRIPT (vários comandos, sem parâmetros) — usado pelas migrations. */
  exec(script: string): Promise<void>
}

export interface DbTransacional extends Db {
  /** Roda `fn` numa transação: commit se resolver, rollback se lançar. */
  transacao<T>(fn: (tx: Db) => Promise<T>): Promise<T>
}

/** Primeira linha ou null — atalho para leituras por id. */
export async function umaLinha<R>(db: Db, texto: string, params?: unknown[]): Promise<R | null> {
  const { rows } = await db.query<R>(texto, params)
  return rows[0] ?? null
}
