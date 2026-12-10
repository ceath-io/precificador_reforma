// GERADO por scratchpad/implementacao-6h/motor/gabarito/sondas_6h.py — NÃO editar à mão.
// Os números saem do gabarito INDEPENDENTE da emenda 6h (Python, Fraction, derivado da lei e do texto da emenda;
// nada portado do motor). Cada cenário traz as LINHAS como o banco as entrega (snake_case, numeric em texto) e,
// por coluna (hoje, 2026…2033), o que o motor tem de devolver. Para mudar um número: mude o gabarito e gere de novo.
// Convenções do gabarito: meio para cima; um arredondamento por grandeza; tributo = coeficiente × preço EXATO;
// total da nota = preço + Σ por fora arredondados (D-6h-4); crédito = valor legal × fração, sendo valor legal a
// grandeza que já existe por si (ICMS destacado ou o que resta no ano; IBS/CBS pago) e, no PIS/COFINS pela
// base, base × alíquota × fração numa divisão só.

export interface ColunaEsperada6h {
  custoBruto: string
  custoLiquido: string
  /** só os créditos diferentes de zero */
  creditos: Record<string, string>
  precoEconomico: string
  /** por código; o teste compara só os diferentes de zero */
  noPreco: Record<string, string>
  porFora: Record<string, string>
  totalNota: string
  lucro: string
  compradorCredito: string
  compradorCusto: string
  /** base do ICMS-ST do substituto, como a NF-e: (preço + IPI) × (1 + MVA) dos valores arredondados */
  stBase?: string
}

export interface EsperadoCaso6h {
  /** o código da recusa, quando o cálculo não sai */
  erro?: string
  colunas?: Record<string, ColunaEsperada6h | null>
  /** caso com itens do orçamento: as colunas de cada item, na ordem */
  porParcela?: Array<Record<string, ColunaEsperada6h | null>>
}

export interface CasoGabarito6h {
  caso: Record<string, unknown>
  componentes: Array<Record<string, unknown>>
  parcelas?: Array<Record<string, unknown>> | null
}

/** IBS e CBS por ano (frações) — a premissa que a Calculadora falsa do teste devolve. */
export const PREMISSA_6H: Record<string, { cbs: string; ibs: string }> = {
  "2027": {"cbs": "0.0911", "ibs": "0.001"},
  "2028": {"cbs": "0.0911", "ibs": "0.001"},
  "2029": {"cbs": "0.088", "ibs": "0.0187"},
  "2030": {"cbs": "0.088", "ibs": "0.0374"},
  "2031": {"cbs": "0.088", "ibs": "0.0561"},
  "2032": {"cbs": "0.088", "ibs": "0.0748"},
  "2033": {"cbs": "0.088", "ibs": "0.187"},
}

export const CASOS_6H: Record<string, CasoGabarito6h> = {
  "revenda-st-planilha": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "PRESUMIDO", "naturezas": ["revenda"], "icms_saida_rate": "0.18", "regime_da_saida": "st", "pis_cofins_sem_icms_st": true},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "st", "tributos_json": {"icms_st": "150.00", "pis": "6.50", "cofins": "30.00"}, "com_ibscbs": false, "descricao": "mercadoria ST"},
      {"tipo": "mercadoria_revenda", "valor_bruto": "1500.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "aluguel e energia (planilha)"},
    ],
  },
  "revenda-st-planilha-legado": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "PRESUMIDO", "naturezas": ["revenda"], "icms_saida_rate": "0.18", "pis_cofins_sem_icms_st": true},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "st", "tributos_json": {"icms_st": "150.00", "pis": "6.50", "cofins": "30.00"}, "com_ibscbs": false, "descricao": "mercadoria ST"},
      {"tipo": "mercadoria_revenda", "valor_bruto": "1500.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "aluguel e energia (planilha)"},
    ],
  },
  "revenda-st-simples": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "SIMPLES", "simples_anexo": "I", "simples_rbt12": "500000.00", "simples_modo_reforma": "por_fora", "naturezas": ["revenda"], "icms_saida_rate": "0.18", "regime_da_saida": "st"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "100.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "18.00", "pis": "1.65", "cofins": "7.60"}, "com_ibscbs": false, "descricao": "mercadoria"},
    ],
  },
  "revenda-mono-real": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "nao_cumulativo", "naturezas": ["revenda"], "icms_saida_rate": "0.18", "regime_da_saida": "monofasico"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "100.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "18.00", "pis": "1.65", "cofins": "7.60"}, "com_ibscbs": false, "descricao": "mercadoria"},
    ],
  },
  "revenda-mono-simples": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "SIMPLES", "simples_anexo": "I", "simples_rbt12": "500000.00", "simples_modo_reforma": "por_fora", "naturezas": ["revenda"], "icms_saida_rate": "0.18", "regime_da_saida": "monofasico"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "100.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "18.00", "pis": "1.65", "cofins": "7.60"}, "com_ibscbs": false, "descricao": "mercadoria"},
    ],
  },
  "revenda-isento": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "PRESUMIDO", "naturezas": ["revenda"], "icms_saida_rate": "0.18", "regime_da_saida": "isento"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "100.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "18.00", "pis": "1.65", "cofins": "7.60"}, "com_ibscbs": false, "descricao": "mercadoria"},
    ],
  },
  "comp3-cst60": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "PRESUMIDO", "naturezas": ["revenda"], "icms_saida_rate": "0.18", "regime_da_saida": "st", "pis_cofins_sem_icms_st": true},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "st", "tributos_json": {"icms_st": "118.00", "pis": "0.00", "cofins": "0.00"}, "com_ibscbs": false, "descricao": "pneu CST 60"},
    ],
  },
  "fab-st-substituto": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "PRESUMIDO", "naturezas": ["fabricacao"], "icms_saida_rate": "0.12", "ipi_saida_rate": "0.10", "regime_da_saida": "st", "mva_st_rate": "0.40", "icms_interno_destino_rate": "0.18"},
    componentes: [
      {"tipo": "insumo", "valor_bruto": "1100.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "120.00", "ipi": "100.00", "pis": "16.50", "cofins": "76.00"}, "com_ibscbs": false, "descricao": "aço"},
    ],
  },
  "fab-st-sem-mva": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "PRESUMIDO", "naturezas": ["fabricacao"], "icms_saida_rate": "0.12", "ipi_saida_rate": "0.10", "regime_da_saida": "st", "mva_st_rate": null, "icms_interno_destino_rate": "0.18"},
    componentes: [
      {"tipo": "insumo", "valor_bruto": "1100.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "120.00", "ipi": "100.00", "pis": "16.50", "cofins": "76.00"}, "com_ibscbs": false, "descricao": "aço"},
    ],
  },
  "fab-st-b2c": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2c", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "PRESUMIDO", "naturezas": ["fabricacao"], "icms_saida_rate": "0.12", "ipi_saida_rate": "0.10", "regime_da_saida": "st", "mva_st_rate": "0.40", "icms_interno_destino_rate": "0.18"},
    componentes: [
      {"tipo": "insumo", "valor_bruto": "1100.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "120.00", "ipi": "100.00", "pis": "16.50", "cofins": "76.00"}, "com_ibscbs": false, "descricao": "aço"},
    ],
  },
  "fab-st-piso": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "PRESUMIDO", "naturezas": ["fabricacao"], "icms_saida_rate": "0.18", "ipi_saida_rate": "0.10", "regime_da_saida": "st", "mva_st_rate": "0", "icms_interno_destino_rate": "0.12"},
    componentes: [
      {"tipo": "insumo", "valor_bruto": "1100.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "120.00", "ipi": "100.00", "pis": "16.50", "cofins": "76.00"}, "com_ibscbs": false, "descricao": "aço"},
    ],
  },
  "fab-st-simples": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "SIMPLES", "simples_anexo": "II", "simples_rbt12": "1000000.00", "simples_modo_reforma": "por_fora", "naturezas": ["fabricacao"], "icms_saida_rate": "0.12", "regime_da_saida": "st", "mva_st_rate": "0.40", "icms_interno_destino_rate": "0.18"},
    componentes: [
      {"tipo": "insumo", "valor_bruto": "1100.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "120.00", "ipi": "100.00", "pis": "16.50", "cofins": "76.00"}, "com_ibscbs": false, "descricao": "aço"},
    ],
  },
  "fab-st-comprador-pc": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": true, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "PRESUMIDO", "naturezas": ["fabricacao"], "icms_saida_rate": "0.12", "ipi_saida_rate": "0.10", "regime_da_saida": "st", "mva_st_rate": "0.40", "icms_interno_destino_rate": "0.18"},
    componentes: [
      {"tipo": "insumo", "valor_bruto": "1100.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "120.00", "ipi": "100.00", "pis": "16.50", "cofins": "76.00"}, "com_ibscbs": false, "descricao": "aço"},
    ],
  },
  "fab-mono-real": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "nao_cumulativo", "naturezas": ["fabricacao"], "icms_saida_rate": "0.18", "regime_da_saida": "monofasico", "pis_monofasico_rate": "0.023", "cofins_monofasico_rate": "0.108"},
    componentes: [
      {"tipo": "insumo", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "180.00", "pis": "16.50", "cofins": "76.00"}, "com_ibscbs": false, "descricao": "autopeça"},
    ],
  },
  "fab-mono-presumido": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "PRESUMIDO", "naturezas": ["fabricacao"], "icms_saida_rate": "0.18", "regime_da_saida": "monofasico", "pis_monofasico_rate": "0.023", "cofins_monofasico_rate": "0.108"},
    componentes: [
      {"tipo": "insumo", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "180.00", "pis": "16.50", "cofins": "76.00"}, "com_ibscbs": false, "descricao": "autopeça"},
    ],
  },
  "fab-mono-simples": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "SIMPLES", "simples_anexo": "II", "simples_rbt12": "1000000.00", "simples_modo_reforma": "por_fora", "naturezas": ["fabricacao"], "icms_saida_rate": "0.18", "regime_da_saida": "monofasico"},
    componentes: [
      {"tipo": "insumo", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "180.00", "pis": "16.50", "cofins": "76.00"}, "com_ibscbs": false, "descricao": "autopeça"},
    ],
  },
  "fab-mono-sem-aliquota": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "PRESUMIDO", "naturezas": ["fabricacao"], "icms_saida_rate": "0.18", "regime_da_saida": "monofasico", "pis_monofasico_rate": "0.023"},
    componentes: [
      {"tipo": "insumo", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "180.00", "pis": "16.50", "cofins": "76.00"}, "com_ibscbs": false, "descricao": "autopeça"},
    ],
  },
  "servico-regime-st": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "PRESUMIDO", "naturezas": ["servico"], "iss_saida_rate": "0.05", "regime_da_saida": "st"},
    componentes: [
      {"tipo": "mao_de_obra", "valor_bruto": "300.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "equipe"},
      {"tipo": "insumo", "valor_bruto": "200.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "36.00"}, "com_ibscbs": false, "descricao": "material"},
    ],
  },
  "tema1125-regime-normal": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "PRESUMIDO", "naturezas": ["revenda"], "icms_saida_rate": "0.18", "regime_da_saida": "normal", "pis_cofins_sem_icms_st": true},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "st", "tributos_json": {"icms_st": "150.00", "pis": "6.50", "cofins": "30.00"}, "com_ibscbs": false, "descricao": "mercadoria ST"},
    ],
  },
  "tema1125-st-sem-valor": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "PRESUMIDO", "naturezas": ["revenda"], "icms_saida_rate": "0.18", "regime_da_saida": "st", "pis_cofins_sem_icms_st": true},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "st", "tributos_json": {"pis": "6.50", "cofins": "30.00"}, "com_ibscbs": false, "descricao": "mercadoria ST sem o ST informado"},
    ],
  },
  "tema1125-st-opcao-desligada": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "PRESUMIDO", "naturezas": ["revenda"], "icms_saida_rate": "0.18", "regime_da_saida": "st"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "st", "tributos_json": {"icms_st": "150.00", "pis": "6.50", "cofins": "30.00"}, "com_ibscbs": false, "descricao": "mercadoria ST"},
    ],
  },
  "fab-isento": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "PRESUMIDO", "naturezas": ["fabricacao"], "icms_saida_rate": "0.18", "regime_da_saida": "isento"},
    componentes: [
      {"tipo": "insumo", "valor_bruto": "400.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "72.00", "pis": "2.60", "cofins": "12.00"}, "com_ibscbs": false, "descricao": "embalagem"},
      {"tipo": "insumo", "valor_bruto": "400.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "72.00", "pis": "2.60", "cofins": "12.00"}, "com_ibscbs": false, "descricao": "embalagem com Sim", "creditavel_hoje_override": true},
    ],
  },
  "calc2-isento-normal": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "PRESUMIDO", "naturezas": ["fabricacao"], "icms_saida_rate": "0.18", "regime_da_saida": "normal"},
    componentes: [
      {"tipo": "insumo", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "isento", "tributos_json": {"pis": "6.50", "cofins": "30.00"}, "com_ibscbs": false, "descricao": "hortifruti isento"},
      {"tipo": "insumo", "valor_bruto": "400.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "72.00", "pis": "2.60", "cofins": "12.00"}, "com_ibscbs": false, "descricao": "embalagem"},
    ],
  },
  "calc2-isento-legado": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "PRESUMIDO", "naturezas": ["fabricacao"], "icms_saida_rate": "0.18"},
    componentes: [
      {"tipo": "insumo", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "isento", "tributos_json": {"pis": "6.50", "cofins": "30.00"}, "com_ibscbs": false, "descricao": "hortifruti isento"},
      {"tipo": "insumo", "valor_bruto": "400.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "72.00", "pis": "2.60", "cofins": "12.00"}, "com_ibscbs": false, "descricao": "embalagem"},
    ],
  },
  "calc2-mono-normal": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "nao_cumulativo", "naturezas": ["fabricacao"], "icms_saida_rate": "0.18", "regime_da_saida": "normal"},
    componentes: [
      {"tipo": "insumo", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "monofasico", "tributos_json": {"icms": "180.00", "pis": "0.00", "cofins": "0.00"}, "com_ibscbs": false, "descricao": "autopeça monofásica"},
      {"tipo": "insumo", "valor_bruto": "300.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "54.00", "pis": "4.95", "cofins": "22.80"}, "com_ibscbs": false, "descricao": "aço"},
    ],
  },
  "calc4-presumido-sim": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "PRESUMIDO", "naturezas": ["revenda"], "icms_saida_rate": "0.18"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "100.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "18.00", "pis": "1.65", "cofins": "7.60"}, "com_ibscbs": false, "descricao": "mercadoria", "creditavel_hoje_override": true},
    ],
  },
  "calc4-simples-sim": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "SIMPLES", "simples_anexo": "I", "simples_rbt12": "500000.00", "simples_modo_reforma": "por_fora", "naturezas": ["revenda"], "icms_saida_rate": "0.18"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "100.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "18.00", "pis": "1.65", "cofins": "7.60"}, "com_ibscbs": false, "descricao": "mercadoria", "creditavel_hoje_override": true, "creditavel_reforma_override": true},
    ],
  },
  "fracoes-real": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "nao_cumulativo", "naturezas": ["revenda"], "icms_saida_rate": "0.18"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "180.00", "pis": "16.50", "cofins": "76.00"}, "com_ibscbs": false, "descricao": "mercadoria fracionada", "credito_icms_frac": "0.4", "credito_pis_cofins_frac": "0.5", "credito_ibscbs_frac": "0.6"},
    ],
  },
  "calc5-energia-sim": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "nao_cumulativo", "naturezas": ["revenda"], "icms_saida_rate": "0.18"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "100.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "18.00", "pis": "1.65", "cofins": "7.60"}, "com_ibscbs": false, "descricao": "mercadoria"},
      {"tipo": "despesa_direta", "valor_bruto": "50.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "9.00", "pis": "0.68", "cofins": "3.13"}, "com_ibscbs": true, "descricao": "energia", "creditavel_hoje_override": true},
    ],
  },
  "calc5-energia-so-pc": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "nao_cumulativo", "naturezas": ["revenda"], "icms_saida_rate": "0.18"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "100.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "18.00", "pis": "1.65", "cofins": "7.60"}, "com_ibscbs": false, "descricao": "mercadoria"},
      {"tipo": "despesa_direta", "valor_bruto": "50.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "9.00", "pis": "0.68", "cofins": "3.13"}, "com_ibscbs": true, "descricao": "energia", "credito_icms_frac": "0", "credito_pis_cofins_frac": "1"},
    ],
  },
  "rateio-ibscbs": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "nao_cumulativo", "naturezas": ["revenda"], "icms_saida_rate": "0.18"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "100.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "18.00", "pis": "1.65", "cofins": "7.60"}, "com_ibscbs": false, "descricao": "mercadoria"},
      {"tipo": "rateio_indireto", "valor_bruto": "200.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "rateio com IBS/CBS", "credito_ibscbs_frac": "1"},
    ],
  },
  "mao-de-obra-sim": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "nao_cumulativo", "naturezas": ["revenda"], "icms_saida_rate": "0.18"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "100.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "18.00", "pis": "1.65", "cofins": "7.60"}, "com_ibscbs": false, "descricao": "mercadoria"},
      {"tipo": "mao_de_obra", "valor_bruto": "300.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "equipe", "creditavel_hoje_override": true, "creditavel_reforma_override": true, "credito_icms_frac": "1", "credito_pis_cofins_frac": "1", "credito_ibscbs_frac": "1"},
    ],
  },
  "mono-sim-real": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "nao_cumulativo", "naturezas": ["revenda"], "icms_saida_rate": "0.18"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "monofasico", "tributos_json": {"icms": "180.00", "pis": "0.00", "cofins": "0.00"}, "com_ibscbs": false, "descricao": "monofásico com Sim", "creditavel_hoje_override": true},
    ],
  },
  "presumido-frac-pc": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "PRESUMIDO", "naturezas": ["revenda"], "icms_saida_rate": "0.18"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "100.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "18.00", "pis": "1.65", "cofins": "7.60"}, "com_ibscbs": false, "descricao": "mercadoria", "credito_pis_cofins_frac": "1"},
    ],
  },
  "reducao-60": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "nao_cumulativo", "naturezas": ["revenda"], "icms_saida_rate": "0.18"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "70.00", "pis": "16.50", "cofins": "76.00"}, "com_ibscbs": false, "descricao": "cesta reduzida", "reducao_ibscbs_frac": "0.6"},
    ],
  },
  "reducao-zero-aliquota": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "nao_cumulativo", "naturezas": ["revenda"], "icms_saida_rate": "0.18"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "70.00", "pis": "16.50", "cofins": "76.00"}, "com_ibscbs": false, "descricao": "alíquota zero", "reducao_ibscbs_frac": "1"},
    ],
  },
  "simples-dentro-sim-reforma": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "SIMPLES", "simples_anexo": "I", "simples_rbt12": "1000000.00", "simples_modo_reforma": "por_dentro", "naturezas": ["revenda"], "icms_saida_rate": "0.18"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "100.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "18.00", "pis": "1.65", "cofins": "7.60"}, "com_ibscbs": false, "descricao": "mercadoria", "creditavel_reforma_override": true},
    ],
  },
  "icms-resta-frac": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "PRESUMIDO", "naturezas": ["revenda"], "icms_saida_rate": "0.18"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "183.33"}, "com_ibscbs": false, "descricao": "mercadoria 50% ICMS", "credito_icms_frac": "0.5"},
    ],
  },
  "comp1-auto": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "nao_cumulativo", "naturezas": ["revenda"], "icms_saida_rate": "0.18"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "180.00", "pis": "16.50", "cofins": "76.00"}, "com_ibscbs": false, "descricao": "mercadoria"},
      {"tipo": "mercadoria_revenda", "valor_bruto": "500.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "uso e consumo (planilha)", "creditavel_reforma_override": false},
    ],
  },
  "comp1-categoria": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "nao_cumulativo", "naturezas": ["revenda"], "icms_saida_rate": "0.18"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "180.00", "pis": "16.50", "cofins": "76.00"}, "com_ibscbs": false, "descricao": "mercadoria"},
      {"tipo": "mercadoria_revenda", "valor_bruto": "500.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "uso e consumo (planilha)", "credito_icms_frac": "0", "credito_pis_cofins_frac": "0", "credito_ibscbs_frac": "0"},
    ],
  },
  "comp4-zero": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "nao_cumulativo", "naturezas": ["revenda"], "icms_saida_rate": "0.18"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "120.00", "pis": "0.00", "cofins": "0.00"}, "com_ibscbs": false, "descricao": "CST 04"},
    ],
  },
  "comp4-branco": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "nao_cumulativo", "naturezas": ["revenda"], "icms_saida_rate": "0.18"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "120.00"}, "com_ibscbs": false, "descricao": "em branco"},
    ],
  },
  "comp5-csosn101": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "PRESUMIDO", "naturezas": ["revenda"], "icms_saida_rate": "0.18"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "800.00", "fornecedor_regime": "SIMPLES_POR_FORA", "regime_item": "normal", "tributos_json": {"icms": "20.48"}, "com_ibscbs": false, "descricao": "CSOSN 101"},
    ],
  },
  "calc1-por-fora": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "SIMPLES", "simples_anexo": "I", "simples_rbt12": "500000.00", "naturezas": ["revenda"], "icms_saida_rate": "0.18", "simples_modo_reforma": "por_fora"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "100.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "18.00", "pis": "1.65", "cofins": "7.60"}, "com_ibscbs": false, "descricao": "mercadoria"},
    ],
  },
  "calc1-por-dentro": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "0.10", "objetivo": "keep_margin_percent", "regime_vendedor": "SIMPLES", "simples_anexo": "I", "simples_rbt12": "500000.00", "naturezas": ["revenda"], "icms_saida_rate": "0.18", "simples_modo_reforma": "por_dentro"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "100.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "18.00", "pis": "1.65", "cofins": "7.60"}, "com_ibscbs": false, "descricao": "mercadoria"},
    ],
  },
  "calc3-b2c": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2c", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "PRESUMIDO", "naturezas": ["fabricacao"], "icms_saida_rate": "0.18", "ipi_saida_rate": "0.10"},
    componentes: [
      {"tipo": "insumo", "valor_bruto": "110.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "18.00", "ipi": "10.00", "pis": "0.65", "cofins": "3.00"}, "com_ibscbs": false, "descricao": "insumo"},
    ],
  },
  "calc7-real": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "nao_cumulativo", "naturezas": ["revenda"], "icms_saida_rate": "0.18"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "100.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "18.00", "pis": "1.65", "cofins": "7.60"}, "com_ibscbs": false, "descricao": "mercadoria"},
    ],
  },
  "calc8-ipi": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": true, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "PRESUMIDO", "naturezas": ["fabricacao"], "icms_saida_rate": "0.12", "ipi_saida_rate": "0.10"},
    componentes: [
      {"tipo": "insumo", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "120.00", "pis": "6.50", "cofins": "30.00"}, "com_ibscbs": false, "descricao": "insumo"},
    ],
  },
  "calc6-margem": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "nao_cumulativo", "naturezas": ["revenda", "servico"], "enquadramento_misto": "bases_separadas_lc116_ressalva", "icms_saida_rate": "0.18", "iss_saida_rate": "0.05"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "120.00", "pis": "16.50", "cofins": "76.00"}, "com_ibscbs": false, "descricao": "equipamento", "natureza_destino": ["revenda"]},
      {"tipo": "mao_de_obra", "valor_bruto": "300.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "equipe (comum)", "natureza_destino": null},
    ],
    parcelas: [
      {"ordem": 0, "natureza": "revenda", "descricao": "Equipamento", "icms_saida_rate": "0.18"},
      {"ordem": 1, "natureza": "servico", "descricao": "Instalacao", "iss_saida_rate": "0.05", "lc116_subitem": "14.06"},
    ],
  },
  "calc6-lucro": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_unit_profit", "regime_vendedor": "REAL", "pis_cofins_regime": "nao_cumulativo", "naturezas": ["revenda", "servico"], "enquadramento_misto": "bases_separadas_lc116_ressalva", "icms_saida_rate": "0.18", "iss_saida_rate": "0.05"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "120.00", "pis": "16.50", "cofins": "76.00"}, "com_ibscbs": false, "descricao": "equipamento", "natureza_destino": ["revenda"]},
      {"tipo": "mao_de_obra", "valor_bruto": "300.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "equipe (comum)", "natureza_destino": null},
      {"tipo": "despesa_direta", "valor_bruto": "200.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "veículo (comum)", "natureza_destino": null},
    ],
    parcelas: [
      {"ordem": 0, "natureza": "revenda", "descricao": "Equipamento", "icms_saida_rate": "0.18", "lucro_alvo": "200.00"},
      {"ordem": 1, "natureza": "servico", "descricao": "Instalacao", "iss_saida_rate": "0.05", "lc116_subitem": "14.06", "lucro_alvo": "100.00"},
    ],
  },
  "misto-regime-item": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "PRESUMIDO", "naturezas": ["revenda"], "icms_saida_rate": "0.18", "regime_da_saida": "normal"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "600.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "108.00"}, "com_ibscbs": false, "descricao": "mercadoria A", "natureza_destino": ["revenda"]},
      {"tipo": "mercadoria_revenda", "valor_bruto": "400.00", "fornecedor_regime": "REGULAR", "regime_item": "st", "tributos_json": {"icms_st": "60.00"}, "com_ibscbs": false, "descricao": "mercadoria B (ST)", "natureza_destino": ["revenda"]},
    ],
    parcelas: [
      {"ordem": 0, "natureza": "revenda", "descricao": "Item A", "preco_hoje": "1000.00"},
      {"ordem": 1, "natureza": "revenda", "descricao": "Item B", "preco_hoje": "700.00", "regime_da_saida": "st"},
    ],
  },
}

export const ESPERADO_6H: Record<string, EsperadoCaso6h> = {
  "revenda-st-planilha": {
    colunas: {
      "hoje": {"custoBruto": "2500.00", "custoLiquido": "2500.00", "creditos": {}, "precoEconomico": "3267.22", "noPreco": {"ICMS": "0.00", "PISCOFINS": "113.78"}, "porFora": {}, "totalNota": "3267.22", "lucro": "653.44", "compradorCredito": "0.00", "compradorCusto": "3267.22"},
      "2026": {"custoBruto": "2500.00", "custoLiquido": "2500.00", "creditos": {}, "precoEconomico": "3267.22", "noPreco": {"ICMS": "0.00", "PISCOFINS": "113.78"}, "porFora": {}, "totalNota": "3267.22", "lucro": "653.44", "compradorCredito": "0.00", "compradorCusto": "3267.22"},
      "2027": {"custoBruto": "2676.57", "custoLiquido": "2463.50", "creditos": {"IBSCBS": "213.07"}, "precoEconomico": "3079.38", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "3.08", "CBS": "280.53"}, "totalNota": "3362.99", "lucro": "615.88", "compradorCredito": "283.61", "compradorCusto": "3079.38"},
      "2028": {"custoBruto": "2676.57", "custoLiquido": "2463.50", "creditos": {"IBSCBS": "213.07"}, "precoEconomico": "3079.38", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "3.08", "CBS": "280.53"}, "totalNota": "3362.99", "lucro": "615.88", "compradorCredito": "283.61", "compradorCusto": "3079.38"},
      "2029": {"custoBruto": "2695.35", "custoLiquido": "2448.50", "creditos": {"IBSCBS": "246.85"}, "precoEconomico": "3060.63", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "57.23", "CBS": "269.34"}, "totalNota": "3387.20", "lucro": "612.13", "compradorCredito": "326.57", "compradorCusto": "3060.63"},
      "2030": {"custoBruto": "2723.61", "custoLiquido": "2433.50", "creditos": {"IBSCBS": "290.11"}, "precoEconomico": "3041.88", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "113.77", "CBS": "267.69"}, "totalNota": "3423.34", "lucro": "608.38", "compradorCredito": "381.46", "compradorCusto": "3041.88"},
      "2031": {"custoBruto": "2751.88", "custoLiquido": "2418.50", "creditos": {"IBSCBS": "333.38"}, "precoEconomico": "3023.13", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "169.60", "CBS": "266.04"}, "totalNota": "3458.77", "lucro": "604.63", "compradorCredito": "435.64", "compradorCusto": "3023.13"},
      "2032": {"custoBruto": "2780.14", "custoLiquido": "2403.50", "creditos": {"IBSCBS": "376.64"}, "precoEconomico": "3004.38", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "224.73", "CBS": "264.39"}, "totalNota": "3493.50", "lucro": "600.88", "compradorCredito": "489.12", "compradorCusto": "3004.38"},
      "2033": {"custoBruto": "2949.71", "custoLiquido": "2313.50", "creditos": {"IBSCBS": "636.21"}, "precoEconomico": "2891.88", "noPreco": {}, "porFora": {"IBS": "540.78", "CBS": "254.49"}, "totalNota": "3687.15", "lucro": "578.38", "compradorCredito": "795.27", "compradorCusto": "2891.88"},
    },
  },
  "revenda-st-planilha-legado": {
    colunas: {
      "hoje": {"custoBruto": "2500.00", "custoLiquido": "2500.00", "creditos": {}, "precoEconomico": "4236.79", "noPreco": {"ICMS": "762.62", "PISCOFINS": "126.81"}, "porFora": {}, "totalNota": "4236.79", "lucro": "847.36", "compradorCredito": "762.62", "compradorCusto": "3474.17"},
      "2026": {"custoBruto": "2500.00", "custoLiquido": "2500.00", "creditos": {}, "precoEconomico": "4236.79", "noPreco": {"ICMS": "762.62", "PISCOFINS": "126.81"}, "porFora": {}, "totalNota": "4236.79", "lucro": "847.36", "compradorCredito": "762.62", "compradorCusto": "3474.17"},
      "2027": {"custoBruto": "2676.57", "custoLiquido": "2463.50", "creditos": {"IBSCBS": "213.07"}, "precoEconomico": "3973.39", "noPreco": {"ICMS": "715.21"}, "porFora": {"IBS": "3.26", "CBS": "296.82"}, "totalNota": "4273.47", "lucro": "794.68", "compradorCredito": "1015.29", "compradorCusto": "3258.18"},
      "2028": {"custoBruto": "2676.57", "custoLiquido": "2463.50", "creditos": {"IBSCBS": "213.07"}, "precoEconomico": "3973.39", "noPreco": {"ICMS": "715.21"}, "porFora": {"IBS": "3.26", "CBS": "296.82"}, "totalNota": "4273.47", "lucro": "794.68", "compradorCredito": "1015.29", "compradorCusto": "3258.18"},
      "2029": {"custoBruto": "2695.35", "custoLiquido": "2448.50", "creditos": {"IBSCBS": "246.85"}, "precoEconomico": "3837.77", "noPreco": {"ICMS": "621.72"}, "porFora": {"IBS": "60.14", "CBS": "283.01"}, "totalNota": "4180.92", "lucro": "767.55", "compradorCredito": "964.87", "compradorCusto": "3216.05"},
      "2030": {"custoBruto": "2723.61", "custoLiquido": "2433.50", "creditos": {"IBSCBS": "290.11"}, "precoEconomico": "3709.60", "noPreco": {"ICMS": "534.18"}, "porFora": {"IBS": "118.76", "CBS": "279.44"}, "totalNota": "4107.80", "lucro": "741.92", "compradorCredito": "932.38", "compradorCusto": "3175.42"},
      "2031": {"custoBruto": "2751.88", "custoLiquido": "2418.50", "creditos": {"IBSCBS": "333.38"}, "precoEconomico": "3588.28", "noPreco": {"ICMS": "452.12"}, "porFora": {"IBS": "175.94", "CBS": "275.98"}, "totalNota": "4040.20", "lucro": "717.66", "compradorCredito": "904.04", "compradorCusto": "3136.16"},
      "2032": {"custoBruto": "2780.14", "custoLiquido": "2403.50", "creditos": {"IBSCBS": "376.64"}, "precoEconomico": "3473.27", "noPreco": {"ICMS": "375.11"}, "porFora": {"IBS": "231.74", "CBS": "272.64"}, "totalNota": "3977.65", "lucro": "694.66", "compradorCredito": "879.49", "compradorCusto": "3098.16"},
      "2033": {"custoBruto": "2949.71", "custoLiquido": "2313.50", "creditos": {"IBSCBS": "636.21"}, "precoEconomico": "2891.88", "noPreco": {}, "porFora": {"IBS": "540.78", "CBS": "254.49"}, "totalNota": "3687.15", "lucro": "578.38", "compradorCredito": "795.27", "compradorCusto": "2891.88"},
    },
  },
  "revenda-st-simples": {
    colunas: {
      "hoje": {"custoBruto": "100.00", "custoLiquido": "100.00", "creditos": {}, "precoEconomico": "132.40", "noPreco": {"DAS": "5.92"}, "porFora": {}, "totalNota": "132.40", "lucro": "26.48", "compradorCredito": "0.00", "compradorCusto": "132.40"},
      "2026": {"custoBruto": "100.00", "custoLiquido": "100.00", "creditos": {}, "precoEconomico": "132.40", "noPreco": {"DAS": "5.92"}, "porFora": {}, "totalNota": "132.40", "lucro": "26.48", "compradorCredito": "0.00", "compradorCusto": "132.40"},
      "2027": {"custoBruto": "97.45", "custoLiquido": "90.75", "creditos": {"IBSCBS": "6.70"}, "precoEconomico": "118.52", "noPreco": {"DAS": "4.07"}, "porFora": {"IBS": "0.12", "CBS": "10.80"}, "totalNota": "129.44", "lucro": "23.70", "compradorCredito": "10.92", "compradorCusto": "118.52"},
      "2028": {"custoBruto": "97.45", "custoLiquido": "90.75", "creditos": {"IBSCBS": "6.70"}, "precoEconomico": "118.52", "noPreco": {"DAS": "4.07"}, "porFora": {"IBS": "0.12", "CBS": "10.80"}, "totalNota": "129.44", "lucro": "23.70", "compradorCredito": "10.92", "compradorCusto": "118.52"},
      "2029": {"custoBruto": "96.71", "custoLiquido": "88.95", "creditos": {"IBSCBS": "7.76"}, "precoEconomico": "116.17", "noPreco": {"DAS": "3.99"}, "porFora": {"IBS": "2.17", "CBS": "10.22"}, "totalNota": "128.56", "lucro": "23.23", "compradorCredito": "12.39", "compradorCusto": "116.17"},
      "2030": {"custoBruto": "96.27", "custoLiquido": "87.15", "creditos": {"IBSCBS": "9.12"}, "precoEconomico": "113.82", "noPreco": {"DAS": "3.91"}, "porFora": {"IBS": "4.26", "CBS": "10.02"}, "totalNota": "128.10", "lucro": "22.76", "compradorCredito": "14.28", "compradorCusto": "113.82"},
      "2031": {"custoBruto": "95.83", "custoLiquido": "85.35", "creditos": {"IBSCBS": "10.48"}, "precoEconomico": "111.47", "noPreco": {"DAS": "3.82"}, "porFora": {"IBS": "6.25", "CBS": "9.81"}, "totalNota": "127.53", "lucro": "22.30", "compradorCredito": "16.06", "compradorCusto": "111.47"},
      "2032": {"custoBruto": "95.39", "custoLiquido": "83.55", "creditos": {"IBSCBS": "11.84"}, "precoEconomico": "109.12", "noPreco": {"DAS": "3.74"}, "porFora": {"IBS": "8.16", "CBS": "9.60"}, "totalNota": "126.88", "lucro": "21.83", "compradorCredito": "17.76", "compradorCusto": "109.12"},
      "2033": {"custoBruto": "92.76", "custoLiquido": "72.75", "creditos": {"IBSCBS": "20.01"}, "precoEconomico": "95.01", "noPreco": {"DAS": "3.26"}, "porFora": {"IBS": "17.77", "CBS": "8.36"}, "totalNota": "121.14", "lucro": "19.00", "compradorCredito": "26.13", "compradorCusto": "95.01"},
    },
  },
  "revenda-mono-real": {
    colunas: {
      "hoje": {"custoBruto": "100.00", "custoLiquido": "74.42", "creditos": {"ICMS": "18.00", "PIS": "1.35", "COFINS": "6.23"}, "precoEconomico": "120.03", "noPreco": {"ICMS": "21.61", "PISCOFINS": "0.00"}, "porFora": {}, "totalNota": "120.03", "lucro": "24.00", "compradorCredito": "21.61", "compradorCusto": "98.42"},
      "2026": {"custoBruto": "100.00", "custoLiquido": "74.42", "creditos": {"ICMS": "18.00", "PIS": "1.35", "COFINS": "6.23"}, "precoEconomico": "120.03", "noPreco": {"ICMS": "21.61", "PISCOFINS": "0.00"}, "porFora": {}, "totalNota": "120.03", "lucro": "24.00", "compradorCredito": "21.61", "compradorCusto": "98.42"},
      "2027": {"custoBruto": "97.45", "custoLiquido": "72.75", "creditos": {"IBSCBS": "6.70", "ICMS": "18.00"}, "precoEconomico": "117.34", "noPreco": {"ICMS": "21.12"}, "porFora": {"IBS": "0.10", "CBS": "8.77"}, "totalNota": "126.21", "lucro": "23.47", "compradorCredito": "29.99", "compradorCusto": "96.22"},
      "2028": {"custoBruto": "97.45", "custoLiquido": "72.75", "creditos": {"IBSCBS": "6.70", "ICMS": "18.00"}, "precoEconomico": "117.34", "noPreco": {"ICMS": "21.12"}, "porFora": {"IBS": "0.10", "CBS": "8.77"}, "totalNota": "126.21", "lucro": "23.47", "compradorCredito": "29.99", "compradorCusto": "96.22"},
      "2029": {"custoBruto": "96.71", "custoLiquido": "72.75", "creditos": {"IBSCBS": "7.76", "ICMS": "16.20"}, "precoEconomico": "114.03", "noPreco": {"ICMS": "18.47"}, "porFora": {"IBS": "1.79", "CBS": "8.41"}, "totalNota": "124.23", "lucro": "22.81", "compradorCredito": "28.67", "compradorCusto": "95.56"},
      "2030": {"custoBruto": "96.27", "custoLiquido": "72.75", "creditos": {"IBSCBS": "9.12", "ICMS": "14.40"}, "precoEconomico": "110.90", "noPreco": {"ICMS": "15.97"}, "porFora": {"IBS": "3.55", "CBS": "8.35"}, "totalNota": "122.80", "lucro": "22.18", "compradorCredito": "27.87", "compradorCusto": "94.93"},
      "2031": {"custoBruto": "95.83", "custoLiquido": "72.75", "creditos": {"IBSCBS": "10.48", "ICMS": "12.60"}, "precoEconomico": "107.94", "noPreco": {"ICMS": "13.60"}, "porFora": {"IBS": "5.29", "CBS": "8.30"}, "totalNota": "121.53", "lucro": "21.59", "compradorCredito": "27.19", "compradorCusto": "94.34"},
      "2032": {"custoBruto": "95.39", "custoLiquido": "72.75", "creditos": {"IBSCBS": "11.84", "ICMS": "10.80"}, "precoEconomico": "105.13", "noPreco": {"ICMS": "11.35"}, "porFora": {"IBS": "7.01", "CBS": "8.25"}, "totalNota": "120.39", "lucro": "21.03", "compradorCredito": "26.61", "compradorCusto": "93.78"},
      "2033": {"custoBruto": "92.76", "custoLiquido": "72.75", "creditos": {"IBSCBS": "20.01"}, "precoEconomico": "90.94", "noPreco": {}, "porFora": {"IBS": "17.01", "CBS": "8.00"}, "totalNota": "115.95", "lucro": "18.19", "compradorCredito": "25.01", "compradorCusto": "90.94"},
    },
  },
  "revenda-mono-simples": {
    colunas: {
      "hoje": {"custoBruto": "100.00", "custoLiquido": "100.00", "creditos": {}, "precoEconomico": "134.56", "noPreco": {"DAS": "7.65"}, "porFora": {}, "totalNota": "134.56", "lucro": "26.91", "compradorCredito": "3.03", "compradorCusto": "131.53"},
      "2026": {"custoBruto": "100.00", "custoLiquido": "100.00", "creditos": {}, "precoEconomico": "134.56", "noPreco": {"DAS": "7.65"}, "porFora": {}, "totalNota": "134.56", "lucro": "26.91", "compradorCredito": "3.03", "compradorCusto": "131.53"},
      "2027": {"custoBruto": "97.45", "custoLiquido": "90.75", "creditos": {"IBSCBS": "6.70"}, "precoEconomico": "122.12", "noPreco": {"DAS": "6.94"}, "porFora": {"IBS": "0.12", "CBS": "11.12"}, "totalNota": "133.36", "lucro": "24.43", "compradorCredito": "13.99", "compradorCusto": "119.37"},
      "2028": {"custoBruto": "97.45", "custoLiquido": "90.75", "creditos": {"IBSCBS": "6.70"}, "precoEconomico": "122.12", "noPreco": {"DAS": "6.94"}, "porFora": {"IBS": "0.12", "CBS": "11.12"}, "totalNota": "133.36", "lucro": "24.43", "compradorCredito": "13.99", "compradorCusto": "119.37"},
      "2029": {"custoBruto": "96.71", "custoLiquido": "88.95", "creditos": {"IBSCBS": "7.76"}, "precoEconomico": "119.33", "noPreco": {"DAS": "6.52"}, "porFora": {"IBS": "2.23", "CBS": "10.50"}, "totalNota": "132.06", "lucro": "23.86", "compradorCredito": "15.15", "compradorCusto": "116.91"},
      "2030": {"custoBruto": "96.27", "custoLiquido": "87.15", "creditos": {"IBSCBS": "9.12"}, "precoEconomico": "116.56", "noPreco": {"DAS": "6.10"}, "porFora": {"IBS": "4.36", "CBS": "10.26"}, "totalNota": "131.18", "lucro": "23.31", "compradorCredito": "16.72", "compradorCusto": "114.46"},
      "2031": {"custoBruto": "95.83", "custoLiquido": "85.35", "creditos": {"IBSCBS": "10.48"}, "precoEconomico": "113.81", "noPreco": {"DAS": "5.70"}, "porFora": {"IBS": "6.38", "CBS": "10.02"}, "totalNota": "130.21", "lucro": "22.76", "compradorCredito": "18.20", "compradorCusto": "112.01"},
      "2032": {"custoBruto": "95.39", "custoLiquido": "83.55", "creditos": {"IBSCBS": "11.84"}, "precoEconomico": "111.08", "noPreco": {"DAS": "5.31"}, "porFora": {"IBS": "8.31", "CBS": "9.77"}, "totalNota": "129.16", "lucro": "22.22", "compradorCredito": "19.58", "compradorCusto": "109.58"},
      "2033": {"custoBruto": "92.76", "custoLiquido": "72.75", "creditos": {"IBSCBS": "20.01"}, "precoEconomico": "95.01", "noPreco": {"DAS": "3.26"}, "porFora": {"IBS": "17.77", "CBS": "8.36"}, "totalNota": "121.14", "lucro": "19.00", "compradorCredito": "26.13", "compradorCusto": "95.01"},
    },
  },
  "revenda-isento": {
    colunas: {
      "hoje": {"custoBruto": "100.00", "custoLiquido": "82.00", "creditos": {"ICMS": "18.00"}, "precoEconomico": "107.40", "noPreco": {"ICMS": "0.00", "PISCOFINS": "3.92"}, "porFora": {}, "totalNota": "107.40", "lucro": "21.48", "compradorCredito": "0.00", "compradorCusto": "107.40"},
      "2026": {"custoBruto": "100.00", "custoLiquido": "82.00", "creditos": {"ICMS": "18.00"}, "precoEconomico": "107.40", "noPreco": {"ICMS": "0.00", "PISCOFINS": "3.92"}, "porFora": {}, "totalNota": "107.40", "lucro": "21.48", "compradorCredito": "0.00", "compradorCusto": "107.40"},
      "2027": {"custoBruto": "97.45", "custoLiquido": "72.75", "creditos": {"IBSCBS": "6.70", "ICMS": "18.00"}, "precoEconomico": "90.94", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "0.09", "CBS": "8.28"}, "totalNota": "99.31", "lucro": "18.19", "compradorCredito": "8.37", "compradorCusto": "90.94"},
      "2028": {"custoBruto": "97.45", "custoLiquido": "72.75", "creditos": {"IBSCBS": "6.70", "ICMS": "18.00"}, "precoEconomico": "90.94", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "0.09", "CBS": "8.28"}, "totalNota": "99.31", "lucro": "18.19", "compradorCredito": "8.37", "compradorCusto": "90.94"},
      "2029": {"custoBruto": "96.71", "custoLiquido": "72.75", "creditos": {"IBSCBS": "7.76", "ICMS": "16.20"}, "precoEconomico": "90.94", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "1.70", "CBS": "8.00"}, "totalNota": "100.64", "lucro": "18.19", "compradorCredito": "9.70", "compradorCusto": "90.94"},
      "2030": {"custoBruto": "96.27", "custoLiquido": "72.75", "creditos": {"IBSCBS": "9.12", "ICMS": "14.40"}, "precoEconomico": "90.94", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "3.40", "CBS": "8.00"}, "totalNota": "102.34", "lucro": "18.19", "compradorCredito": "11.40", "compradorCusto": "90.94"},
      "2031": {"custoBruto": "95.83", "custoLiquido": "72.75", "creditos": {"IBSCBS": "10.48", "ICMS": "12.60"}, "precoEconomico": "90.94", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "5.10", "CBS": "8.00"}, "totalNota": "104.04", "lucro": "18.19", "compradorCredito": "13.10", "compradorCusto": "90.94"},
      "2032": {"custoBruto": "95.39", "custoLiquido": "72.75", "creditos": {"IBSCBS": "11.84", "ICMS": "10.80"}, "precoEconomico": "90.94", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "6.80", "CBS": "8.00"}, "totalNota": "105.74", "lucro": "18.19", "compradorCredito": "14.80", "compradorCusto": "90.94"},
      "2033": {"custoBruto": "92.76", "custoLiquido": "72.75", "creditos": {"IBSCBS": "20.01"}, "precoEconomico": "90.94", "noPreco": {}, "porFora": {"IBS": "17.01", "CBS": "8.00"}, "totalNota": "115.95", "lucro": "18.19", "compradorCredito": "25.01", "compradorCusto": "90.94"},
    },
  },
  "comp3-cst60": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1304.12", "noPreco": {"ICMS": "0.00", "PISCOFINS": "43.29"}, "porFora": {}, "totalNota": "1304.12", "lucro": "260.83", "compradorCredito": "0.00", "compradorCusto": "1304.12"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1304.12", "noPreco": {"ICMS": "0.00", "PISCOFINS": "43.29"}, "porFora": {}, "totalNota": "1304.12", "lucro": "260.83", "compradorCredito": "0.00", "compradorCusto": "1304.12"},
      "2027": {"custoBruto": "1081.23", "custoLiquido": "1000.00", "creditos": {"IBSCBS": "81.23"}, "precoEconomico": "1250.00", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "1.25", "CBS": "113.88"}, "totalNota": "1365.13", "lucro": "250.00", "compradorCredito": "115.13", "compradorCusto": "1250.00"},
      "2028": {"custoBruto": "1081.23", "custoLiquido": "1000.00", "creditos": {"IBSCBS": "81.23"}, "precoEconomico": "1250.00", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "1.25", "CBS": "113.88"}, "totalNota": "1365.13", "lucro": "250.00", "compradorCredito": "115.13", "compradorCusto": "1250.00"},
      "2029": {"custoBruto": "1082.31", "custoLiquido": "988.20", "creditos": {"IBSCBS": "94.11"}, "precoEconomico": "1235.25", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "23.10", "CBS": "108.70"}, "totalNota": "1367.05", "lucro": "247.05", "compradorCredito": "131.80", "compradorCusto": "1235.25"},
      "2030": {"custoBruto": "1087.00", "custoLiquido": "976.40", "creditos": {"IBSCBS": "110.60"}, "precoEconomico": "1220.50", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "45.65", "CBS": "107.40"}, "totalNota": "1373.55", "lucro": "244.10", "compradorCredito": "153.05", "compradorCusto": "1220.50"},
      "2031": {"custoBruto": "1091.70", "custoLiquido": "964.60", "creditos": {"IBSCBS": "127.10"}, "precoEconomico": "1205.75", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "67.64", "CBS": "106.11"}, "totalNota": "1379.50", "lucro": "241.15", "compradorCredito": "173.75", "compradorCusto": "1205.75"},
      "2032": {"custoBruto": "1096.39", "custoLiquido": "952.80", "creditos": {"IBSCBS": "143.59"}, "precoEconomico": "1191.00", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "89.09", "CBS": "104.81"}, "totalNota": "1384.90", "lucro": "238.20", "compradorCredito": "193.90", "compradorCusto": "1191.00"},
      "2033": {"custoBruto": "1124.55", "custoLiquido": "882.00", "creditos": {"IBSCBS": "242.55"}, "precoEconomico": "1102.50", "noPreco": {}, "porFora": {"IBS": "206.17", "CBS": "97.02"}, "totalNota": "1405.69", "lucro": "220.50", "compradorCredito": "303.19", "compradorCusto": "1102.50"},
    },
  },
  "fab-st-substituto": {
    colunas: {
      "hoje": {"custoBruto": "1100.00", "custoLiquido": "880.00", "creditos": {"ICMS": "120.00", "IPI": "100.00"}, "precoEconomico": "1358.28", "noPreco": {"ICMS": "162.99", "PISCOFINS": "43.63"}, "porFora": {"IPI": "135.83", "ICMSST": "213.52"}, "totalNota": "1707.63", "lucro": "271.66", "compradorCredito": "0.00", "compradorCusto": "1707.63", "stBase": "2091.75"},
      "2026": {"custoBruto": "1100.00", "custoLiquido": "880.00", "creditos": {"ICMS": "120.00", "IPI": "100.00"}, "precoEconomico": "1358.28", "noPreco": {"ICMS": "162.99", "PISCOFINS": "43.63"}, "porFora": {"IPI": "135.83", "ICMSST": "213.52"}, "totalNota": "1707.63", "lucro": "271.66", "compradorCredito": "0.00", "compradorCusto": "1707.63", "stBase": "2091.75"},
      "2027": {"custoBruto": "980.03", "custoLiquido": "787.50", "creditos": {"IBSCBS": "72.53", "ICMS": "120.00"}, "precoEconomico": "1158.09", "noPreco": {"ICMS": "138.97"}, "porFora": {"ICMSST": "152.87", "IBS": "1.02", "CBS": "92.84"}, "totalNota": "1404.82", "lucro": "231.62", "compradorCredito": "93.86", "compradorCusto": "1310.96", "stBase": "1621.33"},
      "2028": {"custoBruto": "980.03", "custoLiquido": "787.50", "creditos": {"IBSCBS": "72.53", "ICMS": "120.00"}, "precoEconomico": "1158.09", "noPreco": {"ICMS": "138.97"}, "porFora": {"ICMSST": "152.87", "IBS": "1.02", "CBS": "92.84"}, "totalNota": "1404.82", "lucro": "231.62", "compradorCredito": "93.86", "compradorCusto": "1310.96", "stBase": "1621.33"},
      "2029": {"custoBruto": "979.53", "custoLiquido": "787.50", "creditos": {"IBSCBS": "84.03", "ICMS": "108.00"}, "precoEconomico": "1138.01", "noPreco": {"ICMS": "122.90"}, "porFora": {"ICMSST": "135.20", "IBS": "18.98", "CBS": "89.33"}, "totalNota": "1381.52", "lucro": "227.61", "compradorCredito": "108.31", "compradorCusto": "1273.21", "stBase": "1593.21"},
      "2030": {"custoBruto": "982.25", "custoLiquido": "787.50", "creditos": {"IBSCBS": "98.75", "ICMS": "96.00"}, "precoEconomico": "1118.61", "noPreco": {"ICMS": "107.39"}, "porFora": {"ICMSST": "118.13", "IBS": "37.82", "CBS": "88.99"}, "totalNota": "1363.55", "lucro": "223.72", "compradorCredito": "126.81", "compradorCusto": "1236.74", "stBase": "1566.05"},
      "2031": {"custoBruto": "984.98", "custoLiquido": "787.50", "creditos": {"IBSCBS": "113.48", "ICMS": "84.00"}, "precoEconomico": "1099.86", "noPreco": {"ICMS": "92.39"}, "porFora": {"ICMSST": "101.63", "IBS": "56.52", "CBS": "88.66"}, "totalNota": "1346.67", "lucro": "219.97", "compradorCredito": "145.18", "compradorCusto": "1201.49", "stBase": "1539.80"},
      "2032": {"custoBruto": "987.71", "custoLiquido": "787.50", "creditos": {"IBSCBS": "128.21", "ICMS": "72.00"}, "precoEconomico": "1081.73", "noPreco": {"ICMS": "77.88"}, "porFora": {"ICMSST": "85.67", "IBS": "75.09", "CBS": "88.34"}, "totalNota": "1330.83", "lucro": "216.35", "compradorCredito": "163.43", "compradorCusto": "1167.40", "stBase": "1514.42"},
      "2033": {"custoBruto": "1004.06", "custoLiquido": "787.50", "creditos": {"IBSCBS": "216.56"}, "precoEconomico": "984.38", "noPreco": {}, "porFora": {"IBS": "184.08", "CBS": "86.63"}, "totalNota": "1255.09", "lucro": "196.88", "compradorCredito": "270.71", "compradorCusto": "984.38"},
    },
  },
  "fab-st-sem-mva": {
    colunas: {
      "hoje": {"custoBruto": "1100.00", "custoLiquido": "880.00", "creditos": {"ICMS": "120.00", "IPI": "100.00"}, "precoEconomico": "1358.28", "noPreco": {"ICMS": "162.99", "PISCOFINS": "43.63"}, "porFora": {"IPI": "135.83"}, "totalNota": "1494.11", "lucro": "271.66", "compradorCredito": "0.00", "compradorCusto": "1494.11"},
      "2026": {"custoBruto": "1100.00", "custoLiquido": "880.00", "creditos": {"ICMS": "120.00", "IPI": "100.00"}, "precoEconomico": "1358.28", "noPreco": {"ICMS": "162.99", "PISCOFINS": "43.63"}, "porFora": {"IPI": "135.83"}, "totalNota": "1494.11", "lucro": "271.66", "compradorCredito": "0.00", "compradorCusto": "1494.11"},
      "2027": {"custoBruto": "980.03", "custoLiquido": "787.50", "creditos": {"IBSCBS": "72.53", "ICMS": "120.00"}, "precoEconomico": "1158.09", "noPreco": {"ICMS": "138.97"}, "porFora": {"IBS": "1.02", "CBS": "92.84"}, "totalNota": "1251.95", "lucro": "231.62", "compradorCredito": "93.86", "compradorCusto": "1158.09"},
      "2028": {"custoBruto": "980.03", "custoLiquido": "787.50", "creditos": {"IBSCBS": "72.53", "ICMS": "120.00"}, "precoEconomico": "1158.09", "noPreco": {"ICMS": "138.97"}, "porFora": {"IBS": "1.02", "CBS": "92.84"}, "totalNota": "1251.95", "lucro": "231.62", "compradorCredito": "93.86", "compradorCusto": "1158.09"},
      "2029": {"custoBruto": "979.53", "custoLiquido": "787.50", "creditos": {"IBSCBS": "84.03", "ICMS": "108.00"}, "precoEconomico": "1138.01", "noPreco": {"ICMS": "122.90"}, "porFora": {"IBS": "18.98", "CBS": "89.33"}, "totalNota": "1246.32", "lucro": "227.61", "compradorCredito": "108.31", "compradorCusto": "1138.01"},
      "2030": {"custoBruto": "982.25", "custoLiquido": "787.50", "creditos": {"IBSCBS": "98.75", "ICMS": "96.00"}, "precoEconomico": "1118.61", "noPreco": {"ICMS": "107.39"}, "porFora": {"IBS": "37.82", "CBS": "88.99"}, "totalNota": "1245.42", "lucro": "223.72", "compradorCredito": "126.81", "compradorCusto": "1118.61"},
      "2031": {"custoBruto": "984.98", "custoLiquido": "787.50", "creditos": {"IBSCBS": "113.48", "ICMS": "84.00"}, "precoEconomico": "1099.86", "noPreco": {"ICMS": "92.39"}, "porFora": {"IBS": "56.52", "CBS": "88.66"}, "totalNota": "1245.04", "lucro": "219.97", "compradorCredito": "145.18", "compradorCusto": "1099.86"},
      "2032": {"custoBruto": "987.71", "custoLiquido": "787.50", "creditos": {"IBSCBS": "128.21", "ICMS": "72.00"}, "precoEconomico": "1081.73", "noPreco": {"ICMS": "77.88"}, "porFora": {"IBS": "75.09", "CBS": "88.34"}, "totalNota": "1245.16", "lucro": "216.35", "compradorCredito": "163.43", "compradorCusto": "1081.73"},
      "2033": {"custoBruto": "1004.06", "custoLiquido": "787.50", "creditos": {"IBSCBS": "216.56"}, "precoEconomico": "984.38", "noPreco": {}, "porFora": {"IBS": "184.08", "CBS": "86.63"}, "totalNota": "1255.09", "lucro": "196.88", "compradorCredito": "270.71", "compradorCusto": "984.38"},
    },
  },
  "fab-st-b2c": {
    colunas: {
      "hoje": {"custoBruto": "1100.00", "custoLiquido": "880.00", "creditos": {"ICMS": "120.00", "IPI": "100.00"}, "precoEconomico": "1382.96", "noPreco": {"ICMS": "182.55", "PISCOFINS": "43.81"}, "porFora": {"IPI": "138.30"}, "totalNota": "1521.26", "lucro": "276.60", "compradorCredito": "0.00", "compradorCusto": "1521.26"},
      "2026": {"custoBruto": "1100.00", "custoLiquido": "880.00", "creditos": {"ICMS": "120.00", "IPI": "100.00"}, "precoEconomico": "1382.96", "noPreco": {"ICMS": "182.55", "PISCOFINS": "43.81"}, "porFora": {"IPI": "138.30"}, "totalNota": "1521.26", "lucro": "276.60", "compradorCredito": "0.00", "compradorCusto": "1521.26"},
      "2027": {"custoBruto": "980.03", "custoLiquido": "787.50", "creditos": {"IBSCBS": "72.53", "ICMS": "120.00"}, "precoEconomico": "1158.09", "noPreco": {"ICMS": "138.97"}, "porFora": {"IBS": "1.02", "CBS": "92.84"}, "totalNota": "1251.95", "lucro": "231.62", "compradorCredito": "0.00", "compradorCusto": "1251.95"},
      "2028": {"custoBruto": "980.03", "custoLiquido": "787.50", "creditos": {"IBSCBS": "72.53", "ICMS": "120.00"}, "precoEconomico": "1158.09", "noPreco": {"ICMS": "138.97"}, "porFora": {"IBS": "1.02", "CBS": "92.84"}, "totalNota": "1251.95", "lucro": "231.62", "compradorCredito": "0.00", "compradorCusto": "1251.95"},
      "2029": {"custoBruto": "979.53", "custoLiquido": "787.50", "creditos": {"IBSCBS": "84.03", "ICMS": "108.00"}, "precoEconomico": "1138.01", "noPreco": {"ICMS": "122.90"}, "porFora": {"IBS": "18.98", "CBS": "89.33"}, "totalNota": "1246.32", "lucro": "227.61", "compradorCredito": "0.00", "compradorCusto": "1246.32"},
      "2030": {"custoBruto": "982.25", "custoLiquido": "787.50", "creditos": {"IBSCBS": "98.75", "ICMS": "96.00"}, "precoEconomico": "1118.61", "noPreco": {"ICMS": "107.39"}, "porFora": {"IBS": "37.82", "CBS": "88.99"}, "totalNota": "1245.42", "lucro": "223.72", "compradorCredito": "0.00", "compradorCusto": "1245.42"},
      "2031": {"custoBruto": "984.98", "custoLiquido": "787.50", "creditos": {"IBSCBS": "113.48", "ICMS": "84.00"}, "precoEconomico": "1099.86", "noPreco": {"ICMS": "92.39"}, "porFora": {"IBS": "56.52", "CBS": "88.66"}, "totalNota": "1245.04", "lucro": "219.97", "compradorCredito": "0.00", "compradorCusto": "1245.04"},
      "2032": {"custoBruto": "987.71", "custoLiquido": "787.50", "creditos": {"IBSCBS": "128.21", "ICMS": "72.00"}, "precoEconomico": "1081.73", "noPreco": {"ICMS": "77.88"}, "porFora": {"IBS": "75.09", "CBS": "88.34"}, "totalNota": "1245.16", "lucro": "216.35", "compradorCredito": "0.00", "compradorCusto": "1245.16"},
      "2033": {"custoBruto": "1004.06", "custoLiquido": "787.50", "creditos": {"IBSCBS": "216.56"}, "precoEconomico": "984.38", "noPreco": {}, "porFora": {"IBS": "184.08", "CBS": "86.63"}, "totalNota": "1255.09", "lucro": "196.88", "compradorCredito": "0.00", "compradorCusto": "1255.09"},
    },
  },
  "fab-st-piso": {
    colunas: {
      "hoje": {"custoBruto": "1100.00", "custoLiquido": "880.00", "creditos": {"ICMS": "120.00", "IPI": "100.00"}, "precoEconomico": "1491.35", "noPreco": {"ICMS": "268.44", "PISCOFINS": "44.64"}, "porFora": {"IPI": "149.13"}, "totalNota": "1640.48", "lucro": "298.27", "compradorCredito": "0.00", "compradorCusto": "1640.48"},
      "2026": {"custoBruto": "1100.00", "custoLiquido": "880.00", "creditos": {"ICMS": "120.00", "IPI": "100.00"}, "precoEconomico": "1491.35", "noPreco": {"ICMS": "268.44", "PISCOFINS": "44.64"}, "porFora": {"IPI": "149.13"}, "totalNota": "1640.48", "lucro": "298.27", "compradorCredito": "0.00", "compradorCusto": "1640.48"},
      "2027": {"custoBruto": "980.03", "custoLiquido": "787.50", "creditos": {"IBSCBS": "72.53", "ICMS": "120.00"}, "precoEconomico": "1270.16", "noPreco": {"ICMS": "228.63"}, "porFora": {"IBS": "1.04", "CBS": "94.88"}, "totalNota": "1366.08", "lucro": "254.03", "compradorCredito": "95.92", "compradorCusto": "1270.16"},
      "2028": {"custoBruto": "980.03", "custoLiquido": "787.50", "creditos": {"IBSCBS": "72.53", "ICMS": "120.00"}, "precoEconomico": "1270.16", "noPreco": {"ICMS": "228.63"}, "porFora": {"IBS": "1.04", "CBS": "94.88"}, "totalNota": "1366.08", "lucro": "254.03", "compradorCredito": "95.92", "compradorCusto": "1270.16"},
      "2029": {"custoBruto": "979.53", "custoLiquido": "787.50", "creditos": {"IBSCBS": "84.03", "ICMS": "108.00"}, "precoEconomico": "1234.33", "noPreco": {"ICMS": "199.96"}, "porFora": {"IBS": "19.34", "CBS": "91.02"}, "totalNota": "1344.69", "lucro": "246.87", "compradorCredito": "110.36", "compradorCusto": "1234.33"},
      "2030": {"custoBruto": "982.25", "custoLiquido": "787.50", "creditos": {"IBSCBS": "98.75", "ICMS": "96.00"}, "precoEconomico": "1200.46", "noPreco": {"ICMS": "172.87"}, "porFora": {"IBS": "38.43", "CBS": "90.43"}, "totalNota": "1329.32", "lucro": "240.09", "compradorCredito": "128.86", "compradorCusto": "1200.46"},
      "2031": {"custoBruto": "984.98", "custoLiquido": "787.50", "creditos": {"IBSCBS": "113.48", "ICMS": "84.00"}, "precoEconomico": "1168.40", "noPreco": {"ICMS": "147.22"}, "porFora": {"IBS": "57.29", "CBS": "89.86"}, "totalNota": "1315.55", "lucro": "233.68", "compradorCredito": "147.15", "compradorCusto": "1168.40"},
      "2032": {"custoBruto": "987.71", "custoLiquido": "787.50", "creditos": {"IBSCBS": "128.21", "ICMS": "72.00"}, "precoEconomico": "1138.01", "noPreco": {"ICMS": "122.90"}, "porFora": {"IBS": "75.93", "CBS": "89.33"}, "totalNota": "1303.27", "lucro": "227.61", "compradorCredito": "165.26", "compradorCusto": "1138.01"},
      "2033": {"custoBruto": "1004.06", "custoLiquido": "787.50", "creditos": {"IBSCBS": "216.56"}, "precoEconomico": "984.38", "noPreco": {}, "porFora": {"IBS": "184.08", "CBS": "86.63"}, "totalNota": "1255.09", "lucro": "196.88", "compradorCredito": "270.71", "compradorCusto": "984.38"},
    },
  },
  "fab-st-simples": {
    colunas: {
      "hoje": {"custoBruto": "1100.00", "custoLiquido": "1100.00", "creditos": {}, "precoEconomico": "1548.21", "noPreco": {"DAS": "138.56"}, "porFora": {"ICMSST": "204.36"}, "totalNota": "1752.57", "lucro": "309.65", "compradorCredito": "0.00", "compradorCusto": "1752.57", "stBase": "2167.49"},
      "2026": {"custoBruto": "1100.00", "custoLiquido": "1100.00", "creditos": {}, "precoEconomico": "1548.21", "noPreco": {"DAS": "138.56"}, "porFora": {"ICMSST": "204.36"}, "totalNota": "1752.57", "lucro": "309.65", "compradorCredito": "0.00", "compradorCusto": "1752.57", "stBase": "2167.49"},
      "2027": {"custoBruto": "980.03", "custoLiquido": "907.50", "creditos": {"IBSCBS": "72.53"}, "precoEconomico": "1243.59", "noPreco": {"DAS": "87.37"}, "porFora": {"ICMSST": "164.15", "IBS": "1.24", "CBS": "113.29"}, "totalNota": "1522.27", "lucro": "248.72", "compradorCredito": "114.53", "compradorCusto": "1407.74", "stBase": "1741.03"},
      "2028": {"custoBruto": "980.03", "custoLiquido": "907.50", "creditos": {"IBSCBS": "72.53"}, "precoEconomico": "1243.59", "noPreco": {"DAS": "87.37"}, "porFora": {"ICMSST": "164.15", "IBS": "1.24", "CBS": "113.29"}, "totalNota": "1522.27", "lucro": "248.72", "compradorCredito": "114.53", "compradorCusto": "1407.74", "stBase": "1741.03"},
      "2029": {"custoBruto": "979.53", "custoLiquido": "895.50", "creditos": {"IBSCBS": "84.03"}, "precoEconomico": "1222.35", "noPreco": {"DAS": "82.38"}, "porFora": {"ICMSST": "145.21", "IBS": "22.86", "CBS": "107.57"}, "totalNota": "1497.99", "lucro": "244.47", "compradorCredito": "130.43", "compradorCusto": "1367.56", "stBase": "1711.29"},
      "2030": {"custoBruto": "982.25", "custoLiquido": "883.50", "creditos": {"IBSCBS": "98.75"}, "precoEconomico": "1201.27", "noPreco": {"DAS": "77.52"}, "porFora": {"ICMSST": "126.85", "IBS": "44.93", "CBS": "105.71"}, "totalNota": "1478.76", "lucro": "240.25", "compradorCredito": "150.64", "compradorCusto": "1328.12", "stBase": "1681.78"},
      "2031": {"custoBruto": "984.98", "custoLiquido": "871.50", "creditos": {"IBSCBS": "113.48"}, "precoEconomico": "1180.36", "noPreco": {"DAS": "72.79"}, "porFora": {"ICMSST": "109.07", "IBS": "66.22", "CBS": "103.87"}, "totalNota": "1459.52", "lucro": "236.07", "compradorCredito": "170.09", "compradorCusto": "1289.43", "stBase": "1652.50"},
      "2032": {"custoBruto": "987.71", "custoLiquido": "859.50", "creditos": {"IBSCBS": "128.21"}, "precoEconomico": "1159.61", "noPreco": {"DAS": "68.19"}, "porFora": {"ICMSST": "91.84", "IBS": "86.74", "CBS": "102.05"}, "totalNota": "1440.24", "lucro": "231.92", "compradorCredito": "188.79", "compradorCusto": "1251.45", "stBase": "1623.45"},
      "2033": {"custoBruto": "1004.06", "custoLiquido": "787.50", "creditos": {"IBSCBS": "216.56"}, "precoEconomico": "1038.39", "noPreco": {"DAS": "43.22"}, "porFora": {"IBS": "194.18", "CBS": "91.38"}, "totalNota": "1323.95", "lucro": "207.67", "compradorCredito": "285.56", "compradorCusto": "1038.39"},
    },
  },
  "fab-st-comprador-pc": {
    colunas: {
      "hoje": {"custoBruto": "1100.00", "custoLiquido": "880.00", "creditos": {"ICMS": "120.00", "IPI": "100.00"}, "precoEconomico": "1358.28", "noPreco": {"ICMS": "162.99", "PISCOFINS": "43.63"}, "porFora": {"IPI": "135.83", "ICMSST": "213.52"}, "totalNota": "1707.63", "lucro": "271.66", "compradorCredito": "123.13", "compradorCusto": "1584.50", "stBase": "2091.75"},
      "2026": {"custoBruto": "1100.00", "custoLiquido": "880.00", "creditos": {"ICMS": "120.00", "IPI": "100.00"}, "precoEconomico": "1358.28", "noPreco": {"ICMS": "162.99", "PISCOFINS": "43.63"}, "porFora": {"IPI": "135.83", "ICMSST": "213.52"}, "totalNota": "1707.63", "lucro": "271.66", "compradorCredito": "123.13", "compradorCusto": "1584.50", "stBase": "2091.75"},
      "2027": {"custoBruto": "980.03", "custoLiquido": "787.50", "creditos": {"IBSCBS": "72.53", "ICMS": "120.00"}, "precoEconomico": "1158.09", "noPreco": {"ICMS": "138.97"}, "porFora": {"ICMSST": "152.87", "IBS": "1.02", "CBS": "92.84"}, "totalNota": "1404.82", "lucro": "231.62", "compradorCredito": "93.86", "compradorCusto": "1310.96", "stBase": "1621.33"},
      "2028": {"custoBruto": "980.03", "custoLiquido": "787.50", "creditos": {"IBSCBS": "72.53", "ICMS": "120.00"}, "precoEconomico": "1158.09", "noPreco": {"ICMS": "138.97"}, "porFora": {"ICMSST": "152.87", "IBS": "1.02", "CBS": "92.84"}, "totalNota": "1404.82", "lucro": "231.62", "compradorCredito": "93.86", "compradorCusto": "1310.96", "stBase": "1621.33"},
      "2029": {"custoBruto": "979.53", "custoLiquido": "787.50", "creditos": {"IBSCBS": "84.03", "ICMS": "108.00"}, "precoEconomico": "1138.01", "noPreco": {"ICMS": "122.90"}, "porFora": {"ICMSST": "135.20", "IBS": "18.98", "CBS": "89.33"}, "totalNota": "1381.52", "lucro": "227.61", "compradorCredito": "108.31", "compradorCusto": "1273.21", "stBase": "1593.21"},
      "2030": {"custoBruto": "982.25", "custoLiquido": "787.50", "creditos": {"IBSCBS": "98.75", "ICMS": "96.00"}, "precoEconomico": "1118.61", "noPreco": {"ICMS": "107.39"}, "porFora": {"ICMSST": "118.13", "IBS": "37.82", "CBS": "88.99"}, "totalNota": "1363.55", "lucro": "223.72", "compradorCredito": "126.81", "compradorCusto": "1236.74", "stBase": "1566.05"},
      "2031": {"custoBruto": "984.98", "custoLiquido": "787.50", "creditos": {"IBSCBS": "113.48", "ICMS": "84.00"}, "precoEconomico": "1099.86", "noPreco": {"ICMS": "92.39"}, "porFora": {"ICMSST": "101.63", "IBS": "56.52", "CBS": "88.66"}, "totalNota": "1346.67", "lucro": "219.97", "compradorCredito": "145.18", "compradorCusto": "1201.49", "stBase": "1539.80"},
      "2032": {"custoBruto": "987.71", "custoLiquido": "787.50", "creditos": {"IBSCBS": "128.21", "ICMS": "72.00"}, "precoEconomico": "1081.73", "noPreco": {"ICMS": "77.88"}, "porFora": {"ICMSST": "85.67", "IBS": "75.09", "CBS": "88.34"}, "totalNota": "1330.83", "lucro": "216.35", "compradorCredito": "163.43", "compradorCusto": "1167.40", "stBase": "1514.42"},
      "2033": {"custoBruto": "1004.06", "custoLiquido": "787.50", "creditos": {"IBSCBS": "216.56"}, "precoEconomico": "984.38", "noPreco": {}, "porFora": {"IBS": "184.08", "CBS": "86.63"}, "totalNota": "1255.09", "lucro": "196.88", "compradorCredito": "270.71", "compradorCusto": "984.38"},
    },
  },
  "fab-mono-real": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "744.15", "creditos": {"ICMS": "180.00", "PIS": "13.53", "COFINS": "62.32"}, "precoEconomico": "1451.77", "noPreco": {"ICMS": "261.32", "PISCOFINS": "155.95"}, "porFora": {}, "totalNota": "1451.77", "lucro": "290.35", "compradorCredito": "261.32", "compradorCusto": "1190.45"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "744.15", "creditos": {"ICMS": "180.00", "PIS": "13.53", "COFINS": "62.32"}, "precoEconomico": "1451.77", "noPreco": {"ICMS": "261.32", "PISCOFINS": "155.95"}, "porFora": {}, "totalNota": "1451.77", "lucro": "290.35", "compradorCredito": "261.32", "compradorCusto": "1190.45"},
      "2027": {"custoBruto": "974.50", "custoLiquido": "727.50", "creditos": {"IBSCBS": "67.00", "ICMS": "180.00"}, "precoEconomico": "1173.39", "noPreco": {"ICMS": "211.21"}, "porFora": {"IBS": "0.96", "CBS": "87.65"}, "totalNota": "1262.00", "lucro": "234.68", "compradorCredito": "299.82", "compradorCusto": "962.18"},
      "2028": {"custoBruto": "974.50", "custoLiquido": "727.50", "creditos": {"IBSCBS": "67.00", "ICMS": "180.00"}, "precoEconomico": "1173.39", "noPreco": {"ICMS": "211.21"}, "porFora": {"IBS": "0.96", "CBS": "87.65"}, "totalNota": "1262.00", "lucro": "234.68", "compradorCredito": "299.82", "compradorCusto": "962.18"},
      "2029": {"custoBruto": "967.12", "custoLiquido": "727.50", "creditos": {"IBSCBS": "77.62", "ICMS": "162.00"}, "precoEconomico": "1140.28", "noPreco": {"ICMS": "184.73"}, "porFora": {"IBS": "17.87", "CBS": "84.09"}, "totalNota": "1242.24", "lucro": "228.05", "compradorCredito": "286.69", "compradorCusto": "955.55"},
      "2030": {"custoBruto": "962.73", "custoLiquido": "727.50", "creditos": {"IBSCBS": "91.23", "ICMS": "144.00"}, "precoEconomico": "1108.99", "noPreco": {"ICMS": "159.70"}, "porFora": {"IBS": "35.50", "CBS": "83.54"}, "totalNota": "1228.03", "lucro": "221.79", "compradorCredito": "278.74", "compradorCusto": "949.29"},
      "2031": {"custoBruto": "958.33", "custoLiquido": "727.50", "creditos": {"IBSCBS": "104.83", "ICMS": "126.00"}, "precoEconomico": "1079.38", "noPreco": {"ICMS": "136.00"}, "porFora": {"IBS": "52.92", "CBS": "83.02"}, "totalNota": "1215.32", "lucro": "215.88", "compradorCredito": "271.94", "compradorCusto": "943.38"},
      "2032": {"custoBruto": "953.94", "custoLiquido": "727.50", "creditos": {"IBSCBS": "118.44", "ICMS": "108.00"}, "precoEconomico": "1051.30", "noPreco": {"ICMS": "113.54"}, "porFora": {"IBS": "70.14", "CBS": "82.52"}, "totalNota": "1203.96", "lucro": "210.26", "compradorCredito": "266.20", "compradorCusto": "937.76"},
      "2033": {"custoBruto": "927.56", "custoLiquido": "727.50", "creditos": {"IBSCBS": "200.06"}, "precoEconomico": "909.38", "noPreco": {}, "porFora": {"IBS": "170.05", "CBS": "80.03"}, "totalNota": "1159.46", "lucro": "181.88", "compradorCredito": "250.08", "compradorCusto": "909.38"},
    },
  },
  "fab-mono-presumido": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "820.00", "creditos": {"ICMS": "180.00"}, "precoEconomico": "1599.75", "noPreco": {"ICMS": "287.96", "PISCOFINS": "171.85"}, "porFora": {}, "totalNota": "1599.75", "lucro": "319.94", "compradorCredito": "287.96", "compradorCusto": "1311.79"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "820.00", "creditos": {"ICMS": "180.00"}, "precoEconomico": "1599.75", "noPreco": {"ICMS": "287.96", "PISCOFINS": "171.85"}, "porFora": {}, "totalNota": "1599.75", "lucro": "319.94", "compradorCredito": "287.96", "compradorCusto": "1311.79"},
      "2027": {"custoBruto": "974.50", "custoLiquido": "727.50", "creditos": {"IBSCBS": "67.00", "ICMS": "180.00"}, "precoEconomico": "1173.39", "noPreco": {"ICMS": "211.21"}, "porFora": {"IBS": "0.96", "CBS": "87.65"}, "totalNota": "1262.00", "lucro": "234.68", "compradorCredito": "299.82", "compradorCusto": "962.18"},
      "2028": {"custoBruto": "974.50", "custoLiquido": "727.50", "creditos": {"IBSCBS": "67.00", "ICMS": "180.00"}, "precoEconomico": "1173.39", "noPreco": {"ICMS": "211.21"}, "porFora": {"IBS": "0.96", "CBS": "87.65"}, "totalNota": "1262.00", "lucro": "234.68", "compradorCredito": "299.82", "compradorCusto": "962.18"},
      "2029": {"custoBruto": "967.12", "custoLiquido": "727.50", "creditos": {"IBSCBS": "77.62", "ICMS": "162.00"}, "precoEconomico": "1140.28", "noPreco": {"ICMS": "184.73"}, "porFora": {"IBS": "17.87", "CBS": "84.09"}, "totalNota": "1242.24", "lucro": "228.05", "compradorCredito": "286.69", "compradorCusto": "955.55"},
      "2030": {"custoBruto": "962.73", "custoLiquido": "727.50", "creditos": {"IBSCBS": "91.23", "ICMS": "144.00"}, "precoEconomico": "1108.99", "noPreco": {"ICMS": "159.70"}, "porFora": {"IBS": "35.50", "CBS": "83.54"}, "totalNota": "1228.03", "lucro": "221.79", "compradorCredito": "278.74", "compradorCusto": "949.29"},
      "2031": {"custoBruto": "958.33", "custoLiquido": "727.50", "creditos": {"IBSCBS": "104.83", "ICMS": "126.00"}, "precoEconomico": "1079.38", "noPreco": {"ICMS": "136.00"}, "porFora": {"IBS": "52.92", "CBS": "83.02"}, "totalNota": "1215.32", "lucro": "215.88", "compradorCredito": "271.94", "compradorCusto": "943.38"},
      "2032": {"custoBruto": "953.94", "custoLiquido": "727.50", "creditos": {"IBSCBS": "118.44", "ICMS": "108.00"}, "precoEconomico": "1051.30", "noPreco": {"ICMS": "113.54"}, "porFora": {"IBS": "70.14", "CBS": "82.52"}, "totalNota": "1203.96", "lucro": "210.26", "compradorCredito": "266.20", "compradorCusto": "937.76"},
      "2033": {"custoBruto": "927.56", "custoLiquido": "727.50", "creditos": {"IBSCBS": "200.06"}, "precoEconomico": "909.38", "noPreco": {}, "porFora": {"IBS": "170.05", "CBS": "80.03"}, "totalNota": "1159.46", "lucro": "181.88", "compradorCredito": "250.08", "compradorCusto": "909.38"},
    },
  },
  "fab-mono-simples": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1407.46", "noPreco": {"DAS": "125.97"}, "porFora": {}, "totalNota": "1407.46", "lucro": "281.49", "compradorCredito": "40.31", "compradorCusto": "1367.15"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1407.46", "noPreco": {"DAS": "125.97"}, "porFora": {}, "totalNota": "1407.46", "lucro": "281.49", "compradorCredito": "40.31", "compradorCusto": "1367.15"},
      "2027": {"custoBruto": "974.50", "custoLiquido": "907.50", "creditos": {"IBSCBS": "67.00"}, "precoEconomico": "1243.59", "noPreco": {"DAS": "87.37"}, "porFora": {"IBS": "1.24", "CBS": "113.29"}, "totalNota": "1358.12", "lucro": "248.72", "compradorCredito": "150.15", "compradorCusto": "1207.97"},
      "2028": {"custoBruto": "974.50", "custoLiquido": "907.50", "creditos": {"IBSCBS": "67.00"}, "precoEconomico": "1243.59", "noPreco": {"DAS": "87.37"}, "porFora": {"IBS": "1.24", "CBS": "113.29"}, "totalNota": "1358.12", "lucro": "248.72", "compradorCredito": "150.15", "compradorCusto": "1207.97"},
      "2029": {"custoBruto": "967.12", "custoLiquido": "889.50", "creditos": {"IBSCBS": "77.62"}, "precoEconomico": "1214.16", "noPreco": {"DAS": "81.83"}, "porFora": {"IBS": "22.70", "CBS": "106.85"}, "totalNota": "1343.71", "lucro": "242.83", "compradorCredito": "160.85", "compradorCusto": "1182.86"},
      "2030": {"custoBruto": "962.73", "custoLiquido": "871.50", "creditos": {"IBSCBS": "91.23"}, "precoEconomico": "1184.96", "noPreco": {"DAS": "76.46"}, "porFora": {"IBS": "44.32", "CBS": "104.28"}, "totalNota": "1333.56", "lucro": "237.00", "compradorCredito": "175.75", "compradorCusto": "1157.81"},
      "2031": {"custoBruto": "958.33", "custoLiquido": "853.50", "creditos": {"IBSCBS": "104.83"}, "precoEconomico": "1155.98", "noPreco": {"DAS": "71.28"}, "porFora": {"IBS": "64.85", "CBS": "101.73"}, "totalNota": "1322.56", "lucro": "231.20", "compradorCredito": "189.76", "compradorCusto": "1132.80"},
      "2032": {"custoBruto": "953.94", "custoLiquido": "835.50", "creditos": {"IBSCBS": "118.44"}, "precoEconomico": "1127.23", "noPreco": {"DAS": "66.28"}, "porFora": {"IBS": "84.32", "CBS": "99.20"}, "totalNota": "1310.75", "lucro": "225.45", "compradorCredito": "202.89", "compradorCusto": "1107.86"},
      "2033": {"custoBruto": "927.56", "custoLiquido": "727.50", "creditos": {"IBSCBS": "200.06"}, "precoEconomico": "959.28", "noPreco": {"DAS": "39.92"}, "porFora": {"IBS": "179.39", "CBS": "84.42"}, "totalNota": "1223.09", "lucro": "191.86", "compradorCredito": "263.81", "compradorCusto": "959.28"},
    },
  },
  "fab-mono-sem-aliquota": { erro: "MONOFASICO_SEM_ALIQUOTA" },
  "servico-regime-st": {
    colunas: {
      "hoje": {"custoBruto": "500.00", "custoLiquido": "500.00", "creditos": {}, "precoEconomico": "700.77", "noPreco": {"ISS": "35.04", "PISCOFINS": "25.58"}, "porFora": {}, "totalNota": "700.77", "lucro": "140.15", "compradorCredito": "0.00", "compradorCusto": "700.77"},
      "2026": {"custoBruto": "500.00", "custoLiquido": "500.00", "creditos": {}, "precoEconomico": "700.77", "noPreco": {"ISS": "35.04", "PISCOFINS": "25.58"}, "porFora": {}, "totalNota": "700.77", "lucro": "140.15", "compradorCredito": "0.00", "compradorCusto": "700.77"},
      "2027": {"custoBruto": "515.10", "custoLiquido": "500.00", "creditos": {"IBSCBS": "15.10"}, "precoEconomico": "666.67", "noPreco": {"ISS": "33.33"}, "porFora": {"IBS": "0.63", "CBS": "57.70"}, "totalNota": "725.00", "lucro": "133.34", "compradorCredito": "58.33", "compradorCusto": "666.67"},
      "2028": {"custoBruto": "515.10", "custoLiquido": "500.00", "creditos": {"IBSCBS": "15.10"}, "precoEconomico": "666.67", "noPreco": {"ISS": "33.33"}, "porFora": {"IBS": "0.63", "CBS": "57.70"}, "totalNota": "725.00", "lucro": "133.34", "compradorCredito": "58.33", "compradorCusto": "666.67"},
      "2029": {"custoBruto": "513.90", "custoLiquido": "496.40", "creditos": {"IBSCBS": "17.50"}, "precoEconomico": "657.48", "noPreco": {"ISS": "29.59"}, "porFora": {"IBS": "11.74", "CBS": "55.25"}, "totalNota": "724.47", "lucro": "131.49", "compradorCredito": "66.99", "compradorCusto": "657.48"},
      "2030": {"custoBruto": "513.37", "custoLiquido": "492.80", "creditos": {"IBSCBS": "20.57"}, "precoEconomico": "648.42", "noPreco": {"ISS": "25.94"}, "porFora": {"IBS": "23.28", "CBS": "54.78"}, "totalNota": "726.48", "lucro": "129.68", "compradorCredito": "78.06", "compradorCusto": "648.42"},
      "2031": {"custoBruto": "512.83", "custoLiquido": "489.20", "creditos": {"IBSCBS": "23.63"}, "precoEconomico": "639.48", "noPreco": {"ISS": "22.38"}, "porFora": {"IBS": "34.62", "CBS": "54.30"}, "totalNota": "728.40", "lucro": "127.90", "compradorCredito": "88.92", "compradorCusto": "639.48"},
      "2032": {"custoBruto": "512.30", "custoLiquido": "485.60", "creditos": {"IBSCBS": "26.70"}, "precoEconomico": "630.65", "noPreco": {"ISS": "18.92"}, "porFora": {"IBS": "45.76", "CBS": "53.83"}, "totalNota": "730.24", "lucro": "126.13", "compradorCredito": "99.59", "compradorCusto": "630.65"},
      "2033": {"custoBruto": "509.10", "custoLiquido": "464.00", "creditos": {"IBSCBS": "45.10"}, "precoEconomico": "580.00", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "108.46", "CBS": "51.04"}, "totalNota": "739.50", "lucro": "116.00", "compradorCredito": "159.50", "compradorCusto": "580.00"},
    },
  },
  "tema1125-regime-normal": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1694.71", "noPreco": {"ICMS": "305.05", "PISCOFINS": "50.72"}, "porFora": {}, "totalNota": "1694.71", "lucro": "338.94", "compradorCredito": "305.05", "compradorCusto": "1389.66"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1694.71", "noPreco": {"ICMS": "305.05", "PISCOFINS": "50.72"}, "porFora": {}, "totalNota": "1694.71", "lucro": "338.94", "compradorCredito": "305.05", "compradorCusto": "1389.66"},
      "2027": {"custoBruto": "1038.42", "custoLiquido": "963.50", "creditos": {"IBSCBS": "74.92"}, "precoEconomico": "1554.03", "noPreco": {"ICMS": "279.73"}, "porFora": {"IBS": "1.27", "CBS": "116.09"}, "totalNota": "1671.39", "lucro": "310.80", "compradorCredito": "397.09", "compradorCusto": "1274.30"},
      "2028": {"custoBruto": "1038.42", "custoLiquido": "963.50", "creditos": {"IBSCBS": "74.92"}, "precoEconomico": "1554.03", "noPreco": {"ICMS": "279.73"}, "porFora": {"IBS": "1.27", "CBS": "116.09"}, "totalNota": "1671.39", "lucro": "310.80", "compradorCredito": "397.09", "compradorCusto": "1274.30"},
      "2029": {"custoBruto": "1035.30", "custoLiquido": "948.50", "creditos": {"IBSCBS": "86.80"}, "precoEconomico": "1486.68", "noPreco": {"ICMS": "240.84"}, "porFora": {"IBS": "23.30", "CBS": "109.63"}, "totalNota": "1619.61", "lucro": "297.34", "compradorCredito": "373.77", "compradorCusto": "1245.84"},
      "2030": {"custoBruto": "1035.51", "custoLiquido": "933.50", "creditos": {"IBSCBS": "102.01"}, "precoEconomico": "1423.02", "noPreco": {"ICMS": "204.91"}, "porFora": {"IBS": "45.56", "CBS": "107.19"}, "totalNota": "1575.77", "lucro": "284.61", "compradorCredito": "357.66", "compradorCusto": "1218.11"},
      "2031": {"custoBruto": "1035.73", "custoLiquido": "918.50", "creditos": {"IBSCBS": "117.23"}, "precoEconomico": "1362.76", "noPreco": {"ICMS": "171.71"}, "porFora": {"IBS": "66.82", "CBS": "104.81"}, "totalNota": "1534.39", "lucro": "272.55", "compradorCredito": "343.34", "compradorCusto": "1191.05"},
      "2032": {"custoBruto": "1035.94", "custoLiquido": "903.50", "creditos": {"IBSCBS": "132.44"}, "precoEconomico": "1305.64", "noPreco": {"ICMS": "141.01"}, "porFora": {"IBS": "87.11", "CBS": "102.49"}, "totalNota": "1495.24", "lucro": "261.13", "compradorCredito": "330.61", "compradorCusto": "1164.63"},
      "2033": {"custoBruto": "1037.21", "custoLiquido": "813.50", "creditos": {"IBSCBS": "223.71"}, "precoEconomico": "1016.88", "noPreco": {}, "porFora": {"IBS": "190.16", "CBS": "89.49"}, "totalNota": "1296.53", "lucro": "203.38", "compradorCredito": "279.65", "compradorCusto": "1016.88"},
    },
  },
  "tema1125-st-sem-valor": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1309.76", "noPreco": {"ICMS": "0.00", "PISCOFINS": "47.81"}, "porFora": {}, "totalNota": "1309.76", "lucro": "261.95", "compradorCredito": "0.00", "compradorCusto": "1309.76"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1309.76", "noPreco": {"ICMS": "0.00", "PISCOFINS": "47.81"}, "porFora": {}, "totalNota": "1309.76", "lucro": "261.95", "compradorCredito": "0.00", "compradorCusto": "1309.76"},
      "2027": {"custoBruto": "1052.24", "custoLiquido": "963.50", "creditos": {"IBSCBS": "88.74"}, "precoEconomico": "1204.38", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "1.20", "CBS": "109.72"}, "totalNota": "1315.30", "lucro": "240.88", "compradorCredito": "110.92", "compradorCusto": "1204.38"},
      "2028": {"custoBruto": "1052.24", "custoLiquido": "963.50", "creditos": {"IBSCBS": "88.74"}, "precoEconomico": "1204.38", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "1.20", "CBS": "109.72"}, "totalNota": "1315.30", "lucro": "240.88", "compradorCredito": "110.92", "compradorCusto": "1204.38"},
      "2029": {"custoBruto": "1066.31", "custoLiquido": "963.50", "creditos": {"IBSCBS": "102.81"}, "precoEconomico": "1204.38", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "22.52", "CBS": "105.99"}, "totalNota": "1332.89", "lucro": "240.88", "compradorCredito": "128.51", "compradorCusto": "1204.38"},
      "2030": {"custoBruto": "1084.32", "custoLiquido": "963.50", "creditos": {"IBSCBS": "120.82"}, "precoEconomico": "1204.38", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "45.04", "CBS": "105.99"}, "totalNota": "1355.41", "lucro": "240.88", "compradorCredito": "151.03", "compradorCusto": "1204.38"},
      "2031": {"custoBruto": "1102.34", "custoLiquido": "963.50", "creditos": {"IBSCBS": "138.84"}, "precoEconomico": "1204.38", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "67.57", "CBS": "105.99"}, "totalNota": "1377.94", "lucro": "240.88", "compradorCredito": "173.56", "compradorCusto": "1204.38"},
      "2032": {"custoBruto": "1120.36", "custoLiquido": "963.50", "creditos": {"IBSCBS": "156.86"}, "precoEconomico": "1204.38", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "90.09", "CBS": "105.99"}, "totalNota": "1400.46", "lucro": "240.88", "compradorCredito": "196.08", "compradorCusto": "1204.38"},
      "2033": {"custoBruto": "1228.46", "custoLiquido": "963.50", "creditos": {"IBSCBS": "264.96"}, "precoEconomico": "1204.38", "noPreco": {}, "porFora": {"IBS": "225.22", "CBS": "105.99"}, "totalNota": "1535.59", "lucro": "240.88", "compradorCredito": "331.21", "compradorCusto": "1204.38"},
    },
  },
  "tema1125-st-opcao-desligada": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1309.76", "noPreco": {"ICMS": "0.00", "PISCOFINS": "47.81"}, "porFora": {}, "totalNota": "1309.76", "lucro": "261.95", "compradorCredito": "0.00", "compradorCusto": "1309.76"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1309.76", "noPreco": {"ICMS": "0.00", "PISCOFINS": "47.81"}, "porFora": {}, "totalNota": "1309.76", "lucro": "261.95", "compradorCredito": "0.00", "compradorCusto": "1309.76"},
      "2027": {"custoBruto": "1038.42", "custoLiquido": "963.50", "creditos": {"IBSCBS": "74.92"}, "precoEconomico": "1204.38", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "1.20", "CBS": "109.72"}, "totalNota": "1315.30", "lucro": "240.88", "compradorCredito": "110.92", "compradorCusto": "1204.38"},
      "2028": {"custoBruto": "1038.42", "custoLiquido": "963.50", "creditos": {"IBSCBS": "74.92"}, "precoEconomico": "1204.38", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "1.20", "CBS": "109.72"}, "totalNota": "1315.30", "lucro": "240.88", "compradorCredito": "110.92", "compradorCusto": "1204.38"},
      "2029": {"custoBruto": "1035.30", "custoLiquido": "948.50", "creditos": {"IBSCBS": "86.80"}, "precoEconomico": "1185.63", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "22.17", "CBS": "104.34"}, "totalNota": "1312.14", "lucro": "237.13", "compradorCredito": "126.51", "compradorCusto": "1185.63"},
      "2030": {"custoBruto": "1035.51", "custoLiquido": "933.50", "creditos": {"IBSCBS": "102.01"}, "precoEconomico": "1166.88", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "43.64", "CBS": "102.69"}, "totalNota": "1313.21", "lucro": "233.38", "compradorCredito": "146.33", "compradorCusto": "1166.88"},
      "2031": {"custoBruto": "1035.73", "custoLiquido": "918.50", "creditos": {"IBSCBS": "117.23"}, "precoEconomico": "1148.13", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "64.41", "CBS": "101.04"}, "totalNota": "1313.58", "lucro": "229.63", "compradorCredito": "165.45", "compradorCusto": "1148.13"},
      "2032": {"custoBruto": "1035.94", "custoLiquido": "903.50", "creditos": {"IBSCBS": "132.44"}, "precoEconomico": "1129.38", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "84.48", "CBS": "99.39"}, "totalNota": "1313.25", "lucro": "225.88", "compradorCredito": "183.87", "compradorCusto": "1129.38"},
      "2033": {"custoBruto": "1037.21", "custoLiquido": "813.50", "creditos": {"IBSCBS": "223.71"}, "precoEconomico": "1016.88", "noPreco": {}, "porFora": {"IBS": "190.16", "CBS": "89.49"}, "totalNota": "1296.53", "lucro": "203.38", "compradorCredito": "279.65", "compradorCusto": "1016.88"},
    },
  },
  "fab-isento": {
    colunas: {
      "hoje": {"custoBruto": "800.00", "custoLiquido": "800.00", "creditos": {}, "precoEconomico": "1047.81", "noPreco": {"ICMS": "0.00", "PISCOFINS": "38.24"}, "porFora": {}, "totalNota": "1047.81", "lucro": "209.57", "compradorCredito": "0.00", "compradorCusto": "1047.81"},
      "2026": {"custoBruto": "800.00", "custoLiquido": "800.00", "creditos": {}, "precoEconomico": "1047.81", "noPreco": {"ICMS": "0.00", "PISCOFINS": "38.24"}, "porFora": {}, "totalNota": "1047.81", "lucro": "209.57", "compradorCredito": "0.00", "compradorCusto": "1047.81"},
      "2027": {"custoBruto": "828.52", "custoLiquido": "770.80", "creditos": {"IBSCBS": "57.72"}, "precoEconomico": "963.50", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "0.96", "CBS": "87.77"}, "totalNota": "1052.23", "lucro": "192.70", "compradorCredito": "88.73", "compradorCusto": "963.50"},
      "2028": {"custoBruto": "828.52", "custoLiquido": "770.80", "creditos": {"IBSCBS": "57.72"}, "precoEconomico": "963.50", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "0.96", "CBS": "87.77"}, "totalNota": "1052.23", "lucro": "192.70", "compradorCredito": "88.73", "compradorCusto": "963.50"},
      "2029": {"custoBruto": "823.28", "custoLiquido": "756.40", "creditos": {"IBSCBS": "66.88"}, "precoEconomico": "945.50", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "17.68", "CBS": "83.20"}, "totalNota": "1046.38", "lucro": "189.10", "compradorCredito": "100.88", "compradorCusto": "945.50"},
      "2030": {"custoBruto": "820.60", "custoLiquido": "742.00", "creditos": {"IBSCBS": "78.60"}, "precoEconomico": "927.50", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "34.69", "CBS": "81.62"}, "totalNota": "1043.81", "lucro": "185.50", "compradorCredito": "116.31", "compradorCusto": "927.50"},
      "2031": {"custoBruto": "817.92", "custoLiquido": "727.60", "creditos": {"IBSCBS": "90.32"}, "precoEconomico": "909.50", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "51.02", "CBS": "80.04"}, "totalNota": "1040.56", "lucro": "181.90", "compradorCredito": "131.06", "compradorCusto": "909.50"},
      "2032": {"custoBruto": "815.24", "custoLiquido": "713.20", "creditos": {"IBSCBS": "102.04"}, "precoEconomico": "891.50", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "66.68", "CBS": "78.45"}, "totalNota": "1036.63", "lucro": "178.30", "compradorCredito": "145.13", "compradorCusto": "891.50"},
      "2033": {"custoBruto": "799.18", "custoLiquido": "626.80", "creditos": {"IBSCBS": "172.38"}, "precoEconomico": "783.50", "noPreco": {}, "porFora": {"IBS": "146.51", "CBS": "68.95"}, "totalNota": "998.96", "lucro": "156.70", "compradorCredito": "215.46", "compradorCusto": "783.50"},
    },
  },
  "calc2-isento-normal": {
    colunas: {
      "hoje": {"custoBruto": "1400.00", "custoLiquido": "1328.00", "creditos": {"ICMS": "72.00"}, "precoEconomico": "2250.58", "noPreco": {"ICMS": "405.10", "PISCOFINS": "67.36"}, "porFora": {}, "totalNota": "2250.58", "lucro": "450.12", "compradorCredito": "405.10", "compradorCusto": "1845.48"},
      "2026": {"custoBruto": "1400.00", "custoLiquido": "1328.00", "creditos": {"ICMS": "72.00"}, "precoEconomico": "2250.58", "noPreco": {"ICMS": "405.10", "PISCOFINS": "67.36"}, "porFora": {}, "totalNota": "2250.58", "lucro": "450.12", "compradorCredito": "405.10", "compradorCusto": "1845.48"},
      "2027": {"custoBruto": "1466.50", "custoLiquido": "1276.90", "creditos": {"IBSCBS": "117.60", "ICMS": "72.00"}, "precoEconomico": "2059.52", "noPreco": {"ICMS": "370.71"}, "porFora": {"IBS": "1.69", "CBS": "153.85"}, "totalNota": "2215.06", "lucro": "411.91", "compradorCredito": "526.25", "compradorCusto": "1688.81"},
      "2028": {"custoBruto": "1466.50", "custoLiquido": "1276.90", "creditos": {"IBSCBS": "117.60", "ICMS": "72.00"}, "precoEconomico": "2059.52", "noPreco": {"ICMS": "370.71"}, "porFora": {"IBS": "1.69", "CBS": "153.85"}, "totalNota": "2215.06", "lucro": "411.91", "compradorCredito": "526.25", "compradorCusto": "1688.81"},
      "2029": {"custoBruto": "1477.95", "custoLiquido": "1276.90", "creditos": {"IBSCBS": "136.25", "ICMS": "64.80"}, "precoEconomico": "2001.41", "noPreco": {"ICMS": "324.23"}, "porFora": {"IBS": "31.36", "CBS": "147.59"}, "totalNota": "2180.36", "lucro": "400.28", "compradorCredito": "503.18", "compradorCusto": "1677.18"},
      "2030": {"custoBruto": "1494.62", "custoLiquido": "1276.90", "creditos": {"IBSCBS": "160.12", "ICMS": "57.60"}, "precoEconomico": "1946.49", "noPreco": {"ICMS": "280.30"}, "porFora": {"IBS": "62.32", "CBS": "146.63"}, "totalNota": "2155.44", "lucro": "389.29", "compradorCredito": "489.25", "compradorCusto": "1666.19"},
      "2031": {"custoBruto": "1511.30", "custoLiquido": "1276.90", "creditos": {"IBSCBS": "184.00", "ICMS": "50.40"}, "precoEconomico": "1894.51", "noPreco": {"ICMS": "238.71"}, "porFora": {"IBS": "92.89", "CBS": "145.71"}, "totalNota": "2133.11", "lucro": "378.90", "compradorCredito": "477.31", "compradorCusto": "1655.80"},
      "2032": {"custoBruto": "1527.98", "custoLiquido": "1276.90", "creditos": {"IBSCBS": "207.88", "ICMS": "43.20"}, "precoEconomico": "1845.23", "noPreco": {"ICMS": "199.28"}, "porFora": {"IBS": "123.12", "CBS": "144.84"}, "totalNota": "2113.19", "lucro": "369.05", "compradorCredito": "467.24", "compradorCusto": "1645.95"},
      "2033": {"custoBruto": "1628.05", "custoLiquido": "1276.90", "creditos": {"IBSCBS": "351.15"}, "precoEconomico": "1596.13", "noPreco": {}, "porFora": {"IBS": "298.48", "CBS": "140.46"}, "totalNota": "2035.07", "lucro": "319.23", "compradorCredito": "438.94", "compradorCusto": "1596.13"},
    },
  },
  "calc2-isento-legado": {
    colunas: {
      "hoje": {"custoBruto": "1400.00", "custoLiquido": "1328.00", "creditos": {"ICMS": "72.00"}, "precoEconomico": "1739.36", "noPreco": {"ICMS": "0.00", "PISCOFINS": "63.49"}, "porFora": {}, "totalNota": "1739.36", "lucro": "347.87", "compradorCredito": "0.00", "compradorCusto": "1739.36"},
      "2026": {"custoBruto": "1400.00", "custoLiquido": "1328.00", "creditos": {"ICMS": "72.00"}, "precoEconomico": "1739.36", "noPreco": {"ICMS": "0.00", "PISCOFINS": "63.49"}, "porFora": {}, "totalNota": "1739.36", "lucro": "347.87", "compradorCredito": "0.00", "compradorCusto": "1739.36"},
      "2027": {"custoBruto": "1466.50", "custoLiquido": "1276.90", "creditos": {"IBSCBS": "117.60", "ICMS": "72.00"}, "precoEconomico": "1596.13", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "1.60", "CBS": "145.41"}, "totalNota": "1743.14", "lucro": "319.23", "compradorCredito": "147.01", "compradorCusto": "1596.13"},
      "2028": {"custoBruto": "1466.50", "custoLiquido": "1276.90", "creditos": {"IBSCBS": "117.60", "ICMS": "72.00"}, "precoEconomico": "1596.13", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "1.60", "CBS": "145.41"}, "totalNota": "1743.14", "lucro": "319.23", "compradorCredito": "147.01", "compradorCusto": "1596.13"},
      "2029": {"custoBruto": "1477.95", "custoLiquido": "1276.90", "creditos": {"IBSCBS": "136.25", "ICMS": "64.80"}, "precoEconomico": "1596.13", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "29.85", "CBS": "140.46"}, "totalNota": "1766.44", "lucro": "319.23", "compradorCredito": "170.31", "compradorCusto": "1596.13"},
      "2030": {"custoBruto": "1494.62", "custoLiquido": "1276.90", "creditos": {"IBSCBS": "160.12", "ICMS": "57.60"}, "precoEconomico": "1596.13", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "59.70", "CBS": "140.46"}, "totalNota": "1796.29", "lucro": "319.23", "compradorCredito": "200.16", "compradorCusto": "1596.13"},
      "2031": {"custoBruto": "1511.30", "custoLiquido": "1276.90", "creditos": {"IBSCBS": "184.00", "ICMS": "50.40"}, "precoEconomico": "1596.13", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "89.54", "CBS": "140.46"}, "totalNota": "1826.13", "lucro": "319.23", "compradorCredito": "230.00", "compradorCusto": "1596.13"},
      "2032": {"custoBruto": "1527.98", "custoLiquido": "1276.90", "creditos": {"IBSCBS": "207.88", "ICMS": "43.20"}, "precoEconomico": "1596.13", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "119.39", "CBS": "140.46"}, "totalNota": "1855.98", "lucro": "319.23", "compradorCredito": "259.85", "compradorCusto": "1596.13"},
      "2033": {"custoBruto": "1628.05", "custoLiquido": "1276.90", "creditos": {"IBSCBS": "351.15"}, "precoEconomico": "1596.13", "noPreco": {}, "porFora": {"IBS": "298.48", "CBS": "140.46"}, "totalNota": "2035.07", "lucro": "319.23", "compradorCredito": "438.94", "compradorCusto": "1596.13"},
    },
  },
  "calc2-mono-normal": {
    colunas: {
      "hoje": {"custoBruto": "1300.00", "custoLiquido": "1043.24", "creditos": {"ICMS": "234.00", "PIS": "4.06", "COFINS": "18.70"}, "precoEconomico": "1917.19", "noPreco": {"ICMS": "345.09", "PISCOFINS": "145.42"}, "porFora": {}, "totalNota": "1917.19", "lucro": "383.44", "compradorCredito": "345.09", "compradorCusto": "1572.10"},
      "2026": {"custoBruto": "1300.00", "custoLiquido": "1043.24", "creditos": {"ICMS": "234.00", "PIS": "4.06", "COFINS": "18.70"}, "precoEconomico": "1917.19", "noPreco": {"ICMS": "345.09", "PISCOFINS": "145.42"}, "porFora": {}, "totalNota": "1917.19", "lucro": "383.44", "compradorCredito": "345.09", "compradorCusto": "1572.10"},
      "2027": {"custoBruto": "1367.87", "custoLiquido": "1038.25", "creditos": {"IBSCBS": "95.62", "ICMS": "234.00"}, "precoEconomico": "1674.60", "noPreco": {"ICMS": "301.43"}, "porFora": {"IBS": "1.37", "CBS": "125.10"}, "totalNota": "1801.07", "lucro": "334.92", "compradorCredito": "427.90", "compradorCusto": "1373.17"},
      "2028": {"custoBruto": "1367.87", "custoLiquido": "1038.25", "creditos": {"IBSCBS": "95.62", "ICMS": "234.00"}, "precoEconomico": "1674.60", "noPreco": {"ICMS": "301.43"}, "porFora": {"IBS": "1.37", "CBS": "125.10"}, "totalNota": "1801.07", "lucro": "334.92", "compradorCredito": "427.90", "compradorCusto": "1373.17"},
      "2029": {"custoBruto": "1359.63", "custoLiquido": "1038.25", "creditos": {"IBSCBS": "110.78", "ICMS": "210.60"}, "precoEconomico": "1627.35", "noPreco": {"ICMS": "263.63"}, "porFora": {"IBS": "25.50", "CBS": "120.01"}, "totalNota": "1772.86", "lucro": "325.47", "compradorCredito": "409.14", "compradorCusto": "1363.72"},
      "2030": {"custoBruto": "1355.65", "custoLiquido": "1038.25", "creditos": {"IBSCBS": "130.20", "ICMS": "187.20"}, "precoEconomico": "1582.70", "noPreco": {"ICMS": "227.91"}, "porFora": {"IBS": "50.67", "CBS": "119.22"}, "totalNota": "1752.59", "lucro": "316.54", "compradorCredito": "397.80", "compradorCusto": "1354.79"},
      "2031": {"custoBruto": "1351.66", "custoLiquido": "1038.25", "creditos": {"IBSCBS": "149.61", "ICMS": "163.80"}, "precoEconomico": "1540.43", "noPreco": {"ICMS": "194.09"}, "porFora": {"IBS": "75.53", "CBS": "118.48"}, "totalNota": "1734.44", "lucro": "308.09", "compradorCredito": "388.10", "compradorCusto": "1346.34"},
      "2032": {"custoBruto": "1347.68", "custoLiquido": "1038.25", "creditos": {"IBSCBS": "169.03", "ICMS": "140.40"}, "precoEconomico": "1500.36", "noPreco": {"ICMS": "162.04"}, "porFora": {"IBS": "100.11", "CBS": "117.77"}, "totalNota": "1718.24", "lucro": "300.07", "compradorCredito": "379.92", "compradorCusto": "1338.32"},
      "2033": {"custoBruto": "1323.77", "custoLiquido": "1038.25", "creditos": {"IBSCBS": "285.52"}, "precoEconomico": "1297.81", "noPreco": {}, "porFora": {"IBS": "242.69", "CBS": "114.21"}, "totalNota": "1654.71", "lucro": "259.56", "compradorCredito": "356.90", "compradorCusto": "1297.81"},
    },
  },
  "calc4-presumido-sim": {
    colunas: {
      "hoje": {"custoBruto": "100.00", "custoLiquido": "82.00", "creditos": {"ICMS": "18.00"}, "precoEconomico": "138.97", "noPreco": {"ICMS": "25.01", "PISCOFINS": "4.16"}, "porFora": {}, "totalNota": "138.97", "lucro": "27.80", "compradorCredito": "25.01", "compradorCusto": "113.96"},
      "2026": {"custoBruto": "100.00", "custoLiquido": "82.00", "creditos": {"ICMS": "18.00"}, "precoEconomico": "138.97", "noPreco": {"ICMS": "25.01", "PISCOFINS": "4.16"}, "porFora": {}, "totalNota": "138.97", "lucro": "27.80", "compradorCredito": "25.01", "compradorCusto": "113.96"},
      "2027": {"custoBruto": "97.45", "custoLiquido": "72.75", "creditos": {"IBSCBS": "6.70", "ICMS": "18.00"}, "precoEconomico": "117.34", "noPreco": {"ICMS": "21.12"}, "porFora": {"IBS": "0.10", "CBS": "8.77"}, "totalNota": "126.21", "lucro": "23.47", "compradorCredito": "29.99", "compradorCusto": "96.22"},
      "2028": {"custoBruto": "97.45", "custoLiquido": "72.75", "creditos": {"IBSCBS": "6.70", "ICMS": "18.00"}, "precoEconomico": "117.34", "noPreco": {"ICMS": "21.12"}, "porFora": {"IBS": "0.10", "CBS": "8.77"}, "totalNota": "126.21", "lucro": "23.47", "compradorCredito": "29.99", "compradorCusto": "96.22"},
      "2029": {"custoBruto": "96.71", "custoLiquido": "72.75", "creditos": {"IBSCBS": "7.76", "ICMS": "16.20"}, "precoEconomico": "114.03", "noPreco": {"ICMS": "18.47"}, "porFora": {"IBS": "1.79", "CBS": "8.41"}, "totalNota": "124.23", "lucro": "22.81", "compradorCredito": "28.67", "compradorCusto": "95.56"},
      "2030": {"custoBruto": "96.27", "custoLiquido": "72.75", "creditos": {"IBSCBS": "9.12", "ICMS": "14.40"}, "precoEconomico": "110.90", "noPreco": {"ICMS": "15.97"}, "porFora": {"IBS": "3.55", "CBS": "8.35"}, "totalNota": "122.80", "lucro": "22.18", "compradorCredito": "27.87", "compradorCusto": "94.93"},
      "2031": {"custoBruto": "95.83", "custoLiquido": "72.75", "creditos": {"IBSCBS": "10.48", "ICMS": "12.60"}, "precoEconomico": "107.94", "noPreco": {"ICMS": "13.60"}, "porFora": {"IBS": "5.29", "CBS": "8.30"}, "totalNota": "121.53", "lucro": "21.59", "compradorCredito": "27.19", "compradorCusto": "94.34"},
      "2032": {"custoBruto": "95.39", "custoLiquido": "72.75", "creditos": {"IBSCBS": "11.84", "ICMS": "10.80"}, "precoEconomico": "105.13", "noPreco": {"ICMS": "11.35"}, "porFora": {"IBS": "7.01", "CBS": "8.25"}, "totalNota": "120.39", "lucro": "21.03", "compradorCredito": "26.61", "compradorCusto": "93.78"},
      "2033": {"custoBruto": "92.76", "custoLiquido": "72.75", "creditos": {"IBSCBS": "20.01"}, "precoEconomico": "90.94", "noPreco": {}, "porFora": {"IBS": "17.01", "CBS": "8.00"}, "totalNota": "115.95", "lucro": "18.19", "compradorCredito": "25.01", "compradorCusto": "90.94"},
    },
  },
  "calc4-simples-sim": {
    colunas: {
      "hoje": {"custoBruto": "100.00", "custoLiquido": "100.00", "creditos": {}, "precoEconomico": "136.48", "noPreco": {"DAS": "9.18"}, "porFora": {}, "totalNota": "136.48", "lucro": "27.30", "compradorCredito": "3.08", "compradorCusto": "133.40"},
      "2026": {"custoBruto": "100.00", "custoLiquido": "100.00", "creditos": {}, "precoEconomico": "136.48", "noPreco": {"DAS": "9.18"}, "porFora": {}, "totalNota": "136.48", "lucro": "27.30", "compradorCredito": "3.08", "compradorCusto": "133.40"},
      "2027": {"custoBruto": "97.45", "custoLiquido": "90.75", "creditos": {"IBSCBS": "6.70"}, "precoEconomico": "122.12", "noPreco": {"DAS": "6.94"}, "porFora": {"IBS": "0.12", "CBS": "11.12"}, "totalNota": "133.36", "lucro": "24.43", "compradorCredito": "13.99", "compradorCusto": "119.37"},
      "2028": {"custoBruto": "97.45", "custoLiquido": "90.75", "creditos": {"IBSCBS": "6.70"}, "precoEconomico": "122.12", "noPreco": {"DAS": "6.94"}, "porFora": {"IBS": "0.12", "CBS": "11.12"}, "totalNota": "133.36", "lucro": "24.43", "compradorCredito": "13.99", "compradorCusto": "119.37"},
      "2029": {"custoBruto": "96.71", "custoLiquido": "88.95", "creditos": {"IBSCBS": "7.76"}, "precoEconomico": "119.33", "noPreco": {"DAS": "6.52"}, "porFora": {"IBS": "2.23", "CBS": "10.50"}, "totalNota": "132.06", "lucro": "23.86", "compradorCredito": "15.15", "compradorCusto": "116.91"},
      "2030": {"custoBruto": "96.27", "custoLiquido": "87.15", "creditos": {"IBSCBS": "9.12"}, "precoEconomico": "116.56", "noPreco": {"DAS": "6.10"}, "porFora": {"IBS": "4.36", "CBS": "10.26"}, "totalNota": "131.18", "lucro": "23.31", "compradorCredito": "16.72", "compradorCusto": "114.46"},
      "2031": {"custoBruto": "95.83", "custoLiquido": "85.35", "creditos": {"IBSCBS": "10.48"}, "precoEconomico": "113.81", "noPreco": {"DAS": "5.70"}, "porFora": {"IBS": "6.38", "CBS": "10.02"}, "totalNota": "130.21", "lucro": "22.76", "compradorCredito": "18.20", "compradorCusto": "112.01"},
      "2032": {"custoBruto": "95.39", "custoLiquido": "83.55", "creditos": {"IBSCBS": "11.84"}, "precoEconomico": "111.08", "noPreco": {"DAS": "5.31"}, "porFora": {"IBS": "8.31", "CBS": "9.77"}, "totalNota": "129.16", "lucro": "22.22", "compradorCredito": "19.58", "compradorCusto": "109.58"},
      "2033": {"custoBruto": "92.76", "custoLiquido": "72.75", "creditos": {"IBSCBS": "20.01"}, "precoEconomico": "95.01", "noPreco": {"DAS": "3.26"}, "porFora": {"IBS": "17.77", "CBS": "8.36"}, "totalNota": "121.14", "lucro": "19.00", "compradorCredito": "26.13", "compradorCusto": "95.01"},
    },
  },
  "fracoes-real": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "890.07", "creditos": {"ICMS": "72.00", "PIS": "6.77", "COFINS": "31.16"}, "precoEconomico": "1635.71", "noPreco": {"ICMS": "294.43", "PISCOFINS": "124.07"}, "porFora": {}, "totalNota": "1635.71", "lucro": "327.14", "compradorCredito": "294.43", "compradorCusto": "1341.28"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "890.07", "creditos": {"ICMS": "72.00", "PIS": "6.77", "COFINS": "31.16"}, "precoEconomico": "1635.71", "noPreco": {"ICMS": "294.43", "PISCOFINS": "124.07"}, "porFora": {}, "totalNota": "1635.71", "lucro": "327.14", "compradorCredito": "294.43", "compradorCusto": "1341.28"},
      "2027": {"custoBruto": "974.50", "custoLiquido": "862.30", "creditos": {"IBSCBS": "40.20", "ICMS": "72.00"}, "precoEconomico": "1390.81", "noPreco": {"ICMS": "250.35"}, "porFora": {"IBS": "1.14", "CBS": "103.90"}, "totalNota": "1495.85", "lucro": "278.16", "compradorCredito": "355.39", "compradorCusto": "1140.46"},
      "2028": {"custoBruto": "974.50", "custoLiquido": "862.30", "creditos": {"IBSCBS": "40.20", "ICMS": "72.00"}, "precoEconomico": "1390.81", "noPreco": {"ICMS": "250.35"}, "porFora": {"IBS": "1.14", "CBS": "103.90"}, "totalNota": "1495.85", "lucro": "278.16", "compradorCredito": "355.39", "compradorCusto": "1140.46"},
      "2029": {"custoBruto": "967.12", "custoLiquido": "855.75", "creditos": {"IBSCBS": "46.57", "ICMS": "64.80"}, "precoEconomico": "1341.30", "noPreco": {"ICMS": "217.29"}, "porFora": {"IBS": "21.02", "CBS": "98.91"}, "totalNota": "1461.23", "lucro": "268.26", "compradorCredito": "337.22", "compradorCusto": "1124.01"},
      "2030": {"custoBruto": "962.73", "custoLiquido": "850.39", "creditos": {"IBSCBS": "54.74", "ICMS": "57.60"}, "precoEconomico": "1296.33", "noPreco": {"ICMS": "186.67"}, "porFora": {"IBS": "41.50", "CBS": "97.65"}, "totalNota": "1435.48", "lucro": "259.27", "compradorCredito": "325.82", "compradorCusto": "1109.66"},
      "2031": {"custoBruto": "958.33", "custoLiquido": "845.03", "creditos": {"IBSCBS": "62.90", "ICMS": "50.40"}, "precoEconomico": "1253.75", "noPreco": {"ICMS": "157.97"}, "porFora": {"IBS": "61.47", "CBS": "96.43"}, "totalNota": "1411.65", "lucro": "250.75", "compradorCredito": "315.87", "compradorCusto": "1095.78"},
      "2032": {"custoBruto": "953.94", "custoLiquido": "839.68", "creditos": {"IBSCBS": "71.06", "ICMS": "43.20"}, "precoEconomico": "1213.41", "noPreco": {"ICMS": "131.05"}, "porFora": {"IBS": "80.96", "CBS": "95.25"}, "totalNota": "1389.62", "lucro": "242.68", "compradorCredito": "307.26", "compradorCusto": "1082.36"},
      "2033": {"custoBruto": "927.56", "custoLiquido": "807.52", "creditos": {"IBSCBS": "120.04"}, "precoEconomico": "1009.40", "noPreco": {}, "porFora": {"IBS": "188.76", "CBS": "88.83"}, "totalNota": "1286.99", "lucro": "201.88", "compradorCredito": "277.59", "compradorCusto": "1009.40"},
    },
  },
  "calc5-energia-sim": {
    colunas: {
      "hoje": {"custoBruto": "150.00", "custoLiquido": "111.62", "creditos": {"ICMS": "27.00", "PIS": "2.03", "COFINS": "9.35"}, "precoEconomico": "205.13", "noPreco": {"ICMS": "36.92", "PISCOFINS": "15.56"}, "porFora": {}, "totalNota": "205.13", "lucro": "41.03", "compradorCredito": "36.92", "compradorCusto": "168.21"},
      "2026": {"custoBruto": "150.00", "custoLiquido": "111.62", "creditos": {"ICMS": "27.00", "PIS": "2.03", "COFINS": "9.35"}, "precoEconomico": "205.13", "noPreco": {"ICMS": "36.92", "PISCOFINS": "15.56"}, "porFora": {}, "totalNota": "205.13", "lucro": "41.03", "compradorCredito": "36.92", "compradorCusto": "168.21"},
      "2027": {"custoBruto": "147.07", "custoLiquido": "109.94", "creditos": {"IBSCBS": "10.13", "ICMS": "27.00"}, "precoEconomico": "177.32", "noPreco": {"ICMS": "31.92"}, "porFora": {"IBS": "0.15", "CBS": "13.25"}, "totalNota": "190.72", "lucro": "35.46", "compradorCredito": "45.32", "compradorCusto": "145.40"},
      "2028": {"custoBruto": "147.07", "custoLiquido": "109.94", "creditos": {"IBSCBS": "10.13", "ICMS": "27.00"}, "precoEconomico": "177.32", "noPreco": {"ICMS": "31.92"}, "porFora": {"IBS": "0.15", "CBS": "13.25"}, "totalNota": "190.72", "lucro": "35.46", "compradorCredito": "45.32", "compradorCusto": "145.40"},
      "2029": {"custoBruto": "145.97", "custoLiquido": "109.94", "creditos": {"IBSCBS": "11.73", "ICMS": "24.30"}, "precoEconomico": "172.32", "noPreco": {"ICMS": "27.92"}, "porFora": {"IBS": "2.70", "CBS": "12.71"}, "totalNota": "187.73", "lucro": "34.46", "compradorCredito": "43.33", "compradorCusto": "144.40"},
      "2030": {"custoBruto": "145.32", "custoLiquido": "109.94", "creditos": {"IBSCBS": "13.78", "ICMS": "21.60"}, "precoEconomico": "167.59", "noPreco": {"ICMS": "24.13"}, "porFora": {"IBS": "5.37", "CBS": "12.62"}, "totalNota": "185.58", "lucro": "33.52", "compradorCredito": "42.12", "compradorCusto": "143.46"},
      "2031": {"custoBruto": "144.68", "custoLiquido": "109.94", "creditos": {"IBSCBS": "15.84", "ICMS": "18.90"}, "precoEconomico": "163.12", "noPreco": {"ICMS": "20.55"}, "porFora": {"IBS": "8.00", "CBS": "12.55"}, "totalNota": "183.67", "lucro": "32.63", "compradorCredito": "41.10", "compradorCusto": "142.57"},
      "2032": {"custoBruto": "144.03", "custoLiquido": "109.94", "creditos": {"IBSCBS": "17.89", "ICMS": "16.20"}, "precoEconomico": "158.87", "noPreco": {"ICMS": "17.16"}, "porFora": {"IBS": "10.60", "CBS": "12.47"}, "totalNota": "181.94", "lucro": "31.77", "compradorCredito": "40.23", "compradorCusto": "141.71"},
      "2033": {"custoBruto": "140.18", "custoLiquido": "109.94", "creditos": {"IBSCBS": "30.24"}, "precoEconomico": "137.43", "noPreco": {}, "porFora": {"IBS": "25.70", "CBS": "12.09"}, "totalNota": "175.22", "lucro": "27.49", "compradorCredito": "37.79", "compradorCusto": "137.43"},
    },
  },
  "calc5-energia-so-pc": {
    colunas: {
      "hoje": {"custoBruto": "150.00", "custoLiquido": "120.62", "creditos": {"ICMS": "18.00", "PIS": "2.03", "COFINS": "9.35"}, "precoEconomico": "221.67", "noPreco": {"ICMS": "39.90", "PISCOFINS": "16.81"}, "porFora": {}, "totalNota": "221.67", "lucro": "44.34", "compradorCredito": "39.90", "compradorCusto": "181.77"},
      "2026": {"custoBruto": "150.00", "custoLiquido": "120.62", "creditos": {"ICMS": "18.00", "PIS": "2.03", "COFINS": "9.35"}, "precoEconomico": "221.67", "noPreco": {"ICMS": "39.90", "PISCOFINS": "16.81"}, "porFora": {}, "totalNota": "221.67", "lucro": "44.34", "compradorCredito": "39.90", "compradorCusto": "181.77"},
      "2027": {"custoBruto": "147.07", "custoLiquido": "118.94", "creditos": {"IBSCBS": "10.13", "ICMS": "18.00"}, "precoEconomico": "191.84", "noPreco": {"ICMS": "34.53"}, "porFora": {"IBS": "0.16", "CBS": "14.33"}, "totalNota": "206.33", "lucro": "38.37", "compradorCredito": "49.02", "compradorCusto": "157.31"},
      "2028": {"custoBruto": "147.07", "custoLiquido": "118.94", "creditos": {"IBSCBS": "10.13", "ICMS": "18.00"}, "precoEconomico": "191.84", "noPreco": {"ICMS": "34.53"}, "porFora": {"IBS": "0.16", "CBS": "14.33"}, "totalNota": "206.33", "lucro": "38.37", "compradorCredito": "49.02", "compradorCusto": "157.31"},
      "2029": {"custoBruto": "145.97", "custoLiquido": "118.04", "creditos": {"IBSCBS": "11.73", "ICMS": "16.20"}, "precoEconomico": "185.02", "noPreco": {"ICMS": "29.97"}, "porFora": {"IBS": "2.90", "CBS": "13.64"}, "totalNota": "201.56", "lucro": "37.01", "compradorCredito": "46.51", "compradorCusto": "155.05"},
      "2030": {"custoBruto": "145.32", "custoLiquido": "117.14", "creditos": {"IBSCBS": "13.78", "ICMS": "14.40"}, "precoEconomico": "178.57", "noPreco": {"ICMS": "25.71"}, "porFora": {"IBS": "5.72", "CBS": "13.45"}, "totalNota": "197.74", "lucro": "35.72", "compradorCredito": "44.88", "compradorCusto": "152.86"},
      "2031": {"custoBruto": "144.68", "custoLiquido": "116.24", "creditos": {"IBSCBS": "15.84", "ICMS": "12.60"}, "precoEconomico": "172.46", "noPreco": {"ICMS": "21.73"}, "porFora": {"IBS": "8.46", "CBS": "13.26"}, "totalNota": "194.18", "lucro": "34.49", "compradorCredito": "43.45", "compradorCusto": "150.73"},
      "2032": {"custoBruto": "144.03", "custoLiquido": "115.34", "creditos": {"IBSCBS": "17.89", "ICMS": "10.80"}, "precoEconomico": "166.68", "noPreco": {"ICMS": "18.00"}, "porFora": {"IBS": "11.12", "CBS": "13.08"}, "totalNota": "190.88", "lucro": "33.34", "compradorCredito": "42.20", "compradorCusto": "148.68"},
      "2033": {"custoBruto": "140.18", "custoLiquido": "109.94", "creditos": {"IBSCBS": "30.24"}, "precoEconomico": "137.43", "noPreco": {}, "porFora": {"IBS": "25.70", "CBS": "12.09"}, "totalNota": "175.22", "lucro": "27.49", "compradorCredito": "37.79", "compradorCusto": "137.43"},
    },
  },
  "rateio-ibscbs": {
    colunas: {
      "hoje": {"custoBruto": "300.00", "custoLiquido": "274.42", "creditos": {"ICMS": "18.00", "PIS": "1.35", "COFINS": "6.23"}, "precoEconomico": "504.31", "noPreco": {"ICMS": "90.78", "PISCOFINS": "38.25"}, "porFora": {}, "totalNota": "504.31", "lucro": "100.86", "compradorCredito": "90.78", "compradorCusto": "413.53"},
      "2026": {"custoBruto": "300.00", "custoLiquido": "274.42", "creditos": {"ICMS": "18.00", "PIS": "1.35", "COFINS": "6.23"}, "precoEconomico": "504.31", "noPreco": {"ICMS": "90.78", "PISCOFINS": "38.25"}, "porFora": {}, "totalNota": "504.31", "lucro": "100.86", "compradorCredito": "90.78", "compradorCusto": "413.53"},
      "2027": {"custoBruto": "315.87", "custoLiquido": "272.75", "creditos": {"IBSCBS": "25.12", "ICMS": "18.00"}, "precoEconomico": "439.92", "noPreco": {"ICMS": "79.19"}, "porFora": {"IBS": "0.36", "CBS": "32.86"}, "totalNota": "473.14", "lucro": "87.98", "compradorCredito": "112.41", "compradorCusto": "360.73"},
      "2028": {"custoBruto": "315.87", "custoLiquido": "272.75", "creditos": {"IBSCBS": "25.12", "ICMS": "18.00"}, "precoEconomico": "439.92", "noPreco": {"ICMS": "79.19"}, "porFora": {"IBS": "0.36", "CBS": "32.86"}, "totalNota": "473.14", "lucro": "87.98", "compradorCredito": "112.41", "compradorCusto": "360.73"},
      "2029": {"custoBruto": "318.05", "custoLiquido": "272.75", "creditos": {"IBSCBS": "29.10", "ICMS": "16.20"}, "precoEconomico": "427.51", "noPreco": {"ICMS": "69.26"}, "porFora": {"IBS": "6.70", "CBS": "31.53"}, "totalNota": "465.74", "lucro": "85.50", "compradorCredito": "107.49", "compradorCusto": "358.25"},
      "2030": {"custoBruto": "321.35", "custoLiquido": "272.75", "creditos": {"IBSCBS": "34.20", "ICMS": "14.40"}, "precoEconomico": "415.78", "noPreco": {"ICMS": "59.87"}, "porFora": {"IBS": "13.31", "CBS": "31.32"}, "totalNota": "460.41", "lucro": "83.16", "compradorCredito": "104.50", "compradorCusto": "355.91"},
      "2031": {"custoBruto": "324.65", "custoLiquido": "272.75", "creditos": {"IBSCBS": "39.30", "ICMS": "12.60"}, "precoEconomico": "404.67", "noPreco": {"ICMS": "50.99"}, "porFora": {"IBS": "19.84", "CBS": "31.12"}, "totalNota": "455.63", "lucro": "80.93", "compradorCredito": "101.95", "compradorCusto": "353.68"},
      "2032": {"custoBruto": "327.95", "custoLiquido": "272.75", "creditos": {"IBSCBS": "44.40", "ICMS": "10.80"}, "precoEconomico": "394.15", "noPreco": {"ICMS": "42.57"}, "porFora": {"IBS": "26.30", "CBS": "30.94"}, "totalNota": "451.39", "lucro": "78.83", "compradorCredito": "99.81", "compradorCusto": "351.58"},
      "2033": {"custoBruto": "347.76", "custoLiquido": "272.75", "creditos": {"IBSCBS": "75.01"}, "precoEconomico": "340.94", "noPreco": {}, "porFora": {"IBS": "63.76", "CBS": "30.00"}, "totalNota": "434.70", "lucro": "68.19", "compradorCredito": "93.76", "compradorCusto": "340.94"},
    },
  },
  "mao-de-obra-sim": {
    colunas: {
      "hoje": {"custoBruto": "400.00", "custoLiquido": "374.42", "creditos": {"ICMS": "18.00", "PIS": "1.35", "COFINS": "6.23"}, "precoEconomico": "688.08", "noPreco": {"ICMS": "123.85", "PISCOFINS": "52.19"}, "porFora": {}, "totalNota": "688.08", "lucro": "137.62", "compradorCredito": "123.85", "compradorCusto": "564.23"},
      "2026": {"custoBruto": "400.00", "custoLiquido": "374.42", "creditos": {"ICMS": "18.00", "PIS": "1.35", "COFINS": "6.23"}, "precoEconomico": "688.08", "noPreco": {"ICMS": "123.85", "PISCOFINS": "52.19"}, "porFora": {}, "totalNota": "688.08", "lucro": "137.62", "compradorCredito": "123.85", "compradorCusto": "564.23"},
      "2027": {"custoBruto": "397.45", "custoLiquido": "372.75", "creditos": {"IBSCBS": "6.70", "ICMS": "18.00"}, "precoEconomico": "601.21", "noPreco": {"ICMS": "108.22"}, "porFora": {"IBS": "0.49", "CBS": "44.91"}, "totalNota": "646.61", "lucro": "120.24", "compradorCredito": "153.62", "compradorCusto": "492.99"},
      "2028": {"custoBruto": "397.45", "custoLiquido": "372.75", "creditos": {"IBSCBS": "6.70", "ICMS": "18.00"}, "precoEconomico": "601.21", "noPreco": {"ICMS": "108.22"}, "porFora": {"IBS": "0.49", "CBS": "44.91"}, "totalNota": "646.61", "lucro": "120.24", "compradorCredito": "153.62", "compradorCusto": "492.99"},
      "2029": {"custoBruto": "396.71", "custoLiquido": "372.75", "creditos": {"IBSCBS": "7.76", "ICMS": "16.20"}, "precoEconomico": "584.25", "noPreco": {"ICMS": "94.65"}, "porFora": {"IBS": "9.16", "CBS": "43.08"}, "totalNota": "636.49", "lucro": "116.85", "compradorCredito": "146.89", "compradorCusto": "489.60"},
      "2030": {"custoBruto": "396.27", "custoLiquido": "372.75", "creditos": {"IBSCBS": "9.12", "ICMS": "14.40"}, "precoEconomico": "568.22", "noPreco": {"ICMS": "81.82"}, "porFora": {"IBS": "18.19", "CBS": "42.80"}, "totalNota": "629.21", "lucro": "113.65", "compradorCredito": "142.81", "compradorCusto": "486.40"},
      "2031": {"custoBruto": "395.83", "custoLiquido": "372.75", "creditos": {"IBSCBS": "10.48", "ICMS": "12.60"}, "precoEconomico": "553.04", "noPreco": {"ICMS": "69.68"}, "porFora": {"IBS": "27.12", "CBS": "42.54"}, "totalNota": "622.70", "lucro": "110.61", "compradorCredito": "139.34", "compradorCusto": "483.36"},
      "2032": {"custoBruto": "395.39", "custoLiquido": "372.75", "creditos": {"IBSCBS": "11.84", "ICMS": "10.80"}, "precoEconomico": "538.66", "noPreco": {"ICMS": "58.17"}, "porFora": {"IBS": "35.94", "CBS": "42.28"}, "totalNota": "616.88", "lucro": "107.74", "compradorCredito": "136.39", "compradorCusto": "480.49"},
      "2033": {"custoBruto": "392.76", "custoLiquido": "372.75", "creditos": {"IBSCBS": "20.01"}, "precoEconomico": "465.94", "noPreco": {}, "porFora": {"IBS": "87.13", "CBS": "41.00"}, "totalNota": "594.07", "lucro": "93.19", "compradorCredito": "128.13", "compradorCusto": "465.94"},
    },
  },
  "mono-sim-real": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "744.15", "creditos": {"ICMS": "180.00", "PIS": "13.53", "COFINS": "62.32"}, "precoEconomico": "1200.24", "noPreco": {"ICMS": "216.04", "PISCOFINS": "0.00"}, "porFora": {}, "totalNota": "1200.24", "lucro": "240.05", "compradorCredito": "216.04", "compradorCusto": "984.20"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "744.15", "creditos": {"ICMS": "180.00", "PIS": "13.53", "COFINS": "62.32"}, "precoEconomico": "1200.24", "noPreco": {"ICMS": "216.04", "PISCOFINS": "0.00"}, "porFora": {}, "totalNota": "1200.24", "lucro": "240.05", "compradorCredito": "216.04", "compradorCusto": "984.20"},
      "2027": {"custoBruto": "1075.52", "custoLiquido": "820.00", "creditos": {"IBSCBS": "75.52", "ICMS": "180.00"}, "precoEconomico": "1322.58", "noPreco": {"ICMS": "238.06"}, "porFora": {"IBS": "1.08", "CBS": "98.80"}, "totalNota": "1422.46", "lucro": "264.52", "compradorCredito": "337.94", "compradorCusto": "1084.52"},
      "2028": {"custoBruto": "1075.52", "custoLiquido": "820.00", "creditos": {"IBSCBS": "75.52", "ICMS": "180.00"}, "precoEconomico": "1322.58", "noPreco": {"ICMS": "238.06"}, "porFora": {"IBS": "1.08", "CBS": "98.80"}, "totalNota": "1422.46", "lucro": "264.52", "compradorCredito": "337.94", "compradorCusto": "1084.52"},
      "2029": {"custoBruto": "1069.49", "custoLiquido": "820.00", "creditos": {"IBSCBS": "87.49", "ICMS": "162.00"}, "precoEconomico": "1285.27", "noPreco": {"ICMS": "208.21"}, "porFora": {"IBS": "20.14", "CBS": "94.78"}, "totalNota": "1400.19", "lucro": "257.06", "compradorCredito": "323.13", "compradorCusto": "1077.06"},
      "2030": {"custoBruto": "1066.83", "custoLiquido": "820.00", "creditos": {"IBSCBS": "102.83", "ICMS": "144.00"}, "precoEconomico": "1250.00", "noPreco": {"ICMS": "180.00"}, "porFora": {"IBS": "40.02", "CBS": "94.16"}, "totalNota": "1384.18", "lucro": "250.00", "compradorCredito": "314.18", "compradorCusto": "1070.00"},
      "2031": {"custoBruto": "1064.16", "custoLiquido": "820.00", "creditos": {"IBSCBS": "118.16", "ICMS": "126.00"}, "precoEconomico": "1216.62", "noPreco": {"ICMS": "153.29"}, "porFora": {"IBS": "59.65", "CBS": "93.57"}, "totalNota": "1369.84", "lucro": "243.33", "compradorCredito": "306.51", "compradorCusto": "1063.33"},
      "2032": {"custoBruto": "1061.50", "custoLiquido": "820.00", "creditos": {"IBSCBS": "133.50", "ICMS": "108.00"}, "precoEconomico": "1184.97", "noPreco": {"ICMS": "127.98"}, "porFora": {"IBS": "79.06", "CBS": "93.02"}, "totalNota": "1357.05", "lucro": "236.99", "compradorCredito": "300.06", "compradorCusto": "1056.99"},
      "2033": {"custoBruto": "1045.50", "custoLiquido": "820.00", "creditos": {"IBSCBS": "225.50"}, "precoEconomico": "1025.00", "noPreco": {}, "porFora": {"IBS": "191.68", "CBS": "90.20"}, "totalNota": "1306.88", "lucro": "205.00", "compradorCredito": "281.88", "compradorCusto": "1025.00"},
    },
  },
  "presumido-frac-pc": {
    colunas: {
      "hoje": {"custoBruto": "100.00", "custoLiquido": "82.00", "creditos": {"ICMS": "18.00"}, "precoEconomico": "138.97", "noPreco": {"ICMS": "25.01", "PISCOFINS": "4.16"}, "porFora": {}, "totalNota": "138.97", "lucro": "27.80", "compradorCredito": "25.01", "compradorCusto": "113.96"},
      "2026": {"custoBruto": "100.00", "custoLiquido": "82.00", "creditos": {"ICMS": "18.00"}, "precoEconomico": "138.97", "noPreco": {"ICMS": "25.01", "PISCOFINS": "4.16"}, "porFora": {}, "totalNota": "138.97", "lucro": "27.80", "compradorCredito": "25.01", "compradorCusto": "113.96"},
      "2027": {"custoBruto": "97.45", "custoLiquido": "72.75", "creditos": {"IBSCBS": "6.70", "ICMS": "18.00"}, "precoEconomico": "117.34", "noPreco": {"ICMS": "21.12"}, "porFora": {"IBS": "0.10", "CBS": "8.77"}, "totalNota": "126.21", "lucro": "23.47", "compradorCredito": "29.99", "compradorCusto": "96.22"},
      "2028": {"custoBruto": "97.45", "custoLiquido": "72.75", "creditos": {"IBSCBS": "6.70", "ICMS": "18.00"}, "precoEconomico": "117.34", "noPreco": {"ICMS": "21.12"}, "porFora": {"IBS": "0.10", "CBS": "8.77"}, "totalNota": "126.21", "lucro": "23.47", "compradorCredito": "29.99", "compradorCusto": "96.22"},
      "2029": {"custoBruto": "96.71", "custoLiquido": "72.75", "creditos": {"IBSCBS": "7.76", "ICMS": "16.20"}, "precoEconomico": "114.03", "noPreco": {"ICMS": "18.47"}, "porFora": {"IBS": "1.79", "CBS": "8.41"}, "totalNota": "124.23", "lucro": "22.81", "compradorCredito": "28.67", "compradorCusto": "95.56"},
      "2030": {"custoBruto": "96.27", "custoLiquido": "72.75", "creditos": {"IBSCBS": "9.12", "ICMS": "14.40"}, "precoEconomico": "110.90", "noPreco": {"ICMS": "15.97"}, "porFora": {"IBS": "3.55", "CBS": "8.35"}, "totalNota": "122.80", "lucro": "22.18", "compradorCredito": "27.87", "compradorCusto": "94.93"},
      "2031": {"custoBruto": "95.83", "custoLiquido": "72.75", "creditos": {"IBSCBS": "10.48", "ICMS": "12.60"}, "precoEconomico": "107.94", "noPreco": {"ICMS": "13.60"}, "porFora": {"IBS": "5.29", "CBS": "8.30"}, "totalNota": "121.53", "lucro": "21.59", "compradorCredito": "27.19", "compradorCusto": "94.34"},
      "2032": {"custoBruto": "95.39", "custoLiquido": "72.75", "creditos": {"IBSCBS": "11.84", "ICMS": "10.80"}, "precoEconomico": "105.13", "noPreco": {"ICMS": "11.35"}, "porFora": {"IBS": "7.01", "CBS": "8.25"}, "totalNota": "120.39", "lucro": "21.03", "compradorCredito": "26.61", "compradorCusto": "93.78"},
      "2033": {"custoBruto": "92.76", "custoLiquido": "72.75", "creditos": {"IBSCBS": "20.01"}, "precoEconomico": "90.94", "noPreco": {}, "porFora": {"IBS": "17.01", "CBS": "8.00"}, "totalNota": "115.95", "lucro": "18.19", "compradorCredito": "25.01", "compradorCusto": "90.94"},
    },
  },
  "reducao-60": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "843.97", "creditos": {"ICMS": "70.00", "PIS": "15.35", "COFINS": "70.68"}, "precoEconomico": "1550.99", "noPreco": {"ICMS": "279.18", "PISCOFINS": "117.64"}, "porFora": {}, "totalNota": "1550.99", "lucro": "310.20", "compradorCredito": "279.18", "compradorCusto": "1271.81"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "843.97", "creditos": {"ICMS": "70.00", "PIS": "15.35", "COFINS": "70.68"}, "precoEconomico": "1550.99", "noPreco": {"ICMS": "279.18", "PISCOFINS": "117.64"}, "porFora": {}, "totalNota": "1550.99", "lucro": "310.20", "compradorCredito": "279.18", "compradorCusto": "1271.81"},
      "2027": {"custoBruto": "938.35", "custoLiquido": "837.50", "creditos": {"IBSCBS": "30.85", "ICMS": "70.00"}, "precoEconomico": "1350.81", "noPreco": {"ICMS": "243.15"}, "porFora": {"IBS": "1.11", "CBS": "100.91"}, "totalNota": "1452.83", "lucro": "270.16", "compradorCredito": "345.17", "compradorCusto": "1107.66"},
      "2028": {"custoBruto": "938.35", "custoLiquido": "837.50", "creditos": {"IBSCBS": "30.85", "ICMS": "70.00"}, "precoEconomico": "1350.81", "noPreco": {"ICMS": "243.15"}, "porFora": {"IBS": "1.11", "CBS": "100.91"}, "totalNota": "1452.83", "lucro": "270.16", "compradorCredito": "345.17", "compradorCusto": "1107.66"},
      "2029": {"custoBruto": "936.24", "custoLiquido": "837.50", "creditos": {"IBSCBS": "35.74", "ICMS": "63.00"}, "precoEconomico": "1312.70", "noPreco": {"ICMS": "212.66"}, "porFora": {"IBS": "20.57", "CBS": "96.80"}, "totalNota": "1430.07", "lucro": "262.54", "compradorCredito": "330.03", "compradorCusto": "1100.04"},
      "2030": {"custoBruto": "935.51", "custoLiquido": "837.50", "creditos": {"IBSCBS": "42.01", "ICMS": "56.00"}, "precoEconomico": "1276.68", "noPreco": {"ICMS": "183.84"}, "porFora": {"IBS": "40.87", "CBS": "96.17"}, "totalNota": "1413.72", "lucro": "255.34", "compradorCredito": "320.88", "compradorCusto": "1092.84"},
      "2031": {"custoBruto": "934.77", "custoLiquido": "837.50", "creditos": {"IBSCBS": "48.27", "ICMS": "49.00"}, "precoEconomico": "1242.58", "noPreco": {"ICMS": "156.57"}, "porFora": {"IBS": "60.93", "CBS": "95.57"}, "totalNota": "1399.08", "lucro": "248.51", "compradorCredito": "313.07", "compradorCusto": "1086.01"},
      "2032": {"custoBruto": "934.04", "custoLiquido": "837.50", "creditos": {"IBSCBS": "54.54", "ICMS": "42.00"}, "precoEconomico": "1210.26", "noPreco": {"ICMS": "130.71"}, "porFora": {"IBS": "80.75", "CBS": "95.00"}, "totalNota": "1386.01", "lucro": "242.05", "compradorCredito": "306.46", "compradorCusto": "1079.55"},
      "2033": {"custoBruto": "929.63", "custoLiquido": "837.50", "creditos": {"IBSCBS": "92.13"}, "precoEconomico": "1046.88", "noPreco": {}, "porFora": {"IBS": "195.77", "CBS": "92.13"}, "totalNota": "1334.78", "lucro": "209.38", "compradorCredito": "287.90", "compradorCusto": "1046.88"},
    },
  },
  "reducao-zero-aliquota": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "843.97", "creditos": {"ICMS": "70.00", "PIS": "15.35", "COFINS": "70.68"}, "precoEconomico": "1550.99", "noPreco": {"ICMS": "279.18", "PISCOFINS": "117.64"}, "porFora": {}, "totalNota": "1550.99", "lucro": "310.20", "compradorCredito": "279.18", "compradorCusto": "1271.81"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "843.97", "creditos": {"ICMS": "70.00", "PIS": "15.35", "COFINS": "70.68"}, "precoEconomico": "1550.99", "noPreco": {"ICMS": "279.18", "PISCOFINS": "117.64"}, "porFora": {}, "totalNota": "1550.99", "lucro": "310.20", "compradorCredito": "279.18", "compradorCusto": "1271.81"},
      "2027": {"custoBruto": "907.50", "custoLiquido": "837.50", "creditos": {"ICMS": "70.00"}, "precoEconomico": "1350.81", "noPreco": {"ICMS": "243.15"}, "porFora": {"IBS": "1.11", "CBS": "100.91"}, "totalNota": "1452.83", "lucro": "270.16", "compradorCredito": "345.17", "compradorCusto": "1107.66"},
      "2028": {"custoBruto": "907.50", "custoLiquido": "837.50", "creditos": {"ICMS": "70.00"}, "precoEconomico": "1350.81", "noPreco": {"ICMS": "243.15"}, "porFora": {"IBS": "1.11", "CBS": "100.91"}, "totalNota": "1452.83", "lucro": "270.16", "compradorCredito": "345.17", "compradorCusto": "1107.66"},
      "2029": {"custoBruto": "900.50", "custoLiquido": "837.50", "creditos": {"ICMS": "63.00"}, "precoEconomico": "1312.70", "noPreco": {"ICMS": "212.66"}, "porFora": {"IBS": "20.57", "CBS": "96.80"}, "totalNota": "1430.07", "lucro": "262.54", "compradorCredito": "330.03", "compradorCusto": "1100.04"},
      "2030": {"custoBruto": "893.50", "custoLiquido": "837.50", "creditos": {"ICMS": "56.00"}, "precoEconomico": "1276.68", "noPreco": {"ICMS": "183.84"}, "porFora": {"IBS": "40.87", "CBS": "96.17"}, "totalNota": "1413.72", "lucro": "255.34", "compradorCredito": "320.88", "compradorCusto": "1092.84"},
      "2031": {"custoBruto": "886.50", "custoLiquido": "837.50", "creditos": {"ICMS": "49.00"}, "precoEconomico": "1242.58", "noPreco": {"ICMS": "156.57"}, "porFora": {"IBS": "60.93", "CBS": "95.57"}, "totalNota": "1399.08", "lucro": "248.51", "compradorCredito": "313.07", "compradorCusto": "1086.01"},
      "2032": {"custoBruto": "879.50", "custoLiquido": "837.50", "creditos": {"ICMS": "42.00"}, "precoEconomico": "1210.26", "noPreco": {"ICMS": "130.71"}, "porFora": {"IBS": "80.75", "CBS": "95.00"}, "totalNota": "1386.01", "lucro": "242.05", "compradorCredito": "306.46", "compradorCusto": "1079.55"},
      "2033": {"custoBruto": "837.50", "custoLiquido": "837.50", "creditos": {}, "precoEconomico": "1046.88", "noPreco": {}, "porFora": {"IBS": "195.77", "CBS": "92.13"}, "totalNota": "1334.78", "lucro": "209.38", "compradorCredito": "287.90", "compradorCusto": "1046.88"},
    },
  },
  "simples-dentro-sim-reforma": {
    colunas: {
      "hoje": {"custoBruto": "100.00", "custoLiquido": "100.00", "creditos": {}, "precoEconomico": "139.76", "noPreco": {"DAS": "11.81"}, "porFora": {}, "totalNota": "139.76", "lucro": "27.95", "compradorCredito": "3.96", "compradorCusto": "135.80"},
      "2026": {"custoBruto": "100.00", "custoLiquido": "100.00", "creditos": {}, "precoEconomico": "139.76", "noPreco": {"DAS": "11.81"}, "porFora": {}, "totalNota": "139.76", "lucro": "27.95", "compradorCredito": "3.96", "compradorCusto": "135.80"},
      "2027": {"custoBruto": "97.45", "custoLiquido": "97.45", "creditos": {}, "precoEconomico": "136.20", "noPreco": {"DAS": "11.51"}, "porFora": {}, "totalNota": "136.20", "lucro": "27.24", "compradorCredito": "16.40", "compradorCusto": "119.80"},
      "2028": {"custoBruto": "97.45", "custoLiquido": "97.45", "creditos": {}, "precoEconomico": "136.20", "noPreco": {"DAS": "11.51"}, "porFora": {}, "totalNota": "136.20", "lucro": "27.24", "compradorCredito": "16.40", "compradorCusto": "119.80"},
      "2029": {"custoBruto": "96.71", "custoLiquido": "96.71", "creditos": {}, "precoEconomico": "135.16", "noPreco": {"DAS": "11.42"}, "porFora": {}, "totalNota": "135.16", "lucro": "27.03", "compradorCredito": "17.86", "compradorCusto": "117.30"},
      "2030": {"custoBruto": "96.27", "custoLiquido": "96.27", "creditos": {}, "precoEconomico": "134.55", "noPreco": {"DAS": "11.37"}, "porFora": {}, "totalNota": "134.55", "lucro": "26.91", "compradorCredito": "19.92", "compradorCusto": "114.63"},
      "2031": {"custoBruto": "95.83", "custoLiquido": "95.83", "creditos": {}, "precoEconomico": "133.93", "noPreco": {"DAS": "11.32"}, "porFora": {}, "totalNota": "133.93", "lucro": "26.78", "compradorCredito": "21.95", "compradorCusto": "111.98"},
      "2032": {"custoBruto": "95.39", "custoLiquido": "95.39", "creditos": {}, "precoEconomico": "133.32", "noPreco": {"DAS": "11.27"}, "porFora": {}, "totalNota": "133.32", "lucro": "26.66", "compradorCredito": "23.96", "compradorCusto": "109.36"},
      "2033": {"custoBruto": "92.76", "custoLiquido": "92.76", "creditos": {}, "precoEconomico": "129.64", "noPreco": {"DAS": "10.95"}, "porFora": {}, "totalNota": "129.64", "lucro": "25.93", "compradorCredito": "35.65", "compradorCusto": "93.99"},
    },
  },
  "icms-resta-frac": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "908.33", "creditos": {"ICMS": "91.67"}, "precoEconomico": "1539.36", "noPreco": {"ICMS": "277.08", "PISCOFINS": "46.07"}, "porFora": {}, "totalNota": "1539.36", "lucro": "307.88", "compradorCredito": "277.08", "compradorCusto": "1262.28"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "908.33", "creditos": {"ICMS": "91.67"}, "precoEconomico": "1539.36", "noPreco": {"ICMS": "277.08", "PISCOFINS": "46.07"}, "porFora": {}, "totalNota": "1539.36", "lucro": "307.88", "compradorCredito": "277.08", "compradorCusto": "1262.28"},
      "2027": {"custoBruto": "1075.22", "custoLiquido": "908.33", "creditos": {"IBSCBS": "75.22", "ICMS": "91.67"}, "precoEconomico": "1465.05", "noPreco": {"ICMS": "263.71"}, "porFora": {"IBS": "1.20", "CBS": "109.44"}, "totalNota": "1575.69", "lucro": "293.01", "compradorCredito": "374.35", "compradorCusto": "1201.34"},
      "2028": {"custoBruto": "1075.22", "custoLiquido": "908.33", "creditos": {"IBSCBS": "75.22", "ICMS": "91.67"}, "precoEconomico": "1465.05", "noPreco": {"ICMS": "263.71"}, "porFora": {"IBS": "1.20", "CBS": "109.44"}, "totalNota": "1575.69", "lucro": "293.01", "compradorCredito": "374.35", "compradorCusto": "1201.34"},
      "2029": {"custoBruto": "1068.81", "custoLiquido": "899.17", "creditos": {"IBSCBS": "87.14", "ICMS": "82.50"}, "precoEconomico": "1409.36", "noPreco": {"ICMS": "228.32"}, "porFora": {"IBS": "22.09", "CBS": "103.93"}, "totalNota": "1535.38", "lucro": "281.87", "compradorCredito": "354.34", "compradorCusto": "1181.04"},
      "2030": {"custoBruto": "1065.74", "custoLiquido": "890.00", "creditos": {"IBSCBS": "102.41", "ICMS": "73.33"}, "precoEconomico": "1356.71", "noPreco": {"ICMS": "195.37"}, "porFora": {"IBS": "43.43", "CBS": "102.20"}, "totalNota": "1502.34", "lucro": "271.34", "compradorCredito": "341.00", "compradorCusto": "1161.34"},
      "2031": {"custoBruto": "1062.68", "custoLiquido": "880.83", "creditos": {"IBSCBS": "117.68", "ICMS": "64.17"}, "precoEconomico": "1306.87", "noPreco": {"ICMS": "164.67"}, "porFora": {"IBS": "64.08", "CBS": "100.51"}, "totalNota": "1471.46", "lucro": "261.37", "compradorCredito": "329.26", "compradorCusto": "1142.20"},
      "2032": {"custoBruto": "1059.62", "custoLiquido": "871.67", "creditos": {"IBSCBS": "132.95", "ICMS": "55.00"}, "precoEconomico": "1259.64", "noPreco": {"ICMS": "136.04"}, "porFora": {"IBS": "84.05", "CBS": "98.88"}, "totalNota": "1442.57", "lucro": "251.93", "compradorCredito": "318.97", "compradorCusto": "1123.60"},
      "2033": {"custoBruto": "1041.25", "custoLiquido": "816.67", "creditos": {"IBSCBS": "224.58"}, "precoEconomico": "1020.84", "noPreco": {}, "porFora": {"IBS": "190.90", "CBS": "89.83"}, "totalNota": "1301.57", "lucro": "204.17", "compradorCredito": "280.73", "compradorCusto": "1020.84"},
    },
  },
  "comp1-auto": {
    colunas: {
      "hoje": {"custoBruto": "1500.00", "custoLiquido": "1197.90", "creditos": {"ICMS": "180.00", "PIS": "21.78", "COFINS": "100.32"}, "precoEconomico": "2201.42", "noPreco": {"ICMS": "396.25", "PISCOFINS": "166.98"}, "porFora": {}, "totalNota": "2201.42", "lucro": "440.29", "compradorCredito": "396.25", "compradorCusto": "1805.17"},
      "2026": {"custoBruto": "1500.00", "custoLiquido": "1197.90", "creditos": {"ICMS": "180.00", "PIS": "21.78", "COFINS": "100.32"}, "precoEconomico": "2201.42", "noPreco": {"ICMS": "396.25", "PISCOFINS": "166.98"}, "porFora": {}, "totalNota": "2201.42", "lucro": "440.29", "compradorCredito": "396.25", "compradorCusto": "1805.17"},
      "2027": {"custoBruto": "1520.55", "custoLiquido": "1273.55", "creditos": {"IBSCBS": "67.00", "ICMS": "180.00"}, "precoEconomico": "2054.11", "noPreco": {"ICMS": "369.74"}, "porFora": {"IBS": "1.68", "CBS": "153.45"}, "totalNota": "2209.24", "lucro": "410.82", "compradorCredito": "524.87", "compradorCusto": "1684.37"},
      "2028": {"custoBruto": "1520.55", "custoLiquido": "1273.55", "creditos": {"IBSCBS": "67.00", "ICMS": "180.00"}, "precoEconomico": "2054.11", "noPreco": {"ICMS": "369.74"}, "porFora": {"IBS": "1.68", "CBS": "153.45"}, "totalNota": "2209.24", "lucro": "410.82", "compradorCredito": "524.87", "compradorCusto": "1684.37"},
      "2029": {"custoBruto": "1520.47", "custoLiquido": "1280.85", "creditos": {"IBSCBS": "77.62", "ICMS": "162.00"}, "precoEconomico": "2007.60", "noPreco": {"ICMS": "325.23"}, "porFora": {"IBS": "31.46", "CBS": "148.05"}, "totalNota": "2187.11", "lucro": "401.52", "compradorCredito": "504.74", "compradorCusto": "1682.37"},
      "2030": {"custoBruto": "1525.43", "custoLiquido": "1290.20", "creditos": {"IBSCBS": "91.23", "ICMS": "144.00"}, "precoEconomico": "1966.77", "noPreco": {"ICMS": "283.21"}, "porFora": {"IBS": "62.96", "CBS": "148.15"}, "totalNota": "2177.88", "lucro": "393.36", "compradorCredito": "494.32", "compradorCusto": "1683.56"},
      "2031": {"custoBruto": "1530.38", "custoLiquido": "1299.55", "creditos": {"IBSCBS": "104.83", "ICMS": "126.00"}, "precoEconomico": "1928.12", "noPreco": {"ICMS": "242.94"}, "porFora": {"IBS": "94.54", "CBS": "148.30"}, "totalNota": "2170.96", "lucro": "385.63", "compradorCredito": "485.78", "compradorCusto": "1685.18"},
      "2032": {"custoBruto": "1535.34", "custoLiquido": "1308.90", "creditos": {"IBSCBS": "118.44", "ICMS": "108.00"}, "precoEconomico": "1891.47", "noPreco": {"ICMS": "204.28"}, "porFora": {"IBS": "126.20", "CBS": "148.47"}, "totalNota": "2166.14", "lucro": "378.29", "compradorCredito": "478.95", "compradorCusto": "1687.19"},
      "2033": {"custoBruto": "1565.06", "custoLiquido": "1365.00", "creditos": {"IBSCBS": "200.06"}, "precoEconomico": "1706.25", "noPreco": {}, "porFora": {"IBS": "319.07", "CBS": "150.15"}, "totalNota": "2175.47", "lucro": "341.25", "compradorCredito": "469.22", "compradorCusto": "1706.25"},
    },
  },
  "comp1-categoria": {
    colunas: {
      "hoje": {"custoBruto": "1500.00", "custoLiquido": "1244.15", "creditos": {"ICMS": "180.00", "PIS": "13.53", "COFINS": "62.32"}, "precoEconomico": "2286.41", "noPreco": {"ICMS": "411.55", "PISCOFINS": "173.42"}, "porFora": {}, "totalNota": "2286.41", "lucro": "457.29", "compradorCredito": "411.55", "compradorCusto": "1874.86"},
      "2026": {"custoBruto": "1500.00", "custoLiquido": "1244.15", "creditos": {"ICMS": "180.00", "PIS": "13.53", "COFINS": "62.32"}, "precoEconomico": "2286.41", "noPreco": {"ICMS": "411.55", "PISCOFINS": "173.42"}, "porFora": {}, "totalNota": "2286.41", "lucro": "457.29", "compradorCredito": "411.55", "compradorCusto": "1874.86"},
      "2027": {"custoBruto": "1520.55", "custoLiquido": "1273.55", "creditos": {"IBSCBS": "67.00", "ICMS": "180.00"}, "precoEconomico": "2054.11", "noPreco": {"ICMS": "369.74"}, "porFora": {"IBS": "1.68", "CBS": "153.45"}, "totalNota": "2209.24", "lucro": "410.82", "compradorCredito": "524.87", "compradorCusto": "1684.37"},
      "2028": {"custoBruto": "1520.55", "custoLiquido": "1273.55", "creditos": {"IBSCBS": "67.00", "ICMS": "180.00"}, "precoEconomico": "2054.11", "noPreco": {"ICMS": "369.74"}, "porFora": {"IBS": "1.68", "CBS": "153.45"}, "totalNota": "2209.24", "lucro": "410.82", "compradorCredito": "524.87", "compradorCusto": "1684.37"},
      "2029": {"custoBruto": "1520.47", "custoLiquido": "1280.85", "creditos": {"IBSCBS": "77.62", "ICMS": "162.00"}, "precoEconomico": "2007.60", "noPreco": {"ICMS": "325.23"}, "porFora": {"IBS": "31.46", "CBS": "148.05"}, "totalNota": "2187.11", "lucro": "401.52", "compradorCredito": "504.74", "compradorCusto": "1682.37"},
      "2030": {"custoBruto": "1525.43", "custoLiquido": "1290.20", "creditos": {"IBSCBS": "91.23", "ICMS": "144.00"}, "precoEconomico": "1966.77", "noPreco": {"ICMS": "283.21"}, "porFora": {"IBS": "62.96", "CBS": "148.15"}, "totalNota": "2177.88", "lucro": "393.36", "compradorCredito": "494.32", "compradorCusto": "1683.56"},
      "2031": {"custoBruto": "1530.38", "custoLiquido": "1299.55", "creditos": {"IBSCBS": "104.83", "ICMS": "126.00"}, "precoEconomico": "1928.12", "noPreco": {"ICMS": "242.94"}, "porFora": {"IBS": "94.54", "CBS": "148.30"}, "totalNota": "2170.96", "lucro": "385.63", "compradorCredito": "485.78", "compradorCusto": "1685.18"},
      "2032": {"custoBruto": "1535.34", "custoLiquido": "1308.90", "creditos": {"IBSCBS": "118.44", "ICMS": "108.00"}, "precoEconomico": "1891.47", "noPreco": {"ICMS": "204.28"}, "porFora": {"IBS": "126.20", "CBS": "148.47"}, "totalNota": "2166.14", "lucro": "378.29", "compradorCredito": "478.95", "compradorCusto": "1687.19"},
      "2033": {"custoBruto": "1565.06", "custoLiquido": "1365.00", "creditos": {"IBSCBS": "200.06"}, "precoEconomico": "1706.25", "noPreco": {}, "porFora": {"IBS": "319.07", "CBS": "150.15"}, "totalNota": "2175.47", "lucro": "341.25", "compradorCredito": "469.22", "compradorCusto": "1706.25"},
    },
  },
  "comp4-zero": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "880.00", "creditos": {"ICMS": "120.00"}, "precoEconomico": "1617.20", "noPreco": {"ICMS": "291.10", "PISCOFINS": "122.66"}, "porFora": {}, "totalNota": "1617.20", "lucro": "323.44", "compradorCredito": "291.10", "compradorCusto": "1326.10"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "880.00", "creditos": {"ICMS": "120.00"}, "precoEconomico": "1617.20", "noPreco": {"ICMS": "291.10", "PISCOFINS": "122.66"}, "porFora": {}, "totalNota": "1617.20", "lucro": "323.44", "compradorCredito": "291.10", "compradorCusto": "1326.10"},
      "2027": {"custoBruto": "1081.05", "custoLiquido": "880.00", "creditos": {"IBSCBS": "81.05", "ICMS": "120.00"}, "precoEconomico": "1419.35", "noPreco": {"ICMS": "255.48"}, "porFora": {"IBS": "1.16", "CBS": "106.03"}, "totalNota": "1526.54", "lucro": "283.87", "compradorCredito": "362.67", "compradorCusto": "1163.87"},
      "2028": {"custoBruto": "1081.05", "custoLiquido": "880.00", "creditos": {"IBSCBS": "81.05", "ICMS": "120.00"}, "precoEconomico": "1419.35", "noPreco": {"ICMS": "255.48"}, "porFora": {"IBS": "1.16", "CBS": "106.03"}, "totalNota": "1526.54", "lucro": "283.87", "compradorCredito": "362.67", "compradorCusto": "1163.87"},
      "2029": {"custoBruto": "1081.90", "custoLiquido": "880.00", "creditos": {"IBSCBS": "93.90", "ICMS": "108.00"}, "precoEconomico": "1379.31", "noPreco": {"ICMS": "223.45"}, "porFora": {"IBS": "21.61", "CBS": "101.72"}, "totalNota": "1502.64", "lucro": "275.86", "compradorCredito": "346.78", "compradorCusto": "1155.86"},
      "2030": {"custoBruto": "1086.35", "custoLiquido": "880.00", "creditos": {"IBSCBS": "110.35", "ICMS": "96.00"}, "precoEconomico": "1341.46", "noPreco": {"ICMS": "193.17"}, "porFora": {"IBS": "42.95", "CBS": "101.05"}, "totalNota": "1485.46", "lucro": "268.29", "compradorCredito": "337.17", "compradorCusto": "1148.29"},
      "2031": {"custoBruto": "1090.81", "custoLiquido": "880.00", "creditos": {"IBSCBS": "126.81", "ICMS": "84.00"}, "precoEconomico": "1305.64", "noPreco": {"ICMS": "164.51"}, "porFora": {"IBS": "64.02", "CBS": "100.42"}, "totalNota": "1470.08", "lucro": "261.13", "compradorCredito": "328.95", "compradorCusto": "1141.13"},
      "2032": {"custoBruto": "1095.26", "custoLiquido": "880.00", "creditos": {"IBSCBS": "143.26", "ICMS": "72.00"}, "precoEconomico": "1271.68", "noPreco": {"ICMS": "137.34"}, "porFora": {"IBS": "84.85", "CBS": "99.82"}, "totalNota": "1456.35", "lucro": "254.34", "compradorCredito": "322.01", "compradorCusto": "1134.34"},
      "2033": {"custoBruto": "1122.00", "custoLiquido": "880.00", "creditos": {"IBSCBS": "242.00"}, "precoEconomico": "1100.00", "noPreco": {}, "porFora": {"IBS": "205.70", "CBS": "96.80"}, "totalNota": "1402.50", "lucro": "220.00", "compradorCredito": "302.50", "compradorCusto": "1100.00"},
    },
  },
  "comp4-branco": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "798.60", "creditos": {"ICMS": "120.00", "PIS": "14.52", "COFINS": "66.88"}, "precoEconomico": "1467.61", "noPreco": {"ICMS": "264.17", "PISCOFINS": "111.32"}, "porFora": {}, "totalNota": "1467.61", "lucro": "293.52", "compradorCredito": "264.17", "compradorCusto": "1203.44"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "798.60", "creditos": {"ICMS": "120.00", "PIS": "14.52", "COFINS": "66.88"}, "precoEconomico": "1467.61", "noPreco": {"ICMS": "264.17", "PISCOFINS": "111.32"}, "porFora": {}, "totalNota": "1467.61", "lucro": "293.52", "compradorCredito": "264.17", "compradorCusto": "1203.44"},
      "2027": {"custoBruto": "1081.05", "custoLiquido": "880.00", "creditos": {"IBSCBS": "81.05", "ICMS": "120.00"}, "precoEconomico": "1419.35", "noPreco": {"ICMS": "255.48"}, "porFora": {"IBS": "1.16", "CBS": "106.03"}, "totalNota": "1526.54", "lucro": "283.87", "compradorCredito": "362.67", "compradorCusto": "1163.87"},
      "2028": {"custoBruto": "1081.05", "custoLiquido": "880.00", "creditos": {"IBSCBS": "81.05", "ICMS": "120.00"}, "precoEconomico": "1419.35", "noPreco": {"ICMS": "255.48"}, "porFora": {"IBS": "1.16", "CBS": "106.03"}, "totalNota": "1526.54", "lucro": "283.87", "compradorCredito": "362.67", "compradorCusto": "1163.87"},
      "2029": {"custoBruto": "1081.90", "custoLiquido": "880.00", "creditos": {"IBSCBS": "93.90", "ICMS": "108.00"}, "precoEconomico": "1379.31", "noPreco": {"ICMS": "223.45"}, "porFora": {"IBS": "21.61", "CBS": "101.72"}, "totalNota": "1502.64", "lucro": "275.86", "compradorCredito": "346.78", "compradorCusto": "1155.86"},
      "2030": {"custoBruto": "1086.35", "custoLiquido": "880.00", "creditos": {"IBSCBS": "110.35", "ICMS": "96.00"}, "precoEconomico": "1341.46", "noPreco": {"ICMS": "193.17"}, "porFora": {"IBS": "42.95", "CBS": "101.05"}, "totalNota": "1485.46", "lucro": "268.29", "compradorCredito": "337.17", "compradorCusto": "1148.29"},
      "2031": {"custoBruto": "1090.81", "custoLiquido": "880.00", "creditos": {"IBSCBS": "126.81", "ICMS": "84.00"}, "precoEconomico": "1305.64", "noPreco": {"ICMS": "164.51"}, "porFora": {"IBS": "64.02", "CBS": "100.42"}, "totalNota": "1470.08", "lucro": "261.13", "compradorCredito": "328.95", "compradorCusto": "1141.13"},
      "2032": {"custoBruto": "1095.26", "custoLiquido": "880.00", "creditos": {"IBSCBS": "143.26", "ICMS": "72.00"}, "precoEconomico": "1271.68", "noPreco": {"ICMS": "137.34"}, "porFora": {"IBS": "84.85", "CBS": "99.82"}, "totalNota": "1456.35", "lucro": "254.34", "compradorCredito": "322.01", "compradorCusto": "1134.34"},
      "2033": {"custoBruto": "1122.00", "custoLiquido": "880.00", "creditos": {"IBSCBS": "242.00"}, "precoEconomico": "1100.00", "noPreco": {}, "porFora": {"IBS": "205.70", "CBS": "96.80"}, "totalNota": "1402.50", "lucro": "220.00", "compradorCredito": "302.50", "compradorCusto": "1100.00"},
    },
  },
  "comp5-csosn101": {
    colunas: {
      "hoje": {"custoBruto": "800.00", "custoLiquido": "779.52", "creditos": {"ICMS": "20.48"}, "precoEconomico": "1321.06", "noPreco": {"ICMS": "237.79", "PISCOFINS": "39.54"}, "porFora": {}, "totalNota": "1321.06", "lucro": "264.21", "compradorCredito": "237.79", "compradorCusto": "1083.27"},
      "2026": {"custoBruto": "800.00", "custoLiquido": "779.52", "creditos": {"ICMS": "20.48"}, "precoEconomico": "1321.06", "noPreco": {"ICMS": "237.79", "PISCOFINS": "39.54"}, "porFora": {}, "totalNota": "1321.06", "lucro": "264.21", "compradorCredito": "237.79", "compradorCusto": "1083.27"},
      "2027": {"custoBruto": "873.68", "custoLiquido": "779.52", "creditos": {"IBSCBS": "73.68", "ICMS": "20.48"}, "precoEconomico": "1257.29", "noPreco": {"ICMS": "226.31"}, "porFora": {"IBS": "1.03", "CBS": "93.92"}, "totalNota": "1352.24", "lucro": "251.46", "compradorCredito": "321.26", "compradorCusto": "1030.98"},
      "2028": {"custoBruto": "873.68", "custoLiquido": "779.52", "creditos": {"IBSCBS": "73.68", "ICMS": "20.48"}, "precoEconomico": "1257.29", "noPreco": {"ICMS": "226.31"}, "porFora": {"IBS": "1.03", "CBS": "93.92"}, "totalNota": "1352.24", "lucro": "251.46", "compradorCredito": "321.26", "compradorCusto": "1030.98"},
      "2029": {"custoBruto": "885.36", "custoLiquido": "781.57", "creditos": {"IBSCBS": "85.36", "ICMS": "18.43"}, "precoEconomico": "1225.03", "noPreco": {"ICMS": "198.46"}, "porFora": {"IBS": "19.20", "CBS": "90.34"}, "totalNota": "1334.57", "lucro": "245.00", "compradorCredito": "308.00", "compradorCusto": "1026.57"},
      "2030": {"custoBruto": "900.32", "custoLiquido": "783.62", "creditos": {"IBSCBS": "100.32", "ICMS": "16.38"}, "precoEconomico": "1194.54", "noPreco": {"ICMS": "172.01"}, "porFora": {"IBS": "38.24", "CBS": "89.98"}, "totalNota": "1322.76", "lucro": "238.91", "compradorCredito": "300.23", "compradorCusto": "1022.53"},
      "2031": {"custoBruto": "915.28", "custoLiquido": "785.66", "creditos": {"IBSCBS": "115.28", "ICMS": "14.34"}, "precoEconomico": "1165.67", "noPreco": {"ICMS": "146.87"}, "porFora": {"IBS": "57.15", "CBS": "89.65"}, "totalNota": "1312.47", "lucro": "233.14", "compradorCredito": "293.67", "compradorCusto": "1018.80"},
      "2032": {"custoBruto": "930.24", "custoLiquido": "787.71", "creditos": {"IBSCBS": "130.24", "ICMS": "12.29"}, "precoEconomico": "1138.31", "noPreco": {"ICMS": "122.94"}, "porFora": {"IBS": "75.95", "CBS": "89.35"}, "totalNota": "1303.61", "lucro": "227.66", "compradorCredito": "288.24", "compradorCusto": "1015.37"},
      "2033": {"custoBruto": "1020.00", "custoLiquido": "800.00", "creditos": {"IBSCBS": "220.00"}, "precoEconomico": "1000.00", "noPreco": {}, "porFora": {"IBS": "187.00", "CBS": "88.00"}, "totalNota": "1275.00", "lucro": "200.00", "compradorCredito": "275.00", "compradorCusto": "1000.00"},
    },
  },
  "calc1-por-fora": {
    colunas: {
      "hoje": {"custoBruto": "100.00", "custoLiquido": "100.00", "creditos": {}, "precoEconomico": "136.48", "noPreco": {"DAS": "9.18"}, "porFora": {}, "totalNota": "136.48", "lucro": "27.30", "compradorCredito": "3.08", "compradorCusto": "133.40"},
      "2026": {"custoBruto": "100.00", "custoLiquido": "100.00", "creditos": {}, "precoEconomico": "136.48", "noPreco": {"DAS": "9.18"}, "porFora": {}, "totalNota": "136.48", "lucro": "27.30", "compradorCredito": "3.08", "compradorCusto": "133.40"},
      "2027": {"custoBruto": "97.45", "custoLiquido": "90.75", "creditos": {"IBSCBS": "6.70"}, "precoEconomico": "122.12", "noPreco": {"DAS": "6.94"}, "porFora": {"IBS": "0.12", "CBS": "11.12"}, "totalNota": "133.36", "lucro": "24.43", "compradorCredito": "13.99", "compradorCusto": "119.37"},
      "2028": {"custoBruto": "97.45", "custoLiquido": "90.75", "creditos": {"IBSCBS": "6.70"}, "precoEconomico": "122.12", "noPreco": {"DAS": "6.94"}, "porFora": {"IBS": "0.12", "CBS": "11.12"}, "totalNota": "133.36", "lucro": "24.43", "compradorCredito": "13.99", "compradorCusto": "119.37"},
      "2029": {"custoBruto": "96.71", "custoLiquido": "88.95", "creditos": {"IBSCBS": "7.76"}, "precoEconomico": "119.33", "noPreco": {"DAS": "6.52"}, "porFora": {"IBS": "2.23", "CBS": "10.50"}, "totalNota": "132.06", "lucro": "23.86", "compradorCredito": "15.15", "compradorCusto": "116.91"},
      "2030": {"custoBruto": "96.27", "custoLiquido": "87.15", "creditos": {"IBSCBS": "9.12"}, "precoEconomico": "116.56", "noPreco": {"DAS": "6.10"}, "porFora": {"IBS": "4.36", "CBS": "10.26"}, "totalNota": "131.18", "lucro": "23.31", "compradorCredito": "16.72", "compradorCusto": "114.46"},
      "2031": {"custoBruto": "95.83", "custoLiquido": "85.35", "creditos": {"IBSCBS": "10.48"}, "precoEconomico": "113.81", "noPreco": {"DAS": "5.70"}, "porFora": {"IBS": "6.38", "CBS": "10.02"}, "totalNota": "130.21", "lucro": "22.76", "compradorCredito": "18.20", "compradorCusto": "112.01"},
      "2032": {"custoBruto": "95.39", "custoLiquido": "83.55", "creditos": {"IBSCBS": "11.84"}, "precoEconomico": "111.08", "noPreco": {"DAS": "5.31"}, "porFora": {"IBS": "8.31", "CBS": "9.77"}, "totalNota": "129.16", "lucro": "22.22", "compradorCredito": "19.58", "compradorCusto": "109.58"},
      "2033": {"custoBruto": "92.76", "custoLiquido": "72.75", "creditos": {"IBSCBS": "20.01"}, "precoEconomico": "95.01", "noPreco": {"DAS": "3.26"}, "porFora": {"IBS": "17.77", "CBS": "8.36"}, "totalNota": "121.14", "lucro": "19.00", "compradorCredito": "26.13", "compradorCusto": "95.01"},
    },
  },
  "calc1-por-dentro": {
    colunas: {
      "hoje": {"custoBruto": "100.00", "custoLiquido": "100.00", "creditos": {}, "precoEconomico": "136.48", "noPreco": {"DAS": "9.18"}, "porFora": {}, "totalNota": "136.48", "lucro": "27.30", "compradorCredito": "3.08", "compradorCusto": "133.40"},
      "2026": {"custoBruto": "100.00", "custoLiquido": "100.00", "creditos": {}, "precoEconomico": "136.48", "noPreco": {"DAS": "9.18"}, "porFora": {}, "totalNota": "136.48", "lucro": "27.30", "compradorCredito": "3.08", "compradorCusto": "133.40"},
      "2027": {"custoBruto": "97.45", "custoLiquido": "97.45", "creditos": {}, "precoEconomico": "133.00", "noPreco": {"DAS": "8.95"}, "porFora": {}, "totalNota": "133.00", "lucro": "26.60", "compradorCredito": "4.23", "compradorCusto": "128.77"},
      "2028": {"custoBruto": "97.45", "custoLiquido": "97.45", "creditos": {}, "precoEconomico": "133.00", "noPreco": {"DAS": "8.95"}, "porFora": {}, "totalNota": "133.00", "lucro": "26.60", "compradorCredito": "4.23", "compradorCusto": "128.77"},
      "2029": {"custoBruto": "96.71", "custoLiquido": "96.71", "creditos": {}, "precoEconomico": "131.99", "noPreco": {"DAS": "8.88"}, "porFora": {}, "totalNota": "131.99", "lucro": "26.40", "compradorCredito": "4.09", "compradorCusto": "127.90"},
      "2030": {"custoBruto": "96.27", "custoLiquido": "96.27", "creditos": {}, "precoEconomico": "131.39", "noPreco": {"DAS": "8.84"}, "porFora": {}, "totalNota": "131.39", "lucro": "26.28", "compradorCredito": "4.02", "compradorCusto": "127.37"},
      "2031": {"custoBruto": "95.83", "custoLiquido": "95.83", "creditos": {}, "precoEconomico": "130.79", "noPreco": {"DAS": "8.80"}, "porFora": {}, "totalNota": "130.79", "lucro": "26.16", "compradorCredito": "3.95", "compradorCusto": "126.84"},
      "2032": {"custoBruto": "95.39", "custoLiquido": "95.39", "creditos": {}, "precoEconomico": "130.19", "noPreco": {"DAS": "8.76"}, "porFora": {}, "totalNota": "130.19", "lucro": "26.04", "compradorCredito": "3.88", "compradorCusto": "126.31"},
      "2033": {"custoBruto": "92.76", "custoLiquido": "92.76", "creditos": {}, "precoEconomico": "126.60", "noPreco": {"DAS": "8.52"}, "porFora": {}, "totalNota": "126.60", "lucro": "25.32", "compradorCredito": "3.48", "compradorCusto": "123.12"},
    },
  },
  "calc3-b2c": {
    colunas: {
      "hoje": {"custoBruto": "110.00", "custoLiquido": "82.00", "creditos": {"ICMS": "18.00", "IPI": "10.00"}, "precoEconomico": "143.17", "noPreco": {"ICMS": "28.35", "PISCOFINS": "4.19"}, "porFora": {"IPI": "14.32"}, "totalNota": "157.49", "lucro": "28.63", "compradorCredito": "0.00", "compradorCusto": "157.49"},
      "2026": {"custoBruto": "110.00", "custoLiquido": "82.00", "creditos": {"ICMS": "18.00", "IPI": "10.00"}, "precoEconomico": "143.17", "noPreco": {"ICMS": "28.35", "PISCOFINS": "4.19"}, "porFora": {"IPI": "14.32"}, "totalNota": "157.49", "lucro": "28.63", "compradorCredito": "0.00", "compradorCusto": "157.49"},
      "2027": {"custoBruto": "103.57", "custoLiquido": "78.35", "creditos": {"IBSCBS": "7.22", "ICMS": "18.00"}, "precoEconomico": "126.37", "noPreco": {"ICMS": "22.75"}, "porFora": {"IBS": "0.10", "CBS": "9.44"}, "totalNota": "135.91", "lucro": "25.27", "compradorCredito": "0.00", "compradorCusto": "135.91"},
      "2028": {"custoBruto": "103.57", "custoLiquido": "78.35", "creditos": {"IBSCBS": "7.22", "ICMS": "18.00"}, "precoEconomico": "126.37", "noPreco": {"ICMS": "22.75"}, "porFora": {"IBS": "0.10", "CBS": "9.44"}, "totalNota": "135.91", "lucro": "25.27", "compradorCredito": "0.00", "compradorCusto": "135.91"},
      "2029": {"custoBruto": "102.91", "custoLiquido": "78.35", "creditos": {"IBSCBS": "8.36", "ICMS": "16.20"}, "precoEconomico": "122.81", "noPreco": {"ICMS": "19.89"}, "porFora": {"IBS": "1.92", "CBS": "9.06"}, "totalNota": "133.79", "lucro": "24.57", "compradorCredito": "0.00", "compradorCusto": "133.79"},
      "2030": {"custoBruto": "102.58", "custoLiquido": "78.35", "creditos": {"IBSCBS": "9.83", "ICMS": "14.40"}, "precoEconomico": "119.44", "noPreco": {"ICMS": "17.20"}, "porFora": {"IBS": "3.82", "CBS": "9.00"}, "totalNota": "132.26", "lucro": "23.89", "compradorCredito": "0.00", "compradorCusto": "132.26"},
      "2031": {"custoBruto": "102.24", "custoLiquido": "78.35", "creditos": {"IBSCBS": "11.29", "ICMS": "12.60"}, "precoEconomico": "116.25", "noPreco": {"ICMS": "14.65"}, "porFora": {"IBS": "5.70", "CBS": "8.94"}, "totalNota": "130.89", "lucro": "23.25", "compradorCredito": "0.00", "compradorCusto": "130.89"},
      "2032": {"custoBruto": "101.91", "custoLiquido": "78.35", "creditos": {"IBSCBS": "12.76", "ICMS": "10.80"}, "precoEconomico": "113.22", "noPreco": {"ICMS": "12.23"}, "porFora": {"IBS": "7.55", "CBS": "8.89"}, "totalNota": "129.66", "lucro": "22.64", "compradorCredito": "0.00", "compradorCusto": "129.66"},
      "2033": {"custoBruto": "99.90", "custoLiquido": "78.35", "creditos": {"IBSCBS": "21.55"}, "precoEconomico": "97.94", "noPreco": {}, "porFora": {"IBS": "18.31", "CBS": "8.62"}, "totalNota": "124.87", "lucro": "19.59", "compradorCredito": "0.00", "compradorCusto": "124.87"},
    },
  },
  "calc7-real": {
    colunas: {
      "hoje": {"custoBruto": "100.00", "custoLiquido": "74.42", "creditos": {"ICMS": "18.00", "PIS": "1.35", "COFINS": "6.23"}, "precoEconomico": "136.76", "noPreco": {"ICMS": "24.62", "PISCOFINS": "10.37"}, "porFora": {}, "totalNota": "136.76", "lucro": "27.35", "compradorCredito": "24.62", "compradorCusto": "112.14"},
      "2026": {"custoBruto": "100.00", "custoLiquido": "74.42", "creditos": {"ICMS": "18.00", "PIS": "1.35", "COFINS": "6.23"}, "precoEconomico": "136.76", "noPreco": {"ICMS": "24.62", "PISCOFINS": "10.37"}, "porFora": {}, "totalNota": "136.76", "lucro": "27.35", "compradorCredito": "24.62", "compradorCusto": "112.14"},
      "2027": {"custoBruto": "97.45", "custoLiquido": "72.75", "creditos": {"IBSCBS": "6.70", "ICMS": "18.00"}, "precoEconomico": "117.34", "noPreco": {"ICMS": "21.12"}, "porFora": {"IBS": "0.10", "CBS": "8.77"}, "totalNota": "126.21", "lucro": "23.47", "compradorCredito": "29.99", "compradorCusto": "96.22"},
      "2028": {"custoBruto": "97.45", "custoLiquido": "72.75", "creditos": {"IBSCBS": "6.70", "ICMS": "18.00"}, "precoEconomico": "117.34", "noPreco": {"ICMS": "21.12"}, "porFora": {"IBS": "0.10", "CBS": "8.77"}, "totalNota": "126.21", "lucro": "23.47", "compradorCredito": "29.99", "compradorCusto": "96.22"},
      "2029": {"custoBruto": "96.71", "custoLiquido": "72.75", "creditos": {"IBSCBS": "7.76", "ICMS": "16.20"}, "precoEconomico": "114.03", "noPreco": {"ICMS": "18.47"}, "porFora": {"IBS": "1.79", "CBS": "8.41"}, "totalNota": "124.23", "lucro": "22.81", "compradorCredito": "28.67", "compradorCusto": "95.56"},
      "2030": {"custoBruto": "96.27", "custoLiquido": "72.75", "creditos": {"IBSCBS": "9.12", "ICMS": "14.40"}, "precoEconomico": "110.90", "noPreco": {"ICMS": "15.97"}, "porFora": {"IBS": "3.55", "CBS": "8.35"}, "totalNota": "122.80", "lucro": "22.18", "compradorCredito": "27.87", "compradorCusto": "94.93"},
      "2031": {"custoBruto": "95.83", "custoLiquido": "72.75", "creditos": {"IBSCBS": "10.48", "ICMS": "12.60"}, "precoEconomico": "107.94", "noPreco": {"ICMS": "13.60"}, "porFora": {"IBS": "5.29", "CBS": "8.30"}, "totalNota": "121.53", "lucro": "21.59", "compradorCredito": "27.19", "compradorCusto": "94.34"},
      "2032": {"custoBruto": "95.39", "custoLiquido": "72.75", "creditos": {"IBSCBS": "11.84", "ICMS": "10.80"}, "precoEconomico": "105.13", "noPreco": {"ICMS": "11.35"}, "porFora": {"IBS": "7.01", "CBS": "8.25"}, "totalNota": "120.39", "lucro": "21.03", "compradorCredito": "26.61", "compradorCusto": "93.78"},
      "2033": {"custoBruto": "92.76", "custoLiquido": "72.75", "creditos": {"IBSCBS": "20.01"}, "precoEconomico": "90.94", "noPreco": {}, "porFora": {"IBS": "17.01", "CBS": "8.00"}, "totalNota": "115.95", "lucro": "18.19", "compradorCredito": "25.01", "compradorCusto": "90.94"},
    },
  },
  "calc8-ipi": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "880.00", "creditos": {"ICMS": "120.00"}, "precoEconomico": "1358.28", "noPreco": {"ICMS": "162.99", "PISCOFINS": "43.63"}, "porFora": {"IPI": "135.83"}, "totalNota": "1494.11", "lucro": "271.66", "compradorCredito": "286.12", "compradorCusto": "1207.99"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "880.00", "creditos": {"ICMS": "120.00"}, "precoEconomico": "1358.28", "noPreco": {"ICMS": "162.99", "PISCOFINS": "43.63"}, "porFora": {"IPI": "135.83"}, "totalNota": "1494.11", "lucro": "271.66", "compradorCredito": "286.12", "compradorCusto": "1207.99"},
      "2027": {"custoBruto": "1041.19", "custoLiquido": "843.50", "creditos": {"IBSCBS": "77.69", "ICMS": "120.00"}, "precoEconomico": "1240.44", "noPreco": {"ICMS": "148.85"}, "porFora": {"IBS": "1.09", "CBS": "99.44"}, "totalNota": "1340.97", "lucro": "248.09", "compradorCredito": "249.38", "compradorCusto": "1091.59"},
      "2028": {"custoBruto": "1041.19", "custoLiquido": "843.50", "creditos": {"IBSCBS": "77.69", "ICMS": "120.00"}, "precoEconomico": "1240.44", "noPreco": {"ICMS": "148.85"}, "porFora": {"IBS": "1.09", "CBS": "99.44"}, "totalNota": "1340.97", "lucro": "248.09", "compradorCredito": "249.38", "compradorCusto": "1091.59"},
      "2029": {"custoBruto": "1041.50", "custoLiquido": "843.50", "creditos": {"IBSCBS": "90.00", "ICMS": "108.00"}, "precoEconomico": "1218.93", "noPreco": {"ICMS": "131.64"}, "porFora": {"IBS": "20.33", "CBS": "95.68"}, "totalNota": "1334.94", "lucro": "243.79", "compradorCredito": "247.65", "compradorCusto": "1087.29"},
      "2030": {"custoBruto": "1045.27", "custoLiquido": "843.50", "creditos": {"IBSCBS": "105.77", "ICMS": "96.00"}, "precoEconomico": "1198.15", "noPreco": {"ICMS": "115.02"}, "porFora": {"IBS": "40.51", "CBS": "95.32"}, "totalNota": "1333.98", "lucro": "239.63", "compradorCredito": "250.85", "compradorCusto": "1083.13"},
      "2031": {"custoBruto": "1049.05", "custoLiquido": "843.50", "creditos": {"IBSCBS": "121.55", "ICMS": "84.00"}, "precoEconomico": "1178.07", "noPreco": {"ICMS": "98.96"}, "porFora": {"IBS": "60.54", "CBS": "94.96"}, "totalNota": "1333.57", "lucro": "235.61", "compradorCredito": "254.46", "compradorCusto": "1079.11"},
      "2032": {"custoBruto": "1052.82", "custoLiquido": "843.50", "creditos": {"IBSCBS": "137.32", "ICMS": "72.00"}, "precoEconomico": "1158.65", "noPreco": {"ICMS": "83.42"}, "porFora": {"IBS": "80.43", "CBS": "94.62"}, "totalNota": "1333.70", "lucro": "231.73", "compradorCredito": "258.47", "compradorCusto": "1075.23"},
      "2033": {"custoBruto": "1075.46", "custoLiquido": "843.50", "creditos": {"IBSCBS": "231.96"}, "precoEconomico": "1054.38", "noPreco": {}, "porFora": {"IBS": "197.17", "CBS": "92.79"}, "totalNota": "1344.34", "lucro": "210.88", "compradorCredito": "289.96", "compradorCusto": "1054.38"},
    },
  },
  "calc6-margem": {
    colunas: {
      "hoje": {"custoBruto": "1300.00", "custoLiquido": "1098.60", "creditos": {"ICMS": "120.00", "PIS": "14.52", "COFINS": "66.88"}, "precoEconomico": "1971.41", "noPreco": {"ICMS": "313.79", "PISCOFINS": "153.33", "ISS": "11.41"}, "porFora": {}, "totalNota": "1971.41", "lucro": "394.28", "compradorCredito": "313.79", "compradorCusto": "1657.62"},
      "2026": {"custoBruto": "1300.00", "custoLiquido": "1098.60", "creditos": {"ICMS": "120.00", "PIS": "14.52", "COFINS": "66.88"}, "precoEconomico": "1971.41", "noPreco": {"ICMS": "313.79", "PISCOFINS": "153.33", "ISS": "11.41"}, "porFora": {}, "totalNota": "1971.41", "lucro": "394.28", "compradorCredito": "313.79", "compradorCusto": "1657.62"},
      "2027": {"custoBruto": "1280.03", "custoLiquido": "1087.50", "creditos": {"IBSCBS": "72.53", "ICMS": "120.00"}, "precoEconomico": "1712.10", "noPreco": {"ICMS": "272.18", "ISS": "10.00"}, "porFora": {"IBS": "1.43", "CBS": "130.27"}, "totalNota": "1843.80", "lucro": "342.42", "compradorCredito": "403.88", "compradorCusto": "1439.92"},
      "2028": {"custoBruto": "1280.03", "custoLiquido": "1087.50", "creditos": {"IBSCBS": "72.53", "ICMS": "120.00"}, "precoEconomico": "1712.10", "noPreco": {"ICMS": "272.18", "ISS": "10.00"}, "porFora": {"IBS": "1.43", "CBS": "130.27"}, "totalNota": "1843.80", "lucro": "342.42", "compradorCredito": "403.88", "compradorCusto": "1439.92"},
      "2029": {"custoBruto": "1279.53", "custoLiquido": "1087.50", "creditos": {"IBSCBS": "84.03", "ICMS": "108.00"}, "precoEconomico": "1668.12", "noPreco": {"ICMS": "238.05", "ISS": "8.94"}, "porFora": {"IBS": "26.58", "CBS": "125.06"}, "totalNota": "1819.76", "lucro": "333.63", "compradorCredito": "389.69", "compradorCusto": "1430.07"},
      "2030": {"custoBruto": "1282.25", "custoLiquido": "1087.50", "creditos": {"IBSCBS": "98.75", "ICMS": "96.00"}, "precoEconomico": "1626.49", "noPreco": {"ICMS": "205.79", "ISS": "7.89"}, "porFora": {"IBS": "52.84", "CBS": "124.32"}, "totalNota": "1803.65", "lucro": "325.31", "compradorCredito": "382.95", "compradorCusto": "1420.70"},
      "2031": {"custoBruto": "1284.98", "custoLiquido": "1087.50", "creditos": {"IBSCBS": "113.48", "ICMS": "84.00"}, "precoEconomico": "1587.03", "noPreco": {"ICMS": "175.26", "ISS": "6.86"}, "porFora": {"IBS": "78.82", "CBS": "123.63"}, "totalNota": "1789.48", "lucro": "317.41", "compradorCredito": "377.71", "compradorCusto": "1411.77"},
      "2032": {"custoBruto": "1287.71", "custoLiquido": "1087.50", "creditos": {"IBSCBS": "128.21", "ICMS": "72.00"}, "precoEconomico": "1549.58", "noPreco": {"ICMS": "146.32", "ISS": "5.84"}, "porFora": {"IBS": "104.52", "CBS": "122.97"}, "totalNota": "1777.07", "lucro": "309.92", "compradorCredito": "373.81", "compradorCusto": "1403.26"},
      "2033": {"custoBruto": "1304.06", "custoLiquido": "1087.50", "creditos": {"IBSCBS": "216.56"}, "precoEconomico": "1359.38", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "254.20", "CBS": "119.63"}, "totalNota": "1733.21", "lucro": "271.88", "compradorCredito": "373.83", "compradorCusto": "1359.38"},
    },
    porParcela: [
      {
        "hoje": {"custoBruto": "1150.00", "custoLiquido": "948.60", "creditos": {"ICMS": "120.00", "PIS": "14.52", "COFINS": "66.88"}, "precoEconomico": "1743.27", "noPreco": {"ICMS": "313.79", "PISCOFINS": "132.23"}, "porFora": {}, "totalNota": "1743.27", "lucro": "348.65", "compradorCredito": "313.79", "compradorCusto": "1429.48"},
        "2026": {"custoBruto": "1150.00", "custoLiquido": "948.60", "creditos": {"ICMS": "120.00", "PIS": "14.52", "COFINS": "66.88"}, "precoEconomico": "1743.27", "noPreco": {"ICMS": "313.79", "PISCOFINS": "132.23"}, "porFora": {}, "totalNota": "1743.27", "lucro": "348.65", "compradorCredito": "313.79", "compradorCusto": "1429.48"},
        "2027": {"custoBruto": "1130.03", "custoLiquido": "937.50", "creditos": {"IBSCBS": "72.53", "ICMS": "120.00"}, "precoEconomico": "1512.10", "noPreco": {"ICMS": "272.18"}, "porFora": {"IBS": "1.24", "CBS": "112.96"}, "totalNota": "1626.30", "lucro": "302.42", "compradorCredito": "386.38", "compradorCusto": "1239.92"},
        "2028": {"custoBruto": "1130.03", "custoLiquido": "937.50", "creditos": {"IBSCBS": "72.53", "ICMS": "120.00"}, "precoEconomico": "1512.10", "noPreco": {"ICMS": "272.18"}, "porFora": {"IBS": "1.24", "CBS": "112.96"}, "totalNota": "1626.30", "lucro": "302.42", "compradorCredito": "386.38", "compradorCusto": "1239.92"},
        "2029": {"custoBruto": "1129.53", "custoLiquido": "937.50", "creditos": {"IBSCBS": "84.03", "ICMS": "108.00"}, "precoEconomico": "1469.44", "noPreco": {"ICMS": "238.05"}, "porFora": {"IBS": "23.03", "CBS": "108.36"}, "totalNota": "1600.83", "lucro": "293.89", "compradorCredito": "369.44", "compradorCusto": "1231.39"},
        "2030": {"custoBruto": "1132.25", "custoLiquido": "937.50", "creditos": {"IBSCBS": "98.75", "ICMS": "96.00"}, "precoEconomico": "1429.12", "noPreco": {"ICMS": "205.79"}, "porFora": {"IBS": "45.75", "CBS": "107.65"}, "totalNota": "1582.52", "lucro": "285.83", "compradorCredito": "359.19", "compradorCusto": "1223.33"},
        "2031": {"custoBruto": "1134.98", "custoLiquido": "937.50", "creditos": {"IBSCBS": "113.48", "ICMS": "84.00"}, "precoEconomico": "1390.95", "noPreco": {"ICMS": "175.26"}, "porFora": {"IBS": "68.20", "CBS": "106.98"}, "totalNota": "1566.13", "lucro": "278.19", "compradorCredito": "350.44", "compradorCusto": "1215.69"},
        "2032": {"custoBruto": "1137.71", "custoLiquido": "937.50", "creditos": {"IBSCBS": "128.21", "ICMS": "72.00"}, "precoEconomico": "1354.77", "noPreco": {"ICMS": "146.32"}, "porFora": {"IBS": "90.39", "CBS": "106.34"}, "totalNota": "1551.50", "lucro": "270.95", "compradorCredito": "343.05", "compradorCusto": "1208.45"},
        "2033": {"custoBruto": "1154.06", "custoLiquido": "937.50", "creditos": {"IBSCBS": "216.56"}, "precoEconomico": "1171.88", "noPreco": {}, "porFora": {"IBS": "219.14", "CBS": "103.13"}, "totalNota": "1494.15", "lucro": "234.38", "compradorCredito": "322.27", "compradorCusto": "1171.88"},
      },
      {
        "hoje": {"custoBruto": "150.00", "custoLiquido": "150.00", "creditos": {}, "precoEconomico": "228.14", "noPreco": {"ISS": "11.41", "PISCOFINS": "21.10"}, "porFora": {}, "totalNota": "228.14", "lucro": "45.63", "compradorCredito": "0.00", "compradorCusto": "228.14"},
        "2026": {"custoBruto": "150.00", "custoLiquido": "150.00", "creditos": {}, "precoEconomico": "228.14", "noPreco": {"ISS": "11.41", "PISCOFINS": "21.10"}, "porFora": {}, "totalNota": "228.14", "lucro": "45.63", "compradorCredito": "0.00", "compradorCusto": "228.14"},
        "2027": {"custoBruto": "150.00", "custoLiquido": "150.00", "creditos": {}, "precoEconomico": "200.00", "noPreco": {"ISS": "10.00"}, "porFora": {"IBS": "0.19", "CBS": "17.31"}, "totalNota": "217.50", "lucro": "40.00", "compradorCredito": "17.50", "compradorCusto": "200.00"},
        "2028": {"custoBruto": "150.00", "custoLiquido": "150.00", "creditos": {}, "precoEconomico": "200.00", "noPreco": {"ISS": "10.00"}, "porFora": {"IBS": "0.19", "CBS": "17.31"}, "totalNota": "217.50", "lucro": "40.00", "compradorCredito": "17.50", "compradorCusto": "200.00"},
        "2029": {"custoBruto": "150.00", "custoLiquido": "150.00", "creditos": {}, "precoEconomico": "198.68", "noPreco": {"ISS": "8.94"}, "porFora": {"IBS": "3.55", "CBS": "16.70"}, "totalNota": "218.93", "lucro": "39.74", "compradorCredito": "20.25", "compradorCusto": "198.68"},
        "2030": {"custoBruto": "150.00", "custoLiquido": "150.00", "creditos": {}, "precoEconomico": "197.37", "noPreco": {"ISS": "7.89"}, "porFora": {"IBS": "7.09", "CBS": "16.67"}, "totalNota": "221.13", "lucro": "39.48", "compradorCredito": "23.76", "compradorCusto": "197.37"},
        "2031": {"custoBruto": "150.00", "custoLiquido": "150.00", "creditos": {}, "precoEconomico": "196.08", "noPreco": {"ISS": "6.86"}, "porFora": {"IBS": "10.62", "CBS": "16.65"}, "totalNota": "223.35", "lucro": "39.22", "compradorCredito": "27.27", "compradorCusto": "196.08"},
        "2032": {"custoBruto": "150.00", "custoLiquido": "150.00", "creditos": {}, "precoEconomico": "194.81", "noPreco": {"ISS": "5.84"}, "porFora": {"IBS": "14.13", "CBS": "16.63"}, "totalNota": "225.57", "lucro": "38.97", "compradorCredito": "30.76", "compradorCusto": "194.81"},
        "2033": {"custoBruto": "150.00", "custoLiquido": "150.00", "creditos": {}, "precoEconomico": "187.50", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "35.06", "CBS": "16.50"}, "totalNota": "239.06", "lucro": "37.50", "compradorCredito": "51.56", "compradorCusto": "187.50"},
      },
    ],
  },
  "calc6-lucro": {
    colunas: {
      "hoje": {"custoBruto": "1500.00", "custoLiquido": "1298.60", "creditos": {"ICMS": "120.00", "PIS": "14.52", "COFINS": "66.88"}, "precoEconomico": "2086.05", "noPreco": {"ICMS": "302.02", "PISCOFINS": "165.03", "ISS": "20.41"}, "porFora": {}, "totalNota": "2086.05", "lucro": "299.99", "compradorCredito": "302.02", "compradorCusto": "1784.03"},
      "2026": {"custoBruto": "1500.00", "custoLiquido": "1298.60", "creditos": {"ICMS": "120.00", "PIS": "14.52", "COFINS": "66.88"}, "precoEconomico": "2086.05", "noPreco": {"ICMS": "302.02", "PISCOFINS": "165.03", "ISS": "20.41"}, "porFora": {}, "totalNota": "2086.05", "lucro": "299.99", "compradorCredito": "302.02", "compradorCusto": "1784.03"},
      "2027": {"custoBruto": "1480.03", "custoLiquido": "1287.50", "creditos": {"IBSCBS": "72.53", "ICMS": "120.00"}, "precoEconomico": "1877.57", "noPreco": {"ICMS": "271.65", "ISS": "18.42"}, "porFora": {"IBS": "1.59", "CBS": "144.63"}, "totalNota": "2023.79", "lucro": "300.00", "compradorCredito": "417.87", "compradorCusto": "1605.92"},
      "2028": {"custoBruto": "1480.03", "custoLiquido": "1287.50", "creditos": {"IBSCBS": "72.53", "ICMS": "120.00"}, "precoEconomico": "1877.57", "noPreco": {"ICMS": "271.65", "ISS": "18.42"}, "porFora": {"IBS": "1.59", "CBS": "144.63"}, "totalNota": "2023.79", "lucro": "300.00", "compradorCredito": "417.87", "compradorCusto": "1605.92"},
      "2029": {"custoBruto": "1479.53", "custoLiquido": "1287.50", "creditos": {"IBSCBS": "84.03", "ICMS": "108.00"}, "precoEconomico": "1843.22", "noPreco": {"ICMS": "239.23", "ISS": "16.49"}, "porFora": {"IBS": "29.69", "CBS": "139.70"}, "totalNota": "2012.61", "lucro": "300.00", "compradorCredito": "408.62", "compradorCusto": "1603.99"},
      "2030": {"custoBruto": "1482.25", "custoLiquido": "1287.50", "creditos": {"IBSCBS": "98.75", "ICMS": "96.00"}, "precoEconomico": "1810.26", "noPreco": {"ICMS": "208.18", "ISS": "14.58"}, "porFora": {"IBS": "59.37", "CBS": "139.70"}, "totalNota": "2009.33", "lucro": "300.00", "compradorCredito": "407.25", "compradorCusto": "1602.08"},
      "2031": {"custoBruto": "1484.98", "custoLiquido": "1287.50", "creditos": {"IBSCBS": "113.48", "ICMS": "84.00"}, "precoEconomico": "1778.59", "noPreco": {"ICMS": "178.40", "ISS": "12.69"}, "porFora": {"IBS": "89.06", "CBS": "139.70"}, "totalNota": "2007.35", "lucro": "300.00", "compradorCredito": "407.16", "compradorCusto": "1600.19"},
      "2032": {"custoBruto": "1487.71", "custoLiquido": "1287.50", "creditos": {"IBSCBS": "128.21", "ICMS": "72.00"}, "precoEconomico": "1748.15", "noPreco": {"ICMS": "149.83", "ISS": "10.82"}, "porFora": {"IBS": "118.75", "CBS": "139.70"}, "totalNota": "2006.60", "lucro": "300.00", "compradorCredito": "408.28", "compradorCusto": "1598.32"},
      "2033": {"custoBruto": "1504.06", "custoLiquido": "1287.50", "creditos": {"IBSCBS": "216.56"}, "precoEconomico": "1587.50", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "296.86", "CBS": "139.70"}, "totalNota": "2024.06", "lucro": "300.00", "compradorCredito": "436.56", "compradorCusto": "1587.50"},
    },
    porParcela: [
      {
        "hoje": {"custoBruto": "1250.00", "custoLiquido": "1048.60", "creditos": {"ICMS": "120.00", "PIS": "14.52", "COFINS": "66.88"}, "precoEconomico": "1677.89", "noPreco": {"ICMS": "302.02", "PISCOFINS": "127.27"}, "porFora": {}, "totalNota": "1677.89", "lucro": "200.00", "compradorCredito": "302.02", "compradorCusto": "1375.87"},
        "2026": {"custoBruto": "1250.00", "custoLiquido": "1048.60", "creditos": {"ICMS": "120.00", "PIS": "14.52", "COFINS": "66.88"}, "precoEconomico": "1677.89", "noPreco": {"ICMS": "302.02", "PISCOFINS": "127.27"}, "porFora": {}, "totalNota": "1677.89", "lucro": "200.00", "compradorCredito": "302.02", "compradorCusto": "1375.87"},
        "2027": {"custoBruto": "1230.03", "custoLiquido": "1037.50", "creditos": {"IBSCBS": "72.53", "ICMS": "120.00"}, "precoEconomico": "1509.15", "noPreco": {"ICMS": "271.65"}, "porFora": {"IBS": "1.24", "CBS": "112.74"}, "totalNota": "1623.13", "lucro": "200.00", "compradorCredito": "385.63", "compradorCusto": "1237.50"},
        "2028": {"custoBruto": "1230.03", "custoLiquido": "1037.50", "creditos": {"IBSCBS": "72.53", "ICMS": "120.00"}, "precoEconomico": "1509.15", "noPreco": {"ICMS": "271.65"}, "porFora": {"IBS": "1.24", "CBS": "112.74"}, "totalNota": "1623.13", "lucro": "200.00", "compradorCredito": "385.63", "compradorCusto": "1237.50"},
        "2029": {"custoBruto": "1229.53", "custoLiquido": "1037.50", "creditos": {"IBSCBS": "84.03", "ICMS": "108.00"}, "precoEconomico": "1476.73", "noPreco": {"ICMS": "239.23"}, "porFora": {"IBS": "23.14", "CBS": "108.90"}, "totalNota": "1608.77", "lucro": "200.00", "compradorCredito": "371.27", "compradorCusto": "1237.50"},
        "2030": {"custoBruto": "1232.25", "custoLiquido": "1037.50", "creditos": {"IBSCBS": "98.75", "ICMS": "96.00"}, "precoEconomico": "1445.68", "noPreco": {"ICMS": "208.18"}, "porFora": {"IBS": "46.28", "CBS": "108.90"}, "totalNota": "1600.86", "lucro": "200.00", "compradorCredito": "363.36", "compradorCusto": "1237.50"},
        "2031": {"custoBruto": "1234.98", "custoLiquido": "1037.50", "creditos": {"IBSCBS": "113.48", "ICMS": "84.00"}, "precoEconomico": "1415.90", "noPreco": {"ICMS": "178.40"}, "porFora": {"IBS": "69.42", "CBS": "108.90"}, "totalNota": "1594.22", "lucro": "200.00", "compradorCredito": "356.72", "compradorCusto": "1237.50"},
        "2032": {"custoBruto": "1237.71", "custoLiquido": "1037.50", "creditos": {"IBSCBS": "128.21", "ICMS": "72.00"}, "precoEconomico": "1387.33", "noPreco": {"ICMS": "149.83"}, "porFora": {"IBS": "92.57", "CBS": "108.90"}, "totalNota": "1588.80", "lucro": "200.00", "compradorCredito": "351.30", "compradorCusto": "1237.50"},
        "2033": {"custoBruto": "1254.06", "custoLiquido": "1037.50", "creditos": {"IBSCBS": "216.56"}, "precoEconomico": "1237.50", "noPreco": {}, "porFora": {"IBS": "231.41", "CBS": "108.90"}, "totalNota": "1577.81", "lucro": "200.00", "compradorCredito": "340.31", "compradorCusto": "1237.50"},
      },
      {
        "hoje": {"custoBruto": "250.00", "custoLiquido": "250.00", "creditos": {}, "precoEconomico": "408.16", "noPreco": {"ISS": "20.41", "PISCOFINS": "37.76"}, "porFora": {}, "totalNota": "408.16", "lucro": "99.99", "compradorCredito": "0.00", "compradorCusto": "408.16"},
        "2026": {"custoBruto": "250.00", "custoLiquido": "250.00", "creditos": {}, "precoEconomico": "408.16", "noPreco": {"ISS": "20.41", "PISCOFINS": "37.76"}, "porFora": {}, "totalNota": "408.16", "lucro": "99.99", "compradorCredito": "0.00", "compradorCusto": "408.16"},
        "2027": {"custoBruto": "250.00", "custoLiquido": "250.00", "creditos": {}, "precoEconomico": "368.42", "noPreco": {"ISS": "18.42"}, "porFora": {"IBS": "0.35", "CBS": "31.89"}, "totalNota": "400.66", "lucro": "100.00", "compradorCredito": "32.24", "compradorCusto": "368.42"},
        "2028": {"custoBruto": "250.00", "custoLiquido": "250.00", "creditos": {}, "precoEconomico": "368.42", "noPreco": {"ISS": "18.42"}, "porFora": {"IBS": "0.35", "CBS": "31.89"}, "totalNota": "400.66", "lucro": "100.00", "compradorCredito": "32.24", "compradorCusto": "368.42"},
        "2029": {"custoBruto": "250.00", "custoLiquido": "250.00", "creditos": {}, "precoEconomico": "366.49", "noPreco": {"ISS": "16.49"}, "porFora": {"IBS": "6.55", "CBS": "30.80"}, "totalNota": "403.84", "lucro": "100.00", "compradorCredito": "37.35", "compradorCusto": "366.49"},
        "2030": {"custoBruto": "250.00", "custoLiquido": "250.00", "creditos": {}, "precoEconomico": "364.58", "noPreco": {"ISS": "14.58"}, "porFora": {"IBS": "13.09", "CBS": "30.80"}, "totalNota": "408.47", "lucro": "100.00", "compradorCredito": "43.89", "compradorCusto": "364.58"},
        "2031": {"custoBruto": "250.00", "custoLiquido": "250.00", "creditos": {}, "precoEconomico": "362.69", "noPreco": {"ISS": "12.69"}, "porFora": {"IBS": "19.64", "CBS": "30.80"}, "totalNota": "413.13", "lucro": "100.00", "compradorCredito": "50.44", "compradorCusto": "362.69"},
        "2032": {"custoBruto": "250.00", "custoLiquido": "250.00", "creditos": {}, "precoEconomico": "360.82", "noPreco": {"ISS": "10.82"}, "porFora": {"IBS": "26.18", "CBS": "30.80"}, "totalNota": "417.80", "lucro": "100.00", "compradorCredito": "56.98", "compradorCusto": "360.82"},
        "2033": {"custoBruto": "250.00", "custoLiquido": "250.00", "creditos": {}, "precoEconomico": "350.00", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "65.45", "CBS": "30.80"}, "totalNota": "446.25", "lucro": "100.00", "compradorCredito": "96.25", "compradorCusto": "350.00"},
      },
    ],
  },
  "misto-regime-item": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "892.00", "creditos": {"ICMS": "108.00"}, "precoEconomico": "1370.29", "noPreco": {"ICMS": "160.06", "PISCOFINS": "44.17"}, "porFora": {}, "totalNota": "1370.29", "lucro": "274.06", "compradorCredito": "160.06", "compradorCusto": "1210.23"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "892.00", "creditos": {"ICMS": "108.00"}, "precoEconomico": "1370.29", "noPreco": {"ICMS": "160.06", "PISCOFINS": "44.17"}, "porFora": {}, "totalNota": "1370.29", "lucro": "274.06", "compradorCredito": "160.06", "compradorCusto": "1210.23"},
      "2027": {"custoBruto": "1076.62", "custoLiquido": "892.00", "creditos": {"IBSCBS": "76.62", "ICMS": "108.00"}, "precoEconomico": "1305.42", "noPreco": {"ICMS": "152.33"}, "porFora": {"IBS": "1.15", "CBS": "105.05"}, "totalNota": "1411.62", "lucro": "261.09", "compradorCredito": "258.53", "compradorCusto": "1153.09"},
      "2028": {"custoBruto": "1076.62", "custoLiquido": "892.00", "creditos": {"IBSCBS": "76.62", "ICMS": "108.00"}, "precoEconomico": "1305.42", "noPreco": {"ICMS": "152.33"}, "porFora": {"IBS": "1.15", "CBS": "105.05"}, "totalNota": "1411.62", "lucro": "261.09", "compradorCredito": "258.53", "compradorCusto": "1153.09"},
      "2029": {"custoBruto": "1071.98", "custoLiquido": "886.00", "creditos": {"IBSCBS": "88.78", "ICMS": "97.20"}, "precoEconomico": "1272.92", "noPreco": {"ICMS": "132.33"}, "porFora": {"IBS": "21.33", "CBS": "100.37"}, "totalNota": "1394.62", "lucro": "254.59", "compradorCredito": "254.03", "compradorCusto": "1140.59"},
      "2030": {"custoBruto": "1070.73", "custoLiquido": "880.00", "creditos": {"IBSCBS": "104.33", "ICMS": "86.40"}, "precoEconomico": "1242.04", "noPreco": {"ICMS": "113.63"}, "porFora": {"IBS": "42.20", "CBS": "99.30"}, "totalNota": "1383.54", "lucro": "248.41", "compradorCredito": "255.13", "compradorCusto": "1128.41"},
      "2031": {"custoBruto": "1069.48", "custoLiquido": "874.00", "creditos": {"IBSCBS": "119.88", "ICMS": "75.60"}, "precoEconomico": "1212.63", "noPreco": {"ICMS": "96.11"}, "porFora": {"IBS": "62.64", "CBS": "98.26"}, "totalNota": "1373.53", "lucro": "242.52", "compradorCredito": "257.01", "compradorCusto": "1116.52"},
      "2032": {"custoBruto": "1068.25", "custoLiquido": "868.00", "creditos": {"IBSCBS": "135.45", "ICMS": "64.80"}, "precoEconomico": "1184.61", "noPreco": {"ICMS": "79.69"}, "porFora": {"IBS": "82.65", "CBS": "97.24"}, "totalNota": "1364.50", "lucro": "236.92", "compradorCredito": "259.58", "compradorCusto": "1104.92"},
      "2033": {"custoBruto": "1060.80", "custoLiquido": "832.00", "creditos": {"IBSCBS": "228.80"}, "precoEconomico": "1040.00", "noPreco": {}, "porFora": {"IBS": "194.48", "CBS": "91.52"}, "totalNota": "1326.00", "lucro": "208.00", "compradorCredito": "286.00", "compradorCusto": "1040.00"},
    },
    porParcela: [
      {
        "hoje": {"custoBruto": "588.23", "custoLiquido": "524.70", "creditos": {"ICMS": "63.53"}, "precoEconomico": "889.22", "noPreco": {"ICMS": "160.06", "PISCOFINS": "26.61"}, "porFora": {}, "totalNota": "889.22", "lucro": "177.85", "compradorCredito": "160.06", "compradorCusto": "729.16"},
        "2026": {"custoBruto": "588.23", "custoLiquido": "524.70", "creditos": {"ICMS": "63.53"}, "precoEconomico": "889.22", "noPreco": {"ICMS": "160.06", "PISCOFINS": "26.61"}, "porFora": {}, "totalNota": "889.22", "lucro": "177.85", "compradorCredito": "160.06", "compradorCusto": "729.16"},
        "2027": {"custoBruto": "633.30", "custoLiquido": "524.70", "creditos": {"IBSCBS": "45.07", "ICMS": "63.53"}, "precoEconomico": "846.29", "noPreco": {"ICMS": "152.33"}, "porFora": {"IBS": "0.69", "CBS": "63.22"}, "totalNota": "910.20", "lucro": "169.26", "compradorCredito": "216.24", "compradorCusto": "693.96"},
        "2028": {"custoBruto": "633.30", "custoLiquido": "524.70", "creditos": {"IBSCBS": "45.07", "ICMS": "63.53"}, "precoEconomico": "846.29", "noPreco": {"ICMS": "152.33"}, "porFora": {"IBS": "0.69", "CBS": "63.22"}, "totalNota": "910.20", "lucro": "169.26", "compradorCredito": "216.24", "compradorCusto": "693.96"},
        "2029": {"custoBruto": "630.57", "custoLiquido": "521.17", "creditos": {"IBSCBS": "52.22", "ICMS": "57.18"}, "precoEconomico": "816.88", "noPreco": {"ICMS": "132.33"}, "porFora": {"IBS": "12.80", "CBS": "60.24"}, "totalNota": "889.92", "lucro": "163.38", "compradorCredito": "205.37", "compradorCusto": "684.55"},
        "2030": {"custoBruto": "629.83", "custoLiquido": "517.64", "creditos": {"IBSCBS": "61.37", "ICMS": "50.82"}, "precoEconomico": "789.09", "noPreco": {"ICMS": "113.63"}, "porFora": {"IBS": "25.26", "CBS": "59.44"}, "totalNota": "873.79", "lucro": "157.82", "compradorCredito": "198.33", "compradorCusto": "675.46"},
        "2031": {"custoBruto": "629.10", "custoLiquido": "514.11", "creditos": {"IBSCBS": "70.52", "ICMS": "44.47"}, "precoEconomico": "762.77", "noPreco": {"ICMS": "96.11"}, "porFora": {"IBS": "37.40", "CBS": "58.67"}, "totalNota": "858.84", "lucro": "152.55", "compradorCredito": "192.18", "compradorCusto": "666.66"},
        "2032": {"custoBruto": "628.38", "custoLiquido": "510.58", "creditos": {"IBSCBS": "79.68", "ICMS": "38.12"}, "precoEconomico": "737.83", "noPreco": {"ICMS": "79.69"}, "porFora": {"IBS": "49.23", "CBS": "57.92"}, "totalNota": "844.98", "lucro": "147.56", "compradorCredito": "186.84", "compradorCusto": "658.14"},
        "2033": {"custoBruto": "624.00", "custoLiquido": "489.41", "creditos": {"IBSCBS": "134.59"}, "precoEconomico": "611.76", "noPreco": {}, "porFora": {"IBS": "114.40", "CBS": "53.84"}, "totalNota": "780.00", "lucro": "122.35", "compradorCredito": "168.24", "compradorCusto": "611.76"},
      },
      {
        "hoje": {"custoBruto": "411.77", "custoLiquido": "367.30", "creditos": {"ICMS": "44.47"}, "precoEconomico": "481.07", "noPreco": {"ICMS": "0.00", "PISCOFINS": "17.56"}, "porFora": {}, "totalNota": "481.07", "lucro": "96.21", "compradorCredito": "0.00", "compradorCusto": "481.07"},
        "2026": {"custoBruto": "411.77", "custoLiquido": "367.30", "creditos": {"ICMS": "44.47"}, "precoEconomico": "481.07", "noPreco": {"ICMS": "0.00", "PISCOFINS": "17.56"}, "porFora": {}, "totalNota": "481.07", "lucro": "96.21", "compradorCredito": "0.00", "compradorCusto": "481.07"},
        "2027": {"custoBruto": "443.32", "custoLiquido": "367.30", "creditos": {"IBSCBS": "31.55", "ICMS": "44.47"}, "precoEconomico": "459.13", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "0.46", "CBS": "41.83"}, "totalNota": "501.42", "lucro": "91.83", "compradorCredito": "42.29", "compradorCusto": "459.13"},
        "2028": {"custoBruto": "443.32", "custoLiquido": "367.30", "creditos": {"IBSCBS": "31.55", "ICMS": "44.47"}, "precoEconomico": "459.13", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "0.46", "CBS": "41.83"}, "totalNota": "501.42", "lucro": "91.83", "compradorCredito": "42.29", "compradorCusto": "459.13"},
        "2029": {"custoBruto": "441.41", "custoLiquido": "364.83", "creditos": {"IBSCBS": "36.56", "ICMS": "40.02"}, "precoEconomico": "456.04", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "8.53", "CBS": "40.13"}, "totalNota": "504.70", "lucro": "91.21", "compradorCredito": "48.66", "compradorCusto": "456.04"},
        "2030": {"custoBruto": "440.90", "custoLiquido": "362.36", "creditos": {"IBSCBS": "42.96", "ICMS": "35.58"}, "precoEconomico": "452.95", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "16.94", "CBS": "39.86"}, "totalNota": "509.75", "lucro": "90.59", "compradorCredito": "56.80", "compradorCusto": "452.95"},
        "2031": {"custoBruto": "440.38", "custoLiquido": "359.89", "creditos": {"IBSCBS": "49.36", "ICMS": "31.13"}, "precoEconomico": "449.86", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "25.24", "CBS": "39.59"}, "totalNota": "514.69", "lucro": "89.97", "compradorCredito": "64.83", "compradorCusto": "449.86"},
        "2032": {"custoBruto": "439.87", "custoLiquido": "357.42", "creditos": {"IBSCBS": "55.77", "ICMS": "26.68"}, "precoEconomico": "446.78", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "33.42", "CBS": "39.32"}, "totalNota": "519.52", "lucro": "89.36", "compradorCredito": "72.74", "compradorCusto": "446.78"},
        "2033": {"custoBruto": "436.80", "custoLiquido": "342.59", "creditos": {"IBSCBS": "94.21"}, "precoEconomico": "428.24", "noPreco": {}, "porFora": {"IBS": "80.08", "CBS": "37.68"}, "totalNota": "546.00", "lucro": "85.65", "compradorCredito": "117.76", "compradorCusto": "428.24"},
      },
    ],
  },
}
