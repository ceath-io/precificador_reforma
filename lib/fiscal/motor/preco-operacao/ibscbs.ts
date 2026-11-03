// IBS e CBS SEPARADOS a partir de um `ResultadoRTC` da Calculadora oficial (spec v2 §5.2/§6) — PURO (sem I/O).
// A Calculadora é a FONTE AUTORITATIVA da alíquota do ano (REQ-010 v1: nunca hard-code); como IBS/CBS é LINEAR
// na base no regime-geral, UMA resposta numa base de referência dá as alíquotas efetivas: ibs = vIBS ÷ base e
// cbs = vCBS ÷ base. O catálogo de comércio tem IBS e CBS em linhas SEPARADAS (decisão do Mauro) e a tela (§6)
// mostra os dois — por isso DUAS Rates da MESMA resposta (nunca duas chamadas: mesma base, mesmo phasing).
// Aritmética (G02/ADR-PT-006): cada alíquota = UMA divisão exata `divRound(valor.minor × RATE_UNIT, base.minor)`
// (half-up na 10ª casa); `total` = SOMA EXATA em scaled (nunca re-dividir). Nota: por somar dois arredondados,
// `total` pode diferir em 1e-10 do combinado `(vIBS+vCBS) ÷ base` de `aliqEfetivaIbsCbs` (uma divisão da soma)
// — ambos legítimos; a fonte da tela nova é esta (IBS|CBS separados, total = soma das linhas, G04).
// Erro de domínio `IbsCbsInvalido('RTC_BASE_ZERO')` quando base ≤ 0: resposta inutilizável → falha ALTO (v1 §12),
// nunca alíquota 0 silenciosa.
import { Money, Rate, RATE_SCALE, divRound } from '../money'
import type { ResultadoRTC } from '../reforma-rtc'
import type { AliquotasIbsCbs } from './tipos'

const RATE_UNIT = BigInt(10) ** RATE_SCALE // 100% em escala 10

export class IbsCbsInvalido extends Error {
  constructor(public readonly code: string, msg: string) {
    super(`${code}: ${msg}`)
    this.name = 'IbsCbsInvalido'
  }
}

// O TIPO do retorno mora no contrato (tipos.ts — fonte única); re-exportado aqui p/ os consumidores existentes
// (_lib/precificacao.ts importa deste arquivo).
export type { AliquotasIbsCbs }

/** valor ÷ base como fração escala 10 — UMA divisão, half-up (G02). */
function fracaoDaBase(valor: Money, base: Money): Rate {
  return Rate.fromScaled(divRound(valor.minor * RATE_UNIT, base.minor))
}

/** ibs = vIBS ÷ base, cbs = vCBS ÷ base (cada uma com UMA divisão), total = ibs + cbs (soma exata em scaled). */
export function aliquotasDeResultadoRTC(res: ResultadoRTC): AliquotasIbsCbs {
  const base = Money.fromDecimalString(res.baseCalculo)
  if (base.minor <= BigInt(0)) {
    throw new IbsCbsInvalido('RTC_BASE_ZERO', `calculadora devolveu base ${res.baseCalculo} (≤ 0) — alíquota indeterminável`)
  }
  const ibs = fracaoDaBase(Money.fromDecimalString(res.vIBS), base)
  const cbs = fracaoDaBase(Money.fromDecimalString(res.vCBS), base)
  return { ibs, cbs, total: Rate.fromScaled(ibs.scaled + cbs.scaled) }
}
