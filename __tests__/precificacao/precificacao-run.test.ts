/**
 * Fiação da /precificacao (_lib/precificacao-run.ts) contra um POSTGRES DE VERDADE (PGlite, todas as
 * migrations; port do sistema de origem, onde era um fake do client do Supabase): conversão Row→motor (numeric number|string → Money/Rate; SIMPLES monta contexto),
 * input_hash determinístico/sensível e independente da REPRESENTAÇÃO do numeric, DTO de strings a partir
 * de um ResultadoColunas sintético, payload da RPC salvar_caso (chaves = NOMES DAS COLUNAS; frações como
 * string '0.0500000000') e carregarProvedores (catálogo por vigência PUBLICADO no banco; PIS/COFINS = SOMA do
 * parameter_set do regime — valores esperados derivados da FIXTURE, nunca constantes novas; Simples da
 * repartição da faixa; Calculadora INJETADA com defaults de classificação).
 */
import type { Db } from '@/lib/db/tipos'
import { criarDbTeste, criarEmpresa, criarUsuario, publicarSet, type DbTeste } from '../helpers/db'
import { Money, Rate } from '@/lib/fiscal/motor/money'
import { calcularColunas } from '@/lib/fiscal/motor/preco-operacao/colunas'
import type { Componente } from '@/lib/fiscal/motor/preco-operacao/tipos'
import {
  AliquotaNaoFixadaError, CODE_ALIQUOTAS_NOMINAIS,
} from '@/lib/fiscal/motor/aliquotas-nominais'
import type { ComponenteTributo } from '@/lib/fiscal/motor/preco-engine'
import type {
  ColunaResultado, ResultadoColunas,
} from '@/lib/fiscal/motor/preco-operacao/tipos'
import {
  PRECO_TRIBUTOS_CODE_COMERCIO_PRESUMIDO, PRECO_TRIBUTOS_CODE_COMERCIO_REAL,
  PRECO_TRIBUTOS_CODE_COMERCIO_SIMPLES,
  PRECO_TRIBUTOS_CODE_INDUSTRIA_PRESUMIDO, PRECO_TRIBUTOS_CODE_SERVICO_PRESUMIDO,
  PRECO_TRIBUTOS_CODE_SERVICO_REAL, PRECO_TRIBUTOS_CODE_SERVICO_SIMPLES,
} from '@/lib/fiscal/fontes/preco-catalogo'
import {
  CHAVE_COFINS, CHAVE_PIS, CODE_PISCOFINS_CUMULATIVO,
} from '@/lib/fiscal/motor/piscofins-cumulativo'
import { PRESUMIDO_PARAMETER_SET_CODE } from '@/lib/fiscal/motor/regimes/presumido-loader'
import { REAL_PARAMETER_SET_CODE } from '@/lib/fiscal/motor/regimes/real-loader'
import { SIMPLES_PARAMETER_SET_CODE } from '@/lib/fiscal/motor/regimes/simples-loader'
import { TABELA_PRESUMIDO_CANONICA } from '../motor/_fixtures/presumido-canonico'
import { TABELA_REAL_CANONICA } from '../motor/_fixtures/real-canonico'
import { TABELA_SIMPLES_2018 } from '../motor/_fixtures/simples-2018'
import {
  casoRowParaDTO, colunasParaDTO, criarDepsPrecificacao, falhaTotalDaCalculadora, fracaoString,
  inputHashDoCaso, mapearCasoParaMotor, mapearComponentes, montarPayloadCaso, percentParaRate,
  resultadoRowParaDTO,
} from '@/app/(app)/precificacao/_lib/precificacao-run'
import { casoInputSchema } from '@/app/(app)/precificacao/_lib/validation'
import type {
  CasoRow, ColunaDTO, ComponenteRow, ParcelaRow, ResultadoRow,
} from '@/app/(app)/precificacao/_lib/types'

const m = (s: string) => Money.fromDecimalString(s)
const r = (s: string) => Rate.fromFractionString(s)

// ── Fixtures de linhas do banco (numeric ora number, ora string — os dois caminhos do PostgREST) ──
const CASO_PRESUMIDO: CasoRow = {
  id: 'caso-1', empresa_id: 'emp-1', regime_vendedor: 'PRESUMIDO',
  simples_anexo: null, simples_rbt12: null, simples_modo_reforma: null,
  nome: 'Produto X', descricao: null, unidade: 'un',
  naturezas: ['revenda'], ncm: null, nbs: null, cclasstrib: null, cst_ibscbs: null, municipio_ibge: null,
  comissao_rate: 0.05, taxa_financeira_rate: '0.0200000000', rateio_fixas_rate: 0.08, margem_alvo_rate: 0.2,
  objetivo: 'keep_margin_percent', preco_hoje: null,
  cliente_tipo: 'b2b', cliente_regime: 'REGULAR', cliente_credita_pis_cofins: false, cliente_uf: null,
  icms_saida_rate: 0.18, ipi_saida_rate: 0, is_rate: 0, // S2 (0324): defaults 0 = comércio sem IPI/IS
  iss_saida_rate: 0, // S3 (0326): default 0 = comércio/indústria sem ISS
  credito_comprador_frac: 1, repasse_fornecedor_frac: '1.0000000000',
  anos_ref: [2027, 2033], status: 'rascunho', input_hash: null, engine_version: null,
  created_by: null, created_at: '2026-09-07T00:00:00Z', updated_at: '2026-09-07T00:00:00Z',
}

const CASO_SIMPLES: CasoRow = {
  ...CASO_PRESUMIDO,
  id: 'caso-2', regime_vendedor: 'SIMPLES',
  simples_anexo: 'I', simples_rbt12: 1000000, simples_modo_reforma: 'por_fora',
}

const COMP_MERCADORIA: ComponenteRow = {
  id: 'c1', caso_id: 'caso-1', ordem: 0, descricao: 'Mercadoria p/ revenda', tipo: 'mercadoria_revenda',
  natureza_destino: ['revenda'], origem: 'manual', operacao_fiscal_id: null,
  fornecedor_regime: 'REGULAR', regime_item: 'normal',
  quantidade: 10, valor_bruto: 1000,
  aliquota_rate: null,
  tributos_json: { icms: '180.00', pis: '16.50', cofins: 76 }, // string E number (jsonb pode trazer os 2)
  com_ibscbs: false, origem_ref_json: {},
  creditavel_hoje_override: null, creditavel_reforma_override: true,
  override_by: null, override_at: null, observacao: null,
  created_at: '2026-09-07T00:00:00Z', updated_at: '2026-09-07T00:00:00Z',
}

const COMP_TRIBUTO: ComponenteRow = {
  ...COMP_MERCADORIA,
  id: 'c2', ordem: 1, descricao: 'IRPJ/CSLL', tipo: 'tributo_nao_reformado',
  quantidade: null, valor_bruto: 0, aliquota_rate: '0.0228000000', tributos_json: {},
  creditavel_reforma_override: null,
}

// ── Banco de teste: Postgres de verdade (PGlite) ──────────────────────────────────────────────────
// Port: no sistema de origem estes testes usavam um FAKE do client do Supabase que respondia por tabela/filtro.
// Aqui o MESMO catálogo artificial que o fake respondia é PUBLICADO (rascunho → values → publicado) num
// Postgres real SEM as seeds — o SQL, as guardas de imutabilidade e os loaders são os de produção. Um
// banco por configuração de catálogo (cache por chave), fechados no fim da suíte.
type Linha = { key: string; value_json: unknown }
const bancos = new Map<string, Promise<DbTeste>>()
function bancoComCatalogo(chave: string, montar: (db: DbTeste) => Promise<void>): Promise<DbTeste> {
  let b = bancos.get(chave)
  if (!b) {
    b = criarDbTeste({ catalogo: 'vazio' }).then(async (db) => {
      await montar(db)
      return db
    })
    bancos.set(chave, b)
  }
  return b
}
afterAll(async () => {
  for (const b of bancos.values()) await (await b).fechar()
})

// ── Row → motor ───────────────────────────────────────────────────────────────────────────────────
describe('mapearCasoParaMotor', () => {
  it('numeric number E string viram Rate/Money exatos; PRESUMIDO sem contexto Simples', () => {
    const caso = mapearCasoParaMotor(CASO_PRESUMIDO)
    expect(caso.matriz.comissao.scaled).toBe(r('0.05').scaled) // number 0.05
    expect(caso.matriz.taxaFinanceira.scaled).toBe(r('0.02').scaled) // string '0.0200000000'
    expect(caso.matriz.rateioFixas.scaled).toBe(r('0.08').scaled)
    expect(caso.matriz.margemAlvo.scaled).toBe(r('0.2').scaled)
    expect(caso.icmsSaida.scaled).toBe(r('0.18').scaled)
    // 6i (D-6i-4): a fração do caso não vai mais ao motor — o crédito do Simples por dentro sai do DAS
    expect(caso.creditoSimplesPorDentroFrac).toBeUndefined()
    expect(caso.repasseFornecedorFrac.scaled).toBe(r('1').scaled)
    expect(caso.precoHoje).toBeUndefined()
    expect(caso.lucroAlvo).toBeUndefined()
    expect(caso.vendedor.regime).toBe('PRESUMIDO')
    expect(caso.vendedor.simples).toBeUndefined()
    expect(caso.anosRef).toEqual([2027, 2033])
    expect(caso.cliente).toEqual({ tipo: 'b2b', regime: 'REGULAR', creditaPisCofins: false })
  })
  it('SIMPLES monta ContextoSimples (anexo/RBT12 Money/modo); faltando dado → falha ALTO', () => {
    const caso = mapearCasoParaMotor(CASO_SIMPLES)
    expect(caso.vendedor.simples).toBeDefined()
    expect(caso.vendedor.simples!.anexo).toBe('I')
    expect(caso.vendedor.simples!.rbt12.toDecimalString()).toBe('1000000.00')
    expect(caso.vendedor.simples!.modoReforma).toBe('por_fora')
    expect(() => mapearCasoParaMotor({ ...CASO_SIMPLES, simples_anexo: null })).toThrow(/SIMPLES sem anexo/)
  })
  it('preco_hoje/lucro_alvo numeric → Money (coluna lucro_alvo é opcional/forward-compat)', () => {
    const caso = mapearCasoParaMotor({ ...CASO_PRESUMIDO, preco_hoje: '1891.58', lucro_alvo: 378.32 })
    expect(caso.precoHoje!.toDecimalString()).toBe('1891.58')
    expect(caso.lucroAlvo!.toDecimalString()).toBe('378.32')
  })
})

describe('mapearComponentes', () => {
  it('tributos_json (string e number) → Money; quantidade informativa vira string; overrides passam', () => {
    const [comp] = mapearComponentes([COMP_MERCADORIA])
    expect(comp.valorBruto.toDecimalString()).toBe('1000.00')
    expect(comp.tributos.icms!.toDecimalString()).toBe('180.00')
    expect(comp.tributos.pis!.toDecimalString()).toBe('16.50')
    expect(comp.tributos.cofins!.toDecimalString()).toBe('76.00')
    expect(comp.tributos.icmsSt).toBeUndefined() // ausente ≠ zero
    expect(comp.tributos.ipi).toBeUndefined()
    expect(comp.quantidade).toBe('10')
    expect(comp.aliquotaNoPreco).toBeUndefined()
    expect(comp.creditavelHojeOverride).toBeNull()
    expect(comp.creditavelReformaOverride).toBe(true)
    expect(comp.fornecedorRegime).toBe('REGULAR')
    expect(comp.regimeItem).toBe('normal')
  })
  it('tributo_nao_reformado: aliquota_rate → Rate; valor 0', () => {
    const [comp] = mapearComponentes([COMP_TRIBUTO])
    expect(comp.tipo).toBe('tributo_nao_reformado')
    expect(comp.valorBruto.toDecimalString()).toBe('0.00')
    expect(comp.aliquotaNoPreco!.scaled).toBe(r('0.0228').scaled)
  })
})

// ── input_hash (NFR-002) ──────────────────────────────────────────────────────────────────────────
describe('inputHashDoCaso', () => {
  const comps = [COMP_MERCADORIA, COMP_TRIBUTO]
  it('determinístico (mesma entrada → mesmo hash)', () => {
    expect(inputHashDoCaso(CASO_PRESUMIDO, comps)).toBe(inputHashDoCaso(CASO_PRESUMIDO, comps))
  })
  it('independe da REPRESENTAÇÃO do numeric (0.05 number ≡ "0.0500000000" string)', () => {
    const outro: CasoRow = { ...CASO_PRESUMIDO, comissao_rate: '0.0500000000', icms_saida_rate: '0.1800000000' }
    expect(inputHashDoCaso(outro, comps)).toBe(inputHashDoCaso(CASO_PRESUMIDO, comps))
  })
  it('sensível a QUALQUER campo que afeta o cálculo (valor, alíquota, override, objetivo)', () => {
    const base = inputHashDoCaso(CASO_PRESUMIDO, comps)
    expect(inputHashDoCaso({ ...CASO_PRESUMIDO, icms_saida_rate: 0.12 }, comps)).not.toBe(base)
    expect(inputHashDoCaso({ ...CASO_PRESUMIDO, objetivo: 'keep_price' }, comps)).not.toBe(base)
    expect(inputHashDoCaso(CASO_PRESUMIDO, [{ ...COMP_MERCADORIA, valor_bruto: 1001 }, COMP_TRIBUTO])).not.toBe(base)
    expect(
      inputHashDoCaso(CASO_PRESUMIDO, [{ ...COMP_MERCADORIA, creditavel_hoje_override: false }, COMP_TRIBUTO]),
    ).not.toBe(base)
  })
  it('IGNORA metadados/volatilidade (status, input_hash, updated_at, nome)', () => {
    const base = inputHashDoCaso(CASO_PRESUMIDO, comps)
    const mudado: CasoRow = {
      ...CASO_PRESUMIDO, status: 'calculado', input_hash: 'x', engine_version: 'y',
      updated_at: '2027-01-01T00:00:00Z', nome: 'Outro nome',
    }
    expect(inputHashDoCaso(mudado, comps)).toBe(base)
  })
})

// ── Input validado → payload da RPC ───────────────────────────────────────────────────────────────
const RAW_INPUT = {
  empresa_id: '5b2f0d7e-3a41-4a3b-9c31-2f6a1e2d4c55',
  regime_vendedor: 'PRESUMIDO',
  nome: 'Produto X',
  naturezas: ['revenda'],
  comissao: '5', taxa_financeira: '2', rateio_fixas: '8', margem_alvo: '20',
  icms_saida: '18',
  componentes: [{
    descricao: 'Mercadoria', tipo: 'mercadoria_revenda', valor_bruto: '1000,00',
    tributos: { icms: '180,00' },
  }],
}

describe('montarPayloadCaso (chaves = NOMES DAS COLUNAS; frações/dinheiro como string decimal)', () => {
  const parsed = casoInputSchema.parse(RAW_INPUT)
  const { p_caso, p_componentes } = montarPayloadCaso(parsed, parsed.componentes)

  it('percentuais pt-BR ("5") viram FRAÇÃO string ("0.0500000000"); defaults 100% viram "1.0000000000"', () => {
    expect(p_caso.comissao_rate).toBe('0.0500000000')
    expect(p_caso.taxa_financeira_rate).toBe('0.0200000000')
    expect(p_caso.rateio_fixas_rate).toBe('0.0800000000')
    expect(p_caso.margem_alvo_rate).toBe('0.2000000000')
    expect(p_caso.icms_saida_rate).toBe('0.1800000000')
    expect(p_caso.credito_comprador_frac).toBe('1.0000000000') // default '100'
    expect(p_caso.repasse_fornecedor_frac).toBe('1.0000000000') // DP-2 default '100'
  })
  it('dinheiro pt-BR ("1000,00") vira string decimal ("1000.00"); campos do Simples = null fora do SIMPLES', () => {
    expect(p_caso.regime_vendedor).toBe('PRESUMIDO')
    expect(p_caso.simples_anexo).toBeNull()
    expect(p_caso.simples_rbt12).toBeNull()
    expect(p_caso.simples_modo_reforma).toBeNull()
    expect(p_caso.preco_hoje).toBeNull()
    expect(p_caso.objetivo).toBe('keep_margin_percent') // default da zod
    expect(p_caso.anos_ref).toEqual([2027, 2033]) // default da zod
    expect(p_componentes[0].valor_bruto).toBe('1000.00')
    expect((p_componentes[0].tributos_json as Record<string, string>).icms).toBe('180.00')
    expect((p_componentes[0].tributos_json as Record<string, string>).pis).toBeUndefined() // ausente ≠ zero
    expect(p_componentes[0].natureza_destino).toBeNull() // null → RPC usa as naturezas do caso
    expect(p_componentes[0].origem).toBe('manual')
  })
  it('helpers: percentParaRate/fracaoString fazem o round-trip exato', () => {
    expect(fracaoString(percentParaRate('20'))).toBe('0.2000000000')
    expect(fracaoString(percentParaRate('0'))).toBe('0.0000000000')
    expect(percentParaRate('100').scaled).toBe(r('1').scaled)
  })
})

// Port: no sistema de origem era um fake de rpc que só capturava os argumentos. Aqui a função SQL salva de verdade —
// então o teste confere o que FICOU no banco (as chaves do payload são os nomes das colunas).
async function bancoComEmpresa(): Promise<{ db: DbTeste; empresa: string; usuario: string }> {
  const db = await criarDbTeste()
  return { db, empresa: await criarEmpresa(db), usuario: await criarUsuario(db) }
}

describe('deps.salvarCaso / arquivarCaso (funções SQL precificacao.*)', () => {
  it('salva por precificacao.salvar_caso (p_caso_id null = INSERT), grava o payload e o ator, devolve o ok', async () => {
    const { db, empresa, usuario } = await bancoComEmpresa()
    try {
      const parsed = casoInputSchema.parse({ ...RAW_INPUT, empresa_id: empresa })
      const out = await criarDepsPrecificacao(db).salvarCaso(null, parsed, parsed.componentes, usuario)
      expect(out).toMatchObject({ ok: true, componentes: 1 })
      const casoId = (out as { caso_id: string }).caso_id
      expect(casoId).toMatch(/^[0-9a-f-]{36}$/)

      const { p_caso, p_componentes } = montarPayloadCaso(parsed, parsed.componentes)
      const { rows } = await db.query<Record<string, unknown>>(
        `select empresa_id, regime_vendedor, comissao_rate, taxa_financeira_rate, icms_saida_rate, status, created_by
           from precificacao.precificacao_casos where id = $1`, [casoId],
      )
      expect(rows[0]).toMatchObject({
        empresa_id: empresa, regime_vendedor: 'PRESUMIDO', status: 'rascunho', created_by: usuario,
        comissao_rate: p_caso.comissao_rate, taxa_financeira_rate: p_caso.taxa_financeira_rate,
        icms_saida_rate: p_caso.icms_saida_rate,
      })
      const comps = await db.query<{ descricao: string; valor_bruto: string }>(
        'select descricao, valor_bruto from precificacao.precificacao_componentes where caso_id = $1 order by ordem', [casoId],
      )
      expect(comps.rows).toEqual([{ descricao: 'Mercadoria', valor_bruto: (p_componentes as Array<{ valor_bruto: string }>)[0].valor_bruto }])
      // e a trilha registrou QUEM salvou, na mesma transação do dado
      const audit = await db.query<{ actor_profile_id: string }>(
        "select actor_profile_id from precificacao.audit_log where action = 'precificacao_caso_salvo' and entity_id = $1", [casoId],
      )
      expect(audit.rows).toEqual([{ actor_profile_id: usuario }])
    } finally {
      await db.fechar()
    }
  })
  it('regra de negócio devolve {ok:false} (não lança); erro de transporte lança', async () => {
    const { db, empresa, usuario } = await bancoComEmpresa()
    try {
      const deps = criarDepsPrecificacao(db)
      const parsed = casoInputSchema.parse({ ...RAW_INPUT, empresa_id: empresa })
      const { caso_id } = (await deps.salvarCaso(null, parsed, parsed.componentes, usuario)) as { caso_id: string }
      await expect(deps.arquivarCaso(caso_id, usuario)).resolves.toEqual({ ok: true, caso_id })
      // arquivar é terminal: a 2ª vez é REGRA DE NEGÓCIO (resolve com ok:false), não exceção
      await expect(deps.arquivarCaso(caso_id, usuario)).resolves.toEqual({ ok: false, code: 'CASO_ARQUIVADO' })
      await expect(deps.salvarCaso(caso_id, parsed, parsed.componentes, usuario)).resolves.toMatchObject({
        ok: false, code: 'CASO_ARQUIVADO',
      })
    } finally {
      await db.fechar()
    }
    // transporte: o banco recusa a conexão → lança, com o nome da função para o log
    const quebrado: Db = {
      query: () => Promise.reject(new Error('boom')),
      exec: () => Promise.reject(new Error('boom')),
    }
    await expect(criarDepsPrecificacao(quebrado).arquivarCaso('caso-1', 'user-1')).rejects.toThrow(
      /precificacao_arquivar_caso: boom/,
    )
  })
})

// ── carregarProvedores (catálogo + fonte única + Simples + Calculadora injetada) ─────────────────
const L_INPUT = { modo: 'INCLUDED', recuperabilidade: 'NAO_RECUPERAVEL', fonteAliquota: 'input' }
const L_CALCULADORA = { modo: 'OUTSIDE', recuperabilidade: 'RECUPERAVEL', fonteAliquota: 'calculadora' }

// ── §17: alíquotas nominais de IBS/CBS (o que a API passou a exigir de 2027 em diante) ────────────
// 2027-2028 existem; 2029+ NÃO — a ausência é o mecanismo do bloqueio, não um esquecimento da fixture.
const LINHAS_NOMINAL = [
  { key: 'CBS', value_json: { aliquotaPct: '9.11', natureza: 'cenario', fonte: 'Resolução CGIBS nº 14/2026' } },
  { key: 'IBS_ESTADUAL', value_json: { aliquotaPct: '0.05', natureza: 'lei', fonte: 'ADCT art. 127' } },
  { key: 'IBS_MUNICIPAL', value_json: { aliquotaPct: '0.05', natureza: 'lei', fonte: 'ADCT art. 127' } },
]
const ROWS_PRESUMIDO: Linha[] = [
  { key: 'parametros', value_json: TABELA_PRESUMIDO_CANONICA.parametros },
  { key: 'presuncao', value_json: TABELA_PRESUMIDO_CANONICA.presuncao },
]
const ROWS_SIMPLES: Linha[] = [
  { key: 'parametros', value_json: TABELA_SIMPLES_2018.parametros },
  ...(['I', 'II', 'III', 'IV', 'V'] as const).map((ax) => ({
    key: `anexo_${ax}`, value_json: TABELA_SIMPLES_2018.anexos[ax],
  })),
]
const ROWS_REAL: Linha[] = [{ key: 'parametros', value_json: TABELA_REAL_CANONICA.parametros }]

/** Tabelas dos regimes (fonte única do PIS/COFINS de hoje e do Simples) — as fixtures canônicas. */
async function publicarTabelasDosRegimes(db: Db, opts: { real?: boolean } = {}) {
  await publicarSet(db, { code: PRESUMIDO_PARAMETER_SET_CODE, version: 3, linhas: ROWS_PRESUMIDO })
  if (opts.real !== false) await publicarSet(db, { code: REAL_PARAMETER_SET_CODE, version: 2, linhas: ROWS_REAL })
  await publicarSet(db, { code: SIMPLES_PARAMETER_SET_CODE, version: 1, linhas: ROWS_SIMPLES })
}
/** §17: o set das ALÍQUOTAS NOMINAIS cobre só 2027-2028 — a AUSÊNCIA de 2029+ é o que bloqueia aqueles
 *  anos, e é de propósito que o catálogo de teste não os tenha. Versions 1 e 2 (o que o seed 0330 tem). */
async function publicarNominais(db: Db) {
  await publicarSet(db, { code: CODE_ALIQUOTAS_NOMINAIS, version: 1, validFrom: '2027-01-01', validTo: '2027-12-31', linhas: LINHAS_NOMINAL })
  await publicarSet(db, { code: CODE_ALIQUOTAS_NOMINAIS, version: 2, validFrom: '2028-01-01', validTo: '2028-12-31', linhas: LINHAS_NOMINAL })
}
/** A família de tributos de um código: v1 vigente em 2026, v7 a partir de 2033 (LINHAS_CATALOGO). */
async function publicarFamilia(db: Db, code: string) {
  await publicarSet(db, { code, version: 1, validFrom: '2026-01-01', validTo: '2026-12-31', linhas: LINHAS_CATALOGO['set-26'] })
  await publicarSet(db, { code, version: 7, validFrom: '2033-01-01', validTo: null, linhas: LINHAS_CATALOGO['set-33'] })
}

/**
 * O catálogo do antigo `responderCatalogo(code)`: a família publicada SÓ nos códigos pedidos (se a run
 * pedir o código errado, não acha regra nenhuma), as nominais 2027-28 e as tabelas dos regimes.
 */
function catalogo(codes: string | string[], opts: { cumulativo?: boolean } = {}): Promise<DbTeste> {
  const lista = Array.isArray(codes) ? codes : [codes]
  return bancoComCatalogo(`familia:${lista.join(',')}:${opts.cumulativo ? 'cumulativo' : ''}`, async (db) => {
    for (const c of lista) await publicarFamilia(db, c)
    await publicarNominais(db)
    await publicarTabelasDosRegimes(db)
    if (opts.cumulativo) {
      await publicarSet(db, {
        code: CODE_PISCOFINS_CUMULATIVO, version: 1, validFrom: '1999-02-01', validTo: null, linhas: LINHAS_CUMULATIVO,
      })
    }
  })
}

const LINHAS_CATALOGO: Record<'set-26' | 'set-33', Linha[]> = {
  'set-26': [
    { key: 'ICMS', value_json: L_INPUT },
    { key: 'PISCOFINS', value_json: L_INPUT },
  ],
  'set-33': [
    { key: 'IBS', value_json: L_CALCULADORA },
    { key: 'CBS', value_json: L_CALCULADORA },
  ],
}

describe('deps.carregarProvedores', () => {
  it('PRESUMIDO: regrasDoAno resolve por vigência (2026: ICMS+PISCOFINS; 2033: IBS+CBS) e PIS/COFINS = soma da fixture', async () => {
    const db = await catalogo(PRECO_TRIBUTOS_CODE_COMERCIO_PRESUMIDO)
    const chamadas: Array<{ ano: number; op: unknown }> = []
    const deps = criarDepsPrecificacao(db, async (ano, op) => {
      chamadas.push({ ano, op })
      return { ibs: r('0.177'), cbs: r('0.088'), total: r('0.265') }
    })
    const caso = mapearCasoParaMotor(CASO_PRESUMIDO)
    const prov = await deps.carregarProvedores(caso, CASO_PRESUMIDO)

    expect(prov.regrasDoAno('2026-06-01').map((x) => x.codigo).sort()).toEqual(['ICMS', 'PISCOFINS'])
    expect(prov.regrasDoAno('2033-06-01').map((x) => x.codigo).sort()).toEqual(['CBS', 'IBS'])

    // fonte ÚNICA: soma EXATA de pis+cofins do parameter_set (esperado derivado da própria fixture)
    const esperado =
      Rate.fromFractionString(TABELA_PRESUMIDO_CANONICA.parametros.pisAliquota).scaled +
      Rate.fromFractionString(TABELA_PRESUMIDO_CANONICA.parametros.cofinsAliquota).scaled
    expect(prov.pisCofinsHoje!.scaled).toBe(esperado)
    expect(prov.pisCofinsComprador).toBeUndefined() // flag desligada → não carrega (A4)
    expect(prov.simples).toBeUndefined()

    // Calculadora INJETADA + defaults de CLASSIFICAÇÃO do caso (cClassTrib/CST/município).
    // §17.2: de 2027 em diante a chamada leva as ALÍQUOTAS NOMINAIS do catálogo — a API deixou de
    // resolvê-las sozinha. 2033 não é mais consultável (ver o teste do bloqueio abaixo).
    const aliq = await prov.aliqIbsCbs(2027)
    expect(aliq.total.scaled).toBe(r('0.265').scaled)
    expect(chamadas).toEqual([{
      ano: 2027,
      op: {
        municipio: 4204202,
        cClassTrib: '000001',
        cst: '000',
        aliquotasNominais: { cbs: 9.11, ibsEstadual: 0.05, ibsMunicipal: 0.05 },
      },
    }])
  })

  // §19.1 (6b) — o RASTRO da premissa. Antes desta fatia o `ruleVersion` do set nominal era calculado
  // pelo resolver e MORRIA na função: a alíquota ia para o payload da API e o provedor devolvia só
  // {ibs, cbs, total}. Era a única premissa do catálogo sem rastro no snapshot — e justamente a que é
  // CENÁRIO em vez de lei. No dia em que o Senado publicar e o catálogo ganhar version nova, é este
  // campo que permite ao histórico dizer POR QUE o preço mudou (§19.3).
  it('o provedor devolve o code@version da premissa nominal — e só nos anos que têm premissa', async () => {
    const db = await catalogo(PRECO_TRIBUTOS_CODE_COMERCIO_PRESUMIDO)
    const deps = criarDepsPrecificacao(db, async () => ({ ibs: r('0.177'), cbs: r('0.088'), total: r('0.265') }))
    const prov = await deps.carregarProvedores(mapearCasoParaMotor(CASO_PRESUMIDO), CASO_PRESUMIDO)

    // 2027 e 2028 têm set vigente — versions 1 e 2 da fixture, que é o que o seed 0330 tem em produção
    expect((await prov.aliqIbsCbs(2027)).ruleVersionNominais).toBe(`${CODE_ALIQUOTAS_NOMINAIS}@1`)
    expect((await prov.aliqIbsCbs(2028)).ruleVersionNominais).toBe(`${CODE_ALIQUOTAS_NOMINAIS}@2`)

    // 2026 NÃO tem, e a ausência é o correto: lá a alíquota é da própria API, não é premissa nossa.
    // Gravar string vazia ou o nome do set afirmaria uma premissa que não existe (ausência ≠ zero).
    expect((await prov.aliqIbsCbs(2026)).ruleVersionNominais).toBeUndefined()
  })

  // §17.4 — o bloqueio é DETERMINÍSTICO e não gasta rede: ano que a API exige alíquota e o catálogo não
  // tem é ano que o Senado ainda não fixou. Chamar a API ali devolveria um 422 que o usuário leria como
  // "sistema fora do ar", quando o fato é outro e tem prazo para acabar.
  it('2029+ sem alíquota no catálogo BLOQUEIA sem chamar a Calculadora (§17.4)', async () => {
    const db = await catalogo(PRECO_TRIBUTOS_CODE_COMERCIO_PRESUMIDO)
    const chamadas: number[] = []
    const deps = criarDepsPrecificacao(db, async (ano) => {
      chamadas.push(ano)
      return { ibs: r('0.177'), cbs: r('0.088'), total: r('0.265') }
    })
    const prov = await deps.carregarProvedores(mapearCasoParaMotor(CASO_PRESUMIDO), CASO_PRESUMIDO)

    await expect(prov.aliqIbsCbs(2033)).rejects.toThrow(AliquotaNaoFixadaError)
    await expect(prov.aliqIbsCbs(2029)).rejects.toThrow(/não foi fixada pelo Senado Federal/)
    expect(chamadas).toEqual([]) // nenhuma ida à rede

    // e 2028, que o catálogo cobre, segue calculando
    await prov.aliqIbsCbs(2028)
    expect(chamadas).toEqual([2028])
  })

  // A armadilha do §17.2: antes de 2027 o campo é PROIBIDO pela API (erro próprio). Mandar sempre
  // derrubaria a coluna de 2026 — a única que sobreviveu ao incidente de 15-set.
  it('2026 NÃO leva alíquotas nominais (a API as proíbe antes de 2027)', async () => {
    const db = await catalogo(PRECO_TRIBUTOS_CODE_COMERCIO_PRESUMIDO)
    const ops: unknown[] = []
    const deps = criarDepsPrecificacao(db, async (_ano, op) => {
      ops.push(op)
      return { ibs: r('0.001'), cbs: r('0.009'), total: r('0.01') }
    })
    const prov = await deps.carregarProvedores(mapearCasoParaMotor(CASO_PRESUMIDO), CASO_PRESUMIDO)
    await prov.aliqIbsCbs(2026)
    expect(ops).toEqual([{ municipio: 4204202, cClassTrib: '000001', cst: '000', aliquotasNominais: undefined }])
  })
  it('SIMPLES: alíquotas da faixa (fixture Anexo I, RBT12 1M → faixa 4) e sem pisCofinsHoje', async () => {
    const db = await catalogo(PRECO_TRIBUTOS_CODE_COMERCIO_SIMPLES)
    const deps = criarDepsPrecificacao(db, async () => ({ ibs: r('0.177'), cbs: r('0.088'), total: r('0.265') }))
    const caso = mapearCasoParaMotor(CASO_SIMPLES)
    const prov = await deps.carregarProvedores(caso, CASO_SIMPLES)
    expect(prov.pisCofinsHoje).toBeUndefined()
    expect(prov.simples).toBeDefined()
    expect(prov.simples!.faixa).toBe(4)
    expect(prov.simples!.aliqEfetiva.scaled).toBe(r('0.0845').scaled)
    expect(prov.simples!.sublimiteExcedido).toBe(false)
  })
  it('A4/DP-8: cliente_credita_pis_cofins → pisCofinsComprador SEMPRE de REAL-LEI-9430 (soma da fixture), mesmo com vendedor PRESUMIDO', async () => {
    const db = await catalogo(PRECO_TRIBUTOS_CODE_COMERCIO_PRESUMIDO)
    const deps = criarDepsPrecificacao(db, async () => ({ ibs: r('0.177'), cbs: r('0.088'), total: r('0.265') }))
    const casoRow: CasoRow = { ...CASO_PRESUMIDO, cliente_credita_pis_cofins: true }
    const prov = await deps.carregarProvedores(mapearCasoParaMotor(casoRow), casoRow)
    const esperado =
      Rate.fromFractionString(TABELA_REAL_CANONICA.parametros.pisAliquota).scaled +
      Rate.fromFractionString(TABELA_REAL_CANONICA.parametros.cofinsAliquota).scaled
    expect(prov.pisCofinsComprador!.scaled).toBe(esperado) // 0,0165 + 0,076 — fonte única, nunca hard-code
    // o PIS/COFINS de HOJE do vendedor segue o do PRÓPRIO regime (Presumido), não o do adquirente
    expect(prov.pisCofinsHoje!.scaled).toBe(
      Rate.fromFractionString(TABELA_PRESUMIDO_CANONICA.parametros.pisAliquota).scaled +
      Rate.fromFractionString(TABELA_PRESUMIDO_CANONICA.parametros.cofinsAliquota).scaled,
    )
  })
  it('sem aliqIbsCbsFn injetada → aliqIbsCbs falha ALTO (coluna do ano vira erro, nunca estimativa)', async () => {
    const db = await catalogo(PRECO_TRIBUTOS_CODE_COMERCIO_PRESUMIDO)
    const prov = await criarDepsPrecificacao(db).carregarProvedores(mapearCasoParaMotor(CASO_PRESUMIDO), CASO_PRESUMIDO)
    await expect(prov.aliqIbsCbs(2033)).rejects.toThrow(/não injetada/)
  })
})

describe('deps.carregarCaso', () => {
  it('lê caso + componentes (ordem asc) do banco; caso ausente → null', async () => {
    const { db, empresa, usuario } = await bancoComEmpresa()
    try {
      const deps = criarDepsPrecificacao(db)
      const parsed = casoInputSchema.parse({
        ...RAW_INPUT, empresa_id: empresa,
        componentes: [
          ...RAW_INPUT.componentes,
          { descricao: 'IRPJ/CSLL', tipo: 'tributo_nao_reformado', valor_bruto: '0', aliquota_rate: '2,28' },
        ],
      })
      const { caso_id } = (await deps.salvarCaso(null, parsed, parsed.componentes, usuario)) as { caso_id: string }
      const out = await deps.carregarCaso(caso_id)
      expect(out).not.toBeNull()
      expect(out!.caso.id).toBe(caso_id)
      expect(out!.componentes.map((c) => c.descricao)).toEqual(['Mercadoria', 'IRPJ/CSLL'])
      expect(out!.caso.parcelas).toEqual([]) // caso puro: lista vazia, nunca undefined
      // e o que voltou do banco atravessa o mapeamento real até o motor (numeric string → Rate/Money)
      expect(mapearCasoParaMotor(out!.caso).vendedor.regime).toBe('PRESUMIDO')
      expect(mapearComponentes(out!.componentes)).toHaveLength(2)

      await expect(deps.carregarCaso('00000000-0000-0000-0000-000000000000')).resolves.toBeNull()
    } finally {
      await db.fechar()
    }
  })
})

// ── Motor → DTO de strings ────────────────────────────────────────────────────────────────────────
// 6h (CALC-10): a base do tributo passou a viajar no DTO quando difere do preço econômico — o componente sintético
// leva a base que o motor de verdade daria ao ICMS (o preço econômico da coluna), e não um 0,00 de enchimento.
function tributoComp(
  codigo: string, aliq: string, valor: string, modo: 'INCLUDED' | 'OUTSIDE', base = '1891.58',
): ComponenteTributo {
  return {
    codigo, base: m(base), aliquota: r(aliq), valor: m(valor), modo,
    recuperabilidade: modo === 'OUTSIDE' ? 'RECUPERAVEL' : 'NAO_RECUPERAVEL', ruleVersion: 'PRECIFICACAO@1',
  }
}

function colunaHojeSintetica(): ColunaResultado {
  const [compMotor] = mapearComponentes([COMP_MERCADORIA])
  return {
    lado: 'hoje',
    custo: {
      lado: 'hoje',
      custoBruto: m('1000.00'),
      creditosTotal: m('180.00'),
      creditosPorTributo: { ICMS: m('180.00'), PIS: m('0.00') },
      custoLiquido: m('820.00'),
      componentes: [{
        componente: compMotor,
        custoBruto: m('1000.00'),
        creditos: [{ tributo: 'ICMS', valor: m('180.00'), regra: '§4.1 PRESUMIDO credita ICMS' }],
        custoLiquido: m('820.00'),
        override: false,
        memoria: ['linha: crédito ICMS destacado'],
      }],
      memoria: [{ rotulo: 'Custo bruto', valor: 'R$ 1000.00' }],
      avisos: [],
    },
    preco: {
      estrategia: 'LEGACY_INCLUDED_TAX',
      precoEconomico: m('1891.58'),
      tributosNoPreco: [tributoComp('ICMS', '0.18', '340.48', 'INCLUDED')],
      tributosPorFora: [],
      totalTributosNoPreco: m('340.48'),
      totalTributosPorFora: m('0.00'),
      totalNota: m('1891.58'),
      receitaLiquida: m('1551.10'),
      comissao: m('94.58'),
      taxaFinanceira: m('37.83'),
      rateioFixas: m('151.33'),
      lucroUnitario: m('378.32'),
      margemSobrePrecoEconomico: r('0.2'),
      margemSobreTotal: r('0.2'),
      memoria: [{ rotulo: 'Objetivo', valor: 'keep_margin_percent' }],
    },
    comprador: {
      creditoComprador: m('340.48'),
      custoCompradorLiquido: m('1551.10'),
      memoria: [],
    },
    regras: [{ codigo: 'ICMS', aliquota: '0.18', modo: 'INCLUDED', ruleVersion: 'PRECIFICACAO@1' }],
    avisos: ['aviso da coluna'],
  }
}

describe('colunasParaDTO', () => {
  const res: ResultadoColunas = {
    hoje: colunaHojeSintetica(),
    anos: [{ lado: 'reforma', ano: 2030, erro: true, motivo: 'calculadora fora do ar' }],
    avisos: ['aviso do caso'],
  }
  const dto = colunasParaDTO(res)

  it('coluna HOJE vira strings (Money.toDecimalString; % pt-BR)', () => {
    expect(dto.hoje.lado).toBe('hoje')
    expect(dto.hoje.ano).toBeUndefined()
    expect(dto.hoje.custo!.custoBruto).toBe('1000.00')
    expect(dto.hoje.custo!.creditosPorTributo).toEqual({ ICMS: '180.00', PIS: '0.00' })
    expect(dto.hoje.custo!.componentes[0].descricao).toBe('Mercadoria p/ revenda')
    expect(dto.hoje.custo!.componentes[0].creditos[0]).toEqual({
      tributo: 'ICMS', valor: '180.00', regra: '§4.1 PRESUMIDO credita ICMS',
    })
    expect(dto.hoje.custo!.componentes[0].baseEconomica).toBeUndefined()
    expect(dto.hoje.preco!.precoEconomico).toBe('1891.58')
    expect(dto.hoje.preco!.tributosNoPreco[0]).toEqual({ codigo: 'ICMS', aliquotaPct: '18,00', valor: '340.48' })
    expect(dto.hoje.preco!.margemSobrePrecoEconomicoPct).toBe('20,00')
    expect(dto.hoje.comprador!.creditoComprador).toBe('340.48')
    expect(dto.hoje.regras![0]).toEqual({
      codigo: 'ICMS', aliquotaPct: '18,00', modo: 'INCLUDED', ruleVersion: 'PRECIFICACAO@1',
    })
    expect(dto.hoje.avisos).toEqual(['aviso da coluna'])
    expect(dto.avisos).toEqual(['aviso do caso'])
  })
  it('coluna de ano em ERRO vira {lado, ano, erro, motivo} sem custo/preco/comprador (AC-110)', () => {
    expect(dto.anos).toHaveLength(1)
    expect(dto.anos[0]).toEqual({ lado: 'reforma', ano: 2030, erro: true, motivo: 'calculadora fora do ar' })
  })
})

describe('falhaTotalDaCalculadora', () => {
  const erroAno = (ano: number): ColunaDTO => ({ lado: 'reforma', ano, erro: true, motivo: 'x' })
  const okAno = (ano: number): ColunaDTO => ({ lado: 'reforma', ano })
  it('todos os anos consultáveis em erro → true; um ok → false; 2026 (compensável) não conta', () => {
    expect(falhaTotalDaCalculadora([erroAno(2027), erroAno(2033)])).toBe(true)
    expect(falhaTotalDaCalculadora([erroAno(2027), okAno(2033)])).toBe(false)
    expect(falhaTotalDaCalculadora([erroAno(2026)])).toBe(false) // 2026 nunca consulta a API
    expect(falhaTotalDaCalculadora([okAno(2026), erroAno(2027)])).toBe(true)
    expect(falhaTotalDaCalculadora([])).toBe(false)
  })
})

describe('resultadoRowParaDTO', () => {
  const hoje: ColunaDTO = { lado: 'hoje' }
  const ano2033: ColunaDTO = { lado: 'reforma', ano: 2033 }
  const row: ResultadoRow = {
    // engine_version de um snapshot ANTIGO (gravado na 3a): o passthrough tem de devolvê-lo verbatim —
    // é justamente para isso que a S4 bumpou p/ 'preco-operacao-4a' (resultados velhos distinguíveis).
    id: 'res-1', caso_id: 'caso-1', input_hash: 'hash-1', engine_version: 'preco-operacao-3a',
    colunas_json: [hoje, ano2033], avisos_json: ['a1'],
    calculated_by: 'user-1', calculated_at: '2026-09-07T12:00:00Z',
  }
  it('separa HOJE dos anos e carrega hash/engine/avisos', () => {
    const dto = resultadoRowParaDTO(row)
    expect(dto).not.toBeNull()
    expect(dto!.inputHash).toBe('hash-1')
    expect(dto!.engineVersion).toBe('preco-operacao-3a')
    expect(dto!.hoje).toEqual(hoje)
    expect(dto!.anos).toEqual([ano2033])
    expect(dto!.avisos).toEqual(['a1'])
  })
  it('malformado (sem array, sem HOJE) → null (defensivo)', () => {
    expect(resultadoRowParaDTO({ ...row, colunas_json: {} })).toBeNull()
    expect(resultadoRowParaDTO({ ...row, colunas_json: [ano2033] })).toBeNull()
    expect(resultadoRowParaDTO({ ...row, avisos_json: null, colunas_json: [hoje] })!.avisos).toEqual([])
  })
})

// ── S2 (fatia 2a — indústria): ipi_saida_rate / is_rate na fiação + catálogo por natureza ─────────
// NOTA sobre o hash: os 2 campos ENTRAM na allowlist (AC-208 — mudar IPI/IS invalida o resultado), o
// que muda o hash de TODOS os casos vs a 1a — inclusive comércio com defaults 0. 'hash v2a ≠ v1a por
// definição': aceito, o bump do engine p/ 'preco-operacao-2a' já invalida os snapshots 1a de todo modo.
describe('S2 — inputHashDoCaso com ipi_saida_rate/is_rate (AC-208)', () => {
  const comps = [COMP_MERCADORIA, COMP_TRIBUTO]
  it('hash MUDA ao mudar ipi_saida_rate e ao mudar is_rate (number OU string do banco)', () => {
    const base = inputHashDoCaso(CASO_PRESUMIDO, comps)
    expect(inputHashDoCaso({ ...CASO_PRESUMIDO, ipi_saida_rate: 0.1 }, comps)).not.toBe(base)
    expect(inputHashDoCaso({ ...CASO_PRESUMIDO, is_rate: '0.0800000000' }, comps)).not.toBe(base)
  })
  it('representação do numeric segue indiferente (0 number ≡ "0.0000000000" string)', () => {
    const outro: CasoRow = { ...CASO_PRESUMIDO, ipi_saida_rate: '0.0000000000', is_rate: '0.0000000000' }
    expect(inputHashDoCaso(outro, comps)).toBe(inputHashDoCaso(CASO_PRESUMIDO, comps))
  })
})

describe('S2 — row→motor e DTO/payload round-trip dos 2 campos', () => {
  it('mapearCasoParaMotor: ipiSaida/isRate viram Rate exatos (number E string)', () => {
    const caso = mapearCasoParaMotor({ ...CASO_PRESUMIDO, ipi_saida_rate: 0.1, is_rate: '0.0800000000' })
    expect(caso.ipiSaida!.scaled).toBe(r('0.1').scaled)
    expect(caso.isRate!.scaled).toBe(r('0.08').scaled)
  })
  it('casoRowParaDTO: fração enxuta pro form (0.1 → "0.1"; 0 → "0")', () => {
    const dto = casoRowParaDTO({ ...CASO_PRESUMIDO, ipi_saida_rate: '0.1000000000', is_rate: 0.08 })
    expect(dto.ipi_saida_rate).toBe('0.1')
    expect(dto.is_rate).toBe('0.08')
    expect(casoRowParaDTO(CASO_PRESUMIDO).ipi_saida_rate).toBe('0')
    expect(casoRowParaDTO(CASO_PRESUMIDO).is_rate).toBe('0')
  })
  it('payload: percentuais humanos ("10"/"8") viram fração de 10 casas nas 2 CHAVES DE COLUNA', () => {
    const parsed = casoInputSchema.parse({
      ...RAW_INPUT,
      naturezas: ['fabricacao'],
      ipi_saida: '10', is_rate: '8',
      componentes: [{ descricao: 'Insumo', tipo: 'insumo', valor_bruto: '1000,00', tributos: { icms: '180,00' } }],
    })
    const { p_caso } = montarPayloadCaso(parsed, parsed.componentes)
    expect(p_caso.ipi_saida_rate).toBe('0.1000000000')
    expect(p_caso.is_rate).toBe('0.0800000000')
  })
  it('caso comércio sem tocar nos campos: payload SEMPRE emite as 2 chaves com o default "0"', () => {
    const parsed = casoInputSchema.parse(RAW_INPUT)
    const { p_caso } = montarPayloadCaso(parsed, parsed.componentes)
    expect(p_caso.ipi_saida_rate).toBe('0.0000000000')
    expect(p_caso.is_rate).toBe('0.0000000000')
  })
})

describe('S2 — carregarProvedores escolhe o catálogo pela NATUREZA do caso', () => {
  it('caso fabricação carrega a família INDUSTRIA do regime (o fake só responde pelo código certo)', async () => {
    const db = await catalogo(PRECO_TRIBUTOS_CODE_INDUSTRIA_PRESUMIDO)
    const deps = criarDepsPrecificacao(db, async () => ({ ibs: r('0.177'), cbs: r('0.088'), total: r('0.265') }))
    const casoRow: CasoRow = { ...CASO_PRESUMIDO, naturezas: ['fabricacao'] }
    const prov = await deps.carregarProvedores(mapearCasoParaMotor(casoRow), casoRow)
    // se o run pedisse o código de COMÉRCIO, o fake devolveria 0 sets e não haveria regra alguma
    expect(prov.regrasDoAno('2026-06-01').map((x) => x.codigo).sort()).toEqual(['ICMS', 'PISCOFINS'])
  })
})

// ── S3 (fatia 3a — serviço): iss_saida_rate na fiação + catálogo SERVICO por natureza ─────────────
// Molde do bloco S2 acima; mesma decisão de hash (AC-307): o campo novo ENTRA na allowlist — o hash de
// todos os casos muda vs a 2a, e o bump p/ 'preco-operacao-3a' já invalida os snapshots antigos.
describe('S3 — inputHashDoCaso com iss_saida_rate (AC-307)', () => {
  const comps = [COMP_MERCADORIA, COMP_TRIBUTO]
  it('hash MUDA ao mudar iss_saida_rate (number OU string do banco)', () => {
    const base = inputHashDoCaso(CASO_PRESUMIDO, comps)
    expect(inputHashDoCaso({ ...CASO_PRESUMIDO, iss_saida_rate: 0.05 }, comps)).not.toBe(base)
    expect(inputHashDoCaso({ ...CASO_PRESUMIDO, iss_saida_rate: '0.0300000000' }, comps)).not.toBe(base)
  })
  it('representação do numeric segue indiferente (0 number ≡ "0.0000000000" string)', () => {
    const outro: CasoRow = { ...CASO_PRESUMIDO, iss_saida_rate: '0.0000000000' }
    expect(inputHashDoCaso(outro, comps)).toBe(inputHashDoCaso(CASO_PRESUMIDO, comps))
  })
})

describe('S3 — row→motor e DTO/payload round-trip do iss_saida_rate', () => {
  it('mapearCasoParaMotor: issSaida vira Rate exato (number E string)', () => {
    expect(mapearCasoParaMotor({ ...CASO_PRESUMIDO, iss_saida_rate: 0.05 }).issSaida!.scaled).toBe(r('0.05').scaled)
    expect(mapearCasoParaMotor({ ...CASO_PRESUMIDO, iss_saida_rate: '0.0500000000' }).issSaida!.scaled).toBe(r('0.05').scaled)
  })
  it('casoRowParaDTO: fração enxuta pro form (0.05 → "0.05"; 0 → "0")', () => {
    expect(casoRowParaDTO({ ...CASO_PRESUMIDO, iss_saida_rate: '0.0500000000' }).iss_saida_rate).toBe('0.05')
    expect(casoRowParaDTO(CASO_PRESUMIDO).iss_saida_rate).toBe('0')
  })
  it('payload: percentual humano ("5") vira fração de 10 casas na CHAVE DE COLUNA iss_saida_rate', () => {
    const parsed = casoInputSchema.parse({
      ...RAW_INPUT,
      naturezas: ['servico'],
      iss_saida: '5',
      componentes: [
        { descricao: 'Mão de obra', tipo: 'mao_de_obra', valor_bruto: '300,00' },
        // servico_tomado destravado na 3a — passa pela zod e chega ao payload como qualquer tipo
        { descricao: 'Projeto terceirizado', tipo: 'servico_tomado', valor_bruto: '100,00', tributos: { pis: '1,65' } },
      ],
    })
    const { p_caso, p_componentes } = montarPayloadCaso(parsed, parsed.componentes)
    expect(p_caso.iss_saida_rate).toBe('0.0500000000')
    expect(p_componentes[1].tipo).toBe('servico_tomado')
  })
  it('caso comércio sem tocar no campo: payload SEMPRE emite iss_saida_rate com o default "0"', () => {
    const parsed = casoInputSchema.parse(RAW_INPUT)
    const { p_caso } = montarPayloadCaso(parsed, parsed.componentes)
    expect(p_caso.iss_saida_rate).toBe('0.0000000000')
  })
})

describe('S3 — carregarProvedores escolhe a família SERVICO pela natureza', () => {
  it('caso serviço carrega a família SERVICO do regime (o fake só responde pelo código certo)', async () => {
    const db = await catalogo(PRECO_TRIBUTOS_CODE_SERVICO_PRESUMIDO)
    const deps = criarDepsPrecificacao(db, async () => ({ ibs: r('0.177'), cbs: r('0.088'), total: r('0.265') }))
    const casoRow: CasoRow = { ...CASO_PRESUMIDO, naturezas: ['servico'], iss_saida_rate: 0.05 }
    const prov = await deps.carregarProvedores(mapearCasoParaMotor(casoRow), casoRow)
    // se o run caísse no fallback de COMÉRCIO (a armadilha da 3 vias), o fake devolveria 0 sets
    expect(prov.regrasDoAno('2026-06-01').map((x) => x.codigo).sort()).toEqual(['ICMS', 'PISCOFINS'])
  })
})

// ── S4 (fatia 4a — operações MISTAS): parcelas na fiação + provedores por natureza/anexo ─────────
// A tese (§15.0): mista = N operações PURAS na mesma nota. Esta camada não decompõe nada — ela leva a
// REPARTIÇÃO (os itens do orçamento, dado do negócio) até o motor e entrega uma família de catálogo e
// um anexo do Simples POR NATUREZA. Mesma decisão de hash da S2/S3 (AC-406): os campos novos entram na
// allowlist, então o hash de todo caso muda vs a 3a — o bump do engine já invalidaria os snapshots.
// Alíquotas do ITEM (D1 — AUSÊNCIA ≠ ZERO): as 4 colunas da 0328 são NULLABLE e SEM DEFAULT, e NINGUÉM
// coalesce NULL→0 no caminho (nem a RPC, nem esta camada). NULL chega ao motor como campo AUSENTE e a
// herança (`parcela.X ?? caso.X`) é feita LÁ, em `casoDaParcela`, uma vez só; `0` gravado é isenção
// EXPLÍCITA deste item (a máquina não tem ISS, a instalação não tem ICMS). Foi o comentário oposto a
// este — "NOT NULL, a RPC coalesce, a herança é da tela" — que sustentou a família de bugs da 4a: o
// dourado do §15.0 com as alíquotas em branco devolvia 19.559,90 no lugar de 26.617,30 (−26,44%).
const PARCELA_MERCADORIA: ParcelaRow = {
  id: 'p1', caso_id: 'caso-1', ordem: 0, natureza: 'revenda', descricao: 'Máquina modelo X',
  preco_hoje: '23068.05', lucro_alvo: null,
  // ICMS explícito (18% desta mercadoria) e ISS 0 EXPLÍCITO (a máquina não tem ISS); IPI/IS em branco
  // = herdam a do caso — ausência ≠ zero em todas as 4 colunas (D1).
  icms_saida_rate: 0.18, iss_saida_rate: 0, ipi_saida_rate: null, is_rate: null,
  simples_anexo: null, lc116_subitem: null, origem: 'manual', origem_ref_json: {}, observacao: null,
  created_at: '2026-09-09T00:00:00Z', updated_at: '2026-09-09T00:00:00Z',
}
const PARCELA_SERVICO: ParcelaRow = {
  ...PARCELA_MERCADORIA,
  id: 'p2', ordem: 1, natureza: 'servico', descricao: 'Instalação', preco_hoje: '3549.25',
  icms_saida_rate: 0, iss_saida_rate: '0.0500000000', simples_anexo: 'III', lc116_subitem: '14.01',
}
const CASO_MISTO: CasoRow = {
  ...CASO_PRESUMIDO,
  naturezas: ['revenda', 'servico'],
  iss_saida_rate: 0.05,
  enquadramento_misto: 'bases_separadas_lc116_ressalva',
  parcelas: [PARCELA_MERCADORIA, PARCELA_SERVICO],
}

describe('S4 — parcelas: banco → motor → DTO (§15.3/§15.4)', () => {
  it('mapearCasoParaMotor: parcelas viram Parcela[] na ordem, com as alíquotas DO ITEM', () => {
    const caso = mapearCasoParaMotor(CASO_MISTO)
    expect(caso.parcelas!.map((p) => p.natureza)).toEqual(['revenda', 'servico'])
    expect(caso.enquadramentoMisto).toBe('bases_separadas_lc116_ressalva')
    expect(caso.parcelas![0].precoHoje!.toDecimalString()).toBe('23068.05')
    expect(caso.parcelas![0].icmsSaida!.scaled).toBe(r('0.18').scaled)
    expect(caso.parcelas![1].issSaida!.scaled).toBe(r('0.05').scaled) // string do numeric também
    expect(caso.parcelas![1].simplesAnexo).toBe('III')
    expect(caso.parcelas![1].lc116Subitem).toBe('14.01')
  })
  it('cada item leva SÓ o seu tributo: ICMS 0 no serviço, ISS 0 na mercadoria (fim da bitributação)', () => {
    // É a contraprova do §15.0 na fronteira: o caso tem ICMS 18% E ISS 5% ao mesmo tempo, e nenhum dos
    // dois vaza para o item errado — a alíquota que o motor usa é a DA PARCELA (casoDaParcela), e 0
    // manda a linha ser filtrada. Sem isso o ICMS incidiria sobre a instalação (+17,56% no total).
    const caso = mapearCasoParaMotor(CASO_MISTO)
    expect(caso.icmsSaida.scaled).toBe(r('0.18').scaled) // o CASO segue com as duas
    expect(caso.issSaida!.scaled).toBe(r('0.05').scaled)
    expect(caso.parcelas![0].issSaida!.scaled).toBe(BigInt(0)) // máquina: sem ISS
    expect(caso.parcelas![1].icmsSaida!.scaled).toBe(BigInt(0)) // instalação: sem ICMS
  })
  it('caso PURO: sem parcelas o campo fica AUSENTE — é o que faz o motor NÃO decompor', () => {
    expect(mapearCasoParaMotor(CASO_PRESUMIDO).parcelas).toBeUndefined()
    expect(mapearCasoParaMotor({ ...CASO_MISTO, parcelas: [] }).parcelas).toBeUndefined()
    expect(mapearCasoParaMotor(CASO_PRESUMIDO).enquadramentoMisto).toBeUndefined()
  })
  it('mapearComponentes: natureza_destino chega ao motor (1 = direta; vazia = comum a todas)', () => {
    const [direto, comum] = mapearComponentes([
      COMP_MERCADORIA, // natureza_destino ['revenda']
      { ...COMP_MERCADORIA, id: 'c9', natureza_destino: [] },
    ])
    expect(direto.naturezaDestino).toEqual(['revenda'])
    expect(comum.naturezaDestino).toBeUndefined()
  })
  it('casoRowParaDTO: parcelas viram DTO de strings; caso puro devolve [] e enquadramento null', () => {
    const dto = casoRowParaDTO(CASO_MISTO)
    expect(dto.enquadramento_misto).toBe('bases_separadas_lc116_ressalva')
    expect(dto.parcelas).toHaveLength(2)
    expect(dto.parcelas[0]).toMatchObject({
      ordem: 0, natureza: 'revenda', preco_hoje: '23068.05', icms_saida_rate: '0.18', iss_saida_rate: '0',
    })
    expect(dto.parcelas[1].simples_anexo).toBe('III')
    expect(casoRowParaDTO(CASO_PRESUMIDO).parcelas).toEqual([])
    expect(casoRowParaDTO(CASO_PRESUMIDO).enquadramento_misto).toBeNull()
  })
})

describe('S4 — payload: as parcelas viajam DENTRO do p_caso (assinatura da RPC inalterada)', () => {
  const RAW_MISTO = {
    ...RAW_INPUT,
    naturezas: ['revenda', 'servico'],
    iss_saida: '5',
    enquadramento_misto: 'bases_separadas_lc116_ressalva',
    parcelas: [
      { ordem: 0, natureza: 'revenda', descricao: 'Máquina', preco_hoje: '23068,05', icms_saida: '18' },
      { ordem: 1, natureza: 'servico', descricao: 'Instalação', iss_saida: '5', lc116_subitem: '14.01' },
    ],
  }
  it('chaves = NOMES DAS COLUNAS; percentual humano → fração de 10 casas; branco → NULL', () => {
    const parsed = casoInputSchema.parse(RAW_MISTO)
    const { p_caso } = montarPayloadCaso(parsed, parsed.componentes)
    const parcelas = p_caso.parcelas as Array<Record<string, unknown>>
    expect(p_caso.enquadramento_misto).toBe('bases_separadas_lc116_ressalva')
    expect(parcelas[0]).toMatchObject({
      ordem: 0, natureza: 'revenda', descricao: 'Máquina',
      preco_hoje: '23068.05', icms_saida_rate: '0.1800000000', iss_saida_rate: null, // NULL = herda a do caso (D1)
    })
    expect(parcelas[1]).toMatchObject({ iss_saida_rate: '0.0500000000', lc116_subitem: '14.01', origem: 'manual' })
  })
  it('caso PURO: [] e null (desfazer a mistura devolve o caso à forma 1a/2a/3a)', () => {
    const parsed = casoInputSchema.parse(RAW_INPUT)
    const { p_caso } = montarPayloadCaso(parsed, parsed.componentes)
    expect(p_caso.parcelas).toEqual([])
    expect(p_caso.enquadramento_misto).toBeNull()
  })
})

describe('S4 — inputHashDoCaso: mudar a REPARTIÇÃO invalida o resultado (AC-406)', () => {
  const comps = [COMP_MERCADORIA, COMP_TRIBUTO]
  const base = inputHashDoCaso(CASO_MISTO, comps)
  it('hash MUDA ao mudar preço, natureza, alíquota ou anexo de uma parcela', () => {
    const trocar = (p: Partial<ParcelaRow>) =>
      inputHashDoCaso({ ...CASO_MISTO, parcelas: [{ ...PARCELA_MERCADORIA, ...p }, PARCELA_SERVICO] }, comps)
    expect(trocar({ preco_hoje: '23068.06' })).not.toBe(base)
    expect(trocar({ natureza: 'fabricacao' })).not.toBe(base)
    expect(trocar({ icms_saida_rate: 0.12 })).not.toBe(base)
    expect(trocar({ simples_anexo: 'I' })).not.toBe(base)
    expect(trocar({ lc116_subitem: '7.02' })).not.toBe(base)
    // tirar um item do orçamento é a mudança de repartição mais grosseira que existe
    expect(inputHashDoCaso({ ...CASO_MISTO, parcelas: [PARCELA_MERCADORIA] }, comps)).not.toBe(base)
  })
  it('hash MUDA ao mudar o ENQUADRAMENTO (repartir × colapsar em ICMS/ISS total muda o preço)', () => {
    expect(inputHashDoCaso({ ...CASO_MISTO, enquadramento_misto: 'iss_total' }, comps)).not.toBe(base)
    expect(inputHashDoCaso({ ...CASO_MISTO, enquadramento_misto: null }, comps)).not.toBe(base)
  })
  it('hash IGNORA proveniência/observação da parcela (molde AC-113 — não mudam número nenhum)', () => {
    const comProveniencia = inputHashDoCaso(
      {
        ...CASO_MISTO,
        parcelas: [
          { ...PARCELA_MERCADORIA, origem: 'orcamento', origem_ref_json: { proposta: '123' }, observacao: 'nota' },
          PARCELA_SERVICO,
        ],
      },
      comps,
    )
    expect(comProveniencia).toBe(base)
  })
  it('representação do numeric segue indiferente na parcela (0.18 number ≡ string)', () => {
    const outro = inputHashDoCaso(
      { ...CASO_MISTO, parcelas: [{ ...PARCELA_MERCADORIA, icms_saida_rate: '0.1800000000' }, PARCELA_SERVICO] },
      comps,
    )
    expect(outro).toBe(base)
  })
  it('caso PURO: hash sem parcelas ≡ hash com lista vazia (nada a repartir)', () => {
    expect(inputHashDoCaso({ ...CASO_PRESUMIDO, parcelas: [] }, comps)).toBe(inputHashDoCaso(CASO_PRESUMIDO, comps))
  })
})

describe('S4 — AUSÊNCIA ≠ ZERO na alíquota da parcela (D1/§15.0)', () => {
  it('NULL vira campo ausente no motor (herda do caso); 0 vira Rate zero (isento neste item)', () => {
    const caso = mapearCasoParaMotor(CASO_MISTO)
    const [mercadoria, servico] = caso.parcelas!
    expect(mercadoria.icmsSaida!.scaled).toBe(r('0.18').scaled) // alíquota PRÓPRIA do item
    expect(mercadoria.issSaida!.scaled).toBe(BigInt(0)) // isenção explícita: máquina não tem ISS
    expect(mercadoria.ipiSaida).toBeUndefined() // em branco → o motor herda a do caso
    expect(mercadoria.isRate).toBeUndefined()
    expect(servico.icmsSaida!.scaled).toBe(BigInt(0)) // instalação sem ICMS (fim da bitributação)
  })
  it('o DTO leva o NULL até a tela e o 0 como "0" — o formulário reabre com o que o usuário digitou', () => {
    const dto = casoRowParaDTO(CASO_MISTO)
    expect(dto.parcelas[0].icms_saida_rate).toBe('0.18')
    expect(dto.parcelas[0].iss_saida_rate).toBe('0')
    expect(dto.parcelas[0].ipi_saida_rate).toBeNull()
  })
  it('input_hash: herdar (NULL) e isentar (0) são entradas DIFERENTES', () => {
    const comps = [COMP_MERCADORIA, COMP_TRIBUTO]
    const base = inputHashDoCaso(CASO_MISTO, comps)
    const ipiZerado = inputHashDoCaso(
      { ...CASO_MISTO, parcelas: [{ ...PARCELA_MERCADORIA, ipi_saida_rate: 0 }, PARCELA_SERVICO] }, comps,
    )
    expect(ipiZerado).not.toBe(base)
  })
})

describe('S4 — colunasParaDTO leva a QUEBRA POR ITEM até o client (§15.7)', () => {
  const parcelaColunas = (preco: string): ResultadoColunas => {
    const base = colunaHojeSintetica()
    return {
      hoje: { ...base, preco: { ...base.preco, precoEconomico: m(preco), totalNota: m(preco) } },
      anos: [
        { ...base, lado: 'reforma', ano: 2027, preco: { ...base.preco, precoEconomico: m(preco) } },
        { lado: 'reforma', ano: 2033, erro: true, motivo: 'calculadora fora do ar' },
      ],
      avisos: [],
    }
  }
  const consolidado = colunaHojeSintetica()
  const res: ResultadoColunas = {
    hoje: consolidado,
    anos: [
      { ...consolidado, lado: 'reforma', ano: 2027 },
      { lado: 'reforma', ano: 2033, erro: true, motivo: 'calculadora fora do ar' },
    ],
    avisos: ['aviso do caso'],
    porParcela: [
      { ordem: 0, natureza: 'revenda', descricao: 'Máquina modelo X', colunas: parcelaColunas('23068.05') },
      { ordem: 1, natureza: 'servico', descricao: 'Instalação', colunas: parcelaColunas('3549.25') },
    ],
  }
  const dto = colunasParaDTO(res)

  it('cada coluna leva os itens DAQUELA coluna, identificados e com preço/tributos/lucro', () => {
    expect(dto.hoje.porParcela).toHaveLength(2)
    expect(dto.hoje.porParcela![0]).toMatchObject({ ordem: 0, natureza: 'revenda', descricao: 'Máquina modelo X' })
    expect(dto.hoje.porParcela![0].coluna.preco!.precoEconomico).toBe('23068.05')
    expect(dto.hoje.porParcela![1].coluna.preco!.precoEconomico).toBe('3549.25')
    // memória POR ITEM acessível (é o que se mostra em fiscalização)
    expect(dto.hoje.porParcela![0].coluna.preco!.memoria.length).toBeGreaterThan(0)
  })
  it('a parcela é casada pelo ANO, não pela posição (ano em erro não desalinha a quebra)', () => {
    const ano2027 = dto.anos.find((a) => a.ano === 2027)!
    expect(ano2027.porParcela!.map((p) => p.coluna.ano)).toEqual([2027, 2027])
    const ano2033 = dto.anos.find((a) => a.ano === 2033)!
    expect(ano2033).toEqual({ lado: 'reforma', ano: 2033, erro: true, motivo: 'calculadora fora do ar' })
    expect(ano2033.porParcela).toBeUndefined() // coluna indisponível não tem o que quebrar
  })
  it('caso PURO: nenhuma coluna ganha `porParcela` (a 1a/2a/3a saem byte a byte como sempre)', () => {
    const puro = colunasParaDTO({ hoje: consolidado, anos: [], avisos: [] })
    expect(puro.hoje.porParcela).toBeUndefined()
    expect(puro.hoje.preco!.precoEconomico).toBe('1891.58') // o DTO do consolidado não mudou
  })
})

describe('S4 — carregarCaso compõe as parcelas DENTRO da CasoRow', () => {
  it('lê precificacao_parcelas por caso_id (na ordem) e devolve o caso já com a repartição', async () => {
    const { db, empresa, usuario } = await bancoComEmpresa()
    try {
      const deps = criarDepsPrecificacao(db)
      const parsed = casoInputSchema.parse({
        ...RAW_INPUT, empresa_id: empresa,
        naturezas: ['revenda', 'servico'],
        iss_saida: '5',
        enquadramento_misto: 'bases_separadas_lc116_ressalva',
        parcelas: [
          { ordem: 0, natureza: 'revenda', descricao: 'Máquina', preco_hoje: '23068,05', icms_saida: '18' },
          { ordem: 1, natureza: 'servico', descricao: 'Instalação', iss_saida: '5', lc116_subitem: '14.01' },
        ],
      })
      const salvo = await deps.salvarCaso(null, parsed, parsed.componentes, usuario)
      expect(salvo).toMatchObject({ ok: true })
      const out = await deps.carregarCaso((salvo as { caso_id: string }).caso_id)
      expect(out!.caso.parcelas!.map((p) => p.natureza)).toEqual(['revenda', 'servico'])
      // é por aqui que o motor recebe a repartição: sem isso o preço sairia achatado (+17,56%, §15.0)
      const motor = mapearCasoParaMotor(out!.caso)
      expect(motor.parcelas).toHaveLength(2)
      // AUSÊNCIA ≠ ZERO atravessa o banco: o ISS em branco da máquina volta NULL (herda), não 0
      expect(out!.caso.parcelas![0].iss_saida_rate).toBeNull()
      expect(motor.parcelas![0].icmsSaida!.scaled).toBe(r('0.18').scaled)
    } finally {
      await db.fechar()
    }
  })
})

// Catálogo com DUAS famílias publicadas: comércio só tem ICMS, serviço só tem ISS. Se a run entregasse a
// mesma família p/ as duas naturezas, o teste abaixo veria o mesmo código nos dois lados.
function catalogoPorCodigo(codigos: Record<string, { linhas: Linha[] }>): Promise<DbTeste> {
  return bancoComCatalogo(`por-codigo:${JSON.stringify(codigos)}`, async (db) => {
    for (const [code, { linhas }] of Object.entries(codigos)) {
      await publicarSet(db, { code, version: 1, validFrom: '2026-01-01', validTo: null, linhas })
    }
    await publicarTabelasDosRegimes(db, { real: false })
  })
}

describe('S4 — carregarProvedores: catálogo POR NATUREZA e Simples POR ANEXO (§15.4/§15.6)', () => {
  it('caso misto: cada natureza resolve na SUA família (mercadoria → ICMS, serviço → ISS)', async () => {
    const db = await catalogoPorCodigo({
        [PRECO_TRIBUTOS_CODE_COMERCIO_PRESUMIDO]: { linhas: [{ key: 'ICMS', value_json: L_INPUT }] },
        [PRECO_TRIBUTOS_CODE_SERVICO_PRESUMIDO]: { linhas: [{ key: 'ISS', value_json: L_INPUT }] },
      })
    const deps = criarDepsPrecificacao(db, async () => ({ ibs: r('0.177'), cbs: r('0.088'), total: r('0.265') }))
    const prov = await deps.carregarProvedores(mapearCasoParaMotor(CASO_MISTO), CASO_MISTO)
    expect(prov.regrasDoAnoPorNatureza).toBeDefined()
    expect(prov.regrasDoAnoPorNatureza!('revenda')('2026-06-01').map((x) => x.codigo)).toEqual(['ICMS'])
    expect(prov.regrasDoAnoPorNatureza!('servico')('2026-06-01').map((x) => x.codigo)).toEqual(['ISS'])
    // natureza sem item no orçamento nunca foi carregada → falha ALTO, nunca a família errada
    expect(() => prov.regrasDoAnoPorNatureza!('fabricacao')).toThrow(/sem catálogo carregado/)
  })
  it('caso PURO: os provedores novos ficam undefined (1a/2a/3a seguem pelo caminho de sempre)', async () => {
    const db = await catalogo(PRECO_TRIBUTOS_CODE_COMERCIO_PRESUMIDO)
    const deps = criarDepsPrecificacao(db, async () => ({ ibs: r('0.177'), cbs: r('0.088'), total: r('0.265') }))
    const prov = await deps.carregarProvedores(mapearCasoParaMotor(CASO_PRESUMIDO), CASO_PRESUMIDO)
    expect(prov.regrasDoAnoPorNatureza).toBeUndefined()
    expect(prov.simplesPorAnexo).toBeUndefined()
    expect(prov.regrasDoAno('2026-06-01').map((x) => x.codigo).sort()).toEqual(['ICMS', 'PISCOFINS'])
  })
  it('SIMPLES misto: cada anexo tem a SUA alíquota efetiva, na MESMA faixa (RBT12 única, §1º-A)', async () => {
    const db = await catalogoPorCodigo({
        [PRECO_TRIBUTOS_CODE_COMERCIO_SIMPLES]: { linhas: [{ key: 'DAS', value_json: L_INPUT }] },
        [PRECO_TRIBUTOS_CODE_SERVICO_SIMPLES]: { linhas: [{ key: 'DAS', value_json: L_INPUT }] },
      })
    const casoRow: CasoRow = {
      ...CASO_MISTO, regime_vendedor: 'SIMPLES',
      simples_anexo: 'I', simples_rbt12: 1000000, simples_modo_reforma: 'por_fora',
    }
    const deps = criarDepsPrecificacao(db, async () => ({ ibs: r('0.177'), cbs: r('0.088'), total: r('0.265') }))
    const prov = await deps.carregarProvedores(mapearCasoParaMotor(casoRow), casoRow)
    const anexoI = prov.simplesPorAnexo!('I')
    const anexoIII = prov.simplesPorAnexo!('III')
    expect(anexoI.aliqEfetiva.scaled).toBe(prov.simples!.aliqEfetiva.scaled) // o do caso = anexo do caso
    expect(anexoIII.aliqEfetiva.scaled).not.toBe(anexoI.aliqEfetiva.scaled) // segregação por atividade
    expect(anexoIII.faixa).toBe(anexoI.faixa) // MESMA faixa: a RBT12 é uma só (é o aviso do §15.6)
  })
})

// ── §20 (fatia 6c) — 7N CHAMADAS VIRAM 7 ─────────────────────────────────────────────────────────
// Num caso MISTO o motor roda `calcularColunasPuras` por item do orçamento, e `provedoresDaParcela`
// repassa o MESMO `aliqIbsCbs` (só troca `regrasDoAno` e `simples`). Sem memória, cada item repete a
// mesma pergunta à Calculadora: mesmo ano, mesmo município, mesma classificação, mesma alíquota
// nominal — porque os quatro saem do CASO, não do item.
//
// Não é performance, é SUPERFÍCIE DE FALHA: foi essa API que derrubou o módulo em 15-set. Cada
// chamada a mais é uma exposição a mais a um serviço externo instável.
describe('§20 — dedup da Calculadora dentro de UM cálculo', () => {
  const COMPONENTES_MISTOS: Componente[] = [
    {
      descricao: 'Máquina', tipo: 'mercadoria_revenda', valorBruto: Money.fromDecimalString('10000.00'),
      tributos: {}, fornecedorRegime: 'REGULAR', regimeItem: 'normal', comIbsCbs: false,
      naturezaDestino: ['revenda'],
    },
    {
      descricao: 'Equipe de instalação', tipo: 'mao_de_obra', valorBruto: Money.fromDecimalString('2000.00'),
      tributos: {}, fornecedorRegime: 'REGULAR', regimeItem: 'normal', comIbsCbs: false,
      naturezaDestino: ['servico'],
    },
  ]

  /**
   * O caso misto pede duas famílias (comércio para a mercadoria, serviço para a instalação): a MESMA
   * família artificial é publicada nos dois códigos. É legítimo AQUI porque este bloco conta CHAMADAS
   * à Calculadora, não confere número: quem prova os valores do caso misto são os testes da 4a.
   */
  async function provComEspiao(caso = CASO_MISTO) {
    const db = await catalogo([PRECO_TRIBUTOS_CODE_COMERCIO_PRESUMIDO, PRECO_TRIBUTOS_CODE_SERVICO_PRESUMIDO])
    const anosPedidos: number[] = []
    const deps = criarDepsPrecificacao(db, async (ano) => {
      anosPedidos.push(ano)
      return { ibs: r('0.177'), cbs: r('0.088'), total: r('0.265') }
    })
    const prov = await deps.carregarProvedores(mapearCasoParaMotor(caso), caso)
    return { prov, anosPedidos, deps, db }
  }

  it('AC-801: caso misto de 2 itens pergunta CADA ano uma vez só à Calculadora', async () => {
    // O caminho REAL: `calcularColunas` decompõe em itens e roda o motor por item. Sem o dedup os anos
    // sairiam repetidos — [2027, 2028, 2027, 2028] — uma vez por item.
    const { prov, anosPedidos } = await provComEspiao()
    await calcularColunas(mapearCasoParaMotor(CASO_MISTO), COMPONENTES_MISTOS, prov)

    expect(anosPedidos).toEqual([2027, 2028])
    expect(new Set(anosPedidos).size).toBe(anosPedidos.length) // nenhuma repetição
  })

  it('AC-801: o motor PERGUNTA mais vezes do que a rede é chamada — a memória é que absorve', async () => {
    // A prova de que o ganho vem do dedup e não de o motor ter passado a pedir menos: ele continua
    // pedindo 7 anos POR ITEM (14 pedidos com 2 itens); a rede é que vê 2.
    const { prov, anosPedidos } = await provComEspiao()
    let pedidosAoProvedor = 0
    const provContado = {
      ...prov,
      aliqIbsCbs: (ano: number) => { pedidosAoProvedor += 1; return prov.aliqIbsCbs(ano) },
    }
    await calcularColunas(mapearCasoParaMotor(CASO_MISTO), COMPONENTES_MISTOS, provContado)

    expect(pedidosAoProvedor).toBe(14) // 7 anos × 2 itens
    expect(anosPedidos).toEqual([2027, 2028]) // e a rede viu 2
  })

  it('AC-803: dois pedidos SIMULTÂNEOS do mesmo ano viram UMA chamada', async () => {
    // Por isso a memória guarda a PROMESSA e não o valor: guardando o valor, o segundo pedido sairia
    // antes de o primeiro voltar e escaparia do dedup. Os 7 anos de um item rodam em Promise.all.
    const { prov, anosPedidos } = await provComEspiao()
    const [a, b] = await Promise.all([prov.aliqIbsCbs(2027), prov.aliqIbsCbs(2027)])

    expect(anosPedidos).toEqual([2027])
    expect(a).toBe(b) // a MESMA promessa resolvida, não duas respostas iguais por coincidência
  })

  it('AC-805: anos diferentes não se misturam', async () => {
    const { prov, anosPedidos } = await provComEspiao()
    await Promise.all([prov.aliqIbsCbs(2027), prov.aliqIbsCbs(2028), prov.aliqIbsCbs(2027)])
    expect(anosPedidos).toEqual([2027, 2028])
  })

  it('AC-804: ano BLOQUEADO é resolvido uma vez, e todos recebem a mesma recusa', async () => {
    // 2029+ nem chega à rede (§17.4). Sem memória, cada item repetiria o mesmo erro de negócio; com
    // ela o desfecho é determinístico — ninguém recebe "passou" por sorte de timing.
    const { prov, anosPedidos } = await provComEspiao()
    const r1 = prov.aliqIbsCbs(2030)
    const r2 = prov.aliqIbsCbs(2030)
    expect(r1).toBe(r2)
    await expect(r1).rejects.toThrow(AliquotaNaoFixadaError)
    await expect(r2).rejects.toThrow(/não foi fixada pelo Senado Federal/)
    expect(anosPedidos).toEqual([]) // nenhuma ida à rede
  })

  it('AC-806: cálculos DISTINTOS não compartilham memória — senão premissa nova não seria vista', async () => {
    // O escopo é UM cálculo, e isto é contrato. Se a memória atravessasse recálculos, um catálogo novo
    // só apareceria depois de reiniciar o servidor — premissa velha devolvendo número com cara de novo,
    // que é exatamente o defeito que este módulo existe para não cometer.
    const primeiro = await provComEspiao()
    await primeiro.prov.aliqIbsCbs(2027)
    expect(primeiro.anosPedidos).toEqual([2027])

    const segundo = await provComEspiao()
    await segundo.prov.aliqIbsCbs(2027)
    expect(segundo.anosPedidos).toEqual([2027]) // perguntou de novo, no seu próprio cálculo
  })
})

// ── §22.7 e §22.8 (6e): os DOIS defeitos que a 6d deixou na COSTURA ───────────────────────────────
// Nenhum dos dois estava no motor nem no banco — os dois estavam na TRADUÇÃO entre eles. É por isso
// que a suíte da 6d, que chama o motor direto com fixtures de `ContextoVendedor`, ficou verde com os
// dois vivos. Estes testes atravessam o mapeamento real (`mapearCasoParaMotor`) de propósito.
const PCT_CUM = { PIS: '0.65', COFINS: '3.00' } // o que a 0332 semeou; o esperado é DERIVADO daqui
const LINHAS_CUMULATIVO = [
  { key: CHAVE_PIS, value_json: { aliquotaPct: PCT_CUM.PIS, fonte: 'Lei 9.715/1998, art. 8º, I' } },
  { key: CHAVE_COFINS, value_json: { aliquotaPct: PCT_CUM.COFINS, fonte: 'Lei 9.718/1998, art. 8º' } },
]
const SOMA_CUMULATIVA = Rate.fromFractionString(
  ((Number(PCT_CUM.PIS) + Number(PCT_CUM.COFINS)) / 100).toFixed(10),
).scaled
const SOMA_REAL_LEI_9430 =
  Rate.fromFractionString(TABELA_REAL_CANONICA.parametros.pisAliquota).scaled +
  Rate.fromFractionString(TABELA_REAL_CANONICA.parametros.cofinsAliquota).scaled

const casoReal = (extra: Partial<CasoRow>): CasoRow => ({
  ...CASO_PRESUMIDO, id: 'caso-real', regime_vendedor: 'REAL',
  cliente_credita_pis_cofins: true, ...extra,
})
async function provDoCaso(row: CasoRow, code = PRECO_TRIBUTOS_CODE_COMERCIO_REAL) {
  const db = await catalogo(code, { cumulativo: true })
  const deps = criarDepsPrecificacao(db, async () => ({ ibs: r('0.177'), cbs: r('0.088'), total: r('0.265') }))
  return deps.carregarProvedores(mapearCasoParaMotor(row), row)
}

describe('§22.7 — o crédito do adquirente não é a alíquota do vendedor', () => {
  it('AC-909: REAL CUMULATIVO — a saída vira a cumulativa e o crédito do comprador SEGUE o REAL-LEI-9430', async () => {
    const prov = await provDoCaso(casoReal({ pis_cofins_regime: 'cumulativo' }))
    expect(prov.pisCofinsHoje!.scaled).toBe(SOMA_CUMULATIVA) // quem VENDE: 3,65% (art. 10)
    expect(prov.pisCofinsComprador!.scaled).toBe(SOMA_REAL_LEI_9430) // quem COMPRA: 9,25% (art. 3º §1º)
    // as duas convivem DIFERENTES no mesmo cálculo — esta linha cai se alguém voltar a compartilhar
    // a variável, que foi exatamente o defeito da 6d
    expect(prov.pisCofinsComprador!.scaled).not.toBe(prov.pisCofinsHoje!.scaled)
  })

  it('AC-910: `nao_cumulativo` e NULL — saída e crédito coincidem (a correção não mexe em quem já estava certo)', async () => {
    for (const regime of ['nao_cumulativo', null] as const) {
      const prov = await provDoCaso(casoReal({ pis_cofins_regime: regime }))
      expect(prov.pisCofinsHoje!.scaled).toBe(SOMA_REAL_LEI_9430)
      expect(prov.pisCofinsComprador!.scaled).toBe(SOMA_REAL_LEI_9430)
    }
  })

  it('AC-911: SIMPLES — o comprador credita o REAL-LEI-9430 mesmo com o vendedor sem PIS/COFINS', async () => {
    const row: CasoRow = { ...CASO_SIMPLES, cliente_credita_pis_cofins: true }
    const db = await catalogo(PRECO_TRIBUTOS_CODE_COMERCIO_SIMPLES, { cumulativo: true })
    const deps = criarDepsPrecificacao(db, async () => ({ ibs: r('0.177'), cbs: r('0.088'), total: r('0.265') }))
    const prov = await deps.carregarProvedores(mapearCasoParaMotor(row), row)
    expect(prov.pisCofinsHoje).toBeUndefined()
    expect(prov.pisCofinsComprador!.scaled).toBe(SOMA_REAL_LEI_9430)
  })
})

describe('6g — o crédito do PRÓPRIO vendedor do Real na compra e as duas chaves do caso', () => {
  const pisCofinsSeparados = {
    pis: Rate.fromFractionString(TABELA_REAL_CANONICA.parametros.pisAliquota).scaled,
    cofins: Rate.fromFractionString(TABELA_REAL_CANONICA.parametros.cofinsAliquota).scaled,
  }

  it('Real não cumulativo (e NULL, que calcula como não cumulativo): PIS e COFINS separados do REAL-LEI-9430', async () => {
    for (const regime of ['nao_cumulativo', null] as const) {
      const prov = await provDoCaso(casoReal({ pis_cofins_regime: regime }))
      expect({ pis: prov.pisCofinsCreditoVendedor!.pis.scaled, cofins: prov.pisCofinsCreditoVendedor!.cofins.scaled })
        .toEqual(pisCofinsSeparados)
    }
  })

  it('Real cumulativo, Presumido e Simples: nada injetado (não creditam PIS/COFINS na compra)', async () => {
    expect((await provDoCaso(casoReal({ pis_cofins_regime: 'cumulativo' }))).pisCofinsCreditoVendedor).toBeUndefined()
    expect((await provDoCaso(CASO_PRESUMIDO, PRECO_TRIBUTOS_CODE_COMERCIO_PRESUMIDO)).pisCofinsCreditoVendedor).toBeUndefined()
    const row: CasoRow = { ...CASO_SIMPLES }
    const db = await catalogo(PRECO_TRIBUTOS_CODE_COMERCIO_SIMPLES, { cumulativo: true })
    const deps = criarDepsPrecificacao(db, async () => ({ ibs: r('0.177'), cbs: r('0.088'), total: r('0.265') }))
    expect((await deps.carregarProvedores(mapearCasoParaMotor(row), row)).pisCofinsCreditoVendedor).toBeUndefined()
  })

  it('as chaves chegam ao motor com o padrão aplicado UMA vez: ISS ligado salvo false; ICMS-ST só com true', () => {
    const chaves = (extra: Partial<CasoRow>) => {
      const c = mapearCasoParaMotor(casoReal(extra))
      return [c.issDaCompra, c.pisCofinsSemIcmsSt]
    }
    expect(chaves({})).toEqual([true, false])
    expect(chaves({ iss_da_compra: null, pis_cofins_sem_icms_st: null })).toEqual([true, false])
    expect(chaves({ iss_da_compra: false, pis_cofins_sem_icms_st: true })).toEqual([false, true])
  })
})

describe('§22.8 — os TRÊS estados chegam inteiros ao motor', () => {
  it('AC-912/913: NULL → undefined (não `false`); nao_cumulativo → false; cumulativo → true', () => {
    const marca = (v: CasoRow['pis_cofins_regime']) =>
      mapearCasoParaMotor(casoReal({ pis_cofins_regime: v })).vendedor.pisCofinsCumulativo
    // o colapso de NULL em `false` era o defeito: apagava 'ninguém olhou' contra 'olhei e conferi'
    expect(marca(null)).toBeUndefined()
    expect(marca('nao_cumulativo')).toBe(false)
    expect(marca('cumulativo')).toBe(true)
  })

  it('AC-914: REAL + serviço com o campo em branco AVISA — pelo caminho real, não pelo motor direto', async () => {
    const COMP: Componente = {
      descricao: 'Equipe', tipo: 'mao_de_obra', valorBruto: Money.fromDecimalString('1000.00'),
      tributos: {}, fornecedorRegime: 'REGULAR', regimeItem: 'normal', comIbsCbs: false,
    }
    const servico = (regime: CasoRow['pis_cofins_regime']) =>
      casoReal({ naturezas: ['servico'], iss_saida_rate: 0.05, pis_cofins_regime: regime })

    // `anos: []` isola a coluna HOJE: o aviso é do ENQUADRAMENTO da receita, não de nenhum ano
    const emBranco = servico(null)
    const res = await calcularColunas(
      mapearCasoParaMotor(emBranco), [COMP], await provDoCaso(emBranco, PRECO_TRIBUTOS_CODE_SERVICO_REAL), [],
    )
    expect(res.avisos.join(' | ')).toContain('art. 10 da Lei 10.833')

    const conferido = servico('nao_cumulativo')
    const res2 = await calcularColunas(
      mapearCasoParaMotor(conferido), [COMP], await provDoCaso(conferido, PRECO_TRIBUTOS_CODE_SERVICO_REAL), [],
    )
    expect(res2.avisos.join(' | ')).not.toContain('art. 10 da Lei 10.833')
  })
})

// ── Ponta a ponta com o catálogo REAL (as seeds 0009-0019) ─────────────────────────────────────────
// Novo no port: no sistema de origem este caminho só era exercido em produção (o fake não tinha catálogo de
// verdade). Aqui: salvar → carregar → provedores → motor → registrar, contra o banco de teste com TODAS
// as migrations. A Calculadora segue injetada (nunca rede); o resto é o código de produção.
describe('ponta a ponta — catálogo REAL das seeds', () => {
  it('caso PRESUMIDO de comércio: calcula HOJE, consulta só 2027-28, bloqueia 2029+ e registra o snapshot', async () => {
    const { db, empresa, usuario } = await bancoComEmpresa()
    try {
      const anosNaRede: number[] = []
      const deps = criarDepsPrecificacao(db, async (ano) => {
        anosNaRede.push(ano)
        return { ibs: r('0.001'), cbs: r('0.009'), total: r('0.01') }
      })
      const parsed = casoInputSchema.parse({ ...RAW_INPUT, empresa_id: empresa })
      const { caso_id } = (await deps.salvarCaso(null, parsed, parsed.componentes, usuario)) as { caso_id: string }

      const carregado = (await deps.carregarCaso(caso_id))!
      const casoMotor = mapearCasoParaMotor(carregado.caso)
      const prov = await deps.carregarProvedores(casoMotor, carregado.caso)
      // PIS/COFINS de hoje = fonte ÚNICA (o set PRESUMIDO publicado de maior versão), nunca constante
      expect(prov.pisCofinsHoje).toBeDefined()
      const res = await calcularColunas(casoMotor, mapearComponentes(carregado.componentes), prov)
      const dto = colunasParaDTO(res)

      expect(dto.hoje.erro).toBeFalsy()
      expect(dto.hoje.preco).toBeDefined()
      // só os anos com alíquota nominal publicada (seed 0018: 2027 e 2028) vão à rede (§17.4), uma vez cada (§20)
      expect([...anosNaRede].sort()).toEqual([2027, 2028])
      expect(new Set(anosNaRede).size).toBe(anosNaRede.length)
      expect(anosNaRede.some((a) => a >= 2029)).toBe(false)
      expect(dto.anos.filter((a) => (a.ano ?? 0) >= 2029).every((a) => a.erro)).toBe(true)

      const hash = inputHashDoCaso(carregado.caso, carregado.componentes)
      const reg = await deps.registrarResultado(caso_id, hash, 'teste', [dto.hoje, ...dto.anos], dto.avisos, usuario)
      expect(reg).toMatchObject({ ok: true })
      const { rows } = await db.query<{ status: string; input_hash: string }>(
        'select status, input_hash from precificacao.precificacao_casos where id = $1', [caso_id],
      )
      expect(rows[0]).toEqual({ status: 'calculado', input_hash: hash })
      // e o snapshot lido de volta é o mesmo que foi gravado (append-only; a tela lê o último)
      const snap = await db.query<ResultadoRow>(
        `select id, caso_id, input_hash, engine_version, colunas_json, avisos_json, calculated_by, calculated_at
           from precificacao.precificacao_resultados where caso_id = $1`, [caso_id],
      )
      expect(snap.rows).toHaveLength(1)
      const lido = resultadoRowParaDTO(snap.rows[0])!
      expect(lido.inputHash).toBe(hash)
      expect(lido.hoje).toEqual(dto.hoje)
    } finally {
      await db.fechar()
    }
  })
})
