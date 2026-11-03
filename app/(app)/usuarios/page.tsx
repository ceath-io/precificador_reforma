import { redirect } from 'next/navigation'
import { requirePermission } from '@/lib/auth'
import { getDb } from '@/lib/db/server'
import { listarUsuarios } from '@/lib/usuarios/repositorio'
import { LinhaUsuario } from './_components/LinhaUsuario'
import { NovoUsuario } from './_components/NovoUsuario'

export const metadata = { title: 'Usuários' }

const fmtData = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo',
})

export default async function PaginaUsuarios() {
  let eu
  try {
    eu = await requirePermission('usuarios:admin')
  } catch {
    redirect('/precificacao')
  }
  const usuarios = await listarUsuarios(getDb())

  return (
    <div className="space-y-6">
      <div>
        <h1 className="titulo-pagina">Usuários</h1>
        <p className="mt-1.5 text-sm text-[var(--muted)]">
          Quem acessa o sistema. Administradores também gerenciam esta lista.
        </p>
      </div>

      <NovoUsuario />

      <div className="cartao overflow-x-auto">
        <table className="tabela min-w-[44rem]">
          <thead>
            <tr>
              <th scope="col">Pessoa</th>
              <th scope="col">Papel</th>
              <th scope="col">Situação</th>
              <th scope="col">Último acesso</th>
              <th scope="col"><span className="sr-only">Ações</span></th>
            </tr>
          </thead>
          <tbody>
            {usuarios.map((u) => (
              <LinhaUsuario
                key={u.id}
                ehVoce={u.id === eu.id}
                u={{
                  id: u.id, nome: u.nome, email: u.email, papel: u.papel, ativo: u.ativo,
                  deve_trocar_senha: u.deve_trocar_senha,
                  ultimo_login: u.ultimo_login_em ? fmtData.format(new Date(u.ultimo_login_em)) : 'Nunca',
                }}
              />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
