'use client'

// A TELA do caso (spec v2 §7, D6: UMA tela, 4 blocos, sem wizard) — comércio (1a) + indústria (2a §13)
// + serviço (3a §14).
// Bloco 1 Operação · Bloco 2 Componentes de custo (tabela inline) · Bloco 3 Matriz comercial &
// cliente · Bloco 4 Resultado (§6, do snapshot). Estado local em STRINGS cruas pt-BR (o parse fino
// é no servidor — parseValorBrl/percentParaRate); Money/Rate/bigint NUNCA chegam aqui (só DTOs de
// strings). Salvar = server action salvarCaso (motor + snapshot) → resultado local + router.refresh.
// Sem toast: erro inline role=alert (vermelho) + aviso (amber). Cantos retos.

import { Fragment, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Modal } from './Modal'
import { PickerNfeModal } from './PickerNfeModal'
import { arquivarCaso, recalcularCaso, salvarCaso, sugerirIcms } from '../actions'
import { operacaoNfeParaComponente, type ComponenteDeNfe, type OperacaoNfeRow } from '../_lib/nfe-adapter'
import {
  CLIENTE_TIPO_LABEL, FORNECEDOR_REGIME_LABEL, NATUREZA_LABEL, OBJETIVO_LABEL, REGIME_ITEM_LABEL,
  REGIME_LABEL, TIPO_COMPONENTE_LABEL, fmtBRL, fmtDataHora,
} from '../_lib/format'
import { ENQUADRAMENTO_MISTO_OPCOES } from '../_lib/types'
import type { PisCofinsRegime } from '../_lib/types'
import {
  GLIFO_TELA, causaSemNumero, montarLinhasResultado, resumoParaLista, spansDeSemNumero, textoDoRotulo,
  type CelulaResultado, type LinhaResultado,
} from '../_lib/resultado-linhas'
import { decidirSnapshot } from '../_lib/export-estado'
import type {
  CasoDetalhe, ClienteRegime, ClienteTipo, ColunaDTO, ComponenteDTO, EnquadramentoMisto,
  FornecedorRegime, Natureza, Objetivo, OrigemComponente, OrigemParcela, ParcelaDTO, PassoMemoriaDTO,
  RegimeItem, RegimeVendedor, ResultadoDTO, SimplesAnexo, SimplesModoReforma, TipoComponente,
} from '../_lib/types'

interface Props {
  detalhe: CasoDetalhe
  podeEditar: boolean
  /** Compras confirmadas da empresa (listarEntradasNfeDaEmpresa) — fonte do picker da 1b. */
  entradasNfe: { operacoes: OperacaoNfeRow[]; truncado: boolean }
  /** 5a: `precificacao:read`. Só governa a APARIÇÃO dos links — quem colar a URL ainda
   *  passa pela rota, que refaz a checagem e o gate do snapshot (§16.3). */
  podeExportar: boolean
  /** `ENGINE_VERSION_PRECO_OPERACAO`, vindo do servidor: importar `colunas.ts` aqui arrastaria o motor
   *  inteiro para o bundle do navegador só para ler uma string. */
  engineAtual: string
  /** Município assumido quando o caso não informa (configuração da instalação — vem do servidor). */
  municipioPadrao: { ibge: string; rotulo: string }
}

// ── Estilos do módulo (vocabulário do design system InovaSala — app/globals.css) ──────────────
const inputCls = 'campo'
const labelCls = 'rotulo'
const celCls = 'campo-celula'
const celNumCls = `${celCls} text-right tabular-nums`
const btnGhost = 'btn btn-secundario h-8'
const btnAccent = 'btn btn-primario'
const btnDanger = 'btn btn-perigo-cheio h-8'
const btnDangerGhost = 'btn btn-perigo h-8'
const alertaCls = 'alerta alerta-erro'
const avisoCls = 'alerta alerta-aviso'
const secaoCls = 'cartao p-5 sm:p-6 space-y-4'
const h2Cls = 'text-[0.9375rem] font-semibold text-[var(--fg)]'

// ── Conversores de exibição (puros, só strings — sem float no round-trip) ────────────────────────
/** Fração decimal do DTO ('0.05') → percentual pt-BR do input ('5'; '0.0365' → '3,65'). */
function fracaoParaPercentual(frac: string | null | undefined): string {
  if (frac == null || frac === '') return ''
  const [intPart, decPart = ''] = frac.split('.')
  const dec = decPart.padEnd(2, '0')
  const inteiro = (intPart + dec.slice(0, 2)).replace(/^0+(?=\d)/, '')
  const resto = dec.slice(2).replace(/0+$/, '')
  return resto ? `${inteiro},${resto}` : inteiro
}
/** Dinheiro do DTO ('1000.50') → input pt-BR ('1000,50'); null → ''. */
function moneyParaInput(s: string | null | undefined): string {
  return s == null || s === '' ? '' : s.replace('.', ',')
}
/**
 * S4 (§15.3): Σ EXATA de valores em R$ digitados ('23068,05') → string decimal do DTO ('26617.30').
 * Em CENTAVOS inteiros (BigInt), nunca float — mesma disciplina do Money do motor. É este total que vai
 * ao payload como preço/lucro do CASO no misto (derivados dos itens: "não há dois números a conciliar").
 * A normalização é a MESMA do parseValorBrl do servidor (vírgula = decimal e ponto = milhar; sem
 * vírgula, o ponto só é milhar no padrão de agrupamento) — se a tela somasse por outra regra, o total
 * exibido não seria o que o servidor calcula item a item.
 * Devolve null se QUALQUER valor estiver vazio ou malformado: total pela metade é pior que total nenhum.
 */
function somaValoresBrl(valores: string[]): string | null {
  if (valores.length === 0) return null
  let centavos = BigInt(0)
  for (const bruto of valores) {
    let v = bruto.trim().replace(/\s+/g, '').replace(/^r\$/i, '')
    if (v.includes(',')) v = v.replace(/\./g, '').replace(',', '.')
    else if (v.includes('.') && /^\d{1,3}(\.\d{3})+$/.test(v)) v = v.replace(/\./g, '')
    if (!/^\d{1,15}(\.\d{1,2})?$/.test(v)) return null
    const [int, dec = ''] = v.split('.')
    centavos += BigInt(int) * BigInt(100) + BigInt(dec.padEnd(2, '0'))
  }
  return `${centavos / BigInt(100)}.${(centavos % BigInt(100)).toString().padStart(2, '0')}`
}

// ── Linha de componente (estado local; shape do ComponenteInput em strings cruas) ────────────────
interface LinhaComponente {
  _key: string
  id?: string
  descricao: string
  tipo: TipoComponente
  natureza_destino: Natureza[] | null
  origem: OrigemComponente
  operacao_fiscal_id: string | null
  fornecedor_regime: FornecedorRegime
  regime_item: RegimeItem
  quantidade: string
  valor_bruto: string
  aliquota_rate: string
  tributos: { icms: string; icms_st: string; pis: string; cofins: string; ipi: string }
  com_ibscbs: boolean
  creditavel_hoje_override: boolean | null
  creditavel_reforma_override: boolean | null
  observacao: string
  /** Proveniência da NF (AC-113) — passthrough OPACO: viaja no estado e VOLTA no salvar (a RPC
   *  grava '{}' quando a chave falta, apagando o snapshot). Nunca parsear valores daqui. */
  origem_ref_json: Record<string, unknown>
}

function linhaDeDTO(c: ComponenteDTO): LinhaComponente {
  return {
    _key: c.id,
    id: c.id,
    descricao: c.descricao,
    tipo: c.tipo,
    natureza_destino: c.natureza_destino,
    origem: c.origem,
    operacao_fiscal_id: c.operacao_fiscal_id,
    fornecedor_regime: c.fornecedor_regime,
    regime_item: c.regime_item,
    quantidade: c.quantidade ?? '',
    valor_bruto: moneyParaInput(c.valor_bruto),
    aliquota_rate: fracaoParaPercentual(c.aliquota_rate),
    tributos: {
      icms: moneyParaInput(c.tributos.icms),
      icms_st: moneyParaInput(c.tributos.icms_st),
      pis: moneyParaInput(c.tributos.pis),
      cofins: moneyParaInput(c.tributos.cofins),
      ipi: moneyParaInput(c.tributos.ipi),
    },
    com_ibscbs: c.com_ibscbs,
    creditavel_hoje_override: c.creditavel_hoje_override,
    creditavel_reforma_override: c.creditavel_reforma_override,
    observacao: c.observacao ?? '',
    origem_ref_json: c.origem_ref_json,
  }
}

function novaLinha(key: string): LinhaComponente {
  return {
    _key: key,
    descricao: '',
    tipo: 'mercadoria_revenda',
    natureza_destino: null,
    origem: 'manual',
    operacao_fiscal_id: null,
    fornecedor_regime: 'REGULAR',
    regime_item: 'normal',
    quantidade: '',
    valor_bruto: '',
    aliquota_rate: '',
    tributos: { icms: '', icms_st: '', pis: '', cofins: '', ipi: '' },
    com_ibscbs: false,
    creditavel_hoje_override: null,
    creditavel_reforma_override: null,
    observacao: '',
    origem_ref_json: {}, // linha manual não tem proveniência ({} = sem snapshot, contrato da 0322)
  }
}

/**
 * ComponenteDeNfe (strings decimais canônicas do adapter) → linha do editor (strings pt-BR), com os
 * MESMOS conversores de linhaDeDTO — o que aparece ao adicionar é idêntico a reabrir a linha depois
 * de salvar. Campos que o adapter não opina (natureza/alíquota/overrides) seguem o default manual.
 */
function linhaDeNfe(c: ComponenteDeNfe, key: string): LinhaComponente {
  return {
    _key: key,
    descricao: c.descricao,
    tipo: c.tipo,
    natureza_destino: null,
    origem: c.origem,
    operacao_fiscal_id: c.operacao_fiscal_id,
    fornecedor_regime: c.fornecedor_regime,
    regime_item: c.regime_item,
    quantidade: c.quantidade ?? '',
    valor_bruto: moneyParaInput(c.valor_bruto),
    aliquota_rate: '',
    tributos: {
      icms: moneyParaInput(c.tributos.icms),
      icms_st: moneyParaInput(c.tributos.icms_st),
      pis: moneyParaInput(c.tributos.pis),
      cofins: moneyParaInput(c.tributos.cofins),
      ipi: moneyParaInput(c.tributos.ipi),
    },
    com_ibscbs: c.com_ibscbs,
    creditavel_hoje_override: null,
    creditavel_reforma_override: null,
    observacao: c.observacao,
    origem_ref_json: c.origem_ref_json,
  }
}

// ── S4 (§15.3) — linha de PARCELA: o ITEM do orçamento ("são itens separados lançados no orçamento,
// na proposta e na execução", Mauro 09-set). A `ordem` não mora aqui: é a POSIÇÃO na lista, emitida no
// montarRaw — assim arrastar/remover nunca deixa duas parcelas com a mesma chave (caso_id, ordem).
interface LinhaParcela {
  _key: string
  id?: string
  natureza: Natureza
  descricao: string
  preco_hoje: string
  /** keep_unit_profit: lucro-alvo DESTE item — simétrico ao preço (é dado do orçamento, §15.1) */
  lucro_alvo: string
  /** alíquotas PRÓPRIAS do item (duas mercadorias com NCM/ST diferentes são dois itens); '' = usa a do caso */
  icms_saida: string
  iss_saida: string
  ipi_saida: string
  is_rate: string
  simples_anexo: SimplesAnexo | ''
  lc116_subitem: string
  origem: OrigemParcela
  origem_ref_json: Record<string, unknown>
  observacao: string
}

function parcelaDeDTO(p: ParcelaDTO): LinhaParcela {
  return {
    _key: p.id,
    id: p.id,
    natureza: p.natureza,
    descricao: p.descricao,
    preco_hoje: moneyParaInput(p.preco_hoje),
    lucro_alvo: moneyParaInput(p.lucro_alvo),
    icms_saida: fracaoParaPercentual(p.icms_saida_rate),
    iss_saida: fracaoParaPercentual(p.iss_saida_rate),
    ipi_saida: fracaoParaPercentual(p.ipi_saida_rate),
    is_rate: fracaoParaPercentual(p.is_rate),
    simples_anexo: p.simples_anexo ?? '',
    lc116_subitem: p.lc116_subitem ?? '',
    origem: p.origem,
    origem_ref_json: p.origem_ref_json,
    observacao: p.observacao ?? '',
  }
}

const DESCRICAO_SUGERIDA: Record<Natureza, string> = {
  revenda: 'Mercadoria (edite)',
  fabricacao: 'Produto fabricado (edite)',
  servico: 'Serviço (edite)',
}

/** Anexo coerente com a natureza da receita (LC 123 art. 18 §4º) — SUGESTÃO, o usuário troca: serviço
 *  pode ser IV, ou V quando o Fator R fica abaixo de 28%. Só entra quando o vendedor é do Simples. */
const ANEXO_SUGERIDO: Record<Natureza, SimplesAnexo> = {
  revenda: 'I',
  fabricacao: 'II',
  servico: 'III',
}

function novaParcela(key: string, natureza: Natureza, ehSimples: boolean): LinhaParcela {
  return {
    _key: key,
    natureza,
    descricao: DESCRICAO_SUGERIDA[natureza],
    preco_hoje: '',
    lucro_alvo: '',
    icms_saida: '',
    iss_saida: '',
    ipi_saida: '',
    is_rate: '',
    simples_anexo: ehSimples ? ANEXO_SUGERIDO[natureza] : '',
    lc116_subitem: '',
    origem: 'manual', // a 4b traz 'orcamento'/'contabil' (as fontes que o Mauro nomeou)
    origem_ref_json: {},
    observacao: '',
  }
}

const NATUREZAS: Natureza[] = ['revenda', 'fabricacao', 'servico']
const REGIMES: RegimeVendedor[] = ['SIMPLES', 'PRESUMIDO', 'REAL']
const ANEXOS: SimplesAnexo[] = ['I', 'II', 'III', 'IV', 'V']
const OBJETIVOS: Objetivo[] = ['keep_margin_percent', 'keep_price', 'keep_unit_profit']
// Ordem do select: itens com crédito potencial (revenda 1a, insumo 2a, servico_tomado 3a) primeiro.
// S3 destravou o último tipo — a lista de futuros esvaziou e foi REMOVIDA (nada de optgroup morto).
const TIPOS_ATIVOS: TipoComponente[] = [
  'mercadoria_revenda', 'insumo', 'servico_tomado', 'mao_de_obra', 'despesa_direta', 'rateio_indireto',
  'tributo_nao_reformado',
]
const FORNECEDORES: FornecedorRegime[] = ['REGULAR', 'SIMPLES_POR_DENTRO', 'SIMPLES_POR_FORA']
const REGIMES_ITEM: RegimeItem[] = ['normal', 'st', 'monofasico', 'isento']
const CHAVES_TRIBUTO = [
  ['icms', 'ICMS'], ['icms_st', 'ICMS-ST'], ['pis', 'PIS'], ['cofins', 'COFINS'], ['ipi', 'IPI'],
] as const

function boolParaSel(v: boolean | null): '' | 'sim' | 'nao' {
  return v === null ? '' : v ? 'sim' : 'nao'
}
function selParaBool(v: string): boolean | null {
  return v === 'sim' ? true : v === 'nao' ? false : null
}

export function CasoEditor({ detalhe, podeEditar, entradasNfe, podeExportar, engineAtual, municipioPadrao }: Props) {
  const router = useRouter()
  const { caso, empresa } = detalhe
  const ro = !podeEditar

  const [pending, start] = useTransition()
  const [sugerindo, startSugerir] = useTransition()
  const [erro, setErro] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [resultado, setResultado] = useState<ResultadoDTO | null>(detalhe.ultimoResultado)

  // 5a (§16.3): o MESMO `decidirSnapshot` da rota e da lista. Depois de "Salvar e calcular" o snapshot
  // local é fresco por construção (foi o motor de agora que o produziu), então o `resultadoDesatualizado`
  // que veio do servidor deixa de valer — ele descreve o estado de antes do clique.
  const decisaoExport = decidirSnapshot({
    temSnapshot: resultado != null,
    desatualizado: resultado !== detalhe.ultimoResultado ? false : detalhe.resultadoDesatualizado,
    engineVersion: resultado?.engineVersion ?? null,
    engineAtual,
    casoFoiCalculado: detalhe.caso.input_hash != null,
  })
  const [arquivando, setArquivando] = useState(false)
  // Picker de NF-e (fatia 1b): 'upload' = aberto pelo botão "Enviar XML" (autofoco no arquivo).
  const [pickerAberto, setPickerAberto] = useState<false | 'lista' | 'upload'>(false)

  // Bloco 1 — Operação
  const [nome, setNome] = useState(caso.nome)
  const [unidade, setUnidade] = useState(caso.unidade ?? '')
  const [naturezas, setNaturezas] = useState<Natureza[]>(caso.naturezas)
  const [regime, setRegime] = useState<RegimeVendedor>(caso.regime_vendedor)
  const [anexo, setAnexo] = useState<SimplesAnexo>(caso.simples_anexo ?? 'I')
  const [rbt12, setRbt12] = useState(moneyParaInput(caso.simples_rbt12))
  const [modo, setModo] = useState<SimplesModoReforma | ''>(caso.simples_modo_reforma ?? '')
  const [ncm, setNcm] = useState(caso.ncm ?? '')
  const [cclasstrib, setCclasstrib] = useState(caso.cclasstrib ?? '')
  const [cst, setCst] = useState(caso.cst_ibscbs ?? '')
  const [municipioIbge, setMunicipioIbge] = useState(caso.municipio_ibge ?? '')

  // S4 — Itens do orçamento (parcelas) + enquadramento da mista. Vazio/'' no caso puro.
  const [parcelas, setParcelas] = useState<LinhaParcela[]>(caso.parcelas.map(parcelaDeDTO))
  const [enquadramento, setEnquadramento] = useState<EnquadramentoMisto | ''>(caso.enquadramento_misto ?? '')
  // §22 (DP-S3): TRÊS estados, e '' é um deles — "não informado", que mantém o aviso cobrando resposta.
  const [pisCofinsRegime, setPisCofinsRegime] = useState<PisCofinsRegime | ''>(caso.pis_cofins_regime ?? '')

  // Bloco 2 — Componentes (lista local em strings cruas)
  const [linhas, setLinhas] = useState<LinhaComponente[]>(detalhe.componentes.map(linhaDeDTO))
  const seq = useRef(0)

  // Bloco 3 — Matriz comercial & cliente (percentuais como o humano digita)
  const [comissao, setComissao] = useState(fracaoParaPercentual(caso.comissao_rate))
  const [taxaFinanceira, setTaxaFinanceira] = useState(fracaoParaPercentual(caso.taxa_financeira_rate))
  const [rateioFixas, setRateioFixas] = useState(fracaoParaPercentual(caso.rateio_fixas_rate))
  const [margemAlvo, setMargemAlvo] = useState(fracaoParaPercentual(caso.margem_alvo_rate))
  const [objetivo, setObjetivo] = useState<Objetivo>(caso.objetivo)
  const [precoHoje, setPrecoHoje] = useState(moneyParaInput(caso.preco_hoje))
  const [lucroAlvo, setLucroAlvo] = useState(moneyParaInput(caso.lucro_alvo))
  const [clienteTipo, setClienteTipo] = useState<ClienteTipo>(caso.cliente_tipo)
  const [clienteRegime, setClienteRegime] = useState<ClienteRegime>(caso.cliente_regime)
  const [clienteCredita, setClienteCredita] = useState(caso.cliente_credita_pis_cofins)
  const [clienteUf, setClienteUf] = useState(caso.cliente_uf ?? '')
  const [icmsSaida, setIcmsSaida] = useState(fracaoParaPercentual(caso.icms_saida_rate))
  // S2 (§13.3): saída do industrial — IPI só na fabricação; o IS também no serviço (§14.3). O estado
  // preserva o que o humano digitou (destravar a natureza de volta não perde o número); quem decide
  // se o valor VIAJA é o gate de natureza do montarRaw.
  const [ipiSaida, setIpiSaida] = useState(fracaoParaPercentual(caso.ipi_saida_rate))
  const [isRate, setIsRate] = useState(fracaoParaPercentual(caso.is_rate))
  // S3 (§14.3): ISS de saída — input visível SÓ com natureza serviço (molde do par IPI/IS acima)
  const [issSaida, setIssSaida] = useState(fracaoParaPercentual(caso.iss_saida_rate))
  const [creditoComprador, setCreditoComprador] = useState(fracaoParaPercentual(caso.credito_comprador_frac))
  const [repasseFornecedor, setRepasseFornecedor] = useState(fracaoParaPercentual(caso.repasse_fornecedor_frac))

  // Eixo do caso (§14.2, tri-estado): UMA condição governa "o campo aparece" e "o valor viaja no
  // payload". Separar as duas deixaria resíduo — campo escondido que segue no payload polui o
  // input_hash (AC-307) e pode virar LINHA DE PREÇO (um ICMS de 17% herdado de quando o caso era
  // comércio entraria INCLUDED num serviço acima do sublimite do Simples).
  const ehServico = naturezas.includes('servico')
  const ehFabricacao = naturezas.includes('fabricacao')
  // S4/§15.10 (bug latente achado pelo painel): o gate do ICMS era `!ehServico` — num caso
  // {revenda, servico} isso ZERAVA o ICMS da MERCADORIA. Quem destaca ICMS é a mercadoria, não a
  // ausência de serviço: o gate certo é ter revenda ou fabricação. Em caso puro o resultado é o mesmo
  // de antes (serviço puro esconde, comércio/indústria puros mostram) — a 1a/2a/3a não mudam.
  const ehMercadoria = naturezas.includes('revenda') || naturezas.includes('fabricacao')
  // Mista = 2+ naturezas na MESMA nota (§15.0): N operações puras, não um caso "de natureza mista".
  // Governa só o que é próprio da MISTURA de naturezas: o destino do custo (uma natureza marcada =
  // apropriação direta) e os avisos da mista. NÃO governa decompor — isso é ter ITENS (ver `temItens`).
  const ehMisto = new Set(naturezas).size > 1
  // §15.3: o que decide DECOMPOR é haver ITENS DE ORÇAMENTO — o mesmo predicado do motor
  // (`temItensDeOrcamento`), da run, da zod e da RPC. Enquanto a tela decidia por "2+ naturezas", o
  // cenário que a §15.3 nomeia (duas mercadorias com NCM/ST diferentes, cada uma com a sua alíquota) era
  // INALCANÇÁVEL pela tela, embora banco e motor já o suportassem.
  const temItens = parcelas.length > 0
  // As naturezas DOS ITENS — é delas que saem as perguntas da mistura (§15.2/§15.6), nunca das naturezas
  // marcadas no caso: só há duas bases a enquadrar quando existe item de serviço E item de mercadoria.
  const naturezasDosItens = new Set(parcelas.map((p) => p.natureza))
  const misturaDeFato = naturezasDosItens.size > 1
  // §15.2: só a mistura de serviço com mercadoria precisa ser enquadrada (é ela que pode ter duas bases).
  const exigeEnquadramento =
    naturezasDosItens.has('servico') && (naturezasDosItens.has('revenda') || naturezasDosItens.has('fabricacao'))
  // §15.3: HAVENDO ITENS, o preço (e o lucro-alvo) do CASO é DERIVADO — Σ dos itens. Não há dois números
  // a conciliar: o que o usuário digita é o item, e o total é consequência. null = algum item em branco.
  const totalPrecoItens = temItens ? somaValoresBrl(parcelas.map((p) => p.preco_hoje)) : null
  const totalLucroItens = temItens ? somaValoresBrl(parcelas.map((p) => p.lucro_alvo)) : null

  function atualizarLinha(i: number, patch: Partial<LinhaComponente>) {
    setLinhas((prev) => prev.map((l, j) => (j === i ? { ...l, ...patch } : l)))
  }
  function atualizarTributo(i: number, chave: keyof LinhaComponente['tributos'], valor: string) {
    setLinhas((prev) => prev.map((l, j) => (j === i ? { ...l, tributos: { ...l.tributos, [chave]: valor } } : l)))
  }
  function removerLinha(i: number) {
    setLinhas((prev) => prev.filter((_, j) => j !== i))
  }
  function adicionarLinha() {
    seq.current += 1
    setLinhas((prev) => [...prev, novaLinha(`nova-${seq.current}`)])
  }
  /** Operações escolhidas no picker → linhas origem='nfe' no fim da lista (adapter puro da 1b).
   *  S2/AC-207: caso com fabricação sugere `tipo='insumo'` via parâmetro do adapter (segue editável);
   *  S3: caso serviço idem — a compra de NF-e num caso serviço é material APLICADO na prestação. */
  function adicionarDaNfe(ops: OperacaoNfeRow[]) {
    const opts = naturezas.includes('fabricacao') || naturezas.includes('servico')
      ? { tipoSugerido: 'insumo' as const }
      : undefined
    const novas = ops.map((op) => {
      seq.current += 1
      return linhaDeNfe(operacaoNfeParaComponente(op, opts), `nfe-${seq.current}`)
    })
    setLinhas((prev) => [...prev, ...novas])
    setPickerAberto(false)
  }
  /** Virar SIMPLES com itens já lançados: cada item sem anexo ganha o SUGERIDO pela sua natureza. A
   *  zod exige o anexo por item no misto (§15.6) — sem esta sugestão o usuário levaria um erro por um
   *  campo que só apareceu no clique anterior. Item que JÁ tem anexo não é tocado. */
  function aoTrocarRegime(novo: RegimeVendedor) {
    setRegime(novo)
    if (novo !== 'SIMPLES') return
    setParcelas((prev) =>
      prev.map((p) => (p.simples_anexo ? p : { ...p, simples_anexo: ANEXO_SUGERIDO[p.natureza] })),
    )
  }

  function atualizarParcela(i: number, patch: Partial<LinhaParcela>) {
    setParcelas((prev) => prev.map((p, j) => (j === i ? { ...p, ...patch } : p)))
  }
  function removerParcela(i: number) {
    setParcelas((prev) => prev.filter((_, j) => j !== i))
  }
  function adicionarParcela(natureza: Natureza) {
    seq.current += 1
    setParcelas((prev) => [...prev, novaParcela(`item-${seq.current}`, natureza, regime === 'SIMPLES')])
  }
  /** S4 (§15.3): a que ITEM(NS) esta linha de custo pertence — dado de negócio ("existe a definição do
   *  que será adquirido para cada atividade"). Uma marcada = apropriação DIRETA (Lei 10.833 art. 3º
   *  §8º I); duas ou nenhuma = custo COMUM, rateado entre os itens. */
  function alternarDestino(i: number, n: Natureza) {
    setLinhas((prev) =>
      prev.map((l, j) => {
        if (j !== i) return l
        const atual = l.natureza_destino ?? []
        const proximo = atual.includes(n) ? atual.filter((x) => x !== n) : [...atual, n]
        return { ...l, natureza_destino: proximo.length > 0 ? proximo : null }
      }),
    )
  }
  /** Marcar/desmarcar natureza mexe nos ITENS do orçamento e nos destinos de custo: ao virar mista,
   *  cada natureza ganha o seu item (sem item não há o que decompor); ao desmarcar, os itens daquela
   *  natureza saem junto e as linhas de custo perdem o destino correspondente — órfão de natureza que
   *  o caso não tem faria a zod (e a RPC, NATUREZA_DESTINO_INVALIDA) recusarem o caso inteiro. */
  function toggleNatureza(n: Natureza) {
    const proximas = naturezas.includes(n) ? naturezas.filter((x) => x !== n) : [...naturezas, n]
    setNaturezas(proximas)
    const mantidos = parcelas.filter((p) => proximas.includes(p.natureza))
    const faltantes =
      proximas.length > 1 ? proximas.filter((nat) => !mantidos.some((p) => p.natureza === nat)) : []
    const novos = faltantes.map((nat) => {
      seq.current += 1
      return novaParcela(`item-${seq.current}`, nat, regime === 'SIMPLES')
    })
    setParcelas([...mantidos, ...novos])
    setLinhas((prev) =>
      prev.map((l) => {
        if (!l.natureza_destino) return l
        const destino = l.natureza_destino.filter((x) => proximas.includes(x))
        return destino.length === l.natureza_destino.length
          ? l
          : { ...l, natureza_destino: destino.length > 0 ? destino : null }
      }),
    )
  }

  /** Form → shape do CasoInput (strings cruas pt-BR; parse fino é no servidor). */
  function montarRaw(): unknown {
    return {
      empresa_id: caso.empresa_id,
      regime_vendedor: regime,
      simples_anexo: regime === 'SIMPLES' ? anexo : null,
      simples_rbt12: regime === 'SIMPLES' ? rbt12.trim() : null,
      simples_modo_reforma: regime === 'SIMPLES' ? modo || null : null,
      nome: nome.trim(),
      descricao: caso.descricao, // sem UI na 1a — preserva o persistido
      unidade: unidade.trim() || null,
      naturezas,
      ncm: ncm.trim() || null,
      nbs: caso.nbs, // sem UI na 3a (a consulta IBS/CBS usa cClassTrib/CST/município, §14.1) — preserva o persistido
      cclasstrib: cclasstrib.trim() || null,
      cst_ibscbs: cst.trim() || null,
      municipio_ibge: municipioIbge.trim() || null,
      comissao: comissao.trim(),
      taxa_financeira: taxaFinanceira.trim(),
      rateio_fixas: rateioFixas.trim(),
      margem_alvo: margemAlvo.trim(),
      objetivo,
      // S4/§15.3: HAVENDO ITENS, o preço e o lucro-alvo do caso são DERIVADOS (Σ dos itens) — a tela
      // manda a soma exata em vez de um segundo número digitado, e a RPC deriva os dois do mesmo jeito
      // (mesma guarda: só deriva com TODO item preenchido). Caso SEM itens: o campo do caso, exatamente
      // como na 1a/2a/3a.
      preco_hoje: temItens ? totalPrecoItens : precoHoje.trim() || null,
      lucro_alvo: temItens ? totalLucroItens : lucroAlvo.trim() || null,
      cliente_tipo: clienteTipo,
      cliente_regime: clienteRegime,
      cliente_credita_pis_cofins: clienteCredita,
      cliente_uf: clienteUf.trim() || null,
      // Percentuais de saída: colunas NOT NULL (0322/0324/0326) — quando a natureza que HABILITA o
      // campo não está marcada, viaja '0' (0 = linha filtrada no motor), nunca o resíduo do estado.
      // O prestador não é contribuinte de ICMS/IPI (§14.2); o Seletivo alcança indústria E serviços.
      // S4/§15.10: o ICMS é habilitado pela MERCADORIA (revenda/fabricação), não pela ausência de
      // serviço — no misto {revenda, servico} o gate antigo zerava o ICMS da mercadoria.
      icms_saida: ehMercadoria ? icmsSaida.trim() : '0',
      ipi_saida: ehFabricacao ? ipiSaida.trim() : '0',
      is_rate: ehFabricacao || ehServico ? isRate.trim() : '0',
      iss_saida: ehServico ? issSaida.trim() : '0',
      credito_comprador: creditoComprador.trim(),
      repasse_fornecedor: repasseFornecedor.trim(),
      anos_ref: caso.anos_ref, // sem UI na 1a — default [2027, 2033] da 0322
      // S4: os itens viajam como estão na lista — apagar todos manda [] e o caso volta a ser 1a/2a/3a
      // (nada de item órfão sobrando no banco). A `ordem` é a POSIÇÃO na lista.
      parcelas: parcelas.map((p, i) => {
        const itemServico = p.natureza === 'servico'
        const itemMercadoria = p.natureza === 'revenda' || p.natureza === 'fabricacao'
        return {
          ...(p.id ? { id: p.id } : {}),
          ordem: i,
          natureza: p.natureza,
          descricao: p.descricao.trim(),
          preco_hoje: p.preco_hoje.trim() || null,
          lucro_alvo: p.lucro_alvo.trim() || null,
          // AUSÊNCIA ≠ ZERO: em branco viaja NULL e a HERANÇA acontece no motor (`parcela.X ??
          // caso.X`), que é onde ela está documentada — copiar a alíquota do caso aqui apagaria a
          // diferença entre "usa a do caso" e "isento neste item" antes mesmo do banco.
          // '0' EXPLÍCITO quando o tributo não alcança a natureza DO ITEM: aí a isenção é a
          // resposta certa, e herdar seria pôr ICMS na instalação (a bitributação do §15.0).
          icms_saida: itemMercadoria ? p.icms_saida.trim() || null : '0',
          iss_saida: itemServico ? p.iss_saida.trim() || null : '0',
          ipi_saida: p.natureza === 'fabricacao' ? p.ipi_saida.trim() || null : '0',
          is_rate: p.natureza === 'fabricacao' || itemServico ? p.is_rate.trim() || null : '0',
          simples_anexo: regime === 'SIMPLES' ? p.simples_anexo || null : null,
          lc116_subitem: itemServico ? p.lc116_subitem.trim() || null : null,
          origem: p.origem,
          origem_ref_json: p.origem_ref_json,
          observacao: p.observacao.trim() || null,
        }
      }),
      enquadramento_misto: exigeEnquadramento ? enquadramento || null : null,
      // SÓ no Lucro Real: no Presumido a cumulatividade já é a regra e no Simples nada disso se aplica
      // (§4.1). Trocar de regime limpa a resposta em vez de deixá-la escondida num caso onde não vale.
      pis_cofins_regime: regime === 'REAL' ? pisCofinsRegime || null : null,
      componentes: linhas.map((l) => ({
        ...(l.id ? { id: l.id } : {}),
        descricao: l.descricao.trim(),
        tipo: l.tipo,
        natureza_destino: l.natureza_destino,
        origem: l.origem,
        operacao_fiscal_id: l.operacao_fiscal_id,
        // AC-113: proveniência VERBATIM de volta no salvar — sem isto a RPC (DELETE+REINSERT)
        // grava '{}' e apaga o snapshot da NF a cada save.
        origem_ref_json: l.origem_ref_json,
        fornecedor_regime: l.fornecedor_regime,
        regime_item: l.regime_item,
        quantidade: l.quantidade.trim() || null,
        // BR-103: no tributo não reformado a carga vem da alíquota; o valor da linha é 0
        valor_bruto: l.tipo === 'tributo_nao_reformado' ? '0' : l.valor_bruto.trim(),
        tributos: {
          icms: l.tributos.icms.trim() || null,
          icms_st: l.tributos.icms_st.trim() || null,
          pis: l.tributos.pis.trim() || null,
          cofins: l.tributos.cofins.trim() || null,
          ipi: l.tributos.ipi.trim() || null,
        },
        aliquota_rate: l.aliquota_rate.trim() || null,
        com_ibscbs: l.com_ibscbs,
        creditavel_hoje_override: l.creditavel_hoje_override,
        creditavel_reforma_override: l.creditavel_reforma_override,
        observacao: l.observacao.trim() || null,
      })),
    }
  }

  function onSalvar(e: React.FormEvent) {
    e.preventDefault()
    setErro(null)
    setAviso(null)
    if (naturezas.length === 0) return setErro('Marque ao menos uma natureza para o caso.')
    if (linhas.length === 0) return setErro('Adicione ao menos um componente de custo.')
    start(async () => {
      const r = await salvarCaso(caso.id, montarRaw())
      if (!r.ok) return setErro(r.error ?? 'Não foi possível salvar o caso.')
      if (r.resultado) setResultado(r.resultado)
      if (r.error) setAviso(r.error) // salvo, mas a Calculadora falhou / cálculo pendente
      router.refresh()
    })
  }

  function onRecalcular() {
    setErro(null)
    setAviso(null)
    start(async () => {
      const r = await recalcularCaso(caso.id)
      if (!r.ok) return setErro(r.error ?? 'Não foi possível recalcular.')
      if (r.resultado) setResultado(r.resultado)
      if (r.error) setAviso(r.error)
      router.refresh()
    })
  }

  function onArquivar() {
    setErro(null)
    setAviso(null)
    start(async () => {
      const r = await arquivarCaso(caso.id)
      if (r.error) return setErro(r.error)
      setArquivando(false) // fecha o modal SÓ no sucesso
      router.refresh()
    })
  }

  function onSugerirIcms() {
    setErro(null)
    setAviso(null)
    startSugerir(async () => {
      const r = await sugerirIcms({
        uf_origem: empresa?.estado ?? null,
        uf_destino: clienteUf.trim() || null,
        cliente_tipo: clienteTipo,
        ncm: ncm.trim() || null,
      })
      if (r.error) return setErro(r.error)
      if (r.sugestao == null) return setAviso('Sem sugestão de ICMS para os dados informados — preencha manualmente.')
      setIcmsSaida(r.sugestao)
    })
  }

  // Resumo do último cálculo no TOPO: quem abre um caso já calculado quer o número, não o formulário —
  // e o resultado completo mora no fim da página, depois dos três blocos de entrada. Mesma regra da lista
  // (`resumoParaLista`): sem número honesto, sai o chip que diz por quê, nunca um número velho.
  const resumo = resultado
    ? resumoParaLista({
        casoInputHash: resultado === detalhe.ultimoResultado ? detalhe.caso.input_hash : resultado.inputHash,
        resultado,
        engineAtual,
      })
    : null
  const exportaPdf = podeExportar && decisaoExport.podeExportar

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {resultado ? (
          // min-w: no celular o resumo ocupa a linha toda e os botões de Recalcular/Arquivar descem.
          <div className="cartao flex min-w-[min(100%,36rem)] flex-1 flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3">
            <div className="text-sm">
              <div className="text-xs text-[var(--muted)]">Último cálculo</div>
              <div className="font-medium tabular-nums">{fmtDataHora(resultado.calculatedAt)}</div>
            </div>
            {resumo?.mostraNumero ? (
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm tabular-nums">
                <span className="text-[var(--muted)]">Nota hoje</span>
                <strong className="font-semibold">{fmtBRL(resumo.totalHoje)}</strong>
                {resumo.anoFinal != null && (
                  <>
                    <span className="text-[var(--muted)]">→ em {resumo.anoFinal}</span>
                    <strong className="font-semibold">{fmtBRL(resumo.totalFinal)}</strong>
                  </>
                )}
                {resumo.deltaPct && <span className="text-[var(--muted)]">({resumo.deltaPct})</span>}
              </div>
            ) : (
              resumo?.chip && <span className="selo selo-aviso">{resumo.chip}</span>
            )}
            <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
              <a href="#resultado" className="btn btn-secundario h-8">Ver resultado</a>
              {exportaPdf && (
                <a href={`/precificacao/${caso.id}/export?formato=pdf`} className="btn btn-fantasma h-8">Exportar PDF</a>
              )}
              <a href={`/precificacao/${caso.id}/historico`} className="btn btn-fantasma h-8">Histórico</a>
            </div>
          </div>
        ) : (
          <p className="text-sm text-[var(--muted)]">
            Ainda sem cálculo — preencha os blocos abaixo e clique em “Salvar e calcular”.
          </p>
        )}
        {podeEditar && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className={btnGhost}
              disabled={pending}
              title="Recalcula com os dados JÁ SALVOS (edições não salvas não entram)"
              onClick={onRecalcular}
            >
              {pending ? 'Calculando…' : 'Recalcular'}
            </button>
            <button type="button" className={btnDangerGhost} disabled={pending} onClick={() => setArquivando(true)}>
              Arquivar…
            </button>
          </div>
        )}
      </div>
      {!podeEditar && (
        <p className="text-xs text-[var(--muted)]">
          Somente leitura — edição indisponível (caso arquivado ou sem permissão de edição).
        </p>
      )}

      <form onSubmit={onSalvar} className="space-y-5">
        {/* ── Bloco 1 · Operação ─────────────────────────────────────────────── */}
        <section className={secaoCls}>
          <h2 className={h2Cls}>1 · Operação</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label htmlFor="prec-nome" className={labelCls}>Nome do produto</label>
              <input id="prec-nome" className={inputCls} value={nome} onChange={(e) => setNome(e.target.value)} maxLength={200} disabled={ro} />
            </div>
            <div>
              <label htmlFor="prec-unidade" className={labelCls}>Unidade (opcional)</label>
              <input id="prec-unidade" className={inputCls} placeholder="un, cx, kg" value={unidade} onChange={(e) => setUnidade(e.target.value)} maxLength={40} disabled={ro} />
            </div>
            <div>
              <label htmlFor="prec-ncm" className={labelCls}>NCM (opcional)</label>
              <input id="prec-ncm" className={inputCls} placeholder="Ex.: 7318.15.00" value={ncm} onChange={(e) => setNcm(e.target.value)} maxLength={20} disabled={ro} />
            </div>
          </div>

          <div>
            <span className={labelCls}>Naturezas da operação</span>
            <div className="flex flex-wrap items-center gap-4">
              {/* S3 destravou as 3 (checkboxes múltiplos por design, D1); combinações MISTAS seguem
                  barradas pela zod com mensagem clara — o bloqueio não é da UI. */}
              {NATUREZAS.map((n) => (
                <label key={n} className="flex items-center gap-1.5 text-sm text-[var(--fg)]">
                  <input
                    type="checkbox"
                    checked={naturezas.includes(n)}
                    disabled={ro}
                    onChange={() => toggleNatureza(n)}
                  />
                  {NATUREZA_LABEL[n]}
                </label>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="prec-regime" className={labelCls}>Regime do vendedor</label>
              <select id="prec-regime" className={inputCls} value={regime} onChange={(e) => aoTrocarRegime(e.target.value as RegimeVendedor)} disabled={ro}>
                {REGIMES.map((r) => (
                  <option key={r} value={r}>{REGIME_LABEL[r]}</option>
                ))}
              </select>
            </div>
            {/* §22 (DP-S3): só aparece no Lucro Real — é o único regime em que a cumulatividade é uma
                PERGUNTA. O sistema não classifica por você: a lista do art. 10 é ajuda de leitura, e a
                resposta que vale é a sua. */}
            {regime === 'REAL' && (
              <div>
                <label htmlFor="prec-piscofins-regime" className={labelCls}>PIS/COFINS da receita</label>
                <select
                  id="prec-piscofins-regime"
                  className={inputCls}
                  value={pisCofinsRegime}
                  onChange={(e) => setPisCofinsRegime(e.target.value as PisCofinsRegime | '')}
                  disabled={ro}
                >
                  <option value="">— Não informado —</option>
                  <option value="nao_cumulativo">Não-cumulativo (9,25%, com crédito)</option>
                  <option value="cumulativo">Cumulativo (3,65%, sem crédito)</option>
                </select>
                <p className="mt-1 text-[11px] text-[var(--muted)]">
                  O art. 10 da Lei 10.833 mantém <strong>cumulativas</strong> várias receitas de serviço:
                  telecom, saúde, educação, call center, hotelaria, TI/software, construção por empreitada,
                  transporte coletivo, agências de viagem. Enquanto não informado, o cálculo assume
                  não-cumulativo <em>e avisa</em> — o enquadramento é seu, não do sistema.
                </p>
              </div>
            )}
          </div>

          {regime === 'SIMPLES' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border border-[var(--border)] bg-[var(--surface)] p-3">
              <div>
                <label htmlFor="prec-simples-anexo" className={labelCls}>Anexo do Simples</label>
                <select id="prec-simples-anexo" className={inputCls} value={anexo} onChange={(e) => setAnexo(e.target.value as SimplesAnexo)} disabled={ro}>
                  {ANEXOS.map((a) => (
                    <option key={a} value={a}>Anexo {a}</option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-[var(--muted)]">
                  Comércio = Anexo I · indústria = Anexo II · serviço = Anexo III (Fator R &lt; 28% → Anexo V).
                </p>
              </div>
              <div>
                <label htmlFor="prec-simples-rbt12" className={labelCls}>RBT12 (R$)</label>
                <input id="prec-simples-rbt12" inputMode="decimal" placeholder="480000,00" className={inputCls} value={rbt12} onChange={(e) => setRbt12(e.target.value)} disabled={ro} />
              </div>
              <div>
                <label htmlFor="prec-simples-modo" className={labelCls}>Modo na reforma</label>
                <select id="prec-simples-modo" className={inputCls} value={modo} onChange={(e) => setModo(e.target.value as SimplesModoReforma | '')} disabled={ro}>
                  <option value="">— Escolha —</option>
                  <option value="por_dentro">Por dentro (DAS mantém IBS/CBS)</option>
                  <option value="por_fora">Por fora (IBS/CBS destacado na nota)</option>
                </select>
                <p className="mt-1 text-[11px] text-[var(--muted)]">
                  LC 214 art. 41: “por dentro” preserva a carga do DAS (o preço não muda); “por fora”
                  destaca IBS/CBS e dá crédito cheio ao comprador.
                </p>
              </div>
            </div>
          )}

          <details className="text-sm">
            <summary className="cursor-pointer text-xs text-[var(--muted)] select-none">Classificação (avançado)</summary>
            <div className="mt-2 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="prec-cclasstrib" className={labelCls}>cClassTrib</label>
                <input id="prec-cclasstrib" className={inputCls} placeholder="000001 (padrão)" value={cclasstrib} onChange={(e) => setCclasstrib(e.target.value)} maxLength={20} disabled={ro} />
              </div>
              <div>
                <label htmlFor="prec-cst" className={labelCls}>CST IBS/CBS</label>
                <input id="prec-cst" className={inputCls} placeholder="000 (padrão)" value={cst} onChange={(e) => setCst(e.target.value)} maxLength={10} disabled={ro} />
              </div>
              <div>
                <label htmlFor="prec-municipio" className={labelCls}>Município (IBGE)</label>
                <input id="prec-municipio" inputMode="numeric" className={inputCls} placeholder={`${municipioPadrao.ibge} (padrão: ${municipioPadrao.rotulo})`} value={municipioIbge} onChange={(e) => setMunicipioIbge(e.target.value)} maxLength={10} disabled={ro} />
              </div>
            </div>
            <p className="mt-1 text-[11px] text-[var(--muted)]">
              Insumos de consulta da Calculadora oficial de IBS/CBS. Em branco usa o padrão
              (tributação integral; {municipioPadrao.rotulo}).
            </p>
          </details>
        </section>

        {/* ── S4 · Itens do orçamento (§15.3) — SEMPRE disponível: o que decide decompor é haver item,
            não haver 2+ naturezas. Lista vazia = caso puro, o caminho da 1a/2a/3a intocado. ───────── */}
        <section className={secaoCls}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className={h2Cls}>Itens do orçamento</h2>
            {podeEditar && naturezas.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                {naturezas.length === 1 ? (
                  <button type="button" className={btnGhost} onClick={() => adicionarParcela(naturezas[0])}>
                    + Adicionar item
                  </button>
                ) : (
                  naturezas.map((n) => (
                    <button key={n} type="button" className={btnGhost} onClick={() => adicionarParcela(n)}>
                      + {NATUREZA_LABEL[n]}
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
          <p className="text-xs text-[var(--muted)]">
            Lance aqui os itens como eles saem do orçamento e da proposta: cada um é precificado com a
            sua régua (ICMS na mercadoria, ISS no serviço; duas mercadorias com NCM diferente são dois
            itens, cada uma com a sua alíquota) e o preço final é a soma. Alíquota em branco usa a do
            caso e 0 é isenção deste item. <strong>Uma operação de item único não precisa detalhar</strong> —
            deixe a lista vazia e o caso é precificado como sempre, pelos dados do bloco abaixo.
          </p>

          {exigeEnquadramento && (
            <div className="border border-[var(--border)] bg-[var(--surface)] p-3 space-y-2">
              <div>
                <label htmlFor="prec-enquadramento" className={labelCls}>Enquadramento da operação mista</label>
                <select
                  id="prec-enquadramento"
                  className={inputCls}
                  value={enquadramento}
                  onChange={(e) => setEnquadramento(e.target.value as EnquadramentoMisto | '')}
                  disabled={ro}
                >
                  <option value="">— Escolha —</option>
                  {ENQUADRAMENTO_MISTO_OPCOES.map((o) => (
                    <option key={o.valor} value={o.valor}>{o.rotulo}</option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-[var(--muted)]">
                  Misturar serviço e mercadoria não implica repartir: separar bases só é lícito com
                  serviço da lista da LC 116 <strong>com ressalva</strong>. O sistema não classifica por
                  você — a sua resposta fica registrada na memória (é a defesa em fiscalização).
                </p>
              </div>
              <details className="text-sm">
                <summary className="cursor-pointer text-xs text-[var(--muted)] select-none">
                  O que cada enquadramento faz
                </summary>
                <ul className="mt-2 space-y-1.5">
                  {ENQUADRAMENTO_MISTO_OPCOES.map((o) => (
                    <li key={o.valor} className="text-[11px] text-[var(--muted)]">
                      <span className="font-semibold text-[var(--fg)]">{o.rotulo}:</span> {o.explicacao}
                    </li>
                  ))}
                </ul>
              </details>
            </div>
          )}

          {parcelas.length === 0 ? (
            <p className="text-sm text-[var(--muted)]">
              {ehMisto
                ? 'Nenhum item — na operação mista é preciso ao menos um item por natureza marcada.'
                : 'Nenhum item — o caso é precificado como uma operação única, pelos dados dos blocos abaixo.'}
            </p>
          ) : (
            <div className="space-y-3">
              {parcelas.map((p, i) => {
                const itemServico = p.natureza === 'servico'
                const itemMercadoria = p.natureza === 'revenda' || p.natureza === 'fabricacao'
                return (
                  <div key={p._key} className="border border-[var(--border)] bg-[var(--surface)] p-3 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
                        Item {i + 1}
                      </span>
                      {podeEditar && (
                        <button
                          type="button"
                          aria-label={`Remover item ${i + 1}`}
                          title="Remover item do orçamento"
                          className="border border-[var(--border)] px-2 py-1 text-sm text-[var(--muted)] hover:text-[var(--err-fg)] hover:bg-[var(--surface-2)] rounded-md transition"
                          onClick={() => removerParcela(i)}
                        >
                          ×
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div className="sm:col-span-2">
                        <label htmlFor={`prec-parcela-descricao-${i}`} className={labelCls}>Descrição do item</label>
                        <input
                          id={`prec-parcela-descricao-${i}`}
                          className={celCls}
                          placeholder="Ex.: Máquina modelo X"
                          value={p.descricao}
                          onChange={(e) => atualizarParcela(i, { descricao: e.target.value })}
                          maxLength={200}
                          disabled={ro}
                        />
                      </div>
                      <div>
                        <label htmlFor={`prec-parcela-natureza-${i}`} className={labelCls}>Natureza do item</label>
                        <select
                          id={`prec-parcela-natureza-${i}`}
                          className={celCls}
                          value={p.natureza}
                          onChange={(e) => {
                            // trocar a natureza do item re-sugere o anexo coerente (LC 123 art. 18
                            // §4º) — segue editável: serviço pode ser IV, ou V com Fator R < 28%
                            const natureza = e.target.value as Natureza
                            atualizarParcela(i, {
                              natureza,
                              ...(regime === 'SIMPLES' ? { simples_anexo: ANEXO_SUGERIDO[natureza] } : {}),
                            })
                          }}
                          disabled={ro}
                        >
                          {naturezas.map((n) => (
                            <option key={n} value={n}>{NATUREZA_LABEL[n]}</option>
                          ))}
                        </select>
                      </div>
                      {objetivo === 'keep_price' && (
                        <div>
                          <label htmlFor={`prec-parcela-preco-${i}`} className={labelCls}>Preço do item (R$)</label>
                          <input
                            id={`prec-parcela-preco-${i}`}
                            inputMode="decimal"
                            placeholder="23068,05"
                            className={celNumCls}
                            value={p.preco_hoje}
                            onChange={(e) => atualizarParcela(i, { preco_hoje: e.target.value })}
                            disabled={ro}
                          />
                          <p className="mt-1 text-[11px] text-[var(--muted)]">Como está na proposta.</p>
                        </div>
                      )}
                      {/* Simétrico ao preço (§15.1): com "manter o lucro", o alvo é DO ITEM. Sem ele
                          o cálculo do item morre em OBJETIVO_SEM_PARAMETRO — o alvo do caso não
                          serve de resposta para dois itens de réguas diferentes. */}
                      {objetivo === 'keep_unit_profit' && (
                        <div>
                          <label htmlFor={`prec-parcela-lucro-${i}`} className={labelCls}>Lucro-alvo do item (R$)</label>
                          <input
                            id={`prec-parcela-lucro-${i}`}
                            inputMode="decimal"
                            placeholder="4613,61"
                            className={celNumCls}
                            value={p.lucro_alvo}
                            onChange={(e) => atualizarParcela(i, { lucro_alvo: e.target.value })}
                            disabled={ro}
                          />
                          <p className="mt-1 text-[11px] text-[var(--muted)]">
                            Quanto este item precisa deixar de lucro.
                          </p>
                        </div>
                      )}
                    </div>
                    <p className="text-[11px] text-[var(--muted)]">
                      Alíquotas do item: <strong>em branco = usa a do caso</strong>; <strong>0 = isento
                      neste item</strong>. Deixar em branco não zera nada — quem não aparece aqui é
                      porque o tributo não alcança a natureza do item.
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {/* Alíquotas DO ITEM: aparecem pela natureza DELE, não pela do caso — é isso que
                          faz o ICMS ficar na mercadoria e o ISS no serviço na MESMA nota. O branco
                          viaja NULL (ausência ≠ zero) e a herança é feita no motor. */}
                      {itemMercadoria && (
                        <div>
                          <label htmlFor={`prec-parcela-icms-${i}`} className={labelCls}>ICMS (%)</label>
                          <input
                            id={`prec-parcela-icms-${i}`}
                            inputMode="decimal"
                            placeholder="usa a do caso"
                            className={celNumCls}
                            value={p.icms_saida}
                            onChange={(e) => atualizarParcela(i, { icms_saida: e.target.value })}
                            disabled={ro}
                          />
                        </div>
                      )}
                      {itemServico && (
                        <div>
                          <label htmlFor={`prec-parcela-iss-${i}`} className={labelCls}>ISS (%)</label>
                          <input
                            id={`prec-parcela-iss-${i}`}
                            inputMode="decimal"
                            placeholder="usa a do caso"
                            className={celNumCls}
                            value={p.iss_saida}
                            onChange={(e) => atualizarParcela(i, { iss_saida: e.target.value })}
                            disabled={ro}
                          />
                        </div>
                      )}
                      {p.natureza === 'fabricacao' && (
                        <div>
                          <label htmlFor={`prec-parcela-ipi-${i}`} className={labelCls}>IPI (%)</label>
                          <input
                            id={`prec-parcela-ipi-${i}`}
                            inputMode="decimal"
                            placeholder="usa a do caso"
                            className={celNumCls}
                            value={p.ipi_saida}
                            onChange={(e) => atualizarParcela(i, { ipi_saida: e.target.value })}
                            disabled={ro}
                          />
                        </div>
                      )}
                      {(p.natureza === 'fabricacao' || itemServico) && (
                        <div>
                          <label htmlFor={`prec-parcela-is-${i}`} className={labelCls}>IS (%)</label>
                          <input
                            id={`prec-parcela-is-${i}`}
                            inputMode="decimal"
                            placeholder="usa a do caso"
                            className={celNumCls}
                            value={p.is_rate}
                            onChange={(e) => atualizarParcela(i, { is_rate: e.target.value })}
                            disabled={ro}
                          />
                        </div>
                      )}
                      {regime === 'SIMPLES' && (
                        <div>
                          <label htmlFor={`prec-parcela-anexo-${i}`} className={labelCls}>Anexo do item</label>
                          <select
                            id={`prec-parcela-anexo-${i}`}
                            className={celCls}
                            value={p.simples_anexo}
                            onChange={(e) => atualizarParcela(i, { simples_anexo: e.target.value as SimplesAnexo | '' })}
                            disabled={ro}
                          >
                            {/* §15.6: sem "anexo do caso" — herdar aqui poria a instalação no Anexo I
                                do comércio. A tela SUGERE o coerente com a natureza e a zod exige
                                uma escolha; o Fator R pode levar o serviço p/ o IV ou o V. */}
                            <option value="">— Escolha —</option>
                            {ANEXOS.map((a) => (
                              <option key={a} value={a}>Anexo {a}</option>
                            ))}
                          </select>
                          <p className="mt-1 text-[11px] text-[var(--muted)]">Obrigatório: a receita deste item tem o seu anexo.</p>
                        </div>
                      )}
                      {itemServico && (
                        <div>
                          <label htmlFor={`prec-parcela-lc116-${i}`} className={labelCls}>Subitem da LC 116</label>
                          <input
                            id={`prec-parcela-lc116-${i}`}
                            className={celCls}
                            placeholder="Ex.: 14.01"
                            value={p.lc116_subitem}
                            onChange={(e) => atualizarParcela(i, { lc116_subitem: e.target.value })}
                            maxLength={20}
                            disabled={ro}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {/* Avisos da MISTURA de naturezas (o mesmo gate do motor, `ehMistoDeFato`): numa nota de
              duas mercadorias eles seriam ruído — nada ali empurra a faixa do outro anexo. */}
          {misturaDeFato && regime === 'SIMPLES' && (
            <p className={avisoCls}>
              Simples com receitas de anexos diferentes: a segregação por atividade é por item (LC 123
              art. 18 §4º), mas a RBT12 é ÚNICA (§1º-A) — acrescentar receita de serviço a um comércio
              empurra a faixa e encarece TAMBÉM o DAS da mercadoria.
            </p>
          )}
          {misturaDeFato && (
            <p className={avisoCls}>
              Retenções na fonte (ISS retido — LC 116 art. 6º; IRRF/CSRF — Lei 10.833 art. 30) não são
              tratadas em nenhuma parte deste módulo, e a operação mista as torna frequentes: confira à
              parte antes de fechar o preço.
            </p>
          )}
        </section>

        {/* ── Bloco 2 · Componentes de custo ─────────────────────────────────── */}
        <section className={secaoCls}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className={h2Cls}>2 · Componentes de custo</h2>
            {podeEditar && (
              <div className="flex flex-wrap items-center gap-2">
                {/* Fatia 1b: os dois abrem o MESMO picker — "Enviar XML" só muda o foco p/ o upload */}
                <button
                  type="button"
                  className={btnGhost}
                  title="Escolher compras já ingeridas nas análises da empresa"
                  onClick={() => setPickerAberto('lista')}
                >
                  Adicionar da NF-e
                </button>
                <button
                  type="button"
                  className={btnGhost}
                  title="Enviar o XML autorizado de uma NF-e de compra"
                  onClick={() => setPickerAberto('upload')}
                >
                  Enviar XML
                </button>
                <button type="button" className={btnGhost} onClick={adicionarLinha}>
                  + Adicionar linha
                </button>
              </div>
            )}
          </div>
          <p className="text-xs text-[var(--muted)]">
            O custo real da operação, linha a linha. Os tributos destacados da nota de compra ficam no
            detalhe de cada linha (em branco = não destacado). O crédito é derivado pela matriz do
            regime — “Sim/Não” força um override manual (aparece nos avisos e na memória).
          </p>

          {linhas.length === 0 ? (
            <p className="text-sm text-[var(--muted)]">Nenhuma linha de custo — adicione a primeira.</p>
          ) : (
            <div className="overflow-x-auto border border-[var(--border)]">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-[var(--muted)]">
                    <th className="py-2 px-2 font-medium min-w-[180px]">Descrição</th>
                    <th className="py-2 px-2 font-medium min-w-[170px]">Tipo</th>
                    <th className="py-2 px-2 font-medium min-w-[160px]">Fornecedor</th>
                    <th className="py-2 px-2 font-medium min-w-[150px]">Regime do item</th>
                    <th className="py-2 px-2 font-medium text-right min-w-[110px]">Valor (R$)</th>
                    <th className="py-2 px-2 font-medium min-w-[110px]">Crédito hoje</th>
                    <th className="py-2 px-2 font-medium min-w-[110px]">Crédito reforma</th>
                    {podeEditar && <th className="py-2 px-2 w-8"></th>}
                  </tr>
                </thead>
                <tbody>
                  {linhas.map((l, i) => {
                    const naoReformado = l.tipo === 'tributo_nao_reformado'
                    return (
                      <Fragment key={l._key}>
                        <tr className="border-t border-[var(--border)]">
                          <td className="py-1.5 px-2 align-top">
                            <input
                              aria-label={`Descrição da linha ${i + 1}`}
                              className={celCls}
                              placeholder="Ex.: Mercadoria NF 1234"
                              value={l.descricao}
                              onChange={(e) => atualizarLinha(i, { descricao: e.target.value })}
                              maxLength={200}
                              disabled={ro}
                            />
                          </td>
                          <td className="py-1.5 px-2 align-top">
                            <select
                              aria-label={`Tipo da linha ${i + 1}`}
                              className={celCls}
                              value={l.tipo}
                              onChange={(e) => atualizarLinha(i, { tipo: e.target.value as TipoComponente })}
                              disabled={ro}
                            >
                              {TIPOS_ATIVOS.map((t) => (
                                <option key={t} value={t}>{TIPO_COMPONENTE_LABEL[t]}</option>
                              ))}
                            </select>
                            {l.tipo === 'despesa_direta' && (
                              <label
                                className="mt-1 flex items-center gap-1.5 text-[11px] text-[var(--muted)]"
                                title="Despesa com IBS/CBS destacado — creditável na reforma"
                              >
                                <input
                                  type="checkbox"
                                  checked={l.com_ibscbs}
                                  onChange={(e) => atualizarLinha(i, { com_ibscbs: e.target.checked })}
                                  disabled={ro}
                                />
                                com IBS/CBS
                              </label>
                            )}
                          </td>
                          <td className="py-1.5 px-2 align-top">
                            <select
                              aria-label={`Regime do fornecedor da linha ${i + 1}`}
                              className={celCls}
                              value={l.fornecedor_regime}
                              onChange={(e) => atualizarLinha(i, { fornecedor_regime: e.target.value as FornecedorRegime })}
                              disabled={ro || naoReformado}
                            >
                              {FORNECEDORES.map((f) => (
                                <option key={f} value={f}>{FORNECEDOR_REGIME_LABEL[f]}</option>
                              ))}
                            </select>
                          </td>
                          <td className="py-1.5 px-2 align-top">
                            <select
                              aria-label={`Regime do item da linha ${i + 1}`}
                              className={celCls}
                              value={l.regime_item}
                              onChange={(e) => atualizarLinha(i, { regime_item: e.target.value as RegimeItem })}
                              disabled={ro || naoReformado}
                            >
                              {REGIMES_ITEM.map((r) => (
                                <option key={r} value={r}>{REGIME_ITEM_LABEL[r]}</option>
                              ))}
                            </select>
                          </td>
                          <td className="py-1.5 px-2 align-top">
                            {naoReformado ? (
                              <div className="flex items-center gap-1">
                                <input
                                  aria-label={`Alíquota (%) do tributo não reformado da linha ${i + 1}`}
                                  inputMode="decimal"
                                  placeholder="2,28"
                                  className={celNumCls}
                                  value={l.aliquota_rate}
                                  onChange={(e) => atualizarLinha(i, { aliquota_rate: e.target.value })}
                                  disabled={ro}
                                />
                                <span className="text-xs text-[var(--muted)]">%</span>
                              </div>
                            ) : (
                              <input
                                aria-label={`Valor da linha ${i + 1}`}
                                inputMode="decimal"
                                placeholder="1000,00"
                                className={celNumCls}
                                value={l.valor_bruto}
                                onChange={(e) => atualizarLinha(i, { valor_bruto: e.target.value })}
                                disabled={ro}
                              />
                            )}
                          </td>
                          <td className="py-1.5 px-2 align-top">
                            <select
                              aria-label={`Crédito hoje da linha ${i + 1}`}
                              className={celCls}
                              value={boolParaSel(l.creditavel_hoje_override)}
                              onChange={(e) => atualizarLinha(i, { creditavel_hoje_override: selParaBool(e.target.value) })}
                              disabled={ro || naoReformado}
                            >
                              <option value="">Automático</option>
                              <option value="sim">Sim</option>
                              <option value="nao">Não</option>
                            </select>
                          </td>
                          <td className="py-1.5 px-2 align-top">
                            <select
                              aria-label={`Crédito na reforma da linha ${i + 1}`}
                              className={celCls}
                              value={boolParaSel(l.creditavel_reforma_override)}
                              onChange={(e) => atualizarLinha(i, { creditavel_reforma_override: selParaBool(e.target.value) })}
                              disabled={ro || naoReformado}
                            >
                              <option value="">Automático</option>
                              <option value="sim">Sim</option>
                              <option value="nao">Não</option>
                            </select>
                          </td>
                          {podeEditar && (
                            <td className="py-1.5 px-2 align-top">
                              <button
                                type="button"
                                aria-label={`Remover linha ${i + 1}`}
                                title="Remover linha"
                                className="border border-[var(--border)] px-2 py-1 text-sm text-[var(--muted)] hover:text-[var(--err-fg)] hover:bg-[var(--surface-2)] rounded-md transition"
                                onClick={() => removerLinha(i)}
                              >
                                ×
                              </button>
                            </td>
                          )}
                        </tr>
                        <tr>
                          <td colSpan={podeEditar ? 8 : 7} className="px-2 pb-2">
                            <details className="text-sm">
                              <summary className="cursor-pointer text-[11px] text-[var(--muted)] select-none">
                                Tributos destacados na compra, quantidade e observação
                              </summary>
                              <div className="mt-2 grid grid-cols-2 sm:grid-cols-5 gap-2">
                                {CHAVES_TRIBUTO.map(([chave, rotulo]) => (
                                  <div key={chave}>
                                    <span className="block mb-1 text-[11px] text-[var(--muted)]">{rotulo} (R$)</span>
                                    <input
                                      aria-label={`${rotulo} destacado da linha ${i + 1}`}
                                      inputMode="decimal"
                                      placeholder="—"
                                      className={celNumCls}
                                      value={l.tributos[chave]}
                                      onChange={(e) => atualizarTributo(i, chave, e.target.value)}
                                      disabled={ro || naoReformado}
                                    />
                                  </div>
                                ))}
                              </div>
                              <div className="mt-2 grid grid-cols-1 sm:grid-cols-3 gap-2">
                                <div>
                                  <span className="block mb-1 text-[11px] text-[var(--muted)]">Quantidade (informativa)</span>
                                  <input
                                    aria-label={`Quantidade da linha ${i + 1}`}
                                    inputMode="decimal"
                                    className={celCls}
                                    value={l.quantidade}
                                    onChange={(e) => atualizarLinha(i, { quantidade: e.target.value })}
                                    maxLength={40}
                                    disabled={ro}
                                  />
                                </div>
                                <div className="sm:col-span-2">
                                  <span className="block mb-1 text-[11px] text-[var(--muted)]">Observação</span>
                                  <input
                                    aria-label={`Observação da linha ${i + 1}`}
                                    className={celCls}
                                    value={l.observacao}
                                    onChange={(e) => atualizarLinha(i, { observacao: e.target.value })}
                                    maxLength={1000}
                                    disabled={ro}
                                  />
                                </div>
                              </div>
                              {/* S4 (§15.4): destino do custo. A marcação é por NATUREZA, não por item —
                                  logo ela só discrimina quando o caso tem mais de uma (com dois itens da
                                  mesma natureza os dois são alcançados e o custo é rateado entre eles).
                                  Uma natureza marcada = apropriação DIRETA; duas ou nenhuma = custo COMUM
                                  (default seguro: nada de atribuir o custo a um item só). */}
                              {ehMisto && (
                                <div className="mt-2">
                                  <span className="block mb-1 text-[11px] text-[var(--muted)]">
                                    Destino do custo — em branco = comum a todos os itens (rateado)
                                  </span>
                                  <div className="flex flex-wrap items-center gap-3">
                                    {naturezas.map((n) => (
                                      <label key={n} className="flex items-center gap-1.5 text-[11px] text-[var(--fg)]">
                                        <input
                                          type="checkbox"
                                          aria-label={`Destino ${NATUREZA_LABEL[n]} da linha ${i + 1}`}
                                          checked={(l.natureza_destino ?? []).includes(n)}
                                          onChange={() => alternarDestino(i, n)}
                                          disabled={ro}
                                        />
                                        {NATUREZA_LABEL[n]}
                                      </label>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </details>
                          </td>
                        </tr>
                      </Fragment>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* ── Bloco 3 · Matriz comercial & cliente ───────────────────────────── */}
        <section className={secaoCls}>
          <h2 className={h2Cls}>3 · Matriz comercial &amp; cliente</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <label htmlFor="prec-comissao" className={labelCls}>Comissão (%)</label>
              <input id="prec-comissao" inputMode="decimal" placeholder="5" className={inputCls} value={comissao} onChange={(e) => setComissao(e.target.value)} disabled={ro} />
            </div>
            <div>
              <label htmlFor="prec-taxa" className={labelCls}>Taxa financeira (%)</label>
              <input id="prec-taxa" inputMode="decimal" placeholder="2" className={inputCls} value={taxaFinanceira} onChange={(e) => setTaxaFinanceira(e.target.value)} disabled={ro} />
            </div>
            <div>
              <label htmlFor="prec-fixas" className={labelCls}>Custos fixos (%)</label>
              <input id="prec-fixas" inputMode="decimal" placeholder="8" className={inputCls} value={rateioFixas} onChange={(e) => setRateioFixas(e.target.value)} disabled={ro} />
            </div>
            <div>
              <label htmlFor="prec-margem" className={labelCls}>Margem-alvo (%)</label>
              <input id="prec-margem" inputMode="decimal" placeholder="20" className={inputCls} value={margemAlvo} onChange={(e) => setMargemAlvo(e.target.value)} disabled={ro} />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="prec-objetivo" className={labelCls}>Objetivo</label>
              <select id="prec-objetivo" className={inputCls} value={objetivo} onChange={(e) => setObjetivo(e.target.value as Objetivo)} disabled={ro}>
                {OBJETIVOS.map((o) => (
                  <option key={o} value={o}>{OBJETIVO_LABEL[o]}</option>
                ))}
              </select>
            </div>
            {/* §15.3: HAVENDO ITENS estes dois campos do CASO somem — o número é dos ITENS, e o do caso
                é a Σ deles. Ter os dois seria pedir para conciliar (e a divergência viraria pergunta sem
                resposta certa). Caso SEM itens segue com o campo digitável da 1a/2a/3a. */}
            {objetivo === 'keep_price' && !temItens && (
              <div>
                <label htmlFor="prec-preco-hoje" className={labelCls}>Preço de hoje (R$)</label>
                <input id="prec-preco-hoje" inputMode="decimal" placeholder="1891,58" className={inputCls} value={precoHoje} onChange={(e) => setPrecoHoje(e.target.value)} disabled={ro} />
              </div>
            )}
            {objetivo === 'keep_price' && temItens && (
              <div>
                <span className={labelCls}>Preço de hoje (R$) — total dos itens</span>
                <p id="prec-preco-hoje-total" className="border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm tabular-nums text-[var(--fg)]">
                  {fmtBRL(totalPrecoItens)}
                </p>
                <p className="mt-1 text-[11px] text-[var(--muted)]">
                  Soma dos itens do orçamento — lance o preço item a item lá em cima.
                </p>
              </div>
            )}
            {objetivo === 'keep_unit_profit' && !temItens && (
              <div>
                <label htmlFor="prec-lucro-alvo" className={labelCls}>Lucro unitário-alvo (R$)</label>
                <input id="prec-lucro-alvo" inputMode="decimal" placeholder="378,32" className={inputCls} value={lucroAlvo} onChange={(e) => setLucroAlvo(e.target.value)} disabled={ro} />
              </div>
            )}
            {objetivo === 'keep_unit_profit' && temItens && (
              <div>
                <span className={labelCls}>Lucro-alvo (R$) — total dos itens</span>
                <p id="prec-lucro-alvo-total" className="border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm tabular-nums text-[var(--fg)]">
                  {fmtBRL(totalLucroItens)}
                </p>
                <p className="mt-1 text-[11px] text-[var(--muted)]">
                  Soma dos itens do orçamento — cada item tem o seu alvo de lucro.
                </p>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="prec-cliente-tipo" className={labelCls}>Cliente</label>
              <select id="prec-cliente-tipo" className={inputCls} value={clienteTipo} onChange={(e) => setClienteTipo(e.target.value as ClienteTipo)} disabled={ro}>
                <option value="b2b">{CLIENTE_TIPO_LABEL.b2b}</option>
                <option value="b2c">{CLIENTE_TIPO_LABEL.b2c}</option>
              </select>
            </div>
            <div>
              <label htmlFor="prec-cliente-regime" className={labelCls}>Regime do cliente</label>
              <select id="prec-cliente-regime" className={inputCls} value={clienteRegime} onChange={(e) => setClienteRegime(e.target.value as ClienteRegime)} disabled={ro || clienteTipo === 'b2c'}>
                <option value="REGULAR">Regular (Presumido/Real)</option>
                <option value="SIMPLES">Simples Nacional</option>
              </select>
            </div>
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-1.5 text-sm text-[var(--fg)]" title="Comprador no Lucro Real credita PIS/COFINS não cumulativo na compra">
                <input
                  type="checkbox"
                  checked={clienteCredita}
                  onChange={(e) => setClienteCredita(e.target.checked)}
                  disabled={ro || clienteTipo === 'b2c'}
                />
                Cliente credita PIS/COFINS (Lucro Real)
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="prec-cliente-uf" className={labelCls}>UF de destino (opcional)</label>
              <input id="prec-cliente-uf" className={inputCls} placeholder="SC" value={clienteUf} onChange={(e) => setClienteUf(e.target.value.toUpperCase())} maxLength={2} disabled={ro} />
            </div>
            {/* S3: o prestador NÃO é contribuinte de ICMS (§14.2) — o serviço PURO não vê o bloco, e o
                valor também não viaja (montarRaw): um resíduo aqui vira linha INCLUDED acima do
                sublimite. S4/§15.10: quem manda é ter MERCADORIA, não a ausência de serviço — no misto
                {'{'}revenda, servico{'}'} o ICMS da mercadoria continua existindo (e é o item de serviço
                que fica sem ele, pela alíquota própria da parcela). */}
            {ehMercadoria && (
              <div>
                <label htmlFor="prec-icms-saida" className={labelCls}>ICMS de saída (%)</label>
                <div className="flex items-center gap-2">
                  <input id="prec-icms-saida" inputMode="decimal" placeholder="17" className={inputCls} value={icmsSaida} onChange={(e) => setIcmsSaida(e.target.value)} disabled={ro} />
                  {podeEditar && (
                    <button
                      type="button"
                      className={btnGhost}
                      disabled={sugerindo}
                      title="Sugere pela tabela de ICMS do catálogo (origem = UF da empresa; destino/NCM acima)"
                      onClick={onSugerirIcms}
                    >
                      {sugerindo ? '…' : 'Sugerir'}
                    </button>
                  )}
                </div>
                {regime === 'SIMPLES' && (
                  <p className="mt-1 text-[11px] text-[var(--muted)]">No Simples o ICMS está dentro do DAS — este campo é ignorado.</p>
                )}
              </div>
            )}
            {/* S3 (§14.3): SÓ o caso serviço vê o ISS (molde do bloco fabricação abaixo) */}
            {ehServico && (
              <div>
                <label htmlFor="prec-iss-saida" className={labelCls}>ISS de saída (%)</label>
                <input id="prec-iss-saida" inputMode="decimal" placeholder="5" className={inputCls} value={issSaida} onChange={(e) => setIssSaida(e.target.value)} disabled={ro} />
                <p className="mt-1 text-[11px] text-[var(--muted)]">Serviço — alíquota municipal; rampa 2029-32 automática.</p>
                {regime === 'SIMPLES' && (
                  <p className="mt-1 text-[11px] text-[var(--muted)]">
                    No Simples o ISS está dentro do DAS — este campo é ignorado, exceto acima do
                    sublimite, quando o ISS volta ao preço.
                  </p>
                )}
              </div>
            )}
            {/* S2 (§13.3): o IPI é destaque de INDUSTRIAL — serviço não destaca IPI (§14.2) */}
            {ehFabricacao && (
              <div>
                <label htmlFor="prec-ipi-saida" className={labelCls}>IPI de saída (%)</label>
                <input id="prec-ipi-saida" inputMode="decimal" placeholder="10" className={inputCls} value={ipiSaida} onChange={(e) => setIpiSaida(e.target.value)} disabled={ro} />
                <p className="mt-1 text-[11px] text-[var(--muted)]">Indústria — por fora hoje; extinto em 2027.</p>
              </div>
            )}
            {/* S3: o Seletivo alcança serviços específicos (apostas/prognósticos, §14.3) e o seed 0327
                semeia a linha IS nos 3 sets de SERVIÇO — sem este campo aqui ela morreria em zero. */}
            {(ehFabricacao || ehServico) && (
              <div>
                <label htmlFor="prec-is" className={labelCls}>IS (%)</label>
                <input id="prec-is" inputMode="decimal" placeholder="0" className={inputCls} value={isRate} onChange={(e) => setIsRate(e.target.value)} disabled={ro} />
                <p className="mt-1 text-[11px] text-[var(--muted)]">Imposto Seletivo 2027+ — alcança bens e serviços específicos (ex.: apostas); 0 = não sujeito.</p>
              </div>
            )}
          </div>

          <details className="text-sm">
            <summary className="cursor-pointer text-xs text-[var(--muted)] select-none">Avançado (crédito do comprador e repasse do fornecedor)</summary>
            <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="prec-credito-comprador" className={labelCls}>Crédito do comprador — Simples por dentro (%)</label>
                <input id="prec-credito-comprador" inputMode="decimal" placeholder="100" className={inputCls} value={creditoComprador} onChange={(e) => setCreditoComprador(e.target.value)} disabled={ro} />
                <p className="mt-1 text-[11px] text-[var(--muted)]">
                  Fração do IBS/CBS embutido no DAS que o comprador credita (LC 214 art. 47 §9 — CGSN pendente).
                </p>
              </div>
              <div>
                <label htmlFor="prec-repasse" className={labelCls}>Repasse da desoneração do fornecedor (%)</label>
                <input id="prec-repasse" inputMode="decimal" placeholder="100" className={inputCls} value={repasseFornecedor} onChange={(e) => setRepasseFornecedor(e.target.value)} disabled={ro} />
                <p className="mt-1 text-[11px] text-[var(--muted)]">
                  DP-2: quanto da queda de tributos da compra o fornecedor repassa no preço (100 = integral).
                </p>
              </div>
            </div>
          </details>
        </section>

        {/* ── Bloco 4 · Resultado ────────────────────────────────────────────── */}
        {/* scroll-mt: o cabeçalho é fixo (56 px; no celular, mais a faixa das abas). */}
        <section id="resultado" className={`${secaoCls} scroll-mt-28 sm:scroll-mt-20`}>
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 className={h2Cls}>4 · Resultado</h2>
            {/* 5a (§16.3/§16.4): o caminho do numero para fora da tela. Os links somem quando o
                snapshot nao pode virar documento — e a frase diz por que, em vez de deixar o usuario
                procurando um botao que nao existe. A rota refaz o gate para quem colar a URL. */}
            <div className="flex flex-wrap items-center gap-3 text-sm">
              {/* 6a (§18): o histórico NÃO é gated por `podeExportar` — ele só lê o que o banco já
                  guarda, e é justamente quem NÃO pode exportar (quem confere) que mais precisa saber
                  por que o número mudou. Aparece sempre que existe cálculo; a rota refaz o gate de
                  leitura do módulo para quem colar a URL. */}
              {resultado && (
                <a
                  id="prec-historico"
                  href={`/precificacao/${caso.id}/historico`}
                  className="text-[var(--accent)] hover:underline"
                >
                  Ver histórico
                </a>
              )}
              {podeExportar && resultado && (
                decisaoExport.podeExportar ? (
                  <>
                    <a
                      id="prec-export-pdf"
                      href={`/precificacao/${caso.id}/export?formato=pdf`}
                      className="text-[var(--accent)] hover:underline"
                    >
                      Exportar PDF
                    </a>
                    <a
                      id="prec-export-xlsx"
                      href={`/precificacao/${caso.id}/export?formato=xlsx`}
                      className="text-[var(--accent)] hover:underline"
                    >
                      Exportar planilha
                    </a>
                  </>
                ) : (
                  <p className="text-[var(--muted)]">{decisaoExport.mensagemRecusa}</p>
                )
              )}
            </div>
          </div>
          {decisaoExport.tarja && resultado && (
            <p className={avisoCls}>{decisaoExport.tarja}</p>
          )}
          {resultado ? (
            <ResultadoBloco resultado={resultado} anosRef={caso.anos_ref} />
          ) : (
            <div className="border border-dashed border-[var(--border)] p-8 text-center text-sm text-[var(--muted)]">
              Nenhum resultado ainda — preencha os blocos acima e clique em “Salvar e calcular”.
            </div>
          )}
        </section>

        {/* Rodapé fixo do editor */}
        {podeEditar && (
          <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-3 border-t border-[var(--border)] bg-[var(--bg)] py-3">
            <div className="flex-1 min-w-[240px] space-y-2">
              {erro && (
                <p role="alert" className={alertaCls}>{erro}</p>
              )}
              {aviso && <p className={avisoCls}>{aviso}</p>}
            </div>
            <button type="submit" disabled={pending} className={btnAccent}>
              {pending ? 'Salvando e calculando…' : 'Salvar e calcular'}
            </button>
          </div>
        )}
        {!podeEditar && erro && (
          <p role="alert" className={alertaCls}>{erro}</p>
        )}
      </form>

      {/* Picker da 1b — FORA do <form> (tem input de arquivo e envio próprio; nested form é inválido).
          Montado só ABERTO: cada abertura é um mount novo → seleção/mensagens zeram sem efeito. */}
      {pickerAberto !== false && (
        <PickerNfeModal
          open
          focoUpload={pickerAberto === 'upload'}
          onClose={() => setPickerAberto(false)}
          casoId={caso.id}
          operacoes={entradasNfe.operacoes}
          truncado={entradasNfe.truncado}
          vinculadas={new Set(linhas.map((l) => l.operacao_fiscal_id).filter((id): id is string => id != null))}
          onAdicionar={adicionarDaNfe}
        />
      )}

      <Modal open={arquivando} onClose={() => setArquivando(false)} title="Arquivar caso">
        <div className="space-y-3">
          <p className="text-sm text-[var(--muted)]">
            Arquivar é terminal: o caso fica somente leitura e sai do dia a dia (o histórico de
            resultados permanece). Confirma?
          </p>
          {erro && (
            <p role="alert" className={alertaCls}>{erro}</p>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" className={btnGhost} onClick={() => setArquivando(false)}>Cancelar</button>
            <button type="button" className={btnDanger} disabled={pending} onClick={onArquivar}>Arquivar</button>
          </div>
        </div>
      </Modal>
    </div>
  )
}

// Passos de memória de UMA coluna (custo · preço · comprador). Extraído na S4 porque agora a mesma
// lista é renderizada duas vezes: para o consolidado e para cada item do orçamento.
function PassosDaColuna({ c }: { c: ColunaDTO }) {
  const grupos: Array<[string, PassoMemoriaDTO[]]> = [
    ['Custo', c.custo?.memoria ?? []],
    ['Preço', c.preco?.memoria ?? []],
    ['Comprador', c.comprador?.memoria ?? []],
  ]
  return (
    <>
      {grupos.map(([titulo, passos]) =>
        passos.length === 0 ? null : (
          <div key={titulo}>
            <div className="font-medium text-[var(--fg)]">{titulo}</div>
            <ul className="mt-0.5 space-y-0.5">
              {passos.map((p, pi) => (
                <li key={pi} className="text-[var(--muted)]">
                  {p.rotulo}: <span className="tabular-nums text-[var(--fg)]">{p.valor}</span>
                </li>
              ))}
            </ul>
          </div>
        ),
      )}
    </>
  )
}

// ── Bloco 4 — Resultado (§6): HOJE + anos_ref, transição completa e memória ──────────────────────
// Exportado para o teste de CARACTERIZAÇÃO da 5a (§16.2): a espinha saiu daqui para
// `_lib/resultado-linhas.ts` e um teste renderiza este bloco com o jsonb REAL de produção, congelando a
// matriz {rótulo × coluna} antes e depois da extração — é o que prova que a tela não regrediu.
export function ResultadoBloco({ resultado, anosRef }: { resultado: ResultadoDTO; anosRef: number[] }) {
  const refSet = new Set(anosRef)
  const anosPrincipais = resultado.anos.filter((a) => a.ano !== undefined && refSet.has(a.ano))
  // Defensivo: se anos_ref mudou desde o cálculo e nada casa, mostra o que o snapshot tem.
  const colunas: ColunaDTO[] = [resultado.hoje, ...(anosPrincipais.length > 0 ? anosPrincipais : resultado.anos)]

  // 5a (§16.2): QUAIS linhas existem, com que rótulo e que valor, é da ESPINHA — o módulo puro que o
  // PDF e o XLSX consomem também. O que fica aqui é LAYOUT: as classes da ênfase, o desenho do glifo e
  // o rowSpan do AC-110. Enquanto isso morava aqui dentro, o papel só poderia concordar com a tela de
  // boca; era esse o buraco do §15.11.
  const linhas = montarLinhasResultado(colunas)
  // §17.9: agrupamento das colunas SEM NÚMERO, calculado uma vez para a tabela inteira.
  const spans = spansDeSemNumero(colunas)

  const mutedMini = 'text-[11px] text-[var(--muted)]'

  const clsRotulo = (l: LinhaResultado): string =>
    l.enfase === 'media' ? 'font-medium'
      : l.enfase === 'forte' ? 'font-semibold'
        : l.enfase === 'total' ? 'font-bold'
          : ''

  const clsCelula = (l: LinhaResultado): string =>
    l.enfase === 'media' ? 'font-medium'
      : l.enfase === 'forte' ? 'font-semibold'
        : l.enfase === 'total' ? 'font-bold text-base'
          // O Δ é nota de rodapé da tabela (corpo menor); as demais secundárias só são acinzentadas.
          : l.enfase === 'secundaria' ? (l.key === 'delta' ? 'text-xs text-[var(--muted)]' : 'text-[var(--muted)]')
            : ''

  // O glifo é desenhado AQUI com o símbolo tipográfico; o papel usa GLIFO_ASCII pelo mesmo caminho.
  const celulaNode = (cel: CelulaResultado): React.ReactNode => {
    const comGlifo = cel.glifo ? `${GLIFO_TELA[cel.glifo]} ${cel.valor}` : cel.valor
    if (cel.detalhe && cel.detalhe.length > 0) {
      return (
        <div>
          <div>{comGlifo}</div>
          {cel.detalhe.map((d) => (
            <div key={d} className={mutedMini}>
              {d}
            </div>
          ))}
        </div>
      )
    }
    if (cel.sufixo) {
      return (
        <span>
          {comGlifo} <span className={mutedMini}>{cel.sufixo}</span>
        </span>
      )
    }
    return comGlifo
  }

  return (
    <div className="space-y-4">
      {resultado.avisos.length > 0 && (
        <ul className={`${'alerta alerta-aviso'} list-disc pl-7 space-y-1`}>
          {resultado.avisos.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      )}

      <div className="overflow-x-auto border border-[var(--border)]">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[var(--border)] text-left text-xs text-[var(--muted)]">
              <th className="px-3 py-2 font-medium min-w-[220px]"></th>
              {colunas.map((c) => (
                <th key={c.ano ?? 'hoje'} className="px-3 py-2 text-right min-w-[140px]">
                  {c.lado === 'hoje' ? (
                    <span className="font-medium">HOJE</span>
                  ) : (
                    <span className="font-bold text-[var(--fg)] tabular-nums">{c.ano}</span>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          {/* §17.9: calculado UMA vez, fora do map das linhas — é o mesmo para todas elas, e refazer
              por linha seria recomputar ~30 vezes o mesmo agrupamento. */}
          <tbody>
            {linhas.map((l, li) => (
              <tr key={l.key} className={l.separador ? 'border-t border-[var(--border)] bg-[var(--surface)]' : 'border-t border-[var(--border)]'}>
                <td className={`px-3 py-1.5 ${l.separador ? 'text-[11px] uppercase tracking-wide text-[var(--muted)]' : `text-[var(--fg)] ${clsRotulo(l)}`}`}>
                  {textoDoRotulo(l)}
                </td>
                {colunas.map((c, ci) => {
                  const causa = causaSemNumero(c)
                  if (causa) {
                    // AC-110 + §17.9: coluna sem número = célula ÚNICA com o motivo, as demais calculam.
                    // O que a §17.9 mudou: DUAS aparências, porque são dois fatos diferentes.
                    //  · falha          → âmbar, role="alert", "Indisponível": quebrou, pede ação.
                    //  · aguardando_lei → neutro, SEM alert: o Senado ainda não fixou o ano (§17.4).
                    //    Não é defeito e não há o que fazer; pintar de alerta ensinava a ignorar alerta.
                    // E `spans` junta anos VIZINHOS de mesma causa: 2029-2033 viram uma célula só, em
                    // vez de cinco blocos repetindo a mesma frase com o ano trocado.
                    if (spans[ci] === 0) return null
                    if (li !== 0) return null
                    const ehFalha = causa === 'falha'
                    const anos = colunas.slice(ci, ci + spans[ci]).map((x) => x.ano).filter((a): a is number => a != null)
                    const periodo = anos.length > 1 ? `${anos[0]} a ${anos[anos.length - 1]}` : `${anos[0] ?? ''}`
                    return (
                      <td
                        key={c.ano ?? 'hoje'}
                        rowSpan={linhas.length}
                        colSpan={spans[ci]}
                        {...(ehFalha ? { role: 'alert' as const } : {})}
                        className={`px-3 py-2 align-top text-xs border-l border-[var(--border)] ${
                          ehFalha
                            ? 'text-[var(--warn-fg)] bg-[var(--warn-bg)]'
                            : 'text-[var(--muted)] bg-[var(--surface)]'
                        }`}
                      >
                        {ehFalha ? (
                          <>Indisponível: {c.motivo ?? 'erro no cálculo deste ano'}</>
                        ) : (
                          <>
                            <span className="block font-medium text-[var(--fg)]">{periodo}: sem cálculo ainda</span>
                            <span className="mt-1 block">
                              A alíquota de IBS/CBS {anos.length > 1 ? 'destes anos' : 'deste ano'} depende de
                              resolução do Senado Federal, que ainda não saiu. O prazo legal é 15/12/2026.
                            </span>
                            <span className="mt-1 block">
                              Assim que ela for publicada, {anos.length > 1 ? 'estes anos passam' : 'este ano passa'} a
                              calcular sozinho — não depende de atualização do sistema.
                            </span>
                          </>
                        )}
                      </td>
                    )
                  }
                  return (
                    <td key={c.ano ?? 'hoje'} className={`px-3 py-1.5 text-right tabular-nums text-[var(--fg)] ${clsCelula(l)}`}>
                      {l.separador ? '' : celulaNode(l.celula(c))}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* ── S4 (§15.7) · Quebra por item do orçamento ─────────────────────────────────────────
          A tela que prova por que repartir importa: o consolidado é a Σ dos itens, e cada item traz o
          seu preço, os seus tributos e o seu lucro — o ICMS aparece só na mercadoria e o ISS só no
          serviço. Some por completo no caso puro (nenhuma coluna traz `porParcela`). */}
      {colunas.some((c) => !c.erro && (c.porParcela?.length ?? 0) > 0) && (
        <div className="border border-[var(--border)]">
          <div className="border-b border-[var(--border)] px-4 py-2">
            <h3 className="text-sm font-bold text-[var(--fg)]">Quebra por item do orçamento</h3>
            <p className="mt-0.5 text-[11px] text-[var(--muted)]">
              Cada item é uma operação pura vendida na mesma nota: o total é a soma dos itens, sem
              nenhum tributo atravessando de um para o outro.
            </p>
          </div>
          <div className="p-4 space-y-4">
            {colunas
              .filter((c) => !c.erro && (c.porParcela?.length ?? 0) > 0)
              .map((c) => (
                <div key={c.ano ?? 'hoje'}>
                  <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
                    {c.lado === 'hoje' ? 'HOJE' : c.ano}
                  </div>
                  <div className="overflow-x-auto border border-[var(--border)]">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-[var(--border)] text-left text-xs text-[var(--muted)]">
                          <th className="px-3 py-2 font-medium min-w-[200px]">Item</th>
                          <th className="px-3 py-2 font-medium text-right">Preço econômico</th>
                          <th className="px-3 py-2 font-medium text-right">Tributos no preço</th>
                          <th className="px-3 py-2 font-medium text-right">Total da nota</th>
                          <th className="px-3 py-2 font-medium text-right">Lucro</th>
                        </tr>
                      </thead>
                      <tbody>
                        {/* consolidado PRIMEIRO e em destaque: é o número que vai para a proposta */}
                        <tr className="border-b border-[var(--border)] bg-[var(--surface)] font-bold">
                          <td className="px-3 py-1.5 text-[var(--fg)]">TOTAL da operação</td>
                          <td className="px-3 py-1.5 text-right tabular-nums text-[var(--fg)]">{fmtBRL(c.preco?.precoEconomico)}</td>
                          <td className="px-3 py-1.5 text-right tabular-nums text-[var(--fg)]">{fmtBRL(c.preco?.totalTributosNoPreco)}</td>
                          <td className="px-3 py-1.5 text-right tabular-nums text-[var(--fg)]">{fmtBRL(c.preco?.totalNota)}</td>
                          <td className="px-3 py-1.5 text-right tabular-nums text-[var(--fg)]">{fmtBRL(c.preco?.lucroUnitario)}</td>
                        </tr>
                        {(c.porParcela ?? []).map((p) => (
                          <tr key={p.ordem} className="border-b border-[var(--border)] last:border-0">
                            <td className="px-3 py-1.5 text-[var(--fg)]">
                              {p.descricao}
                              <span className="ml-2 text-[11px] text-[var(--muted)]">{NATUREZA_LABEL[p.natureza]}</span>
                              {p.coluna.preco && p.coluna.preco.tributosNoPreco.length > 0 && (
                                <div className="text-[11px] text-[var(--muted)]">
                                  {p.coluna.preco.tributosNoPreco.map((t) => `${t.codigo} ${t.aliquotaPct}%`).join(' · ')}
                                </div>
                              )}
                            </td>
                            <td className="px-3 py-1.5 text-right tabular-nums text-[var(--fg)]">{fmtBRL(p.coluna.preco?.precoEconomico)}</td>
                            <td className="px-3 py-1.5 text-right tabular-nums text-[var(--muted)]">{fmtBRL(p.coluna.preco?.totalTributosNoPreco)}</td>
                            <td className="px-3 py-1.5 text-right tabular-nums text-[var(--fg)]">{fmtBRL(p.coluna.preco?.totalNota)}</td>
                            <td className="px-3 py-1.5 text-right tabular-nums text-[var(--fg)]">{fmtBRL(p.coluna.preco?.lucroUnitario)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      <details className="border border-[var(--border)]">
        <summary className="cursor-pointer px-4 py-2 text-sm font-medium text-[var(--fg)] select-none">
          Transição 2026→2033
        </summary>
        <div className="overflow-x-auto border-t border-[var(--border)]">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[var(--border)] text-left text-xs text-[var(--muted)]">
                <th className="px-4 py-2 font-medium">Ano</th>
                <th className="px-4 py-2 font-medium text-right">Preço econômico</th>
                <th className="px-4 py-2 font-medium text-right">Total da nota</th>
                <th className="px-4 py-2 font-medium text-right">Custo líquido</th>
                <th className="px-4 py-2 font-medium text-right">Custo do comprador</th>
              </tr>
            </thead>
            <tbody>
              {resultado.anos.map((a) => (
                <tr key={a.ano ?? 'sem-ano'} className="border-b border-[var(--border)] last:border-0">
                  <td className="px-4 py-2 tabular-nums text-[var(--fg)]">
                    {a.ano}
                    {a.ano === 2026 && (
                      <span className="ml-2 inline-block bg-[var(--bg)] border border-[var(--border)] px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-[var(--muted)]">
                        ano-teste
                      </span>
                    )}
                  </td>
                  {a.erro ? (
                    <td colSpan={4} role="alert" className="px-4 py-2 text-xs text-[var(--warn-fg)]">
                      Indisponível: {a.motivo ?? 'erro no cálculo deste ano'}
                    </td>
                  ) : (
                    <>
                      <td className="px-4 py-2 text-right tabular-nums text-[var(--fg)]">{fmtBRL(a.preco?.precoEconomico)}</td>
                      <td className="px-4 py-2 text-right tabular-nums font-semibold text-[var(--fg)]">{fmtBRL(a.preco?.totalNota)}</td>
                      <td className="px-4 py-2 text-right tabular-nums text-[var(--muted)]">{fmtBRL(a.custo?.custoLiquido)}</td>
                      <td className="px-4 py-2 text-right tabular-nums text-[var(--fg)]">{fmtBRL(a.comprador?.custoCompradorLiquido)}</td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>

      <details className="border border-[var(--border)]">
        <summary className="cursor-pointer px-4 py-2 text-sm font-medium text-[var(--fg)] select-none">
          Memória de cálculo
        </summary>
        <div className="border-t border-[var(--border)] p-4 grid grid-cols-1 lg:grid-cols-2 gap-4">
          {[resultado.hoje, ...resultado.anos]
            .filter((c) => !c.erro)
            .map((c) => (
              <div key={c.ano ?? 'hoje'} className="border border-[var(--border)] bg-[var(--surface)] p-3 space-y-2 text-xs">
                <div className="font-semibold text-[var(--fg)]">{c.lado === 'hoje' ? 'HOJE' : c.ano}</div>
                {c.regras && c.regras.length > 0 && (
                  <div className="text-[var(--muted)]">
                    Regras: {c.regras.map((r) => `${r.codigo} ${r.aliquotaPct}% (${r.modo}) @ ${r.ruleVersion}`).join(' · ')}
                  </div>
                )}
                <PassosDaColuna c={c} />
                {/* S4 (§15.7): a memória DE CADA ITEM, no mesmo lugar da consolidada — é o que se
                    mostra em fiscalização para provar que o ICMS não tocou a parcela de serviço. */}
                {(c.porParcela?.length ?? 0) > 0 && (
                  <div>
                    <div className="font-medium text-[var(--fg)]">Por item do orçamento</div>
                    {(c.porParcela ?? []).map((p) => (
                      <details key={p.ordem} className="mt-1 border border-[var(--border)] p-2">
                        <summary className="cursor-pointer select-none text-[var(--fg)]">
                          {p.descricao} <span className="text-[var(--muted)]">({NATUREZA_LABEL[p.natureza]})</span>
                        </summary>
                        <div className="mt-1 space-y-2">
                          {p.coluna.regras && p.coluna.regras.length > 0 && (
                            <div className="text-[var(--muted)]">
                              Regras: {p.coluna.regras.map((r) => `${r.codigo} ${r.aliquotaPct}% (${r.modo}) @ ${r.ruleVersion}`).join(' · ')}
                            </div>
                          )}
                          <PassosDaColuna c={p.coluna} />
                        </div>
                      </details>
                    ))}
                  </div>
                )}
              </div>
            ))}
        </div>
      </details>
    </div>
  )
}
