// Adapter PURO operação-de-NF-e → componente de custo da /precificacao (spec v2 AC-111/AC-113 —
// fatia 1b, "Adicionar da NF-e"). Converte 1 operação de ENTRADA já ingerida
// (planejamento_tributario.operacoes_fiscais — 1 linha = 1 ITEM de NF, tributos em
// operacao_tributos_origem) no shape de linha do editor de componentes (origem='nfe').
// SEM supabase / 'server-only' / React: função pura e determinística — a UI da 1b chama este adapter
// com o resultado do SELECT do picker. Convenções da 1a mantidas: dinheiro SEMPRE via Money (nunca
// float — NFR-007) e strings decimais canônicas '1834.04' na saída (molde componenteRowParaDTO).
import { Money } from '@/lib/fiscal/motor/money'
import type {
  ComponenteTributosDTO, FornecedorRegime, OrigemComponente, RegimeItem, TipoComponente,
} from './types'

// ── Entrada (espelha o SELECT do picker; numeric do PostgREST = number|string) ────────────────────
export interface TributoOrigemNfe {
  tributo_codigo: string
  natureza: string
  valor: string | number | null
}

export interface OperacaoNfeRow {
  id: string
  chave_fiscal: string | null
  numero: number | null
  serie: number | null
  item_seq: number | null
  data_operacao: string | null
  competencia: string | null
  contraparte_cnpj: string | null
  cfop: string | null
  ncm: string | null
  quantidade: string | number | null
  valor_bruto: string | number | null
  desconto: string | number | null
  frete: string | number | null
  outras_despesas: string | number | null
  valor_operacao: string | number | null
  operacao_tributos_origem: TributoOrigemNfe[]
}

// ── Saída — linha pronta p/ o editor de componentes ───────────────────────────────────────────────
// Os campos fixos usam Extract<> em vez do literal solto: se um CHECK/enum do motor mudar, o build
// quebra AQUI (na fonte), e não na RPC em runtime.
/** Tipos de ITEM que o adapter sabe sugerir: revenda (default 1b) ou insumo (S2/AC-207, caso fabricação). */
export type TipoItemNfe = Extract<TipoComponente, 'mercadoria_revenda' | 'insumo'>

export interface ComponenteDeNfe {
  descricao: string
  /** 'mercadoria_revenda' (default 1b) ou 'insumo' quando o caller sugere (caso fabricação, AC-207). */
  tipo: TipoItemNfe
  origem: Extract<OrigemComponente, 'nfe'>
  operacao_fiscal_id: string
  /** CRT do emitente não vem na ingestão — 'REGULAR' é o chute conservador, editável na UI. */
  fornecedor_regime: Extract<FornecedorRegime, 'REGULAR'>
  /** 'st' quando a compra tem ICMS-ST destacado (cadeia de substituição → revenda sem ICMS próprio,
   *  AC-104); senão 'normal'. Sugestão editável na UI. */
  regime_item: Extract<RegimeItem, 'normal' | 'st'>
  quantidade: string | null
  valor_bruto: string
  tributos: ComponenteTributosDTO
  com_ibscbs: false
  observacao: string
  /** Snapshot de proveniência (AC-113) — viaja no save e DEVE voltar intacto (round-trip). */
  origem_ref_json: Record<string, unknown>
}

type ChaveTributoNfe = keyof ComponenteTributosDTO

/** Código da ingestão → chave do tributos_json. ATENÇÃO: a ingestão grava 'ICMSST' SEM hífen
 *  (AC-111). Códigos fora do mapa (retenções, futuros IBS/CBS…) não viram tributo da linha. */
const MAPA_TRIBUTO_NFE: ReadonlyMap<string, ChaveTributoNfe> = new Map([
  ['ICMS', 'icms'],
  ['ICMSST', 'icms_st'],
  ['PIS', 'pis'],
  ['COFINS', 'cofins'],
  ['IPI', 'ipi'],
])

// ── numeric tolerante (string na maioria dos drivers; number em casts do PostgREST) → Money ───────
// number passa por fromNumberUnsafe (repr decimal completa + UM único half-up) — tolera numeric com
// mais de 2 casas sem o double-round de toFixed(2).
function moneyDe(v: string | number): Money {
  return typeof v === 'number' ? Money.fromNumberUnsafe(v) : Money.fromDecimalString(v)
}
/** null vira 0 — SÓ para os termos do fallback de valor (regra explícita "nulls = 0 nesse fallback"). */
function moneyDeOuZero(v: string | number | null): Money {
  return v == null ? Money.zero() : moneyDe(v)
}

/**
 * 1 operação (ITEM de NF-e de entrada) → 1 componente de custo `origem='nfe'` (AC-111).
 * Regras: só naturezas credito/debito destacam; dedup XML×SPED por tributo ficando o MÁXIMO
 * (convenção do PR #214); valor_bruto = valor_operacao + IPI + ICMS-ST destacados.
 * S2/AC-207: `opts.tipoSugerido` deixa o caller (caso fabricação) sugerir 'insumo' — parâmetro em vez
 * de spread por cima do retorno, p/ o tipo continuar validado pelo Extract<> na fonte. Default = 1b.
 */
export function operacaoNfeParaComponente(
  op: OperacaoNfeRow, opts?: { tipoSugerido?: TipoItemNfe },
): ComponenteDeNfe {
  // Só 'credito' e 'debito' são tributos DESTACADOS (custo/crédito da linha). 'retencao' é conta do
  // prestador e 'informativo' não é cobrança — ambos ficam FORA do tributos_json E do snapshot.
  const linhasDestacadas = op.operacao_tributos_origem.filter(
    (t) => t.natureza === 'credito' || t.natureza === 'debito',
  )

  // Dedup por tributo: o MESMO tributo pode vir de 2 fontes (XML e SPED) — fica o valor MÁXIMO.
  // valor null NÃO entra (ausência ≠ zero) e ≤ 0 não é destaque de custo.
  const destacados = new Map<ChaveTributoNfe, Money>()
  for (const linha of linhasDestacadas) {
    if (linha.valor == null) continue
    const chave = MAPA_TRIBUTO_NFE.get(linha.tributo_codigo.trim().toUpperCase())
    if (chave === undefined) continue
    const valor = moneyDe(linha.valor)
    if (!valor.gt(Money.zero())) continue
    const atual = destacados.get(chave)
    if (atual === undefined || valor.gt(atual)) destacados.set(chave, valor)
  }

  // valor_bruto da linha = o que se PAGA ao fornecedor: valor_operacao + IPI + ICMS-ST destacados.
  // A ingestão NÃO soma IPI/ST em valor_operacao (verificado com NF real) e, na 1a, valorBruto é o
  // total INCLUINDO os não recuperáveis "por fora" — por isso a soma entra aqui, sempre via Money.
  let observacao = ''
  let valorBruto: string
  const semNenhumValor =
    op.valor_operacao == null && op.valor_bruto == null && op.desconto == null &&
    op.frete == null && op.outras_despesas == null
  if (semNenhumValor) {
    // Sem QUALQUER valor na origem não dá p/ reconstruir a linha: sentinela 0.00 + aviso ao usuário.
    // (Somar só IPI/ST daria um custo parcial — mais enganoso que o zero explícito a corrigir.)
    valorBruto = '0.00'
    observacao = 'Valor da NF ausente — informe o valor da linha.'
  } else {
    // Fallback sem valor_operacao: reconstrói a MESMA grandeza (produto − desconto + frete + outras),
    // que também não inclui IPI/ST — então os destacados somam por cima igualzinho.
    const base = op.valor_operacao != null
      ? moneyDe(op.valor_operacao)
      : moneyDeOuZero(op.valor_bruto)
          .sub(moneyDeOuZero(op.desconto))
          .add(moneyDeOuZero(op.frete))
          .add(moneyDeOuZero(op.outras_despesas))
    valorBruto = base
      .add(destacados.get('ipi') ?? Money.zero())
      .add(destacados.get('icms_st') ?? Money.zero())
      .toDecimalString()
  }

  // Descrição curta que identifica NF/item (e NCM quando houver) na lista de componentes.
  const item = op.item_seq ?? 1
  let descricao = op.numero != null
    ? `NF ${op.numero}${op.serie != null ? `/${op.serie}` : ''} · item ${item}`
    : `NF-e · item ${item}`
  if (op.ncm) descricao += ` · NCM ${op.ncm}`
  descricao = descricao.slice(0, 200) // teto de UX/coluna

  // Snapshot de proveniência (AC-113): grava DE ONDE a linha veio, imune a re-ingestão/limpeza da
  // operação. `tributos` APÓS o filtro de natureza mas SEM dedup (preserva as fontes XML×SPED);
  // valores monetários como string canônica — jsonb estável no round-trip, sem float.
  const origem_ref_json: Record<string, unknown> = {
    chave_fiscal: op.chave_fiscal,
    numero: op.numero,
    serie: op.serie,
    item_seq: op.item_seq,
    data_operacao: op.data_operacao,
    competencia: op.competencia,
    contraparte_cnpj: op.contraparte_cnpj,
    cfop: op.cfop,
    ncm: op.ncm,
    valor_operacao: op.valor_operacao == null ? null : moneyDe(op.valor_operacao).toDecimalString(),
    tributos: linhasDestacadas.map((t) => ({
      tributo_codigo: t.tributo_codigo,
      natureza: t.natureza,
      valor: t.valor == null ? null : moneyDe(t.valor).toDecimalString(),
    })),
  }

  const str = (chave: ChaveTributoNfe): string | null =>
    destacados.get(chave)?.toDecimalString() ?? null

  return {
    descricao,
    tipo: opts?.tipoSugerido ?? 'mercadoria_revenda',
    origem: 'nfe',
    operacao_fiscal_id: op.id,
    fornecedor_regime: 'REGULAR',
    // ICMS-ST destacado na compra ⇒ a mercadoria está na cadeia de SUBSTITUIÇÃO: a revenda não tem
    // ICMS próprio (AC-104) — sugerir 'normal' computaria ICMS de saída indevido até o usuário editar.
    regime_item: destacados.has('icms_st') ? 'st' : 'normal',
    // Informativa (a 1a precifica a UNIDADE) — repassa como veio, sem normalizar casas.
    quantidade: op.quantidade == null ? null : String(op.quantidade),
    valor_bruto: valorBruto,
    tributos: {
      icms: str('icms'),
      icms_st: str('icms_st'),
      pis: str('pis'),
      cofins: str('cofins'),
      ipi: str('ipi'),
    },
    com_ibscbs: false,
    observacao,
    origem_ref_json,
  }
}
