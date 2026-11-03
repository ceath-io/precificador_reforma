'use client'

import { useActionState } from 'react'
import { trocarSenha, type EstadoSenha } from '../actions'

export function FormSenha() {
  const [estado, acao, enviando] = useActionState<EstadoSenha, FormData>(trocarSenha, {})
  return (
    <form action={acao} className="space-y-5" noValidate>
      <div>
        <label htmlFor="atual" className="rotulo">Senha atual</label>
        <input id="atual" name="atual" type="password" autoComplete="current-password" required className="campo" />
      </div>
      <div>
        <label htmlFor="nova" className="rotulo">Nova senha</label>
        <input id="nova" name="nova" type="password" autoComplete="new-password" required minLength={10} className="campo" aria-describedby="ajuda-nova" />
        <p id="ajuda-nova" className="ajuda">Pelo menos 10 caracteres, com letras e números.</p>
      </div>
      <div>
        <label htmlFor="confirmacao" className="rotulo">Confirme a nova senha</label>
        <input id="confirmacao" name="confirmacao" type="password" autoComplete="new-password" required className="campo" />
      </div>
      {estado.erro && <p role="alert" className="alerta alerta-erro">{estado.erro}</p>}
      {estado.ok && <p role="status" className="alerta alerta-ok">Senha trocada. As outras sessões abertas foram encerradas.</p>}
      <button type="submit" disabled={enviando} className="btn btn-primario">
        {enviando ? 'Salvando…' : 'Trocar senha'}
      </button>
    </form>
  )
}
