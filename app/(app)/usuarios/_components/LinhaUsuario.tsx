'use client'

import { useState, useTransition } from 'react'
import { mudarUsuario, novaSenhaProvisoria } from '../actions'
import { SenhaRevelada } from './SenhaRevelada'

export interface UsuarioLinha {
  id: string
  nome: string
  email: string
  papel: 'admin' | 'usuario'
  ativo: boolean
  deve_trocar_senha: boolean
  ultimo_login: string
}

export function LinhaUsuario({ u, ehVoce }: { u: UsuarioLinha; ehVoce: boolean }) {
  const [pendente, iniciar] = useTransition()
  const [erro, setErro] = useState<string | null>(null)
  const [senha, setSenha] = useState<string | null>(null)

  const rodar = (fn: () => Promise<{ erro?: string; senha?: string }>) =>
    iniciar(async () => {
      setErro(null)
      const r = await fn()
      if (r.erro) setErro(r.erro)
      if (r.senha) setSenha(r.senha)
    })

  return (
    <>
      <tr className={u.ativo ? '' : 'opacity-60'}>
        <td>
          <p className="font-medium">
            {u.nome} {ehVoce && <span className="selo selo-marca ml-1">você</span>}
          </p>
          <p className="text-xs text-[var(--muted)]">{u.email}</p>
        </td>
        <td>
          <select
            aria-label={`Papel de ${u.nome}`}
            value={u.papel}
            disabled={ehVoce || pendente}
            onChange={(e) => rodar(() => mudarUsuario(u.id, { papel: e.target.value as 'admin' | 'usuario' }))}
            className="campo h-8 w-40"
          >
            <option value="usuario">Usuário</option>
            <option value="admin">Administrador</option>
          </select>
        </td>
        <td className="whitespace-nowrap">
          {!u.ativo ? (
            <span className="selo">Desativado</span>
          ) : u.deve_trocar_senha ? (
            <span className="selo selo-aviso">Senha provisória</span>
          ) : (
            <span className="selo selo-ok">Ativo</span>
          )}
        </td>
        <td className="whitespace-nowrap text-[var(--muted)] tabular">{u.ultimo_login}</td>
        <td className="text-right">
          <div className="flex justify-end gap-1">
            <button type="button" className="btn btn-fantasma h-8" disabled={pendente} onClick={() => rodar(() => novaSenhaProvisoria(u.id))}>
              Nova senha
            </button>
            {!ehVoce && (
              <button
                type="button"
                className={`btn h-8 ${u.ativo ? 'btn-perigo' : 'btn-secundario'}`}
                disabled={pendente}
                onClick={() => rodar(() => mudarUsuario(u.id, { ativo: !u.ativo }))}
              >
                {u.ativo ? 'Desativar' : 'Reativar'}
              </button>
            )}
          </div>
        </td>
      </tr>
      {(erro || senha) && (
        <tr>
          <td colSpan={5} className="bg-[var(--surface-2)]">
            {erro && <p role="alert" className="alerta alerta-erro">{erro}</p>}
            {senha && <SenhaRevelada email={u.email} senha={senha} aoFechar={() => setSenha(null)} />}
          </td>
        </tr>
      )}
    </>
  )
}
