/**
 * Travas de segurança verificadas no CÓDIGO (no espírito dos testes de segurança do sistema de origem):
 *   · toda server action e rota exige sessão/permissão no SERVIDOR antes de qualquer coisa;
 *   · o banco nunca é importado por componente de cliente (nada de conexão no bundle do navegador);
 *   · nenhum segredo literal no repositório;
 *   · o .env nunca é versionado.
 */
import fs from 'node:fs'
import path from 'node:path'

const RAIZ = path.join(__dirname, '../..')
const IGNORAR = /node_modules|\.next|_origem|__tests__|\.git[\\/]/

function arquivos(dir: string, filtro: RegExp): string[] {
  const out: string[] = []
  for (const nome of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, nome.name)
    if (IGNORAR.test(p)) continue
    if (nome.isDirectory()) out.push(...arquivos(p, filtro))
    else if (filtro.test(nome.name)) out.push(p)
  }
  return out
}
const ler = (p: string) => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n')
const rel = (p: string) => path.relative(RAIZ, p).split(path.sep).join('/')

const codigo = [...arquivos(path.join(RAIZ, 'app'), /\.(ts|tsx)$/), ...arquivos(path.join(RAIZ, 'lib'), /\.(ts|tsx)$/), ...arquivos(path.join(RAIZ, 'components'), /\.(ts|tsx)$/)]

describe('server actions exigem autorização no servidor', () => {
  const actions = codigo.filter((p) => /^'use server'/.test(ler(p).trimStart()))

  it('existem actions para conferir', () => {
    expect(actions.length).toBeGreaterThanOrEqual(5)
  })

  it.each(actions.map((p) => [rel(p)]))('%s: toda função exportada checa a sessão ANTES de agir', (arquivo) => {
    const src = ler(path.join(RAIZ, arquivo))
    const funcoes = [...src.matchAll(/export async function (\w+)\([\s\S]*?\n\}/g)]
    expect(funcoes.length).toBeGreaterThan(0)
    for (const [corpo, nome] of funcoes) {
      // login (entrar) e sair são as únicas que rodam sem sessão válida — por definição.
      if (nome === 'entrar' || nome === 'sair') continue
      const guard = corpo.search(/requirePermission\(|getUsuario\(/)
      const primeiraEscrita = corpo.search(/getDb\(\)|\.transacao\(|criarDeps\w*\(|processarUpload\w*\(/)
      expect({ nome, temGuard: guard >= 0 }).toEqual({ nome, temGuard: true })
      if (primeiraEscrita >= 0) expect({ nome, guardAntes: guard < primeiraEscrita }).toEqual({ nome, guardAntes: true })
    }
  })

  it('a rota de export exige permissão', () => {
    const src = ler(path.join(RAIZ, 'app/(app)/precificacao/[casoId]/export/route.ts'))
    expect(src).toMatch(/requirePermission\('precificacao:read'\)/)
  })
})

describe('o banco nunca vai para o navegador', () => {
  const clientes = codigo.filter((p) => /^'use client'/.test(ler(p).trimStart()))
  it.each(clientes.map((p) => [rel(p)]))('%s não importa lib/db, pg, auth do servidor nem as queries', (arquivo) => {
    const src = ler(path.join(RAIZ, arquivo))
    expect(src).not.toMatch(/from '@\/lib\/db/)
    expect(src).not.toMatch(/from 'pg'/)
    expect(src).not.toMatch(/from '@\/lib\/auth'/)
    expect(src).not.toMatch(/_lib\/queries'/)
  })

  it("lib/db/server.ts e as queries são 'server-only'", () => {
    expect(ler(path.join(RAIZ, 'lib/db/server.ts'))).toMatch(/^import 'server-only'/)
    expect(ler(path.join(RAIZ, 'app/(app)/precificacao/_lib/queries.ts'))).toMatch(/^import 'server-only'/)
    expect(ler(path.join(RAIZ, 'lib/auth/index.ts'))).toMatch(/^import 'server-only'/)
  })
})

describe('sem segredos no repositório', () => {
  const todos = arquivos(RAIZ, /\.(ts|tsx|mjs|js|json|sql|md|yml|yaml|example)$/)
    .filter((p) => !/package-lock\.json$/.test(p) && !/ativos\.generated\.ts$/.test(p))

  it('nenhuma chave/credencial com cara de produção', () => {
    const padroes = [
      /sk-[A-Za-z0-9]{20,}/, /eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/, /AKIA[0-9A-Z]{16}/,
      /postgres(?:ql)?:\/\/[^:\s]+:(?!precificacao@)[^@\s]{6,}@(?!localhost|db:)/,
    ]
    const achados = todos.flatMap((p) => padroes.filter((re) => re.test(ler(p))).map((re) => `${rel(p)} ~ ${re}`))
    expect(achados).toEqual([])
  })

  it('.env está no .gitignore (só o .env.example é versionado)', () => {
    const gi = ler(path.join(RAIZ, '.gitignore'))
    expect(gi).toMatch(/^\.env$/m)
    expect(gi).toMatch(/^!\.env\.example$/m)
  })

  it('o cookie de sessão é httpOnly e sameSite', () => {
    const src = ler(path.join(RAIZ, 'lib/auth/index.ts'))
    expect(src).toMatch(/httpOnly: true/)
    expect(src).toMatch(/sameSite: 'lax'/)
    expect(src).toMatch(/secure: process\.env\.NODE_ENV === 'production'/)
  })
})
