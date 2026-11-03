'use client'

import { useActionState, useState } from 'react'
import { UserPlus } from 'lucide-react'
import { novoUsuario, type EstadoNovoUsuario } from '../actions'
import { SenhaRevelada } from './SenhaRevelada'

export function NovoUsuario() {
  const [estado, acao, enviando] = useActionState<EstadoNovoUsuario, FormData>(novoUsuario, {})
  // A senha some quando o admin confirma que repassou (ou na próxima criação). O formulário é resetado
  // pelo próprio React 19 depois da action — sem efeito colateral aqui.
  const [dispensada, setDispensada] = useState<EstadoNovoUsuario['criado'] | null>(null)
  const revelada = estado.criado && estado.criado !== dispensada ? estado.criado : null

  return (
    <section className="cartao p-6" aria-labelledby="titulo-novo-usuario">
      <h2 id="titulo-novo-usuario" className="text-sm font-semibold">Novo usuário</h2>
      <p className="mb-5 mt-1 text-sm text-[var(--muted)]">O sistema gera uma senha provisória para você repassar.</p>
      <form action={acao} className="grid gap-4 sm:grid-cols-[1.2fr_1.4fr_0.9fr_auto] sm:items-end" noValidate>
        <div>
          <label htmlFor="nu-nome" className="rotulo">Nome</label>
          <input id="nu-nome" name="nome" required maxLength={120} className="campo" />
        </div>
        <div>
          <label htmlFor="nu-email" className="rotulo">E-mail</label>
          <input id="nu-email" name="email" type="email" required maxLength={200} autoComplete="off" className="campo" />
        </div>
        <div>
          <label htmlFor="nu-papel" className="rotulo">Papel</label>
          <select id="nu-papel" name="papel" defaultValue="usuario" className="campo">
            <option value="usuario">Usuário</option>
            <option value="admin">Administrador</option>
          </select>
        </div>
        <button type="submit" disabled={enviando} className="btn btn-primario">
          <UserPlus size={15} strokeWidth={2.25} aria-hidden />
          {enviando ? 'Criando…' : 'Criar'}
        </button>
      </form>
      {estado.erro && <p role="alert" className="alerta alerta-erro mt-4">{estado.erro}</p>}
      {revelada && (
        <div className="mt-4">
          <SenhaRevelada email={revelada.email} senha={revelada.senha} aoFechar={() => setDispensada(estado.criado ?? null)} />
        </div>
      )}
    </section>
  )
}
