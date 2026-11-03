/**
 * "Onde abro um cálculo que já fiz?" — feedback do primeiro uso (03-nov-2026).
 *
 * A página da empresa passou a listar os casos DELA. Isto prova, contra um Postgres de verdade (PGlite
 * com todas as migrations), que o filtro por empresa da `listarCasos` devolve só os casos daquela empresa
 * e que, sem filtro, a lista geral continua trazendo todos — os mais recentes primeiro.
 */
import fs from 'node:fs'
import path from 'node:path'
import { criarDbTeste, criarEmpresa, type DbTeste } from '../helpers/db'

let dbAtual: DbTeste
jest.mock('@/lib/db/server', () => ({ getDb: () => dbAtual }))
import { listarCasos } from '@/app/(app)/precificacao/_lib/queries'

async function criarCaso(empresaId: string, nome: string, updatedAt: string): Promise<string> {
  // o trigger de updated_at é só BEFORE UPDATE: no insert a data entra como veio (ordem conhecida)
  const { rows } = await dbAtual.query<{ id: string }>(
    `insert into precificacao.precificacao_casos (empresa_id, regime_vendedor, nome, updated_at)
     values ($1, 'PRESUMIDO', $2, $3) returning id`,
    [empresaId, nome, updatedAt],
  )
  return rows[0].id
}

describe('listarCasos — lista geral e casos de UMA empresa', () => {
  let empresaA: string
  let empresaB: string

  beforeAll(async () => {
    dbAtual = await criarDbTeste({ catalogo: 'vazio' })
    empresaA = await criarEmpresa(dbAtual, { razao_social: 'Empresa A', cnpj: '11222333000181' })
    empresaB = await criarEmpresa(dbAtual, { razao_social: 'Empresa B', cnpj: '12ABC34501DE35' })
    await criarCaso(empresaA, 'Produto A1', '2026-10-01T12:00:00Z')
    await criarCaso(empresaB, 'Produto B1', '2026-10-02T12:00:00Z')
    await criarCaso(empresaA, 'Produto A2', '2026-10-03T12:00:00Z')
  })
  afterAll(async () => {
    await dbAtual?.fechar()
  })

  it('sem filtro: todos os casos, o mais recente primeiro', async () => {
    const casos = await listarCasos()
    expect(casos.map((c) => c.nome)).toEqual(['Produto A2', 'Produto B1', 'Produto A1'])
  })

  it('com empresaId: só os casos daquela empresa, com a empresa resolvida', async () => {
    const casos = await listarCasos({ empresaId: empresaA })
    expect(casos.map((c) => c.nome)).toEqual(['Produto A2', 'Produto A1'])
    expect(casos.every((c) => c.empresa?.nome_empresa === 'Empresa A')).toBe(true)
  })

  it('empresa sem casos: lista vazia (e não a lista de todo mundo)', async () => {
    const vazia = await criarEmpresa(dbAtual, { razao_social: 'Empresa C', cnpj: '33444555000181' })
    expect(await listarCasos({ empresaId: vazia })).toEqual([])
  })

  it('o filtro é parâmetro do SQL, nunca texto colado na consulta', () => {
    const code = fs.readFileSync(path.join(process.cwd(), 'app/(app)/precificacao/_lib/queries.ts'), 'utf-8')
    expect(code).toMatch(/empresa_id = \$1::uuid/)
    expect(code).not.toMatch(/empresa_id = '\$\{/)
  })
})

describe('página da empresa — casos só para quem pode ler precificação', () => {
  const pagina = () => fs.readFileSync(path.join(process.cwd(), 'app/(app)/empresas/[id]/page.tsx'), 'utf-8')

  it('consulta os casos só depois de conferir precificacao:read', () => {
    const p = pagina()
    expect(p).toMatch(/can\('precificacao:read'\)/)
    expect(p).toMatch(/podeVerCasos \? await listarCasos\(\{ empresaId: empresa\.id \}\) : \[\]/)
  })
})
