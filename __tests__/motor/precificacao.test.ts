/**
 * Motor de precificação (P1) — âncoras calculadas À MÃO (TEST-015). aliq IBS/CBS efetiva = 10%.
 *   keep_margin 25%, custo 60 → 60/(1−0,10−0,25)=92,3076… → menor preço em centavos = R$92,31.
 *   keep_unit_profit 30, custo 60 → 0,9·preço=90 → R$100,00.
 *   keep_price 100 → tributo 10, receita 90, lucro 30, margem 30%.
 *   "manter a margem de hoje": hoje R$100 c/ ISS 5% e custo 60 ⇒ margem 35%; sob Reforma → R$109,09.
 */
import {
  precificarServico, depsReformaLinear, margemHoje,
  PrecificacaoInvalida, SolverNaoConvergiu,
} from '@/lib/fiscal/motor/precificacao'
import { Money, Rate } from '@/lib/fiscal/motor/money'

const m = (s: string) => Money.fromDecimalString(s)
const r = (s: string) => Rate.fromFractionString(s)
const ALIQ10 = r('0.10')
const B2C = r('0')
const B2B = r('1') // credita 100% do IBS/CBS
const depsB2C = depsReformaLinear(ALIQ10, B2C)
const depsB2B = depsReformaLinear(ALIQ10, B2B)

// Minimalidade GLOBAL: nenhum preço na janela [precoNovo−W, precoNovo−1] atinge a margem-alvo. Varre a
// janela inteira (não só −1 centavo), pegando os "buracos" da serra de arredondamento que mascaram o bug.
function assertMinimalGlobal(precoNovo: Money, custo: Money, deps: ReturnType<typeof depsReformaLinear>, alvo: Rate, W = 140) {
  for (let d = 1; d <= W; d++) {
    const p = Money.fromMinor(precoNovo.minor - BigInt(d))
    if (p.minor <= BigInt(0)) break
    const res = precificarServico({ custoLiquido: custo, objetivo: 'keep_price', precoHoje: p }, deps)
    expect(res.margem.scaled < alvo.scaled).toBe(true)
  }
}

describe('precificarServico · objetivos', () => {
  it('keep_price: mantém o preço e calcula margem do vendedor', () => {
    const res = precificarServico({ custoLiquido: m('60.00'), objetivo: 'keep_price', precoHoje: m('100.00') }, depsB2C)
    expect(res.precoNovo.toDecimalString()).toBe('100.00')
    expect(res.tributoSaida.toDecimalString()).toBe('10.00')
    expect(res.receitaLiquida.toDecimalString()).toBe('90.00')
    expect(res.lucroUnitario.toDecimalString()).toBe('30.00')
    expect(res.margem.scaled).toBe(r('0.30').scaled) // 30%
    expect(res.solverIteracoes).toBe(0)
  })

  it('keep_margin_percent 25%: resolve o menor preço que atinge a margem', () => {
    const res = precificarServico({ custoLiquido: m('60.00'), objetivo: 'keep_margin_percent', margemAlvo: r('0.25') }, depsB2C)
    expect(res.precoNovo.toDecimalString()).toBe('92.31')
    expect(res.margem.scaled >= r('0.25').scaled).toBe(true) // atingiu a meta
    assertMinimalGlobal(res.precoNovo, m('60.00'), depsB2C, r('0.25')) // e é o MENOR preço (janela inteira)
  })

  it('keep_margin_percent na FRANJA de arredondamento: devolve o mínimo GLOBAL (regressão do bug da serra)', () => {
    // aliq 10%, custo R$0,12, alvo 7%: em 0,15 a margem CAI (6,67%) e volta em 0,16 → a bisseção sozinha
    // devolveria 0,16; o back-scan acha o mínimo real 0,14 (0,13 não atinge).
    const res = precificarServico({ custoLiquido: m('0.12'), objetivo: 'keep_margin_percent', margemAlvo: r('0.07') }, depsB2C)
    expect(res.precoNovo.toDecimalString()).toBe('0.14')
    expect(res.margem.scaled >= r('0.07').scaled).toBe(true)
    const abaixo = precificarServico({ custoLiquido: m('0.12'), objetivo: 'keep_price', precoHoje: m('0.13') }, depsB2C)
    expect(abaixo.margem.scaled < r('0.07').scaled).toBe(true)
  })

  it('keep_unit_profit R$30: resolve o MENOR preço para o lucro unitário', () => {
    const res = precificarServico({ custoLiquido: m('60.00'), objetivo: 'keep_unit_profit', lucroAlvo: m('30.00') }, depsB2C)
    expect(res.precoNovo.toDecimalString()).toBe('100.00')
    expect(res.lucroUnitario.toDecimalString()).toBe('30.00')
    // minimalidade: 1 centavo a menos NÃO atinge o lucro (predicado monotônico, sem back-scan)
    const abaixo = precificarServico({ custoLiquido: m('60.00'), objetivo: 'keep_price', precoHoje: m('99.99') }, depsB2C)
    expect(abaixo.lucroUnitario.minor < m('30.00').minor).toBe(true)
  })

  it('keep_unit_profit com lucro-alvo NEGATIVO (vender no prejuízo controlado): R$61,11 p/ lucro −R$5,00', () => {
    const res = precificarServico({ custoLiquido: m('60.00'), objetivo: 'keep_unit_profit', lucroAlvo: m('-5.00') }, depsB2C)
    expect(res.precoNovo.toDecimalString()).toBe('61.11')
    expect(res.lucroUnitario.toDecimalString()).toBe('-5.00')
  })
})

describe('precificarServico · comprador B2B × B2C', () => {
  it('B2C não credita: custo do comprador = preço financeiro', () => {
    const res = precificarServico({ custoLiquido: m('60.00'), objetivo: 'keep_price', precoHoje: m('100.00') }, depsB2C)
    expect(res.creditoComprador.toDecimalString()).toBe('0.00')
    expect(res.custoCompradorLiquido.toDecimalString()).toBe('100.00')
  })

  it('B2B credita 100% do IBS/CBS: custo líquido do comprador = preço − crédito', () => {
    const res = precificarServico({ custoLiquido: m('60.00'), objetivo: 'keep_price', precoHoje: m('100.00') }, depsB2B)
    expect(res.creditoComprador.toDecimalString()).toBe('10.00')
    expect(res.custoCompradorLiquido.toDecimalString()).toBe('90.00')
  })

  it('crédito parcial (50%): custo do comprador entre financeiro e pleno', () => {
    const res = precificarServico(
      { custoLiquido: m('60.00'), objetivo: 'keep_price', precoHoje: m('100.00') },
      depsReformaLinear(ALIQ10, r('0.5')),
    )
    expect(res.creditoComprador.toDecimalString()).toBe('5.00')
    expect(res.custoCompradorLiquido.toDecimalString()).toBe('95.00')
  })
})

describe('precificarServico · "manter a margem de hoje" sob a Reforma (ponta a ponta)', () => {
  it('hoje R$100 (ISS 5%, custo 60 ⇒ margem 35%) → Reforma R$109,10; comprador B2B paga 98,19 líquido', () => {
    const alvo = margemHoje(m('100.00'), m('5.00'), m('60.00'))
    expect(alvo.scaled).toBe(r('0.35').scaled) // 35%
    const res = precificarServico({ custoLiquido: m('60.00'), objetivo: 'keep_margin_percent', margemAlvo: alvo, precoHoje: m('100.00') }, depsB2B)
    expect(res.precoNovo.toDecimalString()).toBe('109.10') // MENOR centavo que mantém 35% (em 109,09 cai p/ 34,999%)
    expect(res.margem.scaled >= alvo.scaled).toBe(true)
    assertMinimalGlobal(res.precoNovo, m('60.00'), depsB2B, alvo) // e é o mínimo global
    expect(res.custoCompradorLiquido.toDecimalString()).toBe('98.19') // 109,10 − crédito 10,91
  })
})

describe('precificarServico · bordas e robustez', () => {
  it('custo zero (keep_unit_profit 30): R$33,33', () => {
    const res = precificarServico({ custoLiquido: m('0.00'), objetivo: 'keep_unit_profit', lucroAlvo: m('30.00') }, depsB2C)
    expect(res.precoNovo.toDecimalString()).toBe('33.33')
    expect(res.lucroUnitario.toDecimalString()).toBe('30.00')
  })

  it('boundary do solver: margem-alvo 89% (assíntota 90%) converge ~R$6.000 e é MÍNIMO global', () => {
    const res = precificarServico({ custoLiquido: m('60.00'), objetivo: 'keep_margin_percent', margemAlvo: r('0.89') }, depsB2C)
    expect(res.margem.scaled >= r('0.89').scaled).toBe(true) // atingiu a meta
    // minimalidade GLOBAL: janela grande (~110 centavos aqui) — nenhum preço abaixo atinge
    assertMinimalGlobal(res.precoNovo, m('60.00'), depsB2C, r('0.89'), 140)
    // e caiu perto de R$6.000 (assíntota 90%, custo 60 ⇒ ~6.000)
    const dist = res.precoNovo.minor - BigInt(600000)
    expect(dist < BigInt(200) && dist > BigInt(-200)).toBe(true)
  })

  it('prejuízo NÃO é escondido: keep_price abaixo do custo → lucro e margem negativos', () => {
    const res = precificarServico({ custoLiquido: m('60.00'), objetivo: 'keep_price', precoHoje: m('50.00') }, depsB2C)
    expect(res.lucroUnitario.toDecimalString()).toBe('-15.00') // 50 − tributo 5 − custo 60
    expect(res.margem.scaled < BigInt(0)).toBe(true) // margem negativa
  })

  it('não-convergência: margem-alvo 95% acima da assíntota (1−aliq=90%) → erro', () => {
    expect(() => precificarServico({ custoLiquido: m('60.00'), objetivo: 'keep_margin_percent', margemAlvo: r('0.95') }, depsB2C))
      .toThrow(SolverNaoConvergiu)
  })

  it('arredondamento a centavos: tributo por linha é half-up', () => {
    const res = precificarServico(
      { custoLiquido: m('10.00'), objetivo: 'keep_price', precoHoje: m('100.00') },
      depsReformaLinear(r('0.0833333333'), B2C),
    )
    expect(res.tributoSaida.toDecimalString()).toBe('8.33') // 100·0,0833333333=8,33333… → 8,33
  })

  it('validações: keep_price sem preço, keep_margin sem alvo, custo negativo', () => {
    expect(() => precificarServico({ custoLiquido: m('60.00'), objetivo: 'keep_price' }, depsB2C)).toThrow(PrecificacaoInvalida)
    expect(() => precificarServico({ custoLiquido: m('60.00'), objetivo: 'keep_margin_percent' }, depsB2C)).toThrow(PrecificacaoInvalida)
    expect(() => precificarServico({ custoLiquido: m('-1.00'), objetivo: 'keep_unit_profit', lucroAlvo: m('1.00') }, depsB2C)).toThrow(PrecificacaoInvalida)
  })
})
