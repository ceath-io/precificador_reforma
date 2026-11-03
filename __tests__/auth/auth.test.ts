/**
 * Login próprio: hash de senha, autenticação contra o banco real (PGlite), sessão, força bruta,
 * permissões por papel e o destino pós-login (sem redirecionamento aberto).
 */
import { destinoSeguro } from '@/lib/auth/destino'
import { autenticar, MSG_LOGIN } from '@/lib/auth/login'
import { papelTem } from '@/lib/auth/permissoes'
import { hashSenha, problemaDaSenha, verificarSenha } from '@/lib/auth/senha'
import {
  hashToken, MAX_FALHAS, revogarSessao, revogarSessoesDoUsuario, usuarioDaSessao,
} from '@/lib/auth/sessao'
import { criarDbTeste, criarUsuario, type DbTeste } from '../helpers/db'

describe('senha (scrypt)', () => {
  it('hash confere com a senha certa e recusa a errada', async () => {
    const h = await hashSenha('Correta123')
    expect(h).toMatch(/^scrypt\$16384\$8\$1\$/)
    await expect(verificarSenha('Correta123', h)).resolves.toBe(true)
    await expect(verificarSenha('correta123', h)).resolves.toBe(false)
  })
  it('o mesmo texto gera hashes diferentes (salt) e o hash nunca contém a senha', async () => {
    const [a, b] = [await hashSenha('Igual12345'), await hashSenha('Igual12345')]
    expect(a).not.toBe(b)
    expect(a).not.toContain('Igual12345')
  })
  it('hash malformado = false, nunca exceção', async () => {
    await expect(verificarSenha('x', 'lixo')).resolves.toBe(false)
    await expect(verificarSenha('x', 'scrypt$1$1$1$$')).resolves.toBe(false)
  })
  it('regra de senha: 10+ caracteres, letras e números', () => {
    expect(problemaDaSenha('curta1')).toMatch(/10/)
    expect(problemaDaSenha('somenteletras')).toMatch(/letras e números/)
    expect(problemaDaSenha('1234567890')).toMatch(/letras e números/)
    expect(problemaDaSenha('Valida12345')).toBeNull()
  })
})

describe('permissões por papel (fonte única)', () => {
  it('usuário opera precificação e empresas, mas não gerencia usuários', () => {
    for (const p of ['precificacao:read', 'precificacao:edit', 'empresas:read', 'empresas:edit'] as const) {
      expect(papelTem('usuario', p)).toBe(true)
    }
    expect(papelTem('usuario', 'usuarios:admin')).toBe(false)
  })
  it('administrador tem tudo', () => {
    expect(papelTem('admin', 'usuarios:admin')).toBe(true)
    expect(papelTem('admin', 'precificacao:edit')).toBe(true)
  })
  it('papel desconhecido não tem nada (default-deny)', () => {
    expect(papelTem('visitante' as never, 'precificacao:read')).toBe(false)
  })
})

describe('destino pós-login (sem redirecionamento aberto)', () => {
  it.each([
    ['/precificacao/abc', '/precificacao/abc'],
    ['/empresas?busca=x', '/empresas?busca=x'],
    ['//evil.com', '/precificacao'],
    ['https://evil.com', '/precificacao'],
    ['/\\evil.com', '/precificacao'],
    ['/login', '/precificacao'],
    [undefined, '/precificacao'],
  ])('%s → %s', (entrada, esperado) => {
    expect(destinoSeguro(entrada)).toBe(esperado)
  })
})

describe('autenticação contra o banco', () => {
  let db: DbTeste
  beforeAll(async () => {
    db = await criarDbTeste()
  }, 60_000)
  afterAll(async () => db.fechar())

  async function usuarioComSenha(email: string, senha: string, extra: { ativo?: boolean } = {}) {
    return criarUsuario(db, { email, senha_hash: await hashSenha(senha), ...extra })
  }

  it('login certo cria sessão; o banco guarda só o HASH do token', async () => {
    const id = await usuarioComSenha('ana@teste.com.br', 'Senha12345')
    const r = await autenticar(db, '  Ana@Teste.com.br ', 'Senha12345', { ip: '10.0.0.1' })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const { rows } = await db.query<{ token_hash: string }>('select token_hash from precificacao.sessoes where usuario_id = $1', [id])
    expect(rows).toHaveLength(1)
    expect(rows[0].token_hash).toBe(hashToken(r.token))
    expect(rows[0].token_hash).not.toBe(r.token)
    const u = await usuarioDaSessao(db, r.token)
    expect(u?.id).toBe(id)
    expect(u?.email).toBe('ana@teste.com.br')
  })

  it('e-mail inexistente e senha errada dão a MESMA mensagem (não revela quem tem conta)', async () => {
    await usuarioComSenha('bia@teste.com.br', 'Senha12345')
    const a = await autenticar(db, 'bia@teste.com.br', 'errada12345')
    const b = await autenticar(db, 'ninguem@teste.com.br', 'errada12345')
    expect(a).toEqual({ ok: false, motivo: 'credenciais' })
    expect(b).toEqual({ ok: false, motivo: 'credenciais' })
    expect(MSG_LOGIN.credenciais).not.toMatch(/não existe|inexistente/i)
  })

  it(`bloqueia depois de ${MAX_FALHAS} falhas — até com a senha certa`, async () => {
    await usuarioComSenha('cid@teste.com.br', 'Senha12345')
    for (let i = 0; i < MAX_FALHAS; i++) await autenticar(db, 'cid@teste.com.br', 'errada12345')
    expect(await autenticar(db, 'cid@teste.com.br', 'Senha12345')).toEqual({ ok: false, motivo: 'bloqueado' })
  })

  it('usuário desativado não entra (e só descobre isso quem sabe a senha)', async () => {
    await usuarioComSenha('dani@teste.com.br', 'Senha12345', { ativo: false })
    expect(await autenticar(db, 'dani@teste.com.br', 'Senha12345')).toEqual({ ok: false, motivo: 'inativo' })
    expect(await autenticar(db, 'dani@teste.com.br', 'errada12345')).toEqual({ ok: false, motivo: 'credenciais' })
  })

  it('sessão revogada, expirada ou de usuário desativado não vale', async () => {
    const id = await usuarioComSenha('edu@teste.com.br', 'Senha12345')
    const r1 = await autenticar(db, 'edu@teste.com.br', 'Senha12345')
    const r2 = await autenticar(db, 'edu@teste.com.br', 'Senha12345')
    if (!r1.ok || !r2.ok) throw new Error('login deveria passar')

    await revogarSessao(db, r1.token)
    expect(await usuarioDaSessao(db, r1.token)).toBeNull()
    expect(await usuarioDaSessao(db, r2.token)).not.toBeNull()

    await db.query("update precificacao.sessoes set expira_em = now() - interval '1 minute' where token_hash = $1", [hashToken(r2.token)])
    expect(await usuarioDaSessao(db, r2.token)).toBeNull()

    const r3 = await autenticar(db, 'edu@teste.com.br', 'Senha12345')
    if (!r3.ok) throw new Error('login deveria passar')
    await db.query('update precificacao.usuarios set ativo = false where id = $1', [id])
    expect(await usuarioDaSessao(db, r3.token)).toBeNull()
  })

  it('revogar as sessões do usuário preserva só a que foi poupada', async () => {
    const id = await usuarioComSenha('fe@teste.com.br', 'Senha12345')
    const a = await autenticar(db, 'fe@teste.com.br', 'Senha12345')
    const b = await autenticar(db, 'fe@teste.com.br', 'Senha12345')
    if (!a.ok || !b.ok) throw new Error('login deveria passar')
    const atual = await usuarioDaSessao(db, a.token)
    await revogarSessoesDoUsuario(db, id, atual!.sessao_id)
    expect(await usuarioDaSessao(db, a.token)).not.toBeNull()
    expect(await usuarioDaSessao(db, b.token)).toBeNull()
  })

  it('token lixo ou ausente não consulta nada útil', async () => {
    expect(await usuarioDaSessao(db, undefined)).toBeNull()
    expect(await usuarioDaSessao(db, 'curto')).toBeNull()
    expect(await usuarioDaSessao(db, 'x'.repeat(43))).toBeNull()
  })

  it('o login vai para a trilha', async () => {
    const id = await usuarioComSenha('gil@teste.com.br', 'Senha12345')
    await autenticar(db, 'gil@teste.com.br', 'Senha12345')
    const { rows } = await db.query("select action from precificacao.audit_log where actor_profile_id = $1", [id])
    expect(rows.map((r) => r.action)).toContain('login')
  })
})
