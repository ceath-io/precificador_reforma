/**
 * Gestão de usuários (admin): senha provisória, e-mail único, trava anti-trancamento (último admin e a
 * própria conta) e queda das sessões ao desativar/redefinir senha. Banco real (PGlite).
 */
import { autenticar } from '@/lib/auth/login'
import { usuarioDaSessao } from '@/lib/auth/sessao'
import {
  alterarUsuario, criarUsuario, ErroUsuario, gerarSenhaProvisoria, listarUsuarios, redefinirSenha,
} from '@/lib/usuarios/repositorio'
import { criarDbTeste, type DbTeste } from '../helpers/db'

let db: DbTeste
beforeAll(async () => {
  db = await criarDbTeste()
}, 60_000)
afterAll(async () => db.fechar())

describe('senha provisória', () => {
  it('14 caracteres, letras e números, sem os ambíguos (0 O 1 l I)', () => {
    for (let i = 0; i < 50; i++) {
      const s = gerarSenhaProvisoria()
      expect(s).toHaveLength(14)
      expect(s).toMatch(/[a-zA-Z]/)
      expect(s).toMatch(/\d/)
      expect(s).not.toMatch(/[0O1lI]/)
    }
  })
})

describe('usuários', () => {
  let admin: string

  it('criar devolve a senha provisória, que serve UMA vez para entrar — e obriga a troca', async () => {
    const r = await criarUsuario(db, { email: 'Admin@Teste.com.br', nome: 'Admin', papel: 'admin' }, null)
    admin = r.id
    const login = await autenticar(db, 'admin@teste.com.br', r.senhaProvisoria)
    expect(login).toMatchObject({ ok: true, deveTrocarSenha: true })
    const { rows } = await db.query<{ senha_hash: string }>('select senha_hash from precificacao.usuarios where id = $1', [r.id])
    expect(rows[0].senha_hash).not.toContain(r.senhaProvisoria)
  })

  it('e-mail repetido (sem caixa) é erro de negócio', async () => {
    await expect(criarUsuario(db, { email: 'ADMIN@teste.com.br', nome: 'X', papel: 'usuario' }, admin))
      .rejects.toMatchObject({ code: 'EMAIL_DUPLICADO' })
  })

  it('ninguém muda o próprio papel nem desativa a própria conta', async () => {
    await expect(alterarUsuario(db, admin, { papel: 'usuario' }, admin)).rejects.toMatchObject({ code: 'PROPRIA_CONTA' })
    await expect(alterarUsuario(db, admin, { ativo: false }, admin)).rejects.toMatchObject({ code: 'PROPRIA_CONTA' })
  })

  it('o último administrador ativo não pode ser rebaixado nem desativado', async () => {
    const outro = await criarUsuario(db, { email: 'op@teste.com.br', nome: 'Operador', papel: 'usuario' }, admin)
    // o "outro" vira admin, rebaixa... o primeiro? Só se sobrar alguém: aqui sobra (ele mesmo).
    await alterarUsuario(db, outro.id, { papel: 'admin' }, admin)
    await alterarUsuario(db, admin, { papel: 'usuario' }, outro.id)
    // agora o "outro" é o ÚNICO admin: ninguém o rebaixa
    await expect(alterarUsuario(db, outro.id, { papel: 'usuario' }, admin)).rejects.toBeInstanceOf(ErroUsuario)
    await expect(alterarUsuario(db, outro.id, { ativo: false }, admin)).rejects.toMatchObject({ code: 'ULTIMO_ADMIN' })
    // devolve o papel original para os próximos testes
    await alterarUsuario(db, admin, { papel: 'admin' }, outro.id)
  })

  it('desativar derruba as sessões abertas', async () => {
    const u = await criarUsuario(db, { email: 'sai@teste.com.br', nome: 'Sai', papel: 'usuario' }, admin, 'Senha12345')
    const login = await autenticar(db, 'sai@teste.com.br', 'Senha12345')
    if (!login.ok) throw new Error('login deveria passar')
    await alterarUsuario(db, u.id, { ativo: false }, admin)
    const { rows } = await db.query<{ n: string }>(
      'select count(*)::text as n from precificacao.sessoes where usuario_id = $1 and revogada_em is null', [u.id],
    )
    expect(rows[0].n).toBe('0')
    expect(await usuarioDaSessao(db, login.token)).toBeNull()
  })

  it('redefinir senha: a antiga para de valer, sessões caem e a troca volta a ser obrigatória', async () => {
    const u = await criarUsuario(db, { email: 'esq@teste.com.br', nome: 'Esqueceu', papel: 'usuario' }, admin, 'Antiga12345')
    const antes = await autenticar(db, 'esq@teste.com.br', 'Antiga12345')
    if (!antes.ok) throw new Error('login deveria passar')
    const nova = await redefinirSenha(db, u.id, admin)
    expect(await usuarioDaSessao(db, antes.token)).toBeNull()
    expect(await autenticar(db, 'esq@teste.com.br', 'Antiga12345')).toEqual({ ok: false, motivo: 'credenciais' })
    expect(await autenticar(db, 'esq@teste.com.br', nova)).toMatchObject({ ok: true, deveTrocarSenha: true })
  })

  it('a lista traz ativos primeiro e nunca expõe o hash', async () => {
    const lista = await listarUsuarios(db)
    expect(lista.length).toBeGreaterThan(2)
    expect(lista.every((u) => !('senha_hash' in u))).toBe(true)
    const iInativo = lista.findIndex((u) => !u.ativo)
    expect(lista.slice(0, iInativo).every((u) => u.ativo)).toBe(true)
  })

  it('toda mudança vai para a trilha', async () => {
    const { rows } = await db.query<{ action: string }>(
      "select distinct action from precificacao.audit_log where entity_type = 'usuario' order by action",
    )
    expect(rows.map((r) => r.action)).toEqual(
      expect.arrayContaining(['usuario_criado', 'usuario_alterado', 'senha_redefinida']),
    )
  })
})
