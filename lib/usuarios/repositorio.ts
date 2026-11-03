// Gestão de usuários (só administrador — a action exige 'usuarios:admin'). Banco por parâmetro.
//
// Senha: o administrador NÃO escolhe a senha de ninguém. O sistema gera uma PROVISÓRIA, mostrada uma única
// vez para ser repassada, e o usuário é obrigado a trocá-la no primeiro acesso (deve_trocar_senha).
// Trava anti-trancamento: a instalação nunca fica sem pelo menos um administrador ativo.
import { randomInt } from 'node:crypto'
import { auditar } from '@/lib/auditoria'
import { hashSenha } from '@/lib/auth/senha'
import { revogarSessoesDoUsuario } from '@/lib/auth/sessao'
import type { Papel } from '@/lib/auth/permissoes'
import type { Db, DbTransacional } from '@/lib/db/tipos'
import { umaLinha } from '@/lib/db/tipos'

export interface UsuarioListado {
  id: string
  email: string
  nome: string
  papel: Papel
  ativo: boolean
  deve_trocar_senha: boolean
  ultimo_login_em: string | null
  created_at: string
}

export class ErroUsuario extends Error {
  constructor(
    public readonly code: 'EMAIL_DUPLICADO' | 'NAO_ENCONTRADO' | 'ULTIMO_ADMIN' | 'PROPRIA_CONTA',
    message: string,
  ) {
    super(message)
    this.name = 'ErroUsuario'
  }
}

// Sem caracteres ambíguos (0/O, 1/l/I) — a senha provisória é ditada/copiada por gente.
const ALFABETO = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export function gerarSenhaProvisoria(tamanho = 14): string {
  let s = ''
  while (!(/[a-zA-Z]/.test(s) && /\d/.test(s)) || s.length !== tamanho) {
    s = Array.from({ length: tamanho }, () => ALFABETO[randomInt(ALFABETO.length)]).join('')
  }
  return s
}

export async function listarUsuarios(db: Db): Promise<UsuarioListado[]> {
  const { rows } = await db.query<UsuarioListado>(
    `select id, email, nome, papel, ativo, deve_trocar_senha, ultimo_login_em, created_at
       from precificacao.usuarios order by ativo desc, lower(nome)`,
  )
  return rows
}

export async function contarUsuarios(db: Db): Promise<number> {
  const r = await umaLinha<{ n: string }>(db, 'select count(*)::text as n from precificacao.usuarios')
  return Number(r?.n ?? 0)
}

export async function criarUsuario(
  db: DbTransacional,
  d: { email: string; nome: string; papel: Papel },
  ator: string | null,
  senha?: string,
): Promise<{ id: string; senhaProvisoria: string }> {
  const senhaProvisoria = senha ?? gerarSenhaProvisoria()
  const hash = await hashSenha(senhaProvisoria)
  try {
    return await db.transacao(async (tx) => {
      const r = (await umaLinha<{ id: string }>(
        tx,
        `insert into precificacao.usuarios (email, nome, papel, senha_hash, deve_trocar_senha)
         values ($1, $2, $3, $4, $5) returning id`,
        [d.email.trim().toLowerCase(), d.nome.trim(), d.papel, hash, senha === undefined],
      ))!
      await auditar(tx, { ator, acao: 'usuario_criado', entidade: 'usuario', entidadeId: r.id, depois: { email: d.email, papel: d.papel } })
      return { id: r.id, senhaProvisoria }
    })
  } catch (e) {
    if ((e as { code?: string }).code === '23505') {
      throw new ErroUsuario('EMAIL_DUPLICADO', 'Já existe um usuário com este e-mail.')
    }
    throw e
  }
}

async function garantirOutroAdmin(tx: Db, usuarioId: string): Promise<void> {
  const r = await umaLinha<{ n: string }>(
    tx,
    "select count(*)::text as n from precificacao.usuarios where papel = 'admin' and ativo and id <> $1",
    [usuarioId],
  )
  if (Number(r?.n ?? 0) === 0) {
    throw new ErroUsuario('ULTIMO_ADMIN', 'Este é o último administrador ativo — promova outra pessoa antes.')
  }
}

export async function alterarUsuario(
  db: DbTransacional, usuarioId: string, mudanca: { papel?: Papel; ativo?: boolean }, ator: string,
): Promise<void> {
  if (usuarioId === ator) {
    throw new ErroUsuario('PROPRIA_CONTA', 'Você não pode mudar o próprio papel nem desativar a própria conta.')
  }
  await db.transacao(async (tx) => {
    // Serializa mudanças de papel/situação: duas abas rebaixando os dois últimos admins ao mesmo tempo
    // não podem passar as duas pela checagem.
    await tx.query("select pg_advisory_xact_lock(hashtext('precificacao.usuarios.admins'))")
    const antes = await umaLinha<{ papel: Papel; ativo: boolean }>(
      tx, 'select papel, ativo from precificacao.usuarios where id = $1 for update', [usuarioId],
    )
    if (!antes) throw new ErroUsuario('NAO_ENCONTRADO', 'Usuário não encontrado.')
    const papel = mudanca.papel ?? antes.papel
    const ativo = mudanca.ativo ?? antes.ativo
    if (antes.papel === 'admin' && antes.ativo && (papel !== 'admin' || !ativo)) await garantirOutroAdmin(tx, usuarioId)
    await tx.query('update precificacao.usuarios set papel = $1, ativo = $2 where id = $3', [papel, ativo, usuarioId])
    if (!ativo) await revogarSessoesDoUsuario(tx, usuarioId)
    await auditar(tx, { ator, acao: 'usuario_alterado', entidade: 'usuario', entidadeId: usuarioId, antes, depois: { papel, ativo } })
  })
}

export async function redefinirSenha(db: DbTransacional, usuarioId: string, ator: string): Promise<string> {
  const senhaProvisoria = gerarSenhaProvisoria()
  const hash = await hashSenha(senhaProvisoria)
  await db.transacao(async (tx) => {
    const r = await umaLinha<{ id: string }>(
      tx,
      'update precificacao.usuarios set senha_hash = $1, deve_trocar_senha = true where id = $2 returning id',
      [hash, usuarioId],
    )
    if (!r) throw new ErroUsuario('NAO_ENCONTRADO', 'Usuário não encontrado.')
    await revogarSessoesDoUsuario(tx, usuarioId)
    await auditar(tx, { ator, acao: 'senha_redefinida', entidade: 'usuario', entidadeId: usuarioId })
  })
  return senhaProvisoria
}
