// Regra do login, sem Next (testável com o banco de teste). A action de app/login só cuida de cookie e
// redirecionamento.
import { auditar } from '@/lib/auditoria'
import type { Db } from '@/lib/db/tipos'
import { umaLinha } from '@/lib/db/tipos'
import { hashParaComparacaoFantasma, verificarSenha } from './senha'
import { criarSessao, loginBloqueado, registrarTentativa } from './sessao'

export type ResultadoLogin =
  | { ok: true; token: string; expiraEm: Date; deveTrocarSenha: boolean }
  | { ok: false; motivo: 'credenciais' | 'bloqueado' | 'inativo' }

export const MSG_LOGIN: Readonly<Record<'credenciais' | 'bloqueado' | 'inativo', string>> = {
  // Mesma mensagem para e-mail inexistente e senha errada: a tela não revela quem tem conta.
  credenciais: 'E-mail ou senha incorretos.',
  bloqueado: 'Muitas tentativas sem sucesso. Aguarde 15 minutos e tente de novo.',
  inativo: 'Este acesso está desativado. Fale com o administrador.',
}

export function normalizarEmail(email: string): string {
  return email.trim().toLowerCase()
}

export async function autenticar(
  db: Db, emailBruto: string, senha: string, meta: { ip?: string | null; userAgent?: string | null } = {},
): Promise<ResultadoLogin> {
  const email = normalizarEmail(emailBruto)
  if (await loginBloqueado(db, email)) return { ok: false, motivo: 'bloqueado' }

  const usuario = await umaLinha<{ id: string; senha_hash: string; ativo: boolean; deve_trocar_senha: boolean }>(
    db, 'select id, senha_hash, ativo, deve_trocar_senha from precificacao.usuarios where email = $1', [email],
  )
  // Sempre roda o scrypt — com ou sem usuário — para o tempo de resposta não denunciar o e-mail.
  const senhaOk = await verificarSenha(senha, usuario?.senha_hash ?? (await hashParaComparacaoFantasma()))

  if (!usuario || !senhaOk) {
    await registrarTentativa(db, email, false, meta.ip)
    return { ok: false, motivo: 'credenciais' }
  }
  if (!usuario.ativo) {
    await registrarTentativa(db, email, false, meta.ip)
    return { ok: false, motivo: 'inativo' }
  }

  await registrarTentativa(db, email, true, meta.ip)
  const { token, expiraEm } = await criarSessao(db, usuario.id, meta)
  await db.query('update precificacao.usuarios set ultimo_login_em = now() where id = $1', [usuario.id])
  await auditar(db, { ator: usuario.id, acao: 'login', entidade: 'usuario', entidadeId: usuario.id })
  return { ok: true, token, expiraEm, deveTrocarSenha: usuario.deve_trocar_senha }
}
