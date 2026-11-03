/**
 * Lucro Real S1a — calculadora do bloco federal. Âncoras calculadas À MÃO. Cobre: IRPJ 15% + adicional 10%
 * (limite 20k×meses), CSLL 9%, trava dos 30% na compensação de prejuízo/base negativa, PIS/COFINS
 * NÃO-CUMULATIVO (débito − crédito, com saldo credor), IRRF a compensar e prejuízo do período (lucro ≤ 0).
 * (O selo definitivo é um DARF/LALUR real de Lucro Real — pendente, como foi o PGDAS do Simples.)
 */
import { calcularReal, RealInputInvalido, type TabelaReal } from '@/lib/fiscal/motor/regimes/real'
import { Money, sumMoney } from '@/lib/fiscal/motor/money'
import { TABELA_REAL_CANONICA as TAB } from './_fixtures/real-canonico'

const val = (r: ReturnType<typeof calcularReal>, t: string) => r.linhas.find((l) => l.tributo === t)?.valor

describe('Lucro Real S1a · caso base (trimestre, sem prejuízo)', () => {
  const r = calcularReal(TAB, {
    meses: 3, lucroReal: '1000000.00', baseCsll: '1000000.00',
    receitaBruta: '5000000.00', baseCreditosPisCofins: '2000000.00',
  })
  it('IRPJ 15% + adicional 10% sobre o excedente de 60.000; CSLL 9%', () => {
    expect(r.baseIrpj).toBe('1000000.00')
    expect(val(r, 'IRPJ')).toBe('150000.00')
    expect(val(r, 'IRPJ_ADICIONAL')).toBe('94000.00') // (1.000.000 − 60.000) × 10%
    expect(val(r, 'CSLL')).toBe('90000.00')
  })
  it('PIS/COFINS não-cumulativo = (débito − crédito)', () => {
    // PIS: 5.000.000×1,65% = 82.500 (débito) − 2.000.000×1,65% = 33.000 (crédito) = 49.500
    expect(val(r, 'PIS')).toBe('82500.00') // linha = débito bruto
    expect(r.pisARecolher).toBe('49500.00')
    // COFINS: 380.000 − 152.000 = 228.000
    expect(val(r, 'COFINS')).toBe('380000.00')
    expect(r.cofinsARecolher).toBe('228000.00')
  })
  it('total bruto e a recolher', () => {
    expect(r.total).toBe('796500.00') // 150k + 94k + 90k + 82,5k + 380k
    expect(r.totalARecolher).toBe('611500.00') // 150k + 94k + 90k + 49,5k + 228k
    expect(sumMoney(r.linhas.map((l) => Money.fromDecimalString(l.valor))).toDecimalString()).toBe(r.total)
  })
})

describe('Lucro Real S1a · compensação de prejuízo (trava dos 30%)', () => {
  it('prejuízo maior que a trava → compensa só 30% do lucro', () => {
    const r = calcularReal(TAB, { meses: 3, lucroReal: '1000000.00', baseCsll: '1000000.00', prejuizoAcumuladoIrpj: '500000.00' })
    expect(r.baseIrpj).toBe('700000.00') // 1.000.000 − min(500.000, 300.000)
    expect(val(r, 'IRPJ')).toBe('105000.00')
    expect(val(r, 'IRPJ_ADICIONAL')).toBe('64000.00') // (700.000 − 60.000) × 10%
    expect((r.memoria.compensacao_prejuizo_irpj as string)).toBe('300000.00')
  })
  it('prejuízo menor que a trava → compensa o prejuízo inteiro', () => {
    const r = calcularReal(TAB, { meses: 3, lucroReal: '1000000.00', baseCsll: '1000000.00', prejuizoAcumuladoIrpj: '100000.00' })
    expect(r.baseIrpj).toBe('900000.00') // 1.000.000 − 100.000
  })
  it('base negativa da CSLL respeita a mesma trava, independente do IRPJ', () => {
    const r = calcularReal(TAB, { meses: 3, lucroReal: '1000000.00', baseCsll: '1000000.00', baseNegativaAcumuladaCsll: '900000.00' })
    expect(r.baseCsll).toBe('700000.00') // 1.000.000 − 300.000 (trava)
    expect(val(r, 'CSLL')).toBe('63000.00') // 700.000 × 9%
    expect(r.baseIrpj).toBe('1000000.00') // IRPJ não compensado
  })
})

describe('Lucro Real S1a · IRRF e saldos credores', () => {
  it('IRRF a compensar abate o IRPJ devido (exclusivo do IRPJ)', () => {
    const r = calcularReal(TAB, { meses: 3, lucroReal: '1000000.00', baseCsll: '1000000.00', irrfFonte: '50000.00' })
    // IRPJ devido = 150.000 + 94.000 = 244.000 − 50.000 = 194.000
    expect(r.irpjARecolher).toBe('194000.00')
    expect(r.deducoes).toEqual([{ tipo: 'IRRF_A_COMPENSAR', tributo: 'IRPJ', valor: '50000.00' }])
  })
  it('crédito de PIS/COFINS maior que o débito → a recolher 0 + saldo credor', () => {
    const r = calcularReal(TAB, { meses: 3, lucroReal: '0.00', baseCsll: '0.00', receitaBruta: '1000000.00', baseCreditosPisCofins: '2000000.00' })
    expect(r.pisARecolher).toBe('0.00')
    expect((r.memoria.pis as Record<string, string>).saldo_credor).toBe('16500.00') // 33.000 − 16.500
    expect(r.cofinsARecolher).toBe('0.00')
    expect((r.memoria.cofins as Record<string, string>).saldo_credor).toBe('76000.00') // 152.000 − 76.000
    // [fold review MÉDIA] deducoes lista o crédito USADO (capado no débito), não o cheio
    const pisDed = r.deducoes.find((d) => d.tributo === 'PIS')
    expect(pisDed?.valor).toBe('16500.00') // = débito, não 33.000
  })

  it('identidade total − Σdeducoes = totalARecolher vale mesmo com saldo credor [fold review MÉDIA]', () => {
    for (const e of [
      { meses: 3, lucroReal: '1000000.00', baseCsll: '1000000.00', receitaBruta: '5000000.00', baseCreditosPisCofins: '2000000.00', irrfFonte: '50000.00' },
      { meses: 3, lucroReal: '0.00', baseCsll: '0.00', receitaBruta: '1000000.00', baseCreditosPisCofins: '2000000.00' }, // saldo credor
      { meses: 5, lucroReal: '239862.96', baseCsll: '239862.96', prejuizoAcumuladoIrpj: '500000.00', baseNegativaAcumuladaCsll: '500000.00', antecipacoesIrpj: '215454.59', antecipacoesCsll: '81456.04' }, // anual/estimativa
    ]) {
      const r = calcularReal(TAB, e)
      const somaDed = sumMoney(r.deducoes.map((d) => Money.fromDecimalString(d.valor)))
      const liquido = Money.fromDecimalString(r.total).sub(somaDed).toDecimalString()
      expect(liquido).toBe(r.totalARecolher)
    }
  })
})

describe('Lucro Real S1a · bordas', () => {
  it('prejuízo do período (lucro real ≤ 0) → base 0, sem imposto e sem compensar', () => {
    const r = calcularReal(TAB, { meses: 3, lucroReal: '-500000.00', baseCsll: '-500000.00', prejuizoAcumuladoIrpj: '100000.00' })
    expect(r.baseIrpj).toBe('0.00')
    expect(val(r, 'IRPJ')).toBe('0.00')
    expect(val(r, 'CSLL')).toBe('0.00')
    expect((r.memoria.compensacao_prejuizo_irpj as string)).toBe('0.00') // não consome prejuízo num período de perda
  })
  it('sem receita → PIS/COFINS zerados', () => {
    const r = calcularReal(TAB, { meses: 3, lucroReal: '100000.00', baseCsll: '100000.00' })
    expect(val(r, 'PIS')).toBe('0.00')
    expect(val(r, 'COFINS')).toBe('0.00')
  })
  it('meses inválido → falha ALTO', () => {
    expect(() => calcularReal(TAB, { meses: 0, lucroReal: '1000.00', baseCsll: '1000.00' })).toThrow(RealInputInvalido)
  })
  it('parâmetro de alíquota acima de 1,0 (percentual no lugar de fração) → falha ALTO', () => {
    const tabRuim: TabelaReal = { parametros: { ...TAB.parametros, irpjAliquota: '15' } }
    expect(() => calcularReal(tabRuim, { meses: 3, lucroReal: '1000.00', baseCsll: '1000.00' })).toThrow(/acima de 1,0/)
  })
})
