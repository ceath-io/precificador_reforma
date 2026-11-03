// npm run db:migrate — aplica as migrations pendentes de db/migrations no banco de DATABASE_URL.
import { aplicarMigrations } from '../lib/db/migrar'
import { criarPool, dbDoPool } from '../lib/db/pg'

async function main() {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL não configurada (copie o .env.example para .env).')
  const pool = criarPool(url)
  try {
    const { aplicadas } = await aplicarMigrations(dbDoPool(pool), { log: (m) => console.log(m) })
    console.log(aplicadas.length ? `\n${aplicadas.length} migration(s) aplicada(s).` : 'Banco já está atualizado.')
  } finally {
    await pool.end()
  }
}

main().catch((e) => {
  console.error('✖ Falha nas migrations:', (e as Error).message)
  process.exit(1)
})
