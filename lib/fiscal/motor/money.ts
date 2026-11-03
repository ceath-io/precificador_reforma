// Aritmética monetária EXATA do motor (S9a). Promovido do seed _reference/money.ts — G02 CONFIRMADO
// por Mauro (21-ago): Money = inteiro de unidades menores (CENTAVOS, escala 2); Rate = fração escala 10
// (numeric(18,10)); arredondamento HALF-UP (away from zero) explícito. SEM float autoritativo (NFR-007).
// Quando um cálculo precisa de mais casas no meio, trabalha-se em bigint de escala alta e arredonda a
// centavos no VALOR de cada linha. Composição (G04 — DECIDIDO por Mauro, 22-ago): arredonda 1× por linha,
// half-up; somas de documento/período NÃO re-arredondam ⇒ soma das linhas = total consolidado (§15/§27,
// bate a R$ 0,00 nas fixtures). Rateio de um único valor entre itens usa MAIOR-RESTO (partes somam o todo,
// sem drift). Tributo com regra de arredondamento própria entra pelo rule/parameter set e sobrepõe o
// padrão (§4). O ponto de arredondamento de cada linha é gravado na memória de cálculo (§14).

export const MONEY_SCALE = BigInt(2) // centavos
export const RATE_SCALE = BigInt(10) // 0.28 = 28% ; 10 casas
const MONEY_UNIT = BigInt(10) ** MONEY_SCALE // 100
const RATE_UNIT = BigInt(10) ** RATE_SCALE // 10_000_000_000

export type RoundingMode = 'half_up' | 'half_even' | 'trunc'

/** Divisão inteira a/b (b>0) com modo de arredondamento; half-up = away from zero. */
export function divRound(a: bigint, b: bigint, mode: RoundingMode = 'half_up'): bigint {
  if (b <= BigInt(0)) throw new Error('divRound: divisor deve ser > 0')
  const neg = a < BigInt(0)
  const aa = neg ? -a : a
  const q = aa / b
  const r = aa % b
  let rounded = q
  if (mode === 'trunc') {
    rounded = q
  } else {
    const twice = r * BigInt(2)
    if (twice > b) rounded = q + BigInt(1)
    else if (twice < b) rounded = q
    else {
      if (mode === 'half_up') rounded = q + BigInt(1)
      else rounded = q % BigInt(2) === BigInt(0) ? q : q + BigInt(1) // half_even
    }
  }
  return neg ? -rounded : rounded
}

// ── Money ───────────────────────────────────────────────────────────────────
export class Money {
  /** unidades menores (centavos). */
  readonly minor: bigint
  private constructor(minor: bigint) {
    this.minor = minor
  }
  static fromMinor(minor: bigint): Money {
    return new Money(minor)
  }
  /** de string decimal "1234.56" ou "1234,56" (PT-BR ou EN) — exato, sem float. */
  static fromDecimalString(s: string): Money {
    const t = s.trim().replace(/\s/g, '')
    const norm = t.replace(',', '.')
    const neg = norm.startsWith('-')
    const body = neg ? norm.slice(1) : norm
    if (!/^\d+(\.\d+)?$/.test(body)) throw new Error(`Money.fromDecimalString inválido: ${s}`)
    const [int, frac = ''] = body.split('.')
    const frac2 = (frac + '00').slice(0, 2) // trunca/preenche p/ 2 casas
    let minor = BigInt(int) * MONEY_UNIT + BigInt(frac2)
    if (frac.length > 2) {
      const nextDigit = frac.charCodeAt(2) - 48
      if (nextDigit >= 5) minor += BigInt(1) // arredonda a 3ª casa (half-up)
    }
    return new Money(neg ? -minor : minor)
  }
  /** de number — SOMENTE para dados de entrada não-autoritativos; arredonda a 2 casas.
   *  Usa n.toString() (repr decimal completa, sem arredondamento intermediário) e deixa
   *  fromDecimalString fazer o ÚNICO half-up — evita o double-round de toFixed(4) (ex.: 1.00495
   *  → 1.00, não 1.01). number em notação exponencial (magnitude extrema) é rejeitado (não-monetário). */
  static fromNumberUnsafe(n: number): Money {
    if (!Number.isFinite(n)) throw new Error('Money.fromNumberUnsafe: número inválido')
    return Money.fromDecimalString(n.toString())
  }
  static zero(): Money {
    return new Money(BigInt(0))
  }
  add(o: Money): Money {
    return new Money(this.minor + o.minor)
  }
  sub(o: Money): Money {
    return new Money(this.minor - o.minor)
  }
  neg(): Money {
    return new Money(-this.minor)
  }
  /** aplica uma taxa (fração escala 10) com arredondamento — resultado em centavos. */
  applyRate(rate: Rate, mode: RoundingMode = 'half_up'): Money {
    return new Money(divRound(this.minor * rate.scaled, RATE_UNIT, mode))
  }
  eq(o: Money): boolean {
    return this.minor === o.minor
  }
  lt(o: Money): boolean {
    return this.minor < o.minor
  }
  gt(o: Money): boolean {
    return this.minor > o.minor
  }
  toDecimalString(): string {
    const neg = this.minor < BigInt(0)
    const a = neg ? -this.minor : this.minor
    const int = a / MONEY_UNIT
    const frac = (a % MONEY_UNIT).toString().padStart(Number(MONEY_SCALE), '0')
    return `${neg ? '-' : ''}${int}.${frac}`
  }
}

/** Soma exata de uma lista de Money (associativa, sem drift). */
export function sumMoney(values: Money[]): Money {
  return values.reduce((acc, v) => acc.add(v), Money.zero())
}

// ── Rate ────────────────────────────────────────────────────────────────────
export class Rate {
  /** fração escalada por 1e10 (0.28 → 2_800_000_000). */
  readonly scaled: bigint
  private constructor(scaled: bigint) {
    this.scaled = scaled
  }
  static fromScaled(scaled: bigint): Rate {
    return new Rate(scaled)
  }
  /** de fração string "0.28" (= 28%). */
  static fromFractionString(s: string): Rate {
    const t = s.trim().replace(',', '.')
    const neg = t.startsWith('-')
    const body = neg ? t.slice(1) : t
    if (!/^\d+(\.\d+)?$/.test(body)) throw new Error(`Rate.fromFractionString inválido: ${s}`)
    const [int, frac = ''] = body.split('.')
    const frac10 = (frac + '0'.repeat(Number(RATE_SCALE))).slice(0, Number(RATE_SCALE))
    let scaled = BigInt(int) * RATE_UNIT + BigInt(frac10 || '0')
    // half-up na 11ª casa (não trunca em silêncio além da escala 10 — coerente com o resto do módulo).
    if (frac.length > Number(RATE_SCALE) && frac.charCodeAt(Number(RATE_SCALE)) - 48 >= 5) {
      scaled += BigInt(1)
    }
    return new Rate(neg ? -scaled : scaled)
  }
  /** de percentual (28 → 0.28). */
  static fromPercent(percent: bigint): Rate {
    return new Rate(divRound(percent * RATE_UNIT, BigInt(100)))
  }
}
