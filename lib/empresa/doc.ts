// Núcleo puro (testável) da exibição do documento da empresa nas listas:
// "código JB - CNPJ formatado" para VER; dígitos crus para COPIAR.

export function soDigitos(v: string | null | undefined): string {
  return (v ?? '').replace(/\D/g, '')
}

/**
 * Normaliza CNPJ preservando ALFANUMÉRICO (RFB, jul/2026): 12 posições base+ordem em
 * [0-9A-Z] (maiúsculo) + 2 dígitos verificadores numéricos. Remove máscara/espaços.
 * Use ISTO para CNPJ — `soDigitos` fica só para CPF/campos numéricos. Para CNPJ numérico
 * o resultado é idêntico ao de `soDigitos` (retrocompatível).
 */
export function normalizeCnpj(v: string | null | undefined): string {
  return (v ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '')
}

export function fmtCnpj(cnpj: string): string {
  return cnpj.length === 14
    ? cnpj.replace(/^([0-9A-Z]{2})([0-9A-Z]{3})([0-9A-Z]{3})([0-9A-Z]{4})(\d{2})$/, '$1.$2.$3/$4-$5')
    : cnpj
}

export function fmtCpf(cpf: string): string {
  return cpf.length === 11
    ? cpf.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4')
    : cpf
}

export interface DocEmpresa {
  /** Texto exibido: "código - documento formatado" (com pontos/traços). */
  texto: string
  /** Dígitos crus do documento — o que vai pro clipboard. '' se não há. */
  raw: string
  tipo: 'cnpj' | 'cpf' | null
}

/**
 * Monta o que aparece e o que se copia. codigo = codigo_jb (prefixo, opcional).
 * Documento = CNPJ; se não houver, CPF (clientes doméstica); senão '—'.
 */
export function montarDoc(
  codigo: string | number | null | undefined,
  cnpj: string | null | undefined,
  cpf: string | null | undefined,
): DocEmpresa {
  const dCnpj = normalizeCnpj(cnpj)
  const dCpf = soDigitos(cpf)
  const tipo: DocEmpresa['tipo'] = dCnpj ? 'cnpj' : dCpf ? 'cpf' : null
  const raw = dCnpj || dCpf
  const doc = dCnpj ? fmtCnpj(dCnpj) : dCpf ? fmtCpf(dCpf) : '—'
  const prefixo = codigo != null && String(codigo).trim() !== '' ? `${String(codigo).trim()} - ` : ''
  return { texto: `${prefixo}${doc}`, raw, tipo }
}
