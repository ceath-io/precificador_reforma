/**
 * Cadastro de empresas do módulo: CNPJ (numérico e ALFANUMÉRICO — IN RFB 2.229/2024), validação da borda e
 * o repositório contra o banco real (PGlite): unicidade, trilha, inativação, busca.
 */
import { cnpjValido } from '@/lib/empresas/cnpj'
import {
  atualizarEmpresa, criarEmpresa, definirEmpresaAtiva, ErroEmpresa, listarEmpresas, obterEmpresa,
} from '@/lib/empresas/repositorio'
import { empresaSchema } from '@/lib/empresas/validacao'
import { criarDbTeste, criarUsuario, type DbTeste } from '../helpers/db'

describe('CNPJ', () => {
  it.each([
    ['11.222.333/0001-81', true],
    ['11222333000181', true],
    ['33.444.555/0001-81', true],
    // exemplo oficial da Receita para o CNPJ alfanumérico
    ['12.ABC.345/01DE-35', true],
    ['12abc34501de35', true],
    ['11.222.333/0001-82', false],
    ['12.ABC.345/01DE-36', false],
    ['00000000000000', false],
    ['11111111111111', false],
    ['1122233300018', false],
    ['12ABC34501DEXX', false],
  ])('%s → %s', (cnpj, valido) => {
    expect(cnpjValido(cnpj)).toBe(valido)
  })
})

describe('schema da empresa (borda zod)', () => {
  const base = {
    razao_social: 'Empresa X Ltda', nome_fantasia: '', cnpj: '12.abc.345/01de-35', regime_tributario: 'REAL',
    uf: 'rs', municipio: '', municipio_ibge: '4314902', inscricao_estadual: '', observacoes: '',
  }
  it('normaliza CNPJ (maiúsculo, sem máscara), UF e vazios → null', () => {
    const r = empresaSchema.parse(base)
    expect(r.cnpj).toBe('12ABC34501DE35')
    expect(r.uf).toBe('RS')
    expect(r.nome_fantasia).toBeNull()
    expect(r.municipio).toBeNull()
  })
  it('recusa CNPJ com DV errado, UF inexistente e IBGE fora de 7 dígitos', () => {
    expect(empresaSchema.safeParse({ ...base, cnpj: '11.222.333/0001-82' }).success).toBe(false)
    expect(empresaSchema.safeParse({ ...base, uf: 'XX' }).success).toBe(false)
    expect(empresaSchema.safeParse({ ...base, municipio_ibge: '123' }).success).toBe(false)
  })
  it('regime vazio = não informado (null), regime fora do enum é recusado', () => {
    expect(empresaSchema.parse({ ...base, regime_tributario: '' }).regime_tributario).toBeNull()
    expect(empresaSchema.safeParse({ ...base, regime_tributario: 'MEI' }).success).toBe(false)
  })
})

describe('repositório de empresas (banco real)', () => {
  let db: DbTeste
  let ator: string
  beforeAll(async () => {
    db = await criarDbTeste()
    ator = await criarUsuario(db)
  }, 60_000)
  afterAll(async () => db.fechar())

  const dados = (over: Partial<ReturnType<typeof empresaSchema.parse>> = {}) =>
    empresaSchema.parse({
      razao_social: 'Alfa Comércio Ltda', nome_fantasia: 'Alfa', cnpj: '11222333000181', regime_tributario: 'SIMPLES',
      uf: 'SC', municipio: 'Chapecó', municipio_ibge: '4204202', inscricao_estadual: '', observacoes: '', ...over,
    })

  it('cria, lê e registra na trilha', async () => {
    const e = await criarEmpresa(db, dados(), ator)
    expect(e.cnpj).toBe('11222333000181')
    expect((await obterEmpresa(db, e.id))?.razao_social).toBe('Alfa Comércio Ltda')
    const { rows } = await db.query("select action from precificacao.audit_log where entity_id = $1", [e.id])
    expect(rows.map((r) => r.action)).toEqual(['empresa_criada'])
  })

  it('CNPJ repetido vira erro de negócio (não 500)', async () => {
    await expect(criarEmpresa(db, dados({ razao_social: 'Outra' }), ator)).rejects.toMatchObject({ code: 'CNPJ_DUPLICADO' })
    await expect(criarEmpresa(db, dados({ razao_social: 'Outra' }), ator)).rejects.toBeInstanceOf(ErroEmpresa)
  })

  it('o banco recusa CNPJ fora do formato mesmo sem passar pela tela', async () => {
    await expect(
      db.query("insert into precificacao.empresas (razao_social, cnpj) values ('X', '11.222.333/0001-81')"),
    ).rejects.toThrow(/empresas_cnpj_formato_ck/)
  })

  it('edição guarda o antes e o depois', async () => {
    const e = await criarEmpresa(db, dados({ cnpj: '33444555000181', razao_social: 'Beta Ltda' }), ator)
    await atualizarEmpresa(db, e.id, dados({ cnpj: '33444555000181', razao_social: 'Beta Indústria Ltda', regime_tributario: 'PRESUMIDO' }), ator)
    const { rows } = await db.query<{ before_json: { razao_social: string }; after_json: { razao_social: string } }>(
      "select before_json, after_json from precificacao.audit_log where entity_id = $1 and action = 'empresa_editada'", [e.id],
    )
    expect(rows[0].before_json.razao_social).toBe('Beta Ltda')
    expect(rows[0].after_json.razao_social).toBe('Beta Indústria Ltda')
  })

  it('inativar tira da lista de ativas, e reativar devolve', async () => {
    const e = await criarEmpresa(db, dados({ cnpj: '12ABC34501DE35', razao_social: 'Gama Serviços' }), ator)
    await definirEmpresaAtiva(db, e.id, false, ator)
    expect((await listarEmpresas(db)).map((x) => x.id)).not.toContain(e.id)
    expect((await listarEmpresas(db, { situacao: 'inativas' })).map((x) => x.id)).toContain(e.id)
    await definirEmpresaAtiva(db, e.id, true, ator)
    expect((await listarEmpresas(db)).map((x) => x.id)).toContain(e.id)
  })

  it('busca por nome (sem caixa) e por começo de CNPJ — inclusive alfanumérico', async () => {
    expect((await listarEmpresas(db, { busca: 'gama' })).map((x) => x.razao_social)).toEqual(['Gama Serviços'])
    expect((await listarEmpresas(db, { busca: '12.ABC' })).map((x) => x.razao_social)).toEqual(['Gama Serviços'])
    expect((await listarEmpresas(db, { busca: '334.445' })).map((x) => x.razao_social)).toEqual(['Beta Indústria Ltda'])
  })

  it('empresa com caso não pode ser apagada (FK) — inativar é o caminho', async () => {
    const e = await criarEmpresa(db, dados({ cnpj: '55666777000181', razao_social: 'Delta Ltda' }), ator)
    const r = await db.query<{ r: { ok: boolean } }>(
      "select precificacao.salvar_caso(null, $1::jsonb, $2::jsonb, $3) as r",
      [JSON.stringify({ empresa_id: e.id, nome: 'Produto', regime_vendedor: 'PRESUMIDO', naturezas: ['revenda'] }),
        JSON.stringify([{ descricao: 'Mercadoria', tipo: 'mercadoria_revenda', valor_bruto: '10.00' }]), ator],
    )
    expect(r.rows[0].r.ok).toBe(true)
    expect((await listarEmpresas(db, { busca: 'Delta' }))[0].casos).toBe(1)
    await expect(db.query('delete from precificacao.empresas where id = $1', [e.id])).rejects.toThrow(/foreign key/)
  })
})
