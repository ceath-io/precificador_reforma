/**
 * Resolvedor de regras tributárias por vigência (REQ-010) + montagem do EspecTributo p/ o motor.
 * Reusa o catálogo (parameter_sets versionados); a alíquota do IBS/CBS/ISS é resolvida na borda.
 */
import {
  resolverRegrasTributo, montarEspecTributos, RegraTributoInvalida,
  type SetCatalogo,
} from '@/lib/fiscal/motor/preco-catalogo'
import { formarPreco } from '@/lib/fiscal/motor/preco-engine'
import { Money, Rate } from '@/lib/fiscal/motor/money'

const r = (s: string) => Rate.fromFractionString(s)
const m = (s: string) => Money.fromDecimalString(s)

const setPub = (over: Partial<SetCatalogo> & { version: number; linhas: SetCatalogo['linhas'] }): SetCatalogo => ({
  code: 'PRECIFICACAO-TRIBUTOS', status: 'publicado', validFrom: null, validTo: null, ...over,
})
const ISS = { key: 'ISS', valueJson: { modo: 'INCLUDED', recuperabilidade: 'NAO_RECUPERAVEL', fonteAliquota: 'input' } }
const IBSCBS = { key: 'IBSCBS', valueJson: { modo: 'OUTSIDE', recuperabilidade: 'RECUPERAVEL', fonteAliquota: 'calculadora' } }

describe('resolverRegrasTributo — vigência', () => {
  const sets: SetCatalogo[] = [
    setPub({ version: 1, validFrom: '2026-01-01', validTo: '2026-12-31', linhas: [ISS] }),
    setPub({ version: 2, validFrom: '2027-01-01', validTo: null, linhas: [ISS, IBSCBS] }),
  ]
  it('escolhe o set vigente na data', () => {
    expect(resolverRegrasTributo(sets, '2026-06-01').map((x) => x.codigo)).toEqual(['ISS'])
    expect(resolverRegrasTributo(sets, '2027-06-01').map((x) => x.codigo)).toEqual(['ISS', 'IBSCBS'])
  })
  it('carrega modo/recuperabilidade/fonte + ruleVersion', () => {
    const [iss, ibscbs] = resolverRegrasTributo(sets, '2027-06-01')
    expect(iss).toMatchObject({ codigo: 'ISS', modo: 'INCLUDED', recuperabilidade: 'NAO_RECUPERAVEL', fonteAliquota: 'input' })
    expect(ibscbs).toMatchObject({ codigo: 'IBSCBS', modo: 'OUTSIDE', fonteAliquota: 'calculadora' })
    expect(ibscbs.ruleVersion).toBe('PRECIFICACAO-TRIBUTOS@2')
  })
  it('sem regra vigente na data → NO_TAX_RULE_FOR_DATE', () => {
    expect(() => resolverRegrasTributo(sets, '2025-01-01')).toThrow(RegraTributoInvalida)
  })
  it('ignora rascunho; entre publicados sobrepostos, maior version vence', () => {
    const overlap: SetCatalogo[] = [
      setPub({ version: 1, validFrom: '2026-01-01', validTo: null, linhas: [ISS] }),
      setPub({ version: 2, validFrom: '2026-01-01', validTo: null, linhas: [ISS, IBSCBS] }),
      { ...setPub({ version: 3, validFrom: '2026-01-01', validTo: null, linhas: [] }), status: 'rascunho' },
    ]
    expect(resolverRegrasTributo(overlap, '2026-06-01').map((x) => x.codigo)).toEqual(['ISS', 'IBSCBS'])
  })
  it('data malformada → INCOMPLETE_TAX_CONTEXT', () => {
    expect(() => resolverRegrasTributo(sets, '06/2027')).toThrow(RegraTributoInvalida)
  })
})

describe('parse de value_json', () => {
  it('regra fonte catalogo traz a própria alíquota', () => {
    const sets = [setPub({ version: 1, linhas: [{ key: 'FIXO', valueJson: { modo: 'OUTSIDE', recuperabilidade: 'RECUPERAVEL', fonteAliquota: 'catalogo', aliquota: '0.10' } }] })]
    const [regra] = resolverRegrasTributo(sets, '2027-06-01')
    expect(regra.aliquota?.scaled).toBe(r('0.10').scaled)
  })
  it('fonte catalogo SEM alíquota → INVALID_TAX_RATE', () => {
    const sets = [setPub({ version: 1, linhas: [{ key: 'X', valueJson: { modo: 'OUTSIDE', recuperabilidade: 'RECUPERAVEL', fonteAliquota: 'catalogo' } }] })]
    expect(() => resolverRegrasTributo(sets, '2027-06-01')).toThrow(RegraTributoInvalida)
  })
  it('modo inválido → INCOMPLETE_TAX_CONTEXT', () => {
    const sets = [setPub({ version: 1, linhas: [{ key: 'X', valueJson: { modo: 'FORA', recuperabilidade: 'RECUPERAVEL', fonteAliquota: 'input' } }] })]
    expect(() => resolverRegrasTributo(sets, '2027-06-01')).toThrow(RegraTributoInvalida)
  })
  it('alíquota de catálogo malformada / negativa / >100% → INVALID_TAX_RATE (não vaza Error nativo)', () => {
    const base = { modo: 'OUTSIDE', recuperabilidade: 'RECUPERAVEL', fonteAliquota: 'catalogo' }
    for (const aliquota of ['10%', 'abc', '', '-0.10', '1.5']) {
      const sets = [setPub({ version: 1, linhas: [{ key: 'X', valueJson: { ...base, aliquota } }] })]
      expect(() => resolverRegrasTributo(sets, '2027-06-01')).toThrow(RegraTributoInvalida)
    }
  })
})

describe('montarEspecTributos — alíquota na borda', () => {
  const sets = [setPub({ version: 1, linhas: [ISS, IBSCBS] })]
  it('preenche alíquotas dinâmicas (input/calculadora) por código', () => {
    const regras = resolverRegrasTributo(sets, '2027-06-01')
    const espec = montarEspecTributos(regras, { ISS: r('0.05'), IBSCBS: r('0.10') })
    expect(espec.map((e) => e.codigo)).toEqual(['ISS', 'IBSCBS'])
    expect(espec[1]).toMatchObject({ codigo: 'IBSCBS', modo: 'OUTSIDE' })
    expect(espec[1].aliquota.scaled).toBe(r('0.10').scaled)
  })
  it('alíquota dinâmica ausente → INCOMPLETE_TAX_CONTEXT', () => {
    const regras = resolverRegrasTributo(sets, '2027-06-01')
    expect(() => montarEspecTributos(regras, { ISS: r('0.05') })).toThrow(RegraTributoInvalida) // falta IBSCBS
  })
})

describe('fatorVigencia (ADCT 128 — redução do ISS por ano)', () => {
  it('aplica o fator à alíquota resolvida: ISS 5% × 0,9 = 4,5%', () => {
    const sets = [setPub({ version: 1, linhas: [{ key: 'ISS', valueJson: { modo: 'INCLUDED', recuperabilidade: 'NAO_RECUPERAVEL', fonteAliquota: 'input', fatorVigencia: '0.9' } }] })]
    const regras = resolverRegrasTributo(sets, '2029-06-01')
    expect(regras[0].fatorVigencia.scaled).toBe(r('0.9').scaled)
    const espec = montarEspecTributos(regras, { ISS: r('0.05') })
    expect(espec[0].aliquota.scaled).toBe(r('0.045').scaled) // 0,05 × 0,9
  })
  it('ausente = 1,0 (não altera a alíquota)', () => {
    const sets = [setPub({ version: 1, linhas: [ISS] })]
    const espec = montarEspecTributos(resolverRegrasTributo(sets, '2027-06-01'), { ISS: r('0.05') })
    expect(espec[0].aliquota.scaled).toBe(r('0.05').scaled)
  })
  it('fatorVigencia fora de [0,1] → INVALID_TAX_RATE', () => {
    const sets = [setPub({ version: 1, linhas: [{ key: 'ISS', valueJson: { modo: 'INCLUDED', recuperabilidade: 'NAO_RECUPERAVEL', fonteAliquota: 'input', fatorVigencia: '1.5' } }] })]
    expect(() => resolverRegrasTributo(sets, '2029-06-01')).toThrow(RegraTributoInvalida)
  })
})

describe('ponta a ponta — catálogo → motor', () => {
  it('regra do catálogo (IBS/CBS 10% por fora) alimenta formarPreco → 123,08 / 12,31 / 135,38', () => {
    const sets = [setPub({ version: 1, linhas: [{ key: 'IBSCBS', valueJson: { modo: 'OUTSIDE', recuperabilidade: 'RECUPERAVEL', fonteAliquota: 'catalogo', aliquota: '0.10' } }] })]
    const regras = resolverRegrasTributo(sets, '2027-06-01')
    const espec = montarEspecTributos(regras)
    const res = formarPreco({ custo: m('80.00'), comissaoRate: r('0.05'), taxaFinanceiraRate: r('0.02'), rateioFixasRate: r('0.08'), margemAlvoRate: r('0.20'), tributos: espec })
    expect(res.precoEconomico.toDecimalString()).toBe('123.08')
    expect(res.totalOperacao.toDecimalString()).toBe('135.38')
    expect(res.tributos[0].ruleVersion).toBe('PRECIFICACAO-TRIBUTOS@1')
  })
})
