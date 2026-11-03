/**
 * Lucro Real — GOLDEN com dados REAIS: empresa REAL anonimizada ("cliente B") (LALUR anual por ESTIMATIVA / balanço de redução-suspensão,
 * acumulado 01/01 a 31/05/2026 = 5 meses). Prova que o regime anual-por-estimativa é o MESMO motor do
 * trimestral, com duas diferenças: (a) `meses` = meses acumulados (5) ⇒ limite do adicional = 20.000 × 5 =
 * 100.000; (b) as ESTIMATIVAS já recolhidas compensam o devido acumulado → "a recolher" + saldo dos
 * recolhimentos. Valida também a TRAVA dos 30% (compensação de prejuízo). Arredondamento MEIO-PRA-CIMA.
 */
import { calcularReal } from '@/lib/fiscal/motor/regimes/real'
import { TABELA_REAL_CANONICA as TAB } from './_fixtures/real-canonico'

const val = (r: ReturnType<typeof calcularReal>, t: string) => r.linhas.find((l) => l.tributo === t)?.valor

describe('Lucro Real · GOLDEN LALUR anual (cliente B) 2026 (5 meses, redução/suspensão)', () => {
  const r = calcularReal(TAB, {
    meses: 5, // acumulado jan–mai ⇒ limite do adicional = 20.000 × 5 = 100.000
    lucroReal: '239862.96', // lucro real ANTES da compensação de prejuízo
    baseCsll: '239862.96', // mesma base (adições/exclusões idênticas neste LALUR)
    prejuizoAcumuladoIrpj: '500000.00', // disponível > trava ⇒ a trava (30%) é que limita
    baseNegativaAcumuladaCsll: '500000.00',
    antecipacoesIrpj: '215454.59', // total recolhido por estimativa até 30/04
    antecipacoesCsll: '81456.04',
  })

  it('trava 30% derruba a base p/ o lucro real; adicional usa limite de 5 meses', () => {
    expect((r.memoria.compensacao_prejuizo_irpj as string)).toBe('71958.89') // 30% de 239.862,96
    expect(r.baseIrpj).toBe('167904.07') // 239.862,96 − 71.958,89
    expect(r.memoria.limite_adicional).toBe('100000.00') // 20.000 × 5
    expect(val(r, 'IRPJ')).toBe('25185.61') // 167.904,07 × 15%
    expect(val(r, 'IRPJ_ADICIONAL')).toBe('6790.41') // (167.904,07 − 100.000) × 10%
    expect((r.memoria.irpj_devido as string)).toBe('31976.02')
  })

  it('CSLL 9% sobre o lucro real acumulado', () => {
    expect(r.baseCsll).toBe('167904.07')
    expect(val(r, 'CSLL')).toBe('15111.37')
  })

  it('estimativas já pagas compensam o devido → a recolher 0 + saldo dos recolhimentos', () => {
    expect(r.irpjARecolher).toBe('0.00')
    expect(r.csllARecolher).toBe('0.00')
    const ant = r.memoria.antecipacoes as { irpj: Record<string, string>; csll: Record<string, string> }
    expect(ant.irpj.usado).toBe('31976.02')
    expect(ant.irpj.saldo).toBe('183478.57') // 215.454,59 − 31.976,02
    expect(ant.csll.saldo).toBe('66344.67') // 81.456,04 − 15.111,37
  })
})
