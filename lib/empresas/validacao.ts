import { z } from 'zod'
import { cnpjValido, normalizeCnpj } from './cnpj'

export const UFS = [
  'AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG', 'MS', 'MT', 'PA', 'PB', 'PE', 'PI',
  'PR', 'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO',
] as const

export const REGIMES_EMPRESA = ['SIMPLES', 'PRESUMIDO', 'REAL'] as const
export type RegimeEmpresa = (typeof REGIMES_EMPRESA)[number]
export const ROTULO_REGIME: Readonly<Record<RegimeEmpresa, string>> = {
  SIMPLES: 'Simples Nacional',
  PRESUMIDO: 'Lucro Presumido',
  REAL: 'Lucro Real',
}

const textoOpcional = (max: number) =>
  z.string().trim().max(max, `Use no máximo ${max} caracteres.`).transform((v) => (v === '' ? null : v)).nullable()

/** Entrada do formulário de empresa (a borda zod do servidor — a tela é só conveniência). */
export const empresaSchema = z.object({
  razao_social: z.string().trim().min(2, 'Informe a razão social.').max(200, 'Razão social longa demais.'),
  nome_fantasia: textoOpcional(200),
  cnpj: z
    .string()
    .trim()
    .transform((v) => normalizeCnpj(v))
    .refine((v) => v.length === 14, 'O CNPJ tem 14 caracteres.')
    .refine((v) => cnpjValido(v), 'CNPJ inválido — confira os dígitos verificadores.'),
  regime_tributario: z
    .enum(['', ...REGIMES_EMPRESA])
    .transform((v) => (v === '' ? null : (v as RegimeEmpresa)))
    .nullable(),
  uf: z
    .string()
    .trim()
    .toUpperCase()
    .refine((v) => v === '' || (UFS as readonly string[]).includes(v), 'UF inválida.')
    .transform((v) => (v === '' ? null : v))
    .nullable(),
  municipio: textoOpcional(120),
  municipio_ibge: z
    .string()
    .trim()
    .refine((v) => v === '' || /^\d{7}$/.test(v), 'O código IBGE do município tem 7 dígitos.')
    .transform((v) => (v === '' ? null : v))
    .nullable(),
  inscricao_estadual: textoOpcional(30),
  observacoes: textoOpcional(2000),
})

export type EmpresaInput = z.infer<typeof empresaSchema>

/** FormData → objeto cru para o schema (campos ausentes viram ''). */
export function empresaDoFormData(fd: FormData): Record<string, string> {
  const campos = ['razao_social', 'nome_fantasia', 'cnpj', 'regime_tributario', 'uf', 'municipio', 'municipio_ibge', 'inscricao_estadual', 'observacoes']
  return Object.fromEntries(campos.map((c) => [c, String(fd.get(c) ?? '')]))
}
