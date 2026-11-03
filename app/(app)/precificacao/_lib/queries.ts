import 'server-only'

// Leituras server-side da rota /precificacao. O gate é o layout da rota (requirePermission
// 'precificacao:read'); não há RLS — só o servidor fala com o banco. A empresa vem do cadastro do próprio
// módulo (precificacao.empresas), numa segunda query (o molde do sistema de origem). Queries DEFENSIVAS:
// erro → []/null + console.error (nunca derrubam a página) — exceto as parcelas (ver getCasoDetalhe).

import { getDb } from '@/lib/db/server'
import { valoresDoSetPublicado } from '@/lib/fiscal/fontes/tabelas-regime'
import { aliquotaEsperadaIcms } from '@/lib/fiscal/motor/regimes/icms'
import {
  ICMS_PARAMETER_SET_CODE, montarTabelaIcms, type ParameterValueRow,
} from '@/lib/fiscal/motor/regimes/icms-loader'
import { ENGINE_VERSION_PRECO_OPERACAO } from '@/lib/fiscal/motor/preco-operacao/colunas'
import type { OperacaoNfeRow, TributoOrigemNfe } from './nfe-adapter'
import { resumoParaLista } from './resultado-linhas'
import type {
  CasoDetalhe, CasoListItem, CasoRow, ComponenteRow, EmpresaPrecificacaoPick, ParcelaRow, RegimeVendedor,
  ResultadoDTO, ResultadoRow,
} from './types'
import {
  SELECT_CASO, SELECT_COMPONENTE, SELECT_PARCELA, casoRowParaDTO, componenteRowParaDTO, inputHashDoCaso,
  resultadoRowParaDTO,
} from './precificacao-run'

const SELECT_RESULTADO = 'id, caso_id, input_hash, engine_version, colunas_json, avisos_json, calculated_by, calculated_at'

// ── Empresas (cadastro do módulo; só leitura aqui) ────────────────────────────────────────────────
// Aliases: razao_social → nome_empresa e uf → estado (os nomes que a tela/PDF/XLSX já usam).
const SELECT_EMPRESA =
  'id, razao_social as nome_empresa, nome_fantasia, cnpj, regime_tributario, uf as estado, municipio, ' +
  'municipio_ibge, inscricao_estadual, ativa'

/** Empresas que podem receber caso NOVO: só as ativas. */
export async function listarEmpresasParaPrecificacao(): Promise<EmpresaPrecificacaoPick[]> {
  try {
    const { rows } = await getDb().query<EmpresaPrecificacaoPick>(
      `select ${SELECT_EMPRESA} from precificacao.empresas where ativa order by lower(razao_social) limit 2000`,
    )
    return rows
  } catch (e) {
    console.error('[precificacao] listarEmpresasParaPrecificacao:', (e as Error).message)
    return []
  }
}

async function buscarEmpresas(ids: string[]): Promise<Map<string, EmpresaPrecificacaoPick>> {
  const unicos = Array.from(new Set(ids)).filter(Boolean)
  const map = new Map<string, EmpresaPrecificacaoPick>()
  if (unicos.length === 0) return map
  try {
    const { rows } = await getDb().query<EmpresaPrecificacaoPick>(
      `select ${SELECT_EMPRESA} from precificacao.empresas where id = any($1::uuid[])`, [unicos],
    )
    for (const e of rows) map.set(e.id, e)
  } catch (e) {
    console.error('[precificacao] buscarEmpresas:', (e as Error).message)
  }
  return map
}

/**
 * Regime inicial do caso a partir do cadastro da empresa. No módulo independente o cadastro já guarda o
 * enum do motor ('SIMPLES' | 'PRESUMIDO' | 'REAL'); ausente → null (a tela obriga a escolha — snapshot
 * sobrescrevível, §3.1).
 */
export function regimeInicialDaEmpresa(regimeTributario: string | null): RegimeVendedor | null {
  return regimeTributario === 'SIMPLES' || regimeTributario === 'PRESUMIDO' || regimeTributario === 'REAL'
    ? regimeTributario
    : null
}

// ── Casos ─────────────────────────────────────────────────────────────────────────────────────────
interface CasoListRow {
  id: string
  empresa_id: string
  nome: string
  naturezas: CasoListItem['naturezas']
  regime_vendedor: CasoListItem['regime_vendedor']
  objetivo: CasoListItem['objetivo']
  status: CasoListItem['status']
  updated_at: string
  /** 5a: hash e motor do ÚLTIMO cálculo, guardados na própria linha do caso — é o que separa
   *  "nunca calculado" de "calculado e o snapshot não carregou" sem uma query a mais. */
  input_hash: string | null
  engine_version: string | null
}

/**
 * O último snapshot de cada caso, para o preço na LISTA (5a, §16.6). `precificacao_resultados` é
 * append-only e cada linha carrega 16-20 KB de `colunas_json`, então só são buscados os casos que a
 * própria linha do caso diz já terem sido calculados (`input_hash != null`). O teto é explícito e NUNCA
 * silencioso: batendo no limite, os casos não cobertos aparecem com "Não carregado" em vez de virarem
 * "Rascunho" por omissão.
 */
const TETO_RESULTADOS_LISTA = 1000

async function ultimoResultadoPorCaso(casoIds: string[]): Promise<Map<string, ResultadoDTO>> {
  const mapa = new Map<string, ResultadoDTO>()
  if (casoIds.length === 0) return mapa
  let linhas: ResultadoRow[]
  try {
    // DISTINCT ON: o mais recente de cada caso direto no banco (no sistema de origem isso era feito em JS,
    // porque o PostgREST não permite SQL livre).
    const { rows } = await getDb().query<ResultadoRow>(
      `select distinct on (caso_id) ${SELECT_RESULTADO}
         from precificacao.precificacao_resultados
        where caso_id = any($1::uuid[])
        order by caso_id, calculated_at desc
        limit $2`,
      [casoIds, TETO_RESULTADOS_LISTA],
    )
    linhas = rows
  } catch (e) {
    console.error('[precificacao] ultimoResultadoPorCaso:', (e as Error).message)
    return mapa
  }
  if (linhas.length >= TETO_RESULTADOS_LISTA) {
    console.warn(
      `[precificacao] listarCasos: teto de ${TETO_RESULTADOS_LISTA} snapshots atingido — ` +
        'casos sem resultado carregado aparecem como "Não carregado" (não como rascunho).',
    )
  }
  for (const linha of linhas) {
    const dto = resultadoRowParaDTO(linha)
    if (dto) mapa.set(linha.caso_id, dto)
  }
  return mapa
}

/** Casos mais recentes primeiro; com `empresaId`, só os daquela empresa (página da empresa). */
export async function listarCasos(filtro: { empresaId?: string } = {}): Promise<CasoListItem[]> {
  let casos: CasoListRow[]
  try {
    const { rows } = await getDb().query<CasoListRow>(
      `select id, empresa_id, nome, naturezas, regime_vendedor, objetivo, status, updated_at, input_hash, engine_version
         from precificacao.precificacao_casos
        where ($1::uuid is null or empresa_id = $1::uuid)
        order by updated_at desc
        limit 500`,
      [filtro.empresaId ?? null],
    )
    casos = rows
  } catch (e) {
    console.error('[precificacao] listarCasos:', (e as Error).message)
    return []
  }
  if (casos.length === 0) return []
  const [empresas, resultados] = await Promise.all([
    buscarEmpresas(casos.map((c) => c.empresa_id)),
    ultimoResultadoPorCaso(casos.filter((c) => c.input_hash != null).map((c) => c.id)),
  ])
  return casos.map((c) => ({
    ...c,
    empresa: empresas.get(c.empresa_id) ?? null,
    resumo: resumoParaLista({
      casoInputHash: c.input_hash,
      resultado: resultados.get(c.id),
      engineAtual: ENGINE_VERSION_PRECO_OPERACAO,
    }),
  }))
}

export async function getCasoDetalhe(casoId: string): Promise<CasoDetalhe | null> {
  const db = getDb()
  let casoData: CasoRow | undefined
  try {
    casoData = (await db.query<CasoRow>(
      `select ${SELECT_CASO} from precificacao.precificacao_casos where id = $1`, [casoId],
    )).rows[0]
  } catch (e) {
    console.error('[precificacao] getCasoDetalhe (caso):', (e as Error).message)
    return null
  }
  if (!casoData) return null

  const ler = <T,>(sql: string, params: unknown[]) =>
    db.query<T>(sql, params).then(
      ({ rows }) => ({ rows, erro: null as string | null }),
      (e: Error) => ({ rows: [] as T[], erro: e.message as string | null }),
    )

  const [comps, res, parcs, empresas] = await Promise.all([
    ler<ComponenteRow>(
      `select ${SELECT_COMPONENTE} from precificacao.precificacao_componentes where caso_id = $1 order by ordem`,
      [casoId],
    ),
    ler<ResultadoRow>(
      `select ${SELECT_RESULTADO} from precificacao.precificacao_resultados
        where caso_id = $1 order by calculated_at desc limit 1`,
      [casoId],
    ),
    // S4 (§15.3): os ITENS DO ORÇAMENTO do caso, na ordem do orçamento
    ler<ParcelaRow>(
      `select ${SELECT_PARCELA} from precificacao.precificacao_parcelas where caso_id = $1 order by ordem`,
      [casoId],
    ),
    buscarEmpresas([casoData.empresa_id]),
  ])
  if (comps.erro) console.error('[precificacao] getCasoDetalhe (componentes):', comps.erro)
  if (res.erro) console.error('[precificacao] getCasoDetalhe (resultados):', res.erro)
  // Parcela é a única leitura desta função que LANÇA — e é o mesmo desfecho do caminho de CÁLCULO
  // (`carregarCaso`), de propósito. Seguir com a lista vazia abriria o caso misto SEM itens: o usuário
  // salvaria assim e o delete+insert da função SQL APAGARIA as parcelas, devolvendo o caso a um preço
  // achatado (+17,56%, §15.0) sem uma linha vermelha em lugar nenhum. Falhou = não abre o caso.
  if (parcs.erro) throw new Error(`precificacao_parcelas: ${parcs.erro}`)

  // As parcelas viajam DENTRO da CasoRow (contrato da run): é o que faz o input_hash daqui bater com o
  // que a action calculou ao salvar — sem isso todo caso misto nasceria marcado como "desatualizado".
  const caso: CasoRow = { ...casoData, parcelas: parcs.rows }
  const componentes = comps.rows
  const resultadoRow = res.rows[0]
  const ultimoResultado = resultadoRow ? resultadoRowParaDTO(resultadoRow) : null

  // "Desatualizado" = o INPUT atual difere do hash do último snapshot (a tela avisa "recalcule").
  let resultadoDesatualizado = false
  if (ultimoResultado) {
    try {
      resultadoDesatualizado = inputHashDoCaso(caso, componentes) !== ultimoResultado.inputHash
    } catch (e) {
      console.error('[precificacao] getCasoDetalhe (input_hash):', (e as Error).message)
    }
  }

  return {
    caso: casoRowParaDTO(caso),
    componentes: componentes.map(componenteRowParaDTO),
    empresa: empresas.get(caso.empresa_id) ?? null,
    ultimoResultado,
    resultadoDesatualizado,
  }
}

// ── Compras (NF-e de entrada) da empresa — fonte do picker "Adicionar da NF-e" (fatia 1b) ────────
// No sistema de origem a cadeia era analises → analise_versoes → operacoes_fiscais (+ o gate de confirmação
// da Tela de Gestão). Aqui a compra pertence direto à EMPRESA e nasce do XML que o próprio usuário
// enviou (ingestão determinística, migration 0003) — sem etapa de confirmação. Canceladas nunca contam.
type EntradaNfeLinha = Omit<OperacaoNfeRow, 'operacao_tributos_origem'> & {
  operacao_tributos_origem: TributoOrigemNfe[] | null
}

const TETO_PICKER = 500

export async function listarEntradasNfeDaEmpresa(
  empresaId: string,
): Promise<{ operacoes: OperacaoNfeRow[]; truncado: boolean }> {
  try {
    const { rows } = await getDb().query<EntradaNfeLinha>(
      `select o.id, o.chave_fiscal, o.numero, o.serie, o.item_seq, o.data_operacao,
              o.competencia, o.contraparte_cnpj, o.cfop, o.ncm, o.quantidade, o.valor_bruto, o.desconto,
              o.frete, o.outras_despesas, o.valor_operacao,
              (select coalesce(jsonb_agg(jsonb_build_object(
                        'tributo_codigo', t.tributo_codigo, 'natureza', t.natureza, 'valor', t.valor::text)
                      order by t.tributo_codigo, t.natureza), '[]'::jsonb)
                 from precificacao.operacao_tributos_origem t
                where t.operacao_id = o.id) as operacao_tributos_origem
         from precificacao.operacoes_fiscais o
        where o.empresa_id = $1 and o.direcao = 'entrada' and not o.cancelada
        order by o.data_operacao desc nulls last, o.chave_fiscal, o.item_seq
        limit $2`,
      [empresaId, TETO_PICKER],
    )
    // A dedup por NF+item é garantida pelo próprio banco (unique empresa_id + dedupe_key).
    const operacoes: OperacaoNfeRow[] = rows.map((r) => ({
      ...r,
      numero: r.numero == null ? null : Number(r.numero),
      operacao_tributos_origem: r.operacao_tributos_origem ?? [],
    }))
    // Teto atingido = provavelmente há mais no banco (a UI avisa que a lista está cortada).
    return { operacoes, truncado: rows.length >= TETO_PICKER }
  } catch (e) {
    console.error('[precificacao] listarEntradasNfeDaEmpresa:', (e as Error).message)
    return { operacoes: [], truncado: false }
  }
}

// ── Sugestão de ICMS de saída (fonte 'input' — pré-preenche, o usuário confirma/edita) ────────────
export interface SugestaoIcmsArgs {
  ufOrigem?: string | null
  ufDestino?: string | null
  clienteTipo: 'b2b' | 'b2c'
  ncm?: string | null
}

/**
 * Percentual sugerido de ICMS da saída ('17', '12', '4', '0'…) a partir da tabela do catálogo
 * (parameter_set ICMS-ALIQUOTAS-SC, publicado de maior versão) + aliquotaEsperadaIcms (motor puro;
 * assume origem SC). Qualquer erro → null (é SÓ sugestão; a tela segue sem pré-fill).
 */
export async function sugerirIcmsSaida(args: SugestaoIcmsArgs): Promise<string | null> {
  try {
    const rows = await valoresDoSetPublicado(getDb(), ICMS_PARAMETER_SET_CODE)
    const tabela = montarTabelaIcms(rows as ParameterValueRow[])
    const fracao = aliquotaEsperadaIcms(tabela, {
      direcao: 'saida',
      valorIcms: '0',
      ncm: args.ncm ?? undefined,
      ufOrigem: args.ufOrigem?.trim().toUpperCase() || undefined,
      ufDestino: args.ufDestino?.trim().toUpperCase() || undefined,
      clienteTipo: args.clienteTipo,
    })
    const n = Number(fracao)
    if (!Number.isFinite(n)) return null
    // fração '0.17' → percentual '17' (pré-fill do input de %; exibição, não cálculo)
    return (n * 100).toLocaleString('pt-BR', { maximumFractionDigits: 4 })
  } catch (e) {
    console.error('[precificacao] sugerirIcmsSaida:', (e as Error).message)
    return null
  }
}

/**
 * O HISTÓRICO de cálculos de um caso (6a, §18) — append-only desde a 1a. O teto é EXPLÍCITO e pequeno de
 * propósito: cada linha carrega 16-20 KB de `colunas_json`, e a tela responde "por que o número mudou",
 * que é uma pergunta sobre os cálculos RECENTES. Batendo no teto, a tela diz que há mais.
 */
export const TETO_HISTORICO = 50

export async function listarHistoricoDoCaso(casoId: string): Promise<ResultadoDTO[]> {
  let linhas: ResultadoRow[]
  try {
    linhas = (await getDb().query<ResultadoRow>(
      `select ${SELECT_RESULTADO} from precificacao.precificacao_resultados
        where caso_id = $1 order by calculated_at desc limit $2`,
      [casoId, TETO_HISTORICO],
    )).rows
  } catch (e) {
    console.error('[precificacao] listarHistoricoDoCaso:', (e as Error).message)
    return []
  }
  const dtos: ResultadoDTO[] = []
  for (const linha of linhas) {
    const dto = resultadoRowParaDTO(linha)
    // Snapshot ilegível não vira linha fantasma nem derruba a página: some da lista e fica no log. A
    // contagem da tela sai do array, então ela também não mente sobre quantos foram lidos.
    if (dto) dtos.push(dto)
  }
  return dtos
}
