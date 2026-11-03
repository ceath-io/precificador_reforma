'use client'

import { useState, useTransition } from 'react'
import { alternarEmpresaAtiva } from '../actions'

export function BotaoSituacao({ id, ativa }: { id: string; ativa: boolean }) {
  const [pendente, iniciar] = useTransition()
  const [erro, setErro] = useState<string | null>(null)
  const [confirmando, setConfirmando] = useState(false)

  if (ativa && !confirmando) {
    return (
      <button type="button" className="btn btn-perigo" onClick={() => setConfirmando(true)}>
        Inativar empresa
      </button>
    )
  }

  const executar = () =>
    iniciar(async () => {
      setErro(null)
      const r = await alternarEmpresaAtiva(id, !ativa)
      if (r.erro) setErro(r.erro)
      setConfirmando(false)
    })

  return (
    <div className="space-y-3">
      {ativa ? (
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm">Inativar? Os casos dela continuam, mas ela não aparece para casos novos.</span>
          <button type="button" className="btn btn-perigo" disabled={pendente} onClick={executar}>
            {pendente ? 'Inativando…' : 'Sim, inativar'}
          </button>
          <button type="button" className="btn btn-fantasma" disabled={pendente} onClick={() => setConfirmando(false)}>
            Cancelar
          </button>
        </div>
      ) : (
        <button type="button" className="btn btn-secundario" disabled={pendente} onClick={executar}>
          {pendente ? 'Reativando…' : 'Reativar empresa'}
        </button>
      )}
      {erro && <p role="alert" className="alerta alerta-erro">{erro}</p>}
    </div>
  )
}
