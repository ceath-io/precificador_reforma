// CONTRATO de tipos do motor de PRECIFICAÇÃO POR OPERAÇÃO (spec v2, docs/ai-spec/precificacao-tributaria/20).
// PURO: só tipos + enums. Nada aqui importa Supabase/fetch. Dinheiro em Money (centavos bigint) e frações em
// Rate (escala 10) — nunca float (ADR-PT-006). Os enums usam a grafia da spec/banco (MAIÚSCULO p/ regimes),
// de propósito distinta dos de contracts.ts (minúsculo) — não misturar.
//
// Arquivos que implementam este contrato (fatia 1a — comércio):
//   custo-liquido.ts   → custoLiquidoHoje / custoLiquidoReforma   (matriz de crédito §4)
//   precificar.ts      → precificarOperacao / custoCompradorOperacao (formação do preço §5, comprador §5.5)
//   simples.ts         → aliquotasSimplesPrecificacao             (DAS + parcelas da repartição)
//   colunas.ts         → calcularColunas                           (HOJE | anos da reforma, §6)

import type { Money, Rate } from '../money'
import type { EspecTributo, ComponenteTributo, PassoMemoria, EstrategiaPreco } from '../preco-engine'
import type { RegraTributo } from '../preco-catalogo'
import type { AnexoSimples } from '../regimes/simples'

// ─── Enums (espelham os CHECKs da migration 0322) ─────────────────────────────────────────────────
export type RegimeVendedor = 'SIMPLES' | 'PRESUMIDO' | 'REAL'
export type SimplesModoReforma = 'por_dentro' | 'por_fora'
export type Natureza = 'revenda' | 'fabricacao' | 'servico'
export type TipoComponente =
  | 'mercadoria_revenda'
  | 'insumo'
  | 'mao_de_obra'
  | 'servico_tomado'
  | 'despesa_direta'
  | 'rateio_indireto'
  | 'tributo_nao_reformado'
export type OrigemComponente = 'nfe' | 'manual'
export type FornecedorRegime = 'REGULAR' | 'SIMPLES_POR_DENTRO' | 'SIMPLES_POR_FORA'
export type RegimeItem = 'normal' | 'st' | 'monofasico' | 'isento'
/**
 * 6h (D-6h-1): o regime da VENDA, campo próprio do caso (e de cada item do orçamento). O regime das COMPRAS
 * (`Componente.regimeItem`) só governa o crédito da compra, nunca a saída. Mesmos valores do regime do item,
 * com a semântica da lei por eixo:
 *   revenda    — st = substituído (ICMS da saída 0; no Simples a parcela de ICMS sai do DAS); monofasico =
 *                revenda a alíquota zero (PIS/COFINS 0; no Simples as parcelas saem do DAS); isento = ICMS da
 *                saída 0 (sem estorno: a emenda o prevê só na fabricação).
 *   fabricacao — st = SUBSTITUTO (ICMS próprio + ICMS-ST retido por fora, LC 87 arts. 6º e 8º);
 *                monofasico = FABRICANTE (PIS/COFINS pelas alíquotas concentradas, Lei 10.147/2000 e afins);
 *                isento = ICMS da saída 0 e estorno do crédito de ICMS das compras (LC 87 art. 21 I).
 *   servico    — só `normal` (receita de prestação não é ST nem monofásica): outro valor → aviso, tratado normal.
 * AUSENTE = legado (o regime prevalente das linhas de compra decide a saída, como na 6g). O hub sempre o manda
 * (coluna NOT NULL, padrão 'normal'): lá as linhas de compra nunca decidem a saída.
 */
export type RegimeSaida = RegimeItem
export type ClienteTipo = 'b2b' | 'b2c'
export type ClienteRegime = 'REGULAR' | 'SIMPLES'
/**
 * O que a conta mantém fixo. 6i (D-6i-1): `keep_invoice_total` fixa o TOTAL DA NOTA (o que o cliente paga) em todas
 * as colunas — os tributos por fora saem de dentro dele, e o que varia é o preço econômico e o lucro. É o contrato
 * de valor fechado; `keep_price` é o preço SEM os tributos por fora fechado, com o imposto somado em cima.
 */
export type Objetivo = 'keep_margin_percent' | 'keep_price' | 'keep_unit_profit' | 'keep_invoice_total'
export type Lado = 'hoje' | 'reforma'

export const REGIMES_VENDEDOR: readonly RegimeVendedor[] = ['SIMPLES', 'PRESUMIDO', 'REAL']
export const TIPOS_COMPONENTE: readonly TipoComponente[] = [
  'mercadoria_revenda', 'insumo', 'mao_de_obra', 'servico_tomado', 'despesa_direta', 'rateio_indireto', 'tributo_nao_reformado',
]
/** Tipos que PODEM gerar crédito na compra (§4.1/§4.2). Os demais entram integrais no custo (BR-101). */
export const TIPOS_COM_CREDITO_POTENCIAL: readonly TipoComponente[] = ['mercadoria_revenda', 'insumo', 'servico_tomado']

// ─── Componente de custo (linha marcada pelo usuário — D2) ────────────────────────────────────────
/** Tributos DESTACADOS na compra (NF-e ou digitados). Ausente = não informado (≠ zero). */
export interface TributosDestacados {
  icms?: Money
  icmsSt?: Money
  pis?: Money
  cofins?: Money
  ipi?: Money
  /** 6g: ISS do serviço tomado. Nunca credita (cumulativo); na reforma sai do preço do fornecedor na régua
   *  do ADCT 129 e, enquanto fica, sai da base do IBS/CBS (LC 214 art. 12 §2º V). Só vale com
   *  `CasoPrecificacao.issDaCompra` (ausente = considerado). */
  iss?: Money
}

/** 6i (D-6i-2): o que define quanto de IBS e de CBS o fornecedor do Simples por dentro recolhe no DAS. */
export interface FornecedorSimples {
  anexo: AnexoSimples
  rbt12: Money
}

export interface Componente {
  id?: string
  descricao: string
  tipo: TipoComponente
  /** informativa (não entra no cálculo — valorBruto já é o total da linha) */
  quantidade?: string
  /** total pago ao fornecedor pela linha (inclui IPI/ST não recuperáveis). 0 em `tributo_nao_reformado`. */
  valorBruto: Money
  tributos: TributosDestacados
  fornecedorRegime: FornecedorRegime
  /** 6i (D-6i-2): só `SIMPLES_POR_DENTRO` — o anexo e a RBT12 do FORNECEDOR, de onde sai o IBS/CBS que ele recolhe no
   *  DAS (o crédito de quem compra, LC 214 art. 47 §9º II). AUSENTE = não informado → crédito zero, com aviso. */
  fornecedorSimples?: FornecedorSimples
  regimeItem: RegimeItem
  /** só `despesa_direta`: vem com IBS/CBS destacado → creditável na reforma (§4.2) */
  comIbsCbs: boolean
  /** só `tributo_nao_reformado`: % sobre o preço, INCLUDED, idêntico em todas as colunas (BR-103) */
  aliquotaNoPreco?: Rate
  /** S4 (§15.3): a que PARCELA(s) do orçamento esta linha de custo pertence — dado de NEGÓCIO
   *  ("existe a definição do que será adquirido para cada atividade", Mauro 09-set), não marcação fiscal.
   *  Cardinalidade 1 = apropriação DIRETA (Lei 10.833 art. 3º §8º I); ≥2 = custo COMUM, rateado entre elas;
   *  AUSENTE = comum a todas as naturezas do caso (default seguro: nunca atribui o custo a uma só).
   *  Em caso PURO é ignorado (só existe uma natureza) — as fatias 1a/2a/3a seguem idênticas. */
  naturezaDestino?: Natureza[]
  /** NULL/undefined = deriva pela matriz (§4); true/false = decisão humana (BR-104).
   *  6h (D-6h-3): `true` = crédito INTEGRAL do que o REGIME DO VENDEDOR permite (nunca além dele); `false` =
   *  nada. Vale para qualquer tipo, inclusive despesa direta e rateio; mão de obra e tributo não reformado
   *  nunca creditam. O `hoje` governa ICMS, PIS/COFINS e IPI; o `reforma`, o IBS/CBS. */
  creditavelHojeOverride?: boolean | null
  creditavelReformaOverride?: boolean | null
  /**
   * 6h (D-6h-2): o crédito POR TRIBUTO, copiado da categoria de despesa do escritório (Spec 004, C1). Fração
   * 0..1 do VALOR LEGAL do crédito (0 = não credita, 1 = integral, 0,4 = 40%). AUSENTE/NULL = segue o
   * override e, sem ele, a matriz automática. Precedência em cada tributo: fração → override → automático;
   * o regime do vendedor vence as duas decisões humanas (Simples nada; Presumido e Real cumulativo só ICMS).
   * Valor legal: ICMS = o destacado (também o que resta de 2027 a 2032); PIS/COFINS = pela base legal do Real
   * (valor − ICMS − ICMS-ST − IPI creditado) × alíquotas REAL-LEI-9430; IBS/CBS = o pago na compra.
   */
  creditoIcmsFrac?: Rate | null
  creditoPisCofinsFrac?: Rate | null
  creditoIbsCbsFrac?: Rate | null
  /** 6h (D-6h-2): redução da alíquota de IBS/CBS DA COMPRA (LC 214: 0,3 / 0,6 / 1 = alíquota zero). AUSENTE/0 =
   *  alíquota cheia. O IBS/CBS por fora da compra é base × alíquota do ano × (1 − redução); o crédito parte dele. */
  reducaoIbsCbsFrac?: Rate | null
}

// ─── Contexto do vendedor e parâmetros ────────────────────────────────────────────────────────────
export interface ContextoSimples {
  anexo: AnexoSimples
  rbt12: Money
  modoReforma: SimplesModoReforma
}

export interface ContextoVendedor {
  regime: RegimeVendedor
  /** obrigatório quando regime = 'SIMPLES' */
  simples?: ContextoSimples
  /** S2 (§13.2): eixo da matriz — industrial = inclui 'fabricacao' (credita IPI de `insumo` hoje).
   *  AUSENTE = {revenda} (compat 1a: chamador antigo segue com a semântica de comércio).
   *  Conteúdo não suportado (servico, mistas) → erro explícito, nunca cálculo silencioso (AC-206). */
  naturezas?: Natureza[]
  /**
   * §22 (DP-S3): o caso foi marcado como PIS/COFINS CUMULATIVO — art. 10 da Lei 10.833.
   *
   * Só tem efeito no LUCRO REAL: no Presumido a cumulatividade já é a regra e no Simples nada disso
   * se aplica (§4.1). Quando verdadeiro, duas coisas mudam JUNTAS e nenhuma pode viajar sozinha:
   * a saída passa a 3,65% E o crédito de PIS/COFINS na entrada some. Cobrar a alíquota cumulativa
   * mantendo o crédito produziria um número que não existe em lugar nenhum.
   *
   * AUSENTE ≠ `false`: ausente é "ninguém informou" (o motor calcula como não-cumulativo E avisa);
   * `false` é "alguém olhou e disse que é não-cumulativo" (calcula igual, sem aviso).
   *
   * ⚠ Os TRÊS estados são do MOTOR, não da camada de cima: é `colunas.ts` que emite o
   * AVISO_REAL_SERVICO_CUMULATIVO, testando `=== undefined`. Quem mapear a coluna do banco para cá
   * tem de preservar a ausência — colapsar NULL em `false` deixa o aviso inalcançável (§22.8).
   */
  pisCofinsCumulativo?: boolean
  /**
   * 6g: alíquotas do crédito NÃO cumulativo de PIS e de COFINS do próprio vendedor do Lucro Real (fonte única
   * REAL-LEI-9430, injetada pela camada de run). O crédito é a alíquota sobre o valor da aquisição sem o ICMS e
   * o ICMS-ST (Leis 10.637/10.833 art. 3º; §2º III pela Lei 14.592/2023; STJ Temas 1.231 e 1.364), qualquer que
   * seja o regime do fornecedor — inclusive do Simples (ADI SRF 15/2007). AUSENTE = o comportamento antigo
   * (credita os destacados), mantido só para chamador que não injeta; a produção sempre injeta.
   */
  aliquotasCreditoPisCofins?: { pis: Rate; cofins: Rate }
  /**
   * 6h (D-6h-1): a SAÍDA do industrial é isenta de ICMS pelo regime da venda do caso (`regimeDaSaida = 'isento'`
   * na fabricação) — o crédito de ICMS das compras é ESTORNADO (LC 87 art. 21 I): 0 em toda linha, com memória,
   * mesmo sob decisão humana (o regime vence o "Sim"). Injetado pelo orquestrador; ausente = sem estorno (legado
   * e revenda isenta, que a emenda não estorna).
   */
  estornaCreditoIcms?: boolean
}

export interface MatrizComercial {
  comissao: Rate
  taxaFinanceira: Rate
  rateioFixas: Rate
  margemAlvo: Rate
}

export interface Cliente {
  tipo: ClienteTipo
  regime: ClienteRegime
  /** B2B regular no Lucro Real credita PIS/COFINS hoje (§5.5) */
  creditaPisCofins: boolean
}

/** Parâmetros do lado REFORMA para o custo (§4.2/§4.4). `aliqIbsCbs` = IBS+CBS combinada do ano (Calculadora). */
export interface ParametrosReformaCusto {
  ano: number
  aliqIbsCbs: Rate
  /** fração da desoneração que o fornecedor repassa no preço (DP-2; default 1) */
  repasseFornecedorFrac: Rate
  /**
   * 6i (D-6i-2): a parcela de IBS e CBS no DAS de um fornecedor do Simples por dentro, NESTE ano (fração da receita
   * dele) — o crédito de quem compra é valor da compra × parcela (LC 214 art. 47 §9º II; LC 123 art. 23 §§1º-A e 2º).
   */
  parcelaIbsCbsNoDas?: (fornecedor: FornecedorSimples) => Rate
  /** @deprecated 6i: até a 6h, o crédito do Simples por dentro era a alíquota cheia × esta fração única, digitada.
   *  Só o chamador antigo a manda (a produção não manda mais); presente, vale no lugar de `parcelaIbsCbsNoDas`. */
  creditoSimplesPorDentroFrac?: Rate
  /**
   * Transição (§5.3, ADCT 128): fração do ICMS (e ICMS-ST) destacado na compra que DEIXA de existir no ano
   * = 1 − fracaoIcmsVigente(ano) → 0 em 2026–2028, 0,1/0,2/0,3/0,4 em 2029–2032, 1 de 2033. Aplica-se sobre a
   * parcela ICMS+ST de `tributosQueSaem` (§4.4) — nunca sobre o fatorVigencia do catálogo (lado do preço).
   */
  fracaoIcmsQueSai: Rate
  /** PIS/COFINS extintos e IPI zerado a partir de 2027 (`!pisCofinsVigente(ano)`); false em 2026 */
  pisCofinsIpiSaem: boolean
  /** 6g: fração do ISS destacado na compra que DEIXA de existir no ano = 1 − fracaoIssVigente(ano) (ADCT 129):
   *  0 até 2028, 0,1..0,4 em 2029–2032, 1 de 2033. AUSENTE = 0 (nada sai — chamador antigo). */
  fracaoIssQueSai?: Rate
}

// ─── Saída do custo líquido (§4.5) ────────────────────────────────────────────────────────────────
export interface CreditoComponente {
  /** 'ICMS' | 'PIS' | 'COFINS' | 'IPI' | 'IBSCBS' */
  tributo: string
  valor: Money
  /** regra aplicada, em texto, p/ a memória (ex.: 'BR-101 mão de obra: sem crédito') */
  regra: string
}

export interface ComponenteCusto {
  componente: Componente
  /** o que a linha custa ANTES de créditos (hoje: valorBruto; reforma: base econômica + IBS/CBS por fora) */
  custoBruto: Money
  /** só reforma: valorBruto − repasse × (tributos por dentro que saem) (§4.4) */
  baseEconomica?: Money
  creditos: CreditoComponente[]
  custoLiquido: Money
  /** true quando um override humano decidiu o crédito desta linha */
  override: boolean
  memoria: string[]
}

export interface ResultadoCustoLiquido {
  lado: Lado
  ano?: number
  custoBruto: Money
  creditosTotal: Money
  /** soma dos créditos por tributo (chave = CreditoComponente.tributo) */
  creditosPorTributo: Record<string, Money>
  custoLiquido: Money
  componentes: ComponenteCusto[]
  memoria: PassoMemoria[]
  avisos: string[]
}

// ─── Saída da formação do preço (§5, §6) ──────────────────────────────────────────────────────────
export interface EntradaPrecificarOperacao {
  custoLiquido: Money
  matriz: MatrizComercial
  /** regras do ano já com alíquota resolvida (catálogo + dinâmicas); INCLUDED no divisor, OUTSIDE por cima */
  tributos: EspecTributo[]
  objetivo: Objetivo
  /** keep_price: preço ECONÔMICO a manter (o vendedor "fica" com ele; tributos por fora somam em cima).
   *  6i — keep_invoice_total: o TOTAL DA NOTA a manter (os tributos por fora saem de dentro dele). */
  precoHoje?: Money
  /** keep_unit_profit: lucro unitário-alvo em R$ */
  lucroAlvo?: Money
}

export interface ColunaPreco {
  estrategia: EstrategiaPreco
  precoEconomico: Money
  tributosNoPreco: ComponenteTributo[]
  tributosPorFora: ComponenteTributo[]
  totalTributosNoPreco: Money
  totalTributosPorFora: Money
  /** invoiceTotal = preço econômico + Σ por fora */
  totalNota: Money
  /** preço econômico − Σ no preço (o que sobra p/ cobrir comercial + custo + lucro) */
  receitaLiquida: Money
  comissao: Money
  taxaFinanceira: Money
  rateioFixas: Money
  lucroUnitario: Money
  /** BR-105: lucro ÷ preço econômico */
  margemSobrePrecoEconomico: Rate
  /** informativa: lucro ÷ total da nota */
  margemSobreTotal: Rate
  memoria: PassoMemoria[]
}

export interface ResultadoComprador {
  creditoComprador: Money
  custoCompradorLiquido: Money
  memoria: PassoMemoria[]
}

// ─── Simples: alíquotas p/ precificação (repartição da faixa) ─────────────────────────────────────
export interface AliquotasSimplesPrecificacao {
  faixa: number
  /** alíquota efetiva do DAS (toda a carga) */
  aliqEfetiva: Rate
  /** parcelas da alíquota efetiva por tributo da repartição (0 quando fora do DAS, ex.: sublimite) */
  parcelaIcms: Rate
  parcelaPis: Rate
  parcelaCofins: Rate
  /** S2 (§13.3): parcela de IPI da repartição (Anexo II) — sai do DAS por-fora a partir de 2027
   *  (corte seco, padrão PIS/COFINS). AUSENTE = 0 (anexos sem IPI / chamador 1a). */
  parcelaIpi?: Rate
  /** S3 (§14.3): parcela de ISS da repartição (Anexos III/IV/V) — sai do DAS por-fora GRADUAL:
   *  × (1 − fracaoIssVigente(ano)) em 2029-2032 (ADCT 129; ≠ corte seco do IPI). AUSENTE = 0. */
  parcelaIss?: Rate
  sublimiteExcedido: boolean
  /** 6i (D-6i-5): só no Anexo II — as alíquotas pela tabela do Anexo I, que tributa a indústria de 2027 em diante
   *  (LC 123 art. 18 §4º I e §5º, red. LC 214). Ver `aliquotasDoAno`, em simples.ts. */
  desde2027?: AliquotasSimplesPrecificacao
  /** 6i: presente só com o teto de 5% do ISS aplicado (5ª faixa dos Anexos III e IV) — as participações da tabela,
   *  para repartir o DAS quando o teto cai com a régua do ADCT 129 (ver `parcelaIbsCbsNoDas`, em simples.ts). */
  tetoIss?: { fixo: Rate; participacaoIss: Rate; participacaoPisCofins: Rate }
}

// ─── Entrada do orquestrador de colunas (colunas.ts) — §5/§6 ─────────────────────────────────────
/** O caso de precificação já convertido p/ o motor (numeric → Money/Rate). Feito pela camada de run. */
/**
 * S4 (§15.2) — ENQUADRAMENTO da operação mista. "Mista" NÃO implica repartir: a separação de bases só é
 * lícita quando o serviço está na lista da LC 116 COM ressalva ("exceto o fornecimento de mercadorias" —
 * subitens 7.02, 7.05, 14.01, 14.03, 17.11 e afins). Fora disso a operação tem UMA base só. O sistema NÃO
 * classifica: pergunta (campo obrigatório, sem default, quando serviço se mistura a revenda/fabricacao) e
 * registra a resposta na memória — é a defesa em fiscalização.
 *   bases_separadas_lc116_ressalva → reparte: cada parcela com a sua base e o seu tributo
 *   contratos_autonomos            → reparte: negócios juridicamente distintos na mesma proposta
 *   icms_total                     → COLAPSA p/ mercadoria pura: ICMS sobre o total (serviço fora da lista;
 *                                    a instalação entra como despesa acessória, LC 87 art. 13 §1º II)
 *   iss_total                      → COLAPSA p/ serviço puro: ISS sobre o total (item da lista SEM ressalva)
 */
export type EnquadramentoMisto =
  | 'bases_separadas_lc116_ressalva'
  | 'contratos_autonomos'
  | 'icms_total'
  | 'iss_total'

/**
 * S4 (§15.3) — PARCELA = o ITEM do orçamento/proposta ("são itens separados lançados no orçamento, na
 * proposta e na execução", Mauro 09-set). NÃO é "uma parcela por natureza": duas mercadorias com NCM/ST
 * diferentes são DUAS parcelas, cada uma com a sua alíquota. Cada parcela vira um `CasoPrecificacao` de
 * natureza PURA (`casoDaParcela`) e roda o pipeline que já está em produção — o motor profundo nunca vê
 * natureza mista (`resolverEixo` continua rejeitando: passa a ser a GUARDA de que a decomposição ocorreu).
 */
export interface Parcela {
  /** ordem no orçamento — é a identidade da parcela (NÃO há teto de 3: "teremos de tudo") */
  ordem: number
  natureza: Natureza
  descricao: string
  /** keep_price: preço econômico DO ITEM, transcrito da proposta. Nunca percentual, nunca rateio do custo.
   *  6i — keep_invoice_total: o total DO ITEM, com os tributos por fora dentro. */
  precoHoje?: Money
  /** keep_unit_profit: lucro-alvo DO ITEM */
  lucroAlvo?: Money
  /** alíquotas de saída DA PARCELA (não do caso): duas mercadorias podem ter NCM/base/ST distintos */
  icmsSaida?: Rate
  issSaida?: Rate
  ipiSaida?: Rate
  isRate?: Rate
  /** Simples: anexo DESTA receita (segregação por atividade, LC 123 art. 18 §4º) */
  simplesAnexo?: AnexoSimples
  /** subitem da lista da LC 116 informado pelo usuário — vai VERBATIM p/ a memória (defesa do enquadramento) */
  lc116Subitem?: string
  /** 6h (D-6h-1): o regime da venda DESTE item e os seus parâmetros — AUSENTE = herda o do caso (`casoDaParcela`) */
  regimeDaSaida?: RegimeSaida
  mvaSt?: Rate
  icmsInternoDestino?: Rate
  pisMonofasico?: Rate
  cofinsMonofasico?: Rate
}

export interface CasoPrecificacao {
  vendedor: ContextoVendedor
  naturezas: Natureza[]
  matriz: MatrizComercial
  objetivo: Objetivo
  precoHoje?: Money
  lucroAlvo?: Money
  cliente: Cliente
  /** alíquota de ICMS da saída HOJE (fonte 'input'); ignorada no SIMPLES (dentro do DAS), exceto sublimite */
  icmsSaida: Rate
  /** S2 (§13.3): IPI da saída HOJE, POR FORA (linha 'IPI' dos sets INDUSTRIA, fonte 'input').
   *  AUSENTE = 0 (comércio/legado; linha OUTSIDE 'input' com alíquota efetiva 0 é filtrada). */
  ipiSaida?: Rate
  /** S2 (§13.3): Imposto Seletivo 2027+ (linha 'IS' dos sets INDUSTRIA/SERVICO). 0/ausente = não sujeito. */
  isRate?: Rate
  /** S3 (§14.3): ISS da saída HOJE→2032, INCLUDED (linha 'ISS' dos sets SERVICO, fonte 'input' —
   *  alíquota municipal 2-5%; a rampa 2029-32 é o fatorVigencia do catálogo). AUSENTE = 0 (comércio/indústria). */
  issSaida?: Rate
  repasseFornecedorFrac: Rate
  /** @deprecated 6i (D-6i-4): ver `ParametrosReformaCusto.creditoSimplesPorDentroFrac`. AUSENTE = a regra da lei: o
   *  crédito é a parcela de IBS e CBS no DAS do fornecedor (na compra) e da própria empresa (no cliente). */
  creditoSimplesPorDentroFrac?: Rate
  /** S4 (§15.3): as LINHAS DE RECEITA do orçamento. AUSENTE/vazio = caso PURO (1a/2a/3a — idêntico).
   *  HAVER ITENS é o que faz o motor DECOMPOR — nunca a contagem de naturezas (duas mercadorias com
   *  NCM/ST diferentes são dois itens de UMA natureza, cada um com a sua alíquota). */
  parcelas?: Parcela[]
  /** S4 (§15.2): obrigatório — e só APLICADO — quando as parcelas misturam serviço com revenda/fabricacao;
   *  fora desse domínio não há duas bases a enquadrar e o motor o ignora com aviso. Sem default. */
  enquadramentoMisto?: EnquadramentoMisto
  /** anos da reforma a exibir como colunas principais (default 2027, 2033); a transição completa é sempre calculada */
  anosRef: number[]
  /** 6g: chave do caso "considerar o ISS das compras de serviço". AUSENTE ou true = considera o `iss` informado
   *  nas linhas; false = ignora (o cálculo fica como antes da 6g). */
  issDaCompra?: boolean
  /** 6g: opção do caso "tirar o ICMS-ST da base do PIS/COFINS" (STJ, Tema 1.125), só Presumido/Real com item ST.
   *  AUSENTE ou false = desligada. O montante tirado é o ICMS-ST destacado nas compras das linhas ST. */
  pisCofinsSemIcmsSt?: boolean
  /** 6h (D-6h-1): o regime da VENDA (ver `RegimeSaida`). AUSENTE = legado 6g: o regime prevalente das linhas de
   *  compra decide a saída. Presente, as linhas de compra nunca decidem a saída. */
  regimeDaSaida?: RegimeSaida
  /** 6h: MVA do ICMS-ST (fração: 0,40 = 40%) — só fabricação + `st` (o substituto calcula o ST). */
  mvaSt?: Rate
  /** 6h: alíquota interna do ICMS no destino (fração) — só fabricação + `st`. */
  icmsInternoDestino?: Rate
  /** 6h: alíquotas CONCENTRADAS do PIS e da COFINS do fabricante monofásico (fração) — só fabricação +
   *  `monofasico`, fora do Simples. Sem as duas, o cálculo é recusado (MONOFASICO_SEM_ALIQUOTA). */
  pisMonofasico?: Rate
  cofinsMonofasico?: Rate
}

/** Alíquotas IBS/CBS de um ano, lidas da Calculadora (ibscbs.ts). `total` = soma exata em scaled. */
export interface AliquotasIbsCbs {
  ibs: Rate
  cbs: Rate
  total: Rate
  /**
   * §19.1: o `code@version` do set de ALÍQUOTAS NOMINAIS usado para pedir este ano à Calculadora.
   *
   * Ausente antes de 2027 e em 2026 — e essa ausência é correta, não é buraco: lá a alíquota é da
   * própria API e não existe premissa nossa. De 2027 em diante ela é PREMISSA DO ESCRITÓRIO (§17.1), e é a
   * única do catálogo que é CENÁRIO em vez de lei. Sem este campo, o dia em que o Senado publicar e
   * o catálogo ganhar uma version nova o preço muda e o histórico não sabe dizer por quê.
   */
  ruleVersionNominais?: string
}

/**
 * Tudo que o orquestrador precisa de FORA (I/O feito pela camada de run e injetado — motor puro/testável):
 * regras do catálogo por data, alíquota IBS/CBS por ano (Calculadora), PIS/COFINS do regime (parameter_set) e
 * alíquotas do Simples (repartição da faixa).
 */
export interface ProvedoresColunas {
  /** resolverRegrasTributo(sets do regime, data) — síncrono (sets já carregados) */
  regrasDoAno: (dataOperacao: string) => RegraTributo[]
  /** Calculadora oficial; lançar = coluna do ano em erro (AC-110). NUNCA chamada em ano compensável (2026). */
  aliqIbsCbs: (ano: number) => Promise<AliquotasIbsCbs>
  /** S4 (§15.4): no caso MISTO cada parcela usa a SUA família de catálogo (COMERCIO/INDUSTRIA/SERVICO) —
   *  a estrutura de tributos da mercadoria não é a do serviço. A camada de run carrega os 2-3 conjuntos e
   *  entrega este resolvedor; AUSENTE = caso puro, e `regrasDoAno` (família única) é usada como hoje. */
  regrasDoAnoPorNatureza?: (natureza: Natureza) => (dataOperacao: string) => RegraTributo[]
  /** S4 (§15.6): Simples misto — cada parcela roda com o SEU anexo (segregação por atividade, LC 123 art.
   *  18 §4º) sobre a RBT12 ÚNICA da empresa (§1º-A). AUSENTE = caso puro, e `simples` é usado como hoje. */
  simplesPorAnexo?: (anexo: AnexoSimples) => AliquotasSimplesPrecificacao
  /** PRESUMIDO/REAL: pis + cofins do parameter_set do regime (fonte única) */
  pisCofinsHoje?: Rate
  /** Crédito do ADQUIRENTE no Lucro Real (§5.5/DP-8): pis+cofins NÃO-CUMULATIVOS somados de REAL-LEI-9430
   *  (fonte única — independe do regime do VENDEDOR, Lei 10.833 art. 3º §1º; ADI RFB 15/2007). Exigido
   *  quando o cliente é B2B regular com `creditaPisCofins`; nunca hard-code. */
  pisCofinsComprador?: Rate
  /** 6g: pis e cofins NÃO cumulativos SEPARADOS de REAL-LEI-9430, para o crédito do PRÓPRIO vendedor do Lucro
   *  Real na compra (`ContextoVendedor.aliquotasCreditoPisCofins`). Só no Real não cumulativo. */
  pisCofinsCreditoVendedor?: { pis: Rate; cofins: Rate }
  /** SIMPLES: alíquotas da faixa (aliquotasSimplesPrecificacao) */
  simples?: AliquotasSimplesPrecificacao
  /** 6i (D-6i-2): as alíquotas da faixa de um FORNECEDOR do Simples por dentro, pela mesma tabela do catálogo.
   *  Exigido quando alguma linha traz `fornecedorSimples`. */
  simplesDoFornecedor?: (fornecedor: FornecedorSimples) => AliquotasSimplesPrecificacao
}

// ─── Colunas (HOJE | anos) — §6 ───────────────────────────────────────────────────────────────────
export interface ColunaResultado {
  lado: Lado
  /** undefined em HOJE */
  ano?: number
  custo: ResultadoCustoLiquido
  preco: ColunaPreco
  comprador: ResultadoComprador
  /** regras aplicadas (ruleVersion por tributo) + alíquotas lidas — auditoria NFR-002 */
  regras: Array<{ codigo: string; aliquota: string; modo: string; ruleVersion: string }>
  /**
   * §19.1: `code@version` do set de alíquotas nominais de IBS/CBS usado neste ano (2027+).
   *
   * Campo PRÓPRIO, e não mais uma entrada em `regras[]`, de propósito: aquele array é consumido pelo
   * PDF em seis lugares filtrando por `codigo` — uma entrada sintética vazaria para o documento do
   * cliente, que é a mesma família do defeito `IBSCBS R$ 27,00` que a 5a pagou para achar.
   */
  premissaAliquotasNominais?: string
  avisos: string[]
}

/**
 * POR QUE uma coluna ficou sem número (§17.9) — e por que isto é DADO, não estilo de tela.
 *
 * Existem duas ausências de número que a tela vinha desenhando IGUAIS, e elas não são a mesma coisa:
 *  · `falha`          — alguma coisa QUEBROU (a Calculadora caiu, natureza não suportada). É defeito,
 *                       pede ação, e tem de gritar.
 *  · `aguardando_lei` — o ano NÃO PODE ser calculado ainda porque o Senado não fixou a alíquota
 *                       (prazo 15/12/2026, §17.4). Não é defeito, não há o que fazer, e some sozinho
 *                       quando o catálogo ganhar o ano. Gritar aqui ensina a ignorar o grito.
 *
 * Nasce aqui, no motor, e não num `if` em cima do texto do motivo: mensagem é redação e muda: no dia
 * em que alguém reescrever a frase, um casamento por texto passaria a classificar errado em silêncio.
 */
export type CausaSemNumero = 'falha' | 'aguardando_lei'

export interface ColunaErro {
  lado: 'reforma'
  ano: number
  erro: true
  motivo: string
  /** Ausente = `falha`. O padrão é o que GRITA: snapshot antigo (gravado antes da §17.9) não tem o
   *  campo, e classificá-lo como "aguardando lei" seria afirmar, sem base, que não houve defeito. */
  causa?: CausaSemNumero
}

export type ColunaAno = ColunaResultado | ColunaErro

export function ehColunaErro(c: ColunaAno): c is ColunaErro {
  return (c as ColunaErro).erro === true
}

/** S4 (§15.4): o resultado de UMA parcela, com a sua identificação, para a tela e a memória por item. */
export interface ResultadoParcela {
  ordem: number
  natureza: Natureza
  descricao: string
  colunas: ResultadoColunas
}

export interface ResultadoColunas {
  hoje: ColunaResultado
  anos: ColunaAno[]
  /** avisos do caso (repasse ≠ 100%, Simples por dentro, overrides, mistura ST) */
  avisos: string[]
  /** S4 (§15.4): presente SÓ no caso misto — o consolidado é a SOMA por grandeza destas parcelas
   *  (G04: soma sem re-arredondar; ±R$ 0,01 vs. uma rodada única é correto e já é convenção do repo).
   *  Caso puro: ausente, e tudo o mais é byte a byte o que a 1a/2a/3a já devolvem. */
  porParcela?: ResultadoParcela[]
}
