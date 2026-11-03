import 'server-only'
import { cache } from 'react'
import { cookies, headers } from 'next/headers'
import { getDb } from '@/lib/db/server'
import { papelTem, type Permissao } from './permissoes'
import { COOKIE_SESSAO, usuarioDaSessao, type UsuarioSessao } from './sessao'

export type { UsuarioSessao } from './sessao'
export type { Permissao, Papel } from './permissoes'

export class AuthError extends Error {
  constructor(public readonly status: 401 | 403, message: string) {
    super(message)
    this.name = 'AuthError'
  }
}

// cache(): várias checagens no mesmo request = uma leitura de sessão só.
const lerUsuario = cache(async (): Promise<UsuarioSessao | null> => {
  const token = (await cookies()).get(COOKIE_SESSAO)?.value
  return usuarioDaSessao(getDb(), token)
})

export async function getUsuario(): Promise<UsuarioSessao | null> {
  return lerUsuario()
}

/** Guard de servidor: sem sessão → 401; papel sem a permissão → 403. Devolve o usuário (o "ator"). */
export async function requirePermission(permissao: Permissao): Promise<UsuarioSessao> {
  const usuario = await lerUsuario()
  if (!usuario) throw new AuthError(401, 'Não autenticado')
  // Senha provisória: nada além de trocar a senha (a troca usa getUsuario, não este guard).
  if (usuario.deve_trocar_senha) throw new AuthError(403, 'Troque a senha provisória antes de continuar')
  if (!papelTem(usuario.papel, permissao)) throw new AuthError(403, `Permissão negada: ${permissao}`)
  return usuario
}

/** Booleano para a interface — nunca a única barreira. */
export async function can(permissao: Permissao): Promise<boolean> {
  const usuario = await lerUsuario()
  return !!usuario && papelTem(usuario.papel, permissao)
}

export async function definirCookieSessao(token: string, expiraEm: Date): Promise<void> {
  ;(await cookies()).set(COOKIE_SESSAO, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production' && process.env.COOKIE_INSEGURO !== '1',
    path: '/',
    expires: expiraEm,
  })
}

export async function apagarCookieSessao(): Promise<void> {
  ;(await cookies()).delete(COOKIE_SESSAO)
}

export async function lerTokenSessao(): Promise<string | undefined> {
  return (await cookies()).get(COOKIE_SESSAO)?.value
}

/** IP e user-agent do request (para a trilha e o bloqueio por força bruta). */
export async function metaDoRequest(): Promise<{ ip: string | null; userAgent: string | null }> {
  const h = await headers()
  const ip = h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip') || null
  return { ip, userAgent: h.get('user-agent') }
}
