/**
 * S9c-b — Calculadora do Simples Nacional. TESTE DIFERENCIAL: a calculadora (bigint, money.ts) tem que
 * bater, ao centavo, com o ORÁCULO independente (Decimal) — valores em _fixtures/golden-simples.ts,
 * ancorados em cálculo à mão (I/4ª=8450; III/2ª=2020; III-teto=42030 c/ ISS=12500). Mais propriedades:
 * soma das linhas = DAS (G04), Fator R (§5º-J/§5º-M), elegibilidade/teto/sublimite e bordas (negativos).
 * Tabela = _fixtures/simples-2018.ts, gerada do .docx e validada (repartição soma 100%).
 */
import {
  calcularSimples, resolverAnexoFatorR, checkElegibilidadeSimples, SimplesInputInvalido,
} from '@/lib/fiscal/motor/regimes/simples'
import { Money, sumMoney } from '@/lib/fiscal/motor/money'
import { TABELA_SIMPLES_2018 as TAB } from './_fixtures/simples-2018'
import { GOLDEN_SIMPLES } from './_fixtures/golden-simples'

const M = (s: string) => Money.fromDecimalString(s)

describe('S9c-b · Simples — diferencial vs oráculo (golden, ao centavo)', () => {
  it.each(GOLDEN_SIMPLES)('$nome', (g) => {
    const r = calcularSimples(TAB, { anexo: g.entrada.anexo, rbt12: M(g.entrada.rbt12), receitaMes: M(g.entrada.receita) })
    expect(r.das).toBe(g.das)
    expect(r.aliquotaEfetiva).toBe(g.aliquotaEfetiva)
    expect(r.tetoIssAplicado).toBe(g.tetoIss)
    const linhas = Object.fromEntries(r.linhas.map((l) => [l.tributo, l.valor]))
    expect(linhas).toEqual(g.linhas)
  })

  it('propriedade: soma das linhas = DAS em todos os casos (G04)', () => {
    for (const g of GOLDEN_SIMPLES) {
      const r = calcularSimples(TAB, { anexo: g.entrada.anexo, rbt12: M(g.entrada.rbt12), receitaMes: M(g.entrada.receita) })
      const soma = sumMoney(r.linhas.map((l) => M(l.valor)))
      expect(soma.toDecimalString()).toBe(r.das)
    }
  })
})

describe('S9c-b · Simples — regras especiais confirmadas pelo Mauro', () => {
  it('Anexo IV não tem CPP no DAS; ISS aparece', () => {
    const r = calcularSimples(TAB, { anexo: 'IV', rbt12: M('500000.00'), receitaMes: M('40000.00') })
    const tributos = r.linhas.map((l) => l.tributo)
    expect(tributos).not.toContain('CPP')
    expect(tributos).toContain('ISS')
  })
  it('6ª faixa (sublimite): ICMS sai do DAS (= 0) e flag sublimiteExcedido', () => {
    const r = calcularSimples(TAB, { anexo: 'I', rbt12: M('4000000.00'), receitaMes: M('300000.00') })
    expect(r.sublimiteExcedido).toBe(true)
    expect(r.linhas.find((l) => l.tributo === 'ICMS')?.valor).toBe('0.00')
  })
  it('teto ISS: 5ª faixa III acima do limiar trava ISS em 5% do faturamento (250k → 12.500,00)', () => {
    const r = calcularSimples(TAB, { anexo: 'III', rbt12: M('3000000.00'), receitaMes: M('250000.00') })
    expect(r.tetoIssAplicado).toBe(true)
    expect(r.linhas.find((l) => l.tributo === 'ISS')?.valor).toBe('12500.00')
  })
  it('teto ISS NÃO aplica quando a alíquota efetiva fica abaixo do limiar (5ª faixa III, RBT12 menor)', () => {
    const r = calcularSimples(TAB, { anexo: 'III', rbt12: M('1900000.00'), receitaMes: M('50000.00') })
    expect(r.tetoIssAplicado).toBe(false)
  })
})

const P = TAB.parametros

describe('S9c-b · Fator R (§5º-J/§5º-M) — limiar data-driven', () => {
  it('folha/receita ≥ 28% → Anexo III', () => {
    expect(resolverAnexoFatorR(M('100000.00'), M('300000.00'), P).anexo).toBe('III')
  })
  it('folha/receita < 28% → Anexo V', () => {
    expect(resolverAnexoFatorR(M('50000.00'), M('300000.00'), P).anexo).toBe('V')
  })
  it('exatamente 28% → Anexo III (limiar inclusivo)', () => {
    expect(resolverAnexoFatorR(M('84000.00'), M('300000.00'), P).anexo).toBe('III') // 84000/300000 = 0,28
  })
  it('end-to-end: §5º-I com folha alta resolve III e calcula pelo Anexo III', () => {
    const { anexo } = resolverAnexoFatorR(M('120000.00'), M('300000.00'), P) // 0,40 ≥ 0,28 → III
    expect(anexo).toBe('III')
    const r = calcularSimples(TAB, { anexo, rbt12: M('300000.00'), receitaMes: M('25000.00') })
    expect(r.anexo).toBe('III')
    expect(r.das).toBe('2020.00') // = golden do III/2ª faixa
  })
})

describe('S9c-b · elegibilidade / bordas', () => {
  it('dentro do teto → undetermined (vedações legais não checadas aqui); acima → ineligible', () => {
    const dentro = checkElegibilidadeSimples(M('4800000.00'), P)
    expect(dentro.status).toBe('undetermined')
    expect(dentro.receitaDentroDoTeto).toBe(true)
    expect(checkElegibilidadeSimples(M('4800000.01'), P).status).toBe('ineligible')
  })
  it('acima do sublimite (3,6 mi) marca sublimiteIcmsIssExcedido', () => {
    expect(checkElegibilidadeSimples(M('3600000.00'), P).sublimiteIcmsIssExcedido).toBe(false)
    expect(checkElegibilidadeSimples(M('3600000.01'), P).sublimiteIcmsIssExcedido).toBe(true)
  })
  it('RBT12 acima da última faixa → calcularSimples falha ALTO (não calcula fora da tabela)', () => {
    expect(() => calcularSimples(TAB, { anexo: 'I', rbt12: M('5000000.00'), receitaMes: M('100000.00') }))
      .toThrow(SimplesInputInvalido)
  })
  it('entrada negativa → falha ALTO', () => {
    expect(() => calcularSimples(TAB, { anexo: 'I', rbt12: M('-1'), receitaMes: M('100.00') })).toThrow(SimplesInputInvalido)
  })
  it('receita zero → DAS 0,00 e linhas 0,00', () => {
    const r = calcularSimples(TAB, { anexo: 'I', rbt12: M('300000.00'), receitaMes: M('0.00') })
    expect(r.das).toBe('0.00')
    expect(sumMoney(r.linhas.map((l) => M(l.valor))).toDecimalString()).toBe('0.00')
  })
})

describe('S9c-b · guardas fail-loud contra dado do catálogo inconsistente', () => {
  it('repartição da faixa que NÃO soma 100% → falha ALTO', () => {
    const ruim = {
      ...TAB,
      anexos: {
        ...TAB.anexos,
        I: {
          ...TAB.anexos.I,
          faixas: TAB.anexos.I.faixas.map((f, i) =>
            i === 0 ? { ...f, reparticao: { ...f.reparticao, ICMS: '0.10' } } : f), // quebra a soma
        },
      },
    }
    expect(() => calcularSimples(ruim, { anexo: 'I', rbt12: M('100000.00'), receitaMes: M('10000.00') }))
      .toThrow(/frações somam|inconsistente/)
  })
})
