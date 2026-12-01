/**
 * Motor de preço em camadas — reproduz os Cenários A–E da spec (precificacao-tributaria) AO CENTAVO.
 * Entradas comuns: custo 80, comissão 5%, cartão 2%, fixas 8%, margem 20%.
 */
import {
  formarPreco, custoComprador, debitoValorAgregado, PrecoInvalido,
  type EspecTributo,
} from '@/lib/fiscal/motor/preco-engine'
import { Money, Rate } from '@/lib/fiscal/motor/money'

const m = (s: string) => Money.fromDecimalString(s)
const r = (s: string) => Rate.fromFractionString(s)
const COMERCIAL = { comissaoRate: r('0.05'), taxaFinanceiraRate: r('0.02'), rateioFixasRate: r('0.08'), margemAlvoRate: r('0.20') }
const trib = (o: Partial<EspecTributo> & { modo: EspecTributo['modo'] }): EspecTributo => ({
  codigo: o.codigo ?? 'T', aliquota: o.aliquota ?? r('0.10'), modo: o.modo,
  recuperabilidade: o.recuperabilidade ?? 'RECUPERAVEL', ruleVersion: o.ruleVersion ?? 'didatico-v0',
})

describe('Cenário A — LEGACY (tributo no divisor)', () => {
  it('preço 145,45 (tributo 10% INCLUDED)', () => {
    const res = formarPreco({ custo: m('80.00'), ...COMERCIAL, tributos: [trib({ codigo: 'LEGADO', modo: 'INCLUDED', recuperabilidade: 'NAO_RECUPERAVEL' })] })
    expect(res.estrategia).toBe('LEGACY_INCLUDED_TAX')
    expect(res.precoEconomico.toDecimalString()).toBe('145.45')
    expect(res.totalOperacao.toDecimalString()).toBe('145.45') // tributo já dentro
    expect(res.totalTributos.toDecimalString()).toBe('0.00') // nada por fora
  })
})

describe('Cenário B — IVA por fora', () => {
  const res = formarPreco({ custo: m('80.00'), ...COMERCIAL, tributos: [trib({ codigo: 'IBSCBS', modo: 'OUTSIDE' })] })
  it('preço econômico 123,08 · tributo 12,31 · total 135,38 (NÃO 135,39)', () => {
    expect(res.estrategia).toBe('IVA_OUTSIDE')
    expect(res.precoEconomico.toDecimalString()).toBe('123.08')
    expect(res.tributos[0].valor.toDecimalString()).toBe('12.31')
    expect(res.totalTributos.toDecimalString()).toBe('12.31')
    expect(res.totalOperacao.toDecimalString()).toBe('135.38') // borda: precisão interna preserva o centavo
  })

  it('Cenário C — comprador com crédito integral → custo líquido 123,08', () => {
    const c = custoComprador(res, { IBSCBS: r('1') })
    expect(c.tributoRecuperavel.toDecimalString()).toBe('12.31')
    expect(c.custoLiquidoAquisicao.toDecimalString()).toBe('123.08') // 135,38 − 12,31 em alta precisão (não 123,07)
    expect(c.tributoNaoRecuperavel.toDecimalString()).toBe('0.00')
  })

  it('Cenário D — comprador sem crédito → custo líquido 135,38', () => {
    const c = custoComprador(res, {})
    expect(c.tributoRecuperavel.toDecimalString()).toBe('0.00')
    expect(c.custoLiquidoAquisicao.toDecimalString()).toBe('135.38')
    expect(c.tributoNaoRecuperavel.toDecimalString()).toBe('12.31')
  })

  it('crédito parcial (Simples por dentro 40%) → recuperável 4,92; custo entre 123,08 e 135,38', () => {
    const c = custoComprador(res, { IBSCBS: r('0.4') })
    expect(c.tributoRecuperavel.toDecimalString()).toBe('4.92') // 12,307692 × 0,4 = 4,923… → 4,92
    expect(c.custoLiquidoAquisicao.minor > m('123.08').minor).toBe(true)
    expect(c.custoLiquidoAquisicao.minor < m('135.38').minor).toBe(true)
  })
})

describe('Cenário E — valor agregado na cadeia', () => {
  it('débito líquido 4,31 = 10% do valor agregado 43,08 (não-cumulatividade)', () => {
    const va = debitoValorAgregado({ baseEntrada: m('80.00'), tributoEntradaRecuperavel: m('8.00'), baseSaida: m('123.08'), tributoSaida: m('12.31') })
    expect(va.valorAgregado.toDecimalString()).toBe('43.08') // 123,08 − 80
    expect(va.debitoLiquido.toDecimalString()).toBe('4.31') // 12,31 − 8,00
  })
})

describe('Transição — INCLUDED (legado) + OUTSIDE (IBS/CBS) juntos', () => {
  it('ISS 3% no preço + IBS/CBS 10% por fora → mista; total arredonda na borda (141,94)', () => {
    const res = formarPreco({
      custo: m('80.00'), ...COMERCIAL,
      tributos: [trib({ codigo: 'ISS', aliquota: r('0.03'), modo: 'INCLUDED', recuperabilidade: 'NAO_RECUPERAVEL' }), trib({ codigo: 'IBSCBS', aliquota: r('0.10'), modo: 'OUTSIDE' })],
    })
    expect(res.estrategia).toBe('TRANSICAO_MISTA')
    expect(res.precoEconomico.toDecimalString()).toBe('129.03') // 80/0,62
    expect(res.totalTributos.toDecimalString()).toBe('12.90') // só o OUTSIDE
    expect(res.totalOperacao.toDecimalString()).toBe('141.94') // 129,03 + 12,90 daria 141,93; borda dá 141,94
  })
})

describe('precisão — arredondamento único (sem round duplo)', () => {
  it('custo 100, denom 0,6296238 → preço 158,82 (não 158,83 do arredondamento escala-6)', () => {
    // margem 0,3703762 ⇒ denom 0,6296238; o exato 158,8249… arredonda a 158,82 numa divisão só
    const res = formarPreco({
      custo: m('100.00'), comissaoRate: r('0'), taxaFinanceiraRate: r('0'), rateioFixasRate: r('0'),
      margemAlvoRate: r('0.3703762'), tributos: [],
    })
    expect(res.precoEconomico.toDecimalString()).toBe('158.82')
  })
})

describe('crédito respeita a natureza do tributo (BR-002)', () => {
  it('componente OUTSIDE NAO_RECUPERAVEL nunca credita, mesmo com elegibilidade 100%', () => {
    const res = formarPreco({ custo: m('80.00'), ...COMERCIAL, tributos: [trib({ codigo: 'IS', modo: 'OUTSIDE', recuperabilidade: 'NAO_RECUPERAVEL' })] })
    const c = custoComprador(res, { IS: r('1') })
    expect(c.tributoRecuperavel.toDecimalString()).toBe('0.00')
    expect(c.tributoNaoRecuperavel.toDecimalString()).toBe('12.31') // todo o tributo por fora vira custo
    expect(c.custoLiquidoAquisicao.toDecimalString()).toBe(res.totalOperacao.toDecimalString())
  })
})

describe('erros de domínio', () => {
  it('fração de elegibilidade negativa → INVALID_CREDIT_FRACTION', () => {
    const res = formarPreco({ custo: m('80.00'), ...COMERCIAL, tributos: [trib({ codigo: 'IBSCBS', modo: 'OUTSIDE' })] })
    expect(() => custoComprador(res, { IBSCBS: r('-0.1') })).toThrow(PrecoInvalido)
  })
  it('denominador ≤ 0 → INVALID_MARGIN_DENOMINATOR', () => {
    expect(() => formarPreco({ custo: m('80.00'), comissaoRate: r('0.5'), taxaFinanceiraRate: r('0.2'), rateioFixasRate: r('0.2'), margemAlvoRate: r('0.2'), tributos: [] }))
      .toThrow(PrecoInvalido)
  })
  it('custo ≤ 0 → INVALID_COST', () => {
    expect(() => formarPreco({ custo: m('0.00'), ...COMERCIAL, tributos: [] })).toThrow(PrecoInvalido)
  })
  it('crédito acima do tributo → CREDIT_EXCEEDS_ELIGIBLE_AMOUNT', () => {
    const res = formarPreco({ custo: m('80.00'), ...COMERCIAL, tributos: [trib({ codigo: 'IBSCBS', modo: 'OUTSIDE' })] })
    expect(() => custoComprador(res, { IBSCBS: r('1.5') })).toThrow(PrecoInvalido)
  })
})

// 6g — exclusão de um VALOR da base (ICMS-ST fora do PIS/COFINS, STJ Tema 1.125). Esperados de um gabarito
// independente em Decimal: P = (custo − 9,25% × V) ÷ (1 − margem − ICMS − 9,25% × (1 − ICMS)).
describe('6g — exclusão por valor (excluiValorDaBase)', () => {
  const SO_MARGEM = { comissaoRate: r('0'), taxaFinanceiraRate: r('0'), rateioFixasRate: r('0'), margemAlvoRate: r('0.20') }
  const icms = trib({ codigo: 'ICMS', aliquota: r('0.18'), modo: 'INCLUDED', recuperabilidade: 'NAO_RECUPERAVEL' })
  const pisCofins = (v?: string): EspecTributo => ({
    ...trib({ codigo: 'PISCOFINS', aliquota: r('0.0925'), modo: 'INCLUDED', recuperabilidade: 'NAO_RECUPERAVEL' }),
    excluiDaBase: ['ICMS'],
    ...(v ? { excluiValorDaBase: m(v), rotuloValorDaBase: 'ICMS-ST da compra' } : {}),
  })
  const ibs: EspecTributo = { ...trib({ codigo: 'IBS', modo: 'OUTSIDE' }), excluiDaBase: ['ICMS', 'PISCOFINS'] }

  it('o valor sai da base, o preço continua exato, e o tributo que tira o PIS/COFINS da própria base recebe a diferença', () => {
    const res = formarPreco({ custo: m('100.00'), ...SO_MARGEM, tributos: [icms, pisCofins('20.00'), ibs] })
    expect(res.precoEconomico.toDecimalString()).toBe('180.37')
    expect(res.tributos.map((t) => t.valor.toDecimalString())).toEqual(['32.47', '11.83', '13.61'])
    expect(res.tributos[1].base.toDecimalString()).toBe('127.90') // 180,37 − 32,47 − 20,00
    expect(res.tributos[2].base.toDecimalString()).toBe('136.07') // 180,37 − 32,47 − 11,83
    expect(res.totalOperacao.toDecimalString()).toBe('193.98')
    expect(res.memoria.find((p) => p.rotulo.startsWith('Base de PISCOFINS'))?.rotulo).toBe('Base de PISCOFINS (preço econômico − ICMS − ICMS-ST da compra)')
    // comprador que credita o IBS inteiro: recupera exatamente o IBS e fica com o preço econômico
    const c = custoComprador(res, { IBS: r('1') })
    expect(c.tributoRecuperavel.toDecimalString()).toBe('13.61')
    expect(c.tributoNaoRecuperavel.toDecimalString()).toBe('0.00')
    expect(c.custoLiquidoAquisicao.toDecimalString()).toBe('180.37')
  })

  it('valor zero é idêntico a não ter a exclusão (mesma conta da 6f)', () => {
    const sem = formarPreco({ custo: m('100.00'), ...SO_MARGEM, tributos: [icms, pisCofins(), ibs] })
    const zero = formarPreco({ custo: m('100.00'), ...SO_MARGEM, tributos: [icms, pisCofins('0.00'), ibs] })
    expect(zero.precoEconomico.toDecimalString()).toBe(sem.precoEconomico.toDecimalString())
    expect(zero.tributos.map((t) => t.valor.minor)).toEqual(sem.tributos.map((t) => t.valor.minor))
    expect(zero.totalOperacao.toDecimalString()).toBe(sem.totalOperacao.toDecimalString())
  })

  it('valor negativo, ou maior que a base, é erro alto (INVALID_TAX_BASE) — nunca número aproximado', () => {
    expect(() => formarPreco({ custo: m('100.00'), ...SO_MARGEM, tributos: [icms, pisCofins('-1.00')] })).toThrow(/INVALID_TAX_BASE/)
    expect(() => formarPreco({ custo: m('100.00'), ...SO_MARGEM, tributos: [icms, pisCofins('900.00')] })).toThrow(PrecoInvalido)
  })
})
