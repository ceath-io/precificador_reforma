/**
 * Matriz de crédito do vendedor na compra — custo líquido HOJE × REFORMA (spec v2 §4, fatia 1a comércio).
 * Dourado AC-101: compra NF R$ 1.000,00 (ICMS 180,00 · PIS 16,50 · COFINS 76,00 · IPI 0), fornecedor regular.
 *   HOJE: Presumido 820,00 · Real 727,50 · Simples 1.000,00.
 *   2033 (IBS/CBS 26,5% INJETADA, repasse 1, fração do ICMS que sai = 1, PIS/COFINS/IPI saem): base 727,50 →
 *   IBS/CBS 192,79 → crédito cheio → líquido 727,50; Simples por dentro: crédito 0 → 920,29; repasse 0 (AC-108):
 *   base 1.000,00, custo bruto 1.265,00, líquido 1.000,00.
 * Desoneração POR ANO (§5.3, frações injetadas) + CRÉDITOS VELHOS remanescentes (A1/§4.5 — matriz §4.1 sobre
 *   os destacados que NÃO saíram): 2027 (fração ICMS 0, PIS/COFINS saem) base 907,50 − crédito velho ICMS 180
 *   → líquido 727,50; 2030 (fração 0,2) base 871,50 − ICMS×0,8 = 144 → 727,50; 2026 (nada sai, IBS/CBS 0)
 *   créditos velhos INTEGRAIS → custo ≡ HOJE (Presumido 820,00; Real 727,50). 2033: nada remanesce (intocado).
 * Também AC-105 (mão de obra integral, BR-101), BR-103, AC-109 (override), ST/monofásico, fornecedor Simples,
 * despesa direta com/sem IBS/CBS, piso 0 e erros de domínio. Alíquota nunca hard-coded no motor: entra por parâmetro.
 * Valores de transição extraídos RODANDO o motor (scratchpad/extrair-dourados.mts, 07-set-2026).
 *
 * S2 §13.2 — INDÚSTRIA (fabricacao), fatia 2a (08-set-2026): dourado AC-201 (custo): insumo pago 1.100,00
 *   (1.000 + IPI 100 POR FORA; ICMS 180 destacado) → Presumido industrial credita ICMS+IPI = 280,00 → HOJE
 *   820,00 (o mesmo 820 do AC-101 — o IPI pago volta como crédito, RIPI art. 226); Real industrial (PIS 13,53
 *   + COFINS 62,32 destacados) credita os 4 = 355,85 → 744,15; Simples industrial 1.100,00 (nada credita).
 *   AC-205 (mercadoria_revenda em caso industrial NÃO credita IPI; override BR-104 vence), AC-206 (natureza
 *   não suportada → erro, nunca cálculo silencioso de comércio) e transição: 2026 ≡ HOJE ao centavo COM o
 *   crédito de IPI (remanescente enquanto `!pisCofinsIpiSaem`); 2027+ o IPI sai da base e NÃO remanesce
 *   (corte seco, LC 214); 2033 intocado (só IBSCBS). Comércio (naturezas ausente ou ['revenda']) ≡ 1a —
 *   os describes acima são a prova de não-regressão e não foram alterados.
 *
 * S3 §14.2 — SERVIÇO (prestação), fatia 3a (08-set-2026): eixo TRI-ESTADO (['servico'] puro destrava; mistas
 *   seguem AC-206). Dourados de CUSTO: AC-301 (Presumido serviço: mão de obra 300 + insumo 200 c/ ICMS 36
 *   destacado + serviço tomado 100 → ZERO créditos → 600,00 — prestador não é contribuinte de ICMS/IPI, o
 *   destacado fica no custo) e AC-302 (Real serviço: credita SÓ os PIS/COFINS destacados = 27,75 → 572,25;
 *   ICMS 36 segue custo; override BR-104 força ICMS → 564,00; Simples → 600,00). Transição A1 herdada:
 *   2026 ≡ HOJE ao centavo (o remanescente de ICMS é CALCULADO e negado pela MATRIZ, não pelo valor);
 *   2027 REAL: PIS/COFINS não remanescem e o IBS/CBS credita cheio (572,25 — neutro p/ quem já creditava).
 *   Comércio (1a) e indústria (2a) acima seguem byte-idênticos — prova de não-regressão do eixo.
 */
import {
  custoLiquidoHoje, custoLiquidoReforma, CustoLiquidoInvalido,
} from '@/lib/fiscal/motor/preco-operacao/custo-liquido'
import type {
  Componente, ContextoVendedor, ParametrosReformaCusto, SimplesModoReforma,
} from '@/lib/fiscal/motor/preco-operacao/tipos'
import { Money, Rate } from '@/lib/fiscal/motor/money'

const m = (s: string) => Money.fromDecimalString(s)
const r = (s: string) => Rate.fromFractionString(s)

/** Compra dourada do AC-101 (comércio, fornecedor regular, item normal). */
const COMPRA_AC101: Componente = {
  descricao: 'Mercadoria AC-101',
  tipo: 'mercadoria_revenda',
  valorBruto: m('1000.00'),
  tributos: { icms: m('180.00'), pis: m('16.50'), cofins: m('76.00') },
  fornecedorRegime: 'REGULAR',
  regimeItem: 'normal',
  comIbsCbs: false,
}
const comp = (o: Partial<Componente> = {}): Componente => ({ ...COMPRA_AC101, ...o })

const PRESUMIDO: ContextoVendedor = { regime: 'PRESUMIDO' }
const REAL: ContextoVendedor = { regime: 'REAL' }
const simples = (modoReforma: SimplesModoReforma): ContextoVendedor => ({
  regime: 'SIMPLES', simples: { anexo: 'I', rbt12: m('1000000.00'), modoReforma },
})
// 2033: transição completa — TODO o ICMS(+ST) destacado sai (fração 1) e PIS/COFINS/IPI já saíram (§5.3).
const P2033: ParametrosReformaCusto = {
  ano: 2033, aliqIbsCbs: r('0.265'), repasseFornecedorFrac: r('1'), creditoSimplesPorDentroFrac: r('1'),
  fracaoIcmsQueSai: r('1'), pisCofinsIpiSaem: true,
}
const rotulos = (res: { memoria: Array<{ rotulo: string }> }) => res.memoria.map((p) => p.rotulo)

describe('AC-101 — HOJE (§4.1): matriz por regime do vendedor', () => {
  it('Presumido credita ICMS 180 → custo líquido 820,00 (PIS/COFINS não creditam)', () => {
    const res = custoLiquidoHoje([comp()], PRESUMIDO)
    expect(res.lado).toBe('hoje')
    expect(res.ano).toBeUndefined()
    expect(res.custoBruto.toDecimalString()).toBe('1000.00')
    expect(res.creditosTotal.toDecimalString()).toBe('180.00')
    expect(res.creditosPorTributo.ICMS.toDecimalString()).toBe('180.00')
    expect(res.creditosPorTributo.PIS.toDecimalString()).toBe('0.00')
    expect(res.creditosPorTributo.COFINS.toDecimalString()).toBe('0.00')
    expect(res.custoLiquido.toDecimalString()).toBe('820.00')
    const linha = res.componentes[0]
    expect(linha.creditos.map((k) => k.tributo)).toEqual(['ICMS'])
    expect(linha.creditos[0].regra).toContain('§4.1')
    expect(linha.override).toBe(false)
    expect(linha.memoria.join(' | ')).toContain('PRESUMIDO (cumulativo) não credita')
    expect(res.avisos).toEqual([])
  })

  it('Real credita ICMS + PIS + COFINS = 272,50 → custo líquido 727,50 (AC-102)', () => {
    const res = custoLiquidoHoje([comp()], REAL)
    expect(res.creditosTotal.toDecimalString()).toBe('272.50')
    expect(res.creditosPorTributo.ICMS.toDecimalString()).toBe('180.00')
    expect(res.creditosPorTributo.PIS.toDecimalString()).toBe('16.50')
    expect(res.creditosPorTributo.COFINS.toDecimalString()).toBe('76.00')
    expect(res.custoLiquido.toDecimalString()).toBe('727.50')
    expect(res.componentes[0].creditos.map((k) => k.tributo)).toEqual(['ICMS', 'PIS', 'COFINS'])
  })

  it('Simples não credita nada → custo líquido 1.000,00 (AC-103)', () => {
    const res = custoLiquidoHoje([comp()], simples('por_dentro'))
    expect(res.creditosTotal.toDecimalString()).toBe('0.00')
    expect(res.custoLiquido.toDecimalString()).toBe('1000.00')
    expect(res.componentes[0].creditos).toEqual([])
    expect(res.componentes[0].memoria.join(' | ')).toContain('SIMPLES: nenhum crédito')
  })

  it('memória de totais: Custo bruto · Créditos ICMS/PIS/COFINS · Créditos (total) · Custo líquido', () => {
    const res = custoLiquidoHoje([comp()], PRESUMIDO)
    expect(rotulos(res)).toEqual(expect.arrayContaining([
      'Custo bruto', 'Créditos ICMS', 'Créditos PIS', 'Créditos COFINS', 'Créditos (total)', 'Custo líquido',
    ]))
    expect(res.memoria.find((p) => p.rotulo === 'Custo líquido')?.valor).toBe('820.00')
  })
})

describe('AC-101 — REFORMA 2033 (§4.2/§4.4): base desonerada + IBS/CBS por fora + crédito × elegibilidade', () => {
  it('Presumido (regular na reforma): base 727,50 · IBS/CBS 192,79 · crédito 192,79 · líquido 727,50', () => {
    const res = custoLiquidoReforma([comp()], PRESUMIDO, P2033)
    expect(res.lado).toBe('reforma')
    expect(res.ano).toBe(2033)
    const linha = res.componentes[0]
    expect(linha.baseEconomica?.toDecimalString()).toBe('727.50')
    expect(linha.custoBruto.toDecimalString()).toBe('920.29')
    expect(linha.creditos).toHaveLength(1)
    expect(linha.creditos[0].tributo).toBe('IBSCBS')
    expect(linha.creditos[0].valor.toDecimalString()).toBe('192.79')
    expect(linha.custoLiquido.toDecimalString()).toBe('727.50')
    expect(linha.override).toBe(false)
    expect(res.custoBruto.toDecimalString()).toBe('920.29')
    expect(res.creditosTotal.toDecimalString()).toBe('192.79')
    expect(res.creditosPorTributo.IBSCBS.toDecimalString()).toBe('192.79')
    expect(res.custoLiquido.toDecimalString()).toBe('727.50')
    expect(res.avisos).toEqual([])
  })

  it('Real: 2033 idêntico ao Presumido (custo neutro p/ quem credita) — AC-102', () => {
    const res = custoLiquidoReforma([comp()], REAL, P2033)
    expect(res.custoLiquido.toDecimalString()).toBe('727.50')
    expect(res.creditosTotal.toDecimalString()).toBe('192.79')
  })

  it('Simples por dentro: crédito 0 → líquido 920,29 + aviso (crédito fica no DAS)', () => {
    const res = custoLiquidoReforma([comp()], simples('por_dentro'), P2033)
    expect(res.custoBruto.toDecimalString()).toBe('920.29')
    expect(res.creditosTotal.toDecimalString()).toBe('0.00')
    expect(res.custoLiquido.toDecimalString()).toBe('920.29')
    expect(res.componentes[0].creditos).toEqual([])
    expect(res.componentes[0].memoria.join(' | ')).toContain('SIMPLES por dentro')
    expect(res.avisos.some((a) => a.includes('SIMPLES por dentro'))).toBe(true)
  })

  it('Simples por fora: crédito cheio como regular → líquido 727,50', () => {
    const res = custoLiquidoReforma([comp()], simples('por_fora'), P2033)
    expect(res.creditosTotal.toDecimalString()).toBe('192.79')
    expect(res.custoLiquido.toDecimalString()).toBe('727.50')
    expect(res.avisos).toEqual([])
  })

  it('AC-108 repasse 0: base 1.000,00 · custo bruto 1.265,00 · líquido 1.000,00; memória e aviso registram o repasse', () => {
    const res = custoLiquidoReforma([comp()], PRESUMIDO, { ...P2033, repasseFornecedorFrac: r('0') })
    const linha = res.componentes[0]
    expect(linha.baseEconomica?.toDecimalString()).toBe('1000.00')
    expect(linha.custoBruto.toDecimalString()).toBe('1265.00')
    expect(linha.creditos[0].valor.toDecimalString()).toBe('265.00')
    expect(res.custoLiquido.toDecimalString()).toBe('1000.00')
    expect(linha.memoria.join(' | ')).toContain('repasse 0')
    expect(res.avisos.some((a) => a.includes('repasse do fornecedor 0'))).toBe(true)
    expect(res.memoria.find((p) => p.rotulo === 'Repasse do fornecedor (DP-2)')?.valor).toBe('0')
  })

  it('repasse 0,5: desoneração 136,25 → base 863,75 · IBS/CBS 228,89 · líquido 863,75', () => {
    const res = custoLiquidoReforma([comp()], PRESUMIDO, { ...P2033, repasseFornecedorFrac: r('0.5') })
    const linha = res.componentes[0]
    expect(linha.baseEconomica?.toDecimalString()).toBe('863.75')
    expect(linha.custoBruto.toDecimalString()).toBe('1092.64')
    expect(linha.creditos[0].valor.toDecimalString()).toBe('228.89')
    expect(linha.custoLiquido.toDecimalString()).toBe('863.75')
  })

  it('memória de totais cita ano, alíquota injetada e Créditos IBSCBS', () => {
    const res = custoLiquidoReforma([comp()], PRESUMIDO, P2033)
    expect(res.memoria.find((p) => p.rotulo === 'Ano')?.valor).toBe('2033')
    expect(res.memoria.find((p) => p.rotulo === 'Alíquota IBS/CBS (injetada)')?.valor).toBe('0.265')
    expect(rotulos(res)).toEqual(expect.arrayContaining(['Custo bruto', 'Créditos IBSCBS', 'Créditos (total)', 'Custo líquido']))
  })
})

describe('AC-105 — mão de obra R$ 300 nunca credita (BR-101)', () => {
  const mo = comp({ descricao: 'Montagem', tipo: 'mao_de_obra', valorBruto: m('300.00'), tributos: {} })
  it('HOJE: integral 300,00, memória "BR-101"', () => {
    const res = custoLiquidoHoje([mo], REAL)
    expect(res.custoLiquido.toDecimalString()).toBe('300.00')
    expect(res.componentes[0].creditos).toEqual([])
    expect(res.componentes[0].memoria.join(' | ')).toContain('BR-101')
  })
  it('REFORMA: integral 300,00, sem IBS/CBS, memória "BR-101"', () => {
    const res = custoLiquidoReforma([mo], REAL, P2033)
    expect(res.custoBruto.toDecimalString()).toBe('300.00')
    expect(res.custoLiquido.toDecimalString()).toBe('300.00')
    expect(res.componentes[0].baseEconomica).toBeUndefined()
    expect(res.componentes[0].memoria.join(' | ')).toContain('BR-101')
  })
  it('override true numa mão de obra é ignorado (BR-101 é absoluto) e a linha não marca override', () => {
    const res = custoLiquidoHoje([comp({ ...mo, creditavelHojeOverride: true })], REAL)
    expect(res.custoLiquido.toDecimalString()).toBe('300.00')
    expect(res.componentes[0].override).toBe(false)
    expect(res.componentes[0].memoria.join(' | ')).toContain('override de crédito ignorado')
    expect(res.avisos).toEqual([])
  })
})

describe('BR-103 — tributo_nao_reformado não entra no custo', () => {
  const irpj = comp({
    descricao: 'IRPJ/CSLL', tipo: 'tributo_nao_reformado', valorBruto: m('999.00'), tributos: {}, aliquotaNoPreco: r('0.0228'),
  })
  it('HOJE: custo bruto 0, líquido 0 (valorBruto ignorado)', () => {
    const res = custoLiquidoHoje([irpj], PRESUMIDO)
    expect(res.custoBruto.toDecimalString()).toBe('0.00')
    expect(res.custoLiquido.toDecimalString()).toBe('0.00')
    expect(res.componentes[0].memoria.join(' | ')).toContain('BR-103')
  })
  it('REFORMA: idem', () => {
    const res = custoLiquidoReforma([irpj], PRESUMIDO, P2033)
    expect(res.custoBruto.toDecimalString()).toBe('0.00')
    expect(res.custoLiquido.toDecimalString()).toBe('0.00')
  })
})

describe('AC-109 — override humano vence a derivação (BR-104) e aparece em aviso + memória', () => {
  it('HOJE, Real com creditavelHojeOverride=false → 0 crédito, líquido 1.000,00, override=true', () => {
    const res = custoLiquidoHoje([comp({ creditavelHojeOverride: false })], REAL)
    expect(res.custoLiquido.toDecimalString()).toBe('1000.00')
    expect(res.componentes[0].creditos).toEqual([])
    expect(res.componentes[0].override).toBe(true)
    expect(res.componentes[0].memoria.join(' | ')).toContain('BR-104')
    expect(res.avisos.some((a) => a.includes('override') && a.includes('Mercadoria AC-101'))).toBe(true)
  })
  it('HOJE, Simples com creditavelHojeOverride=true → nada: o regime do vendedor vence o "Sim" (D-6h-3) → 1.000,00', () => {
    // 6h (D-6h-3, CALC-4): o "Sim" força só o que o regime do vendedor permite — e o optante do Simples não credita
    // nada na compra (LC 123 art. 23 caput). Na 6g o "Sim" dava ICMS + PIS + COFINS (272,50) que não existem.
    const res = custoLiquidoHoje([comp({ creditavelHojeOverride: true, tributos: { ...COMPRA_AC101.tributos, ipi: m('50.00') } })], simples('por_dentro'))
    expect(res.creditosTotal.toDecimalString()).toBe('0.00')
    expect(res.custoLiquido.toDecimalString()).toBe('1000.00')
    expect(res.componentes[0].override).toBe(true) // a decisão humana foi informada (e vai no aviso), mas não pôde valer
    expect(res.componentes[0].creditos).toEqual([])
    expect(res.componentes[0].memoria.join(' | ')).toContain('o regime não permite')
  })
  it('REFORMA, Presumido com creditavelReformaOverride=false → crédito 0, líquido 920,29, override=true', () => {
    const res = custoLiquidoReforma([comp({ creditavelReformaOverride: false })], PRESUMIDO, P2033)
    expect(res.custoLiquido.toDecimalString()).toBe('920.29')
    expect(res.componentes[0].override).toBe(true)
    expect(res.avisos.some((a) => a.includes('override de crédito (reforma)'))).toBe(true)
  })
  it('REFORMA, Simples por dentro com creditavelReformaOverride=true → crédito 0, líquido 920,29 (o regime vence o "Sim")', () => {
    // 6h (D-6h-3): o Simples por dentro não credita IBS/CBS na compra — o crédito fica no DAS (LC 214 art. 41) —, e
    // a decisão humana não muda isso. Na 6g o "Sim" creditava os 192,79.
    const res = custoLiquidoReforma([comp({ creditavelReformaOverride: true })], simples('por_dentro'), P2033)
    expect(res.creditosTotal.toDecimalString()).toBe('0.00')
    expect(res.custoLiquido.toDecimalString()).toBe('920.29') // 727,50 de base + 192,79 de IBS/CBS pago e não creditado
    expect(res.componentes[0].override).toBe(true)
    expect(res.componentes[0].memoria.join(' | ')).toContain('o regime não permite')
  })
  it('override null/undefined = deriva pela matriz (sem flag)', () => {
    const res = custoLiquidoHoje([comp({ creditavelHojeOverride: null })], PRESUMIDO)
    expect(res.custoLiquido.toDecimalString()).toBe('820.00')
    expect(res.componentes[0].override).toBe(false)
  })
})

describe('regime do item — ST, monofásico, isento (§4.1)', () => {
  it('Presumido com item ST não credita ICMS (retido é custo) → 1.000,00', () => {
    const res = custoLiquidoHoje([comp({ regimeItem: 'st', tributos: { icms: m('180.00'), icmsSt: m('50.00') } })], PRESUMIDO)
    expect(res.creditosTotal.toDecimalString()).toBe('0.00')
    expect(res.custoLiquido.toDecimalString()).toBe('1000.00')
    expect(res.componentes[0].memoria.join(' | ')).toContain('item ST')
  })
  it('Real com item monofásico credita ICMS mas não PIS/COFINS → 820,00', () => {
    const res = custoLiquidoHoje([comp({ regimeItem: 'monofasico' })], REAL)
    expect(res.creditosPorTributo.ICMS.toDecimalString()).toBe('180.00')
    expect(res.creditosPorTributo.PIS.toDecimalString()).toBe('0.00')
    expect(res.creditosPorTributo.COFINS.toDecimalString()).toBe('0.00')
    expect(res.custoLiquido.toDecimalString()).toBe('820.00')
    expect(res.componentes[0].memoria.join(' | ')).toContain('monofásico')
  })
  it('Real com item ST: ICMS 0, PIS/COFINS creditam → 907,50', () => {
    const res = custoLiquidoHoje([comp({ regimeItem: 'st' })], REAL)
    expect(res.creditosTotal.toDecimalString()).toBe('92.50')
    expect(res.custoLiquido.toDecimalString()).toBe('907.50')
  })
  it('Presumido com item isento → 1.000,00', () => {
    const res = custoLiquidoHoje([comp({ regimeItem: 'isento' })], PRESUMIDO)
    expect(res.custoLiquido.toDecimalString()).toBe('1000.00')
  })
})

describe('fornecedor SIMPLES (LC 123 art. 23 hoje; fração embutida na reforma)', () => {
  const doSimplesDentro = comp({ fornecedorRegime: 'SIMPLES_POR_DENTRO', tributos: { icms: m('50.00') } })
  it('HOJE: Presumido credita só o ICMS informado (50) → 950,00; memória cita LC 123', () => {
    const res = custoLiquidoHoje([doSimplesDentro], PRESUMIDO)
    expect(res.creditosPorTributo.ICMS.toDecimalString()).toBe('50.00')
    expect(res.custoLiquido.toDecimalString()).toBe('950.00')
    expect(res.componentes[0].memoria.join(' | ')).toContain('LC 123')
  })
  it('HOJE: Real com fornecedor Simples sem PIS/COFINS destacados credita só o ICMS → 950,00', () => {
    const res = custoLiquidoHoje([doSimplesDentro], REAL)
    expect(res.creditosTotal.toDecimalString()).toBe('50.00')
    expect(res.custoLiquido.toDecimalString()).toBe('950.00')
  })
  it('REFORMA: fornecedor SIMPLES_POR_DENTRO → base = valor bruto, sem IBS/CBS por fora; crédito = 1.000 × 26,5% × fração 1 = 265,00 → 735,00', () => {
    const res = custoLiquidoReforma([doSimplesDentro], PRESUMIDO, P2033)
    const linha = res.componentes[0]
    expect(linha.baseEconomica?.toDecimalString()).toBe('1000.00')
    expect(linha.custoBruto.toDecimalString()).toBe('1000.00')
    expect(linha.creditos[0].valor.toDecimalString()).toBe('265.00')
    expect(linha.creditos[0].regra).toContain('fração embutida')
    expect(res.custoLiquido.toDecimalString()).toBe('735.00')
  })
  it('REFORMA: fração embutida 0,5 → crédito 132,50 → 867,50', () => {
    const res = custoLiquidoReforma([doSimplesDentro], PRESUMIDO, { ...P2033, creditoSimplesPorDentroFrac: r('0.5') })
    expect(res.creditosTotal.toDecimalString()).toBe('132.50')
    expect(res.custoLiquido.toDecimalString()).toBe('867.50')
  })
  it('REFORMA: crédito da fração embutida é UMA divisão (10,01 × 0,265 × 0,5 = 1,326325 → 1,33)', () => {
    const res = custoLiquidoReforma([comp({ ...doSimplesDentro, valorBruto: m('10.01') })], PRESUMIDO, { ...P2033, creditoSimplesPorDentroFrac: r('0.5') })
    expect(res.creditosTotal.toDecimalString()).toBe('1.33')
    expect(res.custoLiquido.toDecimalString()).toBe('8.68')
  })
  it('REFORMA: vendedor Simples por dentro comprando de Simples por dentro → crédito 0 → 1.000,00', () => {
    const res = custoLiquidoReforma([doSimplesDentro], simples('por_dentro'), P2033)
    expect(res.creditosTotal.toDecimalString()).toBe('0.00')
    expect(res.custoLiquido.toDecimalString()).toBe('1000.00')
  })
  it('REFORMA: fornecedor SIMPLES_POR_FORA → nada sai da base (1.000), IBS/CBS 265 por fora, crédito cheio → 1.000,00', () => {
    const res = custoLiquidoReforma([comp({ fornecedorRegime: 'SIMPLES_POR_FORA' })], PRESUMIDO, P2033)
    const linha = res.componentes[0]
    expect(linha.baseEconomica?.toDecimalString()).toBe('1000.00')
    expect(linha.custoBruto.toDecimalString()).toBe('1265.00')
    expect(linha.creditos[0].valor.toDecimalString()).toBe('265.00')
    expect(res.custoLiquido.toDecimalString()).toBe('1000.00')
  })
})

describe('despesa direta e rateio indireto (§4.1/§4.2)', () => {
  const despesa = (comIbsCbs: boolean) => comp({ descricao: 'Frete', tipo: 'despesa_direta', valorBruto: m('100.00'), tributos: {}, comIbsCbs })
  it('HOJE: despesa direta nunca credita (com ou sem flag) → 100,00', () => {
    expect(custoLiquidoHoje([despesa(true)], REAL).custoLiquido.toDecimalString()).toBe('100.00')
    expect(custoLiquidoHoje([despesa(false)], REAL).custoLiquido.toDecimalString()).toBe('100.00')
    expect(custoLiquidoHoje([despesa(true)], REAL).componentes[0].creditos).toEqual([])
  })
  it('REFORMA: comIbsCbs=true → IBS/CBS 26,50 por fora e crédito 26,50 → líquido 100,00', () => {
    const res = custoLiquidoReforma([despesa(true)], PRESUMIDO, P2033)
    const linha = res.componentes[0]
    expect(linha.baseEconomica?.toDecimalString()).toBe('100.00')
    expect(linha.custoBruto.toDecimalString()).toBe('126.50')
    expect(linha.creditos[0].valor.toDecimalString()).toBe('26.50')
    expect(res.custoLiquido.toDecimalString()).toBe('100.00')
  })
  it('REFORMA: comIbsCbs=false → integral 100,00, sem IBS/CBS e sem crédito', () => {
    const res = custoLiquidoReforma([despesa(false)], PRESUMIDO, P2033)
    expect(res.custoBruto.toDecimalString()).toBe('100.00')
    expect(res.custoLiquido.toDecimalString()).toBe('100.00')
    expect(res.componentes[0].creditos).toEqual([])
    expect(res.componentes[0].baseEconomica).toBeUndefined()
  })
  it('rateio indireto: integral nas duas colunas', () => {
    const rateio = comp({ descricao: 'Rateio', tipo: 'rateio_indireto', valorBruto: m('50.00'), tributos: {} })
    expect(custoLiquidoHoje([rateio], REAL).custoLiquido.toDecimalString()).toBe('50.00')
    expect(custoLiquidoReforma([rateio], REAL, P2033).custoLiquido.toDecimalString()).toBe('50.00')
  })
})

describe('totais com várias linhas (§4.5) — soma das linhas, sem re-arredondar', () => {
  const linhas = [
    comp(),
    comp({ descricao: 'Montagem', tipo: 'mao_de_obra', valorBruto: m('300.00'), tributos: {} }),
    comp({ descricao: 'Rateio', tipo: 'rateio_indireto', valorBruto: m('50.00'), tributos: {} }),
    comp({ descricao: 'IRPJ/CSLL', tipo: 'tributo_nao_reformado', valorBruto: m('0.00'), tributos: {}, aliquotaNoPreco: r('0.0228') }),
  ]
  it('HOJE Presumido: bruto 1.350,00 − créditos 180,00 = 1.170,00', () => {
    const res = custoLiquidoHoje(linhas, PRESUMIDO)
    expect(res.custoBruto.toDecimalString()).toBe('1350.00')
    expect(res.creditosTotal.toDecimalString()).toBe('180.00')
    expect(res.custoLiquido.toDecimalString()).toBe('1170.00')
    expect(res.componentes).toHaveLength(4)
  })
  it('REFORMA 2033 Presumido: bruto 1.270,29 − créditos 192,79 = 1.077,50', () => {
    const res = custoLiquidoReforma(linhas, PRESUMIDO, P2033)
    expect(res.custoBruto.toDecimalString()).toBe('1270.29')
    expect(res.creditosTotal.toDecimalString()).toBe('192.79')
    expect(res.custoLiquido.toDecimalString()).toBe('1077.50')
  })
  it('G04: IBS/CBS arredonda POR LINHA (2 × 10,01 × 26,5% = 2,65 + 2,65 = 5,30, não 5,31)', () => {
    const duas = [comp({ valorBruto: m('10.01'), tributos: {} }), comp({ valorBruto: m('10.01'), tributos: {} })]
    const res = custoLiquidoReforma(duas, PRESUMIDO, P2033)
    expect(res.creditosTotal.toDecimalString()).toBe('5.30')
    expect(res.custoBruto.toDecimalString()).toBe('25.32')
    expect(res.custoLiquido.toDecimalString()).toBe('20.02')
  })
})

describe('desoneração por ano (§4.3/§5.3) + créditos velhos remanescentes (A1/§4.5)', () => {
  // COMPRA_AC101 destaca ICMS 180,00 · PIS 16,50 · COFINS 76,00 (IPI/ST ausentes)
  it('2027 (ICMS pleno: fração 0; PIS/COFINS/IPI saem): base 907,50 · IBS/CBS 192,79 (sem o ICMS que fica) + crédito velho ICMS 180 → líquido 727,50', () => {
    const res = custoLiquidoReforma([comp()], PRESUMIDO, { ...P2033, ano: 2027, fracaoIcmsQueSai: r('0') })
    const linha = res.componentes[0]
    expect(linha.baseEconomica?.toDecimalString()).toBe('907.50')
    expect(linha.custoBruto.toDecimalString()).toBe('1100.29') // 907,50 + (907,50 − ICMS 180) × 26,5% = 907,50 + 192,79 (6f)
    expect(linha.creditos.map((k) => [k.tributo, k.valor.toDecimalString()])).toEqual([['IBSCBS', '192.79'], ['ICMS', '180.00']])
    expect(res.creditosPorTributo.ICMS.toDecimalString()).toBe('180.00')
    expect(res.custoLiquido.toDecimalString()).toBe('727.50') // AC-101: quem credita ICMS mantém 727,50 no ano
    expect(linha.memoria.join(' | ')).toContain('fração que sai 0')
    expect(linha.memoria.join(' | ')).toContain('saem (extintos no ano) = 92.50')
    expect(linha.memoria.join(' | ')).toContain('ICMS 180.00 × fração vigente 1 = 180.00') // A1: memória cita remanescente + fração
  })
  it('2030 (ADCT 128: fração 0,2): base 871,50 · crédito velho ICMS × 0,8 = 144,00 → líquido 727,50', () => {
    const res = custoLiquidoReforma([comp()], PRESUMIDO, { ...P2033, ano: 2030, fracaoIcmsQueSai: r('0.2') })
    const linha = res.componentes[0]
    expect(linha.baseEconomica?.toDecimalString()).toBe('871.50')
    expect(linha.custoBruto.toDecimalString()).toBe('1064.29') // 871,50 + (871,50 − ICMS 144 que fica) × 26,5% = 871,50 + 192,79 (6f)
    expect(linha.creditos.map((k) => [k.tributo, k.valor.toDecimalString()])).toEqual([['IBSCBS', '192.79'], ['ICMS', '144.00']])
    expect(res.custoLiquido.toDecimalString()).toBe('727.50')
    expect(linha.memoria.join(' | ')).toContain('fração que sai 0.2')
    expect(linha.memoria.join(' | ')).toContain('ICMS 180.00 × fração vigente 0.8 = 144.00')
  })
  it('2026 (nada sai: fração 0 + PIS/COFINS/IPI vigentes + IBS/CBS 0): créditos velhos INTEGRAIS → custo ≡ HOJE (820,00)', () => {
    const res = custoLiquidoReforma([comp()], PRESUMIDO, {
      ...P2033, ano: 2026, aliqIbsCbs: r('0'), fracaoIcmsQueSai: r('0'), pisCofinsIpiSaem: false,
    })
    const linha = res.componentes[0]
    expect(linha.baseEconomica?.toDecimalString()).toBe('1000.00')
    expect(linha.custoBruto.toDecimalString()).toBe('1000.00')
    expect(res.creditosTotal.toDecimalString()).toBe('180.00') // A1: mesmo crédito do lado HOJE (§4.1 Presumido)
    expect(res.creditosPorTributo.ICMS.toDecimalString()).toBe('180.00')
    expect(res.custoLiquido.toDecimalString()).toBe(custoLiquidoHoje([comp()], PRESUMIDO).custoLiquido.toDecimalString()) // invariante 2026 ≡ hoje
    expect(res.custoLiquido.toDecimalString()).toBe('820.00')
    expect(linha.memoria.join(' | ')).toContain('NÃO saem (vigentes no ano)')
  })
  it('2026 Real: créditos velhos ICMS+PIS+COFINS = 272,50 → custo ≡ HOJE (727,50)', () => {
    const res = custoLiquidoReforma([comp()], REAL, {
      ...P2033, ano: 2026, aliqIbsCbs: r('0'), fracaoIcmsQueSai: r('0'), pisCofinsIpiSaem: false,
    })
    expect(res.creditosTotal.toDecimalString()).toBe('272.50')
    expect(res.creditosPorTributo.PIS.toDecimalString()).toBe('16.50')
    expect(res.creditosPorTributo.COFINS.toDecimalString()).toBe('76.00')
    expect(res.custoLiquido.toDecimalString()).toBe('727.50')
  })
  it('ICMS-ST também segue a fração do ano (ICMS 180 + ST 50) × 0,5 = 115,00 saem; velho credita SÓ o ICMS × 0,5 (ST nunca)', () => {
    const res = custoLiquidoReforma(
      [comp({ tributos: { icms: m('180.00'), icmsSt: m('50.00') } })],
      PRESUMIDO,
      { ...P2033, ano: 2031, fracaoIcmsQueSai: r('0.5'), pisCofinsIpiSaem: true },
    )
    expect(res.componentes[0].baseEconomica?.toDecimalString()).toBe('885.00') // 1.000 − 0 (PIS/COFINS não destacados) − 115
    expect(res.creditosPorTributo.ICMS.toDecimalString()).toBe('90.00') // 180 × fração vigente 0,5 (ICMS-ST fora, §4.1/§4.3)
    expect(res.custoLiquido.toDecimalString()).toBe('795.00')
  })
  it('cabeçalho da memória registra as frações do ano', () => {
    const res = custoLiquidoReforma([comp()], PRESUMIDO, { ...P2033, ano: 2030, fracaoIcmsQueSai: r('0.2') })
    expect(res.memoria.find((p) => p.rotulo === 'Fração do ICMS que sai no ano (ADCT 128)')?.valor).toBe('0.2')
    expect(res.memoria.find((p) => p.rotulo === 'PIS/COFINS/IPI saem no ano (§5.3)')?.valor).toBe('sim')
  })
  it('fracaoIcmsQueSai fora de 0..1 → FRACAO_INVALIDA', () => {
    expect(() => custoLiquidoReforma([comp()], PRESUMIDO, { ...P2033, fracaoIcmsQueSai: r('1.1') })).toThrow(CustoLiquidoInvalido)
    expect(() => custoLiquidoReforma([comp()], PRESUMIDO, { ...P2033, fracaoIcmsQueSai: r('1.1') })).toThrow(/FRACAO_INVALIDA/)
    expect(() => custoLiquidoReforma([comp()], PRESUMIDO, { ...P2033, fracaoIcmsQueSai: r('-0.1') })).toThrow(/FRACAO_INVALIDA/)
  })
})

describe('A1 — créditos velhos remanescentes: governança e bordas', () => {
  it('REGRA DE OURO 2033: nada remanesce — creditosPorTributo tem SÓ a chave IBSCBS e o líquido é 727,50', () => {
    const res = custoLiquidoReforma([comp()], PRESUMIDO, P2033)
    expect(Object.keys(res.creditosPorTributo)).toEqual(['IBSCBS'])
    expect(res.componentes[0].creditos.map((k) => k.tributo)).toEqual(['IBSCBS'])
    expect(res.custoLiquido.toDecimalString()).toBe('727.50')
  })
  it('creditavelHojeOverride=false suprime os créditos velhos do ano (2027 → 907,50) e marca override + aviso', () => {
    const res = custoLiquidoReforma([comp({ creditavelHojeOverride: false })], PRESUMIDO, { ...P2033, ano: 2027, fracaoIcmsQueSai: r('0') })
    expect(res.custoLiquido.toDecimalString()).toBe('907.50') // só o IBS/CBS credita
    expect(res.componentes[0].creditos.map((k) => k.tributo)).toEqual(['IBSCBS'])
    expect(res.componentes[0].override).toBe(true)
    expect(res.componentes[0].memoria.join(' | ')).toContain('sem crédito velho remanescente (BR-104)')
    expect(res.avisos.some((a) => a.includes('override de crédito (reforma)'))).toBe(true)
  })
  it('vendedor SIMPLES por dentro: matriz velha não credita nada (2027 → 1.100,29, só o aviso do DAS)', () => {
    const res = custoLiquidoReforma([comp()], simples('por_dentro'), { ...P2033, ano: 2027, fracaoIcmsQueSai: r('0') })
    expect(res.creditosTotal.toDecimalString()).toBe('0.00')
    expect(res.custoLiquido.toDecimalString()).toBe('1100.29') // 907,50 + IBS/CBS 192,79, sem crédito algum
    expect(res.componentes[0].memoria.join(' | ')).toContain('§4.1 vendedor SIMPLES: nenhum crédito')
  })
  it('fornecedor SIMPLES_POR_DENTRO em 2027: fração embutida (10,00) + ICMS informado remanescente (50,00) → 940,00', () => {
    const res = custoLiquidoReforma(
      [comp({ fornecedorRegime: 'SIMPLES_POR_DENTRO', tributos: { icms: m('50.00') } })],
      PRESUMIDO,
      { ...P2033, ano: 2027, aliqIbsCbs: r('0.01'), fracaoIcmsQueSai: r('0') },
    )
    const linha = res.componentes[0]
    expect(linha.creditos.map((k) => [k.tributo, k.valor.toDecimalString()])).toEqual([['IBSCBS', '10.00'], ['ICMS', '50.00']])
    expect(res.custoLiquido.toDecimalString()).toBe('940.00')
    expect(linha.memoria.join(' | ')).toContain('ICMS 50.00 × fração vigente 1 = 50.00')
  })
  it('despesa direta comIbsCbs NÃO ganha crédito velho (não credita hoje — §4.1): 2027 líquido = 100,00', () => {
    const despesa = comp({ descricao: 'Frete', tipo: 'despesa_direta', valorBruto: m('100.00'), tributos: { icms: m('10.00') }, comIbsCbs: true })
    const res = custoLiquidoReforma([despesa], PRESUMIDO, { ...P2033, ano: 2027, fracaoIcmsQueSai: r('0') })
    expect(res.componentes[0].creditos.map((k) => k.tributo)).toEqual(['IBSCBS'])
    expect(res.creditosPorTributo.ICMS.toDecimalString()).toBe('0.00')
    expect(res.custoLiquido.toDecimalString()).toBe('100.00')
  })
})

describe('piso 0 com aviso (§4.4/§4.5)', () => {
  const absurda = comp({ descricao: 'Compra inconsistente', valorBruto: m('100.00'), tributos: { icms: m('180.00') } })
  it('HOJE: créditos > custo bruto → custo líquido 0 + aviso', () => {
    const res = custoLiquidoHoje([absurda], PRESUMIDO)
    expect(res.componentes[0].custoLiquido.toDecimalString()).toBe('0.00')
    expect(res.custoLiquido.toDecimalString()).toBe('0.00')
    expect(res.avisos.some((a) => a.includes('piso 0') && a.includes('Compra inconsistente'))).toBe(true)
    expect(res.componentes[0].memoria.join(' | ')).toContain('piso 0')
  })
  it('REFORMA: tributos que saem > valor bruto → base 0, custo bruto 0, líquido 0 + aviso', () => {
    const res = custoLiquidoReforma([absurda], PRESUMIDO, P2033)
    expect(res.componentes[0].baseEconomica?.toDecimalString()).toBe('0.00')
    expect(res.custoBruto.toDecimalString()).toBe('0.00')
    expect(res.custoLiquido.toDecimalString()).toBe('0.00')
    expect(res.avisos.some((a) => a.includes('piso 0'))).toBe(true)
  })
})

describe('erros de domínio (CustoLiquidoInvalido)', () => {
  it('vendedor SIMPLES sem contexto → SIMPLES_SEM_CONTEXTO nas duas funções', () => {
    const semContexto: ContextoVendedor = { regime: 'SIMPLES' }
    expect(() => custoLiquidoHoje([comp()], semContexto)).toThrow(CustoLiquidoInvalido)
    expect(() => custoLiquidoHoje([comp()], semContexto)).toThrow(/SIMPLES_SEM_CONTEXTO/)
    expect(() => custoLiquidoReforma([comp()], semContexto, P2033)).toThrow(/SIMPLES_SEM_CONTEXTO/)
  })
  it('valorBruto negativo → VALOR_BRUTO_NEGATIVO', () => {
    expect(() => custoLiquidoHoje([comp({ valorBruto: m('-1.00') })], REAL)).toThrow(/VALOR_BRUTO_NEGATIVO/)
    expect(() => custoLiquidoReforma([comp({ valorBruto: m('-1.00') })], REAL, P2033)).toThrow(/VALOR_BRUTO_NEGATIVO/)
  })
  it('frações fora de 0..1 e alíquota negativa → FRACAO_INVALIDA / ALIQUOTA_INVALIDA', () => {
    expect(() => custoLiquidoReforma([comp()], REAL, { ...P2033, repasseFornecedorFrac: r('1.5') })).toThrow(/FRACAO_INVALIDA/)
    expect(() => custoLiquidoReforma([comp()], REAL, { ...P2033, creditoSimplesPorDentroFrac: r('-0.1') })).toThrow(/FRACAO_INVALIDA/)
    expect(() => custoLiquidoReforma([comp()], REAL, { ...P2033, aliqIbsCbs: r('-0.1') })).toThrow(/ALIQUOTA_INVALIDA/)
  })
  it('a classe expõe code e name no padrão do motor', () => {
    try {
      custoLiquidoHoje([comp()], { regime: 'SIMPLES' })
      throw new Error('deveria ter lançado')
    } catch (e) {
      const err = e as CustoLiquidoInvalido
      expect(err.name).toBe('CustoLiquidoInvalido')
      expect(err.code).toBe('SIMPLES_SEM_CONTEXTO')
    }
  })
})

// ─── S2 — INDÚSTRIA (fabricacao) — §13.2 ─────────────────────────────────────────────────────────
// Fixtures do industrial: o eixo é `ContextoVendedor.naturezas` (ausente = comércio 1a — describes acima).
const IND_PRESUMIDO: ContextoVendedor = { regime: 'PRESUMIDO', naturezas: ['fabricacao'] }
const IND_REAL: ContextoVendedor = { regime: 'REAL', naturezas: ['fabricacao'] }
const simplesIndustrial = (): ContextoVendedor => ({
  regime: 'SIMPLES', naturezas: ['fabricacao'], simples: { anexo: 'II', rbt12: m('1000000.00'), modoReforma: 'por_dentro' },
})
/** Insumo dourado do AC-201: NF 1.000,00 + IPI 100,00 POR FORA → pago 1.100,00; ICMS 180,00 destacado. */
const INSUMO_AC201: Componente = {
  descricao: 'Insumo AC-201',
  tipo: 'insumo',
  valorBruto: m('1100.00'),
  tributos: { icms: m('180.00'), ipi: m('100.00') },
  fornecedorRegime: 'REGULAR',
  regimeItem: 'normal',
  comIbsCbs: false,
}
const insumo = (o: Partial<Componente> = {}): Componente => ({ ...INSUMO_AC201, ...o })
/** Mesmo insumo com PIS/COFINS destacados pelo fornecedor (caso Real do AC-202). */
const TRIBUTOS_INSUMO_REAL = { icms: m('180.00'), ipi: m('100.00'), pis: m('13.53'), cofins: m('62.32') }
// 2026 industrial: nada sai da base, IBS/CBS 0, PIS/COFINS/IPI vigentes — ano-teste do invariante A1.
const P2026_IND: ParametrosReformaCusto = {
  ano: 2026, aliqIbsCbs: r('0'), repasseFornecedorFrac: r('1'), creditoSimplesPorDentroFrac: r('1'),
  fracaoIcmsQueSai: r('0'), pisCofinsIpiSaem: false,
}
// 2027: IPI/PIS/COFINS extintos (corte seco), ICMS ainda pleno (fração que sai 0 até 2028).
const P2027_IND: ParametrosReformaCusto = { ...P2026_IND, ano: 2027, aliqIbsCbs: r('0.265'), pisCofinsIpiSaem: true }

describe('S2 §13.2/AC-201/AC-202 — industrial HOJE: IPI de insumo credita (RIPI art. 226)', () => {
  it('AC-201 Presumido industrial: insumo 1.100,00 credita ICMS 180 + IPI 100 → custo líquido 820,00', () => {
    const res = custoLiquidoHoje([insumo()], IND_PRESUMIDO)
    expect(res.custoBruto.toDecimalString()).toBe('1100.00')
    expect(res.creditosPorTributo.ICMS.toDecimalString()).toBe('180.00')
    expect(res.creditosPorTributo.IPI.toDecimalString()).toBe('100.00')
    expect(res.creditosPorTributo.PIS.toDecimalString()).toBe('0.00')
    expect(res.creditosPorTributo.COFINS.toDecimalString()).toBe('0.00')
    expect(res.creditosTotal.toDecimalString()).toBe('280.00')
    expect(res.custoLiquido.toDecimalString()).toBe('820.00') // o mesmo 820 do AC-101: o IPI pago volta como crédito
    const linha = res.componentes[0]
    expect(linha.creditos.map((k) => k.tributo)).toEqual(['ICMS', 'IPI'])
    expect(linha.creditos[1].regra).toBe('IPI creditado — industrial, insumo (RIPI art. 226 / §13.2)')
    expect(linha.memoria.join(' | ')).toContain('IPI creditado — industrial, insumo (RIPI art. 226 / §13.2)')
    expect(linha.override).toBe(false)
    expect(res.avisos).toEqual([])
    expect(rotulos(res)).toEqual(expect.arrayContaining(['Créditos ICMS', 'Créditos IPI', 'Custo líquido']))
    expect(res.memoria.find((p) => p.rotulo === 'Custo líquido')?.valor).toBe('820.00')
  })

  it('AC-202 Real industrial: PIS 13,53 + COFINS 62,32 destacados → credita os 4 = 355,85 → 744,15', () => {
    const res = custoLiquidoHoje([insumo({ tributos: TRIBUTOS_INSUMO_REAL })], IND_REAL)
    expect(res.creditosPorTributo.ICMS.toDecimalString()).toBe('180.00')
    expect(res.creditosPorTributo.PIS.toDecimalString()).toBe('13.53')
    expect(res.creditosPorTributo.COFINS.toDecimalString()).toBe('62.32')
    expect(res.creditosPorTributo.IPI.toDecimalString()).toBe('100.00')
    expect(res.creditosTotal.toDecimalString()).toBe('355.85')
    expect(res.custoLiquido.toDecimalString()).toBe('744.15')
    expect(res.componentes[0].creditos.map((k) => k.tributo)).toEqual(['ICMS', 'PIS', 'COFINS', 'IPI'])
  })

  it('Simples industrial: nada credita (LC 123 art. 23, como na 1a) → 1.100,00', () => {
    const res = custoLiquidoHoje([insumo()], simplesIndustrial())
    expect(res.creditosTotal.toDecimalString()).toBe('0.00')
    expect(res.custoLiquido.toDecimalString()).toBe('1100.00')
    expect(res.componentes[0].creditos).toEqual([])
    expect(res.componentes[0].memoria.join(' | ')).toContain('SIMPLES: nenhum crédito')
  })
})

describe('S2 §13.2/AC-205 — mercadoria_revenda em caso industrial: IPI fica no custo; override BR-104 vence', () => {
  const revendaComIpi = comp({ tributos: { icms: m('180.00'), ipi: m('50.00') } })
  it('sem override: credita só ICMS 180 (IPI 50 no custo) → 820,00; memória cita AC-205', () => {
    const res = custoLiquidoHoje([revendaComIpi], IND_PRESUMIDO)
    expect(res.creditosPorTributo.ICMS.toDecimalString()).toBe('180.00')
    expect(res.creditosPorTributo.IPI.toDecimalString()).toBe('0.00')
    expect(res.custoLiquido.toDecimalString()).toBe('820.00')
    const mem = res.componentes[0].memoria.join(' | ')
    expect(mem).toContain('só insumo da industrialização credita IPI')
    expect(mem).toContain('AC-205')
    expect(res.componentes[0].override).toBe(false)
  })
  it('creditavelHojeOverride=true: BR-104 vence e o IPI credita → ICMS 180 + IPI 50 = 230 → 770,00', () => {
    const res = custoLiquidoHoje([comp({ ...revendaComIpi, creditavelHojeOverride: true })], IND_PRESUMIDO)
    expect(res.componentes[0].creditos.map((k) => [k.tributo, k.valor.toDecimalString()])).toEqual([['ICMS', '180.00'], ['IPI', '50.00']])
    expect(res.creditosTotal.toDecimalString()).toBe('230.00')
    expect(res.custoLiquido.toDecimalString()).toBe('770.00')
    expect(res.componentes[0].override).toBe(true)
    expect(res.componentes[0].memoria.join(' | ')).toContain('BR-104')
    expect(res.avisos.some((a) => a.includes('override'))).toBe(true)
  })
})

describe('S2 — comércio permanece 1a: ausente ≡ [revenda] explícito; o eixo é a natureza, não o tipo', () => {
  const COMERCIO_EXPLICITO: ContextoVendedor = { regime: 'PRESUMIDO', naturezas: ['revenda'] }
  it('[revenda] explícito ≡ naturezas ausente no dourado AC-101 (hoje 820,00; 2033 727,50; sem chave IPI)', () => {
    const hojeExplicito = custoLiquidoHoje([comp()], COMERCIO_EXPLICITO)
    const hojeAusente = custoLiquidoHoje([comp()], PRESUMIDO)
    expect(hojeExplicito.custoLiquido.toDecimalString()).toBe(hojeAusente.custoLiquido.toDecimalString())
    expect(hojeExplicito.custoLiquido.toDecimalString()).toBe('820.00')
    expect(Object.keys(hojeExplicito.creditosPorTributo)).toEqual(Object.keys(hojeAusente.creditosPorTributo))
    expect(Object.keys(hojeExplicito.creditosPorTributo)).toEqual(['ICMS', 'PIS', 'COFINS']) // comércio segue sem IPI
    const refExplicito = custoLiquidoReforma([comp()], COMERCIO_EXPLICITO, P2033)
    expect(refExplicito.custoLiquido.toDecimalString()).toBe('727.50')
    expect(Object.keys(refExplicito.creditosPorTributo)).toEqual(['IBSCBS'])
  })
  it('tipo insumo SEM natureza fabricação: IPI segue custo (comércio) → credita só ICMS 180 → 920,00', () => {
    const res = custoLiquidoHoje([insumo()], PRESUMIDO) // naturezas ausente = compat 1a
    expect(res.creditosTotal.toDecimalString()).toBe('180.00')
    expect(res.custoLiquido.toDecimalString()).toBe('920.00')
    expect(res.componentes[0].memoria.join(' | ')).toContain('comércio não credita')
  })
})

describe('S2 §13.2 — transição do industrial: 2026 ≡ HOJE com o crédito de IPI; 2027+ IPI some de vez', () => {
  it('2026 Presumido industrial ≡ HOJE ao centavo: créditos velhos ICMS 180 + IPI 100 → 820,00', () => {
    const res = custoLiquidoReforma([insumo()], IND_PRESUMIDO, P2026_IND)
    const linha = res.componentes[0]
    expect(linha.baseEconomica?.toDecimalString()).toBe('1100.00') // nada sai da base em 2026
    expect(linha.custoBruto.toDecimalString()).toBe('1100.00') // IBS/CBS 0 no ano-teste
    expect(res.creditosPorTributo.ICMS.toDecimalString()).toBe('180.00')
    expect(res.creditosPorTributo.IPI.toDecimalString()).toBe('100.00')
    expect(res.creditosTotal.toDecimalString()).toBe('280.00')
    expect(res.custoLiquido.toDecimalString()).toBe(custoLiquidoHoje([insumo()], IND_PRESUMIDO).custoLiquido.toDecimalString())
    expect(res.custoLiquido.toDecimalString()).toBe('820.00') // invariante A1 vale COM o crédito de IPI
    const mem = linha.memoria.join(' | ')
    expect(mem).toContain('IPI vigente = 100.00')
    expect(mem).toContain('IPI creditado — industrial, insumo (RIPI art. 226 / §13.2)')
  })
  it('2026 Real industrial ≡ HOJE ao centavo: credita os 4 remanescentes = 355,85 → 744,15', () => {
    const c = insumo({ tributos: TRIBUTOS_INSUMO_REAL })
    const res = custoLiquidoReforma([c], IND_REAL, P2026_IND)
    expect(res.creditosTotal.toDecimalString()).toBe('355.85')
    expect(res.custoLiquido.toDecimalString()).toBe(custoLiquidoHoje([c], IND_REAL).custoLiquido.toDecimalString())
    expect(res.custoLiquido.toDecimalString()).toBe('744.15')
  })
  it('2027 (corte seco): IPI sai da BASE (1.100 → 1.000) e NÃO remanesce como crédito → líquido 820,00', () => {
    const res = custoLiquidoReforma([insumo()], IND_PRESUMIDO, P2027_IND)
    const linha = res.componentes[0]
    expect(linha.baseEconomica?.toDecimalString()).toBe('1000.00') // 1.100 − IPI 100 (ICMS: fração que sai 0 em 2027)
    expect(linha.custoBruto.toDecimalString()).toBe('1217.30') // 1.000 + IBS/CBS 26,5%
    expect(linha.creditos.map((k) => [k.tributo, k.valor.toDecimalString()])).toEqual([['IBSCBS', '217.30'], ['ICMS', '180.00']])
    expect(res.creditosPorTributo.IPI.toDecimalString()).toBe('0.00')
    expect(res.custoLiquido.toDecimalString()).toBe('820.00') // quem credita mantém 820 na transição inteira
    const mem = linha.memoria.join(' | ')
    expect(mem).toContain('IPI 100.00 saem (extintos no ano)')
    expect(mem).toContain('IPI zerado no ano (corte seco, LC 214) → 0.00')
  })
  it('2033 industrial: nada remanesce (só IBSCBS) — custo neutro p/ quem credita = base 820,00', () => {
    const res = custoLiquidoReforma([insumo()], IND_PRESUMIDO, P2033)
    const linha = res.componentes[0]
    expect(linha.baseEconomica?.toDecimalString()).toBe('820.00') // 1.100 − IPI 100 − ICMS 180 (fração 1)
    expect(Object.keys(res.creditosPorTributo)).toEqual(['IBSCBS'])
    expect(res.custoLiquido.toDecimalString()).toBe('820.00')
  })
})

describe('AC-206 — natureza não suportada → NATUREZA_NAO_SUPORTADA nas DUAS funções (nunca calcular como comércio)', () => {
  // S3 §14.2: ['servico'] puro DEIXOU de ser erro (eixo tri-estado — describes S3 abaixo); mistas seguem barradas.
  const mista: ContextoVendedor = { regime: 'PRESUMIDO', naturezas: ['revenda', 'fabricacao'] }
  const vazia: ContextoVendedor = { regime: 'PRESUMIDO', naturezas: [] }
  it("['revenda', 'servico'] e ['fabricacao', 'servico'] (mistas com serviço) → erro nas duas funções (Sprint 4)", () => {
    const revendaServico: ContextoVendedor = { regime: 'PRESUMIDO', naturezas: ['revenda', 'servico'] }
    const fabricacaoServico: ContextoVendedor = { regime: 'PRESUMIDO', naturezas: ['fabricacao', 'servico'] }
    expect(() => custoLiquidoHoje([comp()], revendaServico)).toThrow(CustoLiquidoInvalido)
    expect(() => custoLiquidoHoje([comp()], revendaServico)).toThrow(/NATUREZA_NAO_SUPORTADA/)
    expect(() => custoLiquidoReforma([comp()], revendaServico, P2033)).toThrow(/NATUREZA_NAO_SUPORTADA/)
    expect(() => custoLiquidoHoje([comp()], fabricacaoServico)).toThrow(/NATUREZA_NAO_SUPORTADA/)
    expect(() => custoLiquidoReforma([comp()], fabricacaoServico, P2033)).toThrow(/NATUREZA_NAO_SUPORTADA/)
  })
  it("['revenda', 'fabricacao'] (mista) → erro nas duas funções (mistas chegam na Sprint 4)", () => {
    expect(() => custoLiquidoHoje([comp()], mista)).toThrow(/NATUREZA_NAO_SUPORTADA/)
    expect(() => custoLiquidoHoje([comp()], mista)).toThrow(/Sprint 4/)
    expect(() => custoLiquidoReforma([comp()], mista, P2033)).toThrow(/NATUREZA_NAO_SUPORTADA/)
  })
  it('composição vazia [] também é rejeitada; code e mensagem seguem o padrão do motor', () => {
    expect(() => custoLiquidoHoje([comp()], vazia)).toThrow(/NATUREZA_NAO_SUPORTADA/)
    expect(() => custoLiquidoReforma([comp()], vazia, P2033)).toThrow(/NATUREZA_NAO_SUPORTADA/)
    try {
      custoLiquidoReforma([comp()], mista, P2033)
      throw new Error('deveria ter lançado')
    } catch (e) {
      const err = e as CustoLiquidoInvalido
      expect(err.name).toBe('CustoLiquidoInvalido')
      expect(err.code).toBe('NATUREZA_NAO_SUPORTADA')
      expect(err.message).toContain('mistas chegam na Sprint 4')
    }
  })
})

// ─── S3 — SERVIÇO (prestação) — §14.2 ────────────────────────────────────────────────────────────
// Fixtures do prestador: eixo tri-estado — ['servico'] puro destrava; os describes de comércio (1a) e
// indústria (2a) acima seguem intocados como prova de não-regressão do eixo.
const SERV_PRESUMIDO: ContextoVendedor = { regime: 'PRESUMIDO', naturezas: ['servico'] }
const SERV_REAL: ContextoVendedor = { regime: 'REAL', naturezas: ['servico'] }
const simplesServico = (): ContextoVendedor => ({
  regime: 'SIMPLES', naturezas: ['servico'], simples: { anexo: 'III', rbt12: m('1000000.00'), modoReforma: 'por_dentro' },
})
/** Caso dourado do AC-301: mão de obra 300 + insumo 200 (ICMS 36 destacado) + serviço tomado 100. */
const MAO_DE_OBRA_301: Componente = {
  descricao: 'Equipe própria', tipo: 'mao_de_obra', valorBruto: m('300.00'), tributos: {},
  fornecedorRegime: 'REGULAR', regimeItem: 'normal', comIbsCbs: false,
}
const INSUMO_301: Componente = {
  descricao: 'Material aplicado', tipo: 'insumo', valorBruto: m('200.00'), tributos: { icms: m('36.00') },
  fornecedorRegime: 'REGULAR', regimeItem: 'normal', comIbsCbs: false,
}
const TOMADO_301: Componente = {
  descricao: 'Subempreitada', tipo: 'servico_tomado', valorBruto: m('100.00'), tributos: {},
  fornecedorRegime: 'REGULAR', regimeItem: 'normal', comIbsCbs: false,
}
const CASO_301: Componente[] = [MAO_DE_OBRA_301, INSUMO_301, TOMADO_301]
/** Mesmo caso com PIS/COFINS destacados no insumo e no serviço tomado (AC-302, REAL). */
const INSUMO_302: Componente = { ...INSUMO_301, tributos: { icms: m('36.00'), pis: m('3.30'), cofins: m('15.20') } }
const TOMADO_302: Componente = { ...TOMADO_301, tributos: { pis: m('1.65'), cofins: m('7.60') } }
const CASO_302: Componente[] = [MAO_DE_OBRA_301, INSUMO_302, TOMADO_302]
// 2026 serviço: nada sai da base, IBS/CBS 0, PIS/COFINS vigentes — ano-teste do invariante A1 (≡ HOJE).
const P2026_SERV: ParametrosReformaCusto = {
  ano: 2026, aliqIbsCbs: r('0'), repasseFornecedorFrac: r('1'), creditoSimplesPorDentroFrac: r('1'),
  fracaoIcmsQueSai: r('0'), pisCofinsIpiSaem: false,
}
// 2027: PIS/COFINS extintos (remanescente 0), ICMS ainda pleno (fração que sai 0 até 2028), IBS/CBS 26,5%.
const P2027_SERV: ParametrosReformaCusto = { ...P2026_SERV, ano: 2027, aliqIbsCbs: r('0.265'), pisCofinsIpiSaem: true }

describe('S3 §14.2/AC-301/AC-302 — serviço HOJE: prestador não credita ICMS/IPI em nenhum regime', () => {
  it('AC-301 Presumido serviço: mão de obra 300 + insumo 200 (ICMS 36) + tomado 100 → ZERO créditos → 600,00', () => {
    const res = custoLiquidoHoje(CASO_301, SERV_PRESUMIDO)
    expect(res.lado).toBe('hoje')
    expect(res.custoBruto.toDecimalString()).toBe('600.00')
    expect(res.creditosTotal.toDecimalString()).toBe('0.00')
    expect(res.custoLiquido.toDecimalString()).toBe('600.00')
    expect(Object.keys(res.creditosPorTributo)).toEqual(['PIS', 'COFINS']) // §14.2: decomposição sem ICMS/IPI
    expect(res.creditosPorTributo.PIS.toDecimalString()).toBe('0.00')
    expect(res.creditosPorTributo.COFINS.toDecimalString()).toBe('0.00')
    const insumoLinha = res.componentes[1]
    expect(insumoLinha.creditos).toEqual([])
    expect(insumoLinha.override).toBe(false)
    expect(insumoLinha.memoria.join(' | ')).toContain(
      'ICMS 36.00 fica no custo — prestador de serviço não é contribuinte de ICMS (§14.2; override BR-104 disponível)',
    )
    expect(res.componentes[0].memoria.join(' | ')).toContain('BR-101') // mão de obra segue absoluta (zero mudança)
    expect(res.avisos).toEqual([])
    expect(res.memoria.find((p) => p.rotulo === 'Custo líquido')?.valor).toBe('600.00')
  })
  it('AC-302 Real serviço: credita SÓ os PIS/COFINS destacados (3,30+15,20+1,65+7,60 = 27,75) → 572,25; ICMS 36 segue custo', () => {
    const res = custoLiquidoHoje(CASO_302, SERV_REAL)
    expect(res.creditosTotal.toDecimalString()).toBe('27.75')
    expect(res.creditosPorTributo.PIS.toDecimalString()).toBe('4.95')
    expect(res.creditosPorTributo.COFINS.toDecimalString()).toBe('22.80')
    expect(res.custoLiquido.toDecimalString()).toBe('572.25')
    expect(Object.keys(res.creditosPorTributo)).toEqual(['PIS', 'COFINS'])
    const insumoLinha = res.componentes[1]
    expect(insumoLinha.creditos.map((k) => [k.tributo, k.valor.toDecimalString()])).toEqual([['PIS', '3.30'], ['COFINS', '15.20']])
    expect(insumoLinha.memoria.join(' | ')).toContain('prestador de serviço não é contribuinte de ICMS')
    const tomadoLinha = res.componentes[2]
    expect(tomadoLinha.creditos.map((k) => [k.tributo, k.valor.toDecimalString()])).toEqual([['PIS', '1.65'], ['COFINS', '7.60']])
  })
  it('override BR-104 true no insumo (Presumido): força o ICMS 36 (IPI seguiria só no industrial) → 564,00', () => {
    const res = custoLiquidoHoje([MAO_DE_OBRA_301, { ...INSUMO_301, creditavelHojeOverride: true }, TOMADO_301], SERV_PRESUMIDO)
    expect(res.creditosTotal.toDecimalString()).toBe('36.00')
    expect(res.creditosPorTributo.ICMS.toDecimalString()).toBe('36.00') // chave dinâmica: existe porque o override creditou
    expect(res.custoLiquido.toDecimalString()).toBe('564.00')
    const linha = res.componentes[1]
    expect(linha.override).toBe(true)
    expect(linha.creditos.map((k) => k.tributo)).toEqual(['ICMS'])
    expect(linha.memoria.join(' | ')).toContain('BR-104')
    expect(res.avisos.some((a) => a.includes('override'))).toBe(true)
  })
  it('Simples serviço: nada credita (LC 123 art. 23) → 600,00', () => {
    const res = custoLiquidoHoje(CASO_301, simplesServico())
    expect(res.creditosTotal.toDecimalString()).toBe('0.00')
    expect(res.custoLiquido.toDecimalString()).toBe('600.00')
    expect(res.componentes[1].creditos).toEqual([])
    expect(res.componentes[1].memoria.join(' | ')).toContain('SIMPLES: nenhum crédito')
  })
})

describe('S3 §14.2 — transição do prestador (A1): 2026 ≡ HOJE; 2027 PIS/COFINS não remanescem e IBS/CBS credita cheio', () => {
  it('2026 Presumido serviço ≡ HOJE ao centavo (600,00): remanescente de ICMS negado pela MATRIZ, não pelo valor', () => {
    const res = custoLiquidoReforma(CASO_301, SERV_PRESUMIDO, P2026_SERV)
    expect(res.custoBruto.toDecimalString()).toBe('600.00') // nada sai da base, IBS/CBS 0 no ano-teste
    expect(res.creditosTotal.toDecimalString()).toBe('0.00')
    expect(res.custoLiquido.toDecimalString()).toBe(custoLiquidoHoje(CASO_301, SERV_PRESUMIDO).custoLiquido.toDecimalString())
    expect(res.custoLiquido.toDecimalString()).toBe('600.00')
    const mem = res.componentes[1].memoria.join(' | ')
    expect(mem).toContain('ICMS 36.00 × fração vigente 1 = 36.00') // o remanescente É calculado (A1)...
    expect(mem).toContain('prestador de serviço não é contribuinte de ICMS') // ...e negado pela matriz (§14.2)
  })
  it('2026 Real serviço ≡ HOJE ao centavo (572,25): PIS/COFINS remanescentes creditam como hoje', () => {
    const res = custoLiquidoReforma(CASO_302, SERV_REAL, P2026_SERV)
    expect(res.creditosTotal.toDecimalString()).toBe('27.75')
    expect(res.creditosPorTributo.PIS.toDecimalString()).toBe('4.95')
    expect(res.creditosPorTributo.COFINS.toDecimalString()).toBe('22.80')
    expect(res.custoLiquido.toDecimalString()).toBe(custoLiquidoHoje(CASO_302, SERV_REAL).custoLiquido.toDecimalString())
    expect(res.custoLiquido.toDecimalString()).toBe('572.25')
  })
  it('2027 Real serviço: PIS/COFINS remanescentes 0 + IBS/CBS credita cheio → 572,25 (neutro p/ quem creditava)', () => {
    const res = custoLiquidoReforma(CASO_302, SERV_REAL, P2027_SERV)
    // insumo: base 200 − (PIS 3,30 + COFINS 15,20) = 181,50, menos o ICMS 36 que fica → IBS/CBS 38,56 (6f); tomado: base 90,75 → IBS/CBS 24,05
    const insumoLinha = res.componentes[1]
    expect(insumoLinha.baseEconomica?.toDecimalString()).toBe('181.50')
    expect(insumoLinha.creditos.map((k) => [k.tributo, k.valor.toDecimalString()])).toEqual([['IBSCBS', '38.56']])
    const tomadoLinha = res.componentes[2]
    expect(tomadoLinha.baseEconomica?.toDecimalString()).toBe('90.75')
    expect(tomadoLinha.creditos.map((k) => [k.tributo, k.valor.toDecimalString()])).toEqual([['IBSCBS', '24.05']])
    expect(Object.keys(res.creditosPorTributo)).toEqual(['IBSCBS', 'PIS', 'COFINS']) // §14.2: sem ICMS/IPI
    expect(res.creditosPorTributo.IBSCBS.toDecimalString()).toBe('62.61')
    expect(res.creditosPorTributo.PIS.toDecimalString()).toBe('0.00')
    expect(res.creditosPorTributo.COFINS.toDecimalString()).toBe('0.00')
    expect(res.custoLiquido.toDecimalString()).toBe('572.25')
  })
})

describe('S3 — eixo destravado: [\'servico\'] puro passa nas DUAS funções (AC-305: comércio/indústria intactos acima)', () => {
  it("['servico'] calcula nas duas funções — não é mais NATUREZA_NAO_SUPORTADA", () => {
    expect(() => custoLiquidoHoje(CASO_301, SERV_PRESUMIDO)).not.toThrow()
    expect(() => custoLiquidoReforma(CASO_301, SERV_PRESUMIDO, P2033)).not.toThrow()
    expect(() => custoLiquidoHoje(CASO_302, SERV_REAL)).not.toThrow()
    expect(() => custoLiquidoReforma(CASO_302, SERV_REAL, P2033)).not.toThrow()
  })
})

// ─── 6g — crédito de PIS/COFINS do vendedor do Real PELA LEI (Leis 10.637/10.833 art. 3º; Lei 14.592/2023;
// ADI SRF 15/2007), com as alíquotas injetadas como a run faz (REAL-LEI-9430). Esperados de gabarito em Decimal:
// 1,65% e 7,6%, cada um com um arredondamento meio para cima, sobre valor − ICMS − ICMS-ST − IPI creditado. ───
const ALIQ_REAL = { pis: r('0.0165'), cofins: r('0.076') }
const REAL_6G: ContextoVendedor = { regime: 'REAL', aliquotasCreditoPisCofins: ALIQ_REAL }
const IND_REAL_6G: ContextoVendedor = { regime: 'REAL', naturezas: ['fabricacao'], aliquotasCreditoPisCofins: ALIQ_REAL }
const P2026_6G: ParametrosReformaCusto = {
  ano: 2026, aliqIbsCbs: r('0'), repasseFornecedorFrac: r('1'), creditoSimplesPorDentroFrac: r('1'),
  fracaoIcmsQueSai: r('0'), fracaoIssQueSai: r('0'), pisCofinsIpiSaem: false,
}
const P2027_6G: ParametrosReformaCusto = { ...P2026_6G, ano: 2027, aliqIbsCbs: r('0.265'), pisCofinsIpiSaem: true }
const pisCofins = (res: ReturnType<typeof custoLiquidoHoje>) =>
  [res.creditosPorTributo.PIS.toDecimalString(), res.creditosPorTributo.COFINS.toDecimalString()]

describe('6g — crédito de PIS/COFINS do Real pela base legal', () => {
  it('AC-101: 1,65% e 7,6% de (1.000 − ICMS 180) = 13,53 + 62,32, e não os destacados 16,50 + 76,00 → 744,15', () => {
    const res = custoLiquidoHoje([comp()], REAL_6G)
    expect(pisCofins(res)).toEqual(['13.53', '62.32'])
    expect(res.custoLiquido.toDecimalString()).toBe('744.15')
    expect(res.componentes[0].memoria.join(' | ')).toContain('base do crédito PIS/COFINS = 1000.00 − ICMS 180.00 − ICMS-ST 0.00 = 820.00')
  })

  it('fornecedor do Simples sem nada destacado credita igual (ADI SRF 15/2007) — também com PIS/COFINS informados zero', () => {
    for (const tributos of [{}, { pis: m('0.00'), cofins: m('0.00') }]) {
      const res = custoLiquidoHoje([comp({ fornecedorRegime: 'SIMPLES_POR_DENTRO', tributos })], REAL_6G)
      expect(pisCofins(res)).toEqual(['16.50', '76.00'])
      expect(res.custoLiquido.toDecimalString()).toBe('907.50')
    }
  })

  it('fornecedor regular com PIS e COFINS informados ZERO (alíquota zero, suspensão): sem crédito — art. 3º §2º II', () => {
    const res = custoLiquidoHoje([comp({ tributos: { icms: m('70.00'), pis: m('0.00'), cofins: m('0.00') } })], REAL_6G)
    expect(pisCofins(res)).toEqual(['0.00', '0.00'])
    expect(res.custoLiquido.toDecimalString()).toBe('930.00')
    expect(res.componentes[0].memoria.join(' | ')).toContain('não sujeita ao pagamento')
    // em branco é "não informado" (ausente ≠ zero): credita pela base
    const semInformar = custoLiquidoHoje([comp({ tributos: { icms: m('70.00') } })], REAL_6G)
    expect(pisCofins(semInformar)).toEqual(['15.35', '70.68'])
  })

  it('monofásico, Real cumulativo, Presumido e Simples seguem sem crédito de PIS/COFINS', () => {
    expect(pisCofins(custoLiquidoHoje([comp({ regimeItem: 'monofasico' })], REAL_6G))).toEqual(['0.00', '0.00'])
    expect(pisCofins(custoLiquidoHoje([comp()], { ...REAL_6G, pisCofinsCumulativo: true }))).toEqual(['0.00', '0.00'])
    expect(pisCofins(custoLiquidoHoje([comp()], { ...PRESUMIDO, aliquotasCreditoPisCofins: ALIQ_REAL }))).toEqual(['0.00', '0.00'])
    expect(custoLiquidoHoje([comp()], { ...simples('por_dentro'), aliquotasCreditoPisCofins: ALIQ_REAL }).creditosTotal.toDecimalString()).toBe('0.00')
  })

  it('o ICMS-ST sai da base (STJ Tema 1.231) e a base tem piso 0', () => {
    const st = custoLiquidoHoje([comp({ valorBruto: m('120.00'), regimeItem: 'st', tributos: { icmsSt: m('20.00') } })], REAL_6G)
    expect(pisCofins(st)).toEqual(['1.65', '7.60'])
    const piso = custoLiquidoHoje([comp({ valorBruto: m('100.00'), tributos: { icms: m('150.00') } })], REAL_6G)
    expect(pisCofins(piso)).toEqual(['0.00', '0.00'])
  })

  it('industrial: o IPI creditado sai da base — no insumo e também no "Sim" forçado em mercadoria (sem crédito em dobro)', () => {
    const tributos = { icms: m('180.00'), ipi: m('100.00'), pis: m('16.50'), cofins: m('76.00') }
    const ins = custoLiquidoHoje([comp({ tipo: 'insumo', valorBruto: m('1100.00'), tributos })], IND_REAL_6G)
    expect(pisCofins(ins)).toEqual(['13.53', '62.32'])
    expect(ins.custoLiquido.toDecimalString()).toBe('744.15')
    const forcado = custoLiquidoHoje([comp({ valorBruto: m('1100.00'), tributos, creditavelHojeOverride: true })], IND_REAL_6G)
    expect(pisCofins(forcado)).toEqual(['13.53', '62.32'])
    expect(forcado.custoLiquido.toDecimalString()).toBe('744.15')
  })

  it('6h: o "Sim" vence a matriz do item — a compra monofásica com "Sim" credita pela base legal (D-6h-3)', () => {
    // Na 6g o "Sim" numa compra vedada (monofásico; PIS e COFINS informados zero) forçava o DESTACADO (zero). Pela
    // D-6h-3 a decisão humana vence a matriz do item (tipo, regime do item, fornecedor) e vale o VALOR LEGAL — pela
    // base: (1.100 − ICMS 180) × 1,65% = 15,18 e × 7,6% = 69,92. Só o regime do vendedor limita (aqui, Real não
    // cumulativo, que credita PIS/COFINS). Sem o "Sim", a matriz segue negando (teste acima).
    const res = custoLiquidoHoje([comp({
      regimeItem: 'monofasico', valorBruto: m('1100.00'),
      tributos: { icms: m('180.00'), pis: m('0.00'), cofins: m('0.00') }, creditavelHojeOverride: true,
    })], REAL_6G)
    expect(pisCofins(res)).toEqual(['15.18', '69.92'])
    expect(res.custoLiquido.toDecimalString()).toBe('834.90') // 1.100 − 180 − 15,18 − 69,92
  })

  it('2026 ≡ HOJE (o crédito pela base vale enquanto o PIS/COFINS existe); 2027 em diante não há o que creditar', () => {
    expect(custoLiquidoReforma([comp()], REAL_6G, P2026_6G).custoLiquido.toDecimalString()).toBe('744.15')
    expect(custoLiquidoReforma([comp()], REAL_6G, P2027_6G).creditosPorTributo.PIS.toDecimalString()).toBe('0.00')
  })

  it('sem as alíquotas injetadas, o comportamento é o de antes (o destacado): 727,50', () => {
    expect(custoLiquidoHoje([comp()], REAL).custoLiquido.toDecimalString()).toBe('727.50')
  })
})
