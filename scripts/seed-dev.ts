// npm run db:seed — dados de TESTE para explorar o sistema localmente. NÃO use em produção.
//
// Cria (se ainda não existirem): um administrador e um usuário com senhas conhecidas, e três empresas
// fictícias (uma por regime). CNPJs fictícios mas com dígito verificador válido.
import { criarPool, dbDoPool } from '../lib/db/pg'
import { umaLinha } from '../lib/db/tipos'
import { criarUsuario } from '../lib/usuarios/repositorio'

const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? 'admin@exemplo.com.br'
const ADMIN_SENHA = process.env.SEED_ADMIN_SENHA ?? 'Admin12345'
const USUARIO_EMAIL = 'contador@exemplo.com.br'
const USUARIO_SENHA = 'Contador12345'

const EMPRESAS = [
  { razao_social: 'Comercial Exemplo Ltda', nome_fantasia: 'Loja Exemplo', cnpj: '11222333000181', regime: 'SIMPLES', uf: 'SC', municipio: 'Chapecó', ibge: '4204202' },
  { razao_social: 'Indústria Modelo S.A.', nome_fantasia: null, cnpj: '33444555000181', regime: 'PRESUMIDO', uf: 'RS', municipio: 'Porto Alegre', ibge: '4314902' },
  { razao_social: 'Serviços Demonstração Ltda', nome_fantasia: 'Demo Serviços', cnpj: '12ABC34501DE35', regime: 'REAL', uf: 'SP', municipio: 'São Paulo', ibge: '3550308' },
]

async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('Seed de desenvolvimento não roda com NODE_ENV=production.')
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL não configurada (copie o .env.example para .env).')
  const pool = criarPool(url)
  const db = dbDoPool(pool)
  try {
    let adminId = (await umaLinha<{ id: string }>(db, 'select id from precificacao.usuarios where email = $1', [ADMIN_EMAIL]))?.id
    if (!adminId) {
      adminId = (await criarUsuario(db, { email: ADMIN_EMAIL, nome: 'Administradora Exemplo', papel: 'admin' }, null, ADMIN_SENHA)).id
      console.log(`✔ admin: ${ADMIN_EMAIL} / ${ADMIN_SENHA}`)
    } else console.log(`• admin já existe: ${ADMIN_EMAIL}`)

    if (!(await umaLinha(db, 'select 1 from precificacao.usuarios where email = $1', [USUARIO_EMAIL]))) {
      await criarUsuario(db, { email: USUARIO_EMAIL, nome: 'Contador Exemplo', papel: 'usuario' }, adminId, USUARIO_SENHA)
      console.log(`✔ usuário: ${USUARIO_EMAIL} / ${USUARIO_SENHA}`)
    } else console.log(`• usuário já existe: ${USUARIO_EMAIL}`)

    for (const e of EMPRESAS) {
      const r = await db.query(
        `insert into precificacao.empresas (razao_social, nome_fantasia, cnpj, regime_tributario, uf, municipio, municipio_ibge, created_by, updated_by)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $8) on conflict (cnpj) do nothing returning id`,
        [e.razao_social, e.nome_fantasia, e.cnpj, e.regime, e.uf, e.municipio, e.ibge, adminId],
      )
      console.log(r.rows.length ? `✔ empresa: ${e.razao_social}` : `• empresa já existe: ${e.razao_social}`)
    }
  } finally {
    await pool.end()
  }
}

main().catch((e) => {
  console.error('✖ Falha no seed:', (e as Error).message)
  process.exit(1)
})
