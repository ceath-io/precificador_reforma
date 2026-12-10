// Contrato dos parsers estruturados do Planejamento Tributário (Sprint 4).
// Um parser determinístico transforma o XML fiscal (NF-e/NFC-e/CT-e/NFS-e Nacional) num
// `ParserRecord` NORMALIZADO e com PROVENIÊNCIA, sem persistir o XML inteiro. O record é o
// insumo da RPC de ingestão (0248), que grava `operacoes_fiscais` + `operacao_tributos_origem`
// (05-data-model §3.9/§3.10) e marca o `documento` como `confirmado`.
//
// REGRAS DE OURO (22-document-ingestion-spec §5; 05 §2):
//  - ausência ≠ zero: tag ausente vira `null`, NUNCA 0 (usar `num()` de lib/nfce/xml).
//  - não inventar tag/valor: mapear só o que está presente no layout.
//  - competência mensal = `YYYY-MM-01` (1º dia do mês).
//  - cancelada/substituída NÃO viram faturamento (a operação fica registrada com `cancelada=true`).
//  - `valor_operacao` é o BRUTO da operação (receita antes de retenção) — consistente entre tipos;
//    as retenções ficam só em `tributos` (natureza='retencao').
//  - `direcao` é a PERSPECTIVA DO EMITENTE (tpNF na NF-e; sempre 'saida' p/ CT-e/NFS-e). A agregação
//    de RECEITA/faturamento (S7+) DEVE filtrar por `emitente_cnpj` = CNPJ da empresa da análise —
//    senão uma nota de COMPRA / serviço TOMADO (empresa como destinatário) viraria receita.

export type TipoDocumentoFiscal = 'nfe' | 'nfce' | 'cte' | 'nfse'
export type DirecaoOperacao = 'entrada' | 'saida'
export type ClienteTipo = 'b2b' | 'b2c' | 'desconhecido'

// natureza do tributo destacado NA FONTE (antes do recálculo do engine — Sprint 9+).
export type NaturezaTributo = 'debito' | 'credito' | 'retencao' | 'informativo'

/** Tributo destacado/apurado na fonte (→ operacao_tributos_origem). */
export interface TributoOrigem {
  // 6h: 'ICMSSTRET' = ICMS-ST retido anteriormente (CST 60 / CSOSN 500: vBCSTRet, pST, vICMSSTRet — já dentro do
  // vProd); 'ICMSSN' = crédito de ICMS do fornecedor do Simples (CSOSN 101/201: pCredSN, vCredICMSSN, base nula).
  // PIS/COFINS de não incidência (PISNT/COFINSNT, CST 04 a 09) chegam com valor 0 e o CST, nunca em branco.
  tributo_codigo: string // 'ICMS','PIS','COFINS','IPI','ISS','IRRF','INSS','CSLL','ICMSST','ICMSSTRET','ICMSSN',...
  base_calculo: number | null
  aliquota: number | null // guardamos como veio na fonte; o recálculo é do engine
  valor: number | null
  cst_codigo: string | null
  natureza: NaturezaTributo
}

/** Uma linha canônica de operação (item de NF-e/NFC-e; operação única de CT-e/NFS-e). */
export interface OperacaoParsed {
  item_seq: number | null // nº do item (null p/ documento de item único: CT-e/NFS-e)
  cfop: string | null
  ncm: string | null
  nbs: string | null
  codigo_servico: string | null
  cst_icms: string | null
  cst_pis: string | null
  cst_cofins: string | null
  uf_origem: string | null
  uf_destino: string | null
  municipio_destino_codigo: string | null
  cliente_tipo: ClienteTipo
  quantidade: number | null
  valor_bruto: number | null // bruto do item (vProd) — ausência ≠ zero
  desconto: number | null
  frete: number | null
  outras_despesas: number | null
  valor_operacao: number | null // valor líquido consolidado do item/operação
  tributos: TributoOrigem[]
}

/** Situação efetiva do documento após aplicar eventos (cancelamento etc.). */
export type SituacaoDocumento = 'autorizado' | 'cancelado' | 'substituido' | 'outro'

/**
 * Saída normalizada de um parser. É o CONTRATO entre a lib de parsing e a RPC de ingestão.
 * `chave_fiscal` = 44 dígitos (NF-e/NFC-e/CT-e). NFS-e Nacional pode não ter chave de 44 —
 * usa número/código próprios (fica em `numero`/`chave_fiscal` conforme o layout).
 */
export interface ParserRecord {
  tipo_documento: TipoDocumentoFiscal
  chave_fiscal: string | null
  numero: number | null
  serie: number | null
  direcao: DirecaoOperacao
  emitente_cnpj: string | null
  emitente_uf: string | null
  contraparte_cnpj: string | null // destinatário/tomador quando PJ relevante ao cálculo
  data_operacao: string // ISO date da emissão (YYYY-MM-DD)
  competencia: string // YYYY-MM-01 (NF-e/NFC-e/CT-e = mês da emissão; NFS-e = dCompet)
  cancelada: boolean
  situacao: SituacaoDocumento
  operacoes: OperacaoParsed[]
  parser_version: string
}

// ── Fatos econômicos (Sprint 5b: extrato/DRE/OFX → fatos_economicos, NÃO operações) ──────────
// tipo = enum de fatos_economicos.tipo (05-data-model §3.11).
export type TipoFato =
  | 'faturamento' | 'despesa' | 'custo' | 'folha' | 'pro_labore'
  | 'receita_financeira' | 'outra_receita' | 'ajuste_manual' | 'outro'

export type StatusConfirmacao = 'confirmado' | 'extraido_nao_confirmado' | 'estimado' | 'resolvido_manual'

/**
 * Saída normalizada de um parser de EXTRATO/DRE. Vira `fatos_economicos` via a RPC de ingestão de
 * fatos (0250). REGRA AC-050/TEST-009: extrato bancário nunca cria crédito confirmado — os fatos de
 * extrato/OFX nascem `status_confirmacao='estimado'` (precisam de reconciliação, S7).
 */
export interface FatoParsed {
  tipo: TipoFato
  competencia: string // YYYY-MM-01
  valor: number | null // ausência ≠ zero
  categoria: string | null
  observacao: string | null
  // Idempotência (22 §14): OFX 'ofx:'||FITID; tabular 'hash:'||sha; DRE 'dre:'||conta||':'||competência.
  dedupe_key: string
  status_confirmacao: StatusConfirmacao
  dimensions: Record<string, unknown> // fitid, trntype, conta, classificação bruta, etc.
  parser_version: string
}

/** Erro tipado de parsing (o worker sanitiza a mensagem antes de gravar). */
export class ParserError extends Error {
  constructor(
    public readonly code:
      | 'XXE_BLOQUEADO'
      | 'XML_INVALIDO'
      | 'DOCUMENTO_INVALIDO'
      | 'TIPO_INESPERADO'
      | 'CHAVE_AUSENTE'
      | 'DATA_INVALIDA',
    message: string,
  ) {
    super(message)
    this.name = 'ParserError'
  }
}
