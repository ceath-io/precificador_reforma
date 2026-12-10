/**
 * Formação do preço por operação (spec v2 §5.4/§5.5/§6) — dourados AC-101/AC-102/AC-107 transcritos da spec
 * como strings, com as alíquotas INJETADAS (IBS/CBS 26,5% nos dourados; produção lê da Calculadora).
 * Âncoras à mão (matriz 5% / 2% / 8% / margem 20%):
 *   HOJE Presumido: custo 820 ÷ (1 − 0,15 − 0,20 − 0,2165) = 1.891,58; ICMS 340,48 + PIS/COFINS 69,04 = 409,52
 *     (arredondamento POR COMPONENTE, G04 — a spec original trazia 409,53 por arredondar a soma; erro da spec).
 *   2033: custo 727,50 ÷ 0,65 = 1.119,23; IBS/CBS 26,5% por fora 296,60; total 1.415,83; lucro 223,85.
 *   keep_unit_profit 378,32 em 2033: (727,50 + 378,32) ÷ 0,85 = 1.300,96; total 1.645,72 (uma divisão exata —
 *     a spec original dizia 1.645,71 por somar valores já arredondados; erro da spec).
 *   AC-102 Real: 727,50 ÷ (1 − 0,15 − 0,20 − 0,2725) = 1.927,15.
 * Comprador §5.5: A2 — no lado reforma o ICMS INCLUDED remanescente credita como hoje (2026: 340,48);
 *   A4/DP-8 — `creditaPisCofins` credita o NÃO-CUMULATIVO DO ADQUIRENTE = preço econômico ×
 *   pisCofinsCompradorRate INJETADA ((1.891,58 − ICMS 340,48) × 0,0925 = 143,48 — 6f, Lei 14.592/2023), independe do regime do vendedor, e só
 *   enquanto PIS/COFINS vige na coluna (hoje/2026; depois 0).
 * Onde o motor difere do "número redondo" por arredondamento, o teste assere o valor REAL e explica no comentário.
 */
import {
  precificarOperacao, custoCompradorOperacao, PrecificacaoOperacaoInvalida, type ContextoComprador,
} from '@/lib/fiscal/motor/preco-operacao/precificar'
import type { Cliente, MatrizComercial } from '@/lib/fiscal/motor/preco-operacao/tipos'
import { PrecoInvalido, type EspecTributo } from '@/lib/fiscal/motor/preco-engine'
import { fracaoIcmsVigente, fracaoIssVigente, ipiVigente } from '@/lib/fiscal/motor/reforma-transicao'
import { Money, Rate } from '@/lib/fiscal/motor/money'

const m = (s: string) => Money.fromDecimalString(s)
const r = (s: string) => Rate.fromFractionString(s)
const MATRIZ: MatrizComercial = { comissao: r('0.05'), taxaFinanceira: r('0.02'), rateioFixas: r('0.08'), margemAlvo: r('0.20') }
const trib = (
  codigo: string, aliquota: string, modo: EspecTributo['modo'],
  recuperabilidade: EspecTributo['recuperabilidade'] = 'NAO_RECUPERAVEL',
): EspecTributo => ({ codigo, aliquota: r(aliquota), modo, recuperabilidade, ruleVersion: 'teste@0' })

// composições injetadas (o catálogo/Calculadora é a fonte em produção — REQ-010)
const HOJE_PRESUMIDO = [trib('ICMS', '0.18', 'INCLUDED'), trib('PISCOFINS', '0.0365', 'INCLUDED')]
const HOJE_REAL = [trib('ICMS', '0.18', 'INCLUDED'), trib('PISCOFINS', '0.0925', 'INCLUDED')]
const R2033_UMA_LINHA = [trib('IBSCBS', '0.265', 'OUTSIDE', 'RECUPERAVEL')]
const R2033_DUAS_LINHAS = [trib('IBS', '0.177', 'OUTSIDE', 'RECUPERAVEL'), trib('CBS', '0.088', 'OUTSIDE', 'RECUPERAVEL')]

const REGULAR: Cliente = { tipo: 'b2b', regime: 'REGULAR', creditaPisCofins: false }
const REGULAR_REAL: Cliente = { tipo: 'b2b', regime: 'REGULAR', creditaPisCofins: true }
const B2C: Cliente = { tipo: 'b2c', regime: 'REGULAR', creditaPisCofins: false }
const CLIENTE_SIMPLES: Cliente = { tipo: 'b2b', regime: 'SIMPLES', creditaPisCofins: false }
const FRAC_CHEIA = r('1')
const ctx = (o: Partial<ContextoComprador> & Pick<ContextoComprador, 'lado' | 'vendedorRegime'>): ContextoComprador =>
  ({ creditoSimplesPorDentroFrac: FRAC_CHEIA, ...o })

describe('AC-101 Presumido comércio — HOJE (keep_margin_percent, tributos no preço)', () => {
  const c = precificarOperacao({ custoLiquido: m('820.00'), matriz: MATRIZ, tributos: HOJE_PRESUMIDO, objetivo: 'keep_margin_percent' })

  it('preço econômico 1.891,58; ICMS 340,48 + PIS/COFINS 69,04 = 409,52 (por componente, G04)', () => {
    expect(c.estrategia).toBe('LEGACY_INCLUDED_TAX')
    expect(c.precoEconomico.toDecimalString()).toBe('1891.58')
    expect(c.tributosNoPreco.map((t) => [t.codigo, t.valor.toDecimalString()])).toEqual([['ICMS', '340.48'], ['PISCOFINS', '69.04']])
    expect(c.tributosPorFora).toEqual([])
    expect(c.totalTributosNoPreco.toDecimalString()).toBe('409.52') // soma das linhas, nunca re-arredondada
    expect(c.totalTributosPorFora.toDecimalString()).toBe('0.00')
    expect(c.totalNota.toDecimalString()).toBe('1891.58') // hoje: preço econômico = preço da nota (BR-105)
  })

  it('receita líquida 1.482,06; comissão 94,58 · taxa 37,83 · rateio 151,33; lucro 378,32', () => {
    expect(c.receitaLiquida.toDecimalString()).toBe('1482.06')
    expect(c.comissao.toDecimalString()).toBe('94.58')
    expect(c.taxaFinanceira.toDecimalString()).toBe('37.83')
    expect(c.rateioFixas.toDecimalString()).toBe('151.33')
    expect(c.lucroUnitario.toDecimalString()).toBe('378.32')
  })

  it('margem s/ preço econômico = 378,32 ÷ 1.891,58 = 0,2000021146 (não é 0,20 exato: o preço foi arredondado a centavos)', () => {
    // BR-105: lucro ÷ preço econômico. A margem-alvo 20% é atingida (≥) — o resíduo vem do centavo do preço.
    expect(c.margemSobrePrecoEconomico.scaled).toBe(BigInt('2000021146'))
    expect(c.margemSobrePrecoEconomico.scaled >= r('0.20').scaled).toBe(true)
    expect(c.margemSobreTotal.scaled).toBe(c.margemSobrePrecoEconomico.scaled) // sem OUTSIDE: total = preço econômico
  })

  it('memória: objetivo + passos do engine + lentes derivadas (BR-105 citada)', () => {
    const rotulos = c.memoria.map((p) => p.rotulo)
    expect(rotulos[0]).toBe('Objetivo')
    expect(c.memoria[0].valor).toContain('keep_margin_percent')
    expect(rotulos).toContain('Preço econômico')
    expect(rotulos).toContain('Tributo ICMS (no preço)')
    expect(rotulos).toContain('Receita líquida (preço econômico − Σ no preço)')
    expect(rotulos).toContain('Margem s/ preço econômico (BR-105)')
    expect(c.memoria.find((p) => p.rotulo === 'Lucro unitário (receita líquida − comercial − custo líquido)')!.valor).toBe('378.32')
    expect(c.memoria.find((p) => p.rotulo === 'Margem s/ preço econômico (BR-105)')!.valor).toBe('0.2000021146')
  })
})

describe('AC-101 — 2033 (IBS/CBS 26,5% POR FORA, crédito cheio na compra → custo 727,50)', () => {
  it('uma linha IBSCBS 0,265: preço econômico 1.119,23 · por fora 296,60 · total 1.415,83 · lucro 223,85', () => {
    const c = precificarOperacao({ custoLiquido: m('727.50'), matriz: MATRIZ, tributos: R2033_UMA_LINHA, objetivo: 'keep_margin_percent' })
    expect(c.estrategia).toBe('IVA_OUTSIDE')
    expect(c.precoEconomico.toDecimalString()).toBe('1119.23')
    expect(c.tributosNoPreco).toEqual([])
    expect(c.tributosPorFora.map((t) => [t.codigo, t.valor.toDecimalString()])).toEqual([['IBSCBS', '296.60']])
    expect(c.totalTributosPorFora.toDecimalString()).toBe('296.60')
    expect(c.totalNota.toDecimalString()).toBe('1415.83')
    expect(c.receitaLiquida.toDecimalString()).toBe('1119.23') // nada no preço
    expect(c.comissao.toDecimalString()).toBe('55.96')
    expect(c.taxaFinanceira.toDecimalString()).toBe('22.38')
    expect(c.rateioFixas.toDecimalString()).toBe('89.54')
    expect(c.lucroUnitario.toDecimalString()).toBe('223.85')
    expect(c.margemSobrePrecoEconomico.scaled).toBe(BigInt('2000035739')) // 223,85 ÷ 1.119,23 (≥ 20%)
    expect(c.margemSobreTotal.scaled).toBe(BigInt('1581051397')) // 223,85 ÷ 1.415,83 — informativa (§6)
  })

  it('duas linhas IBS 0,177 + CBS 0,088: 198,10 + 98,49 = 296,59 (POR COMPONENTE); total da nota 1.415,82 (a soma)', () => {
    // A soma por componente perde 1 centavo frente à linha única (296,60). 6h (D-6h-4/CALC-7): o total da nota
    // passou a ser "preço + Σ por fora" já arredondados, como a NF-e, nos três objetivos — antes era custo × (1 + Σ
    // OUTSIDE) ÷ denom (1.415,83), e a conta "preço + IBS + CBS" da tabela não fechava. O engine segue com o critério
    // dele (Cenário B, 135,38); preço econômico e lucro são idênticos ao caso de uma linha.
    const c = precificarOperacao({ custoLiquido: m('727.50'), matriz: MATRIZ, tributos: R2033_DUAS_LINHAS, objetivo: 'keep_margin_percent' })
    expect(c.precoEconomico.toDecimalString()).toBe('1119.23')
    expect(c.tributosPorFora.map((t) => [t.codigo, t.valor.toDecimalString()])).toEqual([['IBS', '198.10'], ['CBS', '98.49']])
    expect(c.totalTributosPorFora.toDecimalString()).toBe('296.59')
    expect(c.totalNota.toDecimalString()).toBe('1415.82')
    expect(c.memoria.find((p) => p.rotulo === 'Total da operação')?.valor).toBe('1415.82') // a memória diz a mesma soma
    expect(c.lucroUnitario.toDecimalString()).toBe('223.85')
  })

  it('keep_unit_profit 378,32: preço econômico 1.300,96 · total 1.645,72 (custo+lucro no numerador, margem 0)', () => {
    const c = precificarOperacao({ custoLiquido: m('727.50'), matriz: MATRIZ, tributos: R2033_UMA_LINHA, objetivo: 'keep_unit_profit', lucroAlvo: m('378.32') })
    expect(c.precoEconomico.toDecimalString()).toBe('1300.96')
    expect(c.totalTributosPorFora.toDecimalString()).toBe('344.76') // 1.105,82 × 0,265 ÷ 0,85 exato (1.300,96 × 0,265 daria 344,75)
    expect(c.totalNota.toDecimalString()).toBe('1645.72') // uma divisão exata (a spec original dizia 1.645,71)
    // lucro exibido = 1.300,96 − 65,05 − 26,02 − 104,08 − 727,50 = 378,31: comissão/taxa/rateio arredondam por linha
    // (G04) e o preço foi arredondado a centavos; o alvo 378,32 é atingido na divisão exata, não na soma exibida.
    expect(c.comissao.toDecimalString()).toBe('65.05')
    expect(c.taxaFinanceira.toDecimalString()).toBe('26.02')
    expect(c.rateioFixas.toDecimalString()).toBe('104.08')
    expect(c.lucroUnitario.toDecimalString()).toBe('378.31')
    expect(c.memoria[0]).toEqual({ rotulo: 'Objetivo', valor: 'keep_unit_profit (lucro-alvo em R$ entra no numerador; margem 0 no divisor)' })
    expect(c.memoria[1]).toEqual({ rotulo: 'Lucro-alvo', valor: '378.32' })
  })

  it('keep_unit_profit 378,32 HOJE: 1.891,59 (um centavo acima do keep_margin) e lucro exibido 378,32', () => {
    const c = precificarOperacao({ custoLiquido: m('820.00'), matriz: MATRIZ, tributos: HOJE_PRESUMIDO, objetivo: 'keep_unit_profit', lucroAlvo: m('378.32') })
    expect(c.precoEconomico.toDecimalString()).toBe('1891.59')
    expect(c.lucroUnitario.toDecimalString()).toBe('378.32')
    expect(c.lucroUnitario.minor >= m('378.32').minor).toBe(true)
  })
})

describe('AC-102 Real comércio — HOJE (ICMS 18% + PIS/COFINS 9,25% no preço)', () => {
  it('custo 727,50 → preço 1.927,15; margem exatamente 20%', () => {
    const c = precificarOperacao({ custoLiquido: m('727.50'), matriz: MATRIZ, tributos: HOJE_REAL, objetivo: 'keep_margin_percent' })
    expect(c.precoEconomico.toDecimalString()).toBe('1927.15')
    expect(c.tributosNoPreco.map((t) => [t.codigo, t.valor.toDecimalString()])).toEqual([['ICMS', '346.89'], ['PISCOFINS', '178.26']])
    expect(c.totalTributosNoPreco.toDecimalString()).toBe('525.15')
    expect(c.lucroUnitario.toDecimalString()).toBe('385.43')
    expect(c.margemSobrePrecoEconomico.scaled).toBe(r('0.20').scaled)
  })
})

describe('keep_price — preço econômico fixado', () => {
  it('HOJE 1.891,58 reproduz o AC-101: tributos 409,52, lucro 378,32, mesma margem', () => {
    const c = precificarOperacao({ custoLiquido: m('820.00'), matriz: MATRIZ, tributos: HOJE_PRESUMIDO, objetivo: 'keep_price', precoHoje: m('1891.58') })
    expect(c.estrategia).toBe('LEGACY_INCLUDED_TAX')
    expect(c.precoEconomico.toDecimalString()).toBe('1891.58')
    expect(c.tributosNoPreco.map((t) => t.valor.toDecimalString())).toEqual(['340.48', '69.04'])
    expect(c.totalTributosNoPreco.toDecimalString()).toBe('409.52')
    expect(c.receitaLiquida.toDecimalString()).toBe('1482.06')
    expect(c.lucroUnitario.toDecimalString()).toBe('378.32')
    expect(c.margemSobrePrecoEconomico.scaled).toBe(BigInt('2000021146'))
    expect(c.memoria[0].valor).toContain('keep_price')
    expect(c.memoria.map((p) => p.rotulo)).toContain('Preço econômico (fixado)')
  })

  it('2033 keep_price 1.119,23 com IBS/CBS por fora: por fora 296,60 (preço × alíquota), total 1.415,83, lucro 223,85', () => {
    const c = precificarOperacao({ custoLiquido: m('727.50'), matriz: MATRIZ, tributos: R2033_UMA_LINHA, objetivo: 'keep_price', precoHoje: m('1119.23') })
    expect(c.estrategia).toBe('IVA_OUTSIDE')
    expect(c.tributosPorFora[0].base.toDecimalString()).toBe('1119.23')
    expect(c.totalTributosPorFora.toDecimalString()).toBe('296.60')
    expect(c.totalNota.toDecimalString()).toBe('1415.83') // preço + Σ por fora (não há divisor a partir do custo)
    expect(c.lucroUnitario.toDecimalString()).toBe('223.85')
  })

  it('6g: preço fixado com o ICMS-ST fora da base do PIS/COFINS — 9,25% × (200 − ICMS 36 − ST 20) = 13,32', () => {
    const pisCofinsSemSt: EspecTributo = {
      ...trib('PISCOFINS', '0.0925', 'INCLUDED'), excluiDaBase: ['ICMS'], excluiValorDaBase: m('20.00'), rotuloValorDaBase: 'ICMS-ST da compra',
    }
    const c = precificarOperacao({
      custoLiquido: m('100.00'), matriz: MATRIZ, tributos: [trib('ICMS', '0.18', 'INCLUDED'), pisCofinsSemSt],
      objetivo: 'keep_price', precoHoje: m('200.00'),
    })
    expect(c.tributosNoPreco.map((t) => t.valor.toDecimalString())).toEqual(['36.00', '13.32'])
    expect(c.tributosNoPreco[1].base.toDecimalString()).toBe('144.00')
  })

  it('prejuízo NÃO é escondido: preço abaixo do custo → lucro e margens negativos', () => {
    const c = precificarOperacao({ custoLiquido: m('820.00'), matriz: MATRIZ, tributos: HOJE_PRESUMIDO, objetivo: 'keep_price', precoHoje: m('900.00') })
    expect(c.lucroUnitario.minor < BigInt(0)).toBe(true)
    expect(c.margemSobrePrecoEconomico.scaled < BigInt(0)).toBe(true)
  })

  it('transição mista (ICMS no preço + IBS/CBS por fora) → TRANSICAO_MISTA', () => {
    const c = precificarOperacao({
      custoLiquido: m('727.50'), matriz: MATRIZ, objetivo: 'keep_price', precoHoje: m('1000.00'),
      tributos: [trib('ICMS', '0.162', 'INCLUDED'), trib('IBS', '0.05', 'OUTSIDE', 'RECUPERAVEL')],
    })
    expect(c.estrategia).toBe('TRANSICAO_MISTA')
    expect(c.totalTributosNoPreco.toDecimalString()).toBe('162.00')
    expect(c.totalTributosPorFora.toDecimalString()).toBe('50.00')
    expect(c.totalNota.toDecimalString()).toBe('1050.00')
  })
})

describe('erros de domínio', () => {
  it('keep_unit_profit sem lucroAlvo → OBJETIVO_SEM_PARAMETRO', () => {
    expect(() => precificarOperacao({ custoLiquido: m('820.00'), matriz: MATRIZ, tributos: HOJE_PRESUMIDO, objetivo: 'keep_unit_profit' }))
      .toThrow(PrecificacaoOperacaoInvalida)
    expect(() => precificarOperacao({ custoLiquido: m('820.00'), matriz: MATRIZ, tributos: HOJE_PRESUMIDO, objetivo: 'keep_unit_profit' }))
      .toThrow(/OBJETIVO_SEM_PARAMETRO/)
  })
  it('keep_price sem precoHoje → OBJETIVO_SEM_PARAMETRO; precoHoje ≤ 0 → PRECO_INVALIDO', () => {
    expect(() => precificarOperacao({ custoLiquido: m('820.00'), matriz: MATRIZ, tributos: HOJE_PRESUMIDO, objetivo: 'keep_price' }))
      .toThrow(/OBJETIVO_SEM_PARAMETRO/)
    expect(() => precificarOperacao({ custoLiquido: m('820.00'), matriz: MATRIZ, tributos: HOJE_PRESUMIDO, objetivo: 'keep_price', precoHoje: m('0.00') }))
      .toThrow(/PRECO_INVALIDO/)
    try {
      precificarOperacao({ custoLiquido: m('820.00'), matriz: MATRIZ, tributos: HOJE_PRESUMIDO, objetivo: 'keep_price', precoHoje: m('-1.00') })
      throw new Error('deveria lançar')
    } catch (e) {
      expect(e).toBeInstanceOf(PrecificacaoOperacaoInvalida)
      expect((e as PrecificacaoOperacaoInvalida).code).toBe('PRECO_INVALIDO')
    }
  })
  it('PrecoInvalido do engine propaga: custo ≤ 0 (INVALID_COST) e denominador ≥ 100% (INVALID_MARGIN_DENOMINATOR)', () => {
    expect(() => precificarOperacao({ custoLiquido: m('0.00'), matriz: MATRIZ, tributos: HOJE_PRESUMIDO, objetivo: 'keep_margin_percent' }))
      .toThrow(PrecoInvalido)
    // keep_unit_profit com lucro-alvo negativo que anula o custo → custo+lucro ≤ 0 → INVALID_COST
    expect(() => precificarOperacao({ custoLiquido: m('100.00'), matriz: MATRIZ, tributos: [], objetivo: 'keep_unit_profit', lucroAlvo: m('-100.00') }))
      .toThrow(/INVALID_COST/)
    const impossivel: MatrizComercial = { comissao: r('0.5'), taxaFinanceira: r('0.2'), rateioFixas: r('0.2'), margemAlvo: r('0.2') }
    expect(() => precificarOperacao({ custoLiquido: m('820.00'), matriz: impossivel, tributos: [], objetivo: 'keep_margin_percent' }))
      .toThrow(/INVALID_MARGIN_DENOMINATOR/)
  })
})

describe('comprador B2B/B2C (§5.5, AC-107) — o preço do vendedor não muda (BR-102)', () => {
  const hoje = precificarOperacao({ custoLiquido: m('820.00'), matriz: MATRIZ, tributos: HOJE_PRESUMIDO, objetivo: 'keep_margin_percent' })
  const ano2033 = precificarOperacao({ custoLiquido: m('727.50'), matriz: MATRIZ, tributos: R2033_UMA_LINHA, objetivo: 'keep_margin_percent' })

  it('HOJE, cliente REGULAR sem PIS/COFINS: crédito = ICMS destacado 340,48 → custo 1.551,10', () => {
    const c = custoCompradorOperacao(hoje, REGULAR, ctx({ lado: 'hoje', vendedorRegime: 'PRESUMIDO' }))
    expect(c.creditoComprador.toDecimalString()).toBe('340.48')
    expect(c.custoCompradorLiquido.toDecimalString()).toBe('1551.10')
    expect(c.memoria.find((p) => p.rotulo === 'Crédito ICMS')!.valor).toBe('340.48')
  })

  it('HOJE, cliente no Lucro Real (A4/DP-8): ICMS 340,48 + adquirente (1.891,58 − 340,48) × 0,0925 = 143,48 → crédito 483,96, custo 1.407,62', () => {
    // NÃO credita o PISCOFINS do vendedor (69,04): o crédito legal é o do ADQUIRENTE (Lei 10.833 art. 3º §1º)
    const c = custoCompradorOperacao(hoje, REGULAR_REAL, ctx({ lado: 'hoje', vendedorRegime: 'REAL', pisCofinsCompradorRate: r('0.0925') }))
    expect(c.creditoComprador.toDecimalString()).toBe('483.96')
    expect(c.custoCompradorLiquido.toDecimalString()).toBe('1407.62')
    expect(c.memoria.find((p) => p.rotulo === 'Crédito PIS/COFINS do adquirente')!.valor).toBe('143.48')
    expect(c.memoria.map((p) => p.valor).join(' ')).toContain('independe do regime do vendedor')
  })

  it('A4: vendedor SIMPLES com a flag idem — parcela ICMS 50,06 + adquirente 1.768,35 × 0,0925 = 163,57 → 213,63', () => {
    const simplesHoje = precificarOperacao({ custoLiquido: m('1000.00'), matriz: MATRIZ, tributos: [trib('DAS', '0.0845', 'INCLUDED')], objetivo: 'keep_margin_percent' })
    const c = custoCompradorOperacao(simplesHoje, REGULAR_REAL, ctx({
      lado: 'hoje', vendedorRegime: 'SIMPLES', vendedorSimples: { modoReforma: 'por_dentro', parcelaIcms: r('0.0283075') },
      pisCofinsCompradorRate: r('0.0925'),
    }))
    expect(c.creditoComprador.toDecimalString()).toBe('213.63')
    expect(c.custoCompradorLiquido.toDecimalString()).toBe('1554.72')
  })

  it('A4: gate de vigência — 2033 (sem PISCOFINS na coluna) o adquirente credita 0 mesmo com a flag; taxa ausente quando exigida → PISCOFINS_COMPRADOR_AUSENTE', () => {
    const c = custoCompradorOperacao(ano2033, REGULAR_REAL, ctx({ lado: 'reforma', vendedorRegime: 'PRESUMIDO', pisCofinsCompradorRate: r('0.0925') }))
    expect(c.creditoComprador.toDecimalString()).toBe('296.60') // só o IBS/CBS por fora
    expect(c.memoria.find((p) => p.rotulo === 'Crédito PIS/COFINS do adquirente')!.valor).toContain('0.00')
    expect(() => custoCompradorOperacao(hoje, REGULAR_REAL, ctx({ lado: 'hoje', vendedorRegime: 'REAL' })))
      .toThrow(/PISCOFINS_COMPRADOR_AUSENTE/)
  })

  it('B2C nunca credita (hoje e 2033); cliente no Simples também não', () => {
    const b2cHoje = custoCompradorOperacao(hoje, B2C, ctx({ lado: 'hoje', vendedorRegime: 'PRESUMIDO' }))
    expect(b2cHoje.creditoComprador.toDecimalString()).toBe('0.00')
    expect(b2cHoje.custoCompradorLiquido.toDecimalString()).toBe('1891.58')
    const b2c2033 = custoCompradorOperacao(ano2033, B2C, ctx({ lado: 'reforma', vendedorRegime: 'PRESUMIDO', aliqIbsCbsAno: r('0.265') }))
    expect(b2c2033.creditoComprador.toDecimalString()).toBe('0.00')
    expect(b2c2033.custoCompradorLiquido.toDecimalString()).toBe('1415.83') // paga o total da nota
    const simples2033 = custoCompradorOperacao(ano2033, CLIENTE_SIMPLES, ctx({ lado: 'reforma', vendedorRegime: 'PRESUMIDO' }))
    expect(simples2033.creditoComprador.toDecimalString()).toBe('0.00')
    expect(simples2033.memoria.map((p) => p.valor).join(' ')).toContain('Simples Nacional não credita')
  })

  it('2033, cliente REGULAR: crédito = Σ por fora 296,60 → custo líquido do comprador 1.119,23 (= preço econômico)', () => {
    const c = custoCompradorOperacao(ano2033, REGULAR, ctx({ lado: 'reforma', vendedorRegime: 'PRESUMIDO', aliqIbsCbsAno: r('0.265') }))
    expect(c.creditoComprador.toDecimalString()).toBe('296.60')
    expect(c.custoCompradorLiquido.toDecimalString()).toBe('1119.23')
    expect(c.memoria.map((p) => p.valor).join(' ')).toContain('LC 214 art. 47')
  })

  it('2033 em duas linhas (IBS + CBS): crédito 296,59 → custo 1.119,23 (= o preço econômico, como na linha única)', () => {
    // 6h (D-6h-4/CALC-7): total da nota 1.415,82 (preço + IBS + CBS arredondados) − crédito 296,59. Antes o total era
    // a divisão própria (1.415,83) e o custo de quem credita tudo saía 1 centavo acima do preço econômico.
    const duas = precificarOperacao({ custoLiquido: m('727.50'), matriz: MATRIZ, tributos: R2033_DUAS_LINHAS, objetivo: 'keep_margin_percent' })
    const c = custoCompradorOperacao(duas, REGULAR, ctx({ lado: 'reforma', vendedorRegime: 'PRESUMIDO', aliqIbsCbsAno: r('0.265') }))
    expect(c.creditoComprador.toDecimalString()).toBe('296.59')
    expect(c.custoCompradorLiquido.toDecimalString()).toBe('1119.23')
  })

  it('OUTSIDE NAO_RECUPERAVEL (ex.: IS) nunca credita, mesmo p/ cliente REGULAR (BR-002)', () => {
    const comIs = precificarOperacao({
      custoLiquido: m('727.50'), matriz: MATRIZ, objetivo: 'keep_margin_percent',
      tributos: [trib('IBSCBS', '0.265', 'OUTSIDE', 'RECUPERAVEL'), trib('IS', '0.10', 'OUTSIDE', 'NAO_RECUPERAVEL')],
    })
    const c = custoCompradorOperacao(comIs, REGULAR, ctx({ lado: 'reforma', vendedorRegime: 'REAL' }))
    expect(c.creditoComprador.toDecimalString()).toBe('296.60') // só o IBS/CBS
    expect(c.custoCompradorLiquido.toDecimalString()).toBe(comIs.totalNota.sub(m('296.60')).toDecimalString())
  })

  it('A2: reforma sem IBS/CBS por fora (2026 compensável): o ICMS INCLUDED remanescente credita como hoje → 340,48', () => {
    const c = custoCompradorOperacao(hoje, REGULAR, ctx({ lado: 'reforma', vendedorRegime: 'PRESUMIDO' }))
    expect(c.creditoComprador.toDecimalString()).toBe('340.48')
    expect(c.custoCompradorLiquido.toDecimalString()).toBe('1551.10') // ≡ comprador de HOJE (invariante 2026)
    expect(c.memoria.map((p) => p.valor).join(' ')).toContain('ICMS INCLUDED remanescente')
  })

  it('A2: transição mista — ICMS INCLUDED remanescente + IBS por fora somam no crédito do comprador', () => {
    const mista = precificarOperacao({
      custoLiquido: m('727.50'), matriz: MATRIZ, objetivo: 'keep_price', precoHoje: m('1000.00'),
      tributos: [trib('ICMS', '0.162', 'INCLUDED'), trib('IBS', '0.05', 'OUTSIDE', 'RECUPERAVEL')],
    })
    const c = custoCompradorOperacao(mista, REGULAR, ctx({ lado: 'reforma', vendedorRegime: 'PRESUMIDO' }))
    expect(c.creditoComprador.toDecimalString()).toBe('212.00') // 162,00 (ICMS INCLUDED) + 50,00 (IBS por fora)
    expect(c.custoCompradorLiquido.toDecimalString()).toBe('838.00') // 1.050,00 − 212,00
  })

  it('vendedor Simples POR DENTRO em 2033 (sem OUTSIDE): crédito = preço × 0,265 × 0,30 = 88,98 (fração é entrada)', () => {
    // preço econômico 1.119,23 fixado (keep_price) só p/ isolar a conta do crédito: 1.119,23 × 0,265 = 296,60 × 0,30 = 88,98
    const porDentro = precificarOperacao({ custoLiquido: m('727.50'), matriz: MATRIZ, tributos: [], objetivo: 'keep_price', precoHoje: m('1119.23') })
    const c = custoCompradorOperacao(porDentro, REGULAR, ctx({
      lado: 'reforma', vendedorRegime: 'SIMPLES',
      vendedorSimples: { modoReforma: 'por_dentro', parcelaIcms: r('0') },
      aliqIbsCbsAno: r('0.265'), creditoSimplesPorDentroFrac: r('0.30'),
    }))
    expect(c.creditoComprador.toDecimalString()).toBe('88.98')
    expect(c.custoCompradorLiquido.toDecimalString()).toBe('1030.25')
    expect(c.memoria.map((p) => p.valor).join(' ')).toContain('CGSN pendentes')
    // sem alíquota do ano (ex.: 2026 compensável) → sem crédito embutido
    const sem = custoCompradorOperacao(porDentro, REGULAR, ctx({
      lado: 'reforma', vendedorRegime: 'SIMPLES',
      vendedorSimples: { modoReforma: 'por_dentro', parcelaIcms: r('0') }, creditoSimplesPorDentroFrac: r('0.30'),
    }))
    expect(sem.creditoComprador.toDecimalString()).toBe('0.00')
  })

  it('HOJE, vendedor Simples (DAS 8,45% no preço): crédito = preço × parcela ICMS da faixa (LC 123 art. 23)', () => {
    // DAS efetivo e repartição INJETADOS (faixa 4 do Anexo I: 0,0845 × 0,335 = 0,0283075); custo 1.000 → preço 1.768,35
    const simplesHoje = precificarOperacao({ custoLiquido: m('1000.00'), matriz: MATRIZ, tributos: [trib('DAS', '0.0845', 'INCLUDED')], objetivo: 'keep_margin_percent' })
    expect(simplesHoje.precoEconomico.toDecimalString()).toBe('1768.35')
    const c = custoCompradorOperacao(simplesHoje, REGULAR, ctx({
      lado: 'hoje', vendedorRegime: 'SIMPLES', vendedorSimples: { modoReforma: 'por_dentro', parcelaIcms: r('0.0283075') },
    }))
    expect(c.creditoComprador.toDecimalString()).toBe('50.06') // 1.768,35 × 0,0283075 = 50,0575… → 50,06
    expect(c.custoCompradorLiquido.toDecimalString()).toBe('1718.29')
    expect(c.memoria.map((p) => p.valor).join(' ')).toContain('LC 123 art. 23')
  })

  it('vendedor SIMPLES sem contexto do Simples → CONTEXTO_SIMPLES_AUSENTE', () => {
    expect(() => custoCompradorOperacao(hoje, REGULAR, ctx({ lado: 'hoje', vendedorRegime: 'SIMPLES' })))
      .toThrow(/CONTEXTO_SIMPLES_AUSENTE/)
  })

  it('BR-102: o comprador não altera a coluna do vendedor (mesmo preço p/ REGULAR, Real e B2C)', () => {
    custoCompradorOperacao(hoje, REGULAR, ctx({ lado: 'hoje', vendedorRegime: 'PRESUMIDO' }))
    custoCompradorOperacao(hoje, B2C, ctx({ lado: 'hoje', vendedorRegime: 'PRESUMIDO' }))
    expect(hoje.precoEconomico.toDecimalString()).toBe('1891.58')
    expect(hoje.lucroUnitario.toDecimalString()).toBe('378.32')
  })
})

describe('S2 §13.3 — IPI por fora do industrial (OUTSIDE/CONDICIONAL; comprador NÃO credita na v1)', () => {
  // Estrutura de HOJE dos sets INDUSTRIA (seed 0325): INCLUDED do comércio + IPI 10% por fora, CONDICIONAL
  // (creditável só p/ comprador industrial — perfil que a v1 não modela; S4). Custo 820 = dourado AC-201.
  const HOJE_INDUSTRIAL = [...HOJE_PRESUMIDO, trib('IPI', '0.10', 'OUTSIDE', 'CONDICIONAL')]
  const hojeInd = precificarOperacao({ custoLiquido: m('820.00'), matriz: MATRIZ, tributos: HOJE_INDUSTRIAL, objetivo: 'keep_margin_percent' })

  it('preço econômico 1.891,58 (IPI NÃO entra no divisor); IPI = 189,16 por fora; total da nota 2.080,74 = preço + IPI', () => {
    expect(hojeInd.estrategia).toBe('TRANSICAO_MISTA')
    expect(hojeInd.precoEconomico.toDecimalString()).toBe('1891.58') // ≡ AC-101 HOJE
    expect(hojeInd.tributosPorFora.map((t) => [t.codigo, t.valor.toDecimalString()])).toEqual([['IPI', '189.16']])
    expect(hojeInd.totalTributosPorFora.toDecimalString()).toBe('189.16')
    expect(hojeInd.totalNota.toDecimalString()).toBe('2080.74')
    expect(hojeInd.lucroUnitario.toDecimalString()).toBe('378.32') // por fora não muda receita líquida nem lucro
  })

  it('keep_price 1.891,58: IPI = preço × 10% (um arredondamento por componente, G04) → 189,16; total 2.080,74', () => {
    const c = precificarOperacao({ custoLiquido: m('820.00'), matriz: MATRIZ, tributos: HOJE_INDUSTRIAL, objetivo: 'keep_price', precoHoje: m('1891.58') })
    expect(c.tributosPorFora.map((t) => [t.codigo, t.valor.toDecimalString()])).toEqual([['IPI', '189.16']])
    expect(c.totalNota.toDecimalString()).toBe('2080.74')
  })

  it('comprador HOJE: NÃO credita o por-fora CONDICIONAL — crédito só ICMS 340,48; memória registra a limitação v1', () => {
    const c = custoCompradorOperacao(hojeInd, REGULAR, ctx({ lado: 'hoje', vendedorRegime: 'PRESUMIDO' }))
    expect(c.creditoComprador.toDecimalString()).toBe('340.48')
    expect(c.custoCompradorLiquido.toDecimalString()).toBe('1740.26') // 2.080,74 − 340,48: o comprador paga o IPI
    expect(c.memoria.map((p) => p.valor).join(' '))
      .toContain('IPI por fora não creditado ao comprador (v1 — cliente industrial creditaria; S4)')
  })

  it('lado REFORMA (coluna 2026 industrial): CONDICIONAL tampouco credita — crédito = ICMS INCLUDED 340,48 (preserva 2026 ≡ HOJE, A1/A2)', () => {
    const c = custoCompradorOperacao(hojeInd, REGULAR, ctx({ lado: 'reforma', vendedorRegime: 'PRESUMIDO', pisCofinsVigenteAno: true }))
    expect(c.creditoComprador.toDecimalString()).toBe('340.48')
    expect(c.custoCompradorLiquido.toDecimalString()).toBe('1740.26')
    expect(c.memoria.map((p) => p.valor).join(' ')).toContain('IPI por fora não creditado ao comprador')
  })

  it('B2C paga o IPI e não credita nada: custo = total da nota 2.080,74; sem aviso de IPI (B2C nunca creditaria)', () => {
    const c = custoCompradorOperacao(hojeInd, B2C, ctx({ lado: 'hoje', vendedorRegime: 'PRESUMIDO' }))
    expect(c.creditoComprador.toDecimalString()).toBe('0.00')
    expect(c.custoCompradorLiquido.toDecimalString()).toBe('2080.74')
    expect(c.memoria.map((p) => p.valor).join(' ')).not.toContain('IPI por fora não creditado')
  })
})

describe('S3/recon §5.5 — crédito por fora e crédito EMBUTIDO são independentes (o IS não apaga a fração)', () => {
  // O "por dentro" tira IBS/CBS do preço, mas a linha de IS (S2, presente também nos sets de serviço) segue
  // por fora. Com o crédito embutido num `else if` de `tributosPorFora.length > 0`, o IS roubava o ramo:
  // somava 0 recuperável (BR-002) e o comprador B2B ficava SEM crédito nenhum. Sem risco de dobra: no
  // por_dentro não existe IBS/CBS por fora p/ creditar duas vezes.
  const porDentro = ctx({
    lado: 'reforma', vendedorRegime: 'SIMPLES',
    vendedorSimples: { modoReforma: 'por_dentro', parcelaIcms: r('0') },
    aliqIbsCbsAno: r('0.265'), creditoSimplesPorDentroFrac: r('0.30'),
  })
  const precoFixo = (tributos: EspecTributo[]) =>
    precificarOperacao({ custoLiquido: m('727.50'), matriz: MATRIZ, tributos, objetivo: 'keep_price', precoHoje: m('1119.23') })

  it('Simples por dentro com IS 8% por fora: crédito = fração embutida 88,98 (idêntico ao caso sem IS)', () => {
    const comIs = precoFixo([trib('IS', '0.08', 'OUTSIDE', 'NAO_RECUPERAVEL')])
    const c = custoCompradorOperacao(comIs, REGULAR, porDentro)
    expect(comIs.totalNota.toDecimalString()).toBe('1208.77') // 1.119,23 + IS 89,54 (o comprador paga o Seletivo)
    expect(c.creditoComprador.toDecimalString()).toBe('88.98') // 1.119,23 × 0,265 × 0,30
    expect(c.custoCompradorLiquido.toDecimalString()).toBe('1119.79')
    expect(c.memoria.map((p) => p.valor).join(' ')).toContain('LC 214 art. 41')
    expect(custoCompradorOperacao(precoFixo([]), REGULAR, porDentro).creditoComprador.toDecimalString()).toBe('88.98')
  })

  it('vendedor por FORA (com IBS/CBS recuperável): crédito segue sendo só o por-fora — nada de dobra', () => {
    const porFora = precoFixo(R2033_DUAS_LINHAS)
    const c = custoCompradorOperacao(porFora, REGULAR, ctx({
      lado: 'reforma', vendedorRegime: 'SIMPLES',
      vendedorSimples: { modoReforma: 'por_fora', parcelaIcms: r('0') },
      aliqIbsCbsAno: r('0.265'), creditoSimplesPorDentroFrac: r('1'),
    }))
    expect(c.creditoComprador.toDecimalString()).toBe('296.59') // IBS 198,10 + CBS 98,49; sem fração embutida
  })
})

describe('cronograma da transição p/ comércio (spec v2 §5.3)', () => {
  it('fracaoIcmsVigente == fracaoIssVigente em 2026..2033 (mesma tabela do ADCT 128)', () => {
    for (const ano of [2026, 2027, 2028, 2029, 2030, 2031, 2032, 2033]) {
      expect(fracaoIcmsVigente(ano).scaled).toBe(fracaoIssVigente(ano).scaled)
    }
    expect(fracaoIcmsVigente(2028).scaled).toBe(r('1').scaled)
    expect(fracaoIcmsVigente(2029).scaled).toBe(r('0.9').scaled)
    expect(fracaoIcmsVigente(2032).scaled).toBe(r('0.6').scaled)
    expect(fracaoIcmsVigente(2033).scaled).toBe(r('0').scaled)
  })
  it('IPI vigente só até 2026; zerado de 2027 em diante', () => {
    expect(ipiVigente(2026)).toBe(true)
    expect(ipiVigente(2027)).toBe(false)
    expect(ipiVigente(2033)).toBe(false)
  })
})
