import { redirect } from 'next/navigation'
import { getUsuario } from '@/lib/auth'
import { FormSenha } from './FormSenha'

export const metadata = { title: 'Trocar senha' }

export default async function PaginaSenha() {
  const usuario = await getUsuario()
  if (!usuario) redirect('/login')
  return (
    <div className="mx-auto max-w-md">
      <h1 className="titulo-pagina">Trocar senha</h1>
      {usuario.deve_trocar_senha ? (
        <p className="alerta alerta-aviso mt-4">
          Antes de continuar, crie uma senha só sua. A senha recebida do administrador deixa de valer.
        </p>
      ) : (
        <p className="mt-2 text-sm text-[var(--muted)]">Ao trocar, as outras sessões abertas com a sua conta são encerradas.</p>
      )}
      <div className="cartao mt-6 p-6">
        <FormSenha />
      </div>
    </div>
  )
}
