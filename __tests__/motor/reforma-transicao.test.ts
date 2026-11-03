/**
 * Precificação na transição da Reforma (2026→2033), serviços em regime regular. Âncoras à mão:
 *   ISS 5% + PIS/COFINS 3,65% (Presumido cumulativo), custo R$60, preço hoje R$100 ⇒ margem de hoje 31,35%.
 * Verifica o cronograma (ADCT 128/129), a COMPOSIÇÃO do tributo por ano e a trajetória de preço.
 */
import {
  precificarTransicao, depsTransicaoAno, fracaoIssVigente, pisCofinsVigente, novoCompensavel,
  ANOS_TRANSICAO,
} from '@/lib/fiscal/motor/reforma-transicao'
import { precificarServico } from '@/lib/fiscal/motor/precificacao'
import { Money, Rate } from '@/lib/fiscal/motor/money'

const m = (s: string) => Money.fromDecimalString(s)
const r = (s: string) => Rate.fromFractionString(s)
const ISS = r('0.05')
const PISCOFINS = r('0.0365')

describe('cronograma da transição (ADCT 128/129)', () => {
  it('fração do ISS: plena até 2028, 0,9/0,8/0,7/0,6 em 2029-2032, zero de 2033', () => {
    for (const ano of [2026, 2027, 2028]) expect(fracaoIssVigente(ano).scaled).toBe(r('1').scaled)
    expect(fracaoIssVigente(2029).scaled).toBe(r('0.9').scaled)
    expect(fracaoIssVigente(2030).scaled).toBe(r('0.8').scaled)
    expect(fracaoIssVigente(2031).scaled).toBe(r('0.7').scaled)
    expect(fracaoIssVigente(2032).scaled).toBe(r('0.6').scaled)
    expect(fracaoIssVigente(2033).scaled).toBe(r('0').scaled)
  })
  it('PIS/COFINS só até 2026; IBS/CBS de 2026 é compensável', () => {
    expect(pisCofinsVigente(2026)).toBe(true)
    expect(pisCofinsVigente(2027)).toBe(false)
    expect(novoCompensavel(2026)).toBe(true)
    expect(novoCompensavel(2027)).toBe(false)
  })
})

describe('composição do tributo de saída por ano (keep_price R$100)', () => {
  const tributoEm = (ano: number, aliqNova: Rate, tipo: 'b2b' | 'b2c' = 'b2b') =>
    precificarServico(
      { custoLiquido: m('60.00'), objetivo: 'keep_price', precoHoje: m('100.00') },
      depsTransicaoAno(ano, aliqNova, ISS, PISCOFINS, tipo),
    )

  it('2026: só velho (ISS 5 + PIS/COFINS 3,65 = 8,65); novo compensável = 0; sem crédito', () => {
    const res = tributoEm(2026, r('0.01'))
    expect(res.tributoSaida.toDecimalString()).toBe('8.65')
    expect(res.creditoComprador.toDecimalString()).toBe('0.00')
  })
  it('2027: PIS/COFINS extinto → CBS 9 + ISS 5 = 14; comprador credita 9 (só o novo)', () => {
    const res = tributoEm(2027, r('0.09'))
    expect(res.tributoSaida.toDecimalString()).toBe('14.00')
    expect(res.creditoComprador.toDecimalString()).toBe('9.00')
  })
  it('2029: ISS ×0,9 (4,50) + novo 10 = 14,50; PIS/COFINS já zero', () => {
    const res = tributoEm(2029, r('0.10'))
    expect(res.tributoSaida.toDecimalString()).toBe('14.50')
    expect(res.creditoComprador.toDecimalString()).toBe('10.00')
  })
  it('2033 pleno: só IBS/CBS 26,5; ISS zero; B2B credita tudo, B2C nada', () => {
    const b2b = tributoEm(2033, r('0.265'), 'b2b')
    expect(b2b.tributoSaida.toDecimalString()).toBe('26.50')
    expect(b2b.creditoComprador.toDecimalString()).toBe('26.50')
    const b2c = tributoEm(2033, r('0.265'), 'b2c')
    expect(b2c.creditoComprador.toDecimalString()).toBe('0.00')
  })

  it('Simples POR DENTRO: crédito do comprador é LIMITADO à fração (art. 47 §9); por fora = cheio', () => {
    // fração creditável 30% (por dentro) — o tributo do vendedor não muda; só o crédito do comprador cai
    const porDentro = precificarServico(
      { custoLiquido: m('60.00'), objetivo: 'keep_price', precoHoje: m('100.00') },
      depsTransicaoAno(2033, r('0.265'), ISS, PISCOFINS, 'b2b', r('0.30')),
    )
    expect(porDentro.tributoSaida.toDecimalString()).toBe('26.50') // vendedor paga o mesmo
    expect(porDentro.creditoComprador.toDecimalString()).toBe('7.95') // 26,50 × 0,30 (crédito limitado)
    // por fora (default = 1,0) credita integral
    const porFora = precificarServico(
      { custoLiquido: m('60.00'), objetivo: 'keep_price', precoHoje: m('100.00') },
      depsTransicaoAno(2033, r('0.265'), ISS, PISCOFINS, 'b2b'),
    )
    expect(porFora.creditoComprador.toDecimalString()).toBe('26.50')
    // comprador paga MAIS quando o fornecedor é Simples por dentro
    expect(porDentro.custoCompradorLiquido.minor > porFora.custoCompradorLiquido.minor).toBe(true)
  })

  it('B2C ignora a fração creditável (não credita de qualquer forma)', () => {
    const res = precificarServico(
      { custoLiquido: m('60.00'), objetivo: 'keep_price', precoHoje: m('100.00') },
      depsTransicaoAno(2033, r('0.265'), ISS, PISCOFINS, 'b2c', r('0.30')),
    )
    expect(res.creditoComprador.toDecimalString()).toBe('0.00')
  })
})

describe('precificarTransicao — trajetória de preço preservando a margem de hoje', () => {
  // alíquota IBS/CBS efetiva injetada por ano (simula a Calculadora): cresce ao longo da transição
  const ALIQ: Record<number, string> = {
    2026: '0.01', 2027: '0.09', 2028: '0.09', 2029: '0.11', 2030: '0.13', 2031: '0.15', 2032: '0.17', 2033: '0.265',
  }
  const calc = async (ano: number) => r(ALIQ[ano])
  const entrada = {
    custoLiquido: m('60.00'), precoHoje: m('100.00'), issRate: ISS, pisCofinsRate: PISCOFINS, clienteTipo: 'b2b' as const,
  }

  it('margem de hoje = 31,35% (ISS 5 + PIS/COFINS 3,65 sobre R$100, custo 60)', async () => {
    const proj = await precificarTransicao(entrada, ANOS_TRANSICAO, calc)
    expect(proj.margemAlvo.scaled).toBe(r('0.3135').scaled)
    expect(proj.linhas.map((l) => l.ano)).toEqual([...ANOS_TRANSICAO])
  })

  it('todo ano preserva a margem-alvo, e o preço sobe conforme a carga cresce (2026 mais barato, 2033 mais caro)', async () => {
    const proj = await precificarTransicao(entrada, ANOS_TRANSICAO, calc)
    for (const l of proj.linhas) {
      expect(l.erro).toBe(false)
      expect(l.resultado!.margem.scaled >= proj.margemAlvo.scaled).toBe(true) // margem preservada (lado seguro)
    }
    const precos = proj.linhas.map((l) => l.resultado!.precoNovo.minor)
    for (let i = 1; i < precos.length; i++) expect(precos[i] >= precos[i - 1]).toBe(true) // não-decrescente
    // 2026 (só velho 8,65%) é o mais barato; 2033 (IVA pleno 26,5%) o mais caro
    const p2026 = proj.linhas.find((l) => l.ano === 2026)!.resultado!.precoNovo
    const p2033 = proj.linhas.find((l) => l.ano === 2033)!.resultado!.precoNovo
    expect(p2033.minor > p2026.minor).toBe(true)
  })

  it('2033 pleno: mantém 31,35% e mostra o custo líquido do COMPRADOR B2B (preço − crédito IBS/CBS)', async () => {
    const proj = await precificarTransicao(entrada, ANOS_TRANSICAO, calc)
    const l = proj.linhas.find((x) => x.ano === 2033)!.resultado!
    expect(l.margem.scaled >= r('0.3135').scaled).toBe(true)
    // custo do comprador = preço − crédito; crédito = preço × 26,5%
    const creditoEsperado = l.precoNovo.applyRate(r('0.265'))
    expect(l.creditoComprador.toDecimalString()).toBe(creditoEsperado.toDecimalString())
    expect(l.custoCompradorLiquido.toDecimalString()).toBe(l.precoNovo.sub(l.creditoComprador).toDecimalString())
    expect(l.custoCompradorLiquido.minor < l.precoNovo.minor).toBe(true) // comprador paga menos que o preço financeiro
  })

  it('aliqNova: undefined em 2026 (compensável, não consulta a Calculadora); definido nos demais anos', async () => {
    const proj = await precificarTransicao(entrada, ANOS_TRANSICAO, calc)
    expect(proj.linhas.find((l) => l.ano === 2026)!.aliqNova).toBeUndefined()
    for (const ano of [2027, 2029, 2033]) {
      expect(proj.linhas.find((l) => l.ano === ano)!.aliqNova).toBeDefined()
    }
  })

  it('2026 é imune à indisponibilidade da Calculadora (não a consulta)', async () => {
    const calcSoFalha2026 = async (ano: number) => {
      if (ano === 2026) throw new Error('nunca deveria ser chamado em 2026')
      return r(ALIQ[ano])
    }
    const proj = await precificarTransicao(entrada, [2026, 2027], calcSoFalha2026)
    const l2026 = proj.linhas.find((l) => l.ano === 2026)!
    expect(l2026.erro).toBe(false) // 2026 computa sem a API
    expect(l2026.resultado!.tributoSaida.toDecimalString()).toBe('8.65') // só o velho
  })

  it('um ano cuja Calculadora falha vira linha erro (com motivo), sem derrubar os demais', async () => {
    const calcComFalha = async (ano: number) => {
      if (ano === 2030) throw new Error('calculadora fora do ar')
      return r(ALIQ[ano])
    }
    const proj = await precificarTransicao(entrada, ANOS_TRANSICAO, calcComFalha)
    const l2030 = proj.linhas.find((l) => l.ano === 2030)!
    expect(l2030.erro).toBe(true)
    expect(l2030.motivo).toContain('calculadora fora do ar')
    expect(l2030.resultado).toBeUndefined()
    expect(proj.linhas.filter((l) => !l.erro).length).toBe(ANOS_TRANSICAO.length - 1)
  })
})
