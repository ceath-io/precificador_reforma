/**
 * Round-trip do origem_ref_json (fatia 1b — AC-113): sela que o snapshot de proveniência da NF
 * sobrevive ao ciclo COMPLETO banco → DTO → validação (zod) → payload da RPC salvar_caso.
 * O bug da 1a: o TS descartava o campo em types/validation/montarPayloadCaso; como a RPC 0322 faz
 * DELETE+REINSERT e grava '{}' quando a chave falta, QUALQUER re-salvar apagava o snapshot dos
 * componentes origem='nfe'. Sela também o contorno do campo: proveniência é passthrough OPACO
 * (nunca parsear valores de dentro dela) e fica FORA do input_hash (não invalida resultado).
 */
import {
  componenteRowParaDTO, inputHashDoCaso, montarPayloadCaso,
} from '@/app/(app)/precificacao/_lib/precificacao-run'
import { casoInputSchema, componenteInputSchema } from '@/app/(app)/precificacao/_lib/validation'
import type { CasoRow, ComponenteRow } from '@/app/(app)/precificacao/_lib/types'

// ── Fixtures ──────────────────────────────────────────────────────────────────────────────────────
// Snapshot como a 1b grava (chave/numero/fornecedor/tributos) — valores SÃO STRINGS e assim devem
// permanecer em todo o ciclo (passthrough opaco: dinheiro daqui nunca vira number/Money).
const REF_NF: Record<string, unknown> = {
  chave: '35260300000000000123550010000000011000000010',
  numero: '1',
  emitida_em: '2026-03-10',
  fornecedor: { cnpj: '11222333000181', nome: 'Fornecedor X' },
  tributos: { icms: '180.00', ipi: '0.00' },
}

const OP_UUID = '0f2b4d6e-1a3c-4e5f-8b9d-2c4e6f8a0b1d'

// Linha do banco origem='nfe' (id/uuids REAIS: o DTO volta pela zod, que valida uuid).
const COMP_NFE: ComponenteRow = {
  id: '7b0c9c2e-8a6f-4f3e-9d21-3c5a8e1f6b42', caso_id: 'caso-1', ordem: 0,
  descricao: 'Item da NF', tipo: 'mercadoria_revenda',
  natureza_destino: ['revenda'], origem: 'nfe', operacao_fiscal_id: OP_UUID,
  fornecedor_regime: 'REGULAR', regime_item: 'normal',
  quantidade: 10, valor_bruto: 1000,
  aliquota_rate: null,
  tributos_json: { icms: '180.00' },
  com_ibscbs: false, origem_ref_json: REF_NF,
  creditavel_hoje_override: null, creditavel_reforma_override: null,
  override_by: null, override_at: null, observacao: null,
  created_at: '2026-09-08T00:00:00Z', updated_at: '2026-09-08T00:00:00Z',
}

// Caso mínimo p/ o hash (molde precificacao-run.test.ts).
const CASO: CasoRow = {
  id: 'caso-1', empresa_id: 'emp-1', regime_vendedor: 'PRESUMIDO',
  simples_anexo: null, simples_rbt12: null, simples_modo_reforma: null,
  nome: 'Produto NF', descricao: null, unidade: 'un',
  naturezas: ['revenda'], ncm: null, nbs: null, cclasstrib: null, cst_ibscbs: null, municipio_ibge: null,
  comissao_rate: 0.05, taxa_financeira_rate: 0.02, rateio_fixas_rate: 0.08, margem_alvo_rate: 0.2,
  objetivo: 'keep_margin_percent', preco_hoje: null,
  cliente_tipo: 'b2b', cliente_regime: 'REGULAR', cliente_credita_pis_cofins: false, cliente_uf: null,
  icms_saida_rate: 0.18, ipi_saida_rate: 0, is_rate: 0, iss_saida_rate: 0, // S2/S3 (0324/0326): defaults 0 (compile)
  credito_comprador_frac: 1, repasse_fornecedor_frac: 1,
  anos_ref: [2027, 2033], status: 'rascunho', input_hash: null, engine_version: null,
  created_by: null, created_at: '2026-09-08T00:00:00Z', updated_at: '2026-09-08T00:00:00Z',
}

// Caso cru p/ a zod (percentuais como o humano digita; componentes entram por teste).
const RAW_CASO_BASE = {
  empresa_id: '5b2f0d7e-3a41-4a3b-9c31-2f6a1e2d4c55',
  regime_vendedor: 'PRESUMIDO',
  nome: 'Produto NF',
  naturezas: ['revenda'],
  comissao: '5', taxa_financeira: '2', rateio_fixas: '8', margem_alvo: '20',
  icms_saida: '18',
}

// ── Validação (zod) ───────────────────────────────────────────────────────────────────────────────
describe('componenteInputSchema — origem_ref_json', () => {
  it('COM a chave: aceita e preserva o conteúdo (chave/numero/tributos) sem tocar nos valores', () => {
    const parsed = componenteInputSchema.parse({
      descricao: 'Item da NF', tipo: 'mercadoria_revenda', valor_bruto: '1000,00',
      origem: 'nfe', operacao_fiscal_id: OP_UUID, origem_ref_json: REF_NF,
    })
    expect(parsed.origem_ref_json).toEqual(REF_NF)
    expect(parsed.operacao_fiscal_id).toBe(OP_UUID)
  })
  it('SEM a chave (ou null): vira {} = sem snapshot — nunca undefined (a RPC precisa ver a chave)', () => {
    const sem = componenteInputSchema.parse({
      descricao: 'Manual', tipo: 'mercadoria_revenda', valor_bruto: '50,00',
    })
    expect(sem.origem_ref_json).toEqual({})
    const nulo = componenteInputSchema.parse({
      descricao: 'Manual', tipo: 'mercadoria_revenda', valor_bruto: '50,00', origem_ref_json: null,
    })
    expect(nulo.origem_ref_json).toEqual({})
  })
})

// ── Input validado → payload da RPC ───────────────────────────────────────────────────────────────
describe('montarPayloadCaso — origem_ref_json VERBATIM no p_componentes', () => {
  const parsed = casoInputSchema.parse({
    ...RAW_CASO_BASE,
    componentes: [
      {
        descricao: 'Mercadoria NF', tipo: 'mercadoria_revenda', valor_bruto: '1000,00',
        origem: 'nfe', operacao_fiscal_id: OP_UUID, origem_ref_json: REF_NF,
        tributos: { icms: '180,00' },
      },
      { descricao: 'Manual', tipo: 'mercadoria_revenda', valor_bruto: '50,00' },
    ],
  })
  const { p_componentes } = montarPayloadCaso(parsed, parsed.componentes)

  it('componente da NF leva o snapshot INTACTO (inclusive aninhados) — nada é re-parseado', () => {
    expect(p_componentes[0].origem_ref_json).toEqual(REF_NF)
    expect(p_componentes[0].operacao_fiscal_id).toBe(OP_UUID)
    expect(p_componentes[0].origem).toBe('nfe')
  })
  it('componente manual leva {} — a chave SEMPRE presente (o default destrutivo da RPC nunca dispara)', () => {
    expect(p_componentes[1].origem_ref_json).toEqual({})
    expect(Object.prototype.hasOwnProperty.call(p_componentes[1], 'origem_ref_json')).toBe(true)
  })
})

// ── Row → DTO ─────────────────────────────────────────────────────────────────────────────────────
describe('componenteRowParaDTO — origem_ref_json do banco', () => {
  it('copia o jsonb do banco pro DTO (objeto plano preservado)', () => {
    expect(componenteRowParaDTO(COMP_NFE).origem_ref_json).toEqual(REF_NF)
  })
  it('lixo não-objeto (null/array/string) vira {} = sem snapshot — DTO nunca propaga forma inválida', () => {
    expect(componenteRowParaDTO({ ...COMP_NFE, origem_ref_json: null }).origem_ref_json).toEqual({})
    expect(componenteRowParaDTO({ ...COMP_NFE, origem_ref_json: ['x'] }).origem_ref_json).toEqual({})
    expect(componenteRowParaDTO({ ...COMP_NFE, origem_ref_json: 'lixo' }).origem_ref_json).toEqual({})
  })
})

// ── input_hash (NFR-002) ──────────────────────────────────────────────────────────────────────────
describe('inputHashDoCaso × proveniência', () => {
  it('origem_ref_json é proveniência — fora do input_hash', () => {
    // dois conjuntos idênticos exceto o snapshot → MESMO hash (re-vincular a NF não invalida resultado)
    const base = inputHashDoCaso(CASO, [COMP_NFE])
    expect(inputHashDoCaso(CASO, [{ ...COMP_NFE, origem_ref_json: {} }])).toBe(base)
    expect(inputHashDoCaso(CASO, [{ ...COMP_NFE, origem_ref_json: { chave: 'outra' } }])).toBe(base)
    // sanidade: a igualdade acima não é vácuo — campo de CÁLCULO ainda muda o hash
    expect(inputHashDoCaso(CASO, [{ ...COMP_NFE, valor_bruto: 1001 }])).not.toBe(base)
  })
})

// ── Regressão da 1a — fluxo NF-e ponta a ponta ────────────────────────────────────────────────────
describe('round-trip completo (o teste que teria pego o bug da 1a)', () => {
  it('row nfe → DTO → zod → payload: origem_ref_json e operacao_fiscal_id chegam intactos à RPC', () => {
    const dto = componenteRowParaDTO(COMP_NFE)
    // a tela devolve o DTO como input do salvar — o mesmo caminho do re-salvar sem mexer na linha
    const parsed = casoInputSchema.parse({ ...RAW_CASO_BASE, componentes: [dto] })
    const { p_componentes } = montarPayloadCaso(parsed, parsed.componentes)
    expect(p_componentes).toHaveLength(1)
    expect(p_componentes[0].origem_ref_json).toEqual(REF_NF)
    expect(p_componentes[0].operacao_fiscal_id).toBe(OP_UUID)
    expect(p_componentes[0].origem).toBe('nfe')
    expect(p_componentes[0].valor_bruto).toBe('1000.00') // o resto da linha segue íntegro
  })
})
