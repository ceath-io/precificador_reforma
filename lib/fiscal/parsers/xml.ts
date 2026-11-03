// Fronteira XML SEGURA dos parsers do Planejamento Tributário. REUSA os primitivos anti-XXE já
// provados de lib/nfce/xml (processEntities:false + assertNoDoctype; num() preserva ausência≠zero;
// valores como STRING preservam chaves/zeros) — evita uma cópia insegura da config. Aqui só
// convertemos o erro de nfce (NfceXmlError) no ParserError do módulo.
// Import RELATIVO (não '@/…'): este módulo é consumido também pelo worker (runtime tsx), que não
// resolve o alias de path do tsconfig. Relativo funciona em jest, no build do Next e no worker.
import { parseXmlSecure as nfceParseXmlSecure, NfceXmlError } from './xml-seguro'
import { ParserError } from './types'

export { findFirst, num, text, scalar } from './xml-seguro'

/** Parseia XML com bloqueio de XXE/DTD; erros viram ParserError (code XXE_BLOQUEADO/XML_INVALIDO). */
export function parseXml(xml: string): unknown {
  // Remove BOM UTF-8 (U+FEFF) — arquivos salvos com BOM fazem o fast-xml-parser rejeitar o <?xml.
  const limpo = xml.charCodeAt(0) === 0xfeff ? xml.slice(1) : xml
  try {
    return nfceParseXmlSecure(limpo)
  } catch (e) {
    if (e instanceof NfceXmlError) {
      throw new ParserError(e.code === 'xxe_blocked' ? 'XXE_BLOQUEADO' : 'XML_INVALIDO', e.message)
    }
    throw e
  }
}

/** Normaliza um nó que pode vir como objeto único ou array (fast-xml-parser colapsa 1 elemento). */
export function asArray(v: unknown): unknown[] {
  if (Array.isArray(v)) return v
  return v === undefined || v === null ? [] : [v]
}

/** Objeto ou {} (para acesso seguro a subtags). */
export function obj(v: unknown): Record<string, unknown> {
  return v && typeof v === 'object' ? (v as Record<string, unknown>) : {}
}

/** Só os dígitos (CPF/chave); vazio → null. Para CNPJ use `cnpj` (preserva letras). */
export function digits(s: string | null): string | null {
  return s ? s.replace(/\D/g, '') || null : null
}

/**
 * CNPJ normalizado SEM perder letras: o CNPJ alfanumérico (IN RFB 2.229/2024, emitido desde jul/2026)
 * tem 12 posições em [0-9A-Z] + 2 DV numéricos. `digits` apagaria as letras e o CNPJ deixaria de bater
 * com o cadastro (a titularidade da NF falharia). Para CNPJ numérico o resultado é igual ao de `digits`.
 */
export function cnpj(s: string | null): string | null {
  return s ? s.toUpperCase().replace(/[^0-9A-Z]/g, '') || null : null
}
