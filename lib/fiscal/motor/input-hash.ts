// input_hash do motor — hash canônico INDEPENDENTE da ordem de entrada (AC-021/NFR-008). Promovido do
// seed _reference/canonical-hash.ts. Normaliza cada registro (chaves ordenadas), ordena os registros
// pela forma canônica e faz sha256. Mesma entrada (em qualquer ordem de registros/chaves) → mesmo hash;
// mudar qualquer valor → hash diferente. É o fingerprint de reprodutibilidade de um calculation_run (§5).
//
// CONVENÇÃO DE CHAMADA (S9b): passe os valores já NORMALIZADOS a string (ex.: Money.toDecimalString(),
// datas ISO, ids), não number bruto — a ESTRUTURA é canonicalizada em profundidade (chaves ordenadas
// recursivamente; arrays preservam ordem), mas os TIPOS não são normalizados: number 100 e string "100"
// hasheiam diferente. A recursão garante que hashear objetos aninhados (ex.: a TabelaSimples inteira como
// rule_set_hash) seja independente da ordem de chaves aninhadas — inclusive a ordem que o JSONB devolve.
import { createHash } from 'node:crypto'

/** Canonicaliza um valor em profundidade: objetos com chaves ordenadas (recursivo), arrays na ordem
 *  (ordem de array É significativa), primitivos como estão. NÃO converte tipos. */
function canonicalizeValue(v: unknown): unknown {
  if (v === null || typeof v !== 'object') return v
  if (Array.isArray(v)) return v.map(canonicalizeValue)
  const o = v as Record<string, unknown>
  const out: Record<string, unknown> = {}
  for (const k of Object.keys(o).sort()) out[k] = canonicalizeValue(o[k])
  return out
}
function canonicalizeRecord(rec: Record<string, unknown>): string {
  const keys = Object.keys(rec).sort()
  return JSON.stringify(keys.map((k) => [k, canonicalizeValue(rec[k])]))
}

export function canonicalInputHash(records: Array<Record<string, unknown>>): string {
  const canon = records.map(canonicalizeRecord).sort()
  return createHash('sha256').update(JSON.stringify(canon)).digest('hex')
}
