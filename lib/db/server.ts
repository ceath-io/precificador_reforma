import 'server-only'
import type { Pool } from 'pg'
import { criarPool, dbDoPool } from './pg'
import type { DbTransacional } from './tipos'

// Um Pool por processo. Em desenvolvimento o Next recarrega módulos a cada edição; guardar no globalThis
// evita abrir um Pool novo a cada recarga (e esgotar as conexões do Postgres).
const g = globalThis as unknown as { __precificacaoPool?: Pool; __precificacaoDb?: DbTransacional }

/**
 * O banco da aplicação. Fail-fast: sem DATABASE_URL não há o que fazer, e subir "saudável" para quebrar
 * só no primeiro clique é exatamente o silêncio que o AGENTS.md §5.1 proíbe.
 */
export function getDb(): DbTransacional {
  if (g.__precificacaoDb) return g.__precificacaoDb
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL não configurada — veja o .env.example')
  g.__precificacaoPool = criarPool(url)
  g.__precificacaoDb = dbDoPool(g.__precificacaoPool)
  return g.__precificacaoDb
}
