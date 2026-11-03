// ──────────────────────────────────────────────────────────────────────────────────────────────────
// A ALÍQUOTA CUMULATIVA DE PIS/COFINS (spec v2 §22, fatia 6d — DP-S3).
//
// Módulo PURO: recebe os sets já carregados e resolve por vigência. Espelha `aliquotas-nominais.ts`
// de propósito — dois resolvedores de catálogo com formas diferentes divergiriam no primeiro detalhe.
//
// POR QUE ELE EXISTE
// No Lucro Real o motor assume PIS/COFINS NÃO-CUMULATIVO (9,25% com crédito). O art. 10 da Lei 10.833
// mantém CUMULATIVAS (3,65%, SEM crédito) várias receitas de serviço — telecom, saúde, educação, call
// center, hotelaria, TI, construção por empreitada. O enquadramento é juízo do CONTADOR: o caso passa a
// ter `pisCofinsCumulativo`, e quando ele é verdadeiro é ESTA alíquota que vale.
//
// ⚠ POR QUE NÃO SE LÊ O SET DO PRESUMIDO, QUE JÁ TEM O MESMO NÚMERO (§22.2)
// `PRESUMIDO-LEI-9249` traz pis 0,65% e cofins 3%, e reusá-lo seria o caminho curto. O `fonte_legal`
// daquele set cita Lei 9.249 (presunção de IR), Lei 9.430, LC 224/2025 e Lei 12.814 — nenhuma delas
// cria a alíquota cumulativa. Um caso de Lucro Real auditado apontaria para a lei do imposto de renda.
// Fonte única do VALOR perde para fonte única do SIGNIFICADO.
// ──────────────────────────────────────────────────────────────────────────────────────────────────
import { Rate } from './money'
import type { SetCatalogo } from './preco-catalogo'

export const CODE_PISCOFINS_CUMULATIVO = 'PISCOFINS-CUMULATIVO-LEI-9718'

export const CHAVE_PIS = 'PIS'
export const CHAVE_COFINS = 'COFINS'

export interface PisCofinsCumulativoResolvido {
  /** soma pis+cofins como fração (0,0365) — é assim que o motor consome alíquota */
  total: Rate
  /** `code@version` — a proveniência que vai para o snapshot (§19) */
  ruleVersion: string
}

export class PisCofinsCumulativoIndisponivel extends Error {
  constructor(public readonly motivo: string) {
    super(
      'O caso foi marcado como PIS/COFINS cumulativo, mas a alíquota cumulativa não está disponível '
      + `no catálogo: ${motivo}. O cálculo não pode continuar sem ela.`,
    )
    this.name = 'PisCofinsCumulativoIndisponivel'
  }
}

function cobre(set: SetCatalogo, data: string): boolean {
  if (set.validFrom && data < set.validFrom) return false
  if (set.validTo && data > set.validTo) return false
  return true
}

function pctDaLinha(chave: string, valueJson: unknown): number {
  const v = valueJson as Record<string, unknown> | null
  if (!v || typeof v !== 'object') throw new PisCofinsCumulativoIndisponivel(`${chave} sem value_json`)
  const bruto = v.aliquotaPct
  // String decimal com PONTO — a convenção do catálogo. Número solto não passa: float não atravessa
  // fronteira de dado fiscal (mesma regra do resto do módulo).
  if (typeof bruto !== 'string' || !/^\d+(\.\d+)?$/.test(bruto)) {
    throw new PisCofinsCumulativoIndisponivel(`${chave}: aliquotaPct inválida (${String(bruto)})`)
  }
  const pct = Number(bruto)
  if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
    throw new PisCofinsCumulativoIndisponivel(`${chave}: fora da faixa (${bruto})`)
  }
  return pct
}

/**
 * Resolve a alíquota cumulativa vigente na data. Set ausente ou incompleto é ERRO, nunca silêncio:
 * cair de volta para 9,25% devolveria o número que o usuário acabou de dizer que está errado — e sem
 * avisar. Meio-caminho é pior que ausência (mesma regra do §17.3).
 */
export function resolverPisCofinsCumulativo(
  sets: SetCatalogo[], data: string,
): PisCofinsCumulativoResolvido {
  const aplicaveis = sets.filter((s) => s.status === 'publicado' && cobre(s, data))
  if (aplicaveis.length === 0) {
    throw new PisCofinsCumulativoIndisponivel(`nenhum set publicado vigente em ${data}`)
  }
  const vencedor = aplicaveis.reduce((a, b) => (b.version > a.version ? b : a))
  const ruleVersion = `${vencedor.code}@${vencedor.version}`
  const porChave = new Map(vencedor.linhas.map((l) => [l.key, l.valueJson]))

  const faltando = [CHAVE_PIS, CHAVE_COFINS].filter((k) => !porChave.has(k))
  if (faltando.length > 0) {
    throw new PisCofinsCumulativoIndisponivel(`${ruleVersion}: faltam as chaves ${faltando.join(', ')}`)
  }

  const pct = pctDaLinha(CHAVE_PIS, porChave.get(CHAVE_PIS)) + pctDaLinha(CHAVE_COFINS, porChave.get(CHAVE_COFINS))
  // Percentual → FRAÇÃO, que é como o Rate representa alíquota. O `toFixed(10)` não é enfeite: 0.65+3
  // em ponto flutuante dá 3.6500000000000004, e resíduo de float não entra em alíquota fiscal.
  return { total: Rate.fromFractionString((pct / 100).toFixed(10)), ruleVersion }
}
