// npm run usuario:criar -- --email maria@escritorio.com.br --nome "Maria Silva" [--admin]
//
// Cria um usuário com SENHA PROVISÓRIA (impressa uma vez; troca obrigatória no primeiro acesso).
// É o caminho para o PRIMEIRO administrador de uma instalação nova — depois disso, use a tela Usuários.
import { criarPool, dbDoPool } from '../lib/db/pg'
import { criarUsuario, ErroUsuario } from '../lib/usuarios/repositorio'

function arg(nome: string): string | undefined {
  const i = process.argv.indexOf(`--${nome}`)
  return i >= 0 ? process.argv[i + 1] : undefined
}

async function main() {
  const email = arg('email')
  const nome = arg('nome')
  const papel = process.argv.includes('--admin') ? 'admin' : 'usuario'
  if (!email || !nome) {
    console.error('Uso: npm run usuario:criar -- --email <email> --nome "<nome completo>" [--admin]')
    process.exit(2)
  }
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL não configurada (copie o .env.example para .env).')
  const pool = criarPool(url)
  try {
    const { senhaProvisoria } = await criarUsuario(dbDoPool(pool), { email, nome, papel }, null)
    console.log(`\n✔ ${papel === 'admin' ? 'Administrador' : 'Usuário'} criado: ${email.toLowerCase()}`)
    console.log(`  Senha provisória: ${senhaProvisoria}`)
    console.log('  (troca obrigatória no primeiro acesso — esta senha não será mostrada de novo)\n')
  } finally {
    await pool.end()
  }
}

main().catch((e) => {
  console.error('✖', e instanceof ErroUsuario ? e.message : (e as Error).message)
  process.exit(1)
})
