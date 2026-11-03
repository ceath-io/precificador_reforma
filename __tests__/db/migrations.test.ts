/**
 * As migrations aplicam num Postgres limpo, são idempotentes pelo ledger, recusam edição posterior, e o
 * catálogo sai com os parameter_sets que o motor de precificação lê.
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { aplicarMigrations, lerMigrations } from '@/lib/db/migrar'
import { criarDbTeste, type DbTeste } from '../helpers/db'

let db: DbTeste
beforeAll(async () => {
  db = await criarDbTeste()
}, 60_000)
afterAll(async () => db.fechar())

describe('migrations', () => {
  it('aplicam todas e registram no ledger', async () => {
    const { rows } = await db.query<{ n: string }>('select count(*)::text as n from public.schema_migrations')
    expect(Number(rows[0].n)).toBe(lerMigrations().length)
  })

  it('rodar de novo não aplica nada (ledger)', async () => {
    const r = await aplicarMigrations(db)
    expect(r.aplicadas).toEqual([])
  })

  it('migration editada depois de aplicada aborta', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mig-'))
    for (const m of lerMigrations()) fs.writeFileSync(path.join(tmp, m.arquivo), m.sql)
    const primeira = lerMigrations()[0]
    fs.writeFileSync(path.join(tmp, primeira.arquivo), primeira.sql + '\n-- edição')
    await expect(aplicarMigrations(db, { dir: tmp })).rejects.toThrow(/ALTERADA depois de aplicada/)
  })

  it('o catálogo tem os sets publicados que a precificação lê', async () => {
    const { rows } = await db.query<{ code: string }>(
      "select distinct code from precificacao.parameter_sets where status = 'publicado' order by code",
    )
    const codes = rows.map((r) => r.code)
    for (const esperado of [
      'ICMS-ALIQUOTAS-SC', 'PISCOFINS-CUMULATIVO-LEI-9718', 'PRECIFICACAO-ALIQUOTAS-NOMINAIS-IBSCBS',
      'PRECIFICACAO-TRIBUTOS-COMERCIO-SIMPLES', 'PRECIFICACAO-TRIBUTOS-COMERCIO-PRESUMIDO', 'PRECIFICACAO-TRIBUTOS-COMERCIO-REAL',
      'PRECIFICACAO-TRIBUTOS-INDUSTRIA-SIMPLES', 'PRECIFICACAO-TRIBUTOS-INDUSTRIA-PRESUMIDO', 'PRECIFICACAO-TRIBUTOS-INDUSTRIA-REAL',
      'PRECIFICACAO-TRIBUTOS-SERVICO-SIMPLES', 'PRECIFICACAO-TRIBUTOS-SERVICO-PRESUMIDO', 'PRECIFICACAO-TRIBUTOS-SERVICO-REAL',
      'PRESUMIDO-LEI-9249', 'REAL-LEI-9430', 'SIMPLES-NACIONAL-2018',
    ]) {
      expect(codes).toContain(esperado)
    }
  })

  it('set publicado é imutável (correção = nova versão)', async () => {
    await expect(
      db.query("update precificacao.parameter_sets set titulo = 'x' where code = 'SIMPLES-NACIONAL-2018'"),
    ).rejects.toThrow(/IMMUTABLE_VIOLATION/)
    await expect(
      db.query(`delete from precificacao.parameter_values where parameter_set_id =
                (select id from precificacao.parameter_sets where code = 'SIMPLES-NACIONAL-2018' limit 1)`),
    ).rejects.toThrow(/IMMUTABLE_VIOLATION/)
  })

  it('audit_log é append-only', async () => {
    await db.query("insert into precificacao.audit_log (action) values ('teste')")
    await expect(db.query("update precificacao.audit_log set action = 'x'")).rejects.toThrow(/append-only/)
    await expect(db.query('delete from precificacao.audit_log')).rejects.toThrow(/append-only/)
  })

  it('caso exige empresa existente (FK física, não mais lógica)', async () => {
    const r = await db.query<{ r: { ok: boolean; code?: string } }>(
      `select precificacao.salvar_caso(null, $1::jsonb, '[]'::jsonb, null) as r`,
      [JSON.stringify({ empresa_id: '00000000-0000-0000-0000-000000000001', nome: 'X', regime_vendedor: 'PRESUMIDO', naturezas: ['revenda'] })],
    ).catch((e: Error) => e)
    expect(r).toBeInstanceOf(Error)
    expect(String((r as Error).message)).toMatch(/foreign key|precificacao_casos_empresa_fk/)
  })
})
