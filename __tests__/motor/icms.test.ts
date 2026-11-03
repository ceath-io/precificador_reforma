/**
 * ICMS S1 — motor de apuração. Débito×crédito mensal por UF a partir do ICMS DESTACADO (bate a EFD bloco E),
 * com saldo credor transportado. Âncoras à mão. Cobre também a ALÍQUOTA ESPERADA (conferência/planejamento):
 * interna geral/entre-contribuintes/supérfluo/cesta, interestadual (12/7) e importado (4), e o caso
 * isento-no-varejo × reduzida-nas-demais (mesmo NCM, decide por cliente/etapa).
 */
import { calcularIcms, aliquotaEsperadaIcms, IcmsInputInvalido, type OperacaoIcms } from '@/lib/fiscal/motor/regimes/icms'
import { TABELA_ICMS_SC as TAB } from './_fixtures/icms-canonico'

const saida = (valorIcms: string, extra: Partial<OperacaoIcms> = {}): OperacaoIcms => ({ direcao: 'saida', valorIcms, ...extra })
const entrada = (valorIcms: string, extra: Partial<OperacaoIcms> = {}): OperacaoIcms => ({ direcao: 'entrada', valorIcms, ...extra })

describe('ICMS S1 · apuração débito×crédito', () => {
  it('saldo devedor: débitos − créditos → a recolher', () => {
    const r = calcularIcms(TAB, {
      competencia: '2026-03', uf: 'SC',
      operacoes: [saida('500.00'), saida('500.00'), entrada('600.00')],
    })
    expect(r.debitos).toBe('1000.00')
    expect(r.creditos).toBe('600.00')
    expect(r.saldoApurado).toBe('400.00')
    expect(r.icmsARecolher).toBe('400.00')
    expect(r.saldoCredorTransportar).toBe('0.00')
  })

  it('saldo credor: créditos > débitos → a recolher 0 + transporta', () => {
    const r = calcularIcms(TAB, {
      competencia: '2026-03', uf: 'SC',
      operacoes: [saida('500.00'), entrada('800.00')],
    })
    expect(r.saldoApurado).toBe('-300.00')
    expect(r.icmsARecolher).toBe('0.00')
    expect(r.saldoCredorTransportar).toBe('300.00')
  })

  it('saldo credor anterior abate o devido do período', () => {
    const r = calcularIcms(TAB, {
      competencia: '2026-04', uf: 'SC', saldoCredorAnterior: '200.00',
      operacoes: [saida('1000.00'), entrada('600.00')],
    })
    expect(r.saldoApurado).toBe('200.00') // 1000 − 600 − 200
    expect(r.icmsARecolher).toBe('200.00')
  })

  it('entrada não-creditável (uso/consumo/ativo) NÃO entra no crédito', () => {
    const r = calcularIcms(TAB, {
      competencia: '2026-03', uf: 'SC',
      operacoes: [saida('1000.00'), entrada('300.00'), entrada('200.00', { creditavel: false })],
    })
    expect(r.creditos).toBe('300.00') // só a creditável
    expect(r.icmsARecolher).toBe('700.00')
  })
})

describe('ICMS S1 · alíquota esperada (conferência)', () => {
  it('interna: geral 17% (b2c), entre contribuintes 12% (b2b)', () => {
    expect(aliquotaEsperadaIcms(TAB, saida('0', { ncm: '84719012', clienteTipo: 'b2c' }))).toBe('0.17')
    expect(aliquotaEsperadaIcms(TAB, saida('0', { ncm: '84719012', clienteTipo: 'b2b' }))).toBe('0.12')
  })
  it('supérfluo (NCM 2402) → 25%', () => {
    expect(aliquotaEsperadaIcms(TAB, saida('0', { ncm: '24022000', clienteTipo: 'b2c' }))).toBe('0.25')
  })
  it('mesmo NCM (arroz 10063021): ISENTO no varejo (b2c=0) × REDUZIDA nas demais (b2b=7%)', () => {
    expect(aliquotaEsperadaIcms(TAB, saida('0', { ncm: '10063021', clienteTipo: 'b2c' }))).toBe('0')
    expect(aliquotaEsperadaIcms(TAB, saida('0', { ncm: '10063021', clienteTipo: 'b2b' }))).toBe('0.07')
  })
  it('interestadual: destino 12% (SP) × 7% (BA) × importado 4%', () => {
    expect(aliquotaEsperadaIcms(TAB, saida('0', { ufOrigem: 'SC', ufDestino: 'SP' }))).toBe('0.12')
    expect(aliquotaEsperadaIcms(TAB, saida('0', { ufOrigem: 'SC', ufDestino: 'BA' }))).toBe('0.07')
    expect(aliquotaEsperadaIcms(TAB, saida('0', { ufOrigem: 'SC', ufDestino: 'SP', importado: true }))).toBe('0.04')
  })
  it('importado em operação INTERNA NÃO vira 4% (o 4% é só interestadual) [fold review MÉDIA]', () => {
    // venda interna SC de importado supérfluo → 25% (não 0.04)
    expect(aliquotaEsperadaIcms(TAB, saida('0', { ufOrigem: 'SC', ufDestino: 'SC', ncm: '22030000', importado: true }))).toBe('0.25')
    // interna geral importado → 17%
    expect(aliquotaEsperadaIcms(TAB, saida('0', { ncm: '84719012', clienteTipo: 'b2c', importado: true }))).toBe('0.17')
  })
})

describe('ICMS S1 · bordas', () => {
  it('competencia ausente → falha ALTO', () => {
    expect(() => calcularIcms(TAB, { competencia: '', uf: 'SC', operacoes: [] })).toThrow(IcmsInputInvalido)
  })
  it('uf ausente → falha ALTO', () => {
    expect(() => calcularIcms(TAB, { competencia: '2026-03', uf: '', operacoes: [] })).toThrow(IcmsInputInvalido)
  })
  it('competencia malformada / uf inválida → falha ALTO [fold review MÉDIA]', () => {
    expect(() => calcularIcms(TAB, { competencia: 'banana', uf: 'SC', operacoes: [] })).toThrow(/AAAA-MM/)
    expect(() => calcularIcms(TAB, { competencia: '2026-3', uf: 'SC', operacoes: [] })).toThrow(/AAAA-MM/)
    expect(() => calcularIcms(TAB, { competencia: '2026-03', uf: 'sc', operacoes: [] })).toThrow(/2 letras/)
  })
  it('ICMS destacado negativo → falha ALTO', () => {
    expect(() => calcularIcms(TAB, { competencia: '2026-03', uf: 'SC', operacoes: [saida('-1.00')] })).toThrow(/negativo/)
  })
  it('sem operações → tudo zero', () => {
    const r = calcularIcms(TAB, { competencia: '2026-03', uf: 'SC', operacoes: [] })
    expect(r.debitos).toBe('0.00')
    expect(r.icmsARecolher).toBe('0.00')
  })
})
