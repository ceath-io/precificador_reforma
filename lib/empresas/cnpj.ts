// CNPJ: normalização e dígitos verificadores — numérico E alfanumérico (IN RFB 2.229/2024, jul/2026).
// No alfanumérico, cada posição vale (código ASCII − 48): '0'..'9' → 0..9, 'A' → 17 … 'Z' → 42. Os pesos e
// o módulo 11 são os mesmos do CNPJ numérico, que vira caso particular do mesmo algoritmo.
import { fmtCnpj, normalizeCnpj } from '@/lib/empresa/doc'

export { fmtCnpj, normalizeCnpj }

const PESOS_DV1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
const PESOS_DV2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]

function dv(base: string, pesos: number[]): number {
  let soma = 0
  for (let i = 0; i < pesos.length; i++) soma += (base.charCodeAt(i) - 48) * pesos[i]
  const resto = soma % 11
  return resto < 2 ? 0 : 11 - resto
}

/** true quando o CNPJ (já normalizado ou com máscara) tem formato e dígitos verificadores válidos. */
export function cnpjValido(bruto: string): boolean {
  const c = normalizeCnpj(bruto)
  if (!/^[0-9A-Z]{12}[0-9]{2}$/.test(c)) return false
  if (/^(\d)\1{13}$/.test(c)) return false // 00000000000000, 11111111111111…
  const d1 = dv(c.slice(0, 12), PESOS_DV1)
  const d2 = dv(c.slice(0, 12) + d1, PESOS_DV2)
  return c.endsWith(`${d1}${d2}`)
}
