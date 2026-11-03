// Resolvedor de REGRAS TRIBUTÁRIAS por VIGÊNCIA (REQ-010 da spec precificacao-tributaria). PURO/testável.
// Reusa o catálogo normativo do módulo (parameter_sets versionados por valid_from/valid_to, publicado e
// imutável) — SEM criar uma segunda fonte de verdade. Não guarda a alíquota do IBS/CBS (dinâmica, vem da
// Calculadora oficial) nem a do ISS/PIS-COFINS (por cliente): o catálogo guarda a ESTRUTURA da regra por
// data — quais tributos incidem, o `modo` (INCLUDED/OUTSIDE), a `recuperabilidade` e a FONTE da alíquota.
// A alíquota concreta é resolvida na borda (Calculadora / input do cliente / catálogo).

import { Rate, RATE_SCALE, divRound } from './money'
import type { ModoTributo, Recuperabilidade, EspecTributo } from './preco-engine'

const RATE_UNIT = BigInt(10) ** RATE_SCALE // 100% em escala 10

/** De onde sai a alíquota do tributo (a spec proíbe hard-code de alíquota de produção). */
export type FonteAliquota = 'catalogo' | 'calculadora' | 'input'

/** Regra tributária resolvida do catálogo (a alíquota só vem preenchida quando fonte='catalogo'). */
export interface RegraTributo {
  codigo: string
  modo: ModoTributo
  recuperabilidade: Recuperabilidade
  fonteAliquota: FonteAliquota
  aliquota?: Rate // presente só quando fonteAliquota='catalogo'
  // Fator de VIGÊNCIA (ADCT 128): fração da alíquota vigente no período (ex.: ISS ×0,9 em 2029). Multiplica a
  // alíquota resolvida. Default 1,0 (sem redução). Só faz sentido no lado velho (o IBS/CBS já phasa na API).
  fatorVigencia: Rate
  ruleVersion: string // "code@version" — auditável (NFR-002)
}

/** Um parameter_set do catálogo + suas linhas (o adapter Supabase monta isto). */
export interface SetCatalogo {
  code: string
  version: number
  status: string // 'rascunho' | 'publicado' | 'substituido' | 'revogado'
  validFrom: string | null // 'YYYY-MM-DD'
  validTo: string | null
  linhas: Array<{ key: string; valueJson: unknown }>
}

export class RegraTributoInvalida extends Error {
  constructor(public readonly code: string, msg: string) {
    super(`${code}: ${msg}`)
    this.name = 'RegraTributoInvalida'
  }
}

const MODOS: ModoTributo[] = ['INCLUDED', 'OUTSIDE']
const RECUPS: Recuperabilidade[] = ['RECUPERAVEL', 'NAO_RECUPERAVEL', 'CONDICIONAL']
const FONTES: FonteAliquota[] = ['catalogo', 'calculadora', 'input']
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

function obj(v: unknown): Record<string, unknown> | undefined {
  return v !== null && typeof v === 'object' ? (v as Record<string, unknown>) : undefined
}

/** Vigência cobre a data? valid_from/valid_to null = aberto. Comparação lexical de 'YYYY-MM-DD' é segura. */
function cobre(set: SetCatalogo, data: string): boolean {
  if (set.validFrom && data < set.validFrom) return false
  if (set.validTo && data > set.validTo) return false
  return true
}

/**
 * Escolhe o parameter_set PUBLICADO cuja vigência cobre `dataOperacao` (maior version se houver sobreposição)
 * e devolve as regras tributárias dele. Erro NO_TAX_RULE_FOR_DATE (§9) se nenhum cobrir a data.
 */
export function resolverRegrasTributo(sets: SetCatalogo[], dataOperacao: string): RegraTributo[] {
  if (!ISO_DATE.test(dataOperacao)) {
    throw new RegraTributoInvalida('INCOMPLETE_TAX_CONTEXT', `data inválida: ${dataOperacao}`)
  }
  const aplicaveis = sets.filter((s) => s.status === 'publicado' && cobre(s, dataOperacao))
  if (aplicaveis.length === 0) {
    throw new RegraTributoInvalida('NO_TAX_RULE_FOR_DATE', `sem regra tributária publicada vigente em ${dataOperacao}`)
  }
  const vencedor = aplicaveis.reduce((a, b) => (b.version > a.version ? b : a))
  return vencedor.linhas.map((linha) => parseRegra(linha.key, linha.valueJson, `${vencedor.code}@${vencedor.version}`))
}

function parseRegra(codigo: string, valueJson: unknown, ruleVersion: string): RegraTributo {
  const v = obj(valueJson)
  if (!v) throw new RegraTributoInvalida('INCOMPLETE_TAX_CONTEXT', `regra ${codigo} sem value_json`)
  const modo = v.modo as ModoTributo
  const recuperabilidade = v.recuperabilidade as Recuperabilidade
  const fonteAliquota = v.fonteAliquota as FonteAliquota
  if (!MODOS.includes(modo)) throw new RegraTributoInvalida('INCOMPLETE_TAX_CONTEXT', `modo inválido em ${codigo}: ${String(v.modo)}`)
  if (!RECUPS.includes(recuperabilidade)) throw new RegraTributoInvalida('INCOMPLETE_TAX_CONTEXT', `recuperabilidade inválida em ${codigo}`)
  if (!FONTES.includes(fonteAliquota)) throw new RegraTributoInvalida('INCOMPLETE_TAX_CONTEXT', `fonteAliquota inválida em ${codigo}`)

  let aliquota: Rate | undefined
  if (fonteAliquota === 'catalogo') {
    if (typeof v.aliquota !== 'string') {
      throw new RegraTributoInvalida('INVALID_TAX_RATE', `fonte 'catalogo' exige aliquota (fração) em ${codigo}`)
    }
    try {
      aliquota = Rate.fromFractionString(v.aliquota) // relança lixo (ex.: '10%', 'abc') como erro de domínio §9
    } catch {
      throw new RegraTributoInvalida('INVALID_TAX_RATE', `aliquota inválida em ${codigo}: ${v.aliquota}`)
    }
    // faixa: alíquota de tributo tem de estar em [0, 100%] (barra typo tipo '-0.10' ou '1.5' que passariam pelo parse)
    if (aliquota.scaled < BigInt(0) || aliquota.scaled > RATE_UNIT) {
      throw new RegraTributoInvalida('INVALID_TAX_RATE', `aliquota fora de [0, 100%] em ${codigo}: ${v.aliquota}`)
    }
  }

  // fatorVigencia opcional (default 1,0); fração em [0, 1] (é uma REDUÇÃO da alíquota vigente — ADCT 128)
  let fatorVigencia = Rate.fromFractionString('1')
  if (v.fatorVigencia !== undefined) {
    if (typeof v.fatorVigencia !== 'string') {
      throw new RegraTributoInvalida('INVALID_TAX_RATE', `fatorVigencia deve ser fração (string) em ${codigo}`)
    }
    try {
      fatorVigencia = Rate.fromFractionString(v.fatorVigencia)
    } catch {
      throw new RegraTributoInvalida('INVALID_TAX_RATE', `fatorVigencia inválido em ${codigo}: ${v.fatorVigencia}`)
    }
    if (fatorVigencia.scaled < BigInt(0) || fatorVigencia.scaled > RATE_UNIT) {
      throw new RegraTributoInvalida('INVALID_TAX_RATE', `fatorVigencia fora de [0, 1] em ${codigo}: ${v.fatorVigencia}`)
    }
  }

  return { codigo, modo, recuperabilidade, fonteAliquota, aliquota, fatorVigencia, ruleVersion }
}

/** Resolve a alíquota concreta de cada regra e monta o EspecTributo[] que o motor consome. `dinamicas` traz a
 *  alíquota resolvida na borda (Calculadora/input) por código; regras 'catalogo' já trazem a sua. */
export function montarEspecTributos(regras: RegraTributo[], dinamicas: Record<string, Rate> = {}): EspecTributo[] {
  return regras.map((r) => {
    const base = r.fonteAliquota === 'catalogo' ? r.aliquota : dinamicas[r.codigo]
    if (!base) {
      throw new RegraTributoInvalida('INCOMPLETE_TAX_CONTEXT', `alíquota de ${r.codigo} (fonte ${r.fonteAliquota}) não fornecida`)
    }
    // aplica o fator de vigência (ADCT 128): alíquota efetiva = base × fatorVigencia (1 arredondamento)
    const aliquota = r.fatorVigencia.scaled === RATE_UNIT
      ? base
      : Rate.fromScaled(divRound(base.scaled * r.fatorVigencia.scaled, RATE_UNIT))
    return { codigo: r.codigo, aliquota, modo: r.modo, recuperabilidade: r.recuperabilidade, ruleVersion: r.ruleVersion }
  })
}
