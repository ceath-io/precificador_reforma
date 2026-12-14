// Fiação motor ↔ banco da rota /precificacao (spec v2 §8 — fatia 1a, comércio).
// SEM 'server-only' e com o banco por PARÂMETRO (contrato Db: `pg` em produção, PGlite nos testes)
// para ser testável contra um Postgres de verdade. Este arquivo NÃO calcula nada tributário: converte linhas do banco
// (numeric/jsonb) em tipos do motor (Money/Rate — nunca float, ADR-PT-006), monta os PROVEDORES que o
// orquestrador de colunas consome (catálogo por vigência, PIS/COFINS do parameter_set do regime = fonte
// ÚNICA, Simples da repartição da faixa, IBS/CBS INJETADO — a action passa a Calculadora oficial; aqui
// nenhuma alíquota de produção é hard-coded, REQ-010) e fala com as 3 RPCs public.* da 0322.
// Convenções da fronteira: percentuais humanos ('5' = 5%) → Rate via parseValorBrl→percentParaRate;
// tudo que vai à RPC é STRING decimal (chaves = NOMES DAS COLUNAS); DTO de saída só com strings.
import type { Db } from '@/lib/db/tipos'
import { Money, Rate, RATE_SCALE } from '@/lib/fiscal/motor/money'
import { canonicalInputHash } from '@/lib/fiscal/motor/input-hash'
import { parseValorBrl } from '@/lib/fiscal/motor/parse-valor-brl'
import { resolverRegrasTributo, type SetCatalogo } from '@/lib/fiscal/motor/preco-catalogo'
import { novoCompensavel } from '@/lib/fiscal/motor/reforma-transicao'
import { aliquotasSimplesPrecificacao } from '@/lib/fiscal/motor/preco-operacao/simples'
import { ehColunaErro } from '@/lib/fiscal/motor/preco-operacao/tipos'
import type {
  AliquotasIbsCbs, CasoPrecificacao, ColunaAno, ColunaResultado, Componente, Natureza, Parcela,
  ProvedoresColunas, RegimeSaida, RegimeVendedor, ResultadoColunas, TributosDestacados,
} from '@/lib/fiscal/motor/preco-operacao/tipos'
import type { PassoMemoria, ComponenteTributo } from '@/lib/fiscal/motor/preco-engine'
import { carregarSetsPreco, codigoCatalogoComercio, codigoCatalogoIndustria, codigoCatalogoServico } from '@/lib/fiscal/fontes/preco-catalogo'
import {
  AliquotaNaoFixadaError, CODE_ALIQUOTAS_NOMINAIS, resolverAliquotasNominais,
} from '@/lib/fiscal/motor/aliquotas-nominais'
import {
  CODE_PISCOFINS_CUMULATIVO, resolverPisCofinsCumulativo,
} from '@/lib/fiscal/motor/piscofins-cumulativo'
import { DATA_HOJE_CATALOGO } from '@/lib/fiscal/motor/preco-operacao/colunas'
import { ANO_ALIQUOTAS_NOMINAIS, type AliquotasNominaisRTC } from '@/lib/fiscal/motor/reforma-rtc'
import { dataFatoGerador } from '@/lib/fiscal/motor/reforma-projecao'
import { carregarTabelaPresumido, carregarTabelaReal, carregarTabelaSimples } from '@/lib/fiscal/fontes/tabelas-regime'
import type {
  CasoDTO, CasoRow, ColunaDTO, ComponenteDTO, ComponenteRow, NumericDb, ParcelaColunaDTO, ParcelaDTO,
  ParcelaRow, PassoMemoriaDTO, ResultadoDTO, ResultadoRow, TributoPrecoDTO,
} from './types'
import type { CasoInput, ComponenteInput, ParcelaInput } from './validation'

const RATE_UNIT = BigInt(10) ** RATE_SCALE
const RATE_UNIT_NUM = Number(RATE_UNIT)

// Defaults da Calculadora ("tributação integral"; município da instalação). São INSUMOS DE CONSULTA
// (classificação), não alíquota — a alíquota vem sempre da Calculadora oficial.
const CCLASSTRIB_PADRAO = '000001'
const CST_PADRAO = '000'
// No sistema de origem o município padrão era FIXO (4204202, Chapecó/SC). Aqui é da INSTALAÇÃO
// (.env), porque cada escritório tem a sua cidade; o fallback preserva o comportamento herdado. Desde o
// port o caso também nasce com o código IBGE do cadastro da empresa, então o padrão só vale para caso
// sem município — e o documento imprime que ele foi ASSUMIDO (§16.7).
const MUNICIPIO_PADRAO = /^\d{7}$/.test(process.env.MUNICIPIO_PADRAO_IBGE ?? '')
  ? (process.env.MUNICIPIO_PADRAO_IBGE as string)
  : '4204202'
/** Único de-para município→nome, e existe só para o DEFAULT: não há tabela IBGE no banco. Município
 *  informado é impresso como código. */
export const MUNICIPIO_PADRAO_LABEL =
  MUNICIPIO_PADRAO === '4204202' ? 'Chapecó/SC' : (process.env.MUNICIPIO_PADRAO_NOME?.trim() || `IBGE ${MUNICIPIO_PADRAO}`)
/** Para a TELA (o editor é client: recebe por prop, nunca lê o .env). */
export const MUNICIPIO_PADRAO_PREMISSA = { ibge: MUNICIPIO_PADRAO, rotulo: MUNICIPIO_PADRAO_LABEL }

/** Uma premissa de consulta: o valor EFETIVAMENTE usado no cálculo e se ele foi assumido pelo sistema. */
export interface PremissaEfetiva {
  valor: string
  /** true = o caso não informou e o sistema aplicou o padrão */
  assumido: boolean
}
export interface PremissasEfetivas {
  municipioIbge: PremissaEfetiva
  cClassTrib: PremissaEfetiva
  cstIbsCbs: PremissaEfetiva
}

/**
 * As premissas de consulta da Calculadora, RESOLVIDAS — 5a (§16.7).
 *
 * Existe para que o exportador nunca reimplemente o `??`: o documento tem de imprimir o que o cálculo
 * de fato usou, não "não informado". Os 2 casos de produção têm os três campos NULL, ou seja hoje 100%
 * dos documentos sairiam sobre premissa silenciosa — e `cClassTrib` é o SELETOR DE BENEFÍCIO da API,
 * que muda o número. Premissa que o cliente não vê é premissa que ele não pode contestar.
 */
export function premissasEfetivas(
  caso: Pick<CasoRow, 'municipio_ibge' | 'cclasstrib' | 'cst_ibscbs'>,
): PremissasEfetivas {
  const resolver = (bruto: string | null | undefined, padrao: string): PremissaEfetiva => {
    const v = (bruto ?? '').trim()
    return v ? { valor: v, assumido: false } : { valor: padrao, assumido: true }
  }
  return {
    municipioIbge: resolver(caso.municipio_ibge, MUNICIPIO_PADRAO),
    cClassTrib: resolver(caso.cclasstrib, CCLASSTRIB_PADRAO),
    cstIbsCbs: resolver(caso.cst_ibscbs, CST_PADRAO),
  }
}

// ── Conversores numeric(18,x) do PostgREST → Money/Rate (number OU string; nunca float no cálculo) ─
function moneyDeNumeric(v: NumericDb): Money {
  // number → toFixed(2) evita notação científica; numeric(18,2) tem no máximo 2 casas (sem perda)
  return Money.fromDecimalString(typeof v === 'number' ? v.toFixed(2) : v)
}
function rateDeNumeric(v: NumericDb): Rate {
  // number → toFixed(10) evita '1e-7' (Rate.fromFractionString rejeita notação científica)
  return Rate.fromFractionString(typeof v === 'number' ? v.toFixed(10) : v)
}
/** 6h: numeric opcional → Rate; NULL/ausente vira AUSENTE (nunca 0 — ausência ≠ zero). */
function rateOpcional(v: NumericDb | null | undefined): Rate | undefined {
  return v == null ? undefined : rateDeNumeric(v)
}

const REGIMES_DA_SAIDA: readonly RegimeSaida[] = ['normal', 'st', 'monofasico', 'isento']
/** 6h (D-6h-1): o regime da venda da linha do banco. NULL/ausente = AUSENTE (o comportamento da 6g no caso;
 *  "herda do caso" no item). Valor fora do enum falha ALTO — calcular com um regime inventado seria pior. */
function regimeDaSaidaDe(v: string | null | undefined, onde: string): RegimeSaida | undefined {
  if (v == null) return undefined
  if (!(REGIMES_DA_SAIDA as readonly string[]).includes(v)) {
    throw new Error(`${onde}: regime_da_saida "${v}" desconhecido (normal | st | monofasico | isento)`)
  }
  return v as RegimeSaida
}

// ── Fronteira humana (strings pt-BR) → Money/Rate → strings decimais p/ a RPC ────────────────────
/** '5' ou '2,5' (percentual humano) → Rate (fração). Lança ValorInvalido em lixo. */
export function percentParaRate(bruto: string): Rate {
  return Rate.fromFractionString((parseValorBrl(bruto) / 100).toFixed(10))
}

/** Rate → string decimal de fração com 10 casas ('0.0500000000') — forma que a RPC ::numeric aceita. */
export function fracaoString(rate: Rate): string {
  const inteiro = rate.scaled / RATE_UNIT
  const frac = (rate.scaled % RATE_UNIT).toString().padStart(10, '0')
  return `${inteiro}.${frac}`
}

/** '1000,50' (dinheiro humano) → '1000.50' (string decimal canônica). Lança ValorInvalido em lixo. */
export function valorString(bruto: string): string {
  return Money.fromNumberUnsafe(parseValorBrl(bruto)).toDecimalString()
}

// ── Row → motor ───────────────────────────────────────────────────────────────────────────────────
/** Caso do banco → CasoPrecificacao do motor. Regime SIMPLES exige anexo/RBT12/modo (falha ALTO). */
export function mapearCasoParaMotor(row: CasoRow): CasoPrecificacao {
  let simples: CasoPrecificacao['vendedor']['simples']
  if (row.regime_vendedor === 'SIMPLES') {
    if (!row.simples_anexo || row.simples_rbt12 == null || !row.simples_modo_reforma) {
      throw new Error(`caso ${row.id}: regime SIMPLES sem anexo/RBT12/modo — dados inconsistentes`)
    }
    simples = {
      anexo: row.simples_anexo,
      rbt12: moneyDeNumeric(row.simples_rbt12),
      modoReforma: row.simples_modo_reforma,
    }
  }
  // §22 (DP-S3) + §22.8: os TRÊS estados atravessam INTEIROS até o motor, porque é ele que decide o
  // aviso (`colunas.ts`, AVISO_REAL_SERVICO_CUMULATIVO, que testa `=== undefined`).
  //   NULL             → `undefined` = ninguém olhou   → calcula como não-cumulativo E AVISA
  //   'nao_cumulativo' → `false`     = olhei, conferi  → calcula igual, SEM aviso
  //   'cumulativo'     → `true`      = art. 10         → alíquota do catálogo e crédito zero
  // Colapsar NULL em `false` aqui apaga a única diferença entre os dois primeiros — que é a razão de
  // o campo existir (§22.5) — e deixa o aviso inalcançável pela tela.
  const enquadramentoPisCofins = row.pis_cofins_regime ?? undefined
  return {
    vendedor: {
      regime: row.regime_vendedor,
      simples,
      pisCofinsCumulativo:
        enquadramentoPisCofins === undefined ? undefined : enquadramentoPisCofins === 'cumulativo',
    },
    naturezas: row.naturezas,
    matriz: {
      comissao: rateDeNumeric(row.comissao_rate),
      taxaFinanceira: rateDeNumeric(row.taxa_financeira_rate),
      rateioFixas: rateDeNumeric(row.rateio_fixas_rate),
      margemAlvo: rateDeNumeric(row.margem_alvo_rate),
    },
    objetivo: row.objetivo,
    precoHoje: row.preco_hoje == null ? undefined : moneyDeNumeric(row.preco_hoje),
    lucroAlvo: row.lucro_alvo == null ? undefined : moneyDeNumeric(row.lucro_alvo),
    cliente: {
      tipo: row.cliente_tipo,
      regime: row.cliente_regime,
      creditaPisCofins: row.cliente_credita_pis_cofins,
    },
    icmsSaida: rateDeNumeric(row.icms_saida_rate),
    // S2 (§13.3): saída do industrial — IPI por fora (HOJE/2026) e IS (2027+); 0 = linha filtrada no motor
    ipiSaida: rateDeNumeric(row.ipi_saida_rate),
    isRate: rateDeNumeric(row.is_rate),
    // S3 (§14.3): ISS INCLUDED da saída do prestador (rampa 2029-32 é do catálogo); 0 = linha filtrada
    issSaida: rateDeNumeric(row.iss_saida_rate),
    repasseFornecedorFrac: rateDeNumeric(row.repasse_fornecedor_frac),
    // 6i (D-6i-4): `credito_comprador_frac` NÃO vai mais ao motor. Era a fração única, digitada e com padrão de 100%,
    // da alíquota cheia; o crédito do Simples por dentro agora é o IBS/CBS que está no DAS (LC 214 art. 47 §9º II) — o
    // do fornecedor, pela linha, e o da própria empresa, pelo anexo e pela RBT12 do caso.
    // S4 (§15.3/§15.4): as LINHAS DE RECEITA e o enquadramento. Lista vazia vira AUSENTE de propósito —
    // é o que faz o caso puro seguir byte a byte pelo caminho da 1a/2a/3a (o motor só decompõe quando
    // há parcelas). O enquadramento viaja junto porque é ele que decide repartir × colapsar (§15.2).
    parcelas: row.parcelas && row.parcelas.length > 0 ? mapearParcelas(row.parcelas) : undefined,
    enquadramentoMisto: row.enquadramento_misto ?? undefined,
    anosRef: row.anos_ref,
    // 6g: as duas chaves atravessam com o padrão aplicado AQUI, uma vez só — ISS da compra ligado salvo
    // `false` explícito; ICMS-ST fora da base só com `true` explícito (NULL = coluna antes da migração)
    issDaCompra: row.iss_da_compra !== false,
    pisCofinsSemIcmsSt: row.pis_cofins_sem_icms_st === true,
    // 6h (D-6h-1): o regime da VENDA e os seus parâmetros. NULL vira AUSENTE, e ausente é o comportamento da 6g
    // (o prevalente das compras decide a saída) — o padrão NÃO é aplicado aqui: 'normal' explícito e ausente
    // calculam diferente numa revenda cujas compras são ST, e o motor precisa saber qual dos dois veio.
    regimeDaSaida: regimeDaSaidaDe(row.regime_da_saida, `caso ${row.id}`),
    mvaSt: rateOpcional(row.mva_st_rate),
    icmsInternoDestino: rateOpcional(row.icms_interno_destino_rate),
    pisMonofasico: rateOpcional(row.pis_monofasico_rate),
    cofinsMonofasico: rateOpcional(row.cofins_monofasico_rate),
  }
}

/**
 * Parcelas do banco → Parcela[] do motor (na ordem em que vieram — a query ordena por `ordem`).
 * AUSÊNCIA ≠ ZERO (D1): coluna NULL vira campo AUSENTE, e é o motor (`casoDaParcela`) que faz
 * `parcela.X ?? caso.X` — a herança está documentada lá, então é lá que ela acontece, uma vez só.
 * Alíquota 0 gravada é decisão do usuário (isento neste item) e chega como Rate zero = linha filtrada.
 * Coalescer aqui para zero é o bug que devolvia 19.559,90 no lugar de 26.617,30 (§15.0): o item com o
 * campo em branco era precificado a 0% em silêncio.
 */
export function mapearParcelas(rows: ParcelaRow[]): Parcela[] {
  const rate = (v: NumericDb | null) => (v == null ? undefined : rateDeNumeric(v))
  return rows.map((r) => ({
    ordem: r.ordem,
    natureza: r.natureza,
    descricao: r.descricao,
    precoHoje: r.preco_hoje == null ? undefined : moneyDeNumeric(r.preco_hoje),
    lucroAlvo: r.lucro_alvo == null ? undefined : moneyDeNumeric(r.lucro_alvo),
    icmsSaida: rate(r.icms_saida_rate),
    issSaida: rate(r.iss_saida_rate),
    ipiSaida: rate(r.ipi_saida_rate),
    isRate: rate(r.is_rate),
    // anexo NULL = anexo do caso — essa herança quem faz é o motor (casoDaParcela)
    simplesAnexo: r.simples_anexo ?? undefined,
    lc116Subitem: r.lc116_subitem ?? undefined,
    // 6h (D-6h-1): NULL = herda do caso, campo a campo — a herança também mora no motor (casoDaParcela)
    regimeDaSaida: regimeDaSaidaDe(r.regime_da_saida, `item ${r.ordem} do orçamento`),
    mvaSt: rateOpcional(r.mva_st_rate),
    icmsInternoDestino: rateOpcional(r.icms_interno_destino_rate),
    pisMonofasico: rateOpcional(r.pis_monofasico_rate),
    cofinsMonofasico: rateOpcional(r.cofins_monofasico_rate),
  }))
}

const CHAVES_TRIBUTOS = ['icms', 'icms_st', 'pis', 'cofins', 'ipi'] as const
type ChaveTributo = (typeof CHAVES_TRIBUTOS)[number]
const CAMPO_TRIBUTO: Record<ChaveTributo, keyof TributosDestacados> = {
  icms: 'icms', icms_st: 'icmsSt', pis: 'pis', cofins: 'cofins', ipi: 'ipi',
}

/** 6g: o que o MOTOR lê do tributos_json — os do formulário desta origem + o ISS da compra (gravado pelo hub). */
const CHAVES_TRIBUTOS_LIDAS = [...CHAVES_TRIBUTOS, 'iss'] as const
const CAMPO_TRIBUTO_LIDO: Record<(typeof CHAVES_TRIBUTOS_LIDAS)[number], keyof TributosDestacados> = {
  ...CAMPO_TRIBUTO, iss: 'iss',
}

/** tributos_json {icms, icms_st, pis, cofins, ipi, iss} (strings decimais; ausente ≠ zero) → TributosDestacados. */
function tributosDeJson(v: unknown): TributosDestacados {
  const out: TributosDestacados = {}
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return out
  const o = v as Record<string, unknown>
  for (const chave of CHAVES_TRIBUTOS_LIDAS) {
    const bruto = o[chave]
    if (typeof bruto === 'string' && bruto.trim() !== '') out[CAMPO_TRIBUTO_LIDO[chave]] = Money.fromDecimalString(bruto)
    else if (typeof bruto === 'number') out[CAMPO_TRIBUTO_LIDO[chave]] = moneyDeNumeric(bruto)
  }
  return out
}

/** origem_ref_json cru do jsonb → objeto do DTO. Passthrough OPACO (proveniência — nunca parsear
 *  valores daqui). Forma não-objeto (null/array/primitivo) vira {} = sem snapshot JÁ na borda: a RPC
 *  0322 coage o mesmo caso para '{}' em silêncio, então normalizar aqui mantém DTO ≡ banco. */
function origemRefDeJson(v: unknown): Record<string, unknown> {
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return {}
  return v as Record<string, unknown>
}

/** 6i (D-6i-2): o anexo e a RBT12 do fornecedor — só fazem sentido na compra do Simples por dentro (nas outras, são
 *  resto de edição e ficam de fora). Um sem o outro não calcula nada: falha ALTO em vez de virar crédito zero mudo. */
function fornecedorSimplesDe(r: ComponenteRow): Componente['fornecedorSimples'] {
  if (r.fornecedor_regime !== 'SIMPLES_POR_DENTRO') return undefined
  const anexo = r.fornecedor_simples_anexo ?? null
  const rbt12 = r.fornecedor_simples_rbt12 ?? null
  if (anexo === null && rbt12 === null) return undefined
  if (anexo === null || rbt12 === null) {
    throw new Error(`"${r.descricao}": o fornecedor do Simples por dentro precisa do anexo E do faturamento de 12 meses — dados inconsistentes`)
  }
  return { anexo, rbt12: moneyDeNumeric(rbt12) }
}

/** Componentes do banco → Componente[] do motor (na ordem em que vieram — a query ordena por `ordem`). */
export function mapearComponentes(rows: ComponenteRow[]): Componente[] {
  return rows.map((r) => ({
    id: r.id,
    descricao: r.descricao,
    tipo: r.tipo,
    quantidade: r.quantidade == null ? undefined : String(r.quantidade),
    valorBruto: moneyDeNumeric(r.valor_bruto),
    tributos: tributosDeJson(r.tributos_json),
    fornecedorRegime: r.fornecedor_regime,
    fornecedorSimples: fornecedorSimplesDe(r),
    regimeItem: r.regime_item,
    comIbsCbs: r.com_ibscbs,
    // S4 (§15.3): a natureza-destino existe na 0322 desde a 1a e NUNCA chegava ao motor — é aqui que
    // ela morria. É a chave de partição do custo no misto (1 = apropriação direta, Lei 10.833 art. 3º
    // §8º I; ≥2 = comum, rateado). Vazia → AUSENTE = comum a todas (default seguro: nunca atribui o
    // custo a uma parcela só). No caso puro o motor ignora — a 1a/2a/3a seguem idênticas.
    naturezaDestino: r.natureza_destino && r.natureza_destino.length > 0 ? r.natureza_destino : undefined,
    aliquotaNoPreco: r.aliquota_rate == null ? undefined : rateDeNumeric(r.aliquota_rate),
    creditavelHojeOverride: r.creditavel_hoje_override,
    creditavelReformaOverride: r.creditavel_reforma_override,
    // 6h (D-6h-2): o crédito por tributo e a redução de IBS/CBS da compra. NULL vira AUSENTE = automático (o
    // override e, sem ele, a matriz da 6g); 0 é decisão ("não credita" / "alíquota cheia") e atravessa como 0.
    creditoIcmsFrac: rateOpcional(r.credito_icms_frac),
    creditoPisCofinsFrac: rateOpcional(r.credito_pis_cofins_frac),
    creditoIbsCbsFrac: rateOpcional(r.credito_ibscbs_frac),
    reducaoIbsCbsFrac: rateOpcional(r.reducao_ibscbs_frac),
  }))
}

// ── Row → DTO (strings p/ o client; usados pelas queries) ─────────────────────────────────────────
/** Fração numeric → string decimal enxuta ('0.05', '1') — display/round-trip do formulário. */
function fracaoDisplay(v: NumericDb): string {
  return fracaoString(rateDeNumeric(v)).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '')
}
/** Parcela → DTO. NULL segue NULL até a tela: é o "em branco = usa a do caso" que o usuário digitou —
 *  transformá-lo em '0' aqui reapareceria no formulário como isenção que ninguém pediu. */
export function parcelaRowParaDTO(row: ParcelaRow): ParcelaDTO {
  const fracao = (v: NumericDb | null) => (v == null ? null : fracaoDisplay(v))
  return {
    id: row.id,
    ordem: row.ordem,
    natureza: row.natureza,
    descricao: row.descricao,
    preco_hoje: row.preco_hoje == null ? null : moneyDeNumeric(row.preco_hoje).toDecimalString(),
    lucro_alvo: row.lucro_alvo == null ? null : moneyDeNumeric(row.lucro_alvo).toDecimalString(),
    icms_saida_rate: fracao(row.icms_saida_rate),
    iss_saida_rate: fracao(row.iss_saida_rate),
    ipi_saida_rate: fracao(row.ipi_saida_rate),
    is_rate: fracao(row.is_rate),
    simples_anexo: row.simples_anexo,
    lc116_subitem: row.lc116_subitem,
    origem: row.origem,
    origem_ref_json: origemRefDeJson(row.origem_ref_json),
    observacao: row.observacao,
  }
}

export function casoRowParaDTO(row: CasoRow): CasoDTO {
  return {
    id: row.id,
    empresa_id: row.empresa_id,
    regime_vendedor: row.regime_vendedor,
    simples_anexo: row.simples_anexo,
    simples_rbt12: row.simples_rbt12 == null ? null : moneyDeNumeric(row.simples_rbt12).toDecimalString(),
    simples_modo_reforma: row.simples_modo_reforma,
    nome: row.nome,
    descricao: row.descricao,
    unidade: row.unidade,
    naturezas: row.naturezas,
    ncm: row.ncm,
    nbs: row.nbs,
    cclasstrib: row.cclasstrib,
    cst_ibscbs: row.cst_ibscbs,
    municipio_ibge: row.municipio_ibge,
    comissao_rate: fracaoDisplay(row.comissao_rate),
    taxa_financeira_rate: fracaoDisplay(row.taxa_financeira_rate),
    rateio_fixas_rate: fracaoDisplay(row.rateio_fixas_rate),
    margem_alvo_rate: fracaoDisplay(row.margem_alvo_rate),
    objetivo: row.objetivo,
    preco_hoje: row.preco_hoje == null ? null : moneyDeNumeric(row.preco_hoje).toDecimalString(),
    lucro_alvo: row.lucro_alvo == null ? null : moneyDeNumeric(row.lucro_alvo).toDecimalString(),
    cliente_tipo: row.cliente_tipo,
    cliente_regime: row.cliente_regime,
    cliente_credita_pis_cofins: row.cliente_credita_pis_cofins,
    cliente_uf: row.cliente_uf,
    icms_saida_rate: fracaoDisplay(row.icms_saida_rate),
    ipi_saida_rate: fracaoDisplay(row.ipi_saida_rate),
    is_rate: fracaoDisplay(row.is_rate),
    iss_saida_rate: fracaoDisplay(row.iss_saida_rate),
    credito_comprador_frac: fracaoDisplay(row.credito_comprador_frac),
    repasse_fornecedor_frac: fracaoDisplay(row.repasse_fornecedor_frac),
    anos_ref: row.anos_ref,
    // S4: a repartição vai inteira p/ a tela (é dado do orçamento, não derivação) — [] no caso puro
    enquadramento_misto: row.enquadramento_misto ?? null,
    // §22 (DP-S3): o valor CRU dos três estados vai para a tela — ela precisa distinguir
    // 'não informado' de 'nao_cumulativo' para saber se ainda cobra a resposta.
    pis_cofins_regime: row.pis_cofins_regime ?? null,
    parcelas: (row.parcelas ?? []).map(parcelaRowParaDTO),
    status: row.status,
    input_hash: row.input_hash,
    engine_version: row.engine_version,
    created_at: row.created_at,
    updated_at: row.updated_at,
  }
}

export function componenteRowParaDTO(row: ComponenteRow): ComponenteDTO {
  const trib = tributosDeJson(row.tributos_json)
  return {
    id: row.id,
    ordem: row.ordem,
    descricao: row.descricao,
    tipo: row.tipo,
    natureza_destino: row.natureza_destino,
    origem: row.origem,
    operacao_fiscal_id: row.operacao_fiscal_id,
    origem_ref_json: origemRefDeJson(row.origem_ref_json),
    fornecedor_regime: row.fornecedor_regime,
    regime_item: row.regime_item,
    quantidade: row.quantidade == null ? null : String(row.quantidade),
    valor_bruto: moneyDeNumeric(row.valor_bruto).toDecimalString(),
    aliquota_rate: row.aliquota_rate == null ? null : fracaoDisplay(row.aliquota_rate),
    tributos: {
      icms: trib.icms?.toDecimalString() ?? null,
      icms_st: trib.icmsSt?.toDecimalString() ?? null,
      pis: trib.pis?.toDecimalString() ?? null,
      cofins: trib.cofins?.toDecimalString() ?? null,
      ipi: trib.ipi?.toDecimalString() ?? null,
    },
    com_ibscbs: row.com_ibscbs,
    creditavel_hoje_override: row.creditavel_hoje_override,
    creditavel_reforma_override: row.creditavel_reforma_override,
    observacao: row.observacao,
  }
}

// ── input_hash (NFR-002) ──────────────────────────────────────────────────────────────────────────
/** Fração normalizada p/ hash: mesma grandeza em number/string do banco → MESMA string (scaled). */
function fracaoHash(v: NumericDb | null | undefined): string | null {
  return v == null ? null : rateDeNumeric(v).scaled.toString()
}
function dinheiroHash(v: NumericDb | null | undefined): string | null {
  return v == null ? null : moneyDeNumeric(v).toDecimalString()
}

/**
 * Hash canônico do INPUT do cálculo (caso + componentes) — só campos que afetam o cálculo/resultado
 * (fora: status, input_hash, engine_version, created/updated e metadados como nome/NCM/NBS).
 * PROVENIÊNCIA (origem, operacao_fiscal_id, origem_ref_json) fica FORA por decisão (AC-113): não muda
 * o resultado — se entrasse, re-vincular a MESMA compra marcaria o resultado como desatualizado à toa.
 * Por isso os registros são ALLOWLIST campo a campo (nunca espalhar a Row/payload inteira aqui).
 * Valores normalizados a string via Money/Rate: '0.05' (number) e '0.0500000000' (string) hasheiam IGUAL.
 */
export function inputHashDoCaso(caso: CasoRow, componentes: ComponenteRow[]): string {
  const registroCaso: Record<string, unknown> = {
    registro: 'caso',
    regime_vendedor: caso.regime_vendedor,
    simples_anexo: caso.simples_anexo,
    simples_rbt12: dinheiroHash(caso.simples_rbt12),
    simples_modo_reforma: caso.simples_modo_reforma,
    naturezas: caso.naturezas,
    cclasstrib: caso.cclasstrib,
    cst_ibscbs: caso.cst_ibscbs,
    municipio_ibge: caso.municipio_ibge,
    comissao_rate: fracaoHash(caso.comissao_rate),
    taxa_financeira_rate: fracaoHash(caso.taxa_financeira_rate),
    rateio_fixas_rate: fracaoHash(caso.rateio_fixas_rate),
    margem_alvo_rate: fracaoHash(caso.margem_alvo_rate),
    objetivo: caso.objetivo,
    preco_hoje: dinheiroHash(caso.preco_hoje),
    lucro_alvo: dinheiroHash(caso.lucro_alvo),
    cliente_tipo: caso.cliente_tipo,
    cliente_regime: caso.cliente_regime,
    cliente_credita_pis_cofins: String(caso.cliente_credita_pis_cofins),
    cliente_uf: caso.cliente_uf,
    icms_saida_rate: fracaoHash(caso.icms_saida_rate),
    // S2/AC-208: os 2 campos novos ENTRAM — mudar IPI de saída ou IS TEM que invalidar o resultado.
    // Efeito colateral aceito: o hash muda p/ TODOS os casos (v2a ≠ v1a por definição) — o bump do
    // engine p/ 'preco-operacao-2a' já invalida os snapshots 1a de qualquer forma.
    ipi_saida_rate: fracaoHash(caso.ipi_saida_rate),
    is_rate: fracaoHash(caso.is_rate),
    // S3/AC-307: mesma decisão — mudar o ISS de saída TEM que invalidar o resultado (bump 3a cobre o resto).
    iss_saida_rate: fracaoHash(caso.iss_saida_rate),
    credito_comprador_frac: fracaoHash(caso.credito_comprador_frac),
    repasse_fornecedor_frac: fracaoHash(caso.repasse_fornecedor_frac),
    // S4/AC-406: o ENQUADRAMENTO decide se a operação tem duas bases ou uma (repartir × colapsar em
    // ICMS/ISS total) — muda o preço, logo invalida o resultado. Mesma decisão da S2/S3: o campo entra
    // para TODOS os casos (o hash v4a ≠ v3a por definição; o bump do engine já invalida os snapshots).
    enquadramento_misto: caso.enquadramento_misto ?? null,
    // 6d/AC-907: o ENQUADRAMENTO do PIS/COFINS muda a alíquota de saída E o crédito da entrada —
    // logo muda o preço e TEM de invalidar o resultado. Mesma decisão (e mesmo efeito colateral)
    // da S2/S3/S4: o hash muda para TODOS os casos, e o bump do motor já os invalidaria.
    pis_cofins_regime: caso.pis_cofins_regime ?? null,
    anos_ref: caso.anos_ref.map((a) => String(a)),
    // 6h (D-6h-1): o regime da venda e os seus parâmetros mudam o preço — mas cada chave só ENTRA no registro
    // quando vem preenchida: caso sem elas (todo caso desta origem, cujo banco não tem as colunas) mantém o hash
    ...chavesPreenchidas6h({
      regime_da_saida: caso.regime_da_saida,
      mva_st_rate: fracaoHash(caso.mva_st_rate),
      icms_interno_destino_rate: fracaoHash(caso.icms_interno_destino_rate),
      pis_monofasico_rate: fracaoHash(caso.pis_monofasico_rate),
      cofins_monofasico_rate: fracaoHash(caso.cofins_monofasico_rate),
    }),
  }
  const registrosComponentes = componentes.map((c): Record<string, unknown> => {
    const trib = tributosDeJson(c.tributos_json)
    return {
      registro: 'componente',
      ordem: String(c.ordem),
      descricao: c.descricao,
      tipo: c.tipo,
      natureza_destino: c.natureza_destino,
      fornecedor_regime: c.fornecedor_regime,
      regime_item: c.regime_item,
      quantidade: c.quantidade == null ? null : String(c.quantidade),
      valor_bruto: dinheiroHash(c.valor_bruto),
      aliquota_rate: fracaoHash(c.aliquota_rate),
      tributos: Object.fromEntries(Object.entries(trib).map(([k, v]) => [k, v.toDecimalString()])),
      com_ibscbs: String(c.com_ibscbs),
      creditavel_hoje_override: c.creditavel_hoje_override == null ? null : String(c.creditavel_hoje_override),
      creditavel_reforma_override: c.creditavel_reforma_override == null ? null : String(c.creditavel_reforma_override),
      // 6h (D-6h-2): o crédito por tributo e a redução de IBS/CBS — só quando preenchidos (mesma regra do caso)
      ...chavesPreenchidas6h({
        credito_icms_frac: fracaoHash(c.credito_icms_frac),
        credito_pis_cofins_frac: fracaoHash(c.credito_pis_cofins_frac),
        credito_ibscbs_frac: fracaoHash(c.credito_ibscbs_frac),
        reducao_ibscbs_frac: fracaoHash(c.reducao_ibscbs_frac),
        // 6i (D-6i-2): o fornecedor do Simples por dentro — a mesma regra: só entram preenchidas
        fornecedor_simples_anexo: c.fornecedor_simples_anexo,
        fornecedor_simples_rbt12: dinheiroHash(c.fornecedor_simples_rbt12),
      }),
    }
  })
  // S4: a REPARTIÇÃO é entrada de cálculo (mudar quanto vai em cada item muda o preço de cada base) —
  // um registro por parcela, allowlist campo a campo como o do componente. Fora, pelo mesmo motivo do
  // AC-113: proveniência (origem/origem_ref_json) e observação não mudam número nenhum.
  const registrosParcelas = (caso.parcelas ?? []).map((p): Record<string, unknown> => ({
    registro: 'parcela',
    ordem: String(p.ordem),
    natureza: p.natureza,
    descricao: p.descricao,
    preco_hoje: dinheiroHash(p.preco_hoje),
    lucro_alvo: dinheiroHash(p.lucro_alvo),
    icms_saida_rate: fracaoHash(p.icms_saida_rate),
    iss_saida_rate: fracaoHash(p.iss_saida_rate),
    ipi_saida_rate: fracaoHash(p.ipi_saida_rate),
    is_rate: fracaoHash(p.is_rate),
    simples_anexo: p.simples_anexo,
    lc116_subitem: p.lc116_subitem,
    // 6h: o regime da venda do ITEM — só quando preenchido (NULL = herda do caso, que já está no hash)
    ...chavesPreenchidas6h({
      regime_da_saida: p.regime_da_saida,
      mva_st_rate: fracaoHash(p.mva_st_rate),
      icms_interno_destino_rate: fracaoHash(p.icms_interno_destino_rate),
      pis_monofasico_rate: fracaoHash(p.pis_monofasico_rate),
      cofins_monofasico_rate: fracaoHash(p.cofins_monofasico_rate),
    }),
  }))
  return canonicalInputHash([registroCaso, ...registrosComponentes, ...registrosParcelas])
}

/** 6h: as chaves novas que vieram PREENCHIDAS. A chave ausente não pode entrar nem como null — o hash canônico
 *  serializa `null` e mudaria o hash de todo caso antigo, que é justamente o que esta regra evita. */
function chavesPreenchidas6h(chaves: Record<string, string | null | undefined>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(chaves)) if (v != null) out[k] = v
  return out
}

// ── Input validado (zod) → payload das RPCs (chaves = NOMES DAS COLUNAS; valores string decimal) ──
/** Percentual humano opcional → fração string; ''/null → null. */
function fracaoDePercentual(bruto: string | null | undefined): string | null {
  if (bruto == null || bruto.trim() === '') return null
  return fracaoString(percentParaRate(bruto))
}
function dinheiroDeBruto(bruto: string | null | undefined): string | null {
  if (bruto == null || bruto.trim() === '') return null
  return valorString(bruto)
}

/**
 * Parcela validada → objeto do payload (chaves = NOMES DAS COLUNAS). Percentual em branco vira NULL e
 * o NULL é GRAVADO como NULL (colunas nullable, sem default, na 0328): é a única forma de o banco
 * distinguir "usa a do caso" (NULL) de "isento neste item" (0), a convenção ausência ≠ zero da casa.
 */
function parcelaPayload(p: ParcelaInput): Record<string, unknown> {
  return {
    ordem: p.ordem,
    natureza: p.natureza,
    descricao: p.descricao,
    preco_hoje: dinheiroDeBruto(p.preco_hoje),
    lucro_alvo: dinheiroDeBruto(p.lucro_alvo),
    icms_saida_rate: fracaoDePercentual(p.icms_saida),
    iss_saida_rate: fracaoDePercentual(p.iss_saida),
    ipi_saida_rate: fracaoDePercentual(p.ipi_saida),
    is_rate: fracaoDePercentual(p.is_rate),
    simples_anexo: p.simples_anexo,
    lc116_subitem: p.lc116_subitem,
    origem: p.origem,
    // molde do componente (AC-113): proveniência VERBATIM — o gancho do nº da proposta / centro de
    // custo que a 4b vai preencher não pode ser apagado pelo DELETE+REINSERT da RPC
    origem_ref_json: p.origem_ref_json ?? {},
    observacao: p.observacao,
  }
}

/**
 * Monta {p_caso, p_componentes} p/ a RPC salvar_caso (0322). PURO (testável). Pode lançar ValorInvalido
 * (parse pt-BR) — a action traduz em mensagem amigável. `lucro_alvo` é coluna da 0322 (obrigatória na
 * RPC quando objetivo = keep_unit_profit) e vai no payload como as demais.
 */
export function montarPayloadCaso(
  caso: CasoInput, componentes: ComponenteInput[],
): { p_caso: Record<string, unknown>; p_componentes: Array<Record<string, unknown>> } {
  const simples = caso.regime_vendedor === 'SIMPLES'
  const p_caso: Record<string, unknown> = {
    empresa_id: caso.empresa_id,
    regime_vendedor: caso.regime_vendedor,
    simples_anexo: simples ? caso.simples_anexo : null,
    simples_rbt12: simples ? dinheiroDeBruto(caso.simples_rbt12) : null,
    simples_modo_reforma: simples ? caso.simples_modo_reforma : null,
    nome: caso.nome,
    descricao: caso.descricao,
    unidade: caso.unidade,
    naturezas: caso.naturezas,
    ncm: caso.ncm,
    nbs: caso.nbs,
    cclasstrib: caso.cclasstrib,
    cst_ibscbs: caso.cst_ibscbs,
    municipio_ibge: caso.municipio_ibge,
    comissao_rate: fracaoString(percentParaRate(caso.comissao)),
    taxa_financeira_rate: fracaoString(percentParaRate(caso.taxa_financeira)),
    rateio_fixas_rate: fracaoString(percentParaRate(caso.rateio_fixas)),
    margem_alvo_rate: fracaoString(percentParaRate(caso.margem_alvo)),
    objetivo: caso.objetivo,
    preco_hoje: dinheiroDeBruto(caso.preco_hoje),
    lucro_alvo: dinheiroDeBruto(caso.lucro_alvo),
    cliente_tipo: caso.cliente_tipo,
    cliente_regime: caso.cliente_regime,
    cliente_credita_pis_cofins: caso.cliente_credita_pis_cofins,
    cliente_uf: caso.cliente_uf,
    icms_saida_rate: fracaoString(percentParaRate(caso.icms_saida)),
    // S2: sempre presentes no payload (default '0' da zod) — caso comércio grava 0 (colunas NOT NULL da 0324)
    ipi_saida_rate: fracaoString(percentParaRate(caso.ipi_saida)),
    is_rate: fracaoString(percentParaRate(caso.is_rate)),
    // S3: idem — coluna NOT NULL da 0326; caso comércio/indústria grava 0 sem tocar no input
    iss_saida_rate: fracaoString(percentParaRate(caso.iss_saida)),
    credito_comprador_frac: fracaoString(percentParaRate(caso.credito_comprador)),
    repasse_fornecedor_frac: fracaoString(percentParaRate(caso.repasse_fornecedor)),
    anos_ref: caso.anos_ref,
    // S4 (§15.3): as PARCELAS viajam DENTRO do p_caso (a RPC lê de p_caso->'parcelas') — a assinatura
    // salvar_caso(p_caso_id, p_caso, p_componentes, p_actor) NÃO muda. Caso puro manda [] e null: é o
    // que devolve o caso à forma 1a/2a/3a se a mistura for desfeita, em vez de deixar item órfão.
    parcelas: caso.parcelas.map(parcelaPayload),
    enquadramento_misto: caso.enquadramento_misto,
    pis_cofins_regime: caso.pis_cofins_regime ?? null,
  }
  const p_componentes = componentes.map((c): Record<string, unknown> => {
    const tributos_json: Record<string, string> = {}
    for (const chave of CHAVES_TRIBUTOS) {
      const bruto = c.tributos[chave]
      if (bruto != null && bruto !== '') tributos_json[chave] = valorString(bruto)
    }
    return {
      descricao: c.descricao,
      tipo: c.tipo,
      natureza_destino: c.natureza_destino, // null → RPC usa as naturezas do caso
      origem: c.origem,
      operacao_fiscal_id: c.operacao_fiscal_id,
      // AC-113: proveniência VERBATIM (opaca) — omitir a chave fazia o DELETE+REINSERT da RPC
      // gravar '{}' e apagar o snapshot da NF a cada re-salvar; `??` cobre chamada fora da zod
      origem_ref_json: c.origem_ref_json ?? {},
      fornecedor_regime: c.fornecedor_regime,
      regime_item: c.regime_item,
      quantidade: c.quantidade == null ? null : String(parseValorBrl(c.quantidade)),
      valor_bruto: valorString(c.valor_bruto),
      aliquota_rate: fracaoDePercentual(c.aliquota_rate),
      tributos_json,
      com_ibscbs: c.com_ibscbs,
      creditavel_hoje_override: c.creditavel_hoje_override,
      creditavel_reforma_override: c.creditavel_reforma_override,
      observacao: c.observacao,
    }
  })
  return { p_caso, p_componentes }
}

// ── Motor → DTO de strings (o que se persiste em colunas_json e cruza pro client) ─────────────────
/** Rate → percentual pt-BR ('21,65'; até 4 casas) — SÓ exibição (molde ratePct). */
function ratePct(rate: Rate): string {
  return ((Number(rate.scaled) / RATE_UNIT_NUM) * 100).toLocaleString('pt-BR', {
    minimumFractionDigits: 2, maximumFractionDigits: 4,
  })
}
/** Fração em string ('0.18') → percentual pt-BR ('18,00'); lixo → devolve o cru. */
function pctDeFracaoString(s: string): string {
  const n = Number(s)
  if (!Number.isFinite(n)) return s
  return (n * 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 })
}
function passoDTO(p: PassoMemoria): PassoMemoriaDTO {
  return { rotulo: p.rotulo, valor: p.valor }
}
/** 6h (CALC-10): a base viaja SÓ quando difere do preço econômico — é quando "alíquota × preço" não chega ao valor
 *  (PIS/COFINS sem o ICMS, IBS/CBS sem os tributos velhos, ICMS com o IPI, ICMS-ST do substituto). Base igual ao
 *  preço fica de fora: o DTO dos casos sem base reduzida sai idêntico ao de antes. */
function tributoDTO(t: ComponenteTributo, precoEconomico: Money): TributoPrecoDTO {
  return {
    codigo: t.codigo,
    aliquotaPct: ratePct(t.aliquota),
    valor: t.valor.toDecimalString(),
    ...(t.base.eq(precoEconomico) ? {} : { base: t.base.toDecimalString() }),
  }
}

function colunaResultadoParaDTO(c: ColunaResultado): ColunaDTO {
  return {
    lado: c.lado,
    ...(c.ano === undefined ? {} : { ano: c.ano }),
    custo: {
      custoBruto: c.custo.custoBruto.toDecimalString(),
      creditosTotal: c.custo.creditosTotal.toDecimalString(),
      creditosPorTributo: Object.fromEntries(
        Object.entries(c.custo.creditosPorTributo).map(([k, v]) => [k, v.toDecimalString()]),
      ),
      custoLiquido: c.custo.custoLiquido.toDecimalString(),
      componentes: c.custo.componentes.map((l) => ({
        descricao: l.componente.descricao,
        tipo: l.componente.tipo,
        custoBruto: l.custoBruto.toDecimalString(),
        ...(l.baseEconomica === undefined ? {} : { baseEconomica: l.baseEconomica.toDecimalString() }),
        creditos: l.creditos.map((cr) => ({ tributo: cr.tributo, valor: cr.valor.toDecimalString(), regra: cr.regra })),
        custoLiquido: l.custoLiquido.toDecimalString(),
        override: l.override,
        memoria: l.memoria,
      })),
      memoria: c.custo.memoria.map(passoDTO),
      avisos: c.custo.avisos,
    },
    preco: {
      precoEconomico: c.preco.precoEconomico.toDecimalString(),
      tributosNoPreco: c.preco.tributosNoPreco.map((t) => tributoDTO(t, c.preco.precoEconomico)),
      tributosPorFora: c.preco.tributosPorFora.map((t) => tributoDTO(t, c.preco.precoEconomico)),
      totalTributosNoPreco: c.preco.totalTributosNoPreco.toDecimalString(),
      totalTributosPorFora: c.preco.totalTributosPorFora.toDecimalString(),
      totalNota: c.preco.totalNota.toDecimalString(),
      receitaLiquida: c.preco.receitaLiquida.toDecimalString(),
      comissao: c.preco.comissao.toDecimalString(),
      taxaFinanceira: c.preco.taxaFinanceira.toDecimalString(),
      rateioFixas: c.preco.rateioFixas.toDecimalString(),
      lucroUnitario: c.preco.lucroUnitario.toDecimalString(),
      margemSobrePrecoEconomicoPct: ratePct(c.preco.margemSobrePrecoEconomico),
      margemSobreTotalPct: ratePct(c.preco.margemSobreTotal),
      memoria: c.preco.memoria.map(passoDTO),
    },
    comprador: {
      creditoComprador: c.comprador.creditoComprador.toDecimalString(),
      custoCompradorLiquido: c.comprador.custoCompradorLiquido.toDecimalString(),
      memoria: c.comprador.memoria.map(passoDTO),
    },
    regras: c.regras.map((r) => ({
      codigo: r.codigo, aliquotaPct: pctDeFracaoString(r.aliquota), modo: r.modo, ruleVersion: r.ruleVersion,
    })),
    // §19.1: campo PRÓPRIO, fora de `regras[]` — aquele array é filtrado por `codigo` em seis lugares
    // do PDF, e uma entrada sintética vazaria para o documento do cliente.
    ...(c.premissaAliquotasNominais ? { premissaAliquotasNominais: c.premissaAliquotasNominais } : {}),
    avisos: c.avisos,
  }
}

/** ColunaAno (motor) → DTO; ano com erro vira {erro, motivo, causa} (AC-110, §17.9).
 *  A `causa` atravessa junto: sem ela a tela teria de adivinhar pelo texto do motivo se aquilo
 *  quebrou ou se só está esperando o Senado — e desenharia as duas iguais, que foi o defeito. */
function colunaAnoParaDTO(a: ColunaAno): ColunaDTO {
  return ehColunaErro(a)
    ? { lado: a.lado, ano: a.ano, erro: true as const, motivo: a.motivo, ...(a.causa ? { causa: a.causa } : {}) }
    : colunaResultadoParaDTO(a)
}

/**
 * S4 (§15.7): a quebra POR ITEM da coluna `ano` (undefined = HOJE) — o motor devolve as parcelas em
 * "linhas" (cada uma com o seu HOJE + todos os anos) e a tela lê em "colunas" (o consolidado de um ano
 * e, abaixo, os itens DAQUELE ano). Esta é a transposição, feita uma vez, na borda.
 * A parcela é casada pelo ANO, nunca pela posição: coluna de ano em erro não desalinha as demais.
 */
function porParcelaDaColuna(res: ResultadoColunas, ano: number | undefined): ParcelaColunaDTO[] | undefined {
  const parcelas = res.porParcela ?? []
  if (parcelas.length === 0) return undefined
  const saida: ParcelaColunaDTO[] = []
  for (const p of parcelas) {
    let coluna: ColunaDTO | undefined
    if (ano === undefined) {
      coluna = colunaResultadoParaDTO(p.colunas.hoje)
    } else {
      const doAno = p.colunas.anos.find((a) => a.ano === ano)
      if (doAno) coluna = colunaAnoParaDTO(doAno)
    }
    // Item sem a coluna daquele ano é omitido — melhor a quebra incompleta do que uma linha zerada
    // inventada, que somaria diferente do consolidado.
    if (!coluna) continue
    saida.push({ ordem: p.ordem, natureza: p.natureza, descricao: p.descricao, coluna })
  }
  return saida.length > 0 ? saida : undefined
}

/**
 * ResultadoColunas (motor) → colunas DTO (HOJE + anos; ano com erro vira {erro, motivo}).
 * S4: no caso misto cada coluna sai com a sua `porParcela` embutida. É de propósito que a quebra viaje
 * DENTRO da coluna: `colunas_json` é o único canal que a action persiste e a tela relê, então a quebra
 * sobrevive ao reload pelo mesmo caminho do consolidado — sem ele, o que o motor decompôs morria aqui.
 */
export function colunasParaDTO(res: ResultadoColunas): { hoje: ColunaDTO; anos: ColunaDTO[]; avisos: string[] } {
  const comQuebra = (c: ColunaDTO, ano: number | undefined): ColunaDTO => {
    if (c.erro) return c // coluna indisponível não tem o que quebrar (a célula do ano vira o motivo)
    const porParcela = porParcelaDaColuna(res, ano)
    return porParcela ? { ...c, porParcela } : c
  }
  return {
    hoje: comQuebra(colunaResultadoParaDTO(res.hoje), undefined),
    anos: res.anos.map((a) => comQuebra(colunaAnoParaDTO(a), a.ano)),
    avisos: res.avisos,
  }
}

/** Falha TOTAL da Calculadora: TODOS os anos que a consultam (não-compensáveis) em erro (AC-110). */
export function falhaTotalDaCalculadora(anos: ColunaDTO[]): boolean {
  const anosApi = anos.filter((a) => a.ano !== undefined && !novoCompensavel(a.ano))
  if (anosApi.length === 0) return false
  return anosApi.every((a) => a.erro === true)
}

/** Snapshot persistido (precificacao_resultados) → ResultadoDTO; malformado → null (defensivo). */
export function resultadoRowParaDTO(row: ResultadoRow): ResultadoDTO | null {
  if (!Array.isArray(row.colunas_json)) return null
  const colunas = row.colunas_json as ColunaDTO[]
  const hoje = colunas.find((c) => c && c.lado === 'hoje')
  if (!hoje) return null
  const anos = colunas.filter((c) => c && c.lado === 'reforma')
  const avisos = Array.isArray(row.avisos_json) ? (row.avisos_json as string[]) : []
  return {
    id: row.id,
    engineVersion: row.engine_version,
    inputHash: row.input_hash,
    calculatedAt: row.calculated_at,
    hoje,
    anos,
    avisos,
  }
}

// ── Deps (I/O real; banco por parâmetro) ──────────────────────────────────────────────────────────
export interface RpcFailure {
  ok: false
  code?: string
  campo?: string
  ordem?: number
}
export interface SalvarCasoOk {
  ok: true
  caso_id: string
  componentes?: number
}
export interface RegistrarResultadoOk {
  ok: true
  resultado_id: string
}
export interface ArquivarCasoOk {
  ok: true
  caso_id: string
}

/** Alíquotas IBS/CBS de um ano na Calculadora oficial — INJETADA pela action (aliqEfetivaIbsCbsSeparada);
 *  o run não importa nada 'server-only' (testável). */
export type AliqIbsCbsFn = (
  ano: number,
  op: {
    municipio: number
    cClassTrib: string
    cst: string
    /** §17.2: obrigatórias de 2027 em diante, PROIBIDAS antes. Resolvidas do catálogo aqui no run. */
    aliquotasNominais?: AliquotasNominaisRTC
  },
) => Promise<AliquotasIbsCbs>

export interface DepsPrecificacao {
  /** Caso (já com as PARCELAS dentro, ordem asc — S4) + componentes (ordem asc); null se não existe. */
  carregarCaso(casoId: string): Promise<{ caso: CasoRow; componentes: ComponenteRow[] } | null>
  /** Provedores do orquestrador de colunas: catálogo do regime, PIS/COFINS (fonte única), Simples, IBS/CBS. */
  carregarProvedores(
    caso: CasoPrecificacao,
    casoRow: CasoRow,
    /** 6i: as linhas, para saber se alguma compra do Simples por dentro pede a tabela do Simples. Sem elas, uma linha
     *  com `fornecedorSimples` falha alto no motor (SIMPLES_DO_FORNECEDOR_AUSENTE). */
    componentesDoCaso?: Componente[],
  ): Promise<ProvedoresColunas>
  salvarCaso(
    casoId: string | null, caso: CasoInput, componentes: ComponenteInput[], actor: string | null,
  ): Promise<SalvarCasoOk | RpcFailure>
  registrarResultado(
    casoId: string, inputHash: string, engineVersion: string, colunas: ColunaDTO[], avisos: string[],
    actor: string | null,
  ): Promise<RegistrarResultadoOk | RpcFailure>
  arquivarCaso(casoId: string, actor: string | null): Promise<ArquivarCasoOk | RpcFailure>
}

export const SELECT_CASO =
  'id, empresa_id, regime_vendedor, simples_anexo, simples_rbt12, simples_modo_reforma, nome, descricao, ' +
  'unidade, naturezas, ncm, nbs, cclasstrib, cst_ibscbs, municipio_ibge, comissao_rate, taxa_financeira_rate, ' +
  'rateio_fixas_rate, margem_alvo_rate, objetivo, preco_hoje, lucro_alvo, cliente_tipo, cliente_regime, ' +
  'cliente_credita_pis_cofins, cliente_uf, icms_saida_rate, ipi_saida_rate, is_rate, iss_saida_rate, ' +
  'credito_comprador_frac, repasse_fornecedor_frac, anos_ref, enquadramento_misto, pis_cofins_regime, ' +
  'status, input_hash, ' +
  'engine_version, created_by, created_at, updated_at'

// S4 (§15.3): a parcela é o ITEM do orçamento — chave de negócio (caso_id, ordem), alíquotas PRÓPRIAS
// (duas mercadorias com NCM/ST diferentes são duas linhas) e o gancho de origem p/ a 4b.
export const SELECT_PARCELA =
  'id, caso_id, ordem, natureza, descricao, preco_hoje, lucro_alvo, icms_saida_rate, iss_saida_rate, ' +
  'ipi_saida_rate, is_rate, simples_anexo, lc116_subitem, origem, origem_ref_json, observacao, ' +
  'created_at, updated_at'

export const SELECT_COMPONENTE =
  'id, caso_id, ordem, descricao, tipo, natureza_destino, origem, operacao_fiscal_id, fornecedor_regime, ' +
  'regime_item, quantidade, valor_bruto, aliquota_rate, tributos_json, com_ibscbs, origem_ref_json, ' +
  'creditavel_hoje_override, creditavel_reforma_override, override_by, override_at, observacao, created_at, updated_at'

/** Soma exata de duas frações-string do catálogo (ex.: PIS + COFINS do parameter_set do regime). */
function somaRatesStr(a: string, b: string): Rate {
  return Rate.fromScaled(Rate.fromFractionString(a).scaled + Rate.fromFractionString(b).scaled)
}

/**
 * S4 (§15.4): família de catálogo de UMA natureza PURA — a mesma decisão em 3 vias de
 * `carregarProvedores`, mas aplicada à natureza DA PARCELA. Fica separada de propósito: o caso puro
 * segue escolhendo pelo `caso.naturezas` (comportamento da 3a, intocado), e só o misto pergunta item
 * a item. Regime fora do enum propaga RegraTributoInvalida dos codigoCatalogo* — nunca um código
 * inventado.
 */
function codigoCatalogoDaNatureza(natureza: Natureza, regime: RegimeVendedor): string {
  return natureza === 'servico'
    ? codigoCatalogoServico(regime)
    : natureza === 'fabricacao'
      ? codigoCatalogoIndustria(regime)
      : codigoCatalogoComercio(regime)
}

export function criarDepsPrecificacao(
  db: Db, aliqIbsCbsFn?: AliqIbsCbsFn,
): DepsPrecificacao {
  // As funções SQL devolvem jsonb {ok, ...}: chega como objeto (o driver já faz o parse).
  const chamar = async <T,>(sql: string, params: unknown[], nome: string): Promise<T> => {
    try {
      const { rows } = await db.query<{ r: T }>(sql, params)
      return rows[0].r
    } catch (e) {
      throw new Error(`${nome}: ${(e as Error).message}`)
    }
  }
  return {
    carregarCaso: async (casoId) => {
      const { rows: casos } = await db.query<CasoRow>(
        `select ${SELECT_CASO} from precificacao.precificacao_casos where id = $1`, [casoId],
      ).catch((e: Error) => { throw new Error(`precificacao_casos: ${e.message}`) })
      const caso = casos[0]
      if (!caso) return null
      const { rows: comps } = await db.query<ComponenteRow>(
        `select ${SELECT_COMPONENTE} from precificacao.precificacao_componentes where caso_id = $1 order by ordem`,
        [casoId],
      ).catch((e: Error) => { throw new Error(`precificacao_componentes: ${e.message}`) })
      // S4: as parcelas são lidas à parte (ordenadas por `ordem`) e COMPOSTAS dentro da CasoRow — assim
      // o input_hash e o row→motor recebem a repartição pelo mesmo argumento de sempre. Falha aqui é
      // ALTO: calcular um caso misto sem as suas parcelas devolveria o preço achatado (+17,56%, §15.0).
      const { rows: parcs } = await db.query<ParcelaRow>(
        `select ${SELECT_PARCELA} from precificacao.precificacao_parcelas where caso_id = $1 order by ordem`,
        [casoId],
      ).catch((e: Error) => { throw new Error(`precificacao_parcelas: ${e.message}`) })
      return { caso: { ...caso, parcelas: parcs }, componentes: comps }
    },

    carregarProvedores: async (caso, casoRow, componentesDoCaso) => {
      // Estrutura por data = catálogo do regime (autoridade, REQ-010; seeds 0323/0325/0327). S3 (§14.5):
      // a NATUREZA do caso escolhe a FAMÍLIA em 3 VIAS — servico usa os sets SERVICO (ISS INCLUDED até
      // 2032 + IS ≥2027, sem ICMS), fabricação os INDUSTRIA, senão comércio. A natureza chega PURA (zod +
      // motor barram mistas, AC-206) — servico é testado PRIMEIRO porque o fallback silencioso p/ comércio
      // era exatamente a armadilha que o AC-206 existe p/ impedir (serviço calculado como revenda, mudo).
      const codigoCatalogo = caso.naturezas.includes('servico')
        ? codigoCatalogoServico(caso.vendedor.regime)
        : caso.naturezas.includes('fabricacao')
          ? codigoCatalogoIndustria(caso.vendedor.regime)
          : codigoCatalogoComercio(caso.vendedor.regime)
      const sets = await carregarSetsPreco(db, codigoCatalogo)
      const regrasDoAno = (dataOperacao: string) => resolverRegrasTributo(sets, dataOperacao)

      // S4 (§15.4): cada item roda com a SUA família de catálogo — a estrutura de tributos da mercadoria
      // não é a do serviço. Sem este provedor a instalação seria precificada com a régua da máquina (o
      // erro que a fatia existe p/ evitar).
      // O gate é TER ITENS, não "ter 2+ naturezas": é exatamente o mesmo predicado que faz o motor
      // decompor (§15.3 — um item só = caso puro com o item explícito). Gates diferentes nas duas
      // camadas foi o que produziu a família de bugs desta fatia: o motor decomporia um caso de um item
      // só e a run não lhe entregaria nem o catálogo nem o anexo daquele item.
      const naturezasDasParcelas = Array.from(new Set((caso.parcelas ?? []).map((p) => p.natureza)))
      const comItens = naturezasDasParcelas.length > 0
      let regrasDoAnoPorNatureza: ProvedoresColunas['regrasDoAnoPorNatureza']
      if (comItens) {
        const setsPorNatureza = new Map<Natureza, SetCatalogo[]>()
        for (const natureza of naturezasDasParcelas) {
          const codigoDaNatureza = codigoCatalogoDaNatureza(natureza, caso.vendedor.regime)
          setsPorNatureza.set(
            natureza,
            // a família do caso já está carregada — não se paga uma segunda ida ao banco pelo mesmo set
            codigoDaNatureza === codigoCatalogo ? sets : await carregarSetsPreco(db, codigoDaNatureza),
          )
        }
        regrasDoAnoPorNatureza = (natureza) => {
          const setsDaNatureza = setsPorNatureza.get(natureza)
          // Falha ALTO: parcela de natureza sem catálogo carregado é bug da decomposição — nunca
          // motivo p/ calcular com a família errada (sairia ICMS sobre serviço, a bitributação do §15.0)
          if (!setsDaNatureza) throw new Error(`caso com itens sem catálogo carregado para a natureza ${natureza}`)
          return (dataOperacao: string) => resolverRegrasTributo(setsDaNatureza, dataOperacao)
        }
      }

      // PIS/COFINS de HOJE: fonte ÚNICA = parameter_set do regime (spec §8) — nunca constante local.
      // Memoizado porque DOIS consumidores distintos pedem a MESMA tabela: a saída do Real
      // não-cumulativo e o crédito do adquirente (§5.5). Guarda a PROMESSA, não o valor (§20).
      // 6g: TRÊS consumidores agora — o crédito do vendedor do Real na compra pede pis e cofins SEPARADOS
      // (cada um com o seu arredondamento, como na nota). Memoiza a tabela uma vez e deriva os dois formatos.
      let tabelaRealLei9430: Promise<{ pis: Rate; cofins: Rate }> | undefined
      const pisCofinsSeparadosRealLei9430 = (): Promise<{ pis: Rate; cofins: Rate }> => {
        if (!tabelaRealLei9430) {
          tabelaRealLei9430 = carregarTabelaReal(db).then((tab) => ({
            pis: Rate.fromFractionString(tab.parametros.pisAliquota),
            cofins: Rate.fromFractionString(tab.parametros.cofinsAliquota),
          }))
        }
        return tabelaRealLei9430
      }
      const pisCofinsRealLei9430 = (): Promise<Rate> =>
        pisCofinsSeparadosRealLei9430().then((t) => Rate.fromScaled(t.pis.scaled + t.cofins.scaled))
      let pisCofinsHoje: Rate | undefined
      if (caso.vendedor.regime === 'PRESUMIDO') {
        const tab = await carregarTabelaPresumido(db)
        pisCofinsHoje = somaRatesStr(tab.parametros.pisAliquota, tab.parametros.cofinsAliquota)
      } else if (caso.vendedor.regime === 'REAL') {
        // §22 (DP-S3): Lucro Real tem DOIS caminhos, e quem escolhe é o contador, não o sistema.
        // Marcado como cumulativo (art. 10 da Lei 10.833), a saída passa a usar a alíquota CUMULATIVA
        // do catálogo — e o crédito na entrada some no motor (`custo-liquido.ts`), pela MESMA marca.
        // As duas metades andam juntas: usar a alíquota menor mantendo o crédito daria um número que
        // não existe na lei. (O valor mora no seed, nunca aqui — REQ-010 vale também em comentário.)
        //
        // A alíquota vem de set PRÓPRIO, e não do `PRESUMIDO-LEI-9249` que tem o mesmo número: o
        // `fonte_legal` daquele cita a lei da presunção de IR, e a trilha de um caso de Lucro Real
        // apontaria para a lei errada (§22.2).
        pisCofinsHoje = caso.vendedor.pisCofinsCumulativo
          ? resolverPisCofinsCumulativo(
              await carregarSetsPreco(db, CODE_PISCOFINS_CUMULATIVO),
              DATA_HOJE_CATALOGO,
            ).total
          : await pisCofinsRealLei9430()
      }

      // Crédito do ADQUIRENTE (§5.5/DP-8): pis+cofins NÃO-CUMULATIVOS SEMPRE de REAL-LEI-9430 — fonte única,
      // independe do regime do VENDEDOR (Lei 10.833 art. 3º §1º; ADI RFB 15/2007) — nunca hard-code a alíquota
      //
      // ⚠ NÃO reaproveitar `pisCofinsHoje` aqui (§22.7). Até a 6d ele era IDÊNTICO a este valor quando o
      // vendedor era REAL, e o atalho passava despercebido; com o enquadramento cumulativo ele passou a ser
      // a alíquota do art. 10, e o atalho derrubava o crédito de QUEM COMPRA junto com a alíquota de QUEM
      // VENDE. São grandezas de CONTRIBUINTES DIFERENTES — o CLAUDE.md desta feature proíbe, por escrito,
      // tratá-las como a mesma variável.
      let pisCofinsComprador: Rate | undefined
      if (caso.cliente.creditaPisCofins) {
        pisCofinsComprador = await pisCofinsRealLei9430()
      }

      // 6g: crédito de PIS/COFINS do PRÓPRIO vendedor do Lucro Real na compra — alíquota × base legal, de
      // qualquer fornecedor (Leis 10.637/10.833 art. 3º; ADI SRF 15/2007). Mesma fonte única (REAL-LEI-9430).
      // Só no não cumulativo: marcado como cumulativo (art. 10), não há crédito — e o motor nem o pede.
      let pisCofinsCreditoVendedor: ProvedoresColunas['pisCofinsCreditoVendedor']
      if (caso.vendedor.regime === 'REAL' && !caso.vendedor.pisCofinsCumulativo) {
        pisCofinsCreditoVendedor = await pisCofinsSeparadosRealLei9430()
      }

      // SIMPLES: DAS efetivo + parcelas da repartição da faixa (motor puro; tabela do catálogo)
      let simples: ProvedoresColunas['simples']
      let simplesPorAnexo: ProvedoresColunas['simplesPorAnexo']
      if (caso.vendedor.regime === 'SIMPLES') {
        const ctx = caso.vendedor.simples
        if (!ctx) throw new Error('caso SIMPLES sem contexto (anexo/RBT12/modo)')
        const tabelaSimples = await carregarTabelaSimples(db)
        simples = aliquotasSimplesPrecificacao(tabelaSimples, ctx.anexo, ctx.rbt12)
        if (comItens) {
          // S4 (§15.6): segregação por atividade (LC 123 art. 18 §4º) — cada parcela com o SEU anexo,
          // todas sobre a RBT12 ÚNICA da empresa (§1º-A): a receita de serviço empurra a faixa e
          // encarece também o DAS da mercadoria. Memoiza por anexo (a tabela é a mesma).
          const porAnexo = new Map<string, ReturnType<typeof aliquotasSimplesPrecificacao>>()
          simplesPorAnexo = (anexo) => {
            const memo = porAnexo.get(anexo)
            if (memo) return memo
            const calculado = aliquotasSimplesPrecificacao(tabelaSimples, anexo, ctx.rbt12)
            porAnexo.set(anexo, calculado)
            return calculado
          }
        }
      }

      // 6i (D-6i-2): a tabela do Simples para o crédito na compra do Simples POR DENTRO — a mesma do catálogo. É uma
      // FUNÇÃO (o provedor não vê as linhas do caso), com a tabela já carregada: a ida ao banco só acontece quando o
      // chamador diz que há linha com o anexo e a RBT12 do fornecedor. Memoiza por anexo e RBT12 (N linhas do mesmo
      // fornecedor, sete anos).
      let simplesDoFornecedor: ProvedoresColunas['simplesDoFornecedor']
      if (componentesDoCaso?.some((c) => c.fornecedorSimples)) {
        const tabelaSimples = await carregarTabelaSimples(db)
        const porFornecedor = new Map<string, ReturnType<typeof aliquotasSimplesPrecificacao>>()
        simplesDoFornecedor = ({ anexo, rbt12 }) => {
          const chave = `${anexo}:${rbt12.toDecimalString()}`
          const memo = porFornecedor.get(chave)
          if (memo) return memo
          const calculado = aliquotasSimplesPrecificacao(tabelaSimples, anexo, rbt12)
          porFornecedor.set(chave, calculado)
          return calculado
        }
      }

      // IBS/CBS por ano: Calculadora INJETADA (a action passa aliqEfetivaIbsCbsSeparada); defaults do
      // caso resolvidos por `premissasEfetivas` — a MESMA função que o exportador imprime no bloco de
      // premissas (§16.7). Duas resoluções do mesmo `??` divergiriam no dia em que uma delas mudasse.
      const premissas = premissasEfetivas(casoRow)
      const municipio = Number.parseInt(premissas.municipioIbge.valor, 10)
      const cClassTrib = premissas.cClassTrib.valor
      const cst = premissas.cstIbsCbs.valor
      // §17: as ALÍQUOTAS NOMINAIS que a API passou a exigir de 2027 em diante saem do CATÁLOGO, nunca
      // do código (REQ-010). Carregadas UMA vez por cálculo e resolvidas por vigência a cada ano — o
      // caso pede 7 anos, e sete idas ao banco pela mesma tabela seriam desperdício puro.
      const setsNominais = await carregarSetsPreco(db, CODE_ALIQUOTAS_NOMINAIS)

      const resolverAno = async (ano: number): Promise<AliquotasIbsCbs> => {
        if (!aliqIbsCbsFn) {
          throw new Error('Calculadora IBS/CBS não injetada (criarDepsPrecificacao sem aliqIbsCbsFn)')
        }
        const nominais = resolverAliquotasNominais(setsNominais, dataFatoGerador(ano).slice(0, 10))
        // BLOQUEIO DETERMINÍSTICO (§17.4): ano que a API exige alíquota e o catálogo não tem é ano que o
        // Senado ainda não fixou. Não se chama a API — a resposta seria um 422 que o usuário leria como
        // "sistema fora do ar", quando o fato é outro e tem data para acabar. Erro de NEGÓCIO, sem rede,
        // igual em todo recálculo.
        if (ano >= ANO_ALIQUOTAS_NOMINAIS && !nominais) throw new AliquotaNaoFixadaError(ano)
        // Antes de 2027 mandar o campo é PROIBIDO pela API (erro próprio); por isso `paraApi` só viaja
        // quando o catálogo cobre o ano — e o catálogo só cobre de 2027 em diante.
        const aliq = await aliqIbsCbsFn(ano, { municipio, cClassTrib, cst, aliquotasNominais: nominais?.paraApi })
        // §19.1: até aqui o `ruleVersion` do set nominal MORRIA nesta função — a alíquota ia para o
        // payload e o provedor devolvia só {ibs, cbs, total}. Era a única premissa do catálogo sem
        // rastro no snapshot, e justamente a que é CENÁRIO em vez de lei: no dia em que o Senado
        // publicar e o catálogo ganhar version nova, o preço muda e o histórico não saberia dizer
        // por quê. Sai daqui junto com o número que ela produziu.
        return nominais ? { ...aliq, ruleVersionNominais: nominais.ruleVersion } : aliq
      }

      /**
       * §20 — MEMÓRIA POR ANO, do tamanho de UM cálculo.
       *
       * O caso MISTO roda `calcularColunasPuras` por item do orçamento, e `provedoresDaParcela`
       * repassa este `aliqIbsCbs` VERBATIM (só troca `regrasDoAno` e `simples`). Sem memória são
       * 7 × N chamadas à Calculadora, das quais 7(N−1) são idênticas — município, classificação,
       * CST e alíquota nominal saem do CASO, não do item. Um caso de 5 itens fazia 35 idas à rede
       * para obter 7 respostas distintas.
       *
       * Três decisões, e nenhuma é detalhe:
       *
       * · O ESCOPO É UM CÁLCULO. O mapa nasce e morre dentro de `carregarProvedores`, que roda uma
       *   vez por recálculo. Cache entre requisições seria exatamente o defeito que este módulo
       *   combate: premissa velha devolvendo número com cara de novo. Catálogo novo tem de ser visto
       *   no recálculo seguinte — e é, porque ali o mapa começa vazio.
       *
       * · GUARDA A PROMESSA, NÃO O VALOR. Os sete anos de um item rodam em `Promise.all`; guardar o
       *   valor só dedupa depois que a primeira resposta volta, e dois pedidos simultâneos do mesmo
       *   ano escapariam. A promessa dedupa desde o primeiro instante.
       *
       * · A FALHA TAMBÉM FICA MEMORIZADA, de propósito. Todos os itens fariam a mesma chamada e
       *   receberiam a mesma falha; repeti-la N vezes só castiga um serviço que já está mal. Assim o
       *   desfecho é determinístico — todos os itens dão o mesmo motivo, em vez de "o item 1 falhou e
       *   o 3 passou" por sorte de timing. O bloqueio de 2029+ (§17.4), que nem chega à rede, também
       *   passa a ser resolvido uma vez só.
       */
      const memoriaDoAno = new Map<number, Promise<AliquotasIbsCbs>>()
      const aliqIbsCbs = (ano: number): Promise<AliquotasIbsCbs> => {
        const jaPedido = memoriaDoAno.get(ano)
        if (jaPedido) return jaPedido
        const pedido = resolverAno(ano)
        memoriaDoAno.set(ano, pedido)
        return pedido
      }

      // S4: os 2 provedores novos são UNDEFINED no caso SEM ITENS — é isso que mantém 1a/2a/3a byte a byte
      return { regrasDoAno, aliqIbsCbs, regrasDoAnoPorNatureza, simplesPorAnexo, pisCofinsHoje, pisCofinsComprador, pisCofinsCreditoVendedor, simples, simplesDoFornecedor }
    },

    salvarCaso: async (casoId, caso, componentes, actor) => {
      const { p_caso, p_componentes } = montarPayloadCaso(caso, componentes)
      return chamar<SalvarCasoOk | RpcFailure>(
        'select precificacao.salvar_caso($1::uuid, $2::jsonb, $3::jsonb, $4::uuid) as r',
        [casoId, JSON.stringify(p_caso), JSON.stringify(p_componentes), actor],
        'precificacao_salvar_caso',
      )
    },

    registrarResultado: async (casoId, inputHash, engineVersion, colunas, avisos, actor) =>
      chamar<RegistrarResultadoOk | RpcFailure>(
        'select precificacao.registrar_resultado($1::uuid, $2::text, $3::text, $4::jsonb, $5::jsonb, $6::uuid) as r',
        [casoId, inputHash, engineVersion, JSON.stringify(colunas), JSON.stringify(avisos), actor],
        'precificacao_registrar_resultado',
      ),

    arquivarCaso: async (casoId, actor) =>
      chamar<ArquivarCasoOk | RpcFailure>(
        'select precificacao.arquivar_caso($1::uuid, $2::uuid) as r',
        [casoId, actor],
        'precificacao_arquivar_caso',
      ),
  }
}
