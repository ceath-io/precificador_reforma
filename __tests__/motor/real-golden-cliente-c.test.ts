/**
 * Lucro Real — GOLDEN com dados REAIS: empresa REAL anonimizada ("cliente C") (ano 2025, apuração
 * TRIMESTRAL do Lucro Real, extraída da ECF — registros N630/IRPJ e N670/CSLL). Cada trimestre é um
 * cálculo independente (sem compensação de prejuízo entre eles; bases positivas). Valida ao centavo:
 * IRPJ 15% + adicional, IRRF a compensar por trimestre, e — o ponto-chave — que a BASE do IRPJ pode
 * DIFERIR da base da CSLL no mesmo período (T02: IRPJ 107.701,45 × CSLL 99.368,26).
 *
 * ARREDONDAMENTO: o módulo usa MEIO-PRA-CIMA (decisão do Mauro, G02); a ECF/SPED usa MEIO-A-PAR. Diferem só
 * em caso de meia-unidade EXATA — aqui, o adicional do T02 (valor exato 4.770,145): módulo=4.770,15,
 * ECF=4.770,14. Divergência de 1 centavo ACEITA (imaterial); propaga p/ o IR a pagar do T02 (9.805,91 ×
 * 9.805,90). Os outros 7 valores batem exatos. Este golden trava o comportamento MEIO-PRA-CIMA do motor.
 */
import { calcularReal } from '@/lib/fiscal/motor/regimes/real'
import { TABELA_REAL_CANONICA as TAB } from './_fixtures/real-canonico'

const val = (r: ReturnType<typeof calcularReal>, t: string) => r.linhas.find((l) => l.tributo === t)?.valor

describe('Lucro Real · GOLDEN ECF (cliente C) 2025 (trimestral, meio-pra-cima)', () => {
  it('T01 — sem adicional (base < 60.000); IRRF abate o IRPJ', () => {
    const r = calcularReal(TAB, { meses: 3, lucroReal: '19444.11', baseCsll: '19444.11', irrfFonte: '1115.33' })
    expect(val(r, 'IRPJ')).toBe('2916.62') // 19.444,11 × 15%
    expect(val(r, 'IRPJ_ADICIONAL')).toBe('0.00')
    expect(r.irpjARecolher).toBe('1801.29') // 2.916,62 − 1.115,33 (IRRF) = cód 26 da ECF
    expect(r.csllARecolher).toBe('1749.97') // 19.444,11 × 9%
  })

  it('T02 — base IRPJ ≠ base CSLL; adicional +1 centavo vs ECF (meio-a-par)', () => {
    const r = calcularReal(TAB, { meses: 3, lucroReal: '107701.45', baseCsll: '99368.26', irrfFonte: '11119.46' })
    expect(val(r, 'IRPJ')).toBe('16155.22') // 107.701,45 × 15%
    expect(val(r, 'IRPJ_ADICIONAL')).toBe('4770.15') // (107.701,45 − 60.000) × 10% = 4.770,145 → 4.770,15 (ECF: 4.770,14)
    expect(r.irpjARecolher).toBe('9805.91') // 16.155,22 + 4.770,15 − 11.119,46 (ECF: 9.805,90)
    expect(r.csllARecolher).toBe('8943.14') // base PRÓPRIA da CSLL 99.368,26 × 9% — não a do IRPJ
  })

  it('T03 — adicional cheio; IRRF parcial', () => {
    const r = calcularReal(TAB, { meses: 3, lucroReal: '155909.33', baseCsll: '155909.33', irrfFonte: '4598.06' })
    expect(val(r, 'IRPJ')).toBe('23386.40') // 155.909,33 × 15%
    expect(val(r, 'IRPJ_ADICIONAL')).toBe('9590.93') // (155.909,33 − 60.000) × 10%
    expect(r.irpjARecolher).toBe('28379.27') // 23.386,40 + 9.590,93 − 4.598,06
    expect(r.csllARecolher).toBe('14031.84') // 155.909,33 × 9%
  })

  it('T04 — sem adicional, sem IRRF', () => {
    const r = calcularReal(TAB, { meses: 3, lucroReal: '58596.92', baseCsll: '58596.92' })
    expect(val(r, 'IRPJ')).toBe('8789.54') // 58.596,92 × 15%
    expect(val(r, 'IRPJ_ADICIONAL')).toBe('0.00')
    expect(r.irpjARecolher).toBe('8789.54')
    expect(r.csllARecolher).toBe('5273.72') // 58.596,92 × 9%
  })
})
