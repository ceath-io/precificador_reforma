// Helpers de formatação e labels da rota /precificacao (puros, client-safe) — pt-BR.
// Molde: planejamento-tributario/_lib/format.ts. Chips = Record<x,{label,cls}> SÓ com cor
// (design system: cantos retos — nenhum arredondamento de canto aqui).
import type {
  ClienteTipo, FornecedorRegime, Natureza, Objetivo, RegimeItem, RegimeVendedor, StatusCaso, TipoComponente,
} from './types'

export const REGIME_LABEL: Record<RegimeVendedor, string> = {
  SIMPLES: 'Simples Nacional',
  PRESUMIDO: 'Lucro Presumido',
  REAL: 'Lucro Real',
}

export const NATUREZA_LABEL: Record<Natureza, string> = {
  revenda: 'Revenda',
  fabricacao: 'Fabricação',
  servico: 'Serviço',
}

export const TIPO_COMPONENTE_LABEL: Record<TipoComponente, string> = {
  mercadoria_revenda: 'Mercadoria p/ revenda',
  insumo: 'Insumo',
  mao_de_obra: 'Mão de obra',
  servico_tomado: 'Serviço tomado',
  despesa_direta: 'Despesa direta',
  rateio_indireto: 'Rateio indireto',
  tributo_nao_reformado: 'Tributo não reformado',
}

export const FORNECEDOR_REGIME_LABEL: Record<FornecedorRegime, string> = {
  REGULAR: 'Regular (Presumido/Real)',
  SIMPLES_POR_DENTRO: 'Simples por dentro',
  SIMPLES_POR_FORA: 'Simples por fora',
}

export const REGIME_ITEM_LABEL: Record<RegimeItem, string> = {
  normal: 'Normal',
  st: 'Substituição tributária (ST)',
  monofasico: 'Monofásico',
  isento: 'Isento',
}

export const OBJETIVO_LABEL: Record<Objetivo, string> = {
  keep_margin_percent: 'Manter a margem (%)',
  keep_price: 'Manter o preço',
  keep_unit_profit: 'Manter o lucro unitário (R$)',
  keep_invoice_total: 'Manter o total da nota',
}

export const CLIENTE_TIPO_LABEL: Record<ClienteTipo, string> = {
  b2b: 'B2B (empresa)',
  b2c: 'B2C (consumidor final)',
}

// Chips de status do caso — cor só, cantos retos (sem classes de canto arredondado).
export const STATUS_CASO_LABEL: Record<StatusCaso, { label: string; cls: string }> = {
  rascunho: { label: 'Rascunho', cls: 'selo selo-aviso' },
  calculado: { label: 'Calculado', cls: 'selo selo-ok' },
  arquivado: { label: 'Arquivado', cls: 'selo' },
}

/** 'R$ 1.234,56' a partir da string decimal do DTO ('1234.56'). null/vazio → '—'. */
export function fmtBRL(s: string | null | undefined): string {
  if (s == null || s === '') return '—'
  const n = Number(s)
  if (!Number.isFinite(n)) return '—'
  return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

/** '21,65%' a partir do percentual já formatado do DTO ('21,65'). null/vazio → '—'. */
export function fmtPct(s: string | null | undefined): string {
  if (s == null || s === '') return '—'
  return `${s}%`
}

// Fuso fixo: o servidor (Docker) roda em UTC e a tela é renderizada lá E no navegador — sem fuso
// explícito, um cálculo das 22h sairia com a data de amanhã e a hidratação discordaria do servidor.
const FUSO = 'America/Sao_Paulo'
const FMT_DATA = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: FUSO })
const FMT_DATA_HORA = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: FUSO,
})

// "YYYY-MM-DD" → "dd/mm/aaaa" (data pura, sem fuso); timestamp ISO → a data no fuso do escritório.
export function fmtData(iso: string | null | undefined): string {
  if (!iso) return '—'
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    const [a, m, d] = iso.split('-')
    return `${d}/${m}/${a}`
  }
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return FMT_DATA.format(d)
}

// timestamp ISO → "dd/mm/aaaa às hh:mm" no fuso do escritório.
export function fmtDataHora(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  const p = Object.fromEntries(FMT_DATA_HORA.formatToParts(d).map((x) => [x.type, x.value]))
  return `${p.day}/${p.month}/${p.year} às ${p.hour}:${p.minute}`
}

// ── Erros das RPCs da 0322 (nunca vazar o código cru pro usuário) ────────────────────────────────
const CAMPO_LABEL: Record<string, string> = {
  empresa_id: 'empresa',
  nome: 'nome do produto',
  simples_anexo: 'anexo do Simples',
  simples_rbt12: 'RBT12 do Simples',
  simples_modo_reforma: 'modo do Simples na reforma',
  preco_hoje: 'preço de hoje',
  lucro_alvo: 'lucro unitário-alvo',
  input_hash: 'hash do cálculo',
  // S4: campos que a RPC nomeia dentro de PARCELA_INVALIDA (o item do orçamento)
  natureza: 'natureza do item',
  descricao: 'descrição do item',
  ordem: 'ordem do item',
  // 'numero' = a RPC recusou uma conversão numérica do item (valor ou percentual com texto no meio)
  numero: 'um valor numérico (preço, lucro-alvo ou percentual)',
}

/** 'componentes[2].descricao' → 'descrição da linha 3'; demais via CAMPO_LABEL. */
function campoAmigavel(campo: string): string {
  const m = campo.match(/^componentes\[(\d+)\]\.(\w+)$/)
  if (m) {
    const nomes: Record<string, string> = { descricao: 'descrição', tipo: 'tipo' }
    return `${nomes[m[2]] ?? m[2]} da linha ${Number(m[1]) + 1}`
  }
  return CAMPO_LABEL[campo] ?? campo
}

export const RPC_ERROR_LABEL: Record<string, string> = {
  CASO_INVALIDO: 'Os dados do caso vieram malformados. Recarregue a página e tente novamente.',
  COMPONENTES_INVALIDOS: 'As linhas de custo vieram malformadas. Recarregue a página e tente novamente.',
  CAMPO_OBRIGATORIO: 'Preencha os campos obrigatórios.',
  REGIME_INVALIDO: 'Regime do vendedor inválido (use Simples, Presumido ou Real).',
  NATUREZA_OBRIGATORIA: 'Marque ao menos uma natureza para o caso.',
  NATUREZA_DESTINO_INVALIDA: 'Há linha de custo apontando para uma natureza que não é do caso.',
  CASO_NAO_ENCONTRADO: 'Caso não encontrado — pode ter sido removido.',
  CASO_ARQUIVADO: 'Este caso está arquivado e não pode mais ser alterado.',
  COLUNAS_INVALIDAS: 'O resultado do cálculo veio malformado. Tente recalcular.',
  AVISOS_INVALIDOS: 'Os avisos do cálculo vieram malformados. Tente recalcular.',
  // ── S4 (0328) — os 5 códigos das operações MISTAS. Sem estes, o usuário via o código cru da RPC.
  PARCELA_INVALIDA: 'Há um item do orçamento malformado (natureza, descrição, ordem ou um valor numérico). Revise os itens e tente de novo.',
  PARCELA_SEM_PRECO: 'Com o objetivo “manter o preço”, cada item do orçamento precisa do seu preço — é dele que sai o total.',
  // simétrico ao SEM_PRECO (§15.1): sem o alvo por item, cada item perseguiria o lucro TOTAL da nota
  PARCELA_SEM_LUCRO: 'Com o objetivo “manter o lucro”, cada item do orçamento precisa do seu lucro-alvo — é a soma deles que é o alvo da nota.',
  NATUREZA_SEM_PARCELA: 'Há natureza marcada na operação sem nenhum item do orçamento — adicione o item ou desmarque a natureza.',
  ENQUADRAMENTO_OBRIGATORIO: 'Escolha o enquadramento da operação mista: misturar serviço e mercadoria só reparte as bases quando o serviço é da lista da LC 116 COM ressalva.',
}

export function friendlyRpcError(code: string | undefined | null, campo?: string | null): string {
  if (!code) return 'Não foi possível concluir a operação.'
  if (code === 'CAMPO_OBRIGATORIO' && campo) return `Preencha o campo obrigatório: ${campoAmigavel(campo)}.`
  // S4: PARCELA_INVALIDA vem com o campo do item que falhou — dizer QUAL evita caçar item a item.
  if (code === 'PARCELA_INVALIDA' && campo) {
    return `Há um item do orçamento com problema em: ${campoAmigavel(campo)}. Revise os itens e tente de novo.`
  }
  return RPC_ERROR_LABEL[code] ?? `Não foi possível concluir a operação (${code}).`
}

// ── A INVERSA do fmtBRL/fmtPct (5a) ──────────────────────────────────────────────────────────────
// Mora AQUI, ao lado das funções que ela desfaz, e não em quem precisa dela: o defeito ALTA da
// auditoria da 5a (dinheiro negativo virando célula de TEXTO na planilha, prejuízo sumindo da soma do
// contador) nasceu de um parser ad-hoc que não conhecia o formato exato do `fmtBRL`. Enquanto a ida e
// a volta moram em arquivos diferentes, o segundo parser que alguém escrever repete o bug — é a mesma
// razão do E5 da §16.2, que proíbe duas implementações do `deltaPct`.
/**
 * 'R$ 291,12' → 291.12 · '-R$ 27,32' → -27.32 · '21,65%' → 21.65 · '+1,73%' → 1.73 ·
 * '(17,00%)' → 17 · '—' → null.
 *
 * Devolve `null` (nunca 0) para tudo que não seja número: é o que mantém a coluna em erro e a grandeza
 * ausente saindo como TEXTO, e não como um zero que o leitor somaria (§15.11 D1 / AC-512).
 *
 * O SINAL É LIDO ANTES E DEPOIS DO SÍMBOLO DA MOEDA. A moeda pt-BR do Intl imprime o menos ANTES do
 * 'R$' ('-R$ 27,32'), então um strip de 'R$' ancorado no começo da string não casava: todo dinheiro
 * NEGATIVO voltava `null`, virava célula de TEXTO sem numFmt e, como o tipo da linha sai dos valores,
 * arrastava a LINHA INTEIRA para texto. A coluna de lucro de um produto no vermelho não somava no
 * Excel: o prejuízo desaparecia da seleção do contador, em silêncio. É o defeito que o X2 lá em cima
 * existe para impedir.
 * O espaço da moeda do Intl é NBSP (U+00A0) e, em ICU novo, NARROW NBSP (U+202F) — o strip cobre os três.
 */
export function numeroPtBr(texto: string | null | undefined): number | null {
  if (texto == null) return null
  let limpo = texto
    .replace(/[\s\u00a0\u202f]/g, '')
    .replace(/^\((.*)\)$/, '$1')
    .replace(/%$/, '')
  let sinal = 1
  const comMoeda = /^([+-]?)R\$([+-]?)(.+)$/.exec(limpo)
  if (comMoeda) {
    if (comMoeda[1] === '-' || comMoeda[2] === '-') sinal = -1
    limpo = comMoeda[3]
  } else if (limpo.startsWith('-')) {
    sinal = -1
    limpo = limpo.slice(1)
  } else if (limpo.startsWith('+')) {
    limpo = limpo.slice(1)
  }
  if (!/^\d{1,3}(\.\d{3})*(,\d+)?$/.test(limpo) && !/^\d+(,\d+)?$/.test(limpo)) return null
  const n = Number(limpo.replace(/\./g, '').replace(',', '.'))
  if (!Number.isFinite(n)) return null
  // `sinal * 0` é -0, que `Object.is` (e o `toBe` do jest) distingue de 0 — e que o Excel mostraria
  // como "-R$ 0,00". Zero não tem sinal.
  return n === 0 ? 0 : sinal * n
}
