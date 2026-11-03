// Cadastro de empresas do módulo (precificacao.empresas). Banco por PARÂMETRO (testável com PGlite);
// a autorização é de quem chama (actions com requirePermission). Toda escrita vai para a trilha.
import { auditar } from '@/lib/auditoria'
import type { Db, DbTransacional } from '@/lib/db/tipos'
import { umaLinha } from '@/lib/db/tipos'
import type { EmpresaInput, RegimeEmpresa } from './validacao'

export interface Empresa {
  id: string
  razao_social: string
  nome_fantasia: string | null
  cnpj: string
  regime_tributario: RegimeEmpresa | null
  uf: string | null
  municipio: string | null
  municipio_ibge: string | null
  inscricao_estadual: string | null
  observacoes: string | null
  ativa: boolean
  created_at: string
  updated_at: string
}

export interface EmpresaListada extends Empresa {
  casos: number
}

const COLUNAS = `id, razao_social, nome_fantasia, cnpj, regime_tributario, uf, municipio, municipio_ibge,
  inscricao_estadual, observacoes, ativa, created_at, updated_at`

export type FiltroSituacao = 'ativas' | 'inativas' | 'todas'

export async function listarEmpresas(
  db: Db, filtro: { busca?: string; situacao?: FiltroSituacao } = {},
): Promise<EmpresaListada[]> {
  const busca = (filtro.busca ?? '').trim()
  const situacao = filtro.situacao ?? 'ativas'
  const termoCnpj = busca.toUpperCase().replace(/[^0-9A-Z]/g, '')
  const { rows } = await db.query<EmpresaListada & { casos: string }>(
    `select ${COLUNAS.split(',').map((c) => `e.${c.trim()}`).join(', ')},
            (select count(*) from precificacao.precificacao_casos c where c.empresa_id = e.id)::text as casos
       from precificacao.empresas e
      where ($1 = 'todas' or ($1 = 'ativas' and e.ativa) or ($1 = 'inativas' and not e.ativa))
        and ($2 = '' or e.razao_social ilike '%' || $2 || '%' or coalesce(e.nome_fantasia, '') ilike '%' || $2 || '%'
             or ($3 <> '' and e.cnpj like $3 || '%'))
      order by lower(e.razao_social)
      limit 1000`,
    [situacao, busca, termoCnpj.length >= 3 ? termoCnpj : ''],
  )
  return rows.map((r) => ({ ...r, casos: Number(r.casos) }))
}

export async function obterEmpresa(db: Db, id: string): Promise<Empresa | null> {
  return umaLinha<Empresa>(db, `select ${COLUNAS} from precificacao.empresas where id = $1`, [id])
}

export class ErroEmpresa extends Error {
  constructor(public readonly code: 'CNPJ_DUPLICADO' | 'NAO_ENCONTRADA', message: string) {
    super(message)
    this.name = 'ErroEmpresa'
  }
}

function traduzir(e: unknown): never {
  const err = e as { code?: string; constraint?: string; message?: string }
  if (err.code === '23505' && /cnpj/i.test(`${err.constraint ?? ''} ${err.message ?? ''}`)) {
    throw new ErroEmpresa('CNPJ_DUPLICADO', 'Já existe uma empresa cadastrada com este CNPJ.')
  }
  throw e
}

const VALORES = (d: EmpresaInput) => [
  d.razao_social, d.nome_fantasia, d.cnpj, d.regime_tributario, d.uf, d.municipio, d.municipio_ibge,
  d.inscricao_estadual, d.observacoes,
]

export async function criarEmpresa(db: DbTransacional, d: EmpresaInput, ator: string): Promise<Empresa> {
  try {
    return await db.transacao(async (tx) => {
      const nova = (await umaLinha<Empresa>(
        tx,
        `insert into precificacao.empresas
           (razao_social, nome_fantasia, cnpj, regime_tributario, uf, municipio, municipio_ibge,
            inscricao_estadual, observacoes, created_by, updated_by)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $10)
         returning ${COLUNAS}`,
        [...VALORES(d), ator],
      ))!
      await auditar(tx, { ator, acao: 'empresa_criada', entidade: 'empresa', entidadeId: nova.id, depois: d })
      return nova
    })
  } catch (e) {
    traduzir(e)
  }
}

export async function atualizarEmpresa(db: DbTransacional, id: string, d: EmpresaInput, ator: string): Promise<Empresa> {
  try {
    return await db.transacao(async (tx) => {
      const antes = await umaLinha<Empresa>(tx, `select ${COLUNAS} from precificacao.empresas where id = $1 for update`, [id])
      if (!antes) throw new ErroEmpresa('NAO_ENCONTRADA', 'Empresa não encontrada.')
      const depois = (await umaLinha<Empresa>(
        tx,
        `update precificacao.empresas
            set razao_social = $1, nome_fantasia = $2, cnpj = $3, regime_tributario = $4, uf = $5,
                municipio = $6, municipio_ibge = $7, inscricao_estadual = $8, observacoes = $9, updated_by = $10
          where id = $11
          returning ${COLUNAS}`,
        [...VALORES(d), ator, id],
      ))!
      await auditar(tx, { ator, acao: 'empresa_editada', entidade: 'empresa', entidadeId: id, antes, depois: d })
      return depois
    })
  } catch (e) {
    if (e instanceof ErroEmpresa) throw e
    traduzir(e)
  }
}

/** Inativar não apaga nada: a empresa some das listas de novo caso; os casos existentes continuam. */
export async function definirEmpresaAtiva(db: DbTransacional, id: string, ativa: boolean, ator: string): Promise<void> {
  await db.transacao(async (tx) => {
    const r = await umaLinha<{ id: string }>(
      tx, 'update precificacao.empresas set ativa = $1, updated_by = $2 where id = $3 returning id', [ativa, ator, id],
    )
    if (!r) throw new ErroEmpresa('NAO_ENCONTRADA', 'Empresa não encontrada.')
    await auditar(tx, { ator, acao: ativa ? 'empresa_reativada' : 'empresa_inativada', entidade: 'empresa', entidadeId: id })
  })
}
