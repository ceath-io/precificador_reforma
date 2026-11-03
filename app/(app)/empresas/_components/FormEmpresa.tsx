'use client'

import { useActionState, useState } from 'react'
import { Save } from 'lucide-react'
import { fmtCnpj, normalizeCnpj } from '@/lib/empresa/doc'
import { REGIMES_EMPRESA, ROTULO_REGIME, UFS } from '@/lib/empresas/validacao'
import { salvarEmpresa, type EstadoFormEmpresa } from '../actions'

export interface ValoresEmpresa {
  razao_social: string
  nome_fantasia: string
  cnpj: string
  regime_tributario: string
  uf: string
  municipio: string
  municipio_ibge: string
  inscricao_estadual: string
  observacoes: string
}

export const EMPRESA_VAZIA: ValoresEmpresa = {
  razao_social: '', nome_fantasia: '', cnpj: '', regime_tributario: '', uf: '', municipio: '',
  municipio_ibge: '', inscricao_estadual: '', observacoes: '',
}

function Campo({
  id, rotulo, erro, ajuda, children, className = '',
}: { id: string; rotulo: string; erro?: string; ajuda?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="rotulo">{rotulo}</label>
      {children}
      {erro ? (
        <p id={`${id}-erro`} className="mt-1.5 text-xs font-medium text-[var(--err-fg)]">{erro}</p>
      ) : ajuda ? (
        <p id={`${id}-ajuda`} className="ajuda">{ajuda}</p>
      ) : null}
    </div>
  )
}

export function FormEmpresa({
  empresaId, iniciais, podeEditar,
}: { empresaId: string | null; iniciais: ValoresEmpresa; podeEditar: boolean }) {
  const [estado, acao, enviando] = useActionState<EstadoFormEmpresa, FormData>(
    salvarEmpresa.bind(null, empresaId), {},
  )
  const v = { ...iniciais, ...(estado.valores ?? {}) }
  const [cnpj, setCnpj] = useState(v.cnpj ? fmtCnpj(normalizeCnpj(v.cnpj)) : '')
  const erroDe = (c: string) => estado.campos?.[c]
  const aria = (c: string) => ({
    'aria-invalid': erroDe(c) ? true : undefined,
    'aria-describedby': erroDe(c) ? `${c}-erro` : undefined,
  })

  return (
    <form action={acao} className="space-y-8" noValidate>
      <fieldset disabled={!podeEditar || enviando} className="grid gap-x-6 gap-y-5 sm:grid-cols-6">
        <Campo id="razao_social" rotulo="Razão social" erro={erroDe('razao_social')} className="sm:col-span-4">
          <input id="razao_social" name="razao_social" defaultValue={v.razao_social} required maxLength={200} className="campo" {...aria('razao_social')} />
        </Campo>
        <Campo id="cnpj" rotulo="CNPJ" erro={erroDe('cnpj')} ajuda="Numérico ou alfanumérico." className="sm:col-span-2">
          <input
            id="cnpj"
            name="cnpj"
            value={cnpj}
            onChange={(e) => setCnpj(e.target.value.toUpperCase())}
            onBlur={() => setCnpj((c) => fmtCnpj(normalizeCnpj(c)))}
            required
            inputMode="text"
            autoComplete="off"
            spellCheck={false}
            maxLength={18}
            placeholder="00.000.000/0000-00"
            className="campo tabular"
            {...aria('cnpj')}
          />
        </Campo>
        <Campo id="nome_fantasia" rotulo="Nome fantasia" erro={erroDe('nome_fantasia')} className="sm:col-span-4">
          <input id="nome_fantasia" name="nome_fantasia" defaultValue={v.nome_fantasia} maxLength={200} className="campo" {...aria('nome_fantasia')} />
        </Campo>
        <Campo
          id="regime_tributario"
          rotulo="Regime tributário"
          erro={erroDe('regime_tributario')}
          ajuda="Sugerido ao criar um caso. Pode ser trocado no caso."
          className="sm:col-span-2"
        >
          <select id="regime_tributario" name="regime_tributario" defaultValue={v.regime_tributario} className="campo" {...aria('regime_tributario')}>
            <option value="">Não informado</option>
            {REGIMES_EMPRESA.map((r) => <option key={r} value={r}>{ROTULO_REGIME[r]}</option>)}
          </select>
        </Campo>
        <Campo id="uf" rotulo="UF" erro={erroDe('uf')} className="sm:col-span-1">
          <select id="uf" name="uf" defaultValue={v.uf} className="campo" {...aria('uf')}>
            <option value="">—</option>
            {UFS.map((u) => <option key={u} value={u}>{u}</option>)}
          </select>
        </Campo>
        <Campo id="municipio" rotulo="Município" erro={erroDe('municipio')} className="sm:col-span-3">
          <input id="municipio" name="municipio" defaultValue={v.municipio} maxLength={120} className="campo" {...aria('municipio')} />
        </Campo>
        <Campo
          id="municipio_ibge"
          rotulo="Código IBGE do município"
          erro={erroDe('municipio_ibge')}
          ajuda="7 dígitos. Usado na Calculadora do IBS/CBS."
          className="sm:col-span-2"
        >
          <input
            id="municipio_ibge"
            name="municipio_ibge"
            defaultValue={v.municipio_ibge}
            inputMode="numeric"
            maxLength={7}
            className="campo tabular"
            {...aria('municipio_ibge')}
          />
        </Campo>
        <Campo id="inscricao_estadual" rotulo="Inscrição estadual" erro={erroDe('inscricao_estadual')} className="sm:col-span-2">
          <input id="inscricao_estadual" name="inscricao_estadual" defaultValue={v.inscricao_estadual} maxLength={30} className="campo tabular" {...aria('inscricao_estadual')} />
        </Campo>
        <Campo id="observacoes" rotulo="Observações" erro={erroDe('observacoes')} className="sm:col-span-6">
          <textarea id="observacoes" name="observacoes" defaultValue={v.observacoes} rows={3} maxLength={2000} className="campo" {...aria('observacoes')} />
        </Campo>
      </fieldset>

      {estado.erro && <p role="alert" className="alerta alerta-erro">{estado.erro}</p>}
      {estado.salvo && <p role="status" className="alerta alerta-ok">Alterações salvas.</p>}

      {podeEditar && (
        <div className="flex items-center gap-3 border-t border-[var(--border)] pt-6">
          <button type="submit" disabled={enviando} className="btn btn-primario">
            <Save size={15} strokeWidth={2.25} aria-hidden />
            {enviando ? 'Salvando…' : empresaId ? 'Salvar alterações' : 'Cadastrar empresa'}
          </button>
        </div>
      )}
    </form>
  )
}
