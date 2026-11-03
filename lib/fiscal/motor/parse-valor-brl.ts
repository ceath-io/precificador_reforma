// Parse de valor monetário digitado por humano (pt-BR) → number. PURO e testável. Fica no servidor (a action
// chama), porque o client mandava um Number() ingênuo que assumia todo ponto = milhar e corrompia "1000.50"
// (ponto decimal, hábito/colar de Excel) em 100050 — base 100x inflada enviada silenciosamente à API oficial.
//
// Regras (determinísticas):
//  • tem vírgula  → pt-BR clássico: vírgula é decimal, ponto é milhar → remove pontos, vírgula vira ponto.
//  • sem vírgula, com ponto → ambíguo: só tratamos como MILHAR quando casa o padrão de agrupamento
//    \d{1,3}(\.\d{3})+ (ex.: "1.000", "1.234.567"); caso contrário o ponto é DECIMAL ("1000.50", "99.90").
//  • valida o resultado contra ^\d+(\.\d+)?$ e rejeita (throw) entrada ambígua/suja em vez de mangar em silêncio.

export class ValorInvalido extends Error {
  constructor(bruto: string) {
    super(`VALOR_INVALIDO: ${bruto}`)
    this.name = 'ValorInvalido'
  }
}

export function parseValorBrl(bruto: string): number {
  let s = bruto.trim().replace(/\s+/g, '').replace(/^r\$/i, '')
  if (!s) throw new ValorInvalido(bruto)

  if (s.includes(',')) {
    s = s.replace(/\./g, '').replace(',', '.') // vírgula = decimal, ponto = milhar
  } else if (s.includes('.') && /^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, '') // ponto como agrupamento de milhar ("1.000" → 1000); senão fica como decimal
  }

  if (!/^\d+(\.\d+)?$/.test(s)) throw new ValorInvalido(bruto)
  const n = Number(s)
  if (!Number.isFinite(n)) throw new ValorInvalido(bruto)
  return n
}
