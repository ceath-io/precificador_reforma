// Adaptador do `pg` (node-postgres) para o contrato Db. Sem 'server-only' de propósito: os scripts de
// linha de comando (migrate, seed, criar usuário) também usam. O código da aplicação importa de
// `lib/db/server.ts`, que tem a trava 'server-only'.
import { Pool, types, type PoolClient } from 'pg'
import { isoDeTimestamp } from './conversao'
import type { Db, DbTransacional } from './tipos'

// ── Conversão de tipos na fronteira ────────────────────────────────────────────────────────────────
// O módulo veio do sistema de origem, onde o PostgREST entregava datas como TEXTO ISO. O `pg` entrega Date por
// padrão; aqui volta a ser texto, para o código portado não precisar mudar:
//   timestamptz/timestamp → ISO 8601 ('2026-11-03T13:15:00.000Z')
//   date                  → 'YYYY-MM-DD' (sem fuso: é uma data de calendário, não um instante)
// numeric e int8 já chegam como string no `pg` (precisão preservada — o motor converte para Money/Rate).
const TIMESTAMPTZ = 1184
const TIMESTAMP = 1114
const DATE = 1082
/** Registra os conversores. Chamável N vezes (recarga de módulo do Next) com o mesmo resultado. */
export function registrarConversores(t: Pick<typeof types, 'setTypeParser'> = types): void {
  t.setTypeParser(TIMESTAMPTZ, isoDeTimestamp)
  t.setTypeParser(TIMESTAMP, isoDeTimestamp)
  t.setTypeParser(DATE, (v: string) => v)
}
registrarConversores()

export function criarPool(connectionString: string): Pool {
  return new Pool({
    connectionString,
    max: Number(process.env.DB_POOL_MAX ?? 10),
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  })
}

function dbDoCliente(cliente: Pool | PoolClient): Db {
  return {
    query: async (texto, params) => {
      const r = await cliente.query(texto, params as unknown[] | undefined)
      return { rows: r.rows }
    },
    // Sem parâmetros o `pg` usa o protocolo simples, que aceita vários comandos num texto só.
    exec: async (script) => {
      await cliente.query(script)
    },
  }
}

export function dbDoPool(pool: Pool): DbTransacional {
  return {
    ...dbDoCliente(pool),
    transacao: async (fn) => {
      const cliente = await pool.connect()
      try {
        await cliente.query('begin')
        const resultado = await fn(dbDoCliente(cliente))
        await cliente.query('commit')
        return resultado
      } catch (e) {
        await cliente.query('rollback').catch(() => {})
        throw e
      } finally {
        cliente.release()
      }
    },
  }
}
