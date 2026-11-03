// Contratos canônicos (enums/tipos) do MOTOR tributário — lib real (S9a), promovida do seed
// _reference/contracts.ts (gap-probe do S0). Vocabulário compartilhado por todo o motor. NÃO contém
// alíquota/faixa/regra jurídica — só tipos. Os VALORES normativos vivem em parameter_sets/regra_versoes
// (catálogo do S8), nunca aqui (§2.3 do 21-tax-engine-spec).

// ── Regimes e status ────────────────────────────────────────────────────────
export type TaxRegime = 'simples' | 'presumido' | 'real'

export type CompletenessStatus = 'incompleto' | 'suficiente' | 'completo'
export type EligibilityStatus = 'eligible' | 'ineligible' | 'undetermined'
export type RecommendationStatus = 'recomendavel' | 'condicionado' | 'inelegivel' | 'incompleto'

// ── Tributos ────────────────────────────────────────────────────────────────
export const TAX_CODES_ATUAIS = [
  'IRPJ', 'IRPJ_ADICIONAL', 'CSLL', 'PIS', 'COFINS', 'ICMS', 'FCP', 'ICMS_ST',
  'DIFAL', 'ISS', 'IPI', 'CPP', 'RAT_GILRAT', 'TERCEIROS', 'CPRB',
] as const
export const TAX_CODES_REFORMA = ['CBS', 'IBS_UF', 'IBS_MUN', 'IS'] as const
export type TaxCode = (typeof TAX_CODES_ATUAIS)[number] | (typeof TAX_CODES_REFORMA)[number]

export type TributoNatureza = 'debito' | 'credito' | 'retencao' | 'informativo'

// ── Regras normativas ───────────────────────────────────────────────────────
export type ScopeLevel = 'global' | 'empresa' | 'atividade' | 'item' | 'operacao'

export type EffectType =
  | 'aliquota_padrao' | 'isencao' | 'nao_incidencia' | 'aliquota_zero'
  | 'reducao_base' | 'reducao_aliquota' | 'substituicao_tributaria' | 'diferimento'
  | 'monofasico' | 'credito_presumido' | 'credito_percentual' | 'credito_vedado'
  | 'credito_condicionado' | 'regime_especifico' | 'fixed_amount' | 'custom_strategy'

// Os 16 effect_type em runtime (= CHECK da 0254). `satisfies` garante que todo elemento é um EffectType
// (sem typo/extra); a asserção _CoberturaEffectType abaixo falha a compilação se o union ganhar um valor
// que não esteja aqui — mantém array e union em sincronia (usado pelo motor p/ particionar handlers).
export const EFFECT_TYPES = [
  'aliquota_padrao', 'isencao', 'nao_incidencia', 'aliquota_zero',
  'reducao_base', 'reducao_aliquota', 'substituicao_tributaria', 'diferimento',
  'monofasico', 'credito_presumido', 'credito_percentual', 'credito_vedado',
  'credito_condicionado', 'regime_especifico', 'fixed_amount', 'custom_strategy',
] as const satisfies readonly EffectType[]
type _CoberturaEffectType = EffectType extends (typeof EFFECT_TYPES)[number] ? true : never
export const _EFFECT_TYPES_COMPLETO: _CoberturaEffectType = true

export type RuleStatus = 'rascunho' | 'publicado' | 'substituido' | 'revogado'

// ── Crédito ─────────────────────────────────────────────────────────────────
export type CreditStatus = 'confirmado' | 'estimado' | 'condicionado' | 'vedado' | 'nao_analisado'

// ── Operação ────────────────────────────────────────────────────────────────
export type ClienteTipo = 'b2b' | 'b2c' | 'desconhecido'
export type Direcao = 'entrada' | 'saida'
export type FornecedorRegime = 'simples' | 'regular' | 'desconhecido'

// ── Precedência de especificidade (RN-003): operacao > item > atividade > empresa > global ──
export const SPECIFICITY: Record<ScopeLevel, number> = {
  operacao: 5,
  item: 4,
  atividade: 3,
  empresa: 2,
  global: 1,
}
