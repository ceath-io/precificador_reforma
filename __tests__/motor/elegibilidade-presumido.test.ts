/**
 * S-elig — elegibilidade ao Lucro Presumido (receita anual ≤ R$78M + não-vedada). Puro.
 * O Lucro Real é sempre elegível (testado no orquestrador); aqui só o Presumido.
 */
import { checkElegibilidadePresumido, LIMITE_PRESUMIDO_ANUAL } from '@/lib/fiscal/motor/regimes/presumido'

describe('S-elig · checkElegibilidadePresumido', () => {
  it('receita anual ≤ R$78M → eligible', () => {
    expect(checkElegibilidadePresumido({ receitaBrutaAnual: '5000000.00' }).status).toBe('eligible')
    expect(checkElegibilidadePresumido({ receitaBrutaAnual: LIMITE_PRESUMIDO_ANUAL }).status).toBe('eligible') // no limite exato
  })

  it('receita anual > R$78M → ineligible (obrigada ao Real)', () => {
    const r = checkElegibilidadePresumido({ receitaBrutaAnual: '78000000.01' })
    expect(r.status).toBe('ineligible')
    expect(r.motivos[0]).toMatch(/limite do Presumido/)
  })

  it('sem receita anual → undetermined (não chuta)', () => {
    expect(checkElegibilidadePresumido({}).status).toBe('undetermined')
  })

  it('atividade vedada → ineligible mesmo com receita baixa', () => {
    const r = checkElegibilidadePresumido({ receitaBrutaAnual: '100000.00', atividadeVedada: true })
    expect(r.status).toBe('ineligible')
    expect(r.motivos[0]).toMatch(/art\. 14/)
  })

  it('vedada DOMINA a indeterminação: vedada SEM receita → ineligible (trava a ordem)', () => {
    expect(checkElegibilidadePresumido({ atividadeVedada: true }).status).toBe('ineligible')
  })

  it('receita malformada ou negativa → undetermined (não derruba o cálculo, não chuta)', () => {
    expect(checkElegibilidadePresumido({ receitaBrutaAnual: '78.000.000,00' }).status).toBe('undetermined') // pt-BR c/ milhar
    expect(checkElegibilidadePresumido({ receitaBrutaAnual: 'abc' }).status).toBe('undetermined')
    expect(checkElegibilidadePresumido({ receitaBrutaAnual: '-100.00' }).status).toBe('undetermined')
  })

  it('limite override é respeitado', () => {
    expect(checkElegibilidadePresumido({ receitaBrutaAnual: '6000000.00', limiteAnual: '5000000.00' }).status).toBe('ineligible')
  })

  it('início de atividade: limite PROPORCIONAL R$6,5M × meses', () => {
    // 6 meses → limite 39M (78M×6/12)
    expect(checkElegibilidadePresumido({ receitaBrutaAnual: '30000000.00', inicioAtividade: true, mesesAtividade: 6 }).status).toBe('eligible')
    const r = checkElegibilidadePresumido({ receitaBrutaAnual: '40000000.00', inicioAtividade: true, mesesAtividade: 6 })
    expect(r.status).toBe('ineligible')
    expect(r.motivos[0]).toMatch(/proporcional a 6 meses/)
    // 1 mês → limite 6,5M
    expect(checkElegibilidadePresumido({ receitaBrutaAnual: '6500000.00', inicioAtividade: true, mesesAtividade: 1 }).status).toBe('eligible')
    expect(checkElegibilidadePresumido({ receitaBrutaAnual: '6500000.01', inicioAtividade: true, mesesAtividade: 1 }).status).toBe('ineligible')
    // 12 meses → limite = anual (78M)
    expect(checkElegibilidadePresumido({ receitaBrutaAnual: '78000000.00', inicioAtividade: true, mesesAtividade: 12 }).status).toBe('eligible')
  })

  it('início sem meses (ou meses inválido: 0/13/não-inteiro) → undetermined (não avalia)', () => {
    expect(checkElegibilidadePresumido({ receitaBrutaAnual: '1000000.00', inicioAtividade: true }).status).toBe('undetermined')
    expect(checkElegibilidadePresumido({ receitaBrutaAnual: '1000000.00', inicioAtividade: true, mesesAtividade: 0 }).status).toBe('undetermined')
    expect(checkElegibilidadePresumido({ receitaBrutaAnual: '1000000.00', inicioAtividade: true, mesesAtividade: 13 }).status).toBe('undetermined')
    expect(checkElegibilidadePresumido({ receitaBrutaAnual: '1000000.00', inicioAtividade: true, mesesAtividade: 1.5 }).status).toBe('undetermined')
  })

  it('início NÃO altera a precedência dos ramos (vedada domina; sem/malformada receita → undetermined)', () => {
    // vedada domina mesmo no início (retorna antes de olhar meses)
    expect(checkElegibilidadePresumido({ atividadeVedada: true, inicioAtividade: true, mesesAtividade: 6 }).status).toBe('ineligible')
    // início sem receita → undetermined (antes do ramo do proporcional)
    expect(checkElegibilidadePresumido({ inicioAtividade: true, mesesAtividade: 6 }).status).toBe('undetermined')
    // início com receita malformada → undetermined
    expect(checkElegibilidadePresumido({ receitaBrutaAnual: 'abc', inicioAtividade: true, mesesAtividade: 6 }).status).toBe('undetermined')
  })
})
