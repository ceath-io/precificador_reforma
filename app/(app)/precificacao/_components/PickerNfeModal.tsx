'use client'

// Picker "Adicionar da NF-e" (fatia 1b — AC-111/AC-114): num modal só, o topo ENVIA um XML novo
// (server action enviarXmlNfe — a operação nasce 'confirmado' e desce pra lista) e a lista deixa
// ESCOLHER compras já ingeridas nas análises da empresa. A conversão em linha de custo é do PAI
// (adapter puro via onAdicionar) — aqui é só seleção/exibição. Sem toast: erro/sucesso inline
// (padrão do editor). Cantos retos.

import { useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Modal } from './Modal'
import { enviarXmlNfe } from '../actions'
import { fmtCnpj, normalizeCnpj } from '@/lib/empresa/doc'
import { fmtBRL, fmtData } from '../_lib/format'
import type { OperacaoNfeRow } from '../_lib/nfe-adapter'

interface Props {
  open: boolean
  /** Aberto pelo botão "Enviar XML" — dá o foco ao input de arquivo (mesmo conteúdo). */
  focoUpload: boolean
  onClose: () => void
  casoId: string
  operacoes: OperacaoNfeRow[]
  truncado: boolean
  /** operacao_fiscal_id já vinculados a linhas do caso — não podem entrar de novo. */
  vinculadas: Set<string>
  onAdicionar: (sel: OperacaoNfeRow[]) => void
}

// Mesmas classes do CasoEditor (vocabulário do design system — app/globals.css).
const btnGhost = 'btn btn-secundario h-8'
const btnAccent = 'btn btn-primario'
const alertaCls = 'alerta alerta-erro'
const avisoCls = 'alerta alerta-aviso'
const okCls = 'alerta alerta-ok'
const badgeCls = 'selo h-5 px-1.5 text-[10px] uppercase tracking-wide'

/** Rótulo de exibição do código da ingestão ('ICMSST' é gravado SEM hífen — AC-111). */
function rotuloTributo(codigo: string): string {
  return codigo === 'ICMSST' ? 'ICMS-ST' : codigo
}

/**
 * Resumo dos tributos DESTACADOS da operação ('ICMS 66,84 · IPI 162,93') — exibição pura, o valor
 * real da linha sai do adapter (Money). Mesmos recortes do adapter p/ o resumo bater com o que será
 * adicionado: só natureza credito/debito (retenção/informativa ficam fora) e dedup por código com o
 * MAIOR valor (a mesma NF pode ter a fonte XML e a SPED — mostrar as duas duplicaria o número).
 */
function resumoTributos(op: OperacaoNfeRow): string {
  const porCodigo = new Map<string, number>()
  for (const t of op.operacao_tributos_origem) {
    if (t.natureza !== 'credito' && t.natureza !== 'debito') continue
    if (t.valor == null) continue
    const n = Number(t.valor)
    if (!Number.isFinite(n) || n <= 0) continue
    const codigo = t.tributo_codigo.trim().toUpperCase()
    const atual = porCodigo.get(codigo)
    if (atual === undefined || n > atual) porCodigo.set(codigo, n)
  }
  if (porCodigo.size === 0) return '—'
  return Array.from(porCodigo.entries())
    .map(([codigo, n]) =>
      `${rotuloTributo(codigo)} ${n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`)
    .join(' · ')
}

export function PickerNfeModal({
  open, focoUpload, onClose, casoId, operacoes, truncado, vinculadas, onAdicionar,
}: Props) {
  const router = useRouter()
  const fileRef = useRef<HTMLInputElement>(null)
  const [enviando, startEnvio] = useTransition()
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [uploadErro, setUploadErro] = useState<string | null>(null)
  const [uploadOk, setUploadOk] = useState<string | null>(null)
  const [uploadAviso, setUploadAviso] = useState<string | null>(null)

  // Cada abertura começa limpa SEM efeito: o pai monta o picker condicionalmente (abrir = mount
  // novo → estados nos initializers), e o foco do "Enviar XML" é o autoFocus do input no mount.

  function toggleSel(id: string) {
    setSel((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function onEnviarXml() {
    setUploadErro(null)
    setUploadOk(null)
    setUploadAviso(null)
    const input = fileRef.current
    const file = input?.files?.[0]
    if (!file) return setUploadErro('Selecione um arquivo XML.')
    const fd = new FormData()
    fd.set('file', file)
    startEnvio(async () => {
      const r = await enviarXmlNfe(casoId, fd)
      if (!r.ok) return setUploadErro(r.erro)
      const { resumo } = r
      const msg = `${resumo.chave_fiscal ? `NF ${resumo.chave_fiscal}` : 'NF'} ingerida: ${resumo.operacoes} ${
        resumo.operacoes === 1 ? 'operação' : 'operações'
      }`
      setUploadOk(msg)
      if (resumo.reenvio) {
        setUploadAviso('Este mesmo arquivo já tinha sido enviado: as operações foram atualizadas, sem duplicar.')
      }
      if (input) input.value = '' // evita reenviar o mesmo arquivo num clique acidental
      // A lista NÃO é estado local: router.refresh() refaz o RSC da página, que reconsulta
      // listarEntradasNfeDaEmpresa e desce as operações novas por props (o modal segue aberto).
      router.refresh()
    })
  }

  const selecionadas = operacoes.filter((o) => sel.has(o.id))

  return (
    <Modal open={open} onClose={onClose} title="Adicionar da NF-e" wide>
      <div className="space-y-4">
        {/* ── Topo · Enviar XML ─────────────────────────────────────────────── */}
        <div className="border border-[var(--border)] bg-[var(--bg)] p-3 space-y-2">
          <label htmlFor="prec-nfe-xml" className="block text-sm font-semibold text-[var(--fg)]">
            Enviar XML de NF-e de compra
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <input
              id="prec-nfe-xml"
              ref={fileRef}
              type="file"
              accept=".xml"
              autoFocus={focoUpload}
              className="text-sm text-[var(--fg)] file:mr-3 file:border file:border-[var(--border)] file:bg-[var(--surface)] file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-[var(--fg)]"
              disabled={enviando}
            />
            <button type="button" className={btnGhost} disabled={enviando} onClick={onEnviarXml}>
              {enviando ? 'Enviando…' : 'Enviar'}
            </button>
          </div>
          <p className="text-[11px] text-[var(--muted)]">
            O XML autorizado da NF-e (não o DANFE/PDF). A compra entra confirmada e aparece na lista abaixo.
          </p>
          {uploadErro && (
            <p role="alert" className={alertaCls}>{uploadErro}</p>
          )}
          {uploadOk && <p className={okCls}>{uploadOk}</p>}
          {uploadAviso && <p className={avisoCls}>{uploadAviso}</p>}
        </div>

        {/* ── Lista · compras confirmadas da empresa ───────────────────────── */}
        {operacoes.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">
            Nenhuma compra confirmada da empresa. Envie um XML acima ou confirme operações na análise.
          </p>
        ) : (
          <div className="max-h-[50vh] overflow-auto border border-[var(--border)]">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-[11px] text-[var(--muted)]">
                  <th className="py-2 px-2 w-8"></th>
                  <th className="py-2 px-2 font-medium">Data</th>
                  <th className="py-2 px-2 font-medium min-w-[110px]">NF</th>
                  <th className="py-2 px-2 font-medium min-w-[150px]">Fornecedor</th>
                  <th className="py-2 px-2 font-medium min-w-[110px]">NCM/CFOP</th>
                  <th className="py-2 px-2 font-medium text-right min-w-[100px]">Valor</th>
                  <th className="py-2 px-2 font-medium min-w-[150px]">Tributos</th>
                </tr>
              </thead>
              <tbody>
                {operacoes.map((op) => {
                  const jaNoCaso = vinculadas.has(op.id)
                  const doc = normalizeCnpj(op.contraparte_cnpj)
                  return (
                    <tr key={op.id} className="border-t border-[var(--border)]">
                      <td className="py-1.5 px-2 align-top">
                        <input
                          type="checkbox"
                          aria-label={`Selecionar NF ${op.numero ?? 's/ nº'} item ${op.item_seq ?? 1}`}
                          checked={sel.has(op.id)}
                          disabled={jaNoCaso}
                          onChange={() => toggleSel(op.id)}
                        />
                      </td>
                      <td className="py-1.5 px-2 align-top whitespace-nowrap text-[var(--fg)]">
                        {fmtData(op.data_operacao)}
                      </td>
                      <td className="py-1.5 px-2 align-top text-[var(--fg)]">
                        {op.numero != null ? `${op.numero}${op.serie != null ? `/${op.serie}` : ''}` : 's/ nº'}
                        <span className="text-[var(--muted)]"> · item {op.item_seq ?? 1}</span>
                        {jaNoCaso && <span className={`ml-1.5 ${badgeCls}`}>no caso</span>}
                      </td>
                      <td className="py-1.5 px-2 align-top text-[var(--fg)]">{doc ? fmtCnpj(doc) : '—'}</td>
                      <td className="py-1.5 px-2 align-top text-[var(--muted)]">
                        {op.ncm ?? '—'} / {op.cfop ?? '—'}
                      </td>
                      <td className="py-1.5 px-2 align-top text-right tabular-nums text-[var(--fg)]">
                        {fmtBRL(op.valor_operacao == null ? null : String(op.valor_operacao))}
                      </td>
                      <td className="py-1.5 px-2 align-top tabular-nums text-[var(--muted)]">{resumoTributos(op)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        {truncado && (
          <p className="text-[11px] text-[var(--muted)]">
            Mostrando as 500 compras mais recentes — refine confirmando/descartando na análise se faltar alguma.
          </p>
        )}

        {/* ── Rodapé ───────────────────────────────────────────────────────── */}
        <div className="flex items-center justify-end gap-2">
          <button type="button" className={btnGhost} onClick={onClose}>
            Cancelar
          </button>
          <button
            type="button"
            className={btnAccent}
            disabled={selecionadas.length === 0}
            onClick={() => onAdicionar(selecionadas)}
          >
            Adicionar {selecionadas.length} selecionada(s)
          </button>
        </div>
      </div>
    </Modal>
  )
}
