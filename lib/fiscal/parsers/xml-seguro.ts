// Helpers de XML SEGURO compartilhados (SOAP da SEF + NFe modelo 65). Config anti-XXE única:
// processEntities:false + rejeição de <!DOCTYPE/<!ENTITY; valores como STRING (preserva chaves de
// 44 dígitos e zeros). Centralizar aqui evita duplicar a config e o risco de uma cópia insegura.
import { XMLParser } from 'fast-xml-parser'

export class NfceXmlError extends Error {
  constructor(
    public readonly code: 'xxe_blocked' | 'invalid_xml',
    message: string,
  ) {
    super(message)
    this.name = 'NfceXmlError'
  }
}

const PARSER = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  removeNSPrefix: true, // tolera soap:/ns: — busca por nome local
  processEntities: false, // anti-XXE: sem expansão de entidades
  parseTagValue: false, // valores como string — preserva zeros/chaves
  parseAttributeValue: false,
  trimValues: true,
})

/** Bloqueia XXE explicitamente (além de o parser já não resolver entidades). */
export function assertNoDoctype(xml: string): void {
  if (/<!DOCTYPE/i.test(xml) || /<!ENTITY/i.test(xml)) {
    throw new NfceXmlError('xxe_blocked', 'XML com DOCTYPE/ENTITY rejeitado')
  }
}

/** Parseia XML de forma segura (assertNoDoctype + parser sem entidades). */
export function parseXmlSecure(xml: string): unknown {
  assertNoDoctype(xml)
  try {
    return PARSER.parse(xml)
  } catch {
    throw new NfceXmlError('invalid_xml', 'XML inválido')
  }
}

/** Primeira ocorrência (valor) de uma tag por nome local, busca recursiva. */
export function findFirst(node: unknown, tag: string): unknown {
  if (node === null || typeof node !== 'object') return undefined
  const obj = node as Record<string, unknown>
  if (tag in obj) return obj[tag]
  for (const key of Object.keys(obj)) {
    const found = findFirst(obj[key], tag)
    if (found !== undefined) return found
  }
  return undefined
}

/** Valor escalar de um nó (string) — trata elemento com atributos ({ '#text': ... }). */
export function scalar(v: unknown): string | null {
  if (v === null || v === undefined) return null
  if (Array.isArray(v)) return scalar(v[0])
  if (typeof v === 'object') {
    const t = (v as Record<string, unknown>)['#text']
    return t === undefined || t === null ? null : String(t)
  }
  return String(v)
}

/**
 * Número a partir de um valor de tag. Ausente/vazio → null; presente → Number (preserva 0).
 * NUNCA transforma null em 0 (contrato JB: branco ≠ zero).
 */
export function num(v: unknown): number | null {
  const s = scalar(v)
  if (s === null || s.trim() === '') return null
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

/** Texto a partir de um valor de tag (trim). Ausente/vazio → null. */
export function text(v: unknown): string | null {
  const s = scalar(v)
  if (s === null) return null
  const t = s.trim()
  return t === '' ? null : t
}
