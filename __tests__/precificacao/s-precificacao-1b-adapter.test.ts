/**
 * Adapter PURO operação-de-NF-e → componente de custo (fatia 1b — AC-111/AC-113,
 * precificacao/_lib/nfe-adapter.ts): só naturezas credito/debito destacam (retencao/informativo
 * FORA do tributos e do valor), dedup XML×SPED por tributo ficando o valor MÁXIMO (convenção
 * PR #214; null e ≤ 0 não entram — ausência ≠ zero), 'ICMSST' (código da ingestão, SEM hífen) →
 * icms_st, valor_bruto = valor_operacao + IPI + ICMS-ST via Money (fallback produto − desconto +
 * frete + outras; TUDO null → sentinela 0.00 + aviso), descrição NF/serie/item/NCM com teto de 200,
 * e snapshot origem_ref_json com as fontes SEM dedup (valores como string canônica, JSON-estável).
 * As 2 primeiras fixtures são NF-e REAIS de produção (Hidrosul — as mesmas do teste vivo do GATE).
 */
import { operacaoNfeParaComponente } from '@/app/(app)/precificacao/_lib/nfe-adapter'
import type { OperacaoNfeRow, TributoOrigemNfe } from '@/app/(app)/precificacao/_lib/nfe-adapter'

const trib = (
  tributo_codigo: string, natureza: string, valor: string | number | null,
): TributoOrigemNfe => ({ tributo_codigo, natureza, valor })

/** Linha-base do SELECT do picker — cada teste sobrescreve só o que exercita. */
function op(sobrescreve: Partial<OperacaoNfeRow>): OperacaoNfeRow {
  return {
    id: 'op-teste',
    chave_fiscal: null, numero: null, serie: null, item_seq: 1,
    data_operacao: null, competencia: null, contraparte_cnpj: null, cfop: null, ncm: null,
    quantidade: null, valor_bruto: null, desconto: null, frete: null, outras_despesas: null,
    valor_operacao: null, operacao_tributos_origem: [],
    ...sobrescreve,
  }
}

/** Snapshot de fontes do origem_ref_json (tipado p/ os asserts — o campo é opaco no adapter). */
function fontesDoSnapshot(c: { origem_ref_json: Record<string, unknown> }): TributoOrigemNfe[] {
  return c.origem_ref_json.tributos as TributoOrigemNfe[]
}

// ── NF-e REAL A (rica): entrada interestadual com frete e IPI (Hidrosul) ──────────────────────────
const NF_A: OperacaoNfeRow = {
  id: 'op-hidrosul-a',
  chave_fiscal: '26260824441206000115550110001381011580862470',
  numero: 138101, serie: 11, item_seq: 1,
  data_operacao: '2026-08-05', competencia: '2026-08-01',
  contraparte_cnpj: '33444555000181', cfop: '6102', ncm: '85044090',
  quantidade: '1.0000',
  valor_bruto: '1611.11', desconto: null, frete: '60.00', outras_despesas: null,
  valor_operacao: '1671.11',
  operacao_tributos_origem: [
    trib('ICMS', 'credito', '66.84'),
    trib('IPI', 'credito', '162.93'),
    trib('PIS', 'credito', '10.04'),
    trib('COFINS', 'credito', '46.33'),
  ],
}

// ── NF-e REAL B (simples): entrada interna sem IPI/frete. numerics como NUMBER de propósito ───────
// (o PostgREST serializa numeric como número JSON em casts — o adapter tolera string E number).
const NF_B: OperacaoNfeRow = {
  id: 'op-hidrosul-b',
  chave_fiscal: null,
  numero: 140287, serie: 2, item_seq: 1,
  data_operacao: null, competencia: null,
  contraparte_cnpj: null, cfop: '5102', ncm: '85381000',
  quantidade: null,
  valor_bruto: 212.25, desconto: null, frete: null, outras_despesas: null,
  valor_operacao: 212.25,
  operacao_tributos_origem: [
    trib('ICMS', 'credito', 25.47),
    trib('PIS', 'credito', '1.21'),
    trib('COFINS', 'credito', '5.60'),
  ],
}

describe('1b — NF real A (rica): valor pago inclui IPI por fora; destacados mapeados', () => {
  const c = operacaoNfeParaComponente(NF_A)

  it('valor_bruto = valor_operacao + IPI destacado (1671.11 + 162.93, via Money)', () => {
    expect(c.valor_bruto).toBe('1834.04')
  })
  it('tributos destacados nas chaves canônicas (sem ST nesta NF)', () => {
    expect(c.tributos).toEqual({
      icms: '66.84', icms_st: null, pis: '10.04', cofins: '46.33', ipi: '162.93',
    })
  })
  it('descrição identifica NF/serie/item/NCM', () => {
    expect(c.descricao).toBe('NF 138101/11 · item 1 · NCM 85044090')
  })
  it('campos fixos da 1b: revenda, origem nfe, fornecedor REGULAR editável, sem IBS/CBS', () => {
    expect(c.tipo).toBe('mercadoria_revenda')
    expect(c.origem).toBe('nfe')
    expect(c.operacao_fiscal_id).toBe('op-hidrosul-a')
    expect(c.fornecedor_regime).toBe('REGULAR')
    expect(c.regime_item).toBe('normal')
    expect(c.com_ibscbs).toBe(false)
    expect(c.observacao).toBe('')
  })
  it('quantidade repassada como veio (informativa)', () => {
    expect(c.quantidade).toBe('1.0000')
  })
  it('origem_ref_json (AC-113): chave, identificação e as 4 fontes de tributo', () => {
    expect(c.origem_ref_json).toMatchObject({
      chave_fiscal: '26260824441206000115550110001381011580862470',
      numero: 138101, serie: 11, item_seq: 1,
      data_operacao: '2026-08-05', competencia: '2026-08-01',
      contraparte_cnpj: '33444555000181', cfop: '6102', ncm: '85044090',
      valor_operacao: '1671.11',
    })
    const fontes = fontesDoSnapshot(c)
    expect(fontes).toHaveLength(4)
    expect(fontes.map((f) => f.tributo_codigo).sort()).toEqual(['COFINS', 'ICMS', 'IPI', 'PIS'])
  })
  it('snapshot é JSON-estável (stringify→parse idêntico — vai p/ jsonb sem perda)', () => {
    expect(JSON.parse(JSON.stringify(c.origem_ref_json))).toEqual(c.origem_ref_json)
  })
})

describe('1b — NF real B (simples): sem IPI nada é somado por fora; tolera numeric como number', () => {
  const c = operacaoNfeParaComponente(NF_B)

  it('valor_bruto = valor_operacao (sem IPI/ST); number vira string canônica', () => {
    expect(c.valor_bruto).toBe('212.25')
  })
  it('ICMS destacado (number) canônico; IPI/ST ausentes = null (ausência ≠ zero)', () => {
    expect(c.tributos.icms).toBe('25.47')
    expect(c.tributos.pis).toBe('1.21')
    expect(c.tributos.cofins).toBe('5.60')
    expect(c.tributos.ipi).toBeNull()
    expect(c.tributos.icms_st).toBeNull()
  })
  it('descrição e snapshot com valor_operacao canônico mesmo vindo number', () => {
    expect(c.descricao).toBe('NF 140287/2 · item 1 · NCM 85381000')
    expect(c.origem_ref_json.valor_operacao).toBe('212.25')
  })
})

describe('1b — dedup XML×SPED (convenção PR #214)', () => {
  it('mesmo tributo em 2 fontes com valor igual → 1 entrada; snapshot preserva as 3 linhas', () => {
    const c = operacaoNfeParaComponente(op({
      valor_operacao: '500.00',
      operacao_tributos_origem: [
        trib('ICMS', 'credito', '66.84'), // fonte XML
        trib('ICMS', 'credito', '66.84'), // fonte SPED — MESMO tributo, outra fonte
        trib('PIS', 'credito', '3.00'),
      ],
    }))
    expect(c.tributos.icms).toBe('66.84')
    expect(c.tributos.pis).toBe('3.00')
    expect(fontesDoSnapshot(c)).toHaveLength(3) // proveniência SEM dedup
  })
  it('valores divergentes entre fontes → fica o MÁXIMO, e soma 1× só no valor_bruto (IPI)', () => {
    const c = operacaoNfeParaComponente(op({
      valor_operacao: '100.00',
      operacao_tributos_origem: [
        trib('IPI', 'credito', '10.00'),
        trib('IPI', 'credito', '12.00'),
      ],
    }))
    expect(c.tributos.ipi).toBe('12.00')
    expect(c.valor_bruto).toBe('112.00')
  })
})

describe('1b — ICMS-ST: código da ingestão é ICMSST (SEM hífen) e soma no valor pago', () => {
  it('ICMSST debito → tributos.icms_st e valor_bruto = operação + ST', () => {
    const c = operacaoNfeParaComponente(op({
      valor_operacao: '100.00',
      operacao_tributos_origem: [
        trib('ICMSST', 'debito', '50.00'),
        trib('ICMS', 'credito', '10.00'),
      ],
    }))
    expect(c.valor_bruto).toBe('150.00')
    expect(c.tributos.icms_st).toBe('50.00')
    expect(c.tributos.icms).toBe('10.00')
    // ST destacado ⇒ cadeia de substituição: a revenda não tem ICMS próprio (AC-104) — sugestão 'st'
    expect(c.regime_item).toBe('st')
  })
  it('ICMSST nulo/≤0 NÃO liga a sugestão de ST (ausência ≠ zero)', () => {
    const c = operacaoNfeParaComponente(op({
      valor_operacao: '100.00',
      operacao_tributos_origem: [trib('ICMSST', 'debito', null), trib('ICMS', 'credito', '10.00')],
    }))
    expect(c.regime_item).toBe('normal')
  })
})

describe('1b — retenção/informativo ficam FORA (AC-111)', () => {
  it('não viram tributo, não somam no valor e nem entram no snapshot', () => {
    const c = operacaoNfeParaComponente(op({
      valor_operacao: '200.00',
      operacao_tributos_origem: [
        trib('IRRF', 'retencao', '3.00'),
        trib('ICMS', 'informativo', '24.00'),
        trib('IPI', 'retencao', '99.00'), // nem IPI soma quando a natureza não destaca
        trib('COFINS', 'credito', '7.60'),
      ],
    }))
    expect(c.tributos).toEqual({ icms: null, icms_st: null, pis: null, cofins: '7.60', ipi: null })
    expect(c.valor_bruto).toBe('200.00')
    const fontes = fontesDoSnapshot(c)
    expect(fontes).toHaveLength(1)
    expect(fontes[0].tributo_codigo).toBe('COFINS')
  })
  it('código desconhecido credito/debito não vira tributo da linha, mas fica no snapshot', () => {
    const c = operacaoNfeParaComponente(op({
      valor_operacao: '100.00',
      operacao_tributos_origem: [trib('IBS', 'debito', '9.99')],
    }))
    expect(c.tributos).toEqual({ icms: null, icms_st: null, pis: null, cofins: null, ipi: null })
    expect(c.valor_bruto).toBe('100.00')
    expect(fontesDoSnapshot(c)).toHaveLength(1)
  })
})

describe('1b — fallbacks de valor (valor_operacao ausente)', () => {
  it('produto − desconto + frete + outras (nulls = 0): 100 − 5 + 10 → 105.00', () => {
    const c = operacaoNfeParaComponente(op({
      valor_bruto: '100.00', frete: '10.00', desconto: '5.00', quantidade: 12.5,
    }))
    expect(c.valor_bruto).toBe('105.00')
    expect(c.observacao).toBe('')
    expect(c.quantidade).toBe('12.5') // quantidade number também repassa como string
  })
  it('TUDO null → sentinela 0.00 + aviso pro usuário informar o valor', () => {
    const c = operacaoNfeParaComponente(op({}))
    expect(c.valor_bruto).toBe('0.00')
    expect(c.observacao).toContain('Valor da NF ausente')
  })
})

describe('1b — valor null e ≤ 0 não destacam (ausência ≠ zero)', () => {
  it('null, 0.00 e negativo ficam fora do tributos e do valor; snapshot preserva as linhas', () => {
    const c = operacaoNfeParaComponente(op({
      valor_operacao: '80.00',
      operacao_tributos_origem: [
        trib('ICMS', 'credito', null),
        trib('IPI', 'credito', '0.00'),
        trib('ICMSST', 'debito', '-5.00'),
        trib('PIS', 'credito', '2.00'),
      ],
    }))
    expect(c.tributos).toEqual({ icms: null, icms_st: null, pis: '2.00', cofins: null, ipi: null })
    expect(c.valor_bruto).toBe('80.00') // IPI 0.00 e ST −5.00 NÃO somam
    const fontes = fontesDoSnapshot(c)
    expect(fontes).toHaveLength(4) // após filtro de natureza apenas — fontes intactas
    expect(fontes[0].valor).toBeNull() // null preservado como null (não vira '0.00')
  })
})

// ── S2 (2a) — sugestão de tipo pelo caller (AC-207) — ADITIVO: nenhum assert da 1b muda ───────────
describe('2a — tipoSugerido (AC-207: caso fabricação pede insumo; default preserva a 1b)', () => {
  it("opts.tipoSugerido='insumo' muda SÓ o tipo — resto do componente idêntico ao default", () => {
    const insumo = operacaoNfeParaComponente(NF_A, { tipoSugerido: 'insumo' })
    expect(insumo.tipo).toBe('insumo')
    // mesma conversão em tudo que não é o tipo (valor pago, tributos, snapshot…)
    expect({ ...insumo, tipo: 'mercadoria_revenda' }).toEqual(operacaoNfeParaComponente(NF_A))
  })
  it('sem opts (e com tipoSugerido explícito de revenda) o comportamento 1b segue intacto', () => {
    expect(operacaoNfeParaComponente(NF_A).tipo).toBe('mercadoria_revenda')
    expect(operacaoNfeParaComponente(NF_A, {}).tipo).toBe('mercadoria_revenda')
    expect(operacaoNfeParaComponente(NF_A, { tipoSugerido: 'mercadoria_revenda' }).tipo).toBe('mercadoria_revenda')
  })
})

describe('1b — descrição', () => {
  it('sem numero → "NF-e · item {item_seq ?? 1}" (+ NCM quando houver)', () => {
    expect(operacaoNfeParaComponente(op({ item_seq: null })).descricao).toBe('NF-e · item 1')
    expect(operacaoNfeParaComponente(op({ item_seq: 3, ncm: '12345678' })).descricao)
      .toBe('NF-e · item 3 · NCM 12345678')
  })
  it('teto de 200 caracteres', () => {
    const c = operacaoNfeParaComponente(op({ numero: 1, serie: 1, ncm: 'X'.repeat(300) }))
    expect(c.descricao).toHaveLength(200)
    expect(c.descricao.startsWith('NF 1/1 · item 1 · NCM X')).toBe(true)
  })
})
