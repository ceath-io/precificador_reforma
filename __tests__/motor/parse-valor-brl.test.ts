/**
 * Parser pt-BR de valor monetário. O caso que motivou (achado ALTA da revisão): "1000.50" (ponto decimal,
 * hábito/colar de Excel) NÃO pode virar 100050. Cobre pt-BR clássico, milhar, decimal com ponto e lixo.
 */
import { parseValorBrl, ValorInvalido } from '@/lib/fiscal/motor/parse-valor-brl'

describe('parseValorBrl', () => {
  it('pt-BR clássico (vírgula decimal, ponto milhar)', () => {
    expect(parseValorBrl('1.234,56')).toBe(1234.56)
    expect(parseValorBrl('100.000,00')).toBe(100000)
    expect(parseValorBrl('1,5')).toBe(1.5)
    expect(parseValorBrl('R$ 2.500,90')).toBe(2500.9)
  })

  it('milhar com ponto, sem vírgula', () => {
    expect(parseValorBrl('1.000')).toBe(1000)
    expect(parseValorBrl('1.234.567')).toBe(1234567)
    expect(parseValorBrl('12.345')).toBe(12345)
  })

  it('ponto como DECIMAL quando não casa agrupamento (o caso do achado ALTA)', () => {
    expect(parseValorBrl('1000.50')).toBe(1000.5) // NÃO 100050
    expect(parseValorBrl('99.90')).toBe(99.9)
    expect(parseValorBrl('1234.5')).toBe(1234.5)
    expect(parseValorBrl('1.5')).toBe(1.5)
  })

  it('inteiros simples', () => {
    expect(parseValorBrl('1000')).toBe(1000)
    expect(parseValorBrl(' 250 ')).toBe(250)
  })

  it('lixo/ambíguo → rejeita (não mangar em silêncio)', () => {
    expect(() => parseValorBrl('')).toThrow(ValorInvalido)
    expect(() => parseValorBrl('abc')).toThrow(ValorInvalido)
    expect(() => parseValorBrl('1,2,3')).toThrow(ValorInvalido)
    expect(() => parseValorBrl('1.234,56,78')).toThrow(ValorInvalido)
    expect(() => parseValorBrl('-5')).toThrow(ValorInvalido)
  })
})
