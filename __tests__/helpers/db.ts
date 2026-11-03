// Banco de TESTE: um PostgreSQL de verdade, em memória (PGlite), com TODAS as migrations aplicadas pelo
// mesmo runner de produção. Cada chamada devolve um banco limpo e independente.
//
// Os conversores de tipo imitam os de lib/db/pg.ts (datas como texto ISO, numeric/int8 como string) —
// assim o código testado vê exatamente as mesmas formas que verá em produção.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { PGlite, types } from '@electric-sql/pglite'
import { isoDeTimestamp } from '@/lib/db/conversao'
import { aplicarMigrations, lerMigrations } from '@/lib/db/migrar'
import type { Db, DbTransacional } from '@/lib/db/tipos'

interface Consultavel {
  query<R>(q: string, p?: unknown[]): Promise<{ rows: R[] }>
  exec(q: string): Promise<unknown>
}

function adaptar(c: Consultavel): Db {
  return {
    query: async <R,>(texto: string, params?: unknown[]) => ({ rows: (await c.query<R>(texto, params)).rows }),
    exec: async (script: string) => {
      await c.exec(script)
    },
  }
}

export type DbTeste = DbTransacional & { pg: PGlite; fechar: () => Promise<void> }

/**
 * Pasta temporária com as migrations SEM as seeds do catálogo (`*_seed_*`): para os testes que precisam
 * de um catálogo ARTIFICIAL (set ausente, vigência montada à mão). As tabelas, guardas e funções SQL são
 * as reais; só o conteúdo do catálogo fica vazio, para o teste publicar o seu com `publicarSet`.
 */
let dirSemSeeds: string | null = null
function migrationsSemSeeds(): string {
  if (dirSemSeeds) return dirSemSeeds
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mig-sem-seeds-'))
  for (const m of lerMigrations()) if (!/_seed_/.test(m.arquivo)) fs.writeFileSync(path.join(tmp, m.arquivo), m.sql)
  dirSemSeeds = tmp
  return tmp
}

export async function criarDbTeste(opts: { migrar?: boolean; catalogo?: 'real' | 'vazio' } = {}): Promise<DbTeste> {
  const pg = new PGlite({
    parsers: {
      [types.TIMESTAMPTZ]: isoDeTimestamp,
      [types.TIMESTAMP]: isoDeTimestamp,
      [types.DATE]: (v: string) => v,
      [types.NUMERIC]: (v: string) => v,
      [types.INT8]: (v: string) => v,
    },
  })
  const db: DbTeste = {
    ...adaptar(pg as unknown as Consultavel),
    transacao: (fn) => pg.transaction((tx) => fn(adaptar(tx as unknown as Consultavel))),
    pg,
    fechar: () => pg.close(),
  }
  if (opts.migrar !== false) {
    await aplicarMigrations(db, opts.catalogo === 'vazio' ? { dir: migrationsSemSeeds() } : {})
  }
  return db
}

/**
 * Publica um parameter_set pelo MESMO fluxo das seeds (rascunho → values → publicado): a guarda de
 * imutabilidade só deixa escrever value em set rascunho. `ordem` = posição na lista (a leitura ordena
 * por ela). Devolve o id do set.
 */
export async function publicarSet(
  db: Db,
  s: {
    code: string
    version: number
    validFrom?: string | null
    validTo?: string | null
    linhas: Array<{ key: string; value_json: unknown }>
  },
): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `insert into precificacao.parameter_sets (code, titulo, version, status, valid_from, valid_to)
     values ($1, $2, $3, 'rascunho', $4, $5) returning id`,
    [s.code, `teste ${s.code}`, s.version, s.validFrom ?? null, s.validTo ?? null],
  )
  const id = rows[0].id
  for (const [i, l] of s.linhas.entries()) {
    await db.query(
      'insert into precificacao.parameter_values (parameter_set_id, key, ordem, value_json) values ($1, $2, $3, $4::jsonb)',
      [id, l.key, i, JSON.stringify(l.value_json)],
    )
  }
  await db.query("update precificacao.parameter_sets set status = 'publicado', published_at = now() where id = $1", [id])
  return id
}

// ── Fábricas de dados ─────────────────────────────────────────────────────────────────────────────
export const HASH_FALSO = 'scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA$AAAA'

export async function criarUsuario(
  db: Db, dados: Partial<{ email: string; nome: string; papel: 'admin' | 'usuario'; ativo: boolean; senha_hash: string }> = {},
): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `insert into precificacao.usuarios (email, nome, papel, senha_hash, ativo, deve_trocar_senha)
     values ($1, $2, $3, $4, $5, false) returning id`,
    [dados.email ?? `u${Math.random().toString(36).slice(2, 8)}@teste.com.br`, dados.nome ?? 'Usuária Teste',
      dados.papel ?? 'usuario', dados.senha_hash ?? HASH_FALSO, dados.ativo ?? true],
  )
  return rows[0].id
}

export async function criarEmpresa(
  db: Db, dados: Partial<{ razao_social: string; cnpj: string; regime_tributario: string | null; uf: string }> = {},
): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `insert into precificacao.empresas (razao_social, cnpj, regime_tributario, uf)
     values ($1, $2, $3, $4) returning id`,
    [dados.razao_social ?? 'Empresa Teste Ltda', dados.cnpj ?? '11222333000181',
      dados.regime_tributario === undefined ? 'PRESUMIDO' : dados.regime_tributario, dados.uf ?? 'SC'],
  )
  return rows[0].id
}
