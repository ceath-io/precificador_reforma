// ──────────────────────────────────────────────────────────────────────────────────────────────────
// AS ALÍQUOTAS NOMINAIS DE IBS/CBS (spec v2 §17) — parte PURA.
//
// Em 15-set-2026 a Calculadora oficial parou de devolver a alíquota de 2027 em diante e passou a EXIGIR
// que o chamador a informe. Não é capricho: não existe alíquota fixada em lei para 2027 — quem fixa é o
// Senado (ADCT art. 130; LC 214/2025 art. 18) e o prazo legal é 15/12/2026. A API parou de adivinhar.
//
// Consequência: a autoridade da alíquota mudou de lugar. Agora ela é do CATÁLOGO (`parameter_sets`,
// versionado por vigência, com fonte declarada) — nunca do código (REQ-010). Este módulo só RESOLVE o
// que o catálogo disser; ele não conhece nenhum percentual.
//
// A AUSÊNCIA é significativa e é o mecanismo do bloqueio (§17.4): ano ≥ 2027 sem linha no catálogo
// significa "o Senado ainda não fixou", e a coluna daquele ano NÃO chama a API — sai com motivo próprio,
// determinístico, que não se confunde com "a Calculadora caiu".
// ──────────────────────────────────────────────────────────────────────────────────────────────────
import type { SetCatalogo } from './preco-catalogo'
import type { AliquotasNominaisRTC } from './reforma-rtc'

/** Código do parameter_set (seed 0330). */
export const CODE_ALIQUOTAS_NOMINAIS = 'PRECIFICACAO-ALIQUOTAS-NOMINAIS-IBSCBS'

/** As três chaves do set — os mesmos três campos que a API exige juntos. */
export const CHAVE_CBS = 'CBS'
export const CHAVE_IBS_ESTADUAL = 'IBS_ESTADUAL'
export const CHAVE_IBS_MUNICIPAL = 'IBS_MUNICIPAL'

/** Natureza de cada percentual — o documento precisa distinguir o que é LEI do que é CENÁRIO (§17.3). */
export type NaturezaAliquota = 'lei' | 'cenario'

export interface AliquotaNominal {
  /** percentual no formato da API: 9.11 = 9,11% */
  valorPct: number
  natureza: NaturezaAliquota
  fonte: string
}

export interface AliquotasNominaisResolvidas {
  cbs: AliquotaNominal
  ibsEstadual: AliquotaNominal
  ibsMunicipal: AliquotaNominal
  /** "code@version" — auditável (NFR-002), igual às regras de tributo */
  ruleVersion: string
  /** o que a API recebe */
  paraApi: AliquotasNominaisRTC
}

export class AliquotaNominalInvalida extends Error {
  constructor(public readonly code: string, msg: string) {
    super(`${code}: ${msg}`)
    this.name = 'AliquotaNominalInvalida'
  }
}

/**
 * O ano não tem alíquota fixada e por isso NÃO PODE ser calculado. É erro de NEGÓCIO, não de
 * infraestrutura: determinístico, sem rede, e com um texto que o cliente final entende — ele vai parar
 * no `motivo` da coluna, no snapshot e no PDF.
 */
export class AliquotaNaoFixadaError extends Error {
  constructor(public readonly ano: number) {
    super(
      `A alíquota de IBS/CBS de ${ano} ainda não foi fixada pelo Senado Federal `
      + '(prazo legal: 15/12/2026). Este ano não pode ser calculado até lá.',
    )
    this.name = 'AliquotaNaoFixadaError'
  }
}

function obj(v: unknown): Record<string, unknown> | undefined {
  return v !== null && typeof v === 'object' ? (v as Record<string, unknown>) : undefined
}

function cobre(set: SetCatalogo, data: string): boolean {
  if (set.validFrom && data < set.validFrom) return false
  if (set.validTo && data > set.validTo) return false
  return true
}

function parseLinha(chave: string, valueJson: unknown): AliquotaNominal {
  const v = obj(valueJson)
  if (!v) throw new AliquotaNominalInvalida('INCOMPLETE_TAX_CONTEXT', `${chave} sem value_json`)

  // String decimal com PONTO, como a API recebe. Não aceita número solto: a convenção do catálogo é
  // string (o mesmo motivo do resto do módulo — float não atravessa fronteira de dado fiscal).
  const bruto = v.aliquotaPct
  if (typeof bruto !== 'string' || !/^\d+(\.\d+)?$/.test(bruto)) {
    throw new AliquotaNominalInvalida('INVALID_TAX_RATE', `${chave}: aliquotaPct inválida (${String(bruto)})`)
  }
  const valorPct = Number(bruto)
  if (!Number.isFinite(valorPct) || valorPct < 0 || valorPct > 100) {
    throw new AliquotaNominalInvalida('INVALID_TAX_RATE', `${chave}: fora da faixa (${bruto})`)
  }

  const natureza = v.natureza
  if (natureza !== 'lei' && natureza !== 'cenario') {
    throw new AliquotaNominalInvalida('INCOMPLETE_TAX_CONTEXT', `${chave}: natureza inválida (${String(natureza)})`)
  }
  const fonte = typeof v.fonte === 'string' && v.fonte.trim() !== '' ? v.fonte : ''
  if (!fonte) {
    // Sem fonte o número é indefensável num documento assinado — e o §17.3 exige que ela seja citável.
    throw new AliquotaNominalInvalida('INCOMPLETE_TAX_CONTEXT', `${chave}: sem fonte declarada`)
  }
  return { valorPct, natureza, fonte }
}

/**
 * Resolve as três alíquotas nominais vigentes na data. Devolve `null` quando NENHUM set publicado cobre
 * a data — e esse null é informação, não falha: significa "ainda não fixada" (§17.4).
 * Set que cobre a data mas está incompleto é ERRO (meio-caminho é pior que ausência).
 */
export function resolverAliquotasNominais(
  sets: SetCatalogo[], dataOperacao: string,
): AliquotasNominaisResolvidas | null {
  const aplicaveis = sets.filter((s) => s.status === 'publicado' && cobre(s, dataOperacao))
  if (aplicaveis.length === 0) return null

  const vencedor = aplicaveis.reduce((a, b) => (b.version > a.version ? b : a))
  const ruleVersion = `${vencedor.code}@${vencedor.version}`
  const porChave = new Map(vencedor.linhas.map((l) => [l.key, l.valueJson]))

  const faltando = [CHAVE_CBS, CHAVE_IBS_ESTADUAL, CHAVE_IBS_MUNICIPAL].filter((k) => !porChave.has(k))
  if (faltando.length > 0) {
    // Os três são obrigatórios JUNTOS na API: um set pela metade produziria um 422 confuso lá na frente.
    throw new AliquotaNominalInvalida(
      'INCOMPLETE_TAX_CONTEXT', `${ruleVersion}: faltam as chaves ${faltando.join(', ')}`,
    )
  }

  const cbs = parseLinha(CHAVE_CBS, porChave.get(CHAVE_CBS))
  const ibsEstadual = parseLinha(CHAVE_IBS_ESTADUAL, porChave.get(CHAVE_IBS_ESTADUAL))
  const ibsMunicipal = parseLinha(CHAVE_IBS_MUNICIPAL, porChave.get(CHAVE_IBS_MUNICIPAL))

  return {
    cbs,
    ibsEstadual,
    ibsMunicipal,
    ruleVersion,
    paraApi: { cbs: cbs.valorPct, ibsEstadual: ibsEstadual.valorPct, ibsMunicipal: ibsMunicipal.valorPct },
  }
}
