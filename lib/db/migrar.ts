// Runner de migrations: aplica, em ordem, os .sql de db/migrations que ainda não estão no ledger.
// Usado pelo `npm run db:migrate` (pg) e pelos testes (PGlite) — o MESMO código nos dois.
//
// Regras (as mesmas do sistema de origem, sem o Supabase no meio):
//   • cada arquivo roda numa transação, junto com a linha do ledger — ou entra inteiro, ou não entra;
//   • migration já aplicada NÃO pode mudar: o checksum diferente aborta (correção = migration nova);
//   • lock consultivo por transação: duas instâncias subindo juntas não aplicam a mesma migration.
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import type { DbTransacional } from './tipos'

export const DIR_MIGRATIONS = path.join(process.cwd(), 'db', 'migrations')
const LOCK_MIGRATIONS = 4_815_162_342 // identificador arbitrário do advisory lock

export interface MigrationArquivo {
  versao: string
  arquivo: string
  sql: string
  checksum: string
}

export function lerMigrations(dir: string = DIR_MIGRATIONS): MigrationArquivo[] {
  return fs
    .readdirSync(dir)
    .filter((f) => /^\d{4}_[a-z0-9_]+\.sql$/.test(f))
    .sort()
    .map((arquivo) => {
      const sql = fs.readFileSync(path.join(dir, arquivo), 'utf8')
      return {
        versao: arquivo.slice(0, 4),
        arquivo,
        sql,
        checksum: createHash('sha256').update(sql.replace(/\r\n/g, '\n')).digest('hex'),
      }
    })
}

export async function aplicarMigrations(
  db: DbTransacional,
  opts: { dir?: string; log?: (msg: string) => void } = {},
): Promise<{ aplicadas: string[] }> {
  const log = opts.log ?? (() => {})
  await db.exec(`
    create table if not exists public.schema_migrations (
      versao      text primary key,
      arquivo     text not null,
      checksum    text not null,
      aplicada_em timestamptz not null default now()
    )`)

  const aplicadas: string[] = []
  for (const m of lerMigrations(opts.dir)) {
    const feita = await db.transacao(async (tx) => {
      await tx.query('select pg_advisory_xact_lock($1)', [LOCK_MIGRATIONS])
      const { rows } = await tx.query<{ checksum: string; arquivo: string }>(
        'select checksum, arquivo from public.schema_migrations where versao = $1', [m.versao],
      )
      const ja = rows[0]
      if (ja) {
        if (ja.checksum !== m.checksum) {
          throw new Error(
            `Migration ${m.arquivo} foi ALTERADA depois de aplicada (ledger: ${ja.arquivo}). ` +
              'Não edite migration aplicada — crie uma nova.',
          )
        }
        return false
      }
      await tx.exec(m.sql)
      await tx.query(
        'insert into public.schema_migrations (versao, arquivo, checksum) values ($1, $2, $3)',
        [m.versao, m.arquivo, m.checksum],
      )
      return true
    })
    if (feita) {
      aplicadas.push(m.arquivo)
      log(`✔ ${m.arquivo}`)
    }
  }
  return { aplicadas }
}
