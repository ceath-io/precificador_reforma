// Sessões no banco. O cookie carrega um token aleatório de 32 bytes; o banco guarda só o SHA-256 dele —
// quem lê a tabela não consegue se passar por ninguém. Sem 'server-only' (o banco é injetado) para ser
// testável; quem chama do Next é lib/auth/index.ts.
import { createHash, randomBytes } from 'node:crypto'
import type { Db } from '@/lib/db/tipos'
import { umaLinha } from '@/lib/db/tipos'
import type { Papel } from './permissoes'

export const COOKIE_SESSAO = 'sessao'

export interface UsuarioSessao {
  id: string
  email: string
  nome: string
  papel: Papel
  deve_trocar_senha: boolean
  sessao_id: string
}

export function horasDeSessao(): number {
  const h = Number(process.env.SESSAO_HORAS ?? 12)
  return Number.isFinite(h) && h > 0 && h <= 24 * 30 ? h : 12
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

export async function criarSessao(
  db: Db, usuarioId: string, meta: { ip?: string | null; userAgent?: string | null } = {},
): Promise<{ token: string; expiraEm: Date }> {
  const token = randomBytes(32).toString('base64url')
  const expiraEm = new Date(Date.now() + horasDeSessao() * 3600_000)
  await db.query(
    `insert into precificacao.sessoes (usuario_id, token_hash, expira_em, ip, user_agent)
     values ($1, $2, $3, $4, $5)`,
    [usuarioId, hashToken(token), expiraEm.toISOString(), meta.ip ?? null, (meta.userAgent ?? '').slice(0, 300) || null],
  )
  return { token, expiraEm }
}

/** Sessão válida = existe, não expirou, não foi revogada E o usuário está ativo. */
export async function usuarioDaSessao(db: Db, token: string | undefined | null): Promise<UsuarioSessao | null> {
  if (!token || token.length < 20 || token.length > 200) return null
  return umaLinha<UsuarioSessao>(
    db,
    `select u.id, u.email, u.nome, u.papel, u.deve_trocar_senha, s.id as sessao_id
       from precificacao.sessoes s
       join precificacao.usuarios u on u.id = s.usuario_id
      where s.token_hash = $1
        and s.revogada_em is null
        and s.expira_em > now()
        and u.ativo`,
    [hashToken(token)],
  )
}

export async function revogarSessao(db: Db, token: string): Promise<void> {
  await db.query(
    'update precificacao.sessoes set revogada_em = now() where token_hash = $1 and revogada_em is null',
    [hashToken(token)],
  )
}

/** Derruba TODAS as sessões do usuário (troca/redefinição de senha, inativação). */
export async function revogarSessoesDoUsuario(db: Db, usuarioId: string, excetoSessaoId?: string): Promise<void> {
  await db.query(
    `update precificacao.sessoes set revogada_em = now()
      where usuario_id = $1 and revogada_em is null and ($2::uuid is null or id <> $2::uuid)`,
    [usuarioId, excetoSessaoId ?? null],
  )
}

// ── Força bruta: N falhas por e-mail em JANELA minutos bloqueiam novas tentativas ──────────────────
export const MAX_FALHAS = 5
export const JANELA_MINUTOS = 15

export async function loginBloqueado(db: Db, email: string): Promise<boolean> {
  const linha = await umaLinha<{ falhas: string }>(
    db,
    `select count(*)::text as falhas from precificacao.login_tentativas
      where email = $1 and not sucesso and ocorreu_em > now() - make_interval(mins => $2)
        and ocorreu_em > coalesce((select max(ocorreu_em) from precificacao.login_tentativas
                                    where email = $1 and sucesso), '-infinity')`,
    [email, JANELA_MINUTOS],
  )
  return Number(linha?.falhas ?? 0) >= MAX_FALHAS
}

export async function registrarTentativa(db: Db, email: string, sucesso: boolean, ip?: string | null): Promise<void> {
  await db.query(
    'insert into precificacao.login_tentativas (email, ip, sucesso) values ($1, $2, $3)',
    [email, ip ?? null, sucesso],
  )
}
