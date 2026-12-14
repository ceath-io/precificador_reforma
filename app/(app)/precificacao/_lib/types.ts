// Tipos da rota /precificacao (Precificação por Operação, spec v2 §3/§6/§7 — fatia 1a, comércio).
// SEM 'server-only': é consumido por Server Components, actions E pelos componentes client da onda 3.
// Duas famílias de tipos, NUNCA misturar:
//   • *Row  — linhas CRUAS como vêm do PostgREST (migration 0322): numeric chega como number|string
//     (o PostgREST serializa numeric como número JSON; strings aparecem em drivers/casts), jsonb = unknown.
//     Só a camada de run/queries toca em Row; converte na borda (Money/Rate) e nunca repassa ao client.
//   • *DTO  — SÓ STRINGS/booleans/números inteiros: é o que cruza a fronteira server→client
//     (bigint/Money/Rate NÃO cruzam — convenção do módulo). Dinheiro '1234.56'; frações como
//     string decimal ('0.05'); percentuais já formatados pt-BR ('21,65').
// Enums espelham os CHECKs da 0322 = motor/preco-operacao/tipos.ts (contrato).
import type {
  ClienteRegime, ClienteTipo, EnquadramentoMisto, FornecedorRegime, Lado, Natureza, Objetivo,
  OrigemComponente, RegimeItem, RegimeSaida, RegimeVendedor, SimplesModoReforma, TipoComponente,
} from '@/lib/fiscal/motor/preco-operacao/tipos'
import type { EstadoSnapshot } from './export-estado'

export type {
  ClienteRegime, ClienteTipo, EnquadramentoMisto, FornecedorRegime, Lado, Natureza, Objetivo,
  OrigemComponente, RegimeItem, RegimeSaida, RegimeVendedor, SimplesModoReforma, TipoComponente,
}

/** Status do caso (CHECK da 0322; hoje só existe no SQL — espelhado aqui p/ a UI). */
export type StatusCaso = 'rascunho' | 'calculado' | 'arquivado'
/** Anexo do Simples (CHECK simples_anexo da 0322; = AnexoSimples de regimes/simples.ts). */
export type SimplesAnexo = 'I' | 'II' | 'III' | 'IV' | 'V'
/** S4 (§15.3): de onde veio a linha de receita. 'orcamento'/'contabil' são as fontes que o Mauro
 *  nomeou ("itens separados lançados no orçamento… isso vai no contábil") — a 4b as alimenta. */
export type OrigemParcela = 'manual' | 'orcamento' | 'contabil'

/**
 * S4 (§15.2): as 4 respostas possíveis à pergunta "esta operação tem MESMO duas bases?", com a copy
 * que a tela mostra. Vive junto do enum (e não em format.ts) porque as DUAS telas — criação e edição —
 * precisam da MESMA explicação: o enquadramento é a defesa em fiscalização, não um rótulo cosmético.
 * Sem default de propósito: o sistema pergunta, nunca classifica sozinho.
 */
export const ENQUADRAMENTO_MISTO_OPCOES: ReadonlyArray<{
  valor: EnquadramentoMisto
  rotulo: string
  explicacao: string
}> = [
  {
    valor: 'bases_separadas_lc116_ressalva',
    rotulo: 'Bases separadas (serviço da LC 116 COM ressalva)',
    explicacao:
      'Subitem da lista com a ressalva “exceto o fornecimento de mercadorias” (7.02, 7.05, 14.01, 14.03, 17.11 e afins): cada item fica com a sua base — ICMS na mercadoria, ISS no serviço.',
  },
  {
    valor: 'contratos_autonomos',
    rotulo: 'Contratos autônomos na mesma proposta',
    explicacao:
      'Negócios juridicamente distintos vendidos juntos: cada um mantém a sua tributação, como se fossem duas operações.',
  },
  {
    valor: 'icms_total',
    rotulo: 'ICMS sobre o total (serviço FORA da lista)',
    explicacao:
      'Serviço que não está na lista da LC 116: a operação tem UMA base só — o serviço entra como despesa acessória da mercadoria (LC 87 art. 13 §1º II).',
  },
  {
    valor: 'iss_total',
    rotulo: 'ISS sobre o total (item da lista SEM ressalva)',
    explicacao:
      'Subitem da lista sem a ressalva de mercadorias: a operação tem UMA base só — o ISS alcança o valor inteiro, e a mercadoria é insumo do serviço.',
  },
]

// ── Empresa (precificacao.empresas — cadastro do próprio módulo; pré-preenche o caso, §3.1) ─────────
// Os nomes `nome_empresa` e `estado` vêm do sistema de origem (public.empresas) e foram MANTIDOS por alias no
// SELECT (razao_social / uf): a tela, o PDF e a planilha continuam lendo os mesmos campos.
export interface EmpresaPrecificacaoPick {
  id: string
  nome_empresa: string
  nome_fantasia: string | null
  cnpj: string
  regime_tributario: RegimeVendedor | null
  estado: string | null
  municipio: string | null
  municipio_ibge: string | null
  inscricao_estadual: string | null
  ativa: boolean
}

// ── Rows (0322, como o banco devolve) ─────────────────────────────────────────────────────────
/** numeric: string no driver `pg` (precisão preservada); number em fixtures de teste — tratar os dois. */
export type NumericDb = number | string

/**
 * §22 (DP-S3): o enquadramento do PIS/COFINS no Lucro Real. São TRÊS estados, e a ausência é um deles:
 * `null` = ninguém informou (o motor calcula não-cumulativo E avisa); `'nao_cumulativo'` = alguém olhou
 * e afirmou (calcula igual, sem aviso); `'cumulativo'` = art. 10 da Lei 10.833, 3,65% e sem crédito.
 * Colapsar null com 'nao_cumulativo' apagaria a diferença entre não respondido e respondido.
 */
export type PisCofinsRegime = 'cumulativo' | 'nao_cumulativo'

export interface CasoRow {
  id: string
  empresa_id: string
  regime_vendedor: RegimeVendedor
  simples_anexo: SimplesAnexo | null
  simples_rbt12: NumericDb | null
  simples_modo_reforma: SimplesModoReforma | null
  nome: string
  descricao: string | null
  unidade: string | null
  naturezas: Natureza[]
  ncm: string | null
  nbs: string | null
  cclasstrib: string | null
  cst_ibscbs: string | null
  municipio_ibge: string | null
  comissao_rate: NumericDb
  taxa_financeira_rate: NumericDb
  rateio_fixas_rate: NumericDb
  margem_alvo_rate: NumericDb
  objetivo: Objetivo
  preco_hoje: NumericDb | null
  /** Obrigatório (na RPC) quando objetivo = keep_unit_profit; persiste p/ recalcular sem re-informar. */
  lucro_alvo?: NumericDb | null
  cliente_tipo: ClienteTipo
  cliente_regime: ClienteRegime
  cliente_credita_pis_cofins: boolean
  cliente_uf: string | null
  icms_saida_rate: NumericDb
  /** S2 (0324, §13.3): IPI da saída POR FORA (HOJE/2026) — indústria; 0 = não incide (filtro efetiva-0). */
  ipi_saida_rate: NumericDb
  /** S2 (0324, §13.3): Imposto Seletivo 2027+ — 0 = não sujeito (absorveu a flag `sujeito_is`). */
  is_rate: NumericDb
  /** S3 (0326, §14.3): ISS INCLUDED da saída do prestador (alíquota municipal, fonte input) — a rampa
   *  2029-32 é do catálogo (fatorVigencia), nunca aplicada aqui; 0 = linha filtrada no motor. */
  iss_saida_rate: NumericDb
  /** 6i (D-6i-4): sem uso no motor — o crédito do Simples por dentro sai do DAS. Segue na linha (e no hash) como veio. */
  credito_comprador_frac: NumericDb
  repasse_fornecedor_frac: NumericDb
  anos_ref: number[]
  /** S4 (§15.2): enquadramento da operação mista — NULL no caso puro. Opcional como `lucro_alvo`:
   *  coluna nova, linha lida de um banco sem a migration ainda tipa (forward-compat). */
  enquadramento_misto?: EnquadramentoMisto | null
  /** §22 (DP-S3): enquadramento do PIS/COFINS no Lucro Real. Opcional pelo mesmo motivo do
   *  `enquadramento_misto`: coluna nova, linha lida de um banco sem a migration ainda tipa. */
  pis_cofins_regime?: PisCofinsRegime | null
  /** 6g: o ISS informado nas linhas de custo entra no cálculo (ADCT 129 + LC 214 art. 12 §2º V). Chave do
   *  caso LIGADA por padrão: ausente/NULL = true. Opcional pelo mesmo motivo do `pis_cofins_regime`. */
  iss_da_compra?: boolean | null
  /** 6g: tirar o ICMS-ST da compra da base do PIS/COFINS da venda (STJ Tema 1.125). DESLIGADA por padrão:
   *  ausente/NULL = false. */
  pis_cofins_sem_icms_st?: boolean | null
  /** 6h (D-6h-1): o regime da VENDA. Ausente/NULL = legado 6g (o prevalente das compras decide a saída). O hub
   *  sempre o manda (coluna NOT NULL, padrão 'normal'); o banco desta origem não tem a coluna. */
  regime_da_saida?: RegimeSaida | null
  /** 6h: MVA do ICMS-ST (fração: 0,40 = 40%) — fabricação + `st`. NULL = não informada. */
  mva_st_rate?: NumericDb | null
  /** 6h: alíquota interna do ICMS no destino (fração) — fabricação + `st`. */
  icms_interno_destino_rate?: NumericDb | null
  /** 6h: alíquotas concentradas do fabricante monofásico (fração) — fabricação + `monofasico`, fora do Simples. */
  pis_monofasico_rate?: NumericDb | null
  cofins_monofasico_rate?: NumericDb | null
  /** S4 (§15.3): os ITENS DO ORÇAMENTO do caso, já ordenados por `ordem`. NÃO é uma coluna: é
   *  composto NA BORDA (carregarCaso/getCasoDetalhe) e viaja DENTRO da CasoRow porque a parcela é
   *  parte do caso — assim o input_hash e o row→motor recebem a repartição sem que o chamador
   *  precise carregá-la à parte. AUSENTE/vazio = caso PURO (1a/2a/3a idênticos). */
  parcelas?: ParcelaRow[]
  status: StatusCaso
  input_hash: string | null
  engine_version: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

/** tributos_json esperado: {icms, icms_st, pis, cofins, ipi, iss} strings decimais; chave AUSENTE ≠ zero.
 *  `iss` (6g) é lido pelo motor; o formulário desta origem ainda não o grava. */
export interface ComponenteRow {
  id: string
  caso_id: string
  ordem: number
  descricao: string
  tipo: TipoComponente
  natureza_destino: Natureza[]
  origem: OrigemComponente
  operacao_fiscal_id: string | null
  fornecedor_regime: FornecedorRegime
  regime_item: RegimeItem
  quantidade: NumericDb | null
  valor_bruto: NumericDb
  aliquota_rate: NumericDb | null
  tributos_json: unknown
  com_ibscbs: boolean
  origem_ref_json: unknown
  creditavel_hoje_override: boolean | null
  creditavel_reforma_override: boolean | null
  /** 6h (D-6h-2): o crédito de cada tributo, fração 0..1 do valor legal (cópia da categoria de despesa — Spec 004,
   *  C1). NULL = automático (o override e, sem ele, a matriz). Opcionais: o banco desta origem não tem as colunas. */
  credito_icms_frac?: NumericDb | null
  credito_pis_cofins_frac?: NumericDb | null
  credito_ibscbs_frac?: NumericDb | null
  /** 6h (D-6h-2): redução da alíquota de IBS/CBS DA COMPRA (LC 214: 0,3 / 0,6 / 1). NULL/0 = alíquota cheia. */
  reducao_ibscbs_frac?: NumericDb | null
  /** 6i (D-6i-2): o anexo e a RBT12 do FORNECEDOR do Simples por dentro — os dois preenchidos ou os dois NULL (não
   *  informado: crédito de IBS/CBS zero, com aviso). Opcionais: o banco desta origem não tem as colunas. */
  fornecedor_simples_anexo?: SimplesAnexo | null
  fornecedor_simples_rbt12?: NumericDb | null
  override_by: string | null
  override_at: string | null
  observacao: string | null
  created_at: string
  updated_at: string
}

/**
 * S4 (§15.3): a PARCELA é o ITEM do orçamento, não "uma por natureza" — duas mercadorias com NCM/ST
 * diferentes são DUAS linhas, cada uma com a sua alíquota (por isso as alíquotas são colunas daqui e
 * não do caso). Chave de negócio: (caso_id, ordem).
 * AUSÊNCIA ≠ ZERO nas 4 alíquotas (convenção da casa, valendo aqui do banco à tela): as colunas são
 * NULLABLE e SEM default na 0328 — **NULL = herda a alíquota do CASO** (o motor faz `parcela.X ??
 * caso.X`), **0 = isenção EXPLÍCITA neste item** (a máquina não tem ISS; a instalação não tem ICMS).
 * Copiar a alíquota do caso na tela, como se fazia, apagava essa distinção; deixar o branco virar 0
 * precificava o item a 0% em silêncio (−26% no dourado do §15.0). O NULL viaja intacto: tela → zod →
 * RPC → coluna → motor.
 */
export interface ParcelaRow {
  id: string
  caso_id: string
  ordem: number
  natureza: Natureza
  descricao: string
  preco_hoje: NumericDb | null
  /** keep_unit_profit: lucro-alvo DESTE item (dado do orçamento, igual ao preço — §15.1/D3). */
  lucro_alvo: NumericDb | null
  icms_saida_rate: NumericDb | null
  iss_saida_rate: NumericDb | null
  ipi_saida_rate: NumericDb | null
  is_rate: NumericDb | null
  /** LC 123 art. 18 §4º: o anexo DESTA receita (a RBT12 segue única, §1º-A). NULL = anexo do caso. */
  simples_anexo: SimplesAnexo | null
  /** subitem da lista da LC 116 informado pelo usuário — vai verbatim p/ a memória (defesa do enquadramento) */
  lc116_subitem: string | null
  /** 6h (D-6h-1): o regime da venda DESTE item e os seus parâmetros — NULL = herda o do caso, campo a campo
   *  (o motor faz `parcela.X ?? caso.X`, como nas alíquotas). Opcionais: o banco desta origem não tem as colunas. */
  regime_da_saida?: RegimeSaida | null
  mva_st_rate?: NumericDb | null
  icms_interno_destino_rate?: NumericDb | null
  pis_monofasico_rate?: NumericDb | null
  cofins_monofasico_rate?: NumericDb | null
  origem: OrigemParcela
  origem_ref_json: unknown
  observacao: string | null
  created_at: string
  updated_at: string
}

export interface ResultadoRow {
  id: string
  caso_id: string
  input_hash: string
  engine_version: string | null
  colunas_json: unknown
  avisos_json: unknown
  calculated_by: string | null
  calculated_at: string
}

// ── DTOs (fronteira server→client — SÓ strings) ──────────────────────────────────────────────────
/** Frações do caso como string decimal ('0.05' = 5%); dinheiro '1234.56'. */
export interface CasoDTO {
  id: string
  empresa_id: string
  regime_vendedor: RegimeVendedor
  simples_anexo: SimplesAnexo | null
  simples_rbt12: string | null
  simples_modo_reforma: SimplesModoReforma | null
  nome: string
  descricao: string | null
  unidade: string | null
  naturezas: Natureza[]
  ncm: string | null
  nbs: string | null
  cclasstrib: string | null
  cst_ibscbs: string | null
  municipio_ibge: string | null
  comissao_rate: string
  taxa_financeira_rate: string
  rateio_fixas_rate: string
  margem_alvo_rate: string
  objetivo: Objetivo
  preco_hoje: string | null
  lucro_alvo: string | null
  cliente_tipo: ClienteTipo
  cliente_regime: ClienteRegime
  cliente_credita_pis_cofins: boolean
  cliente_uf: string | null
  icms_saida_rate: string
  /** S2: fração decimal ('0.1' = 10%), molde do icms_saida_rate. */
  ipi_saida_rate: string
  /** S2: fração decimal; '0' = não sujeito ao IS. */
  is_rate: string
  /** S3: fração decimal ('0.05' = 5%), molde do icms/ipi_saida_rate. */
  iss_saida_rate: string
  credito_comprador_frac: string
  repasse_fornecedor_frac: string
  anos_ref: number[]
  /** S4: null no caso puro (a tela só pergunta quando serviço se mistura a revenda/fabricação). */
  enquadramento_misto: EnquadramentoMisto | null
  /** §22: os TRÊS estados crus — a tela precisa distinguir "não informado" de "nao_cumulativo"
   *  para saber se ainda cobra a resposta. */
  pis_cofins_regime: PisCofinsRegime | null
  /** S4: os itens do orçamento, ordenados por `ordem`; [] = caso PURO. */
  parcelas: ParcelaDTO[]
  status: StatusCaso
  input_hash: string | null
  engine_version: string | null
  created_at: string
  updated_at: string
}

/** Parcela na fronteira server→client: SÓ strings (fração '0.18'; dinheiro '1234.56'). Alíquota
 *  `null` = em branco no item = herda a do caso; '0' = isento NESTE item (ausência ≠ zero). */
export interface ParcelaDTO {
  id: string
  ordem: number
  natureza: Natureza
  descricao: string
  preco_hoje: string | null
  lucro_alvo: string | null
  icms_saida_rate: string | null
  iss_saida_rate: string | null
  ipi_saida_rate: string | null
  is_rate: string | null
  simples_anexo: SimplesAnexo | null
  lc116_subitem: string | null
  origem: OrigemParcela
  /** proveniência (nº da proposta / centro de custo) — passthrough OPACO, molde do componente. */
  origem_ref_json: Record<string, unknown>
  observacao: string | null
}

export interface ComponenteTributosDTO {
  icms: string | null
  icms_st: string | null
  pis: string | null
  cofins: string | null
  ipi: string | null
}

export interface ComponenteDTO {
  id: string
  ordem: number
  descricao: string
  tipo: TipoComponente
  natureza_destino: Natureza[]
  origem: OrigemComponente
  operacao_fiscal_id: string | null
  /** Snapshot de proveniência da NF (jsonb da 0322) — passthrough OPACO: nunca parsear valores daqui
   *  (dinheiro segue nos campos-string do DTO); {} = sem snapshot. Precisa cruzar a fronteira e voltar
   *  no salvar (AC-113): a RPC faz DELETE+REINSERT e grava '{}' quando a chave falta. */
  origem_ref_json: Record<string, unknown>
  fornecedor_regime: FornecedorRegime
  regime_item: RegimeItem
  quantidade: string | null
  valor_bruto: string
  aliquota_rate: string | null
  tributos: ComponenteTributosDTO
  com_ibscbs: boolean
  creditavel_hoje_override: boolean | null
  creditavel_reforma_override: boolean | null
  observacao: string | null
}

// ── Colunas do resultado (§6) — snapshot persistido em colunas_json e lido pela tela ─────────────
export interface PassoMemoriaDTO {
  rotulo: string
  valor: string
}

export interface CreditoDTO {
  /** 'ICMS' | 'PIS' | 'COFINS' | 'IPI' | 'IBSCBS' */
  tributo: string
  valor: string
  /** regra aplicada, em texto (ex.: 'BR-101 mão de obra: sem crédito') */
  regra: string
}

export interface ComponenteCustoDTO {
  descricao: string
  tipo: TipoComponente
  custoBruto: string
  /** só reforma (§4.4): valor_bruto − repasse × tributos por dentro que saem */
  baseEconomica?: string
  creditos: CreditoDTO[]
  custoLiquido: string
  /** true quando um override humano decidiu o crédito desta linha (BR-104) */
  override: boolean
  memoria: string[]
}

export interface CustoColunaDTO {
  custoBruto: string
  creditosTotal: string
  creditosPorTributo: Record<string, string>
  custoLiquido: string
  componentes: ComponenteCustoDTO[]
  memoria: PassoMemoriaDTO[]
  avisos: string[]
}

/** Um tributo da formação do preço; aliquotaPct já formatada pt-BR (ex.: '21,65'). */
export interface TributoPrecoDTO {
  codigo: string
  aliquotaPct: string
  valor: string
  /** 6h (CALC-10): a BASE do tributo ('112.14'), presente só quando ela difere do preço econômico — PIS/COFINS sem
   *  o ICMS (Tema 69), IBS/CBS sem ICMS/ISS/PIS/COFINS (LC 214 art. 12 §2º V), ICMS com o IPI (venda a
   *  consumidor final), ICMS-ST do substituto ((P + IPI) × (1 + MVA)). Ausente = a base é o preço econômico
   *  (e snapshot gravado antes da 6h não a tem: a tela segue mostrando só a alíquota). */
  base?: string
}

export interface PrecoColunaDTO {
  precoEconomico: string
  tributosNoPreco: TributoPrecoDTO[]
  tributosPorFora: TributoPrecoDTO[]
  totalTributosNoPreco: string
  totalTributosPorFora: string
  totalNota: string
  receitaLiquida: string
  comissao: string
  taxaFinanceira: string
  rateioFixas: string
  lucroUnitario: string
  /** BR-105: lucro ÷ preço econômico, em % pt-BR */
  margemSobrePrecoEconomicoPct: string
  /** informativa: lucro ÷ total da nota, em % pt-BR */
  margemSobreTotalPct: string
  memoria: PassoMemoriaDTO[]
}

export interface CompradorColunaDTO {
  creditoComprador: string
  custoCompradorLiquido: string
  memoria: PassoMemoriaDTO[]
}

/** Regra aplicada na coluna (auditoria NFR-002): versão do catálogo por tributo. */
export interface RegraAplicadaDTO {
  codigo: string
  aliquotaPct: string
  modo: string
  ruleVersion: string
}

/**
 * Uma coluna do comparativo (HOJE | ano da reforma). Coluna de ANO pode vir em ERRO (AC-110 —
 * Calculadora indisponível): nesse caso só {lado, ano, erro, motivo} — custo/preco/comprador ausentes.
 */
export interface ColunaDTO {
  lado: Lado
  /** undefined em HOJE */
  ano?: number
  erro?: true
  motivo?: string
  /** §17.9: POR QUE não há número — `falha` (quebrou, grita) × `aguardando_lei` (o Senado não fixou
   *  o ano ainda, §17.4). Ausente = `falha`: snapshot gravado antes da §17.9 não tem o campo, e o
   *  padrão tem de ser o que grita. Vem do motor (`ColunaErro.causa`), nunca de leitura do texto. */
  causa?: 'falha' | 'aguardando_lei'
  custo?: CustoColunaDTO
  preco?: PrecoColunaDTO
  comprador?: CompradorColunaDTO
  regras?: RegraAplicadaDTO[]
  /** §19.1: `code@version` do set de alíquotas nominais de IBS/CBS usado neste ano (2027+). Ausente em
   *  HOJE, em 2026 e em todo snapshot gravado antes da 6b — e a ausência não é buraco, é "não havia
   *  premissa nossa aqui" (ou "este cálculo é anterior ao rastro"). */
  premissaAliquotasNominais?: string
  avisos?: string[]
  /** S4 (§15.7): a QUEBRA POR ITEM desta mesma coluna — a coluna de cima é a Σ destas (G04). Ausente
   *  no caso puro. Mora DENTRO da coluna (e não ao lado do resultado) porque é assim que ela viaja
   *  inteira pelo canal que já existe: colunas_json do snapshot, o mesmo tanto no retorno da action
   *  quanto na releitura da página — sem isso a quebra morreria na fronteira server→client. */
  porParcela?: ParcelaColunaDTO[]
}

/** Uma parcela (item do orçamento) DENTRO de uma coluna: a sua identificação + a sua própria coluna,
 *  com preço, tributos, lucro e memória — é a linha que prova ao cliente por que repartir importa. */
export interface ParcelaColunaDTO {
  ordem: number
  natureza: Natureza
  descricao: string
  coluna: ColunaDTO
}

/** Snapshot de UM cálculo (1 linha de precificacao_resultados). */
export interface ResultadoDTO {
  /** id da linha de `precificacao_resultados` — 5a (§16.8): é o elo que leva do papel exportado ao
   *  snapshot exato e, por ele, ao `audit_log` (`precificacao_caso_calculado`, já gravado pela RPC com
   *  o actor). Sem migration nenhuma; era simplesmente descartado no mapeamento. */
  id: string
  engineVersion: string | null
  inputHash: string
  calculatedAt: string
  hoje: ColunaDTO
  anos: ColunaDTO[]
  avisos: string[]
}

// ── Agregados de tela ─────────────────────────────────────────────────────────────────────────────
export interface CasoDetalhe {
  caso: CasoDTO
  componentes: ComponenteDTO[]
  empresa: EmpresaPrecificacaoPick | null
  ultimoResultado: ResultadoDTO | null
  /** true quando o input ATUAL (caso+componentes) difere do input_hash do último resultado. */
  resultadoDesatualizado: boolean
}

/**
 * O preço na LISTA (5a, §16.6) — o total da NOTA hoje × 2033 e o Δ, direto do último snapshot.
 * É o total da nota, e não o preço econômico, porque em 2033 IBS/CBS saem por fora: o econômico cai
 * ~37% e o total cai ~21%, e só o total é comparável entre os dois mundos.
 * `mostraNumero=false` ⇒ traço + `chip` com o motivo — número esmaecido é lido como número.
 */
export interface ResumoPrecoCaso {
  estado: EstadoSnapshot
  mostraNumero: boolean
  chip: string | null
  /** §17.4: o ÚLTIMO ano CALCULÁVEL — 2033 quando o catálogo cobrir tudo, 2028 enquanto o Senado não
   *  fixar as alíquotas de 2029+. null quando nenhum ano da reforma tem número. */
  anoFinal: number | null
  /** decimais do DTO ('291.12'); null quando a coluna não existe ou veio em erro */
  totalHoje: string | null
  totalFinal: string | null
  /** já formatado ('−20,68%'); null quando as duas pontas não vieram do MESMO snapshot */
  deltaPct: string | null
  /** motivo da coluna final quando ela veio com erro (AC-110) */
  motivoFinal: string | null
}

export interface CasoListItem {
  id: string
  empresa_id: string
  nome: string
  naturezas: Natureza[]
  regime_vendedor: RegimeVendedor
  objetivo: Objetivo
  status: StatusCaso
  updated_at: string
  empresa: EmpresaPrecificacaoPick | null
  resumo: ResumoPrecoCaso
}
