'use client'

import { useActionState } from 'react'
import { LogIn } from 'lucide-react'
import { entrar, type EstadoLogin } from './actions'

export function FormLogin({ volta }: { volta?: string }) {
  const [estado, acao, enviando] = useActionState<EstadoLogin, FormData>(entrar, {})
  return (
    <form action={acao} className="space-y-5" noValidate>
      {volta && <input type="hidden" name="volta" value={volta} />}
      <div>
        <label htmlFor="email" className="rotulo">E-mail</label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          required
          autoFocus
          defaultValue={estado.email}
          aria-invalid={estado.erro ? true : undefined}
          aria-describedby={estado.erro ? 'erro-login' : undefined}
          className="campo h-11"
        />
      </div>
      <div>
        <label htmlFor="senha" className="rotulo">Senha</label>
        <input
          id="senha"
          name="senha"
          type="password"
          autoComplete="current-password"
          required
          aria-invalid={estado.erro ? true : undefined}
          aria-describedby={estado.erro ? 'erro-login' : undefined}
          className="campo h-11"
        />
      </div>
      {estado.erro && (
        <p id="erro-login" role="alert" className="alerta alerta-erro">{estado.erro}</p>
      )}
      <button type="submit" disabled={enviando} className="btn btn-primario h-11 w-full text-[0.9375rem]">
        <LogIn size={16} strokeWidth={2.25} aria-hidden />
        {enviando ? 'Entrando…' : 'Entrar'}
      </button>
    </form>
  )
}
