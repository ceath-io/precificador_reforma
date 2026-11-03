/**
 * Presumido S2a — GOLDEN real: empresa REAL anonimizada ("cliente A"), 2º trimestre/2026 (apurado 30/06/2026).
 * Fonte: relatórios oficiais de apuração (identificação removida na exportação do módulo).
 * Sela AO CENTAVO as mecânicas "grau cliente A": presunção por atividade, aplicações financeiras a 100%
 * (entram no IRPJ 15% + adicional 10% e na CSLL), IRRF a compensar, descontos concedidos e a majoração
 * LC 224/25 (ver [[reference_lc224_presumido]]). Alvos do DARF: IRPJ a recolher 140.707,45 (cod 2089) e
 * CSLL 75.104,75 (cod 2372). PIS/COFINS (mensais) têm golden próprio no S3.
 *
 * Modelagem: as ~40 linhas por cliente do relatório são agregadas em 2 "buckets" de presunção — aluguel
 * (32%/32%, 739.138,49) e o resto operacional (8%/12%, 3.212.464,90) — pois a base por atividade arredondada
 * e somada = os mesmos totais do relatório (base IRPJ seção 1 = 493.521,51; CSLL = 622.020,11 sem financeira).
 */
import { calcularPresumido } from '@/lib/fiscal/motor/regimes/presumido'
import {
  TABELA_PRESUMIDO_CANONICA as TAB, TABELA_PRESUMIDO_LC224 as TAB_LC224,
} from './_fixtures/presumido-canonico'

const linha = (r: ReturnType<typeof calcularPresumido>, t: string) => r.linhas.find((l) => l.tributo === t)

describe('Presumido S2a · GOLDEN (cliente A) 2ºT/2026 (bate o DARF ao centavo)', () => {
  const r = calcularPresumido(TAB_LC224, {
    meses: 3,
    atividades: [
      { categoria: 'servico_geral', receita: '739138.49' }, // aluguel próprio — presunção 32%/32%
      { categoria: 'comercio_industria', receita: '3212464.90' }, // venda de imóveis + outras — 8%/12%
    ],
    receitaFinanceira: '169996.43', // rendas de aplicações financeiras (presunção 100%)
    irrfFonte: '27599.63', // IRRF retido a compensar
    descontos: [{ valor: '339.19', presuncaoIrpj: '0.08', presuncaoCsll: '0.12' }],
    lc224: {}, // majoração ligada; acumulado anterior = 0 (evento "(1.250.000,00 + 0,00)")
    basePisCofins: '0.00', // PIS/COFINS são mensais, apurados à parte (golden no S3)
  })

  it('bases consolidadas (incluem financeira 100% + adicional LC 224/25)', () => {
    expect(r.baseIrpj).toBe('697228.31')
    expect(r.baseCsll).toBe('834497.17')
  })

  it('IRPJ: 15% sobre a base + adicional de 10% sobre o excedente de 60.000', () => {
    expect(linha(r, 'IRPJ')?.valor).toBe('104584.25') // 697.228,31 × 15%
    expect(linha(r, 'IRPJ_ADICIONAL')?.base).toBe('637228.31') // 697.228,31 − 60.000
    expect(linha(r, 'IRPJ_ADICIONAL')?.valor).toBe('63722.83') // × 10%
  })

  it('IRPJ a recolher = devido (168.307,08) − IRRF a compensar (27.599,63)', () => {
    expect(r.deducoes).toEqual([{ tipo: 'IRRF_A_COMPENSAR', tributo: 'IRPJ', valor: '27599.63' }])
    expect(r.irpjARecolher).toBe('140707.45') // DARF 2089
  })

  it('CSLL: 9% sobre a base consolidada', () => {
    expect(linha(r, 'CSLL')?.valor).toBe('75104.75') // 834.497,17 × 9% — DARF 2372
    expect(r.csllARecolher).toBe('75104.75')
  })

  it('LC 224/25: excedente, rateio por atividade e bases adicionais (floor)', () => {
    const lc = r.memoria.lc224 as Record<string, unknown>
    expect(lc.limite_periodo).toBe('1250000.00') // 5.000.000 × 3/12
    expect(lc.receita_majoravel).toBe('3951264.20') // exclui financeira; menos descontos
    expect(lc.excedente).toBe('2701264.20') // 3.951.264,20 − 1.250.000
    expect(lc.base_adic_irpj).toBe('33737.51') // 0,8% comércio + 3,2% serviço
    expect(lc.base_adic_csll).toBe('42521.33') // 1,2% comércio + 3,2% serviço
    // rateio maior-resto reproduz os buckets do relatório (505.308,74 serviço / 2.195.955,46 comércio)
    const buckets = lc.buckets as Array<Record<string, string>>
    const fatias = buckets.map((b) => b.excedente_rateado).sort()
    expect(fatias).toEqual(['2195955.46', '505308.74'])
  })

  it('financeira registrada em separado; receita das atividades não a inclui', () => {
    expect(r.receitaFinanceira).toBe('169996.43')
    expect(r.receitaTotal).toBe('3951603.39') // 739.138,49 + 3.212.464,90 (bruto, sem descontos)
  })
})

describe('Presumido S3 · GOLDEN PIS/COFINS (cliente A) jun/2026 (mensal, cumulativo)', () => {
  // PIS/COFINS são MENSAIS (jun); base = receita bruta do mês (recebimentos/caixa da imobiliária) =
  // 990.271,92. As rendas de aplicações financeiras (169.996,43) NÃO entram na base do cumulativo.
  const r = calcularPresumido(TAB, {
    meses: 1,
    atividades: [{ categoria: 'comercio_industria', receita: '990271.92' }], // receita bruta do mês
    receitaFinanceira: '169996.43', // fora de PIS/COFINS — prova a exclusão
    // sem basePisCofins → usa a receita das atividades (que NÃO inclui a financeira)
  })
  it('PIS 0,65% e COFINS 3% sobre 990.271,92; financeira excluída → bate o DARF', () => {
    expect(linha(r, 'PIS')?.base).toBe('990271.92') // NÃO 1.160.268,35 (não somou a financeira)
    expect(linha(r, 'PIS')?.valor).toBe('6436.77') // DARF 8109
    expect(linha(r, 'COFINS')?.valor).toBe('29708.16') // DARF 2172
  })
  it('override basePisCofins também sela os mesmos valores', () => {
    const r2 = calcularPresumido(TAB, {
      meses: 1,
      atividades: [{ categoria: 'comercio_industria', receita: '1.00' }],
      basePisCofins: '990271.92',
    })
    expect(linha(r2, 'PIS')?.valor).toBe('6436.77')
    expect(linha(r2, 'COFINS')?.valor).toBe('29708.16')
  })
})

describe('Presumido S2a · mecânicas isoladas', () => {
  it('aplicações financeiras entram no IRPJ e na CSLL a 100% (sem LC224/adicional)', () => {
    const r = calcularPresumido(TAB, {
      meses: 3,
      atividades: [{ categoria: 'comercio_industria', receita: '100000.00' }],
      receitaFinanceira: '50000.00',
      basePisCofins: '0.00',
    })
    // base IRPJ = 100.000×8% + 50.000×100% = 8.000 + 50.000 = 58.000 (< 60.000 → sem adicional)
    expect(r.baseIrpj).toBe('58000.00')
    expect(r.baseCsll).toBe('62000.00') // 100.000×12% + 50.000
    expect(linha(r, 'IRPJ')?.valor).toBe('8700.00') // 58.000 × 15%
    expect(linha(r, 'IRPJ_ADICIONAL')?.valor).toBe('0.00')
    expect(linha(r, 'PIS')?.valor).toBe('0.00') // financeira fora de PIS/COFINS; base 0
  })

  it('IRRF é crédito EXCLUSIVO do IRPJ: excesso vira saldo credor, não abate CSLL [fold review ALTA]', () => {
    const r = calcularPresumido(TAB, {
      meses: 3,
      atividades: [{ categoria: 'comercio_industria', receita: '100000.00' }], // IRPJ devido 1.200; CSLL 1.080
      irrfFonte: '999999.00',
      basePisCofins: '0.00',
    })
    expect(r.irpjARecolher).toBe('0.00') // IRRF zera o IRPJ
    expect(r.totalARecolher).toBe('1080.00') // CSLL PRESERVADA — o excesso de IRRF não a abate
    expect(r.deducoes).toEqual([{ tipo: 'IRRF_A_COMPENSAR', tributo: 'IRPJ', valor: '1200.00' }]) // só o aplicado
    const irrf = (r.memoria.irrf as Record<string, string>)
    expect(irrf.saldo_credor).toBe('998799.00') // 999.999 − 1.200
  })

  it('desconto que excede a base presumida → falha ALTO (não zera em silêncio) [fold review MÉDIA]', () => {
    expect(() =>
      calcularPresumido(TAB, {
        meses: 3,
        atividades: [{ categoria: 'comercio_industria', receita: '1000.00' }],
        descontos: [{ valor: '1500.00', presuncaoIrpj: '0.08', presuncaoCsll: '0.12' }],
        basePisCofins: '0.00',
      }),
    ).toThrow(/base consolidada negativa/)
  })

  it('presunção acima de 1,0 (percentual no lugar de fração) → falha ALTO [fold review MÉDIA]', () => {
    expect(() =>
      calcularPresumido(TAB, {
        meses: 3,
        atividades: [{ categoria: 'comercio_industria', receita: '1000.00', presuncaoIrpj: '32' }],
      }),
    ).toThrow(/acima de 1,0/)
  })

  it('desconto reduz a base na presunção informada', () => {
    const r = calcularPresumido(TAB, {
      meses: 3,
      atividades: [{ categoria: 'comercio_industria', receita: '100000.00' }],
      descontos: [{ valor: '10000.00', presuncaoIrpj: '0.08', presuncaoCsll: '0.12' }],
      basePisCofins: '0.00',
    })
    expect(r.baseIrpj).toBe('7200.00') // (100.000 − 10.000) × 8%
    expect(r.baseCsll).toBe('10800.00') // (100.000 − 10.000) × 12%
  })

  it('LC 224/25 sem excedente (receita ≤ limite) → sem majoração', () => {
    const r = calcularPresumido(TAB_LC224, {
      meses: 3,
      atividades: [{ categoria: 'comercio_industria', receita: '500000.00' }],
      lc224: {},
      basePisCofins: '0.00',
    })
    const lc = r.memoria.lc224 as Record<string, unknown>
    expect(lc.excedente).toBe('0.00')
    expect(lc.base_adic_irpj).toBe('0.00')
    expect(r.baseIrpj).toBe('40000.00') // 500.000 × 8%, sem acréscimo
  })

  it('LC 224/25 aplicada sem parâmetros na tabela → falha ALTO', () => {
    expect(() =>
      calcularPresumido(TAB, {
        meses: 3,
        atividades: [{ categoria: 'comercio_industria', receita: '9000000.00' }],
        lc224: {},
      }),
    ).toThrow(/lc224MajoracaoFrac/)
  })

  it('acumulado anterior aumenta o limite do período', () => {
    const r = calcularPresumido(TAB_LC224, {
      meses: 3,
      atividades: [{ categoria: 'comercio_industria', receita: '2000000.00' }],
      lc224: { acumuladoAnterior: '750000.00' }, // limite efetivo = 1.250.000 + 750.000 = 2.000.000
      basePisCofins: '0.00',
    })
    const lc = r.memoria.lc224 as Record<string, unknown>
    expect(lc.excedente).toBe('0.00') // 2.000.000 − 2.000.000
  })

  it('sem extensões, o resultado do S1 é preservado (regressão)', () => {
    const r = calcularPresumido(TAB, { meses: 3, atividades: [{ categoria: 'comercio_industria', receita: '300000.00' }] })
    expect(r.baseIrpj).toBe('24000.00')
    expect(r.total).toBe('17790.00') // idêntico ao S1
    expect(r.deducoes).toEqual([])
    expect(r.irpjARecolher).toBe('3600.00')
  })
})
