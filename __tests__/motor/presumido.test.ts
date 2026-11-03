/**
 * Presumido S1 — calculadora do bloco federal + ISS. Âncoras calculadas À MÃO (base = receita×presunção;
 * IRPJ 15% + adicional 10%>limite; CSLL 9%; PIS 0,65%; COFINS 3%; ISS por município). Cobre override de
 * presunção (particularidade), multi-atividade, o adicional (limite = 20k×meses) e bordas.
 * (O selo definitivo é um DARF real de Presumido — pendente, como foi o PGDAS do Simples.)
 */
import {
  calcularPresumido, PresumidoInputInvalido,
} from '@/lib/fiscal/motor/regimes/presumido'
import { Money, sumMoney } from '@/lib/fiscal/motor/money'
import { TABELA_PRESUMIDO_CANONICA as TAB } from './_fixtures/presumido-canonico'

const val = (r: ReturnType<typeof calcularPresumido>, t: string) =>
  r.linhas.find((l) => l.tributo === t)?.valor

describe('Presumido S1 · comércio (trimestre, sem adicional, sem ISS)', () => {
  // Receita 300.000 no trimestre; base IRPJ 8% = 24.000 (< 60.000 → sem adicional); base CSLL 12% = 36.000.
  const r = calcularPresumido(TAB, { meses: 3, atividades: [{ categoria: 'comercio_industria', receita: '300000.00' }] })
  it('bases e tributos batem com o cálculo à mão', () => {
    expect(r.baseIrpj).toBe('24000.00')
    expect(r.baseCsll).toBe('36000.00')
    expect(val(r, 'IRPJ')).toBe('3600.00') // 24000 × 15%
    expect(val(r, 'IRPJ_ADICIONAL')).toBe('0.00') // base < 60.000
    expect(val(r, 'CSLL')).toBe('3240.00') // 36000 × 9%
    expect(val(r, 'PIS')).toBe('1950.00') // 300000 × 0,65%
    expect(val(r, 'COFINS')).toBe('9000.00') // 300000 × 3%
    expect(val(r, 'ISS')).toBe('0.00')
    expect(r.total).toBe('17790.00')
  })
  it('total = soma das linhas', () => {
    expect(sumMoney(r.linhas.map((l) => Money.fromDecimalString(l.valor))).toDecimalString()).toBe(r.total)
  })
})

describe('Presumido S1 · serviço geral (trimestre, COM adicional e ISS 5%)', () => {
  // Receita 300.000; base IRPJ 32% = 96.000; IRPJ 14.400; excedente 96.000−60.000=36.000 → adic 3.600.
  const r = calcularPresumido(TAB, {
    meses: 3, atividades: [{ categoria: 'servico_geral', receita: '300000.00', issAliquota: '0.05' }],
  })
  it('adicional sobre o excedente de 60.000 e ISS do município', () => {
    expect(r.baseIrpj).toBe('96000.00')
    expect(val(r, 'IRPJ')).toBe('14400.00')
    expect(val(r, 'IRPJ_ADICIONAL')).toBe('3600.00') // (96000−60000) × 10%
    expect(val(r, 'CSLL')).toBe('8640.00') // 96000 × 9%
    expect(val(r, 'ISS')).toBe('15000.00') // 300000 × 5%
    expect(r.total).toBe('52590.00')
  })
})

describe('Presumido S1 · override de presunção (particularidade)', () => {
  it('presunção sobreposta no input prevalece sobre a tabela; memória marca fonte=override', () => {
    const r = calcularPresumido(TAB, {
      meses: 3,
      atividades: [{ categoria: 'comercio_industria', receita: '300000.00', presuncaoIrpj: '0.32', presuncaoCsll: '0.32' }],
    })
    expect(r.baseIrpj).toBe('96000.00') // usou 32%, não os 8% da tabela
    expect(val(r, 'IRPJ')).toBe('14400.00')
    const ativ = (r.memoria.atividades as Array<Record<string, unknown>>)[0]
    expect(ativ.presuncao_fonte).toBe('override')
  })
})

describe('Presumido S1 · multi-atividade (segregação)', () => {
  it('soma as bases por atividade (comércio 200k + serviço 100k)', () => {
    const r = calcularPresumido(TAB, {
      meses: 3,
      atividades: [
        { categoria: 'comercio_industria', receita: '200000.00' },
        { categoria: 'servico_geral', receita: '100000.00', issAliquota: '0.05' },
      ],
    })
    // baseIrpj = 200000×8% + 100000×32% = 16000 + 32000 = 48000
    expect(r.baseIrpj).toBe('48000.00')
    // baseCsll = 200000×12% + 100000×32% = 24000 + 32000 = 56000
    expect(r.baseCsll).toBe('56000.00')
    expect(r.receitaTotal).toBe('300000.00')
    expect(val(r, 'ISS')).toBe('5000.00') // só o serviço
    // base da linha ISS = só a receita de serviço (100k), não a receita total (auditoria) [fold review]
    expect(r.linhas.find((l) => l.tributo === 'ISS')?.base).toBe('100000.00')
  })
})

describe('Presumido S1 · bordas', () => {
  it('meses inválido → falha ALTO', () => {
    expect(() => calcularPresumido(TAB, { meses: 0, atividades: [{ categoria: 'comercio_industria', receita: '1000.00' }] }))
      .toThrow(PresumidoInputInvalido)
  })
  it('sem atividades → falha ALTO', () => {
    expect(() => calcularPresumido(TAB, { meses: 3, atividades: [] })).toThrow(PresumidoInputInvalido)
  })
  it('categoria desconhecida sem override → falha ALTO', () => {
    // @ts-expect-error categoria fora do union
    expect(() => calcularPresumido(TAB, { meses: 3, atividades: [{ categoria: 'xxx', receita: '1000.00' }] }))
      .toThrow(PresumidoInputInvalido)
  })
  it('receita negativa → falha ALTO', () => {
    expect(() => calcularPresumido(TAB, { meses: 3, atividades: [{ categoria: 'comercio_industria', receita: '-1' }] }))
      .toThrow(PresumidoInputInvalido)
  })
})
