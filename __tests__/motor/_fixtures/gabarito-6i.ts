// GERADO por scratchpad/implementacao-6i/gabarito/sondas_6i.py — NÃO editar à mão.
// Os números saem do gabarito INDEPENDENTE da emenda 6i (Python, Fraction, derivado da lei e do texto da emenda;
// nada portado do motor). Cada cenário traz as LINHAS como o banco as entrega (snake_case, numeric em texto) e,
// por coluna (hoje, 2026…2033), o que o motor tem de devolver. Para mudar um número: mude o gabarito e gere de novo.
// Convenções do gabarito: meio para cima; um arredondamento por grandeza; tributo = coeficiente × preço EXATO;
// total da nota = preço + Σ por fora arredondados (D-6h-4); crédito = valor legal × fração, sendo valor legal a
// grandeza que já existe por si (ICMS destacado ou o que resta no ano; IBS/CBS pago) e, no PIS/COFINS pela
// base, base × alíquota × fração numa divisão só.

export interface ColunaEsperada6i {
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

export interface EsperadoCaso6i {
  /** o código da recusa, quando o cálculo não sai */
  erro?: string
  colunas?: Record<string, ColunaEsperada6i | null>
  /** caso com itens do orçamento: as colunas de cada item, na ordem */
  porParcela?: Array<Record<string, ColunaEsperada6i | null>>
}

export interface CasoGabarito6i {
  caso: Record<string, unknown>
  componentes: Array<Record<string, unknown>>
  parcelas?: Array<Record<string, unknown>> | null
}

/** IBS e CBS por ano (frações) — a premissa que a Calculadora falsa do teste devolve. */
export const PREMISSA_6I: Record<string, { cbs: string; ibs: string }> = {
  "2027": {"cbs": "0.0911", "ibs": "0.001"},
  "2028": {"cbs": "0.0911", "ibs": "0.001"},
  "2029": {"cbs": "0.088", "ibs": "0.0187"},
  "2030": {"cbs": "0.088", "ibs": "0.0374"},
  "2031": {"cbs": "0.088", "ibs": "0.0561"},
  "2032": {"cbs": "0.088", "ibs": "0.0748"},
  "2033": {"cbs": "0.088", "ibs": "0.187"},
}

export const CASOS_6I: Record<string, CasoGabarito6i> = {
  "total-servico-cumulativo": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_invoice_total", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05", "preco_hoje": "100000.00"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "90000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "custo"},
    ],
  },
  "preco-servico-cumulativo": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_price", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05", "preco_hoje": "100000.00"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "90000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "custo"},
    ],
  },
  "total-servico-fornecedor-com-pis": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_invoice_total", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05", "preco_hoje": "100000.00"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "90000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"pis": "585.00", "cofins": "2700.00"}, "com_ibscbs": false, "descricao": "custo"},
    ],
  },
  "total-servico-comercial": {
    caso: {"comissao_rate": "0.05", "taxa_financeira_rate": "0.023", "rateio_fixas_rate": "0.081", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_invoice_total", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05", "preco_hoje": "12345.67", "is_rate": "0.01"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "4321.09", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "custo"},
    ],
  },
  "total-comercio-presumido": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_invoice_total", "regime_vendedor": "PRESUMIDO", "naturezas": ["revenda"], "icms_saida_rate": "0.18", "preco_hoje": "1999.99"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "1100.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "198.00", "pis": "18.15", "cofins": "83.60"}, "com_ibscbs": false, "descricao": "mercadoria"},
    ],
  },
  "total-comercio-real-b2c": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2c", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_invoice_total", "regime_vendedor": "REAL", "pis_cofins_regime": "nao_cumulativo", "naturezas": ["revenda"], "icms_saida_rate": "0.17", "preco_hoje": "799.90"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "500.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "85.00", "pis": "8.25", "cofins": "38.00"}, "com_ibscbs": false, "descricao": "mercadoria"},
    ],
  },
  "total-industria-ipi": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": true, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_invoice_total", "regime_vendedor": "PRESUMIDO", "naturezas": ["fabricacao"], "icms_saida_rate": "0.12", "ipi_saida_rate": "0.10", "preco_hoje": "2500.00"},
    componentes: [
      {"tipo": "insumo", "valor_bruto": "1100.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "120.00", "ipi": "100.00", "pis": "16.50", "cofins": "76.00"}, "com_ibscbs": false, "descricao": "aço"},
    ],
  },
  "total-industria-ipi-consumidor": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2c", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_invoice_total", "regime_vendedor": "PRESUMIDO", "naturezas": ["fabricacao"], "icms_saida_rate": "0.12", "ipi_saida_rate": "0.10", "preco_hoje": "2500.00"},
    componentes: [
      {"tipo": "insumo", "valor_bruto": "1100.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "120.00", "ipi": "100.00", "pis": "16.50", "cofins": "76.00"}, "com_ibscbs": false, "descricao": "aço"},
    ],
  },
  "total-industria-substituta": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_invoice_total", "regime_vendedor": "PRESUMIDO", "naturezas": ["fabricacao"], "icms_saida_rate": "0.12", "ipi_saida_rate": "0.10", "preco_hoje": "2500.00", "regime_da_saida": "st", "mva_st_rate": "0.40", "icms_interno_destino_rate": "0.18"},
    componentes: [
      {"tipo": "insumo", "valor_bruto": "1100.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "120.00", "ipi": "100.00", "pis": "16.50", "cofins": "76.00"}, "com_ibscbs": false, "descricao": "aço"},
    ],
  },
  "total-revenda-st-fora-da-base": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_invoice_total", "regime_vendedor": "PRESUMIDO", "naturezas": ["revenda"], "icms_saida_rate": "0.18", "regime_da_saida": "st", "pis_cofins_sem_icms_st": true, "preco_hoje": "1800.00"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "st", "tributos_json": {"icms_st": "150.00", "pis": "6.50", "cofins": "30.00"}, "com_ibscbs": false, "descricao": "mercadoria ST"},
    ],
  },
  "total-abaixo-do-st": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_invoice_total", "regime_vendedor": "PRESUMIDO", "naturezas": ["revenda"], "regime_da_saida": "st", "pis_cofins_sem_icms_st": true, "preco_hoje": "100.00"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "st", "tributos_json": {"icms_st": "150.00"}, "com_ibscbs": false, "descricao": "mercadoria ST"},
    ],
  },
  "total-simples-por-fora": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_invoice_total", "regime_vendedor": "SIMPLES", "simples_anexo": "III", "simples_rbt12": "900000.00", "naturezas": ["servico"], "iss_saida_rate": "0.05", "simples_modo_reforma": "por_fora", "preco_hoje": "5000.00"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "3000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "custo"},
    ],
  },
  "total-simples-por-dentro": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_invoice_total", "regime_vendedor": "SIMPLES", "simples_anexo": "III", "simples_rbt12": "900000.00", "naturezas": ["servico"], "iss_saida_rate": "0.05", "simples_modo_reforma": "por_dentro", "preco_hoje": "5000.00"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "3000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "custo"},
    ],
  },
  "total-centavos-1": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_invoice_total", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05", "preco_hoje": "0.07"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "1.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "custo"},
    ],
  },
  "total-centavos-2": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_invoice_total", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05", "preco_hoje": "0.99"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "1.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "custo"},
    ],
  },
  "total-centavos-3": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_invoice_total", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05", "preco_hoje": "1.00"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "1.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "custo"},
    ],
  },
  "total-centavos-4": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_invoice_total", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05", "preco_hoje": "10.01"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "1.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "custo"},
    ],
  },
  "total-centavos-5": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_invoice_total", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05", "preco_hoje": "33.33"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "1.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "custo"},
    ],
  },
  "total-centavos-6": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_invoice_total", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05", "preco_hoje": "1234567.89"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "1.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "custo"},
    ],
  },
  "total-orcamento-misto": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_invoice_total", "regime_vendedor": "PRESUMIDO", "naturezas": ["revenda", "servico"], "icms_saida_rate": "0.18", "iss_saida_rate": "0.05", "enquadramento_misto": "bases_separadas_lc116_ressalva", "preco_hoje": "9000.00"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "4000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "720.00", "pis": "66.00", "cofins": "304.00"}, "com_ibscbs": false, "descricao": "máquina", "natureza_destino": ["revenda"]},
      {"tipo": "servico_tomado", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "técnico", "natureza_destino": ["servico"]},
      {"tipo": "servico_tomado", "valor_bruto": "333.33", "fornecedor_regime": "SIMPLES_POR_DENTRO", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "frete comum", "natureza_destino": ["revenda", "servico"], "fornecedor_simples_anexo": "III", "fornecedor_simples_rbt12": "250000.00"},
    ],
    parcelas: [
      {"natureza": "revenda", "descricao": "máquina", "preco_hoje": "6500.00"},
      {"natureza": "servico", "descricao": "instalação", "preco_hoje": "2500.00"},
    ],
  },
  "compra-simples-sem-dados": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "10000.00", "fornecedor_regime": "SIMPLES_POR_DENTRO", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "compra do Simples"},
    ],
  },
  "compra-simples-I-f1": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "10000.00", "fornecedor_regime": "SIMPLES_POR_DENTRO", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "compra do Simples", "fornecedor_simples_anexo": "I", "fornecedor_simples_rbt12": "180000.00"},
    ],
  },
  "compra-simples-I-f2": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "10000.00", "fornecedor_regime": "SIMPLES_POR_DENTRO", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "compra do Simples", "fornecedor_simples_anexo": "I", "fornecedor_simples_rbt12": "250000.00"},
    ],
  },
  "compra-simples-I-f3": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "10000.00", "fornecedor_regime": "SIMPLES_POR_DENTRO", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "compra do Simples", "fornecedor_simples_anexo": "I", "fornecedor_simples_rbt12": "720000.00"},
    ],
  },
  "compra-simples-I-f4": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "10000.00", "fornecedor_regime": "SIMPLES_POR_DENTRO", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "compra do Simples", "fornecedor_simples_anexo": "I", "fornecedor_simples_rbt12": "1234567.89"},
    ],
  },
  "compra-simples-I-f5": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "10000.00", "fornecedor_regime": "SIMPLES_POR_DENTRO", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "compra do Simples", "fornecedor_simples_anexo": "I", "fornecedor_simples_rbt12": "1800000.01"},
    ],
  },
  "compra-simples-I-f5-topo": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "10000.00", "fornecedor_regime": "SIMPLES_POR_DENTRO", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "compra do Simples", "fornecedor_simples_anexo": "I", "fornecedor_simples_rbt12": "3600000.00"},
    ],
  },
  "compra-simples-I-f6": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "10000.00", "fornecedor_regime": "SIMPLES_POR_DENTRO", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "compra do Simples", "fornecedor_simples_anexo": "I", "fornecedor_simples_rbt12": "4800000.00"},
    ],
  },
  "compra-simples-II-f1": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "10000.00", "fornecedor_regime": "SIMPLES_POR_DENTRO", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "compra do Simples", "fornecedor_simples_anexo": "II", "fornecedor_simples_rbt12": "180000.00"},
    ],
  },
  "compra-simples-II-f2": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "10000.00", "fornecedor_regime": "SIMPLES_POR_DENTRO", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "compra do Simples", "fornecedor_simples_anexo": "II", "fornecedor_simples_rbt12": "250000.00"},
    ],
  },
  "compra-simples-II-f3": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "10000.00", "fornecedor_regime": "SIMPLES_POR_DENTRO", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "compra do Simples", "fornecedor_simples_anexo": "II", "fornecedor_simples_rbt12": "720000.00"},
    ],
  },
  "compra-simples-II-f4": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "10000.00", "fornecedor_regime": "SIMPLES_POR_DENTRO", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "compra do Simples", "fornecedor_simples_anexo": "II", "fornecedor_simples_rbt12": "1234567.89"},
    ],
  },
  "compra-simples-II-f5": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "10000.00", "fornecedor_regime": "SIMPLES_POR_DENTRO", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "compra do Simples", "fornecedor_simples_anexo": "II", "fornecedor_simples_rbt12": "1800000.01"},
    ],
  },
  "compra-simples-II-f5-topo": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "10000.00", "fornecedor_regime": "SIMPLES_POR_DENTRO", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "compra do Simples", "fornecedor_simples_anexo": "II", "fornecedor_simples_rbt12": "3600000.00"},
    ],
  },
  "compra-simples-II-f6": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "10000.00", "fornecedor_regime": "SIMPLES_POR_DENTRO", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "compra do Simples", "fornecedor_simples_anexo": "II", "fornecedor_simples_rbt12": "4800000.00"},
    ],
  },
  "compra-simples-III-f1": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "10000.00", "fornecedor_regime": "SIMPLES_POR_DENTRO", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "compra do Simples", "fornecedor_simples_anexo": "III", "fornecedor_simples_rbt12": "180000.00"},
    ],
  },
  "compra-simples-III-f2": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "10000.00", "fornecedor_regime": "SIMPLES_POR_DENTRO", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "compra do Simples", "fornecedor_simples_anexo": "III", "fornecedor_simples_rbt12": "250000.00"},
    ],
  },
  "compra-simples-III-f3": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "10000.00", "fornecedor_regime": "SIMPLES_POR_DENTRO", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "compra do Simples", "fornecedor_simples_anexo": "III", "fornecedor_simples_rbt12": "720000.00"},
    ],
  },
  "compra-simples-III-f4": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "10000.00", "fornecedor_regime": "SIMPLES_POR_DENTRO", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "compra do Simples", "fornecedor_simples_anexo": "III", "fornecedor_simples_rbt12": "1234567.89"},
    ],
  },
  "compra-simples-III-f5": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "10000.00", "fornecedor_regime": "SIMPLES_POR_DENTRO", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "compra do Simples", "fornecedor_simples_anexo": "III", "fornecedor_simples_rbt12": "1800000.01"},
    ],
  },
  "compra-simples-III-f5-topo": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "10000.00", "fornecedor_regime": "SIMPLES_POR_DENTRO", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "compra do Simples", "fornecedor_simples_anexo": "III", "fornecedor_simples_rbt12": "3600000.00"},
    ],
  },
  "compra-simples-III-f6": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "10000.00", "fornecedor_regime": "SIMPLES_POR_DENTRO", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "compra do Simples", "fornecedor_simples_anexo": "III", "fornecedor_simples_rbt12": "4800000.00"},
    ],
  },
  "compra-simples-IV-f1": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "10000.00", "fornecedor_regime": "SIMPLES_POR_DENTRO", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "compra do Simples", "fornecedor_simples_anexo": "IV", "fornecedor_simples_rbt12": "180000.00"},
    ],
  },
  "compra-simples-IV-f2": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "10000.00", "fornecedor_regime": "SIMPLES_POR_DENTRO", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "compra do Simples", "fornecedor_simples_anexo": "IV", "fornecedor_simples_rbt12": "250000.00"},
    ],
  },
  "compra-simples-IV-f3": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "10000.00", "fornecedor_regime": "SIMPLES_POR_DENTRO", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "compra do Simples", "fornecedor_simples_anexo": "IV", "fornecedor_simples_rbt12": "720000.00"},
    ],
  },
  "compra-simples-IV-f4": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "10000.00", "fornecedor_regime": "SIMPLES_POR_DENTRO", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "compra do Simples", "fornecedor_simples_anexo": "IV", "fornecedor_simples_rbt12": "1234567.89"},
    ],
  },
  "compra-simples-IV-f5": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "10000.00", "fornecedor_regime": "SIMPLES_POR_DENTRO", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "compra do Simples", "fornecedor_simples_anexo": "IV", "fornecedor_simples_rbt12": "1800000.01"},
    ],
  },
  "compra-simples-IV-f5-topo": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "10000.00", "fornecedor_regime": "SIMPLES_POR_DENTRO", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "compra do Simples", "fornecedor_simples_anexo": "IV", "fornecedor_simples_rbt12": "3600000.00"},
    ],
  },
  "compra-simples-IV-f6": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "10000.00", "fornecedor_regime": "SIMPLES_POR_DENTRO", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "compra do Simples", "fornecedor_simples_anexo": "IV", "fornecedor_simples_rbt12": "4800000.00"},
    ],
  },
  "compra-simples-V-f1": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "10000.00", "fornecedor_regime": "SIMPLES_POR_DENTRO", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "compra do Simples", "fornecedor_simples_anexo": "V", "fornecedor_simples_rbt12": "180000.00"},
    ],
  },
  "compra-simples-V-f2": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "10000.00", "fornecedor_regime": "SIMPLES_POR_DENTRO", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "compra do Simples", "fornecedor_simples_anexo": "V", "fornecedor_simples_rbt12": "250000.00"},
    ],
  },
  "compra-simples-V-f3": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "10000.00", "fornecedor_regime": "SIMPLES_POR_DENTRO", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "compra do Simples", "fornecedor_simples_anexo": "V", "fornecedor_simples_rbt12": "720000.00"},
    ],
  },
  "compra-simples-V-f4": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "10000.00", "fornecedor_regime": "SIMPLES_POR_DENTRO", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "compra do Simples", "fornecedor_simples_anexo": "V", "fornecedor_simples_rbt12": "1234567.89"},
    ],
  },
  "compra-simples-V-f5": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "10000.00", "fornecedor_regime": "SIMPLES_POR_DENTRO", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "compra do Simples", "fornecedor_simples_anexo": "V", "fornecedor_simples_rbt12": "1800000.01"},
    ],
  },
  "compra-simples-V-f5-topo": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "10000.00", "fornecedor_regime": "SIMPLES_POR_DENTRO", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "compra do Simples", "fornecedor_simples_anexo": "V", "fornecedor_simples_rbt12": "3600000.00"},
    ],
  },
  "compra-simples-V-f6": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "10000.00", "fornecedor_regime": "SIMPLES_POR_DENTRO", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "compra do Simples", "fornecedor_simples_anexo": "V", "fornecedor_simples_rbt12": "4800000.00"},
    ],
  },
  "compra-simples-metade": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "10000.00", "fornecedor_regime": "SIMPLES_POR_DENTRO", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "compra do Simples", "credito_ibscbs_frac": "0.5", "fornecedor_simples_anexo": "III", "fornecedor_simples_rbt12": "900000.00"},
    ],
  },
  "compra-simples-nao": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "10000.00", "fornecedor_regime": "SIMPLES_POR_DENTRO", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "compra do Simples", "creditavel_reforma_override": false, "fornecedor_simples_anexo": "III", "fornecedor_simples_rbt12": "900000.00"},
    ],
  },
  "compra-simples-sim": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "10000.00", "fornecedor_regime": "SIMPLES_POR_DENTRO", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "compra do Simples", "creditavel_reforma_override": true, "fornecedor_simples_anexo": "III", "fornecedor_simples_rbt12": "900000.00"},
    ],
  },
  "compra-simples-vendedor-por-dentro": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "SIMPLES", "simples_anexo": "III", "simples_rbt12": "900000.00", "naturezas": ["servico"], "iss_saida_rate": "0.05", "simples_modo_reforma": "por_dentro"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "10000.00", "fornecedor_regime": "SIMPLES_POR_DENTRO", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "compra do Simples", "creditavel_reforma_override": true, "fornecedor_simples_anexo": "III", "fornecedor_simples_rbt12": "900000.00"},
    ],
  },
  "compra-simples-despesa": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05"},
    componentes: [
      {"tipo": "despesa_direta", "valor_bruto": "10000.00", "fornecedor_regime": "SIMPLES_POR_DENTRO", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": true, "descricao": "compra do Simples", "fornecedor_simples_anexo": "V", "fornecedor_simples_rbt12": "600000.00"},
    ],
  },
  "compra-regular-com-resto": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "10000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "compra do Simples", "fornecedor_simples_anexo": "III", "fornecedor_simples_rbt12": "900000.00"},
    ],
  },
  "compra-simples-por-fora": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "10000.00", "fornecedor_regime": "SIMPLES_POR_FORA", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "compra do Simples", "fornecedor_simples_anexo": "III", "fornecedor_simples_rbt12": "900000.00"},
    ],
  },
  "compra-simples-icms": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "PRESUMIDO", "naturezas": ["revenda"], "icms_saida_rate": "0.18"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "10000.00", "fornecedor_regime": "SIMPLES_POR_DENTRO", "regime_item": "normal", "tributos_json": {"icms": "250.00"}, "com_ibscbs": false, "descricao": "compra do Simples", "fornecedor_simples_anexo": "I", "fornecedor_simples_rbt12": "500000.00"},
    ],
  },
  "fracao-do-caso-sem-efeito": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "0.10", "objetivo": "keep_margin_percent", "regime_vendedor": "REAL", "pis_cofins_regime": "cumulativo", "naturezas": ["servico"], "iss_saida_rate": "0.05"},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "10000.00", "fornecedor_regime": "SIMPLES_POR_DENTRO", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "compra do Simples", "fornecedor_simples_anexo": "III", "fornecedor_simples_rbt12": "900000.00"},
    ],
  },
  "cliente-simples-I": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "SIMPLES", "simples_modo_reforma": "por_dentro", "simples_anexo": "I", "simples_rbt12": "1000000.00", "naturezas": ["revenda"]},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "180.00"}, "com_ibscbs": false, "descricao": "mercadoria"},
    ],
  },
  "cliente-simples-I-st": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "SIMPLES", "simples_modo_reforma": "por_dentro", "simples_anexo": "I", "simples_rbt12": "1000000.00", "naturezas": ["revenda"], "regime_da_saida": "st"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "180.00"}, "com_ibscbs": false, "descricao": "mercadoria"},
    ],
  },
  "cliente-simples-I-mono": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "SIMPLES", "simples_modo_reforma": "por_dentro", "simples_anexo": "I", "simples_rbt12": "1000000.00", "naturezas": ["revenda"], "regime_da_saida": "monofasico"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "180.00"}, "com_ibscbs": false, "descricao": "mercadoria"},
    ],
  },
  "cliente-simples-II": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "SIMPLES", "simples_modo_reforma": "por_dentro", "simples_anexo": "II", "simples_rbt12": "2000000.00", "naturezas": ["fabricacao"]},
    componentes: [
      {"tipo": "insumo", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "180.00"}, "com_ibscbs": false, "descricao": "mercadoria"},
    ],
  },
  "cliente-simples-III-teto": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "SIMPLES", "simples_modo_reforma": "por_dentro", "simples_anexo": "III", "simples_rbt12": "3500000.00", "naturezas": ["servico"]},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "90000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "custo"},
    ],
  },
  "cliente-simples-IV-teto": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "SIMPLES", "simples_modo_reforma": "por_dentro", "simples_anexo": "IV", "simples_rbt12": "3000000.00", "naturezas": ["servico"]},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "90000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "custo"},
    ],
  },
  "cliente-simples-I-sublimite": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "SIMPLES", "simples_modo_reforma": "por_dentro", "simples_anexo": "I", "simples_rbt12": "4000000.00", "naturezas": ["revenda"], "icms_saida_rate": "0.17"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "180.00"}, "com_ibscbs": false, "descricao": "mercadoria"},
    ],
  },
  "das-dentro-margem-normal": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "SIMPLES", "simples_modo_reforma": "por_dentro", "simples_rbt12": "1800000.00", "simples_anexo": "I", "naturezas": ["revenda"]},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "180.00"}, "com_ibscbs": false, "descricao": "mercadoria"},
    ],
  },
  "das-dentro-margem-st": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "SIMPLES", "simples_modo_reforma": "por_dentro", "simples_rbt12": "1800000.00", "simples_anexo": "I", "naturezas": ["revenda"], "regime_da_saida": "st"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "180.00"}, "com_ibscbs": false, "descricao": "mercadoria"},
    ],
  },
  "das-dentro-margem-mono": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "SIMPLES", "simples_modo_reforma": "por_dentro", "simples_rbt12": "1800000.00", "simples_anexo": "I", "naturezas": ["revenda"], "regime_da_saida": "monofasico"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "180.00"}, "com_ibscbs": false, "descricao": "mercadoria"},
    ],
  },
  "das-dentro-margem-II-f1": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "SIMPLES", "simples_modo_reforma": "por_dentro", "simples_rbt12": "180000.00", "simples_anexo": "II", "naturezas": ["fabricacao"]},
    componentes: [
      {"tipo": "insumo", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "180.00"}, "com_ibscbs": false, "descricao": "mercadoria"},
    ],
  },
  "das-dentro-margem-II-f6": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "SIMPLES", "simples_modo_reforma": "por_dentro", "simples_rbt12": "4200000.00", "simples_anexo": "II", "naturezas": ["fabricacao"], "icms_saida_rate": "0.17"},
    componentes: [
      {"tipo": "insumo", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "180.00"}, "com_ibscbs": false, "descricao": "mercadoria"},
    ],
  },
  "das-dentro-margem-III-teto": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "SIMPLES", "simples_modo_reforma": "por_dentro", "simples_rbt12": "3600000.00", "naturezas": ["servico"], "simples_anexo": "III"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "180.00"}, "com_ibscbs": false, "descricao": "mercadoria"},
    ],
  },
  "das-dentro-margem-IV-teto": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "SIMPLES", "simples_modo_reforma": "por_dentro", "simples_rbt12": "3600000.00", "naturezas": ["servico"], "simples_anexo": "IV"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "180.00"}, "com_ibscbs": false, "descricao": "mercadoria"},
    ],
  },
  "das-dentro-total-normal": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_invoice_total", "regime_vendedor": "SIMPLES", "simples_modo_reforma": "por_dentro", "preco_hoje": "10000.00", "simples_rbt12": "1800000.00", "simples_anexo": "I", "naturezas": ["revenda"]},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "180.00"}, "com_ibscbs": false, "descricao": "mercadoria"},
    ],
  },
  "das-dentro-total-st": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_invoice_total", "regime_vendedor": "SIMPLES", "simples_modo_reforma": "por_dentro", "preco_hoje": "10000.00", "simples_rbt12": "1800000.00", "simples_anexo": "I", "naturezas": ["revenda"], "regime_da_saida": "st"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "180.00"}, "com_ibscbs": false, "descricao": "mercadoria"},
    ],
  },
  "das-dentro-total-mono": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_invoice_total", "regime_vendedor": "SIMPLES", "simples_modo_reforma": "por_dentro", "preco_hoje": "10000.00", "simples_rbt12": "1800000.00", "simples_anexo": "I", "naturezas": ["revenda"], "regime_da_saida": "monofasico"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "180.00"}, "com_ibscbs": false, "descricao": "mercadoria"},
    ],
  },
  "das-dentro-total-II-f1": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_invoice_total", "regime_vendedor": "SIMPLES", "simples_modo_reforma": "por_dentro", "preco_hoje": "10000.00", "simples_rbt12": "180000.00", "simples_anexo": "II", "naturezas": ["fabricacao"]},
    componentes: [
      {"tipo": "insumo", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "180.00"}, "com_ibscbs": false, "descricao": "mercadoria"},
    ],
  },
  "das-dentro-total-II-f6": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_invoice_total", "regime_vendedor": "SIMPLES", "simples_modo_reforma": "por_dentro", "preco_hoje": "10000.00", "simples_rbt12": "4200000.00", "simples_anexo": "II", "naturezas": ["fabricacao"], "icms_saida_rate": "0.17"},
    componentes: [
      {"tipo": "insumo", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "180.00"}, "com_ibscbs": false, "descricao": "mercadoria"},
    ],
  },
  "das-dentro-total-III-teto": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_invoice_total", "regime_vendedor": "SIMPLES", "simples_modo_reforma": "por_dentro", "preco_hoje": "10000.00", "simples_rbt12": "3600000.00", "naturezas": ["servico"], "simples_anexo": "III"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "180.00"}, "com_ibscbs": false, "descricao": "mercadoria"},
    ],
  },
  "das-dentro-total-IV-teto": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_invoice_total", "regime_vendedor": "SIMPLES", "simples_modo_reforma": "por_dentro", "preco_hoje": "10000.00", "simples_rbt12": "3600000.00", "naturezas": ["servico"], "simples_anexo": "IV"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "180.00"}, "com_ibscbs": false, "descricao": "mercadoria"},
    ],
  },
  "das-fora-margem-normal": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "SIMPLES", "simples_modo_reforma": "por_fora", "simples_rbt12": "1800000.00", "simples_anexo": "I", "naturezas": ["revenda"]},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "180.00"}, "com_ibscbs": false, "descricao": "mercadoria"},
    ],
  },
  "das-fora-margem-st": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "SIMPLES", "simples_modo_reforma": "por_fora", "simples_rbt12": "1800000.00", "simples_anexo": "I", "naturezas": ["revenda"], "regime_da_saida": "st"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "180.00"}, "com_ibscbs": false, "descricao": "mercadoria"},
    ],
  },
  "das-fora-margem-mono": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "SIMPLES", "simples_modo_reforma": "por_fora", "simples_rbt12": "1800000.00", "simples_anexo": "I", "naturezas": ["revenda"], "regime_da_saida": "monofasico"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "180.00"}, "com_ibscbs": false, "descricao": "mercadoria"},
    ],
  },
  "das-fora-margem-II-f1": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "SIMPLES", "simples_modo_reforma": "por_fora", "simples_rbt12": "180000.00", "simples_anexo": "II", "naturezas": ["fabricacao"]},
    componentes: [
      {"tipo": "insumo", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "180.00"}, "com_ibscbs": false, "descricao": "mercadoria"},
    ],
  },
  "das-fora-margem-II-f6": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "SIMPLES", "simples_modo_reforma": "por_fora", "simples_rbt12": "4200000.00", "simples_anexo": "II", "naturezas": ["fabricacao"], "icms_saida_rate": "0.17"},
    componentes: [
      {"tipo": "insumo", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "180.00"}, "com_ibscbs": false, "descricao": "mercadoria"},
    ],
  },
  "das-fora-margem-III-teto": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "SIMPLES", "simples_modo_reforma": "por_fora", "simples_rbt12": "3600000.00", "naturezas": ["servico"], "simples_anexo": "III"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "180.00"}, "com_ibscbs": false, "descricao": "mercadoria"},
    ],
  },
  "das-fora-margem-IV-teto": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "SIMPLES", "simples_modo_reforma": "por_fora", "simples_rbt12": "3600000.00", "naturezas": ["servico"], "simples_anexo": "IV"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "180.00"}, "com_ibscbs": false, "descricao": "mercadoria"},
    ],
  },
  "das-fora-total-normal": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_invoice_total", "regime_vendedor": "SIMPLES", "simples_modo_reforma": "por_fora", "preco_hoje": "10000.00", "simples_rbt12": "1800000.00", "simples_anexo": "I", "naturezas": ["revenda"]},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "180.00"}, "com_ibscbs": false, "descricao": "mercadoria"},
    ],
  },
  "das-fora-total-st": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_invoice_total", "regime_vendedor": "SIMPLES", "simples_modo_reforma": "por_fora", "preco_hoje": "10000.00", "simples_rbt12": "1800000.00", "simples_anexo": "I", "naturezas": ["revenda"], "regime_da_saida": "st"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "180.00"}, "com_ibscbs": false, "descricao": "mercadoria"},
    ],
  },
  "das-fora-total-mono": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_invoice_total", "regime_vendedor": "SIMPLES", "simples_modo_reforma": "por_fora", "preco_hoje": "10000.00", "simples_rbt12": "1800000.00", "simples_anexo": "I", "naturezas": ["revenda"], "regime_da_saida": "monofasico"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "180.00"}, "com_ibscbs": false, "descricao": "mercadoria"},
    ],
  },
  "das-fora-total-II-f1": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_invoice_total", "regime_vendedor": "SIMPLES", "simples_modo_reforma": "por_fora", "preco_hoje": "10000.00", "simples_rbt12": "180000.00", "simples_anexo": "II", "naturezas": ["fabricacao"]},
    componentes: [
      {"tipo": "insumo", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "180.00"}, "com_ibscbs": false, "descricao": "mercadoria"},
    ],
  },
  "das-fora-total-II-f6": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_invoice_total", "regime_vendedor": "SIMPLES", "simples_modo_reforma": "por_fora", "preco_hoje": "10000.00", "simples_rbt12": "4200000.00", "simples_anexo": "II", "naturezas": ["fabricacao"], "icms_saida_rate": "0.17"},
    componentes: [
      {"tipo": "insumo", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "180.00"}, "com_ibscbs": false, "descricao": "mercadoria"},
    ],
  },
  "das-fora-total-III-teto": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_invoice_total", "regime_vendedor": "SIMPLES", "simples_modo_reforma": "por_fora", "preco_hoje": "10000.00", "simples_rbt12": "3600000.00", "naturezas": ["servico"], "simples_anexo": "III"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "180.00"}, "com_ibscbs": false, "descricao": "mercadoria"},
    ],
  },
  "das-fora-total-IV-teto": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_invoice_total", "regime_vendedor": "SIMPLES", "simples_modo_reforma": "por_fora", "preco_hoje": "10000.00", "simples_rbt12": "3600000.00", "naturezas": ["servico"], "simples_anexo": "IV"},
    componentes: [
      {"tipo": "mercadoria_revenda", "valor_bruto": "1000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {"icms": "180.00"}, "com_ibscbs": false, "descricao": "mercadoria"},
    ],
  },
  "cliente-simples-b2c": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2c", "cliente_regime": "REGULAR", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "SIMPLES", "simples_modo_reforma": "por_dentro", "simples_anexo": "III", "simples_rbt12": "900000.00", "naturezas": ["servico"]},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "90000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "custo"},
    ],
  },
  "cliente-do-simples": {
    caso: {"comissao_rate": "0", "taxa_financeira_rate": "0", "rateio_fixas_rate": "0", "margem_alvo_rate": "0.20", "cliente_tipo": "b2b", "cliente_regime": "SIMPLES", "cliente_credita_pis_cofins": false, "repasse_fornecedor_frac": "1", "credito_comprador_frac": "1", "objetivo": "keep_margin_percent", "regime_vendedor": "SIMPLES", "simples_modo_reforma": "por_dentro", "simples_anexo": "III", "simples_rbt12": "900000.00", "naturezas": ["servico"]},
    componentes: [
      {"tipo": "servico_tomado", "valor_bruto": "90000.00", "fornecedor_regime": "REGULAR", "regime_item": "normal", "tributos_json": {}, "com_ibscbs": false, "descricao": "custo"},
    ],
  },
}

export const ESPERADO_6I: Record<string, EsperadoCaso6i> = {
  "total-servico-cumulativo": {
    colunas: {
      "hoje": {"custoBruto": "90000.00", "custoLiquido": "90000.00", "creditos": {}, "precoEconomico": "100000.00", "noPreco": {"ISS": "5000.00", "PISCOFINS": "3650.00"}, "porFora": {}, "totalNota": "100000.00", "lucro": "1350.00", "compradorCredito": "0.00", "compradorCusto": "100000.00"},
      "2026": {"custoBruto": "90000.00", "custoLiquido": "90000.00", "creditos": {}, "precoEconomico": "100000.00", "noPreco": {"ISS": "5000.00", "PISCOFINS": "3650.00"}, "porFora": {}, "totalNota": "100000.00", "lucro": "1350.00", "compradorCredito": "0.00", "compradorCusto": "100000.00"},
      "2027": {"custoBruto": "98289.00", "custoLiquido": "90000.00", "creditos": {"IBSCBS": "8289.00"}, "precoEconomico": "91954.44", "noPreco": {"ISS": "4597.72"}, "porFora": {"IBS": "87.36", "CBS": "7958.20"}, "totalNota": "100000.00", "lucro": "-2643.28", "compradorCredito": "8045.56", "compradorCusto": "91954.44"},
      "2028": {"custoBruto": "98289.00", "custoLiquido": "90000.00", "creditos": {"IBSCBS": "8289.00"}, "precoEconomico": "91954.44", "noPreco": {"ISS": "4597.72"}, "porFora": {"IBS": "87.36", "CBS": "7958.20"}, "totalNota": "100000.00", "lucro": "-2643.28", "compradorCredito": "8045.56", "compradorCusto": "91954.44"},
      "2029": {"custoBruto": "99603.00", "custoLiquido": "90000.00", "creditos": {"IBSCBS": "9603.00"}, "precoEconomico": "90752.46", "noPreco": {"ISS": "4083.86"}, "porFora": {"IBS": "1620.70", "CBS": "7626.84"}, "totalNota": "100000.00", "lucro": "-3331.40", "compradorCredito": "9247.54", "compradorCusto": "90752.46"},
      "2030": {"custoBruto": "101286.00", "custoLiquido": "90000.00", "creditos": {"IBSCBS": "11286.00"}, "precoEconomico": "89255.11", "noPreco": {"ISS": "3570.20"}, "porFora": {"IBS": "3204.62", "CBS": "7540.27"}, "totalNota": "100000.00", "lucro": "-4315.09", "compradorCredito": "10744.89", "compradorCusto": "89255.11"},
      "2031": {"custoBruto": "102969.00", "custoLiquido": "90000.00", "creditos": {"IBSCBS": "12969.00"}, "precoEconomico": "87791.96", "noPreco": {"ISS": "3072.72"}, "porFora": {"IBS": "4752.75", "CBS": "7455.29"}, "totalNota": "100000.00", "lucro": "-5280.76", "compradorCredito": "12208.04", "compradorCusto": "87791.96"},
      "2032": {"custoBruto": "104652.00", "custoLiquido": "90000.00", "creditos": {"IBSCBS": "14652.00"}, "precoEconomico": "86362.06", "noPreco": {"ISS": "2590.86"}, "porFora": {"IBS": "6266.08", "CBS": "7371.86"}, "totalNota": "100000.00", "lucro": "-6228.80", "compradorCredito": "13637.94", "compradorCusto": "86362.06"},
      "2033": {"custoBruto": "114750.00", "custoLiquido": "90000.00", "creditos": {"IBSCBS": "24750.00"}, "precoEconomico": "78431.37", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "14666.67", "CBS": "6901.96"}, "totalNota": "100000.00", "lucro": "-11568.63", "compradorCredito": "21568.63", "compradorCusto": "78431.37"},
    },
  },
  "preco-servico-cumulativo": {
    colunas: {
      "hoje": {"custoBruto": "90000.00", "custoLiquido": "90000.00", "creditos": {}, "precoEconomico": "100000.00", "noPreco": {"ISS": "5000.00", "PISCOFINS": "3650.00"}, "porFora": {}, "totalNota": "100000.00", "lucro": "1350.00", "compradorCredito": "0.00", "compradorCusto": "100000.00"},
      "2026": {"custoBruto": "90000.00", "custoLiquido": "90000.00", "creditos": {}, "precoEconomico": "100000.00", "noPreco": {"ISS": "5000.00", "PISCOFINS": "3650.00"}, "porFora": {}, "totalNota": "100000.00", "lucro": "1350.00", "compradorCredito": "0.00", "compradorCusto": "100000.00"},
      "2027": {"custoBruto": "98289.00", "custoLiquido": "90000.00", "creditos": {"IBSCBS": "8289.00"}, "precoEconomico": "100000.00", "noPreco": {"ISS": "5000.00"}, "porFora": {"IBS": "95.00", "CBS": "8654.50"}, "totalNota": "108749.50", "lucro": "5000.00", "compradorCredito": "8749.50", "compradorCusto": "100000.00"},
      "2028": {"custoBruto": "98289.00", "custoLiquido": "90000.00", "creditos": {"IBSCBS": "8289.00"}, "precoEconomico": "100000.00", "noPreco": {"ISS": "5000.00"}, "porFora": {"IBS": "95.00", "CBS": "8654.50"}, "totalNota": "108749.50", "lucro": "5000.00", "compradorCredito": "8749.50", "compradorCusto": "100000.00"},
      "2029": {"custoBruto": "99603.00", "custoLiquido": "90000.00", "creditos": {"IBSCBS": "9603.00"}, "precoEconomico": "100000.00", "noPreco": {"ISS": "4500.00"}, "porFora": {"IBS": "1785.85", "CBS": "8404.00"}, "totalNota": "110189.85", "lucro": "5500.00", "compradorCredito": "10189.85", "compradorCusto": "100000.00"},
      "2030": {"custoBruto": "101286.00", "custoLiquido": "90000.00", "creditos": {"IBSCBS": "11286.00"}, "precoEconomico": "100000.00", "noPreco": {"ISS": "4000.00"}, "porFora": {"IBS": "3590.40", "CBS": "8448.00"}, "totalNota": "112038.40", "lucro": "6000.00", "compradorCredito": "12038.40", "compradorCusto": "100000.00"},
      "2031": {"custoBruto": "102969.00", "custoLiquido": "90000.00", "creditos": {"IBSCBS": "12969.00"}, "precoEconomico": "100000.00", "noPreco": {"ISS": "3500.00"}, "porFora": {"IBS": "5413.65", "CBS": "8492.00"}, "totalNota": "113905.65", "lucro": "6500.00", "compradorCredito": "13905.65", "compradorCusto": "100000.00"},
      "2032": {"custoBruto": "104652.00", "custoLiquido": "90000.00", "creditos": {"IBSCBS": "14652.00"}, "precoEconomico": "100000.00", "noPreco": {"ISS": "3000.00"}, "porFora": {"IBS": "7255.60", "CBS": "8536.00"}, "totalNota": "115791.60", "lucro": "7000.00", "compradorCredito": "15791.60", "compradorCusto": "100000.00"},
      "2033": {"custoBruto": "114750.00", "custoLiquido": "90000.00", "creditos": {"IBSCBS": "24750.00"}, "precoEconomico": "100000.00", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "18700.00", "CBS": "8800.00"}, "totalNota": "127500.00", "lucro": "10000.00", "compradorCredito": "27500.00", "compradorCusto": "100000.00"},
    },
  },
  "total-servico-fornecedor-com-pis": {
    colunas: {
      "hoje": {"custoBruto": "90000.00", "custoLiquido": "90000.00", "creditos": {}, "precoEconomico": "100000.00", "noPreco": {"ISS": "5000.00", "PISCOFINS": "3650.00"}, "porFora": {}, "totalNota": "100000.00", "lucro": "1350.00", "compradorCredito": "0.00", "compradorCusto": "100000.00"},
      "2026": {"custoBruto": "90000.00", "custoLiquido": "90000.00", "creditos": {}, "precoEconomico": "100000.00", "noPreco": {"ISS": "5000.00", "PISCOFINS": "3650.00"}, "porFora": {}, "totalNota": "100000.00", "lucro": "1350.00", "compradorCredito": "0.00", "compradorCusto": "100000.00"},
      "2027": {"custoBruto": "94701.45", "custoLiquido": "86715.00", "creditos": {"IBSCBS": "7986.45"}, "precoEconomico": "91954.44", "noPreco": {"ISS": "4597.72"}, "porFora": {"IBS": "87.36", "CBS": "7958.20"}, "totalNota": "100000.00", "lucro": "641.72", "compradorCredito": "8045.56", "compradorCusto": "91954.44"},
      "2028": {"custoBruto": "94701.45", "custoLiquido": "86715.00", "creditos": {"IBSCBS": "7986.45"}, "precoEconomico": "91954.44", "noPreco": {"ISS": "4597.72"}, "porFora": {"IBS": "87.36", "CBS": "7958.20"}, "totalNota": "100000.00", "lucro": "641.72", "compradorCredito": "8045.56", "compradorCusto": "91954.44"},
      "2029": {"custoBruto": "95967.49", "custoLiquido": "86715.00", "creditos": {"IBSCBS": "9252.49"}, "precoEconomico": "90752.46", "noPreco": {"ISS": "4083.86"}, "porFora": {"IBS": "1620.70", "CBS": "7626.84"}, "totalNota": "100000.00", "lucro": "-46.40", "compradorCredito": "9247.54", "compradorCusto": "90752.46"},
      "2030": {"custoBruto": "97589.06", "custoLiquido": "86715.00", "creditos": {"IBSCBS": "10874.06"}, "precoEconomico": "89255.11", "noPreco": {"ISS": "3570.20"}, "porFora": {"IBS": "3204.62", "CBS": "7540.27"}, "totalNota": "100000.00", "lucro": "-1030.09", "compradorCredito": "10744.89", "compradorCusto": "89255.11"},
      "2031": {"custoBruto": "99210.63", "custoLiquido": "86715.00", "creditos": {"IBSCBS": "12495.63"}, "precoEconomico": "87791.96", "noPreco": {"ISS": "3072.72"}, "porFora": {"IBS": "4752.75", "CBS": "7455.29"}, "totalNota": "100000.00", "lucro": "-1995.76", "compradorCredito": "12208.04", "compradorCusto": "87791.96"},
      "2032": {"custoBruto": "100832.20", "custoLiquido": "86715.00", "creditos": {"IBSCBS": "14117.20"}, "precoEconomico": "86362.06", "noPreco": {"ISS": "2590.86"}, "porFora": {"IBS": "6266.08", "CBS": "7371.86"}, "totalNota": "100000.00", "lucro": "-2943.80", "compradorCredito": "13637.94", "compradorCusto": "86362.06"},
      "2033": {"custoBruto": "110561.63", "custoLiquido": "86715.00", "creditos": {"IBSCBS": "23846.63"}, "precoEconomico": "78431.37", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "14666.67", "CBS": "6901.96"}, "totalNota": "100000.00", "lucro": "-8283.63", "compradorCredito": "21568.63", "compradorCusto": "78431.37"},
    },
  },
  "total-servico-comercial": {
    colunas: {
      "hoje": {"custoBruto": "4321.09", "custoLiquido": "4321.09", "creditos": {}, "precoEconomico": "12345.67", "noPreco": {"ISS": "617.28", "PISCOFINS": "450.62"}, "porFora": {}, "totalNota": "12345.67", "lucro": "5055.45", "compradorCredito": "0.00", "compradorCusto": "12345.67"},
      "2026": {"custoBruto": "4321.09", "custoLiquido": "4321.09", "creditos": {}, "precoEconomico": "12345.67", "noPreco": {"ISS": "617.28", "PISCOFINS": "450.62"}, "porFora": {}, "totalNota": "12345.67", "lucro": "5055.45", "compradorCredito": "0.00", "compradorCusto": "12345.67"},
      "2027": {"custoBruto": "4719.06", "custoLiquido": "4321.09", "creditos": {"IBSCBS": "397.97"}, "precoEconomico": "11248.95", "noPreco": {"ISS": "562.45"}, "porFora": {"IBS": "10.69", "CBS": "973.54", "IS": "112.49"}, "totalNota": "12345.67", "lucro": "4633.07", "compradorCredito": "984.23", "compradorCusto": "11361.44"},
      "2028": {"custoBruto": "4719.06", "custoLiquido": "4321.09", "creditos": {"IBSCBS": "397.97"}, "precoEconomico": "11248.95", "noPreco": {"ISS": "562.45"}, "porFora": {"IBS": "10.69", "CBS": "973.54", "IS": "112.49"}, "totalNota": "12345.67", "lucro": "4633.07", "compradorCredito": "984.23", "compradorCusto": "11361.44"},
      "2029": {"custoBruto": "4782.15", "custoLiquido": "4321.09", "creditos": {"IBSCBS": "461.06"}, "precoEconomico": "11103.23", "noPreco": {"ISS": "499.65"}, "porFora": {"IBS": "198.29", "CBS": "933.12", "IS": "111.03"}, "totalNota": "12345.67", "lucro": "4572.60", "compradorCredito": "1131.41", "compradorCusto": "11214.26"},
      "2030": {"custoBruto": "4862.95", "custoLiquido": "4321.09", "creditos": {"IBSCBS": "541.86"}, "precoEconomico": "10921.66", "noPreco": {"ISS": "436.87"}, "porFora": {"IBS": "392.13", "CBS": "922.66", "IS": "109.22"}, "totalNota": "12345.67", "lucro": "4481.77", "compradorCredito": "1314.79", "compradorCusto": "11030.88"},
      "2031": {"custoBruto": "4943.76", "custoLiquido": "4321.09", "creditos": {"IBSCBS": "622.67"}, "precoEconomico": "10744.18", "noPreco": {"ISS": "376.05"}, "porFora": {"IBS": "581.65", "CBS": "912.40", "IS": "107.44"}, "totalNota": "12345.67", "lucro": "4392.43", "compradorCredito": "1494.05", "compradorCusto": "10851.62"},
      "2032": {"custoBruto": "5024.56", "custoLiquido": "4321.09", "creditos": {"IBSCBS": "703.47"}, "precoEconomico": "10570.68", "noPreco": {"ISS": "317.12"}, "porFora": {"IBS": "766.97", "CBS": "902.31", "IS": "105.71"}, "totalNota": "12345.67", "lucro": "4304.58", "compradorCredito": "1669.28", "compradorCusto": "10676.39"},
      "2033": {"custoBruto": "5509.39", "custoLiquido": "4321.09", "creditos": {"IBSCBS": "1188.30"}, "precoEconomico": "9607.52", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "1796.61", "CBS": "845.46", "IS": "96.08"}, "totalNota": "12345.67", "lucro": "3806.87", "compradorCredito": "2642.07", "compradorCusto": "9703.60"},
    },
  },
  "total-comercio-presumido": {
    colunas: {
      "hoje": {"custoBruto": "1100.00", "custoLiquido": "902.00", "creditos": {"ICMS": "198.00"}, "precoEconomico": "1999.99", "noPreco": {"ICMS": "360.00", "PISCOFINS": "59.86"}, "porFora": {}, "totalNota": "1999.99", "lucro": "678.13", "compradorCredito": "360.00", "compradorCusto": "1639.99"},
      "2026": {"custoBruto": "1100.00", "custoLiquido": "902.00", "creditos": {"ICMS": "198.00"}, "precoEconomico": "1999.99", "noPreco": {"ICMS": "360.00", "PISCOFINS": "59.86"}, "porFora": {}, "totalNota": "1999.99", "lucro": "678.13", "compradorCredito": "360.00", "compradorCusto": "1639.99"},
      "2027": {"custoBruto": "1071.95", "custoLiquido": "800.25", "creditos": {"IBSCBS": "73.70", "ICMS": "198.00"}, "precoEconomico": "1859.56", "noPreco": {"ICMS": "334.72"}, "porFora": {"IBS": "1.52", "CBS": "138.91"}, "totalNota": "1999.99", "lucro": "724.59", "compradorCredito": "475.15", "compradorCusto": "1524.84"},
      "2028": {"custoBruto": "1071.95", "custoLiquido": "800.25", "creditos": {"IBSCBS": "73.70", "ICMS": "198.00"}, "precoEconomico": "1859.56", "noPreco": {"ICMS": "334.72"}, "porFora": {"IBS": "1.52", "CBS": "138.91"}, "totalNota": "1999.99", "lucro": "724.59", "compradorCredito": "475.15", "compradorCusto": "1524.84"},
      "2029": {"custoBruto": "1063.84", "custoLiquido": "800.25", "creditos": {"IBSCBS": "85.39", "ICMS": "178.20"}, "precoEconomico": "1835.84", "noPreco": {"ICMS": "297.41"}, "porFora": {"IBS": "28.77", "CBS": "135.38"}, "totalNota": "1999.99", "lucro": "738.18", "compradorCredito": "461.56", "compradorCusto": "1538.43"},
      "2030": {"custoBruto": "1059.00", "custoLiquido": "800.25", "creditos": {"IBSCBS": "100.35", "ICMS": "158.40"}, "precoEconomico": "1806.12", "noPreco": {"ICMS": "260.08"}, "porFora": {"IBS": "57.82", "CBS": "136.05"}, "totalNota": "1999.99", "lucro": "745.79", "compradorCredito": "453.95", "compradorCusto": "1546.04"},
      "2031": {"custoBruto": "1054.17", "custoLiquido": "800.25", "creditos": {"IBSCBS": "115.32", "ICMS": "138.60"}, "precoEconomico": "1776.28", "noPreco": {"ICMS": "223.81"}, "porFora": {"IBS": "87.09", "CBS": "136.62"}, "totalNota": "1999.99", "lucro": "752.22", "compradorCredito": "447.52", "compradorCusto": "1552.47"},
      "2032": {"custoBruto": "1049.33", "custoLiquido": "800.25", "creditos": {"IBSCBS": "130.28", "ICMS": "118.80"}, "precoEconomico": "1746.39", "noPreco": {"ICMS": "188.61"}, "porFora": {"IBS": "116.52", "CBS": "137.08"}, "totalNota": "1999.99", "lucro": "757.53", "compradorCredito": "442.21", "compradorCusto": "1557.78"},
      "2033": {"custoBruto": "1020.32", "custoLiquido": "800.25", "creditos": {"IBSCBS": "220.07"}, "precoEconomico": "1568.62", "noPreco": {}, "porFora": {"IBS": "293.33", "CBS": "138.04"}, "totalNota": "1999.99", "lucro": "768.37", "compradorCredito": "431.37", "compradorCusto": "1568.62"},
    },
  },
  "total-comercio-real-b2c": {
    colunas: {
      "hoje": {"custoBruto": "500.00", "custoLiquido": "376.61", "creditos": {"ICMS": "85.00", "PIS": "6.85", "COFINS": "31.54"}, "precoEconomico": "799.90", "noPreco": {"ICMS": "135.98", "PISCOFINS": "61.41"}, "porFora": {}, "totalNota": "799.90", "lucro": "225.90", "compradorCredito": "0.00", "compradorCusto": "799.90"},
      "2026": {"custoBruto": "500.00", "custoLiquido": "376.61", "creditos": {"ICMS": "85.00", "PIS": "6.85", "COFINS": "31.54"}, "precoEconomico": "799.90", "noPreco": {"ICMS": "135.98", "PISCOFINS": "61.41"}, "porFora": {}, "totalNota": "799.90", "lucro": "225.90", "compradorCredito": "0.00", "compradorCusto": "799.90"},
      "2027": {"custoBruto": "487.71", "custoLiquido": "368.75", "creditos": {"IBSCBS": "33.96", "ICMS": "85.00"}, "precoEconomico": "743.09", "noPreco": {"ICMS": "126.33"}, "porFora": {"IBS": "0.62", "CBS": "56.19"}, "totalNota": "799.90", "lucro": "248.01", "compradorCredito": "0.00", "compradorCusto": "799.90"},
      "2028": {"custoBruto": "487.71", "custoLiquido": "368.75", "creditos": {"IBSCBS": "33.96", "ICMS": "85.00"}, "precoEconomico": "743.09", "noPreco": {"ICMS": "126.33"}, "porFora": {"IBS": "0.62", "CBS": "56.19"}, "totalNota": "799.90", "lucro": "248.01", "compradorCredito": "0.00", "compradorCusto": "799.90"},
      "2029": {"custoBruto": "484.60", "custoLiquido": "368.75", "creditos": {"IBSCBS": "39.35", "ICMS": "76.50"}, "precoEconomico": "733.60", "noPreco": {"ICMS": "112.24"}, "porFora": {"IBS": "11.62", "CBS": "54.68"}, "totalNota": "799.90", "lucro": "252.61", "compradorCredito": "0.00", "compradorCusto": "799.90"},
      "2030": {"custoBruto": "482.99", "custoLiquido": "368.75", "creditos": {"IBSCBS": "46.24", "ICMS": "68.00"}, "precoEconomico": "721.71", "noPreco": {"ICMS": "98.15"}, "porFora": {"IBS": "23.32", "CBS": "54.87"}, "totalNota": "799.90", "lucro": "254.81", "compradorCredito": "0.00", "compradorCusto": "799.90"},
      "2031": {"custoBruto": "481.39", "custoLiquido": "368.75", "creditos": {"IBSCBS": "53.14", "ICMS": "59.50"}, "precoEconomico": "709.79", "noPreco": {"ICMS": "84.47"}, "porFora": {"IBS": "35.08", "CBS": "55.03"}, "totalNota": "799.90", "lucro": "256.57", "compradorCredito": "0.00", "compradorCusto": "799.90"},
      "2032": {"custoBruto": "479.78", "custoLiquido": "368.75", "creditos": {"IBSCBS": "60.03", "ICMS": "51.00"}, "precoEconomico": "697.87", "noPreco": {"ICMS": "71.18"}, "porFora": {"IBS": "46.88", "CBS": "55.15"}, "totalNota": "799.90", "lucro": "257.94", "compradorCredito": "0.00", "compradorCusto": "799.90"},
      "2033": {"custoBruto": "470.16", "custoLiquido": "368.75", "creditos": {"IBSCBS": "101.41"}, "precoEconomico": "627.37", "noPreco": {}, "porFora": {"IBS": "117.32", "CBS": "55.21"}, "totalNota": "799.90", "lucro": "258.62", "compradorCredito": "0.00", "compradorCusto": "799.90"},
    },
  },
  "total-industria-ipi": {
    colunas: {
      "hoje": {"custoBruto": "1100.00", "custoLiquido": "880.00", "creditos": {"ICMS": "120.00", "IPI": "100.00"}, "precoEconomico": "2272.73", "noPreco": {"ICMS": "272.73", "PISCOFINS": "73.00"}, "porFora": {"IPI": "227.27"}, "totalNota": "2500.00", "lucro": "1047.00", "compradorCredito": "478.75", "compradorCusto": "2021.25"},
      "2026": {"custoBruto": "1100.00", "custoLiquido": "880.00", "creditos": {"ICMS": "120.00", "IPI": "100.00"}, "precoEconomico": "2272.73", "noPreco": {"ICMS": "272.73", "PISCOFINS": "73.00"}, "porFora": {"IPI": "227.27"}, "totalNota": "2500.00", "lucro": "1047.00", "compradorCredito": "478.75", "compradorCusto": "2021.25"},
      "2027": {"custoBruto": "980.03", "custoLiquido": "787.50", "creditos": {"IBSCBS": "72.53", "ICMS": "120.00"}, "precoEconomico": "2312.57", "noPreco": {"ICMS": "277.51"}, "porFora": {"IBS": "2.04", "CBS": "185.39"}, "totalNota": "2500.00", "lucro": "1247.56", "compradorCredito": "464.94", "compradorCusto": "2035.06"},
      "2028": {"custoBruto": "980.03", "custoLiquido": "787.50", "creditos": {"IBSCBS": "72.53", "ICMS": "120.00"}, "precoEconomico": "2312.57", "noPreco": {"ICMS": "277.51"}, "porFora": {"IBS": "2.04", "CBS": "185.39"}, "totalNota": "2500.00", "lucro": "1247.56", "compradorCredito": "464.94", "compradorCusto": "2035.06"},
      "2029": {"custoBruto": "979.53", "custoLiquido": "787.50", "creditos": {"IBSCBS": "84.03", "ICMS": "108.00"}, "precoEconomico": "2282.73", "noPreco": {"ICMS": "246.54"}, "porFora": {"IBS": "38.08", "CBS": "179.19"}, "totalNota": "2500.00", "lucro": "1248.69", "compradorCredito": "463.81", "compradorCusto": "2036.19"},
      "2030": {"custoBruto": "982.25", "custoLiquido": "787.50", "creditos": {"IBSCBS": "98.75", "ICMS": "96.00"}, "precoEconomico": "2245.45", "noPreco": {"ICMS": "215.56"}, "porFora": {"IBS": "75.92", "CBS": "178.63"}, "totalNota": "2500.00", "lucro": "1242.39", "compradorCredito": "470.11", "compradorCusto": "2029.89"},
      "2031": {"custoBruto": "984.98", "custoLiquido": "787.50", "creditos": {"IBSCBS": "113.48", "ICMS": "84.00"}, "precoEconomico": "2208.49", "noPreco": {"ICMS": "185.51"}, "porFora": {"IBS": "113.49", "CBS": "178.02"}, "totalNota": "2500.00", "lucro": "1235.48", "compradorCredito": "477.02", "compradorCusto": "2022.98"},
      "2032": {"custoBruto": "987.71", "custoLiquido": "787.50", "creditos": {"IBSCBS": "128.21", "ICMS": "72.00"}, "precoEconomico": "2171.88", "noPreco": {"ICMS": "156.38"}, "porFora": {"IBS": "150.76", "CBS": "177.36"}, "totalNota": "2500.00", "lucro": "1228.00", "compradorCredito": "484.50", "compradorCusto": "2015.50"},
      "2033": {"custoBruto": "1004.06", "custoLiquido": "787.50", "creditos": {"IBSCBS": "216.56"}, "precoEconomico": "1960.78", "noPreco": {}, "porFora": {"IBS": "366.67", "CBS": "172.55"}, "totalNota": "2500.00", "lucro": "1173.28", "compradorCredito": "539.22", "compradorCusto": "1960.78"},
    },
  },
  "total-industria-ipi-consumidor": {
    colunas: {
      "hoje": {"custoBruto": "1100.00", "custoLiquido": "880.00", "creditos": {"ICMS": "120.00", "IPI": "100.00"}, "precoEconomico": "2272.73", "noPreco": {"ICMS": "300.00", "PISCOFINS": "72.00"}, "porFora": {"IPI": "227.27"}, "totalNota": "2500.00", "lucro": "1020.73", "compradorCredito": "0.00", "compradorCusto": "2500.00"},
      "2026": {"custoBruto": "1100.00", "custoLiquido": "880.00", "creditos": {"ICMS": "120.00", "IPI": "100.00"}, "precoEconomico": "2272.73", "noPreco": {"ICMS": "300.00", "PISCOFINS": "72.00"}, "porFora": {"IPI": "227.27"}, "totalNota": "2500.00", "lucro": "1020.73", "compradorCredito": "0.00", "compradorCusto": "2500.00"},
      "2027": {"custoBruto": "980.03", "custoLiquido": "787.50", "creditos": {"IBSCBS": "72.53", "ICMS": "120.00"}, "precoEconomico": "2312.57", "noPreco": {"ICMS": "277.51"}, "porFora": {"IBS": "2.04", "CBS": "185.39"}, "totalNota": "2500.00", "lucro": "1247.56", "compradorCredito": "0.00", "compradorCusto": "2500.00"},
      "2028": {"custoBruto": "980.03", "custoLiquido": "787.50", "creditos": {"IBSCBS": "72.53", "ICMS": "120.00"}, "precoEconomico": "2312.57", "noPreco": {"ICMS": "277.51"}, "porFora": {"IBS": "2.04", "CBS": "185.39"}, "totalNota": "2500.00", "lucro": "1247.56", "compradorCredito": "0.00", "compradorCusto": "2500.00"},
      "2029": {"custoBruto": "979.53", "custoLiquido": "787.50", "creditos": {"IBSCBS": "84.03", "ICMS": "108.00"}, "precoEconomico": "2282.73", "noPreco": {"ICMS": "246.54"}, "porFora": {"IBS": "38.08", "CBS": "179.19"}, "totalNota": "2500.00", "lucro": "1248.69", "compradorCredito": "0.00", "compradorCusto": "2500.00"},
      "2030": {"custoBruto": "982.25", "custoLiquido": "787.50", "creditos": {"IBSCBS": "98.75", "ICMS": "96.00"}, "precoEconomico": "2245.45", "noPreco": {"ICMS": "215.56"}, "porFora": {"IBS": "75.92", "CBS": "178.63"}, "totalNota": "2500.00", "lucro": "1242.39", "compradorCredito": "0.00", "compradorCusto": "2500.00"},
      "2031": {"custoBruto": "984.98", "custoLiquido": "787.50", "creditos": {"IBSCBS": "113.48", "ICMS": "84.00"}, "precoEconomico": "2208.49", "noPreco": {"ICMS": "185.51"}, "porFora": {"IBS": "113.49", "CBS": "178.02"}, "totalNota": "2500.00", "lucro": "1235.48", "compradorCredito": "0.00", "compradorCusto": "2500.00"},
      "2032": {"custoBruto": "987.71", "custoLiquido": "787.50", "creditos": {"IBSCBS": "128.21", "ICMS": "72.00"}, "precoEconomico": "2171.88", "noPreco": {"ICMS": "156.38"}, "porFora": {"IBS": "150.76", "CBS": "177.36"}, "totalNota": "2500.00", "lucro": "1228.00", "compradorCredito": "0.00", "compradorCusto": "2500.00"},
      "2033": {"custoBruto": "1004.06", "custoLiquido": "787.50", "creditos": {"IBSCBS": "216.56"}, "precoEconomico": "1960.78", "noPreco": {}, "porFora": {"IBS": "366.67", "CBS": "172.55"}, "totalNota": "2500.00", "lucro": "1173.28", "compradorCredito": "0.00", "compradorCusto": "2500.00"},
    },
  },
  "total-industria-substituta": {
    colunas: {
      "hoje": {"custoBruto": "1100.00", "custoLiquido": "880.00", "creditos": {"ICMS": "120.00", "IPI": "100.00"}, "precoEconomico": "1988.55", "noPreco": {"ICMS": "238.63", "PISCOFINS": "63.87"}, "porFora": {"IPI": "198.85", "ICMSST": "312.60"}, "totalNota": "2500.00", "lucro": "806.05", "compradorCredito": "0.00", "compradorCusto": "2500.00", "stBase": "3062.36"},
      "2026": {"custoBruto": "1100.00", "custoLiquido": "880.00", "creditos": {"ICMS": "120.00", "IPI": "100.00"}, "precoEconomico": "1988.55", "noPreco": {"ICMS": "238.63", "PISCOFINS": "63.87"}, "porFora": {"IPI": "198.85", "ICMSST": "312.60"}, "totalNota": "2500.00", "lucro": "806.05", "compradorCredito": "0.00", "compradorCusto": "2500.00", "stBase": "3062.36"},
      "2027": {"custoBruto": "980.03", "custoLiquido": "787.50", "creditos": {"IBSCBS": "72.53", "ICMS": "120.00"}, "precoEconomico": "2060.93", "noPreco": {"ICMS": "247.31"}, "porFora": {"ICMSST": "272.04", "IBS": "1.81", "CBS": "165.22"}, "totalNota": "2500.00", "lucro": "1026.12", "compradorCredito": "167.03", "compradorCusto": "2332.97", "stBase": "2885.30"},
      "2028": {"custoBruto": "980.03", "custoLiquido": "787.50", "creditos": {"IBSCBS": "72.53", "ICMS": "120.00"}, "precoEconomico": "2060.93", "noPreco": {"ICMS": "247.31"}, "porFora": {"ICMSST": "272.04", "IBS": "1.81", "CBS": "165.22"}, "totalNota": "2500.00", "lucro": "1026.12", "compradorCredito": "167.03", "compradorCusto": "2332.97", "stBase": "2885.30"},
      "2029": {"custoBruto": "979.53", "custoLiquido": "787.50", "creditos": {"IBSCBS": "84.03", "ICMS": "108.00"}, "precoEconomico": "2059.35", "noPreco": {"ICMS": "222.41"}, "porFora": {"ICMSST": "244.65", "IBS": "34.35", "CBS": "161.65"}, "totalNota": "2500.00", "lucro": "1049.44", "compradorCredito": "196.00", "compradorCusto": "2304.00", "stBase": "2883.09"},
      "2030": {"custoBruto": "982.25", "custoLiquido": "787.50", "creditos": {"IBSCBS": "98.75", "ICMS": "96.00"}, "precoEconomico": "2050.92", "noPreco": {"ICMS": "196.89"}, "porFora": {"ICMSST": "216.58", "IBS": "69.34", "CBS": "163.16"}, "totalNota": "2500.00", "lucro": "1066.53", "compradorCredito": "232.50", "compradorCusto": "2267.50", "stBase": "2871.29"},
      "2031": {"custoBruto": "984.98", "custoLiquido": "787.50", "creditos": {"IBSCBS": "113.48", "ICMS": "84.00"}, "precoEconomico": "2041.83", "noPreco": {"ICMS": "171.51"}, "porFora": {"ICMSST": "188.66", "IBS": "104.92", "CBS": "164.59"}, "totalNota": "2500.00", "lucro": "1082.82", "compradorCredito": "269.51", "compradorCusto": "2230.49", "stBase": "2858.56"},
      "2032": {"custoBruto": "987.71", "custoLiquido": "787.50", "creditos": {"IBSCBS": "128.21", "ICMS": "72.00"}, "precoEconomico": "2032.06", "noPreco": {"ICMS": "146.31"}, "porFora": {"ICMSST": "160.94", "IBS": "141.05", "CBS": "165.95"}, "totalNota": "2500.00", "lucro": "1098.25", "compradorCredito": "307.00", "compradorCusto": "2193.00", "stBase": "2844.88"},
      "2033": {"custoBruto": "1004.06", "custoLiquido": "787.50", "creditos": {"IBSCBS": "216.56"}, "precoEconomico": "1960.78", "noPreco": {}, "porFora": {"IBS": "366.67", "CBS": "172.55"}, "totalNota": "2500.00", "lucro": "1173.28", "compradorCredito": "539.22", "compradorCusto": "1960.78"},
    },
  },
  "total-revenda-st-fora-da-base": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1800.00", "noPreco": {"ICMS": "0.00", "PISCOFINS": "60.23"}, "porFora": {}, "totalNota": "1800.00", "lucro": "739.77", "compradorCredito": "0.00", "compradorCusto": "1800.00"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1800.00", "noPreco": {"ICMS": "0.00", "PISCOFINS": "60.23"}, "porFora": {}, "totalNota": "1800.00", "lucro": "739.77", "compradorCredito": "0.00", "compradorCusto": "1800.00"},
      "2027": {"custoBruto": "1038.42", "custoLiquido": "963.50", "creditos": {"IBSCBS": "74.92"}, "precoEconomico": "1648.20", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "1.65", "CBS": "150.15"}, "totalNota": "1800.00", "lucro": "684.70", "compradorCredito": "151.80", "compradorCusto": "1648.20"},
      "2028": {"custoBruto": "1038.42", "custoLiquido": "963.50", "creditos": {"IBSCBS": "74.92"}, "precoEconomico": "1648.20", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "1.65", "CBS": "150.15"}, "totalNota": "1800.00", "lucro": "684.70", "compradorCredito": "151.80", "compradorCusto": "1648.20"},
      "2029": {"custoBruto": "1035.30", "custoLiquido": "948.50", "creditos": {"IBSCBS": "86.80"}, "precoEconomico": "1626.46", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "30.41", "CBS": "143.13"}, "totalNota": "1800.00", "lucro": "677.96", "compradorCredito": "173.54", "compradorCusto": "1626.46"},
      "2030": {"custoBruto": "1035.51", "custoLiquido": "933.50", "creditos": {"IBSCBS": "102.01"}, "precoEconomico": "1599.43", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "59.82", "CBS": "140.75"}, "totalNota": "1800.00", "lucro": "665.93", "compradorCredito": "200.57", "compradorCusto": "1599.43"},
      "2031": {"custoBruto": "1035.73", "custoLiquido": "918.50", "creditos": {"IBSCBS": "117.23"}, "precoEconomico": "1573.29", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "88.26", "CBS": "138.45"}, "totalNota": "1800.00", "lucro": "654.79", "compradorCredito": "226.71", "compradorCusto": "1573.29"},
      "2032": {"custoBruto": "1035.94", "custoLiquido": "903.50", "creditos": {"IBSCBS": "132.44"}, "precoEconomico": "1547.99", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "115.79", "CBS": "136.22"}, "totalNota": "1800.00", "lucro": "644.49", "compradorCredito": "252.01", "compradorCusto": "1547.99"},
      "2033": {"custoBruto": "1037.21", "custoLiquido": "813.50", "creditos": {"IBSCBS": "223.71"}, "precoEconomico": "1411.76", "noPreco": {}, "porFora": {"IBS": "264.00", "CBS": "124.24"}, "totalNota": "1800.00", "lucro": "598.26", "compradorCredito": "388.24", "compradorCusto": "1411.76"},
    },
  },
  "total-abaixo-do-st": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "100.00", "noPreco": {"ICMS": "0.00", "PISCOFINS": "0.00"}, "porFora": {}, "totalNota": "100.00", "lucro": "-900.00", "compradorCredito": "0.00", "compradorCusto": "100.00"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "100.00", "noPreco": {"ICMS": "0.00", "PISCOFINS": "0.00"}, "porFora": {}, "totalNota": "100.00", "lucro": "-900.00", "compradorCredito": "0.00", "compradorCusto": "100.00"},
      "2027": {"custoBruto": "1078.29", "custoLiquido": "1000.00", "creditos": {"IBSCBS": "78.29"}, "precoEconomico": "91.57", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "0.09", "CBS": "8.34"}, "totalNota": "100.00", "lucro": "-908.43", "compradorCredito": "8.43", "compradorCusto": "91.57"},
      "2028": {"custoBruto": "1078.29", "custoLiquido": "1000.00", "creditos": {"IBSCBS": "78.29"}, "precoEconomico": "91.57", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "0.09", "CBS": "8.34"}, "totalNota": "100.00", "lucro": "-908.43", "compradorCredito": "8.43", "compradorCusto": "91.57"},
      "2029": {"custoBruto": "1075.70", "custoLiquido": "985.00", "creditos": {"IBSCBS": "90.70"}, "precoEconomico": "90.36", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "1.69", "CBS": "7.95"}, "totalNota": "100.00", "lucro": "-894.64", "compradorCredito": "9.64", "compradorCusto": "90.36"},
      "2030": {"custoBruto": "1076.59", "custoLiquido": "970.00", "creditos": {"IBSCBS": "106.59"}, "precoEconomico": "88.86", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "3.32", "CBS": "7.82"}, "totalNota": "100.00", "lucro": "-881.14", "compradorCredito": "11.14", "compradorCusto": "88.86"},
      "2031": {"custoBruto": "1077.49", "custoLiquido": "955.00", "creditos": {"IBSCBS": "122.49"}, "precoEconomico": "87.41", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "4.90", "CBS": "7.69"}, "totalNota": "100.00", "lucro": "-867.59", "compradorCredito": "12.59", "compradorCusto": "87.41"},
      "2032": {"custoBruto": "1078.38", "custoLiquido": "940.00", "creditos": {"IBSCBS": "138.38"}, "precoEconomico": "86.00", "noPreco": {"ICMS": "0.00"}, "porFora": {"IBS": "6.43", "CBS": "7.57"}, "totalNota": "100.00", "lucro": "-854.00", "compradorCredito": "14.00", "compradorCusto": "86.00"},
      "2033": {"custoBruto": "1083.75", "custoLiquido": "850.00", "creditos": {"IBSCBS": "233.75"}, "precoEconomico": "78.43", "noPreco": {}, "porFora": {"IBS": "14.67", "CBS": "6.90"}, "totalNota": "100.00", "lucro": "-771.57", "compradorCredito": "21.57", "compradorCusto": "78.43"},
    },
  },
  "total-simples-por-fora": {
    colunas: {
      "hoje": {"custoBruto": "3000.00", "custoLiquido": "3000.00", "creditos": {}, "precoEconomico": "5000.00", "noPreco": {"DAS": "602.00"}, "porFora": {}, "totalNota": "5000.00", "lucro": "1398.00", "compradorCredito": "0.00", "compradorCusto": "5000.00"},
      "2026": {"custoBruto": "3000.00", "custoLiquido": "3000.00", "creditos": {}, "precoEconomico": "5000.00", "noPreco": {"DAS": "602.00"}, "porFora": {}, "totalNota": "5000.00", "lucro": "1398.00", "compradorCredito": "0.00", "compradorCusto": "5000.00"},
      "2027": {"custoBruto": "3276.30", "custoLiquido": "3000.00", "creditos": {"IBSCBS": "276.30"}, "precoEconomico": "4578.33", "noPreco": {"DAS": "459.73"}, "porFora": {"IBS": "4.58", "CBS": "417.09"}, "totalNota": "5000.00", "lucro": "1118.60", "compradorCredito": "421.67", "compradorCusto": "4578.33"},
      "2028": {"custoBruto": "3276.30", "custoLiquido": "3000.00", "creditos": {"IBSCBS": "276.30"}, "precoEconomico": "4578.33", "noPreco": {"DAS": "459.73"}, "porFora": {"IBS": "4.58", "CBS": "417.09"}, "totalNota": "5000.00", "lucro": "1118.60", "compradorCredito": "421.67", "compradorCusto": "4578.33"},
      "2029": {"custoBruto": "3320.10", "custoLiquido": "3000.00", "creditos": {"IBSCBS": "320.10"}, "precoEconomico": "4517.93", "noPreco": {"DAS": "435.98"}, "porFora": {"IBS": "84.49", "CBS": "397.58"}, "totalNota": "5000.00", "lucro": "1081.95", "compradorCredito": "482.07", "compradorCusto": "4517.93"},
      "2030": {"custoBruto": "3376.20", "custoLiquido": "3000.00", "creditos": {"IBSCBS": "376.20"}, "precoEconomico": "4442.87", "noPreco": {"DAS": "411.35"}, "porFora": {"IBS": "166.16", "CBS": "390.97"}, "totalNota": "5000.00", "lucro": "1031.52", "compradorCredito": "557.13", "compradorCusto": "4442.87"},
      "2031": {"custoBruto": "3432.30", "custoLiquido": "3000.00", "creditos": {"IBSCBS": "432.30"}, "precoEconomico": "4370.25", "noPreco": {"DAS": "387.53"}, "porFora": {"IBS": "245.17", "CBS": "384.58"}, "totalNota": "5000.00", "lucro": "982.72", "compradorCredito": "629.75", "compradorCusto": "4370.25"},
      "2032": {"custoBruto": "3488.40", "custoLiquido": "3000.00", "creditos": {"IBSCBS": "488.40"}, "precoEconomico": "4299.96", "noPreco": {"DAS": "364.47"}, "porFora": {"IBS": "321.64", "CBS": "378.40"}, "totalNota": "5000.00", "lucro": "935.49", "compradorCredito": "700.04", "compradorCusto": "4299.96"},
      "2033": {"custoBruto": "3825.00", "custoLiquido": "3000.00", "creditos": {"IBSCBS": "825.00"}, "precoEconomico": "3921.57", "noPreco": {"DAS": "240.33"}, "porFora": {"IBS": "733.33", "CBS": "345.10"}, "totalNota": "5000.00", "lucro": "681.24", "compradorCredito": "1078.43", "compradorCusto": "3921.57"},
    },
  },
  "total-simples-por-dentro": {
    colunas: {
      "hoje": {"custoBruto": "3000.00", "custoLiquido": "3000.00", "creditos": {}, "precoEconomico": "5000.00", "noPreco": {"DAS": "602.00"}, "porFora": {}, "totalNota": "5000.00", "lucro": "1398.00", "compradorCredito": "0.00", "compradorCusto": "5000.00"},
      "2026": {"custoBruto": "3000.00", "custoLiquido": "3000.00", "creditos": {}, "precoEconomico": "5000.00", "noPreco": {"DAS": "602.00"}, "porFora": {}, "totalNota": "5000.00", "lucro": "1398.00", "compradorCredito": "0.00", "compradorCusto": "5000.00"},
      "2027": {"custoBruto": "3276.30", "custoLiquido": "3276.30", "creditos": {}, "precoEconomico": "5000.00", "noPreco": {"DAS": "602.00"}, "porFora": {}, "totalNota": "5000.00", "lucro": "1121.70", "compradorCredito": "99.93", "compradorCusto": "4900.07"},
      "2028": {"custoBruto": "3276.30", "custoLiquido": "3276.30", "creditos": {}, "precoEconomico": "5000.00", "noPreco": {"DAS": "602.00"}, "porFora": {}, "totalNota": "5000.00", "lucro": "1121.70", "compradorCredito": "99.93", "compradorCusto": "4900.07"},
      "2029": {"custoBruto": "3320.10", "custoLiquido": "3320.10", "creditos": {}, "precoEconomico": "5000.00", "noPreco": {"DAS": "602.00"}, "porFora": {}, "totalNota": "5000.00", "lucro": "1077.90", "compradorCredito": "119.50", "compradorCusto": "4880.50"},
      "2030": {"custoBruto": "3376.20", "custoLiquido": "3376.20", "creditos": {}, "precoEconomico": "5000.00", "noPreco": {"DAS": "602.00"}, "porFora": {}, "totalNota": "5000.00", "lucro": "1021.80", "compradorCredito": "139.06", "compradorCusto": "4860.94"},
      "2031": {"custoBruto": "3432.30", "custoLiquido": "3432.30", "creditos": {}, "precoEconomico": "5000.00", "noPreco": {"DAS": "602.00"}, "porFora": {}, "totalNota": "5000.00", "lucro": "965.70", "compradorCredito": "158.63", "compradorCusto": "4841.37"},
      "2032": {"custoBruto": "3488.40", "custoLiquido": "3488.40", "creditos": {}, "precoEconomico": "5000.00", "noPreco": {"DAS": "602.00"}, "porFora": {}, "totalNota": "5000.00", "lucro": "909.60", "compradorCredito": "178.19", "compradorCusto": "4821.81"},
      "2033": {"custoBruto": "3825.00", "custoLiquido": "3825.00", "creditos": {}, "precoEconomico": "5000.00", "noPreco": {"DAS": "602.00"}, "porFora": {}, "totalNota": "5000.00", "lucro": "573.00", "compradorCredito": "295.58", "compradorCusto": "4704.42"},
    },
  },
  "total-centavos-1": {
    colunas: {
      "hoje": {"custoBruto": "1.00", "custoLiquido": "1.00", "creditos": {}, "precoEconomico": "0.07", "noPreco": {"ISS": "0.00", "PISCOFINS": "0.00"}, "porFora": {}, "totalNota": "0.07", "lucro": "-0.93", "compradorCredito": "0.00", "compradorCusto": "0.07"},
      "2026": {"custoBruto": "1.00", "custoLiquido": "1.00", "creditos": {}, "precoEconomico": "0.07", "noPreco": {"ISS": "0.00", "PISCOFINS": "0.00"}, "porFora": {}, "totalNota": "0.07", "lucro": "-0.93", "compradorCredito": "0.00", "compradorCusto": "0.07"},
      "2027": {"custoBruto": "1.09", "custoLiquido": "1.00", "creditos": {"IBSCBS": "0.09"}, "precoEconomico": "0.06", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "0.00", "CBS": "0.01"}, "totalNota": "0.07", "lucro": "-0.94", "compradorCredito": "0.01", "compradorCusto": "0.06"},
      "2028": {"custoBruto": "1.09", "custoLiquido": "1.00", "creditos": {"IBSCBS": "0.09"}, "precoEconomico": "0.06", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "0.00", "CBS": "0.01"}, "totalNota": "0.07", "lucro": "-0.94", "compradorCredito": "0.01", "compradorCusto": "0.06"},
      "2029": {"custoBruto": "1.11", "custoLiquido": "1.00", "creditos": {"IBSCBS": "0.11"}, "precoEconomico": "0.06", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "0.00", "CBS": "0.01"}, "totalNota": "0.07", "lucro": "-0.94", "compradorCredito": "0.01", "compradorCusto": "0.06"},
      "2030": {"custoBruto": "1.13", "custoLiquido": "1.00", "creditos": {"IBSCBS": "0.13"}, "precoEconomico": "0.06", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "0.00", "CBS": "0.01"}, "totalNota": "0.07", "lucro": "-0.94", "compradorCredito": "0.01", "compradorCusto": "0.06"},
      "2031": {"custoBruto": "1.14", "custoLiquido": "1.00", "creditos": {"IBSCBS": "0.14"}, "precoEconomico": "0.06", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "0.00", "CBS": "0.01"}, "totalNota": "0.07", "lucro": "-0.94", "compradorCredito": "0.01", "compradorCusto": "0.06"},
      "2032": {"custoBruto": "1.16", "custoLiquido": "1.00", "creditos": {"IBSCBS": "0.16"}, "precoEconomico": "0.06", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "0.00", "CBS": "0.01"}, "totalNota": "0.07", "lucro": "-0.94", "compradorCredito": "0.01", "compradorCusto": "0.06"},
      "2033": {"custoBruto": "1.28", "custoLiquido": "1.00", "creditos": {"IBSCBS": "0.28"}, "precoEconomico": "0.06", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "0.01", "CBS": "0.00"}, "totalNota": "0.07", "lucro": "-0.94", "compradorCredito": "0.01", "compradorCusto": "0.06"},
    },
  },
  "total-centavos-2": {
    colunas: {
      "hoje": {"custoBruto": "1.00", "custoLiquido": "1.00", "creditos": {}, "precoEconomico": "0.99", "noPreco": {"ISS": "0.05", "PISCOFINS": "0.04"}, "porFora": {}, "totalNota": "0.99", "lucro": "-0.10", "compradorCredito": "0.00", "compradorCusto": "0.99"},
      "2026": {"custoBruto": "1.00", "custoLiquido": "1.00", "creditos": {}, "precoEconomico": "0.99", "noPreco": {"ISS": "0.05", "PISCOFINS": "0.04"}, "porFora": {}, "totalNota": "0.99", "lucro": "-0.10", "compradorCredito": "0.00", "compradorCusto": "0.99"},
      "2027": {"custoBruto": "1.09", "custoLiquido": "1.00", "creditos": {"IBSCBS": "0.09"}, "precoEconomico": "0.91", "noPreco": {"ISS": "0.05"}, "porFora": {"IBS": "0.00", "CBS": "0.08"}, "totalNota": "0.99", "lucro": "-0.14", "compradorCredito": "0.08", "compradorCusto": "0.91"},
      "2028": {"custoBruto": "1.09", "custoLiquido": "1.00", "creditos": {"IBSCBS": "0.09"}, "precoEconomico": "0.91", "noPreco": {"ISS": "0.05"}, "porFora": {"IBS": "0.00", "CBS": "0.08"}, "totalNota": "0.99", "lucro": "-0.14", "compradorCredito": "0.08", "compradorCusto": "0.91"},
      "2029": {"custoBruto": "1.11", "custoLiquido": "1.00", "creditos": {"IBSCBS": "0.11"}, "precoEconomico": "0.89", "noPreco": {"ISS": "0.04"}, "porFora": {"IBS": "0.02", "CBS": "0.08"}, "totalNota": "0.99", "lucro": "-0.15", "compradorCredito": "0.10", "compradorCusto": "0.89"},
      "2030": {"custoBruto": "1.13", "custoLiquido": "1.00", "creditos": {"IBSCBS": "0.13"}, "precoEconomico": "0.89", "noPreco": {"ISS": "0.04"}, "porFora": {"IBS": "0.03", "CBS": "0.07"}, "totalNota": "0.99", "lucro": "-0.15", "compradorCredito": "0.10", "compradorCusto": "0.89"},
      "2031": {"custoBruto": "1.14", "custoLiquido": "1.00", "creditos": {"IBSCBS": "0.14"}, "precoEconomico": "0.87", "noPreco": {"ISS": "0.03"}, "porFora": {"IBS": "0.05", "CBS": "0.07"}, "totalNota": "0.99", "lucro": "-0.16", "compradorCredito": "0.12", "compradorCusto": "0.87"},
      "2032": {"custoBruto": "1.16", "custoLiquido": "1.00", "creditos": {"IBSCBS": "0.16"}, "precoEconomico": "0.86", "noPreco": {"ISS": "0.03"}, "porFora": {"IBS": "0.06", "CBS": "0.07"}, "totalNota": "0.99", "lucro": "-0.17", "compradorCredito": "0.13", "compradorCusto": "0.86"},
      "2033": {"custoBruto": "1.28", "custoLiquido": "1.00", "creditos": {"IBSCBS": "0.28"}, "precoEconomico": "0.77", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "0.15", "CBS": "0.07"}, "totalNota": "0.99", "lucro": "-0.23", "compradorCredito": "0.22", "compradorCusto": "0.77"},
    },
  },
  "total-centavos-3": {
    colunas: {
      "hoje": {"custoBruto": "1.00", "custoLiquido": "1.00", "creditos": {}, "precoEconomico": "1.00", "noPreco": {"ISS": "0.05", "PISCOFINS": "0.04"}, "porFora": {}, "totalNota": "1.00", "lucro": "-0.09", "compradorCredito": "0.00", "compradorCusto": "1.00"},
      "2026": {"custoBruto": "1.00", "custoLiquido": "1.00", "creditos": {}, "precoEconomico": "1.00", "noPreco": {"ISS": "0.05", "PISCOFINS": "0.04"}, "porFora": {}, "totalNota": "1.00", "lucro": "-0.09", "compradorCredito": "0.00", "compradorCusto": "1.00"},
      "2027": {"custoBruto": "1.09", "custoLiquido": "1.00", "creditos": {"IBSCBS": "0.09"}, "precoEconomico": "0.92", "noPreco": {"ISS": "0.05"}, "porFora": {"IBS": "0.00", "CBS": "0.08"}, "totalNota": "1.00", "lucro": "-0.13", "compradorCredito": "0.08", "compradorCusto": "0.92"},
      "2028": {"custoBruto": "1.09", "custoLiquido": "1.00", "creditos": {"IBSCBS": "0.09"}, "precoEconomico": "0.92", "noPreco": {"ISS": "0.05"}, "porFora": {"IBS": "0.00", "CBS": "0.08"}, "totalNota": "1.00", "lucro": "-0.13", "compradorCredito": "0.08", "compradorCusto": "0.92"},
      "2029": {"custoBruto": "1.11", "custoLiquido": "1.00", "creditos": {"IBSCBS": "0.11"}, "precoEconomico": "0.90", "noPreco": {"ISS": "0.04"}, "porFora": {"IBS": "0.02", "CBS": "0.08"}, "totalNota": "1.00", "lucro": "-0.14", "compradorCredito": "0.10", "compradorCusto": "0.90"},
      "2030": {"custoBruto": "1.13", "custoLiquido": "1.00", "creditos": {"IBSCBS": "0.13"}, "precoEconomico": "0.89", "noPreco": {"ISS": "0.04"}, "porFora": {"IBS": "0.03", "CBS": "0.08"}, "totalNota": "1.00", "lucro": "-0.15", "compradorCredito": "0.11", "compradorCusto": "0.89"},
      "2031": {"custoBruto": "1.14", "custoLiquido": "1.00", "creditos": {"IBSCBS": "0.14"}, "precoEconomico": "0.88", "noPreco": {"ISS": "0.03"}, "porFora": {"IBS": "0.05", "CBS": "0.07"}, "totalNota": "1.00", "lucro": "-0.15", "compradorCredito": "0.12", "compradorCusto": "0.88"},
      "2032": {"custoBruto": "1.16", "custoLiquido": "1.00", "creditos": {"IBSCBS": "0.16"}, "precoEconomico": "0.87", "noPreco": {"ISS": "0.03"}, "porFora": {"IBS": "0.06", "CBS": "0.07"}, "totalNota": "1.00", "lucro": "-0.16", "compradorCredito": "0.13", "compradorCusto": "0.87"},
      "2033": {"custoBruto": "1.28", "custoLiquido": "1.00", "creditos": {"IBSCBS": "0.28"}, "precoEconomico": "0.78", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "0.15", "CBS": "0.07"}, "totalNota": "1.00", "lucro": "-0.22", "compradorCredito": "0.22", "compradorCusto": "0.78"},
    },
  },
  "total-centavos-4": {
    colunas: {
      "hoje": {"custoBruto": "1.00", "custoLiquido": "1.00", "creditos": {}, "precoEconomico": "10.01", "noPreco": {"ISS": "0.50", "PISCOFINS": "0.37"}, "porFora": {}, "totalNota": "10.01", "lucro": "8.14", "compradorCredito": "0.00", "compradorCusto": "10.01"},
      "2026": {"custoBruto": "1.00", "custoLiquido": "1.00", "creditos": {}, "precoEconomico": "10.01", "noPreco": {"ISS": "0.50", "PISCOFINS": "0.37"}, "porFora": {}, "totalNota": "10.01", "lucro": "8.14", "compradorCredito": "0.00", "compradorCusto": "10.01"},
      "2027": {"custoBruto": "1.09", "custoLiquido": "1.00", "creditos": {"IBSCBS": "0.09"}, "precoEconomico": "9.20", "noPreco": {"ISS": "0.46"}, "porFora": {"IBS": "0.01", "CBS": "0.80"}, "totalNota": "10.01", "lucro": "7.74", "compradorCredito": "0.81", "compradorCusto": "9.20"},
      "2028": {"custoBruto": "1.09", "custoLiquido": "1.00", "creditos": {"IBSCBS": "0.09"}, "precoEconomico": "9.20", "noPreco": {"ISS": "0.46"}, "porFora": {"IBS": "0.01", "CBS": "0.80"}, "totalNota": "10.01", "lucro": "7.74", "compradorCredito": "0.81", "compradorCusto": "9.20"},
      "2029": {"custoBruto": "1.11", "custoLiquido": "1.00", "creditos": {"IBSCBS": "0.11"}, "precoEconomico": "9.09", "noPreco": {"ISS": "0.41"}, "porFora": {"IBS": "0.16", "CBS": "0.76"}, "totalNota": "10.01", "lucro": "7.68", "compradorCredito": "0.92", "compradorCusto": "9.09"},
      "2030": {"custoBruto": "1.13", "custoLiquido": "1.00", "creditos": {"IBSCBS": "0.13"}, "precoEconomico": "8.94", "noPreco": {"ISS": "0.36"}, "porFora": {"IBS": "0.32", "CBS": "0.75"}, "totalNota": "10.01", "lucro": "7.58", "compradorCredito": "1.07", "compradorCusto": "8.94"},
      "2031": {"custoBruto": "1.14", "custoLiquido": "1.00", "creditos": {"IBSCBS": "0.14"}, "precoEconomico": "8.78", "noPreco": {"ISS": "0.31"}, "porFora": {"IBS": "0.48", "CBS": "0.75"}, "totalNota": "10.01", "lucro": "7.47", "compradorCredito": "1.23", "compradorCusto": "8.78"},
      "2032": {"custoBruto": "1.16", "custoLiquido": "1.00", "creditos": {"IBSCBS": "0.16"}, "precoEconomico": "8.64", "noPreco": {"ISS": "0.26"}, "porFora": {"IBS": "0.63", "CBS": "0.74"}, "totalNota": "10.01", "lucro": "7.38", "compradorCredito": "1.37", "compradorCusto": "8.64"},
      "2033": {"custoBruto": "1.28", "custoLiquido": "1.00", "creditos": {"IBSCBS": "0.28"}, "precoEconomico": "7.85", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "1.47", "CBS": "0.69"}, "totalNota": "10.01", "lucro": "6.85", "compradorCredito": "2.16", "compradorCusto": "7.85"},
    },
  },
  "total-centavos-5": {
    colunas: {
      "hoje": {"custoBruto": "1.00", "custoLiquido": "1.00", "creditos": {}, "precoEconomico": "33.33", "noPreco": {"ISS": "1.67", "PISCOFINS": "1.22"}, "porFora": {}, "totalNota": "33.33", "lucro": "29.44", "compradorCredito": "0.00", "compradorCusto": "33.33"},
      "2026": {"custoBruto": "1.00", "custoLiquido": "1.00", "creditos": {}, "precoEconomico": "33.33", "noPreco": {"ISS": "1.67", "PISCOFINS": "1.22"}, "porFora": {}, "totalNota": "33.33", "lucro": "29.44", "compradorCredito": "0.00", "compradorCusto": "33.33"},
      "2027": {"custoBruto": "1.09", "custoLiquido": "1.00", "creditos": {"IBSCBS": "0.09"}, "precoEconomico": "30.65", "noPreco": {"ISS": "1.53"}, "porFora": {"IBS": "0.03", "CBS": "2.65"}, "totalNota": "33.33", "lucro": "28.12", "compradorCredito": "2.68", "compradorCusto": "30.65"},
      "2028": {"custoBruto": "1.09", "custoLiquido": "1.00", "creditos": {"IBSCBS": "0.09"}, "precoEconomico": "30.65", "noPreco": {"ISS": "1.53"}, "porFora": {"IBS": "0.03", "CBS": "2.65"}, "totalNota": "33.33", "lucro": "28.12", "compradorCredito": "2.68", "compradorCusto": "30.65"},
      "2029": {"custoBruto": "1.11", "custoLiquido": "1.00", "creditos": {"IBSCBS": "0.11"}, "precoEconomico": "30.25", "noPreco": {"ISS": "1.36"}, "porFora": {"IBS": "0.54", "CBS": "2.54"}, "totalNota": "33.33", "lucro": "27.89", "compradorCredito": "3.08", "compradorCusto": "30.25"},
      "2030": {"custoBruto": "1.13", "custoLiquido": "1.00", "creditos": {"IBSCBS": "0.13"}, "precoEconomico": "29.75", "noPreco": {"ISS": "1.19"}, "porFora": {"IBS": "1.07", "CBS": "2.51"}, "totalNota": "33.33", "lucro": "27.56", "compradorCredito": "3.58", "compradorCusto": "29.75"},
      "2031": {"custoBruto": "1.14", "custoLiquido": "1.00", "creditos": {"IBSCBS": "0.14"}, "precoEconomico": "29.27", "noPreco": {"ISS": "1.02"}, "porFora": {"IBS": "1.58", "CBS": "2.48"}, "totalNota": "33.33", "lucro": "27.25", "compradorCredito": "4.06", "compradorCusto": "29.27"},
      "2032": {"custoBruto": "1.16", "custoLiquido": "1.00", "creditos": {"IBSCBS": "0.16"}, "precoEconomico": "28.78", "noPreco": {"ISS": "0.86"}, "porFora": {"IBS": "2.09", "CBS": "2.46"}, "totalNota": "33.33", "lucro": "26.92", "compradorCredito": "4.55", "compradorCusto": "28.78"},
      "2033": {"custoBruto": "1.28", "custoLiquido": "1.00", "creditos": {"IBSCBS": "0.28"}, "precoEconomico": "26.14", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "4.89", "CBS": "2.30"}, "totalNota": "33.33", "lucro": "25.14", "compradorCredito": "7.19", "compradorCusto": "26.14"},
    },
  },
  "total-centavos-6": {
    colunas: {
      "hoje": {"custoBruto": "1.00", "custoLiquido": "1.00", "creditos": {}, "precoEconomico": "1234567.89", "noPreco": {"ISS": "61728.39", "PISCOFINS": "45061.73"}, "porFora": {}, "totalNota": "1234567.89", "lucro": "1127776.77", "compradorCredito": "0.00", "compradorCusto": "1234567.89"},
      "2026": {"custoBruto": "1.00", "custoLiquido": "1.00", "creditos": {}, "precoEconomico": "1234567.89", "noPreco": {"ISS": "61728.39", "PISCOFINS": "45061.73"}, "porFora": {}, "totalNota": "1234567.89", "lucro": "1127776.77", "compradorCredito": "0.00", "compradorCusto": "1234567.89"},
      "2027": {"custoBruto": "1.09", "custoLiquido": "1.00", "creditos": {"IBSCBS": "0.09"}, "precoEconomico": "1135240.06", "noPreco": {"ISS": "56762.00"}, "porFora": {"IBS": "1078.48", "CBS": "98249.35"}, "totalNota": "1234567.89", "lucro": "1078477.06", "compradorCredito": "99327.83", "compradorCusto": "1135240.06"},
      "2028": {"custoBruto": "1.09", "custoLiquido": "1.00", "creditos": {"IBSCBS": "0.09"}, "precoEconomico": "1135240.06", "noPreco": {"ISS": "56762.00"}, "porFora": {"IBS": "1078.48", "CBS": "98249.35"}, "totalNota": "1234567.89", "lucro": "1078477.06", "compradorCredito": "99327.83", "compradorCusto": "1135240.06"},
      "2029": {"custoBruto": "1.11", "custoLiquido": "1.00", "creditos": {"IBSCBS": "0.11"}, "precoEconomico": "1120400.73", "noPreco": {"ISS": "50418.03"}, "porFora": {"IBS": "20008.68", "CBS": "94158.48"}, "totalNota": "1234567.89", "lucro": "1069981.70", "compradorCredito": "114167.16", "compradorCusto": "1120400.73"},
      "2030": {"custoBruto": "1.13", "custoLiquido": "1.00", "creditos": {"IBSCBS": "0.13"}, "precoEconomico": "1101914.96", "noPreco": {"ISS": "44076.60"}, "porFora": {"IBS": "39563.15", "CBS": "93089.78"}, "totalNota": "1234567.89", "lucro": "1057837.36", "compradorCredito": "132652.93", "compradorCusto": "1101914.96"},
      "2031": {"custoBruto": "1.14", "custoLiquido": "1.00", "creditos": {"IBSCBS": "0.14"}, "precoEconomico": "1083851.32", "noPreco": {"ISS": "37934.80"}, "porFora": {"IBS": "58675.92", "CBS": "92040.65"}, "totalNota": "1234567.89", "lucro": "1045915.52", "compradorCredito": "150716.57", "compradorCusto": "1083851.32"},
      "2032": {"custoBruto": "1.16", "custoLiquido": "1.00", "creditos": {"IBSCBS": "0.16"}, "precoEconomico": "1066198.15", "noPreco": {"ISS": "31985.94"}, "porFora": {"IBS": "77359.07", "CBS": "91010.67"}, "totalNota": "1234567.89", "lucro": "1034211.21", "compradorCredito": "168369.74", "compradorCusto": "1066198.15"},
      "2033": {"custoBruto": "1.28", "custoLiquido": "1.00", "creditos": {"IBSCBS": "0.28"}, "precoEconomico": "968288.54", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "181069.96", "CBS": "85209.39"}, "totalNota": "1234567.89", "lucro": "968287.54", "compradorCredito": "266279.35", "compradorCusto": "968288.54"},
    },
  },
  "total-orcamento-misto": {
    colunas: {
      "hoje": {"custoBruto": "5333.33", "custoLiquido": "4613.33", "creditos": {"ICMS": "720.00"}, "precoEconomico": "9000.00", "noPreco": {"ICMS": "1170.00", "PISCOFINS": "285.80", "ISS": "125.00"}, "porFora": {}, "totalNota": "9000.00", "lucro": "2805.87", "compradorCredito": "1170.00", "compradorCusto": "7830.00"},
      "2026": {"custoBruto": "5333.33", "custoLiquido": "4613.33", "creditos": {"ICMS": "720.00"}, "precoEconomico": "9000.00", "noPreco": {"ICMS": "1170.00", "PISCOFINS": "285.80", "ISS": "125.00"}, "porFora": {}, "totalNota": "9000.00", "lucro": "2805.87", "compradorCredito": "1170.00", "compradorCusto": "7830.00"},
      "2027": {"custoBruto": "5323.44", "custoLiquido": "4239.08", "creditos": {"IBSCBS": "364.36", "ICMS": "720.00"}, "precoEconomico": "8342.44", "noPreco": {"ICMS": "1087.84", "ISS": "114.94"}, "porFora": {"IBS": "7.14", "CBS": "650.42"}, "totalNota": "9000.00", "lucro": "2900.58", "compradorCredito": "1745.40", "compradorCusto": "7254.60"},
      "2028": {"custoBruto": "5323.44", "custoLiquido": "4239.08", "creditos": {"IBSCBS": "364.36", "ICMS": "720.00"}, "precoEconomico": "8342.44", "noPreco": {"ICMS": "1087.84", "ISS": "114.94"}, "porFora": {"IBS": "7.14", "CBS": "650.42"}, "totalNota": "9000.00", "lucro": "2900.58", "compradorCredito": "1745.40", "compradorCusto": "7254.60"},
      "2029": {"custoBruto": "5308.53", "custoLiquido": "4238.29", "creditos": {"IBSCBS": "422.24", "ICMS": "648.00"}, "precoEconomico": "8235.32", "noPreco": {"ICMS": "966.57", "ISS": "102.10"}, "porFora": {"IBS": "134.02", "CBS": "630.66"}, "totalNota": "9000.00", "lucro": "2928.36", "compradorCredito": "1731.25", "compradorCusto": "7268.75"},
      "2030": {"custoBruto": "5309.64", "custoLiquido": "4237.49", "creditos": {"IBSCBS": "496.15", "ICMS": "576.00"}, "precoEconomico": "8101.28", "noPreco": {"ICMS": "845.27", "ISS": "89.26"}, "porFora": {"IBS": "268.04", "CBS": "630.68"}, "totalNota": "9000.00", "lucro": "2929.26", "compradorCredito": "1743.99", "compradorCusto": "7256.01"},
      "2031": {"custoBruto": "5310.76", "custoLiquido": "4236.70", "creditos": {"IBSCBS": "570.06", "ICMS": "504.00"}, "precoEconomico": "7967.73", "noPreco": {"ICMS": "727.39", "ISS": "76.82"}, "porFora": {"IBS": "401.88", "CBS": "630.39"}, "totalNota": "9000.00", "lucro": "2926.82", "compradorCredito": "1759.66", "compradorCusto": "7240.34"},
      "2032": {"custoBruto": "5311.88", "custoLiquido": "4235.90", "creditos": {"IBSCBS": "643.98", "ICMS": "432.00"}, "precoEconomico": "7834.82", "noPreco": {"ICMS": "612.98", "ISS": "64.77"}, "porFora": {"IBS": "535.35", "CBS": "629.83"}, "totalNota": "9000.00", "lucro": "2921.17", "compradorCredito": "1778.16", "compradorCusto": "7221.84"},
      "2033": {"custoBruto": "5318.58", "custoLiquido": "4231.13", "creditos": {"IBSCBS": "1087.45"}, "precoEconomico": "7058.82", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "1320.00", "CBS": "621.18"}, "totalNota": "9000.00", "lucro": "2827.69", "compradorCredito": "1941.18", "compradorCusto": "7058.82"},
    },
    porParcela: [
      {
        "hoje": {"custoBruto": "4240.74", "custoLiquido": "3520.74", "creditos": {"ICMS": "720.00"}, "precoEconomico": "6500.00", "noPreco": {"ICMS": "1170.00", "PISCOFINS": "194.55"}, "porFora": {}, "totalNota": "6500.00", "lucro": "1614.71", "compradorCredito": "1170.00", "compradorCusto": "5330.00"},
        "2026": {"custoBruto": "4240.74", "custoLiquido": "3520.74", "creditos": {"ICMS": "720.00"}, "precoEconomico": "6500.00", "noPreco": {"ICMS": "1170.00", "PISCOFINS": "194.55"}, "porFora": {}, "totalNota": "6500.00", "lucro": "1614.71", "compradorCredito": "1170.00", "compradorCusto": "5330.00"},
        "2027": {"custoBruto": "4138.75", "custoLiquido": "3147.67", "creditos": {"IBSCBS": "271.08", "ICMS": "720.00"}, "precoEconomico": "6043.57", "noPreco": {"ICMS": "1087.84"}, "porFora": {"IBS": "4.96", "CBS": "451.47"}, "totalNota": "6500.00", "lucro": "1808.06", "compradorCredito": "1544.27", "compradorCusto": "4955.73"},
        "2028": {"custoBruto": "4138.75", "custoLiquido": "3147.67", "creditos": {"IBSCBS": "271.08", "ICMS": "720.00"}, "precoEconomico": "6043.57", "noPreco": {"ICMS": "1087.84"}, "porFora": {"IBS": "4.96", "CBS": "451.47"}, "totalNota": "6500.00", "lucro": "1808.06", "compradorCredito": "1544.27", "compradorCusto": "4955.73"},
        "2029": {"custoBruto": "4109.24", "custoLiquido": "3147.10", "creditos": {"IBSCBS": "314.14", "ICMS": "648.00"}, "precoEconomico": "5966.51", "noPreco": {"ICMS": "966.57"}, "porFora": {"IBS": "93.50", "CBS": "439.99"}, "totalNota": "6500.00", "lucro": "1852.84", "compradorCredito": "1500.06", "compradorCusto": "4999.94"},
        "2030": {"custoBruto": "4091.65", "custoLiquido": "3146.52", "creditos": {"IBSCBS": "369.13", "ICMS": "576.00"}, "precoEconomico": "5869.91", "noPreco": {"ICMS": "845.27"}, "porFora": {"IBS": "187.92", "CBS": "442.17"}, "totalNota": "6500.00", "lucro": "1878.12", "compradorCredito": "1475.36", "compradorCusto": "5024.64"},
        "2031": {"custoBruto": "4074.07", "custoLiquido": "3145.95", "creditos": {"IBSCBS": "424.12", "ICMS": "504.00"}, "precoEconomico": "5772.93", "noPreco": {"ICMS": "727.39"}, "porFora": {"IBS": "283.06", "CBS": "444.01"}, "totalNota": "6500.00", "lucro": "1899.59", "compradorCredito": "1454.46", "compradorCusto": "5045.54"},
        "2032": {"custoBruto": "4056.49", "custoLiquido": "3145.37", "creditos": {"IBSCBS": "479.12", "ICMS": "432.00"}, "precoEconomico": "5675.77", "noPreco": {"ICMS": "612.98"}, "porFora": {"IBS": "378.70", "CBS": "445.53"}, "totalNota": "6500.00", "lucro": "1917.42", "compradorCredito": "1437.21", "compradorCusto": "5062.79"},
        "2033": {"custoBruto": "3950.99", "custoLiquido": "3141.93", "creditos": {"IBSCBS": "809.06"}, "precoEconomico": "5098.04", "noPreco": {}, "porFora": {"IBS": "953.33", "CBS": "448.63"}, "totalNota": "6500.00", "lucro": "1956.11", "compradorCredito": "1401.96", "compradorCusto": "5098.04"},
      },
      {
        "hoje": {"custoBruto": "1092.59", "custoLiquido": "1092.59", "creditos": {}, "precoEconomico": "2500.00", "noPreco": {"ISS": "125.00", "PISCOFINS": "91.25"}, "porFora": {}, "totalNota": "2500.00", "lucro": "1191.16", "compradorCredito": "0.00", "compradorCusto": "2500.00"},
        "2026": {"custoBruto": "1092.59", "custoLiquido": "1092.59", "creditos": {}, "precoEconomico": "2500.00", "noPreco": {"ISS": "125.00", "PISCOFINS": "91.25"}, "porFora": {}, "totalNota": "2500.00", "lucro": "1191.16", "compradorCredito": "0.00", "compradorCusto": "2500.00"},
        "2027": {"custoBruto": "1184.69", "custoLiquido": "1091.41", "creditos": {"IBSCBS": "93.28"}, "precoEconomico": "2298.87", "noPreco": {"ISS": "114.94"}, "porFora": {"IBS": "2.18", "CBS": "198.95"}, "totalNota": "2500.00", "lucro": "1092.52", "compradorCredito": "201.13", "compradorCusto": "2298.87"},
        "2028": {"custoBruto": "1184.69", "custoLiquido": "1091.41", "creditos": {"IBSCBS": "93.28"}, "precoEconomico": "2298.87", "noPreco": {"ISS": "114.94"}, "porFora": {"IBS": "2.18", "CBS": "198.95"}, "totalNota": "2500.00", "lucro": "1092.52", "compradorCredito": "201.13", "compradorCusto": "2298.87"},
        "2029": {"custoBruto": "1199.29", "custoLiquido": "1091.19", "creditos": {"IBSCBS": "108.10"}, "precoEconomico": "2268.81", "noPreco": {"ISS": "102.10"}, "porFora": {"IBS": "40.52", "CBS": "190.67"}, "totalNota": "2500.00", "lucro": "1075.52", "compradorCredito": "231.19", "compradorCusto": "2268.81"},
        "2030": {"custoBruto": "1217.99", "custoLiquido": "1090.97", "creditos": {"IBSCBS": "127.02"}, "precoEconomico": "2231.37", "noPreco": {"ISS": "89.26"}, "porFora": {"IBS": "80.12", "CBS": "188.51"}, "totalNota": "2500.00", "lucro": "1051.14", "compradorCredito": "268.63", "compradorCusto": "2231.37"},
        "2031": {"custoBruto": "1236.69", "custoLiquido": "1090.75", "creditos": {"IBSCBS": "145.94"}, "precoEconomico": "2194.80", "noPreco": {"ISS": "76.82"}, "porFora": {"IBS": "118.82", "CBS": "186.38"}, "totalNota": "2500.00", "lucro": "1027.23", "compradorCredito": "305.20", "compradorCusto": "2194.80"},
        "2032": {"custoBruto": "1255.39", "custoLiquido": "1090.53", "creditos": {"IBSCBS": "164.86"}, "precoEconomico": "2159.05", "noPreco": {"ISS": "64.77"}, "porFora": {"IBS": "156.65", "CBS": "184.30"}, "totalNota": "2500.00", "lucro": "1003.75", "compradorCredito": "340.95", "compradorCusto": "2159.05"},
        "2033": {"custoBruto": "1367.59", "custoLiquido": "1089.20", "creditos": {"IBSCBS": "278.39"}, "precoEconomico": "1960.78", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "366.67", "CBS": "172.55"}, "totalNota": "2500.00", "lucro": "871.58", "compradorCredito": "539.22", "compradorCusto": "1960.78"},
      },
    ],
  },
  "compra-simples-sem-dados": {
    colunas: {
      "hoje": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2026": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2027": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "13333.33", "noPreco": {"ISS": "666.67"}, "porFora": {"IBS": "12.67", "CBS": "1153.93"}, "totalNota": "14499.93", "lucro": "2666.66", "compradorCredito": "1166.60", "compradorCusto": "13333.33"},
      "2028": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "13333.33", "noPreco": {"ISS": "666.67"}, "porFora": {"IBS": "12.67", "CBS": "1153.93"}, "totalNota": "14499.93", "lucro": "2666.66", "compradorCredito": "1166.60", "compradorCusto": "13333.33"},
      "2029": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "13245.03", "noPreco": {"ISS": "596.03"}, "porFora": {"IBS": "236.54", "CBS": "1113.11"}, "totalNota": "14594.68", "lucro": "2649.00", "compradorCredito": "1349.65", "compradorCusto": "13245.03"},
      "2030": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "13157.89", "noPreco": {"ISS": "526.32"}, "porFora": {"IBS": "472.42", "CBS": "1111.58"}, "totalNota": "14741.89", "lucro": "2631.57", "compradorCredito": "1584.00", "compradorCusto": "13157.89"},
      "2031": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "13071.90", "noPreco": {"ISS": "457.52"}, "porFora": {"IBS": "707.67", "CBS": "1110.07"}, "totalNota": "14889.64", "lucro": "2614.38", "compradorCredito": "1817.74", "compradorCusto": "13071.90"},
      "2032": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "12987.01", "noPreco": {"ISS": "389.61"}, "porFora": {"IBS": "942.29", "CBS": "1108.57"}, "totalNota": "15037.87", "lucro": "2597.40", "compradorCredito": "2050.86", "compradorCusto": "12987.01"},
      "2033": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "12500.00", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "2337.50", "CBS": "1100.00"}, "totalNota": "15937.50", "lucro": "2500.00", "compradorCredito": "3437.50", "compradorCusto": "12500.00"},
    },
  },
  "compra-simples-I-f1": {
    colunas: {
      "hoje": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2026": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2027": {"custoBruto": "10000.00", "custoLiquido": "9938.00", "creditos": {"IBSCBS": "62.00"}, "precoEconomico": "13250.67", "noPreco": {"ISS": "662.53"}, "porFora": {"IBS": "12.59", "CBS": "1146.78"}, "totalNota": "14410.04", "lucro": "2650.14", "compradorCredito": "1159.37", "compradorCusto": "13250.67"},
      "2028": {"custoBruto": "10000.00", "custoLiquido": "9938.00", "creditos": {"IBSCBS": "62.00"}, "precoEconomico": "13250.67", "noPreco": {"ISS": "662.53"}, "porFora": {"IBS": "12.59", "CBS": "1146.78"}, "totalNota": "14410.04", "lucro": "2650.14", "compradorCredito": "1159.37", "compradorCusto": "13250.67"},
      "2029": {"custoBruto": "10000.00", "custoLiquido": "9924.40", "creditos": {"IBSCBS": "75.60"}, "precoEconomico": "13144.90", "noPreco": {"ISS": "591.52"}, "porFora": {"IBS": "234.75", "CBS": "1104.70"}, "totalNota": "14484.35", "lucro": "2628.98", "compradorCredito": "1339.45", "compradorCusto": "13144.90"},
      "2030": {"custoBruto": "10000.00", "custoLiquido": "9910.80", "creditos": {"IBSCBS": "89.20"}, "precoEconomico": "13040.53", "noPreco": {"ISS": "521.62"}, "porFora": {"IBS": "468.21", "CBS": "1101.66"}, "totalNota": "14610.40", "lucro": "2608.11", "compradorCredito": "1569.87", "compradorCusto": "13040.53"},
      "2031": {"custoBruto": "10000.00", "custoLiquido": "9897.20", "creditos": {"IBSCBS": "102.80"}, "precoEconomico": "12937.52", "noPreco": {"ISS": "452.81"}, "porFora": {"IBS": "700.39", "CBS": "1098.65"}, "totalNota": "14736.56", "lucro": "2587.51", "compradorCredito": "1799.04", "compradorCusto": "12937.52"},
      "2032": {"custoBruto": "10000.00", "custoLiquido": "9883.60", "creditos": {"IBSCBS": "116.40"}, "precoEconomico": "12835.84", "noPreco": {"ISS": "385.08"}, "porFora": {"IBS": "931.32", "CBS": "1095.67"}, "totalNota": "14862.83", "lucro": "2567.16", "compradorCredito": "2026.99", "compradorCusto": "12835.84"},
      "2033": {"custoBruto": "10000.00", "custoLiquido": "9802.00", "creditos": {"IBSCBS": "198.00"}, "precoEconomico": "12252.50", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "2291.22", "CBS": "1078.22"}, "totalNota": "15621.94", "lucro": "2450.50", "compradorCredito": "3369.44", "compradorCusto": "12252.50"},
    },
  },
  "compra-simples-I-f2": {
    colunas: {
      "hoje": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2026": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2027": {"custoBruto": "10000.00", "custoLiquido": "9923.68", "creditos": {"IBSCBS": "76.32"}, "precoEconomico": "13231.57", "noPreco": {"ISS": "661.58"}, "porFora": {"IBS": "12.57", "CBS": "1145.13"}, "totalNota": "14389.27", "lucro": "2646.31", "compradorCredito": "1157.70", "compradorCusto": "13231.57"},
      "2028": {"custoBruto": "10000.00", "custoLiquido": "9923.68", "creditos": {"IBSCBS": "76.32"}, "precoEconomico": "13231.57", "noPreco": {"ISS": "661.58"}, "porFora": {"IBS": "12.57", "CBS": "1145.13"}, "totalNota": "14389.27", "lucro": "2646.31", "compradorCredito": "1157.70", "compradorCusto": "13231.57"},
      "2029": {"custoBruto": "10000.00", "custoLiquido": "9906.94", "creditos": {"IBSCBS": "93.06"}, "precoEconomico": "13121.77", "noPreco": {"ISS": "590.48"}, "porFora": {"IBS": "234.34", "CBS": "1102.75"}, "totalNota": "14458.86", "lucro": "2624.35", "compradorCredito": "1337.09", "compradorCusto": "13121.77"},
      "2030": {"custoBruto": "10000.00", "custoLiquido": "9890.19", "creditos": {"IBSCBS": "109.81"}, "precoEconomico": "13013.41", "noPreco": {"ISS": "520.54"}, "porFora": {"IBS": "467.23", "CBS": "1099.37"}, "totalNota": "14580.01", "lucro": "2602.68", "compradorCredito": "1566.60", "compradorCusto": "13013.41"},
      "2031": {"custoBruto": "10000.00", "custoLiquido": "9873.45", "creditos": {"IBSCBS": "126.55"}, "precoEconomico": "12906.47", "noPreco": {"ISS": "451.73"}, "porFora": {"IBS": "698.71", "CBS": "1096.02"}, "totalNota": "14701.20", "lucro": "2581.29", "compradorCredito": "1794.73", "compradorCusto": "12906.47"},
      "2032": {"custoBruto": "10000.00", "custoLiquido": "9856.71", "creditos": {"IBSCBS": "143.29"}, "precoEconomico": "12800.92", "noPreco": {"ISS": "384.03"}, "porFora": {"IBS": "928.78", "CBS": "1092.69"}, "totalNota": "14822.39", "lucro": "2560.18", "compradorCredito": "2021.47", "compradorCusto": "12800.92"},
      "2033": {"custoBruto": "10000.00", "custoLiquido": "9756.26", "creditos": {"IBSCBS": "243.74"}, "precoEconomico": "12195.33", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "2280.53", "CBS": "1073.19"}, "totalNota": "15549.05", "lucro": "2439.07", "compradorCredito": "3353.72", "compradorCusto": "12195.33"},
    },
  },
  "compra-simples-I-f3": {
    colunas: {
      "hoje": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2026": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2027": {"custoBruto": "10000.00", "custoLiquido": "9882.59", "creditos": {"IBSCBS": "117.41"}, "precoEconomico": "13176.79", "noPreco": {"ISS": "658.84"}, "porFora": {"IBS": "12.52", "CBS": "1140.39"}, "totalNota": "14329.70", "lucro": "2635.36", "compradorCredito": "1152.91", "compradorCusto": "13176.79"},
      "2028": {"custoBruto": "10000.00", "custoLiquido": "9882.59", "creditos": {"IBSCBS": "117.41"}, "precoEconomico": "13176.79", "noPreco": {"ISS": "658.84"}, "porFora": {"IBS": "12.52", "CBS": "1140.39"}, "totalNota": "14329.70", "lucro": "2635.36", "compradorCredito": "1152.91", "compradorCusto": "13176.79"},
      "2029": {"custoBruto": "10000.00", "custoLiquido": "9857.21", "creditos": {"IBSCBS": "142.79"}, "precoEconomico": "13055.91", "noPreco": {"ISS": "587.52"}, "porFora": {"IBS": "233.16", "CBS": "1097.22"}, "totalNota": "14386.29", "lucro": "2611.18", "compradorCredito": "1330.38", "compradorCusto": "13055.91"},
      "2030": {"custoBruto": "10000.00", "custoLiquido": "9831.83", "creditos": {"IBSCBS": "168.17"}, "precoEconomico": "12936.62", "noPreco": {"ISS": "517.46"}, "porFora": {"IBS": "464.48", "CBS": "1092.89"}, "totalNota": "14493.99", "lucro": "2587.33", "compradorCredito": "1557.37", "compradorCusto": "12936.62"},
      "2031": {"custoBruto": "10000.00", "custoLiquido": "9806.46", "creditos": {"IBSCBS": "193.54"}, "precoEconomico": "12818.90", "noPreco": {"ISS": "448.66"}, "porFora": {"IBS": "693.97", "CBS": "1088.58"}, "totalNota": "14601.45", "lucro": "2563.78", "compradorCredito": "1782.55", "compradorCusto": "12818.90"},
      "2032": {"custoBruto": "10000.00", "custoLiquido": "9781.08", "creditos": {"IBSCBS": "218.92"}, "precoEconomico": "12702.70", "noPreco": {"ISS": "381.08"}, "porFora": {"IBS": "921.66", "CBS": "1084.30"}, "totalNota": "14708.66", "lucro": "2540.54", "compradorCredito": "2005.96", "compradorCusto": "12702.70"},
      "2033": {"custoBruto": "10000.00", "custoLiquido": "9628.82", "creditos": {"IBSCBS": "371.18"}, "precoEconomico": "12036.03", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "2250.74", "CBS": "1059.17"}, "totalNota": "15345.94", "lucro": "2407.21", "compradorCredito": "3309.91", "compradorCusto": "12036.03"},
    },
  },
  "compra-simples-I-f4": {
    colunas: {
      "hoje": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2026": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2027": {"custoBruto": "10000.00", "custoLiquido": "9862.40", "creditos": {"IBSCBS": "137.60"}, "precoEconomico": "13149.87", "noPreco": {"ISS": "657.49"}, "porFora": {"IBS": "12.49", "CBS": "1138.06"}, "totalNota": "14300.42", "lucro": "2629.98", "compradorCredito": "1150.55", "compradorCusto": "13149.87"},
      "2028": {"custoBruto": "10000.00", "custoLiquido": "9862.40", "creditos": {"IBSCBS": "137.60"}, "precoEconomico": "13149.87", "noPreco": {"ISS": "657.49"}, "porFora": {"IBS": "12.49", "CBS": "1138.06"}, "totalNota": "14300.42", "lucro": "2629.98", "compradorCredito": "1150.55", "compradorCusto": "13149.87"},
      "2029": {"custoBruto": "10000.00", "custoLiquido": "9832.66", "creditos": {"IBSCBS": "167.34"}, "precoEconomico": "13023.39", "noPreco": {"ISS": "586.05"}, "porFora": {"IBS": "232.58", "CBS": "1094.49"}, "totalNota": "14350.46", "lucro": "2604.68", "compradorCredito": "1327.07", "compradorCusto": "13023.39"},
      "2030": {"custoBruto": "10000.00", "custoLiquido": "9802.92", "creditos": {"IBSCBS": "197.08"}, "precoEconomico": "12898.58", "noPreco": {"ISS": "515.94"}, "porFora": {"IBS": "463.11", "CBS": "1089.67"}, "totalNota": "14451.36", "lucro": "2579.72", "compradorCredito": "1552.78", "compradorCusto": "12898.58"},
      "2031": {"custoBruto": "10000.00", "custoLiquido": "9773.18", "creditos": {"IBSCBS": "226.82"}, "precoEconomico": "12775.40", "noPreco": {"ISS": "447.14"}, "porFora": {"IBS": "691.62", "CBS": "1084.89"}, "totalNota": "14551.91", "lucro": "2555.08", "compradorCredito": "1776.51", "compradorCusto": "12775.40"},
      "2032": {"custoBruto": "10000.00", "custoLiquido": "9743.44", "creditos": {"IBSCBS": "256.56"}, "precoEconomico": "12653.82", "noPreco": {"ISS": "379.61"}, "porFora": {"IBS": "918.11", "CBS": "1080.13"}, "totalNota": "14652.06", "lucro": "2530.77", "compradorCredito": "1998.24", "compradorCusto": "12653.82"},
      "2033": {"custoBruto": "10000.00", "custoLiquido": "9565.00", "creditos": {"IBSCBS": "435.00"}, "precoEconomico": "11956.25", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "2235.82", "CBS": "1052.15"}, "totalNota": "15244.22", "lucro": "2391.25", "compradorCredito": "3287.97", "compradorCusto": "11956.25"},
    },
  },
  "compra-simples-I-f5": {
    colunas: {
      "hoje": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2026": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2027": {"custoBruto": "10000.00", "custoLiquido": "9853.52", "creditos": {"IBSCBS": "146.48"}, "precoEconomico": "13138.03", "noPreco": {"ISS": "656.90"}, "porFora": {"IBS": "12.48", "CBS": "1137.03"}, "totalNota": "14287.54", "lucro": "2627.61", "compradorCredito": "1149.51", "compradorCusto": "13138.03"},
      "2028": {"custoBruto": "10000.00", "custoLiquido": "9853.52", "creditos": {"IBSCBS": "146.48"}, "precoEconomico": "13138.03", "noPreco": {"ISS": "656.90"}, "porFora": {"IBS": "12.48", "CBS": "1137.03"}, "totalNota": "14287.54", "lucro": "2627.61", "compradorCredito": "1149.51", "compradorCusto": "13138.03"},
      "2029": {"custoBruto": "10000.00", "custoLiquido": "9821.87", "creditos": {"IBSCBS": "178.13"}, "precoEconomico": "13009.10", "noPreco": {"ISS": "585.41"}, "porFora": {"IBS": "232.32", "CBS": "1093.28"}, "totalNota": "14334.70", "lucro": "2601.82", "compradorCredito": "1325.60", "compradorCusto": "13009.10"},
      "2030": {"custoBruto": "10000.00", "custoLiquido": "9790.21", "creditos": {"IBSCBS": "209.79"}, "precoEconomico": "12881.86", "noPreco": {"ISS": "515.27"}, "porFora": {"IBS": "462.51", "CBS": "1088.26"}, "totalNota": "14432.63", "lucro": "2576.38", "compradorCredito": "1550.77", "compradorCusto": "12881.86"},
      "2031": {"custoBruto": "10000.00", "custoLiquido": "9758.55", "creditos": {"IBSCBS": "241.45"}, "precoEconomico": "12756.27", "noPreco": {"ISS": "446.47"}, "porFora": {"IBS": "690.58", "CBS": "1083.26"}, "totalNota": "14530.11", "lucro": "2551.25", "compradorCredito": "1773.84", "compradorCusto": "12756.27"},
      "2032": {"custoBruto": "10000.00", "custoLiquido": "9726.89", "creditos": {"IBSCBS": "273.11"}, "precoEconomico": "12632.32", "noPreco": {"ISS": "378.97"}, "porFora": {"IBS": "916.55", "CBS": "1078.30"}, "totalNota": "14627.17", "lucro": "2526.46", "compradorCredito": "1994.85", "compradorCusto": "12632.32"},
      "2033": {"custoBruto": "10000.00", "custoLiquido": "9536.95", "creditos": {"IBSCBS": "463.05"}, "precoEconomico": "11921.19", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "2229.26", "CBS": "1049.06"}, "totalNota": "15199.51", "lucro": "2384.24", "compradorCredito": "3278.32", "compradorCusto": "11921.19"},
    },
  },
  "compra-simples-I-f5-topo": {
    colunas: {
      "hoje": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2026": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2027": {"custoBruto": "10000.00", "custoLiquido": "9815.94", "creditos": {"IBSCBS": "184.06"}, "precoEconomico": "13087.92", "noPreco": {"ISS": "654.40"}, "porFora": {"IBS": "12.43", "CBS": "1132.69"}, "totalNota": "14233.04", "lucro": "2617.58", "compradorCredito": "1145.12", "compradorCusto": "13087.92"},
      "2028": {"custoBruto": "10000.00", "custoLiquido": "9815.94", "creditos": {"IBSCBS": "184.06"}, "precoEconomico": "13087.92", "noPreco": {"ISS": "654.40"}, "porFora": {"IBS": "12.43", "CBS": "1132.69"}, "totalNota": "14233.04", "lucro": "2617.58", "compradorCredito": "1145.12", "compradorCusto": "13087.92"},
      "2029": {"custoBruto": "10000.00", "custoLiquido": "9776.16", "creditos": {"IBSCBS": "223.84"}, "precoEconomico": "12948.56", "noPreco": {"ISS": "582.69"}, "porFora": {"IBS": "231.24", "CBS": "1088.20"}, "totalNota": "14268.00", "lucro": "2589.71", "compradorCredito": "1319.44", "compradorCusto": "12948.56"},
      "2030": {"custoBruto": "10000.00", "custoLiquido": "9736.37", "creditos": {"IBSCBS": "263.63"}, "precoEconomico": "12811.01", "noPreco": {"ISS": "512.44"}, "porFora": {"IBS": "459.97", "CBS": "1082.27"}, "totalNota": "14353.25", "lucro": "2562.20", "compradorCredito": "1542.24", "compradorCusto": "12811.01"},
      "2031": {"custoBruto": "10000.00", "custoLiquido": "9696.59", "creditos": {"IBSCBS": "303.41"}, "precoEconomico": "12675.28", "noPreco": {"ISS": "443.63"}, "porFora": {"IBS": "686.20", "CBS": "1076.38"}, "totalNota": "14437.86", "lucro": "2535.06", "compradorCredito": "1762.58", "compradorCusto": "12675.28"},
      "2032": {"custoBruto": "10000.00", "custoLiquido": "9656.81", "creditos": {"IBSCBS": "343.19"}, "precoEconomico": "12541.31", "noPreco": {"ISS": "376.24"}, "porFora": {"IBS": "909.95", "CBS": "1070.53"}, "totalNota": "14521.79", "lucro": "2508.26", "compradorCredito": "1980.48", "compradorCusto": "12541.31"},
      "2033": {"custoBruto": "10000.00", "custoLiquido": "9418.12", "creditos": {"IBSCBS": "581.88"}, "precoEconomico": "11772.65", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "2201.49", "CBS": "1035.99"}, "totalNota": "15010.13", "lucro": "2354.53", "compradorCredito": "3237.48", "compradorCusto": "11772.65"},
    },
  },
  "compra-simples-I-f6": {
    colunas: {
      "hoje": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2026": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2027": {"custoBruto": "10000.00", "custoLiquido": "9617.30", "creditos": {"IBSCBS": "382.70"}, "precoEconomico": "12823.07", "noPreco": {"ISS": "641.15"}, "porFora": {"IBS": "12.18", "CBS": "1109.77"}, "totalNota": "13945.02", "lucro": "2564.62", "compradorCredito": "1121.95", "compradorCusto": "12823.07"},
      "2028": {"custoBruto": "10000.00", "custoLiquido": "9617.30", "creditos": {"IBSCBS": "382.70"}, "precoEconomico": "12823.07", "noPreco": {"ISS": "641.15"}, "porFora": {"IBS": "12.18", "CBS": "1109.77"}, "totalNota": "13945.02", "lucro": "2564.62", "compradorCredito": "1121.95", "compradorCusto": "12823.07"},
      "2029": {"custoBruto": "10000.00", "custoLiquido": "9617.30", "creditos": {"IBSCBS": "382.70"}, "precoEconomico": "12738.15", "noPreco": {"ISS": "573.22"}, "porFora": {"IBS": "227.48", "CBS": "1070.51"}, "totalNota": "14036.14", "lucro": "2547.63", "compradorCredito": "1297.99", "compradorCusto": "12738.15"},
      "2030": {"custoBruto": "10000.00", "custoLiquido": "9617.30", "creditos": {"IBSCBS": "382.70"}, "precoEconomico": "12654.34", "noPreco": {"ISS": "506.17"}, "porFora": {"IBS": "454.34", "CBS": "1069.04"}, "totalNota": "14177.72", "lucro": "2530.87", "compradorCredito": "1523.38", "compradorCusto": "12654.34"},
      "2031": {"custoBruto": "10000.00", "custoLiquido": "9617.30", "creditos": {"IBSCBS": "382.70"}, "precoEconomico": "12571.63", "noPreco": {"ISS": "440.01"}, "porFora": {"IBS": "680.58", "CBS": "1067.58"}, "totalNota": "14319.79", "lucro": "2514.32", "compradorCredito": "1748.16", "compradorCusto": "12571.63"},
      "2032": {"custoBruto": "10000.00", "custoLiquido": "9617.30", "creditos": {"IBSCBS": "382.70"}, "precoEconomico": "12490.00", "noPreco": {"ISS": "374.70"}, "porFora": {"IBS": "906.22", "CBS": "1066.15"}, "totalNota": "14462.37", "lucro": "2498.00", "compradorCredito": "1972.37", "compradorCusto": "12490.00"},
      "2033": {"custoBruto": "10000.00", "custoLiquido": "9617.30", "creditos": {"IBSCBS": "382.70"}, "precoEconomico": "12021.63", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "2248.04", "CBS": "1057.90"}, "totalNota": "15327.57", "lucro": "2404.33", "compradorCredito": "3305.94", "compradorCusto": "12021.63"},
    },
  },
  "compra-simples-II-f1": {
    colunas: {
      "hoje": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2026": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2027": {"custoBruto": "10000.00", "custoLiquido": "9938.00", "creditos": {"IBSCBS": "62.00"}, "precoEconomico": "13250.67", "noPreco": {"ISS": "662.53"}, "porFora": {"IBS": "12.59", "CBS": "1146.78"}, "totalNota": "14410.04", "lucro": "2650.14", "compradorCredito": "1159.37", "compradorCusto": "13250.67"},
      "2028": {"custoBruto": "10000.00", "custoLiquido": "9938.00", "creditos": {"IBSCBS": "62.00"}, "precoEconomico": "13250.67", "noPreco": {"ISS": "662.53"}, "porFora": {"IBS": "12.59", "CBS": "1146.78"}, "totalNota": "14410.04", "lucro": "2650.14", "compradorCredito": "1159.37", "compradorCusto": "13250.67"},
      "2029": {"custoBruto": "10000.00", "custoLiquido": "9924.40", "creditos": {"IBSCBS": "75.60"}, "precoEconomico": "13144.90", "noPreco": {"ISS": "591.52"}, "porFora": {"IBS": "234.75", "CBS": "1104.70"}, "totalNota": "14484.35", "lucro": "2628.98", "compradorCredito": "1339.45", "compradorCusto": "13144.90"},
      "2030": {"custoBruto": "10000.00", "custoLiquido": "9910.80", "creditos": {"IBSCBS": "89.20"}, "precoEconomico": "13040.53", "noPreco": {"ISS": "521.62"}, "porFora": {"IBS": "468.21", "CBS": "1101.66"}, "totalNota": "14610.40", "lucro": "2608.11", "compradorCredito": "1569.87", "compradorCusto": "13040.53"},
      "2031": {"custoBruto": "10000.00", "custoLiquido": "9897.20", "creditos": {"IBSCBS": "102.80"}, "precoEconomico": "12937.52", "noPreco": {"ISS": "452.81"}, "porFora": {"IBS": "700.39", "CBS": "1098.65"}, "totalNota": "14736.56", "lucro": "2587.51", "compradorCredito": "1799.04", "compradorCusto": "12937.52"},
      "2032": {"custoBruto": "10000.00", "custoLiquido": "9883.60", "creditos": {"IBSCBS": "116.40"}, "precoEconomico": "12835.84", "noPreco": {"ISS": "385.08"}, "porFora": {"IBS": "931.32", "CBS": "1095.67"}, "totalNota": "14862.83", "lucro": "2567.16", "compradorCredito": "2026.99", "compradorCusto": "12835.84"},
      "2033": {"custoBruto": "10000.00", "custoLiquido": "9802.00", "creditos": {"IBSCBS": "198.00"}, "precoEconomico": "12252.50", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "2291.22", "CBS": "1078.22"}, "totalNota": "15621.94", "lucro": "2450.50", "compradorCredito": "3369.44", "compradorCusto": "12252.50"},
    },
  },
  "compra-simples-II-f2": {
    colunas: {
      "hoje": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2026": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2027": {"custoBruto": "10000.00", "custoLiquido": "9923.68", "creditos": {"IBSCBS": "76.32"}, "precoEconomico": "13231.57", "noPreco": {"ISS": "661.58"}, "porFora": {"IBS": "12.57", "CBS": "1145.13"}, "totalNota": "14389.27", "lucro": "2646.31", "compradorCredito": "1157.70", "compradorCusto": "13231.57"},
      "2028": {"custoBruto": "10000.00", "custoLiquido": "9923.68", "creditos": {"IBSCBS": "76.32"}, "precoEconomico": "13231.57", "noPreco": {"ISS": "661.58"}, "porFora": {"IBS": "12.57", "CBS": "1145.13"}, "totalNota": "14389.27", "lucro": "2646.31", "compradorCredito": "1157.70", "compradorCusto": "13231.57"},
      "2029": {"custoBruto": "10000.00", "custoLiquido": "9906.94", "creditos": {"IBSCBS": "93.06"}, "precoEconomico": "13121.77", "noPreco": {"ISS": "590.48"}, "porFora": {"IBS": "234.34", "CBS": "1102.75"}, "totalNota": "14458.86", "lucro": "2624.35", "compradorCredito": "1337.09", "compradorCusto": "13121.77"},
      "2030": {"custoBruto": "10000.00", "custoLiquido": "9890.19", "creditos": {"IBSCBS": "109.81"}, "precoEconomico": "13013.41", "noPreco": {"ISS": "520.54"}, "porFora": {"IBS": "467.23", "CBS": "1099.37"}, "totalNota": "14580.01", "lucro": "2602.68", "compradorCredito": "1566.60", "compradorCusto": "13013.41"},
      "2031": {"custoBruto": "10000.00", "custoLiquido": "9873.45", "creditos": {"IBSCBS": "126.55"}, "precoEconomico": "12906.47", "noPreco": {"ISS": "451.73"}, "porFora": {"IBS": "698.71", "CBS": "1096.02"}, "totalNota": "14701.20", "lucro": "2581.29", "compradorCredito": "1794.73", "compradorCusto": "12906.47"},
      "2032": {"custoBruto": "10000.00", "custoLiquido": "9856.71", "creditos": {"IBSCBS": "143.29"}, "precoEconomico": "12800.92", "noPreco": {"ISS": "384.03"}, "porFora": {"IBS": "928.78", "CBS": "1092.69"}, "totalNota": "14822.39", "lucro": "2560.18", "compradorCredito": "2021.47", "compradorCusto": "12800.92"},
      "2033": {"custoBruto": "10000.00", "custoLiquido": "9756.26", "creditos": {"IBSCBS": "243.74"}, "precoEconomico": "12195.33", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "2280.53", "CBS": "1073.19"}, "totalNota": "15549.05", "lucro": "2439.07", "compradorCredito": "3353.72", "compradorCusto": "12195.33"},
    },
  },
  "compra-simples-II-f3": {
    colunas: {
      "hoje": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2026": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2027": {"custoBruto": "10000.00", "custoLiquido": "9882.59", "creditos": {"IBSCBS": "117.41"}, "precoEconomico": "13176.79", "noPreco": {"ISS": "658.84"}, "porFora": {"IBS": "12.52", "CBS": "1140.39"}, "totalNota": "14329.70", "lucro": "2635.36", "compradorCredito": "1152.91", "compradorCusto": "13176.79"},
      "2028": {"custoBruto": "10000.00", "custoLiquido": "9882.59", "creditos": {"IBSCBS": "117.41"}, "precoEconomico": "13176.79", "noPreco": {"ISS": "658.84"}, "porFora": {"IBS": "12.52", "CBS": "1140.39"}, "totalNota": "14329.70", "lucro": "2635.36", "compradorCredito": "1152.91", "compradorCusto": "13176.79"},
      "2029": {"custoBruto": "10000.00", "custoLiquido": "9857.21", "creditos": {"IBSCBS": "142.79"}, "precoEconomico": "13055.91", "noPreco": {"ISS": "587.52"}, "porFora": {"IBS": "233.16", "CBS": "1097.22"}, "totalNota": "14386.29", "lucro": "2611.18", "compradorCredito": "1330.38", "compradorCusto": "13055.91"},
      "2030": {"custoBruto": "10000.00", "custoLiquido": "9831.83", "creditos": {"IBSCBS": "168.17"}, "precoEconomico": "12936.62", "noPreco": {"ISS": "517.46"}, "porFora": {"IBS": "464.48", "CBS": "1092.89"}, "totalNota": "14493.99", "lucro": "2587.33", "compradorCredito": "1557.37", "compradorCusto": "12936.62"},
      "2031": {"custoBruto": "10000.00", "custoLiquido": "9806.46", "creditos": {"IBSCBS": "193.54"}, "precoEconomico": "12818.90", "noPreco": {"ISS": "448.66"}, "porFora": {"IBS": "693.97", "CBS": "1088.58"}, "totalNota": "14601.45", "lucro": "2563.78", "compradorCredito": "1782.55", "compradorCusto": "12818.90"},
      "2032": {"custoBruto": "10000.00", "custoLiquido": "9781.08", "creditos": {"IBSCBS": "218.92"}, "precoEconomico": "12702.70", "noPreco": {"ISS": "381.08"}, "porFora": {"IBS": "921.66", "CBS": "1084.30"}, "totalNota": "14708.66", "lucro": "2540.54", "compradorCredito": "2005.96", "compradorCusto": "12702.70"},
      "2033": {"custoBruto": "10000.00", "custoLiquido": "9628.82", "creditos": {"IBSCBS": "371.18"}, "precoEconomico": "12036.03", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "2250.74", "CBS": "1059.17"}, "totalNota": "15345.94", "lucro": "2407.21", "compradorCredito": "3309.91", "compradorCusto": "12036.03"},
    },
  },
  "compra-simples-II-f4": {
    colunas: {
      "hoje": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2026": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2027": {"custoBruto": "10000.00", "custoLiquido": "9862.40", "creditos": {"IBSCBS": "137.60"}, "precoEconomico": "13149.87", "noPreco": {"ISS": "657.49"}, "porFora": {"IBS": "12.49", "CBS": "1138.06"}, "totalNota": "14300.42", "lucro": "2629.98", "compradorCredito": "1150.55", "compradorCusto": "13149.87"},
      "2028": {"custoBruto": "10000.00", "custoLiquido": "9862.40", "creditos": {"IBSCBS": "137.60"}, "precoEconomico": "13149.87", "noPreco": {"ISS": "657.49"}, "porFora": {"IBS": "12.49", "CBS": "1138.06"}, "totalNota": "14300.42", "lucro": "2629.98", "compradorCredito": "1150.55", "compradorCusto": "13149.87"},
      "2029": {"custoBruto": "10000.00", "custoLiquido": "9832.66", "creditos": {"IBSCBS": "167.34"}, "precoEconomico": "13023.39", "noPreco": {"ISS": "586.05"}, "porFora": {"IBS": "232.58", "CBS": "1094.49"}, "totalNota": "14350.46", "lucro": "2604.68", "compradorCredito": "1327.07", "compradorCusto": "13023.39"},
      "2030": {"custoBruto": "10000.00", "custoLiquido": "9802.92", "creditos": {"IBSCBS": "197.08"}, "precoEconomico": "12898.58", "noPreco": {"ISS": "515.94"}, "porFora": {"IBS": "463.11", "CBS": "1089.67"}, "totalNota": "14451.36", "lucro": "2579.72", "compradorCredito": "1552.78", "compradorCusto": "12898.58"},
      "2031": {"custoBruto": "10000.00", "custoLiquido": "9773.18", "creditos": {"IBSCBS": "226.82"}, "precoEconomico": "12775.40", "noPreco": {"ISS": "447.14"}, "porFora": {"IBS": "691.62", "CBS": "1084.89"}, "totalNota": "14551.91", "lucro": "2555.08", "compradorCredito": "1776.51", "compradorCusto": "12775.40"},
      "2032": {"custoBruto": "10000.00", "custoLiquido": "9743.44", "creditos": {"IBSCBS": "256.56"}, "precoEconomico": "12653.82", "noPreco": {"ISS": "379.61"}, "porFora": {"IBS": "918.11", "CBS": "1080.13"}, "totalNota": "14652.06", "lucro": "2530.77", "compradorCredito": "1998.24", "compradorCusto": "12653.82"},
      "2033": {"custoBruto": "10000.00", "custoLiquido": "9565.00", "creditos": {"IBSCBS": "435.00"}, "precoEconomico": "11956.25", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "2235.82", "CBS": "1052.15"}, "totalNota": "15244.22", "lucro": "2391.25", "compradorCredito": "3287.97", "compradorCusto": "11956.25"},
    },
  },
  "compra-simples-II-f5": {
    colunas: {
      "hoje": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2026": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2027": {"custoBruto": "10000.00", "custoLiquido": "9853.52", "creditos": {"IBSCBS": "146.48"}, "precoEconomico": "13138.03", "noPreco": {"ISS": "656.90"}, "porFora": {"IBS": "12.48", "CBS": "1137.03"}, "totalNota": "14287.54", "lucro": "2627.61", "compradorCredito": "1149.51", "compradorCusto": "13138.03"},
      "2028": {"custoBruto": "10000.00", "custoLiquido": "9853.52", "creditos": {"IBSCBS": "146.48"}, "precoEconomico": "13138.03", "noPreco": {"ISS": "656.90"}, "porFora": {"IBS": "12.48", "CBS": "1137.03"}, "totalNota": "14287.54", "lucro": "2627.61", "compradorCredito": "1149.51", "compradorCusto": "13138.03"},
      "2029": {"custoBruto": "10000.00", "custoLiquido": "9821.87", "creditos": {"IBSCBS": "178.13"}, "precoEconomico": "13009.10", "noPreco": {"ISS": "585.41"}, "porFora": {"IBS": "232.32", "CBS": "1093.28"}, "totalNota": "14334.70", "lucro": "2601.82", "compradorCredito": "1325.60", "compradorCusto": "13009.10"},
      "2030": {"custoBruto": "10000.00", "custoLiquido": "9790.21", "creditos": {"IBSCBS": "209.79"}, "precoEconomico": "12881.86", "noPreco": {"ISS": "515.27"}, "porFora": {"IBS": "462.51", "CBS": "1088.26"}, "totalNota": "14432.63", "lucro": "2576.38", "compradorCredito": "1550.77", "compradorCusto": "12881.86"},
      "2031": {"custoBruto": "10000.00", "custoLiquido": "9758.55", "creditos": {"IBSCBS": "241.45"}, "precoEconomico": "12756.27", "noPreco": {"ISS": "446.47"}, "porFora": {"IBS": "690.58", "CBS": "1083.26"}, "totalNota": "14530.11", "lucro": "2551.25", "compradorCredito": "1773.84", "compradorCusto": "12756.27"},
      "2032": {"custoBruto": "10000.00", "custoLiquido": "9726.89", "creditos": {"IBSCBS": "273.11"}, "precoEconomico": "12632.32", "noPreco": {"ISS": "378.97"}, "porFora": {"IBS": "916.55", "CBS": "1078.30"}, "totalNota": "14627.17", "lucro": "2526.46", "compradorCredito": "1994.85", "compradorCusto": "12632.32"},
      "2033": {"custoBruto": "10000.00", "custoLiquido": "9536.95", "creditos": {"IBSCBS": "463.05"}, "precoEconomico": "11921.19", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "2229.26", "CBS": "1049.06"}, "totalNota": "15199.51", "lucro": "2384.24", "compradorCredito": "3278.32", "compradorCusto": "11921.19"},
    },
  },
  "compra-simples-II-f5-topo": {
    colunas: {
      "hoje": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2026": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2027": {"custoBruto": "10000.00", "custoLiquido": "9815.94", "creditos": {"IBSCBS": "184.06"}, "precoEconomico": "13087.92", "noPreco": {"ISS": "654.40"}, "porFora": {"IBS": "12.43", "CBS": "1132.69"}, "totalNota": "14233.04", "lucro": "2617.58", "compradorCredito": "1145.12", "compradorCusto": "13087.92"},
      "2028": {"custoBruto": "10000.00", "custoLiquido": "9815.94", "creditos": {"IBSCBS": "184.06"}, "precoEconomico": "13087.92", "noPreco": {"ISS": "654.40"}, "porFora": {"IBS": "12.43", "CBS": "1132.69"}, "totalNota": "14233.04", "lucro": "2617.58", "compradorCredito": "1145.12", "compradorCusto": "13087.92"},
      "2029": {"custoBruto": "10000.00", "custoLiquido": "9776.16", "creditos": {"IBSCBS": "223.84"}, "precoEconomico": "12948.56", "noPreco": {"ISS": "582.69"}, "porFora": {"IBS": "231.24", "CBS": "1088.20"}, "totalNota": "14268.00", "lucro": "2589.71", "compradorCredito": "1319.44", "compradorCusto": "12948.56"},
      "2030": {"custoBruto": "10000.00", "custoLiquido": "9736.37", "creditos": {"IBSCBS": "263.63"}, "precoEconomico": "12811.01", "noPreco": {"ISS": "512.44"}, "porFora": {"IBS": "459.97", "CBS": "1082.27"}, "totalNota": "14353.25", "lucro": "2562.20", "compradorCredito": "1542.24", "compradorCusto": "12811.01"},
      "2031": {"custoBruto": "10000.00", "custoLiquido": "9696.59", "creditos": {"IBSCBS": "303.41"}, "precoEconomico": "12675.28", "noPreco": {"ISS": "443.63"}, "porFora": {"IBS": "686.20", "CBS": "1076.38"}, "totalNota": "14437.86", "lucro": "2535.06", "compradorCredito": "1762.58", "compradorCusto": "12675.28"},
      "2032": {"custoBruto": "10000.00", "custoLiquido": "9656.81", "creditos": {"IBSCBS": "343.19"}, "precoEconomico": "12541.31", "noPreco": {"ISS": "376.24"}, "porFora": {"IBS": "909.95", "CBS": "1070.53"}, "totalNota": "14521.79", "lucro": "2508.26", "compradorCredito": "1980.48", "compradorCusto": "12541.31"},
      "2033": {"custoBruto": "10000.00", "custoLiquido": "9418.12", "creditos": {"IBSCBS": "581.88"}, "precoEconomico": "11772.65", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "2201.49", "CBS": "1035.99"}, "totalNota": "15010.13", "lucro": "2354.53", "compradorCredito": "3237.48", "compradorCusto": "11772.65"},
    },
  },
  "compra-simples-II-f6": {
    colunas: {
      "hoje": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2026": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2027": {"custoBruto": "10000.00", "custoLiquido": "9617.30", "creditos": {"IBSCBS": "382.70"}, "precoEconomico": "12823.07", "noPreco": {"ISS": "641.15"}, "porFora": {"IBS": "12.18", "CBS": "1109.77"}, "totalNota": "13945.02", "lucro": "2564.62", "compradorCredito": "1121.95", "compradorCusto": "12823.07"},
      "2028": {"custoBruto": "10000.00", "custoLiquido": "9617.30", "creditos": {"IBSCBS": "382.70"}, "precoEconomico": "12823.07", "noPreco": {"ISS": "641.15"}, "porFora": {"IBS": "12.18", "CBS": "1109.77"}, "totalNota": "13945.02", "lucro": "2564.62", "compradorCredito": "1121.95", "compradorCusto": "12823.07"},
      "2029": {"custoBruto": "10000.00", "custoLiquido": "9617.30", "creditos": {"IBSCBS": "382.70"}, "precoEconomico": "12738.15", "noPreco": {"ISS": "573.22"}, "porFora": {"IBS": "227.48", "CBS": "1070.51"}, "totalNota": "14036.14", "lucro": "2547.63", "compradorCredito": "1297.99", "compradorCusto": "12738.15"},
      "2030": {"custoBruto": "10000.00", "custoLiquido": "9617.30", "creditos": {"IBSCBS": "382.70"}, "precoEconomico": "12654.34", "noPreco": {"ISS": "506.17"}, "porFora": {"IBS": "454.34", "CBS": "1069.04"}, "totalNota": "14177.72", "lucro": "2530.87", "compradorCredito": "1523.38", "compradorCusto": "12654.34"},
      "2031": {"custoBruto": "10000.00", "custoLiquido": "9617.30", "creditos": {"IBSCBS": "382.70"}, "precoEconomico": "12571.63", "noPreco": {"ISS": "440.01"}, "porFora": {"IBS": "680.58", "CBS": "1067.58"}, "totalNota": "14319.79", "lucro": "2514.32", "compradorCredito": "1748.16", "compradorCusto": "12571.63"},
      "2032": {"custoBruto": "10000.00", "custoLiquido": "9617.30", "creditos": {"IBSCBS": "382.70"}, "precoEconomico": "12490.00", "noPreco": {"ISS": "374.70"}, "porFora": {"IBS": "906.22", "CBS": "1066.15"}, "totalNota": "14462.37", "lucro": "2498.00", "compradorCredito": "1972.37", "compradorCusto": "12490.00"},
      "2033": {"custoBruto": "10000.00", "custoLiquido": "9617.30", "creditos": {"IBSCBS": "382.70"}, "precoEconomico": "12021.63", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "2248.04", "CBS": "1057.90"}, "totalNota": "15327.57", "lucro": "2404.33", "compradorCredito": "3305.94", "compradorCusto": "12021.63"},
    },
  },
  "compra-simples-III-f1": {
    colunas: {
      "hoje": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2026": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2027": {"custoBruto": "10000.00", "custoLiquido": "9906.40", "creditos": {"IBSCBS": "93.60"}, "precoEconomico": "13208.53", "noPreco": {"ISS": "660.43"}, "porFora": {"IBS": "12.55", "CBS": "1143.13"}, "totalNota": "14364.21", "lucro": "2641.70", "compradorCredito": "1155.68", "compradorCusto": "13208.53"},
      "2028": {"custoBruto": "10000.00", "custoLiquido": "9906.40", "creditos": {"IBSCBS": "93.60"}, "precoEconomico": "13208.53", "noPreco": {"ISS": "660.43"}, "porFora": {"IBS": "12.55", "CBS": "1143.13"}, "totalNota": "14364.21", "lucro": "2641.70", "compradorCredito": "1155.68", "compradorCusto": "13208.53"},
      "2029": {"custoBruto": "10000.00", "custoLiquido": "9886.30", "creditos": {"IBSCBS": "113.70"}, "precoEconomico": "13094.44", "noPreco": {"ISS": "589.25"}, "porFora": {"IBS": "233.85", "CBS": "1100.46"}, "totalNota": "14428.75", "lucro": "2618.89", "compradorCredito": "1334.31", "compradorCusto": "13094.44"},
      "2030": {"custoBruto": "10000.00", "custoLiquido": "9866.20", "creditos": {"IBSCBS": "133.80"}, "precoEconomico": "12981.84", "noPreco": {"ISS": "519.27"}, "porFora": {"IBS": "466.10", "CBS": "1096.71"}, "totalNota": "14544.65", "lucro": "2596.37", "compradorCredito": "1562.81", "compradorCusto": "12981.84"},
      "2031": {"custoBruto": "10000.00", "custoLiquido": "9846.10", "creditos": {"IBSCBS": "153.90"}, "precoEconomico": "12870.72", "noPreco": {"ISS": "450.48"}, "porFora": {"IBS": "696.78", "CBS": "1092.98"}, "totalNota": "14660.48", "lucro": "2574.14", "compradorCredito": "1789.76", "compradorCusto": "12870.72"},
      "2032": {"custoBruto": "10000.00", "custoLiquido": "9826.00", "creditos": {"IBSCBS": "174.00"}, "precoEconomico": "12761.04", "noPreco": {"ISS": "382.83"}, "porFora": {"IBS": "925.89", "CBS": "1089.28"}, "totalNota": "14776.21", "lucro": "2552.21", "compradorCredito": "2015.17", "compradorCusto": "12761.04"},
      "2033": {"custoBruto": "10000.00", "custoLiquido": "9705.40", "creditos": {"IBSCBS": "294.60"}, "precoEconomico": "12131.75", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "2268.64", "CBS": "1067.59"}, "totalNota": "15467.98", "lucro": "2426.35", "compradorCredito": "3336.23", "compradorCusto": "12131.75"},
    },
  },
  "compra-simples-III-f2": {
    colunas: {
      "hoje": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2026": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2027": {"custoBruto": "10000.00", "custoLiquido": "9872.50", "creditos": {"IBSCBS": "127.50"}, "precoEconomico": "13163.33", "noPreco": {"ISS": "658.17"}, "porFora": {"IBS": "12.51", "CBS": "1139.22"}, "totalNota": "14315.06", "lucro": "2632.66", "compradorCredito": "1151.73", "compradorCusto": "13163.33"},
      "2028": {"custoBruto": "10000.00", "custoLiquido": "9872.50", "creditos": {"IBSCBS": "127.50"}, "precoEconomico": "13163.33", "noPreco": {"ISS": "658.17"}, "porFora": {"IBS": "12.51", "CBS": "1139.22"}, "totalNota": "14315.06", "lucro": "2632.66", "compradorCredito": "1151.73", "compradorCusto": "13163.33"},
      "2029": {"custoBruto": "10000.00", "custoLiquido": "9848.64", "creditos": {"IBSCBS": "151.36"}, "precoEconomico": "13044.56", "noPreco": {"ISS": "587.01"}, "porFora": {"IBS": "232.96", "CBS": "1096.26"}, "totalNota": "14373.78", "lucro": "2608.91", "compradorCredito": "1329.22", "compradorCusto": "13044.56"},
      "2030": {"custoBruto": "10000.00", "custoLiquido": "9824.78", "creditos": {"IBSCBS": "175.22"}, "precoEconomico": "12927.34", "noPreco": {"ISS": "517.09"}, "porFora": {"IBS": "464.14", "CBS": "1092.10"}, "totalNota": "14483.58", "lucro": "2585.47", "compradorCredito": "1556.24", "compradorCusto": "12927.34"},
      "2031": {"custoBruto": "10000.00", "custoLiquido": "9800.92", "creditos": {"IBSCBS": "199.08"}, "precoEconomico": "12811.66", "noPreco": {"ISS": "448.41"}, "porFora": {"IBS": "693.58", "CBS": "1087.97"}, "totalNota": "14593.21", "lucro": "2562.33", "compradorCredito": "1781.55", "compradorCusto": "12811.66"},
      "2032": {"custoBruto": "10000.00", "custoLiquido": "9777.07", "creditos": {"IBSCBS": "222.93"}, "precoEconomico": "12697.49", "noPreco": {"ISS": "380.92"}, "porFora": {"IBS": "921.28", "CBS": "1083.86"}, "totalNota": "14702.63", "lucro": "2539.50", "compradorCredito": "2005.14", "compradorCusto": "12697.49"},
      "2033": {"custoBruto": "10000.00", "custoLiquido": "9633.91", "creditos": {"IBSCBS": "366.09"}, "precoEconomico": "12042.39", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "2251.93", "CBS": "1059.73"}, "totalNota": "15354.05", "lucro": "2408.48", "compradorCredito": "3311.66", "compradorCusto": "12042.39"},
    },
  },
  "compra-simples-III-f3": {
    colunas: {
      "hoje": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2026": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2027": {"custoBruto": "10000.00", "custoLiquido": "9816.57", "creditos": {"IBSCBS": "183.43"}, "precoEconomico": "13088.76", "noPreco": {"ISS": "654.44"}, "porFora": {"IBS": "12.43", "CBS": "1132.77"}, "totalNota": "14233.96", "lucro": "2617.75", "compradorCredito": "1145.20", "compradorCusto": "13088.76"},
      "2028": {"custoBruto": "10000.00", "custoLiquido": "9816.57", "creditos": {"IBSCBS": "183.43"}, "precoEconomico": "13088.76", "noPreco": {"ISS": "654.44"}, "porFora": {"IBS": "12.43", "CBS": "1132.77"}, "totalNota": "14233.96", "lucro": "2617.75", "compradorCredito": "1145.20", "compradorCusto": "13088.76"},
      "2029": {"custoBruto": "10000.00", "custoLiquido": "9780.66", "creditos": {"IBSCBS": "219.34"}, "precoEconomico": "12954.52", "noPreco": {"ISS": "582.95"}, "porFora": {"IBS": "231.35", "CBS": "1088.70"}, "totalNota": "14274.57", "lucro": "2590.91", "compradorCredito": "1320.05", "compradorCusto": "12954.52"},
      "2030": {"custoBruto": "10000.00", "custoLiquido": "9744.74", "creditos": {"IBSCBS": "255.26"}, "precoEconomico": "12822.03", "noPreco": {"ISS": "512.88"}, "porFora": {"IBS": "460.36", "CBS": "1083.20"}, "totalNota": "14365.59", "lucro": "2564.41", "compradorCredito": "1543.56", "compradorCusto": "12822.03"},
      "2031": {"custoBruto": "10000.00", "custoLiquido": "9708.83", "creditos": {"IBSCBS": "291.17"}, "precoEconomico": "12691.28", "noPreco": {"ISS": "444.19"}, "porFora": {"IBS": "687.06", "CBS": "1077.74"}, "totalNota": "14456.08", "lucro": "2538.26", "compradorCredito": "1764.80", "compradorCusto": "12691.28"},
      "2032": {"custoBruto": "10000.00", "custoLiquido": "9672.92", "creditos": {"IBSCBS": "327.08"}, "precoEconomico": "12562.23", "noPreco": {"ISS": "376.87"}, "porFora": {"IBS": "911.47", "CBS": "1072.31"}, "totalNota": "14546.01", "lucro": "2512.44", "compradorCredito": "1983.78", "compradorCusto": "12562.23"},
      "2033": {"custoBruto": "10000.00", "custoLiquido": "9457.44", "creditos": {"IBSCBS": "542.56"}, "precoEconomico": "11821.80", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "2210.68", "CBS": "1040.32"}, "totalNota": "15072.80", "lucro": "2364.36", "compradorCredito": "3251.00", "compradorCusto": "11821.80"},
    },
  },
  "compra-simples-III-f4": {
    colunas: {
      "hoje": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2026": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2027": {"custoBruto": "10000.00", "custoLiquido": "9782.32", "creditos": {"IBSCBS": "217.68"}, "precoEconomico": "13043.09", "noPreco": {"ISS": "652.15"}, "porFora": {"IBS": "12.39", "CBS": "1128.81"}, "totalNota": "14184.29", "lucro": "2608.62", "compradorCredito": "1141.20", "compradorCusto": "13043.09"},
      "2028": {"custoBruto": "10000.00", "custoLiquido": "9782.32", "creditos": {"IBSCBS": "217.68"}, "precoEconomico": "13043.09", "noPreco": {"ISS": "652.15"}, "porFora": {"IBS": "12.39", "CBS": "1128.81"}, "totalNota": "14184.29", "lucro": "2608.62", "compradorCredito": "1141.20", "compradorCusto": "13043.09"},
      "2029": {"custoBruto": "10000.00", "custoLiquido": "9739.70", "creditos": {"IBSCBS": "260.30"}, "precoEconomico": "12900.26", "noPreco": {"ISS": "580.51"}, "porFora": {"IBS": "230.38", "CBS": "1084.14"}, "totalNota": "14214.78", "lucro": "2580.05", "compradorCredito": "1314.52", "compradorCusto": "12900.26"},
      "2030": {"custoBruto": "10000.00", "custoLiquido": "9697.09", "creditos": {"IBSCBS": "302.91"}, "precoEconomico": "12759.33", "noPreco": {"ISS": "510.37"}, "porFora": {"IBS": "458.11", "CBS": "1077.91"}, "totalNota": "14295.35", "lucro": "2551.87", "compradorCredito": "1536.02", "compradorCusto": "12759.33"},
      "2031": {"custoBruto": "10000.00", "custoLiquido": "9654.47", "creditos": {"IBSCBS": "345.53"}, "precoEconomico": "12620.22", "noPreco": {"ISS": "441.71"}, "porFora": {"IBS": "683.21", "CBS": "1071.71"}, "totalNota": "14375.14", "lucro": "2524.04", "compradorCredito": "1754.92", "compradorCusto": "12620.22"},
      "2032": {"custoBruto": "10000.00", "custoLiquido": "9611.85", "creditos": {"IBSCBS": "388.15"}, "precoEconomico": "12482.92", "noPreco": {"ISS": "374.49"}, "porFora": {"IBS": "905.71", "CBS": "1065.54"}, "totalNota": "14454.17", "lucro": "2496.58", "compradorCredito": "1971.25", "compradorCusto": "12482.92"},
      "2033": {"custoBruto": "10000.00", "custoLiquido": "9356.14", "creditos": {"IBSCBS": "643.86"}, "precoEconomico": "11695.18", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "2187.00", "CBS": "1029.18"}, "totalNota": "14911.36", "lucro": "2339.04", "compradorCredito": "3216.18", "compradorCusto": "11695.18"},
    },
  },
  "compra-simples-III-f5": {
    colunas: {
      "hoje": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2026": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2027": {"custoBruto": "10000.00", "custoLiquido": "9781.29", "creditos": {"IBSCBS": "218.71"}, "precoEconomico": "13041.72", "noPreco": {"ISS": "652.09"}, "porFora": {"IBS": "12.39", "CBS": "1128.70"}, "totalNota": "14182.81", "lucro": "2608.34", "compradorCredito": "1141.09", "compradorCusto": "13041.72"},
      "2028": {"custoBruto": "10000.00", "custoLiquido": "9781.29", "creditos": {"IBSCBS": "218.71"}, "precoEconomico": "13041.72", "noPreco": {"ISS": "652.09"}, "porFora": {"IBS": "12.39", "CBS": "1128.70"}, "totalNota": "14182.81", "lucro": "2608.34", "compradorCredito": "1141.09", "compradorCusto": "13041.72"},
      "2029": {"custoBruto": "10000.00", "custoLiquido": "9734.32", "creditos": {"IBSCBS": "265.68"}, "precoEconomico": "12893.14", "noPreco": {"ISS": "580.19"}, "porFora": {"IBS": "230.25", "CBS": "1083.54"}, "totalNota": "14206.93", "lucro": "2578.63", "compradorCredito": "1313.79", "compradorCusto": "12893.14"},
      "2030": {"custoBruto": "10000.00", "custoLiquido": "9687.35", "creditos": {"IBSCBS": "312.65"}, "precoEconomico": "12746.51", "noPreco": {"ISS": "509.86"}, "porFora": {"IBS": "457.65", "CBS": "1076.83"}, "totalNota": "14280.99", "lucro": "2549.30", "compradorCredito": "1534.48", "compradorCusto": "12746.51"},
      "2031": {"custoBruto": "10000.00", "custoLiquido": "9640.39", "creditos": {"IBSCBS": "359.61"}, "precoEconomico": "12601.82", "noPreco": {"ISS": "441.06"}, "porFora": {"IBS": "682.22", "CBS": "1070.15"}, "totalNota": "14354.19", "lucro": "2520.37", "compradorCredito": "1752.37", "compradorCusto": "12601.82"},
      "2032": {"custoBruto": "10000.00", "custoLiquido": "9593.42", "creditos": {"IBSCBS": "406.58"}, "precoEconomico": "12458.99", "noPreco": {"ISS": "373.77"}, "porFora": {"IBS": "903.97", "CBS": "1063.50"}, "totalNota": "14426.46", "lucro": "2491.80", "compradorCredito": "1967.47", "compradorCusto": "12458.99"},
      "2033": {"custoBruto": "10000.00", "custoLiquido": "9311.62", "creditos": {"IBSCBS": "688.38"}, "precoEconomico": "11639.53", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "2176.59", "CBS": "1024.28"}, "totalNota": "14840.40", "lucro": "2327.91", "compradorCredito": "3200.87", "compradorCusto": "11639.53"},
    },
  },
  "compra-simples-III-f5-topo": {
    colunas: {
      "hoje": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2026": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2027": {"custoBruto": "10000.00", "custoLiquido": "9706.52", "creditos": {"IBSCBS": "293.48"}, "precoEconomico": "12942.03", "noPreco": {"ISS": "647.10"}, "porFora": {"IBS": "12.29", "CBS": "1120.07"}, "totalNota": "14074.39", "lucro": "2588.41", "compradorCredito": "1132.36", "compradorCusto": "12942.03"},
      "2028": {"custoBruto": "10000.00", "custoLiquido": "9706.52", "creditos": {"IBSCBS": "293.48"}, "precoEconomico": "12942.03", "noPreco": {"ISS": "647.10"}, "porFora": {"IBS": "12.29", "CBS": "1120.07"}, "totalNota": "14074.39", "lucro": "2588.41", "compradorCredito": "1132.36", "compradorCusto": "12942.03"},
      "2029": {"custoBruto": "10000.00", "custoLiquido": "9647.04", "creditos": {"IBSCBS": "352.96"}, "precoEconomico": "12777.54", "noPreco": {"ISS": "574.99"}, "porFora": {"IBS": "228.19", "CBS": "1073.82"}, "totalNota": "14079.55", "lucro": "2555.51", "compradorCredito": "1302.01", "compradorCusto": "12777.54"},
      "2030": {"custoBruto": "10000.00", "custoLiquido": "9588.42", "creditos": {"IBSCBS": "411.58"}, "precoEconomico": "12616.34", "noPreco": {"ISS": "504.65"}, "porFora": {"IBS": "452.98", "CBS": "1065.83"}, "totalNota": "14135.15", "lucro": "2523.27", "compradorCredito": "1518.81", "compradorCusto": "12616.34"},
      "2031": {"custoBruto": "10000.00", "custoLiquido": "9530.56", "creditos": {"IBSCBS": "469.44"}, "precoEconomico": "12458.25", "noPreco": {"ISS": "436.04"}, "porFora": {"IBS": "674.45", "CBS": "1057.95"}, "totalNota": "14190.65", "lucro": "2491.65", "compradorCredito": "1732.40", "compradorCusto": "12458.25"},
      "2032": {"custoBruto": "10000.00", "custoLiquido": "9473.35", "creditos": {"IBSCBS": "526.65"}, "precoEconomico": "12303.05", "noPreco": {"ISS": "369.09"}, "porFora": {"IBS": "892.66", "CBS": "1050.19"}, "totalNota": "14245.90", "lucro": "2460.61", "compradorCredito": "1942.85", "compradorCusto": "12303.05"},
      "2033": {"custoBruto": "10000.00", "custoLiquido": "9140.26", "creditos": {"IBSCBS": "859.74"}, "precoEconomico": "11425.33", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "2136.54", "CBS": "1005.43"}, "totalNota": "14567.30", "lucro": "2285.07", "compradorCredito": "3141.97", "compradorCusto": "11425.33"},
    },
  },
  "compra-simples-III-f6": {
    colunas: {
      "hoje": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2026": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2027": {"custoBruto": "10000.00", "custoLiquido": "9619.75", "creditos": {"IBSCBS": "380.25"}, "precoEconomico": "12826.33", "noPreco": {"ISS": "641.32"}, "porFora": {"IBS": "12.19", "CBS": "1110.06"}, "totalNota": "13948.58", "lucro": "2565.26", "compradorCredito": "1122.25", "compradorCusto": "12826.33"},
      "2028": {"custoBruto": "10000.00", "custoLiquido": "9619.75", "creditos": {"IBSCBS": "380.25"}, "precoEconomico": "12826.33", "noPreco": {"ISS": "641.32"}, "porFora": {"IBS": "12.19", "CBS": "1110.06"}, "totalNota": "13948.58", "lucro": "2565.26", "compradorCredito": "1122.25", "compradorCusto": "12826.33"},
      "2029": {"custoBruto": "10000.00", "custoLiquido": "9619.75", "creditos": {"IBSCBS": "380.25"}, "precoEconomico": "12741.39", "noPreco": {"ISS": "573.36"}, "porFora": {"IBS": "227.54", "CBS": "1070.79"}, "totalNota": "14039.72", "lucro": "2548.28", "compradorCredito": "1298.33", "compradorCusto": "12741.39"},
      "2030": {"custoBruto": "10000.00", "custoLiquido": "9619.75", "creditos": {"IBSCBS": "380.25"}, "precoEconomico": "12657.57", "noPreco": {"ISS": "506.30"}, "porFora": {"IBS": "454.46", "CBS": "1069.31"}, "totalNota": "14181.34", "lucro": "2531.52", "compradorCredito": "1523.77", "compradorCusto": "12657.57"},
      "2031": {"custoBruto": "10000.00", "custoLiquido": "9619.75", "creditos": {"IBSCBS": "380.25"}, "precoEconomico": "12574.84", "noPreco": {"ISS": "440.12"}, "porFora": {"IBS": "680.76", "CBS": "1067.86"}, "totalNota": "14323.46", "lucro": "2514.97", "compradorCredito": "1748.62", "compradorCusto": "12574.84"},
      "2032": {"custoBruto": "10000.00", "custoLiquido": "9619.75", "creditos": {"IBSCBS": "380.25"}, "precoEconomico": "12493.18", "noPreco": {"ISS": "374.80"}, "porFora": {"IBS": "906.46", "CBS": "1066.42"}, "totalNota": "14466.06", "lucro": "2498.63", "compradorCredito": "1972.88", "compradorCusto": "12493.18"},
      "2033": {"custoBruto": "10000.00", "custoLiquido": "9619.75", "creditos": {"IBSCBS": "380.25"}, "precoEconomico": "12024.69", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "2248.62", "CBS": "1058.17"}, "totalNota": "15331.48", "lucro": "2404.94", "compradorCredito": "3306.79", "compradorCusto": "12024.69"},
    },
  },
  "compra-simples-IV-f1": {
    colunas: {
      "hoje": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2026": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2027": {"custoBruto": "10000.00", "custoLiquido": "9903.25", "creditos": {"IBSCBS": "96.75"}, "precoEconomico": "13204.33", "noPreco": {"ISS": "660.22"}, "porFora": {"IBS": "12.54", "CBS": "1142.77"}, "totalNota": "14359.64", "lucro": "2640.86", "compradorCredito": "1155.31", "compradorCusto": "13204.33"},
      "2028": {"custoBruto": "10000.00", "custoLiquido": "9903.25", "creditos": {"IBSCBS": "96.75"}, "precoEconomico": "13204.33", "noPreco": {"ISS": "660.22"}, "porFora": {"IBS": "12.54", "CBS": "1142.77"}, "totalNota": "14359.64", "lucro": "2640.86", "compradorCredito": "1155.31", "compradorCusto": "13204.33"},
      "2029": {"custoBruto": "10000.00", "custoLiquido": "9883.22", "creditos": {"IBSCBS": "116.78"}, "precoEconomico": "13090.36", "noPreco": {"ISS": "589.07"}, "porFora": {"IBS": "233.77", "CBS": "1100.11"}, "totalNota": "14424.24", "lucro": "2618.07", "compradorCredito": "1333.88", "compradorCusto": "13090.36"},
      "2030": {"custoBruto": "10000.00", "custoLiquido": "9863.20", "creditos": {"IBSCBS": "136.80"}, "precoEconomico": "12977.89", "noPreco": {"ISS": "519.12"}, "porFora": {"IBS": "465.96", "CBS": "1096.37"}, "totalNota": "14540.22", "lucro": "2595.57", "compradorCredito": "1562.33", "compradorCusto": "12977.89"},
      "2031": {"custoBruto": "10000.00", "custoLiquido": "9843.17", "creditos": {"IBSCBS": "156.83"}, "precoEconomico": "12866.89", "noPreco": {"ISS": "450.34"}, "porFora": {"IBS": "696.57", "CBS": "1092.66"}, "totalNota": "14656.12", "lucro": "2573.38", "compradorCredito": "1789.23", "compradorCusto": "12866.89"},
      "2032": {"custoBruto": "10000.00", "custoLiquido": "9823.15", "creditos": {"IBSCBS": "176.85"}, "precoEconomico": "12757.34", "noPreco": {"ISS": "382.72"}, "porFora": {"IBS": "925.62", "CBS": "1088.97"}, "totalNota": "14771.93", "lucro": "2551.47", "compradorCredito": "2014.59", "compradorCusto": "12757.34"},
      "2033": {"custoBruto": "10000.00", "custoLiquido": "9703.00", "creditos": {"IBSCBS": "297.00"}, "precoEconomico": "12128.75", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "2268.08", "CBS": "1067.33"}, "totalNota": "15464.16", "lucro": "2425.75", "compradorCredito": "3335.41", "compradorCusto": "12128.75"},
    },
  },
  "compra-simples-IV-f2": {
    colunas: {
      "hoje": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2026": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2027": {"custoBruto": "10000.00", "custoLiquido": "9856.00", "creditos": {"IBSCBS": "144.00"}, "precoEconomico": "13141.33", "noPreco": {"ISS": "657.07"}, "porFora": {"IBS": "12.48", "CBS": "1137.32"}, "totalNota": "14291.13", "lucro": "2628.26", "compradorCredito": "1149.80", "compradorCusto": "13141.33"},
      "2028": {"custoBruto": "10000.00", "custoLiquido": "9856.00", "creditos": {"IBSCBS": "144.00"}, "precoEconomico": "13141.33", "noPreco": {"ISS": "657.07"}, "porFora": {"IBS": "12.48", "CBS": "1137.32"}, "totalNota": "14291.13", "lucro": "2628.26", "compradorCredito": "1149.80", "compradorCusto": "13141.33"},
      "2029": {"custoBruto": "10000.00", "custoLiquido": "9832.96", "creditos": {"IBSCBS": "167.04"}, "precoEconomico": "13023.79", "noPreco": {"ISS": "586.07"}, "porFora": {"IBS": "232.59", "CBS": "1094.52"}, "totalNota": "14350.90", "lucro": "2604.76", "compradorCredito": "1327.11", "compradorCusto": "13023.79"},
      "2030": {"custoBruto": "10000.00", "custoLiquido": "9809.92", "creditos": {"IBSCBS": "190.08"}, "precoEconomico": "12907.79", "noPreco": {"ISS": "516.31"}, "porFora": {"IBS": "463.44", "CBS": "1090.45"}, "totalNota": "14461.68", "lucro": "2581.56", "compradorCredito": "1553.89", "compradorCusto": "12907.79"},
      "2031": {"custoBruto": "10000.00", "custoLiquido": "9786.88", "creditos": {"IBSCBS": "213.12"}, "precoEconomico": "12793.31", "noPreco": {"ISS": "447.77"}, "porFora": {"IBS": "692.58", "CBS": "1086.41"}, "totalNota": "14572.30", "lucro": "2558.66", "compradorCredito": "1778.99", "compradorCusto": "12793.31"},
      "2032": {"custoBruto": "10000.00", "custoLiquido": "9763.84", "creditos": {"IBSCBS": "236.16"}, "precoEconomico": "12680.31", "noPreco": {"ISS": "380.41"}, "porFora": {"IBS": "920.03", "CBS": "1082.39"}, "totalNota": "14682.73", "lucro": "2536.06", "compradorCredito": "2002.42", "compradorCusto": "12680.31"},
      "2033": {"custoBruto": "10000.00", "custoLiquido": "9625.60", "creditos": {"IBSCBS": "374.40"}, "precoEconomico": "12032.00", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "2249.98", "CBS": "1058.82"}, "totalNota": "15340.80", "lucro": "2406.40", "compradorCredito": "3308.80", "compradorCusto": "12032.00"},
    },
  },
  "compra-simples-IV-f3": {
    colunas: {
      "hoje": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2026": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2027": {"custoBruto": "10000.00", "custoLiquido": "9796.60", "creditos": {"IBSCBS": "203.40"}, "precoEconomico": "13062.13", "noPreco": {"ISS": "653.11"}, "porFora": {"IBS": "12.41", "CBS": "1130.46"}, "totalNota": "14205.00", "lucro": "2612.42", "compradorCredito": "1142.87", "compradorCusto": "13062.13"},
      "2028": {"custoBruto": "10000.00", "custoLiquido": "9796.60", "creditos": {"IBSCBS": "203.40"}, "precoEconomico": "13062.13", "noPreco": {"ISS": "653.11"}, "porFora": {"IBS": "12.41", "CBS": "1130.46"}, "totalNota": "14205.00", "lucro": "2612.42", "compradorCredito": "1142.87", "compradorCusto": "13062.13"},
      "2029": {"custoBruto": "10000.00", "custoLiquido": "9762.70", "creditos": {"IBSCBS": "237.30"}, "precoEconomico": "12930.73", "noPreco": {"ISS": "581.88"}, "porFora": {"IBS": "230.92", "CBS": "1086.70"}, "totalNota": "14248.35", "lucro": "2586.15", "compradorCredito": "1317.62", "compradorCusto": "12930.73"},
      "2030": {"custoBruto": "10000.00", "custoLiquido": "9728.80", "creditos": {"IBSCBS": "271.20"}, "precoEconomico": "12801.05", "noPreco": {"ISS": "512.04"}, "porFora": {"IBS": "459.61", "CBS": "1081.43"}, "totalNota": "14342.09", "lucro": "2560.21", "compradorCredito": "1541.04", "compradorCusto": "12801.05"},
      "2031": {"custoBruto": "10000.00", "custoLiquido": "9694.90", "creditos": {"IBSCBS": "305.10"}, "precoEconomico": "12673.07", "noPreco": {"ISS": "443.56"}, "porFora": {"IBS": "686.08", "CBS": "1076.20"}, "totalNota": "14435.35", "lucro": "2534.61", "compradorCredito": "1762.28", "compradorCusto": "12673.07"},
      "2032": {"custoBruto": "10000.00", "custoLiquido": "9661.00", "creditos": {"IBSCBS": "339.00"}, "precoEconomico": "12546.75", "noPreco": {"ISS": "376.40"}, "porFora": {"IBS": "910.34", "CBS": "1070.99"}, "totalNota": "14528.08", "lucro": "2509.35", "compradorCredito": "1981.33", "compradorCusto": "12546.75"},
      "2033": {"custoBruto": "10000.00", "custoLiquido": "9457.60", "creditos": {"IBSCBS": "542.40"}, "precoEconomico": "11822.00", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "2210.71", "CBS": "1040.34"}, "totalNota": "15073.05", "lucro": "2364.40", "compradorCredito": "3251.05", "compradorCusto": "11822.00"},
    },
  },
  "compra-simples-IV-f4": {
    colunas: {
      "hoje": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2026": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2027": {"custoBruto": "10000.00", "custoLiquido": "9752.11", "creditos": {"IBSCBS": "247.89"}, "precoEconomico": "13002.81", "noPreco": {"ISS": "650.14"}, "porFora": {"IBS": "12.35", "CBS": "1125.33"}, "totalNota": "14140.49", "lucro": "2600.56", "compradorCredito": "1137.68", "compradorCusto": "13002.81"},
      "2028": {"custoBruto": "10000.00", "custoLiquido": "9752.11", "creditos": {"IBSCBS": "247.89"}, "precoEconomico": "13002.81", "noPreco": {"ISS": "650.14"}, "porFora": {"IBS": "12.35", "CBS": "1125.33"}, "totalNota": "14140.49", "lucro": "2600.56", "compradorCredito": "1137.68", "compradorCusto": "13002.81"},
      "2029": {"custoBruto": "10000.00", "custoLiquido": "9709.00", "creditos": {"IBSCBS": "291.00"}, "precoEconomico": "12859.60", "noPreco": {"ISS": "578.68"}, "porFora": {"IBS": "229.65", "CBS": "1080.72"}, "totalNota": "14169.97", "lucro": "2571.92", "compradorCredito": "1310.37", "compradorCusto": "12859.60"},
      "2030": {"custoBruto": "10000.00", "custoLiquido": "9665.89", "creditos": {"IBSCBS": "334.11"}, "precoEconomico": "12718.28", "noPreco": {"ISS": "508.73"}, "porFora": {"IBS": "456.64", "CBS": "1074.44"}, "totalNota": "14249.36", "lucro": "2543.66", "compradorCredito": "1531.08", "compradorCusto": "12718.28"},
      "2031": {"custoBruto": "10000.00", "custoLiquido": "9622.78", "creditos": {"IBSCBS": "377.22"}, "precoEconomico": "12578.80", "noPreco": {"ISS": "440.26"}, "porFora": {"IBS": "680.97", "CBS": "1068.19"}, "totalNota": "14327.96", "lucro": "2515.76", "compradorCredito": "1749.16", "compradorCusto": "12578.80"},
      "2032": {"custoBruto": "10000.00", "custoLiquido": "9579.67", "creditos": {"IBSCBS": "420.33"}, "precoEconomico": "12441.13", "noPreco": {"ISS": "373.23"}, "porFora": {"IBS": "902.68", "CBS": "1061.97"}, "totalNota": "14405.78", "lucro": "2488.23", "compradorCredito": "1964.65", "compradorCusto": "12441.13"},
      "2033": {"custoBruto": "10000.00", "custoLiquido": "9321.00", "creditos": {"IBSCBS": "679.00"}, "precoEconomico": "11651.25", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "2178.78", "CBS": "1025.31"}, "totalNota": "14855.34", "lucro": "2330.25", "compradorCredito": "3204.09", "compradorCusto": "11651.25"},
    },
  },
  "compra-simples-IV-f5": {
    colunas: {
      "hoje": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2026": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2027": {"custoBruto": "10000.00", "custoLiquido": "9740.62", "creditos": {"IBSCBS": "259.38"}, "precoEconomico": "12987.49", "noPreco": {"ISS": "649.37"}, "porFora": {"IBS": "12.34", "CBS": "1124.00"}, "totalNota": "14123.83", "lucro": "2597.50", "compradorCredito": "1136.34", "compradorCusto": "12987.49"},
      "2028": {"custoBruto": "10000.00", "custoLiquido": "9740.62", "creditos": {"IBSCBS": "259.38"}, "precoEconomico": "12987.49", "noPreco": {"ISS": "649.37"}, "porFora": {"IBS": "12.34", "CBS": "1124.00"}, "totalNota": "14123.83", "lucro": "2597.50", "compradorCredito": "1136.34", "compradorCusto": "12987.49"},
      "2029": {"custoBruto": "10000.00", "custoLiquido": "9693.46", "creditos": {"IBSCBS": "306.54"}, "precoEconomico": "12839.02", "noPreco": {"ISS": "577.76"}, "porFora": {"IBS": "229.29", "CBS": "1078.99"}, "totalNota": "14147.30", "lucro": "2567.80", "compradorCredito": "1308.28", "compradorCusto": "12839.02"},
      "2030": {"custoBruto": "10000.00", "custoLiquido": "9646.30", "creditos": {"IBSCBS": "353.70"}, "precoEconomico": "12692.50", "noPreco": {"ISS": "507.70"}, "porFora": {"IBS": "455.71", "CBS": "1072.26"}, "totalNota": "14220.47", "lucro": "2538.50", "compradorCredito": "1527.97", "compradorCusto": "12692.50"},
      "2031": {"custoBruto": "10000.00", "custoLiquido": "9599.14", "creditos": {"IBSCBS": "400.86"}, "precoEconomico": "12547.90", "noPreco": {"ISS": "439.18"}, "porFora": {"IBS": "679.30", "CBS": "1065.57"}, "totalNota": "14292.77", "lucro": "2509.58", "compradorCredito": "1744.87", "compradorCusto": "12547.90"},
      "2032": {"custoBruto": "10000.00", "custoLiquido": "9551.98", "creditos": {"IBSCBS": "448.02"}, "precoEconomico": "12405.17", "noPreco": {"ISS": "372.16"}, "porFora": {"IBS": "900.07", "CBS": "1058.91"}, "totalNota": "14364.15", "lucro": "2481.03", "compradorCredito": "1958.98", "compradorCusto": "12405.17"},
      "2033": {"custoBruto": "10000.00", "custoLiquido": "9269.02", "creditos": {"IBSCBS": "730.98"}, "precoEconomico": "11586.28", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "2166.63", "CBS": "1019.59"}, "totalNota": "14772.50", "lucro": "2317.26", "compradorCredito": "3186.22", "compradorCusto": "11586.28"},
    },
  },
  "compra-simples-IV-f5-topo": {
    colunas: {
      "hoje": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2026": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2027": {"custoBruto": "10000.00", "custoLiquido": "9563.81", "creditos": {"IBSCBS": "436.19"}, "precoEconomico": "12751.75", "noPreco": {"ISS": "637.59"}, "porFora": {"IBS": "12.11", "CBS": "1103.60"}, "totalNota": "13867.46", "lucro": "2550.35", "compradorCredito": "1115.71", "compradorCusto": "12751.75"},
      "2028": {"custoBruto": "10000.00", "custoLiquido": "9563.81", "creditos": {"IBSCBS": "436.19"}, "precoEconomico": "12751.75", "noPreco": {"ISS": "637.59"}, "porFora": {"IBS": "12.11", "CBS": "1103.60"}, "totalNota": "13867.46", "lucro": "2550.35", "compradorCredito": "1115.71", "compradorCusto": "12751.75"},
      "2029": {"custoBruto": "10000.00", "custoLiquido": "9496.45", "creditos": {"IBSCBS": "503.55"}, "precoEconomico": "12578.08", "noPreco": {"ISS": "566.01"}, "porFora": {"IBS": "224.63", "CBS": "1057.06"}, "totalNota": "13859.77", "lucro": "2515.62", "compradorCredito": "1281.69", "compradorCusto": "12578.08"},
      "2030": {"custoBruto": "10000.00", "custoLiquido": "9431.10", "creditos": {"IBSCBS": "568.90"}, "precoEconomico": "12409.34", "noPreco": {"ISS": "496.37"}, "porFora": {"IBS": "445.55", "CBS": "1048.34"}, "totalNota": "13903.23", "lucro": "2481.87", "compradorCredito": "1493.89", "compradorCusto": "12409.34"},
      "2031": {"custoBruto": "10000.00", "custoLiquido": "9367.46", "creditos": {"IBSCBS": "632.54"}, "precoEconomico": "12245.05", "noPreco": {"ISS": "428.58"}, "porFora": {"IBS": "662.90", "CBS": "1039.85"}, "totalNota": "13947.80", "lucro": "2449.01", "compradorCredito": "1702.75", "compradorCusto": "12245.05"},
      "2032": {"custoBruto": "10000.00", "custoLiquido": "9305.25", "creditos": {"IBSCBS": "694.75"}, "precoEconomico": "12084.74", "noPreco": {"ISS": "362.54"}, "porFora": {"IBS": "876.82", "CBS": "1031.55"}, "totalNota": "13993.11", "lucro": "2416.95", "compradorCredito": "1908.37", "compradorCusto": "12084.74"},
      "2033": {"custoBruto": "10000.00", "custoLiquido": "8952.51", "creditos": {"IBSCBS": "1047.49"}, "precoEconomico": "11190.64", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "2092.65", "CBS": "984.78"}, "totalNota": "14268.07", "lucro": "2238.13", "compradorCredito": "3077.43", "compradorCusto": "11190.64"},
    },
  },
  "compra-simples-IV-f6": {
    colunas: {
      "hoje": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2026": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2027": {"custoBruto": "10000.00", "custoLiquido": "9606.25", "creditos": {"IBSCBS": "393.75"}, "precoEconomico": "12808.33", "noPreco": {"ISS": "640.42"}, "porFora": {"IBS": "12.17", "CBS": "1108.50"}, "totalNota": "13929.00", "lucro": "2561.66", "compradorCredito": "1120.67", "compradorCusto": "12808.33"},
      "2028": {"custoBruto": "10000.00", "custoLiquido": "9606.25", "creditos": {"IBSCBS": "393.75"}, "precoEconomico": "12808.33", "noPreco": {"ISS": "640.42"}, "porFora": {"IBS": "12.17", "CBS": "1108.50"}, "totalNota": "13929.00", "lucro": "2561.66", "compradorCredito": "1120.67", "compradorCusto": "12808.33"},
      "2029": {"custoBruto": "10000.00", "custoLiquido": "9606.25", "creditos": {"IBSCBS": "393.75"}, "precoEconomico": "12723.51", "noPreco": {"ISS": "572.56"}, "porFora": {"IBS": "227.22", "CBS": "1069.28"}, "totalNota": "14020.01", "lucro": "2544.70", "compradorCredito": "1296.50", "compradorCusto": "12723.51"},
      "2030": {"custoBruto": "10000.00", "custoLiquido": "9606.25", "creditos": {"IBSCBS": "393.75"}, "precoEconomico": "12639.80", "noPreco": {"ISS": "505.59"}, "porFora": {"IBS": "453.82", "CBS": "1067.81"}, "totalNota": "14161.43", "lucro": "2527.96", "compradorCredito": "1521.63", "compradorCusto": "12639.80"},
      "2031": {"custoBruto": "10000.00", "custoLiquido": "9606.25", "creditos": {"IBSCBS": "393.75"}, "precoEconomico": "12557.19", "noPreco": {"ISS": "439.50"}, "porFora": {"IBS": "679.80", "CBS": "1066.36"}, "totalNota": "14303.35", "lucro": "2511.44", "compradorCredito": "1746.16", "compradorCusto": "12557.19"},
      "2032": {"custoBruto": "10000.00", "custoLiquido": "9606.25", "creditos": {"IBSCBS": "393.75"}, "precoEconomico": "12475.65", "noPreco": {"ISS": "374.27"}, "porFora": {"IBS": "905.18", "CBS": "1064.92"}, "totalNota": "14445.75", "lucro": "2495.13", "compradorCredito": "1970.10", "compradorCusto": "12475.65"},
      "2033": {"custoBruto": "10000.00", "custoLiquido": "9606.25", "creditos": {"IBSCBS": "393.75"}, "precoEconomico": "12007.81", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "2245.46", "CBS": "1056.69"}, "totalNota": "15309.96", "lucro": "2401.56", "compradorCredito": "3302.15", "compradorCusto": "12007.81"},
    },
  },
  "compra-simples-V-f1": {
    colunas: {
      "hoje": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2026": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2027": {"custoBruto": "10000.00", "custoLiquido": "9734.17", "creditos": {"IBSCBS": "265.83"}, "precoEconomico": "12978.89", "noPreco": {"ISS": "648.94"}, "porFora": {"IBS": "12.33", "CBS": "1123.26"}, "totalNota": "14114.48", "lucro": "2595.78", "compradorCredito": "1135.59", "compradorCusto": "12978.89"},
      "2028": {"custoBruto": "10000.00", "custoLiquido": "9734.17", "creditos": {"IBSCBS": "265.83"}, "precoEconomico": "12978.89", "noPreco": {"ISS": "648.94"}, "porFora": {"IBS": "12.33", "CBS": "1123.26"}, "totalNota": "14114.48", "lucro": "2595.78", "compradorCredito": "1135.59", "compradorCusto": "12978.89"},
      "2029": {"custoBruto": "10000.00", "custoLiquido": "9712.47", "creditos": {"IBSCBS": "287.53"}, "precoEconomico": "12864.20", "noPreco": {"ISS": "578.89"}, "porFora": {"IBS": "229.74", "CBS": "1081.11"}, "totalNota": "14175.05", "lucro": "2572.84", "compradorCredito": "1310.85", "compradorCusto": "12864.20"},
      "2030": {"custoBruto": "10000.00", "custoLiquido": "9690.77", "creditos": {"IBSCBS": "309.23"}, "precoEconomico": "12751.01", "noPreco": {"ISS": "510.04"}, "porFora": {"IBS": "457.81", "CBS": "1077.21"}, "totalNota": "14286.03", "lucro": "2550.20", "compradorCredito": "1535.02", "compradorCusto": "12751.01"},
      "2031": {"custoBruto": "10000.00", "custoLiquido": "9669.07", "creditos": {"IBSCBS": "330.93"}, "precoEconomico": "12639.31", "noPreco": {"ISS": "442.38"}, "porFora": {"IBS": "684.25", "CBS": "1073.33"}, "totalNota": "14396.89", "lucro": "2527.86", "compradorCredito": "1757.58", "compradorCusto": "12639.31"},
      "2032": {"custoBruto": "10000.00", "custoLiquido": "9647.37", "creditos": {"IBSCBS": "352.63"}, "precoEconomico": "12529.05", "noPreco": {"ISS": "375.87"}, "porFora": {"IBS": "909.06", "CBS": "1069.48"}, "totalNota": "14507.59", "lucro": "2505.81", "compradorCredito": "1978.54", "compradorCusto": "12529.05"},
      "2033": {"custoBruto": "10000.00", "custoLiquido": "9517.17", "creditos": {"IBSCBS": "482.83"}, "precoEconomico": "11896.46", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "2224.64", "CBS": "1046.89"}, "totalNota": "15167.99", "lucro": "2379.29", "compradorCredito": "3271.53", "compradorCusto": "11896.46"},
    },
  },
  "compra-simples-V-f2": {
    colunas: {
      "hoje": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2026": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2027": {"custoBruto": "10000.00", "custoLiquido": "9722.17", "creditos": {"IBSCBS": "277.83"}, "precoEconomico": "12962.89", "noPreco": {"ISS": "648.14"}, "porFora": {"IBS": "12.31", "CBS": "1121.87"}, "totalNota": "14097.07", "lucro": "2592.58", "compradorCredito": "1134.18", "compradorCusto": "12962.89"},
      "2028": {"custoBruto": "10000.00", "custoLiquido": "9722.17", "creditos": {"IBSCBS": "277.83"}, "precoEconomico": "12962.89", "noPreco": {"ISS": "648.14"}, "porFora": {"IBS": "12.31", "CBS": "1121.87"}, "totalNota": "14097.07", "lucro": "2592.58", "compradorCredito": "1134.18", "compradorCusto": "12962.89"},
      "2029": {"custoBruto": "10000.00", "custoLiquido": "9694.63", "creditos": {"IBSCBS": "305.37"}, "precoEconomico": "12840.57", "noPreco": {"ISS": "577.83"}, "porFora": {"IBS": "229.31", "CBS": "1079.12"}, "totalNota": "14149.00", "lucro": "2568.11", "compradorCredito": "1308.43", "compradorCusto": "12840.57"},
      "2030": {"custoBruto": "10000.00", "custoLiquido": "9667.09", "creditos": {"IBSCBS": "332.91"}, "precoEconomico": "12719.86", "noPreco": {"ISS": "508.79"}, "porFora": {"IBS": "456.69", "CBS": "1074.57"}, "totalNota": "14251.12", "lucro": "2543.98", "compradorCredito": "1531.26", "compradorCusto": "12719.86"},
      "2031": {"custoBruto": "10000.00", "custoLiquido": "9639.55", "creditos": {"IBSCBS": "360.45"}, "precoEconomico": "12600.72", "noPreco": {"ISS": "441.03"}, "porFora": {"IBS": "682.16", "CBS": "1070.05"}, "totalNota": "14352.93", "lucro": "2520.14", "compradorCredito": "1752.21", "compradorCusto": "12600.72"},
      "2032": {"custoBruto": "10000.00", "custoLiquido": "9612.01", "creditos": {"IBSCBS": "387.99"}, "precoEconomico": "12483.13", "noPreco": {"ISS": "374.49"}, "porFora": {"IBS": "905.73", "CBS": "1065.56"}, "totalNota": "14454.42", "lucro": "2496.63", "compradorCredito": "1971.29", "compradorCusto": "12483.13"},
      "2033": {"custoBruto": "10000.00", "custoLiquido": "9446.77", "creditos": {"IBSCBS": "553.23"}, "precoEconomico": "11808.46", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "2208.18", "CBS": "1039.14"}, "totalNota": "15055.78", "lucro": "2361.69", "compradorCredito": "3247.32", "compradorCusto": "11808.46"},
    },
  },
  "compra-simples-V-f3": {
    colunas: {
      "hoje": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2026": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2027": {"custoBruto": "10000.00", "custoLiquido": "9671.03", "creditos": {"IBSCBS": "328.97"}, "precoEconomico": "12894.71", "noPreco": {"ISS": "644.74"}, "porFora": {"IBS": "12.25", "CBS": "1115.97"}, "totalNota": "14022.93", "lucro": "2578.94", "compradorCredito": "1128.22", "compradorCusto": "12894.71"},
      "2028": {"custoBruto": "10000.00", "custoLiquido": "9671.03", "creditos": {"IBSCBS": "328.97"}, "precoEconomico": "12894.71", "noPreco": {"ISS": "644.74"}, "porFora": {"IBS": "12.25", "CBS": "1115.97"}, "totalNota": "14022.93", "lucro": "2578.94", "compradorCredito": "1128.22", "compradorCusto": "12894.71"},
      "2029": {"custoBruto": "10000.00", "custoLiquido": "9636.59", "creditos": {"IBSCBS": "363.41"}, "precoEconomico": "12763.70", "noPreco": {"ISS": "574.37"}, "porFora": {"IBS": "227.94", "CBS": "1072.66"}, "totalNota": "14064.30", "lucro": "2552.74", "compradorCredito": "1300.60", "compradorCusto": "12763.70"},
      "2030": {"custoBruto": "10000.00", "custoLiquido": "9602.16", "creditos": {"IBSCBS": "397.84"}, "precoEconomico": "12634.42", "noPreco": {"ISS": "505.38"}, "porFora": {"IBS": "453.63", "CBS": "1067.36"}, "totalNota": "14155.41", "lucro": "2526.88", "compradorCredito": "1520.99", "compradorCusto": "12634.42"},
      "2031": {"custoBruto": "10000.00", "custoLiquido": "9567.72", "creditos": {"IBSCBS": "432.28"}, "precoEconomico": "12506.82", "noPreco": {"ISS": "437.74"}, "porFora": {"IBS": "677.08", "CBS": "1062.08"}, "totalNota": "14245.98", "lucro": "2501.36", "compradorCredito": "1739.16", "compradorCusto": "12506.82"},
      "2032": {"custoBruto": "10000.00", "custoLiquido": "9533.28", "creditos": {"IBSCBS": "466.72"}, "precoEconomico": "12380.88", "noPreco": {"ISS": "371.43"}, "porFora": {"IBS": "898.31", "CBS": "1056.83"}, "totalNota": "14336.02", "lucro": "2476.17", "compradorCredito": "1955.14", "compradorCusto": "12380.88"},
      "2033": {"custoBruto": "10000.00", "custoLiquido": "9326.66", "creditos": {"IBSCBS": "673.34"}, "precoEconomico": "11658.33", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "2180.11", "CBS": "1025.93"}, "totalNota": "14864.37", "lucro": "2331.67", "compradorCredito": "3206.04", "compradorCusto": "11658.33"},
    },
  },
  "compra-simples-V-f4": {
    colunas: {
      "hoje": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2026": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2027": {"custoBruto": "10000.00", "custoLiquido": "9633.95", "creditos": {"IBSCBS": "366.05"}, "precoEconomico": "12845.27", "noPreco": {"ISS": "642.26"}, "porFora": {"IBS": "12.20", "CBS": "1111.69"}, "totalNota": "13969.16", "lucro": "2569.06", "compradorCredito": "1123.89", "compradorCusto": "12845.27"},
      "2028": {"custoBruto": "10000.00", "custoLiquido": "9633.95", "creditos": {"IBSCBS": "366.05"}, "precoEconomico": "12845.27", "noPreco": {"ISS": "642.26"}, "porFora": {"IBS": "12.20", "CBS": "1111.69"}, "totalNota": "13969.16", "lucro": "2569.06", "compradorCredito": "1123.89", "compradorCusto": "12845.27"},
      "2029": {"custoBruto": "10000.00", "custoLiquido": "9593.81", "creditos": {"IBSCBS": "406.19"}, "precoEconomico": "12707.03", "noPreco": {"ISS": "571.82"}, "porFora": {"IBS": "226.93", "CBS": "1067.90"}, "totalNota": "14001.86", "lucro": "2541.40", "compradorCredito": "1294.83", "compradorCusto": "12707.03"},
      "2030": {"custoBruto": "10000.00", "custoLiquido": "9553.67", "creditos": {"IBSCBS": "446.33"}, "precoEconomico": "12570.62", "noPreco": {"ISS": "502.82"}, "porFora": {"IBS": "451.34", "CBS": "1061.97"}, "totalNota": "14083.93", "lucro": "2514.13", "compradorCredito": "1513.31", "compradorCusto": "12570.62"},
      "2031": {"custoBruto": "10000.00", "custoLiquido": "9513.53", "creditos": {"IBSCBS": "486.47"}, "precoEconomico": "12435.99", "noPreco": {"ISS": "435.26"}, "porFora": {"IBS": "673.24", "CBS": "1056.06"}, "totalNota": "14165.29", "lucro": "2487.20", "compradorCredito": "1729.30", "compradorCusto": "12435.99"},
      "2032": {"custoBruto": "10000.00", "custoLiquido": "9473.38", "creditos": {"IBSCBS": "526.62"}, "precoEconomico": "12303.09", "noPreco": {"ISS": "369.09"}, "porFora": {"IBS": "892.66", "CBS": "1050.19"}, "totalNota": "14245.94", "lucro": "2460.62", "compradorCredito": "1942.85", "compradorCusto": "12303.09"},
      "2033": {"custoBruto": "10000.00", "custoLiquido": "9232.54", "creditos": {"IBSCBS": "767.46"}, "precoEconomico": "11540.68", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "2158.11", "CBS": "1015.58"}, "totalNota": "14714.37", "lucro": "2308.14", "compradorCredito": "3173.69", "compradorCusto": "11540.68"},
    },
  },
  "compra-simples-V-f5": {
    colunas: {
      "hoje": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2026": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2027": {"custoBruto": "10000.00", "custoLiquido": "9664.72", "creditos": {"IBSCBS": "335.28"}, "precoEconomico": "12886.29", "noPreco": {"ISS": "644.31"}, "porFora": {"IBS": "12.24", "CBS": "1115.24"}, "totalNota": "14013.77", "lucro": "2577.26", "compradorCredito": "1127.48", "compradorCusto": "12886.29"},
      "2028": {"custoBruto": "10000.00", "custoLiquido": "9664.72", "creditos": {"IBSCBS": "335.28"}, "precoEconomico": "12886.29", "noPreco": {"ISS": "644.31"}, "porFora": {"IBS": "12.24", "CBS": "1115.24"}, "totalNota": "14013.77", "lucro": "2577.26", "compradorCredito": "1127.48", "compradorCusto": "12886.29"},
      "2029": {"custoBruto": "10000.00", "custoLiquido": "9618.77", "creditos": {"IBSCBS": "381.23"}, "precoEconomico": "12740.09", "noPreco": {"ISS": "573.30"}, "porFora": {"IBS": "227.52", "CBS": "1070.68"}, "totalNota": "14038.29", "lucro": "2548.02", "compradorCredito": "1298.20", "compradorCusto": "12740.09"},
      "2030": {"custoBruto": "10000.00", "custoLiquido": "9572.83", "creditos": {"IBSCBS": "427.17"}, "precoEconomico": "12595.83", "noPreco": {"ISS": "503.83"}, "porFora": {"IBS": "452.24", "CBS": "1064.10"}, "totalNota": "14112.17", "lucro": "2519.17", "compradorCredito": "1516.34", "compradorCusto": "12595.83"},
      "2031": {"custoBruto": "10000.00", "custoLiquido": "9526.89", "creditos": {"IBSCBS": "473.11"}, "precoEconomico": "12453.45", "noPreco": {"ISS": "435.87"}, "porFora": {"IBS": "674.19", "CBS": "1057.55"}, "totalNota": "14185.19", "lucro": "2490.69", "compradorCredito": "1731.74", "compradorCusto": "12453.45"},
      "2032": {"custoBruto": "10000.00", "custoLiquido": "9480.95", "creditos": {"IBSCBS": "519.05"}, "precoEconomico": "12312.92", "noPreco": {"ISS": "369.39"}, "porFora": {"IBS": "893.38", "CBS": "1051.03"}, "totalNota": "14257.33", "lucro": "2462.58", "compradorCredito": "1944.41", "compradorCusto": "12312.92"},
      "2033": {"custoBruto": "10000.00", "custoLiquido": "9205.29", "creditos": {"IBSCBS": "794.71"}, "precoEconomico": "11506.61", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "2151.74", "CBS": "1012.58"}, "totalNota": "14670.93", "lucro": "2301.32", "compradorCredito": "3164.32", "compradorCusto": "11506.61"},
    },
  },
  "compra-simples-V-f5-topo": {
    colunas: {
      "hoje": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2026": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2027": {"custoBruto": "10000.00", "custoLiquido": "9635.13", "creditos": {"IBSCBS": "364.87"}, "precoEconomico": "12846.84", "noPreco": {"ISS": "642.34"}, "porFora": {"IBS": "12.20", "CBS": "1111.83"}, "totalNota": "13970.87", "lucro": "2569.37", "compradorCredito": "1124.03", "compradorCusto": "12846.84"},
      "2028": {"custoBruto": "10000.00", "custoLiquido": "9635.13", "creditos": {"IBSCBS": "364.87"}, "precoEconomico": "12846.84", "noPreco": {"ISS": "642.34"}, "porFora": {"IBS": "12.20", "CBS": "1111.83"}, "totalNota": "13970.87", "lucro": "2569.37", "compradorCredito": "1124.03", "compradorCusto": "12846.84"},
      "2029": {"custoBruto": "10000.00", "custoLiquido": "9585.14", "creditos": {"IBSCBS": "414.86"}, "precoEconomico": "12695.55", "noPreco": {"ISS": "571.30"}, "porFora": {"IBS": "226.72", "CBS": "1066.93"}, "totalNota": "13989.20", "lucro": "2539.11", "compradorCredito": "1293.65", "compradorCusto": "12695.55"},
      "2030": {"custoBruto": "10000.00", "custoLiquido": "9535.14", "creditos": {"IBSCBS": "464.86"}, "precoEconomico": "12546.24", "noPreco": {"ISS": "501.85"}, "porFora": {"IBS": "450.46", "CBS": "1059.91"}, "totalNota": "14056.61", "lucro": "2509.25", "compradorCredito": "1510.37", "compradorCusto": "12546.24"},
      "2031": {"custoBruto": "10000.00", "custoLiquido": "9485.14", "creditos": {"IBSCBS": "514.86"}, "precoEconomico": "12398.88", "noPreco": {"ISS": "433.96"}, "porFora": {"IBS": "671.23", "CBS": "1052.91"}, "totalNota": "14123.02", "lucro": "2479.78", "compradorCredito": "1724.14", "compradorCusto": "12398.88"},
      "2032": {"custoBruto": "10000.00", "custoLiquido": "9435.15", "creditos": {"IBSCBS": "564.85"}, "precoEconomico": "12253.44", "noPreco": {"ISS": "367.60"}, "porFora": {"IBS": "889.06", "CBS": "1045.95"}, "totalNota": "14188.45", "lucro": "2450.69", "compradorCredito": "1935.01", "compradorCusto": "12253.44"},
      "2033": {"custoBruto": "10000.00", "custoLiquido": "9135.17", "creditos": {"IBSCBS": "864.83"}, "precoEconomico": "11418.96", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "2135.35", "CBS": "1004.87"}, "totalNota": "14559.18", "lucro": "2283.79", "compradorCredito": "3140.22", "compradorCusto": "11418.96"},
    },
  },
  "compra-simples-V-f6": {
    colunas: {
      "hoje": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2026": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2027": {"custoBruto": "10000.00", "custoLiquido": "9615.00", "creditos": {"IBSCBS": "385.00"}, "precoEconomico": "12820.00", "noPreco": {"ISS": "641.00"}, "porFora": {"IBS": "12.18", "CBS": "1109.51"}, "totalNota": "13941.69", "lucro": "2564.00", "compradorCredito": "1121.69", "compradorCusto": "12820.00"},
      "2028": {"custoBruto": "10000.00", "custoLiquido": "9615.00", "creditos": {"IBSCBS": "385.00"}, "precoEconomico": "12820.00", "noPreco": {"ISS": "641.00"}, "porFora": {"IBS": "12.18", "CBS": "1109.51"}, "totalNota": "13941.69", "lucro": "2564.00", "compradorCredito": "1121.69", "compradorCusto": "12820.00"},
      "2029": {"custoBruto": "10000.00", "custoLiquido": "9615.00", "creditos": {"IBSCBS": "385.00"}, "precoEconomico": "12735.10", "noPreco": {"ISS": "573.08"}, "porFora": {"IBS": "227.43", "CBS": "1070.26"}, "totalNota": "14032.79", "lucro": "2547.02", "compradorCredito": "1297.69", "compradorCusto": "12735.10"},
      "2030": {"custoBruto": "10000.00", "custoLiquido": "9615.00", "creditos": {"IBSCBS": "385.00"}, "precoEconomico": "12651.32", "noPreco": {"ISS": "506.05"}, "porFora": {"IBS": "454.23", "CBS": "1068.78"}, "totalNota": "14174.33", "lucro": "2530.27", "compradorCredito": "1523.01", "compradorCusto": "12651.32"},
      "2031": {"custoBruto": "10000.00", "custoLiquido": "9615.00", "creditos": {"IBSCBS": "385.00"}, "precoEconomico": "12568.63", "noPreco": {"ISS": "439.90"}, "porFora": {"IBS": "680.42", "CBS": "1067.33"}, "totalNota": "14316.38", "lucro": "2513.73", "compradorCredito": "1747.75", "compradorCusto": "12568.63"},
      "2032": {"custoBruto": "10000.00", "custoLiquido": "9615.00", "creditos": {"IBSCBS": "385.00"}, "precoEconomico": "12487.01", "noPreco": {"ISS": "374.61"}, "porFora": {"IBS": "906.01", "CBS": "1065.89"}, "totalNota": "14458.91", "lucro": "2497.40", "compradorCredito": "1971.90", "compradorCusto": "12487.01"},
      "2033": {"custoBruto": "10000.00", "custoLiquido": "9615.00", "creditos": {"IBSCBS": "385.00"}, "precoEconomico": "12018.75", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "2247.51", "CBS": "1057.65"}, "totalNota": "15323.91", "lucro": "2403.75", "compradorCredito": "3305.16", "compradorCusto": "12018.75"},
    },
  },
  "compra-simples-metade": {
    colunas: {
      "hoje": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2026": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2027": {"custoBruto": "10000.00", "custoLiquido": "9900.07", "creditos": {"IBSCBS": "99.93"}, "precoEconomico": "13200.09", "noPreco": {"ISS": "660.00"}, "porFora": {"IBS": "12.54", "CBS": "1142.40"}, "totalNota": "14355.03", "lucro": "2640.02", "compradorCredito": "1154.94", "compradorCusto": "13200.09"},
      "2028": {"custoBruto": "10000.00", "custoLiquido": "9900.07", "creditos": {"IBSCBS": "99.93"}, "precoEconomico": "13200.09", "noPreco": {"ISS": "660.00"}, "porFora": {"IBS": "12.54", "CBS": "1142.40"}, "totalNota": "14355.03", "lucro": "2640.02", "compradorCredito": "1154.94", "compradorCusto": "13200.09"},
      "2029": {"custoBruto": "10000.00", "custoLiquido": "9880.50", "creditos": {"IBSCBS": "119.50"}, "precoEconomico": "13086.75", "noPreco": {"ISS": "588.90"}, "porFora": {"IBS": "233.71", "CBS": "1099.81"}, "totalNota": "14420.27", "lucro": "2617.35", "compradorCredito": "1333.52", "compradorCusto": "13086.75"},
      "2030": {"custoBruto": "10000.00", "custoLiquido": "9860.94", "creditos": {"IBSCBS": "139.06"}, "precoEconomico": "12974.92", "noPreco": {"ISS": "519.00"}, "porFora": {"IBS": "465.85", "CBS": "1096.12"}, "totalNota": "14536.89", "lucro": "2594.98", "compradorCredito": "1561.97", "compradorCusto": "12974.92"},
      "2031": {"custoBruto": "10000.00", "custoLiquido": "9841.37", "creditos": {"IBSCBS": "158.63"}, "precoEconomico": "12864.54", "noPreco": {"ISS": "450.26"}, "porFora": {"IBS": "696.44", "CBS": "1092.46"}, "totalNota": "14653.44", "lucro": "2572.91", "compradorCredito": "1788.90", "compradorCusto": "12864.54"},
      "2032": {"custoBruto": "10000.00", "custoLiquido": "9821.81", "creditos": {"IBSCBS": "178.19"}, "precoEconomico": "12755.60", "noPreco": {"ISS": "382.67"}, "porFora": {"IBS": "925.50", "CBS": "1088.82"}, "totalNota": "14769.92", "lucro": "2551.12", "compradorCredito": "2014.32", "compradorCusto": "12755.60"},
      "2033": {"custoBruto": "10000.00", "custoLiquido": "9704.42", "creditos": {"IBSCBS": "295.58"}, "precoEconomico": "12130.53", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "2268.41", "CBS": "1067.49"}, "totalNota": "15466.43", "lucro": "2426.11", "compradorCredito": "3335.90", "compradorCusto": "12130.53"},
    },
  },
  "compra-simples-nao": {
    colunas: {
      "hoje": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2026": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2027": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "13333.33", "noPreco": {"ISS": "666.67"}, "porFora": {"IBS": "12.67", "CBS": "1153.93"}, "totalNota": "14499.93", "lucro": "2666.66", "compradorCredito": "1166.60", "compradorCusto": "13333.33"},
      "2028": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "13333.33", "noPreco": {"ISS": "666.67"}, "porFora": {"IBS": "12.67", "CBS": "1153.93"}, "totalNota": "14499.93", "lucro": "2666.66", "compradorCredito": "1166.60", "compradorCusto": "13333.33"},
      "2029": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "13245.03", "noPreco": {"ISS": "596.03"}, "porFora": {"IBS": "236.54", "CBS": "1113.11"}, "totalNota": "14594.68", "lucro": "2649.00", "compradorCredito": "1349.65", "compradorCusto": "13245.03"},
      "2030": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "13157.89", "noPreco": {"ISS": "526.32"}, "porFora": {"IBS": "472.42", "CBS": "1111.58"}, "totalNota": "14741.89", "lucro": "2631.57", "compradorCredito": "1584.00", "compradorCusto": "13157.89"},
      "2031": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "13071.90", "noPreco": {"ISS": "457.52"}, "porFora": {"IBS": "707.67", "CBS": "1110.07"}, "totalNota": "14889.64", "lucro": "2614.38", "compradorCredito": "1817.74", "compradorCusto": "13071.90"},
      "2032": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "12987.01", "noPreco": {"ISS": "389.61"}, "porFora": {"IBS": "942.29", "CBS": "1108.57"}, "totalNota": "15037.87", "lucro": "2597.40", "compradorCredito": "2050.86", "compradorCusto": "12987.01"},
      "2033": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "12500.00", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "2337.50", "CBS": "1100.00"}, "totalNota": "15937.50", "lucro": "2500.00", "compradorCredito": "3437.50", "compradorCusto": "12500.00"},
    },
  },
  "compra-simples-sim": {
    colunas: {
      "hoje": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2026": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2027": {"custoBruto": "10000.00", "custoLiquido": "9800.14", "creditos": {"IBSCBS": "199.86"}, "precoEconomico": "13066.85", "noPreco": {"ISS": "653.34"}, "porFora": {"IBS": "12.41", "CBS": "1130.87"}, "totalNota": "14210.13", "lucro": "2613.37", "compradorCredito": "1143.28", "compradorCusto": "13066.85"},
      "2028": {"custoBruto": "10000.00", "custoLiquido": "9800.14", "creditos": {"IBSCBS": "199.86"}, "precoEconomico": "13066.85", "noPreco": {"ISS": "653.34"}, "porFora": {"IBS": "12.41", "CBS": "1130.87"}, "totalNota": "14210.13", "lucro": "2613.37", "compradorCredito": "1143.28", "compradorCusto": "13066.85"},
      "2029": {"custoBruto": "10000.00", "custoLiquido": "9761.01", "creditos": {"IBSCBS": "238.99"}, "precoEconomico": "12928.49", "noPreco": {"ISS": "581.78"}, "porFora": {"IBS": "230.88", "CBS": "1086.51"}, "totalNota": "14245.88", "lucro": "2585.70", "compradorCredito": "1317.39", "compradorCusto": "12928.49"},
      "2030": {"custoBruto": "10000.00", "custoLiquido": "9721.88", "creditos": {"IBSCBS": "278.12"}, "precoEconomico": "12791.95", "noPreco": {"ISS": "511.68"}, "porFora": {"IBS": "459.28", "CBS": "1080.66"}, "totalNota": "14331.89", "lucro": "2558.39", "compradorCredito": "1539.94", "compradorCusto": "12791.95"},
      "2031": {"custoBruto": "10000.00", "custoLiquido": "9682.75", "creditos": {"IBSCBS": "317.25"}, "precoEconomico": "12657.19", "noPreco": {"ISS": "443.00"}, "porFora": {"IBS": "685.22", "CBS": "1074.85"}, "totalNota": "14417.26", "lucro": "2531.44", "compradorCredito": "1760.07", "compradorCusto": "12657.19"},
      "2032": {"custoBruto": "10000.00", "custoLiquido": "9643.62", "creditos": {"IBSCBS": "356.38"}, "precoEconomico": "12524.18", "noPreco": {"ISS": "375.73"}, "porFora": {"IBS": "908.70", "CBS": "1069.06"}, "totalNota": "14501.94", "lucro": "2504.83", "compradorCredito": "1977.76", "compradorCusto": "12524.18"},
      "2033": {"custoBruto": "10000.00", "custoLiquido": "9408.84", "creditos": {"IBSCBS": "591.16"}, "precoEconomico": "11761.05", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "2199.32", "CBS": "1034.97"}, "totalNota": "14995.34", "lucro": "2352.21", "compradorCredito": "3234.29", "compradorCusto": "11761.05"},
    },
  },
  "compra-simples-vendedor-por-dentro": {
    colunas: {
      "hoje": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14714.54", "noPreco": {"DAS": "1771.63"}, "porFora": {}, "totalNota": "14714.54", "lucro": "2942.91", "compradorCredito": "0.00", "compradorCusto": "14714.54"},
      "2026": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14714.54", "noPreco": {"DAS": "1771.63"}, "porFora": {}, "totalNota": "14714.54", "lucro": "2942.91", "compradorCredito": "0.00", "compradorCusto": "14714.54"},
      "2027": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14714.54", "noPreco": {"DAS": "1771.63"}, "porFora": {}, "totalNota": "14714.54", "lucro": "2942.91", "compradorCredito": "294.09", "compradorCusto": "14420.45"},
      "2028": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14714.54", "noPreco": {"DAS": "1771.63"}, "porFora": {}, "totalNota": "14714.54", "lucro": "2942.91", "compradorCredito": "294.09", "compradorCusto": "14420.45"},
      "2029": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14714.54", "noPreco": {"DAS": "1771.63"}, "porFora": {}, "totalNota": "14714.54", "lucro": "2942.91", "compradorCredito": "351.67", "compradorCusto": "14362.87"},
      "2030": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14714.54", "noPreco": {"DAS": "1771.63"}, "porFora": {}, "totalNota": "14714.54", "lucro": "2942.91", "compradorCredito": "409.25", "compradorCusto": "14305.29"},
      "2031": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14714.54", "noPreco": {"DAS": "1771.63"}, "porFora": {}, "totalNota": "14714.54", "lucro": "2942.91", "compradorCredito": "466.82", "compradorCusto": "14247.72"},
      "2032": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14714.54", "noPreco": {"DAS": "1771.63"}, "porFora": {}, "totalNota": "14714.54", "lucro": "2942.91", "compradorCredito": "524.40", "compradorCusto": "14190.14"},
      "2033": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14714.54", "noPreco": {"DAS": "1771.63"}, "porFora": {}, "totalNota": "14714.54", "lucro": "2942.91", "compradorCredito": "869.87", "compradorCusto": "13844.67"},
    },
  },
  "compra-simples-despesa": {
    colunas: {
      "hoje": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2026": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2027": {"custoBruto": "10000.00", "custoLiquido": "9676.02", "creditos": {"IBSCBS": "323.98"}, "precoEconomico": "12901.36", "noPreco": {"ISS": "645.07"}, "porFora": {"IBS": "12.26", "CBS": "1116.55"}, "totalNota": "14030.17", "lucro": "2580.27", "compradorCredito": "1128.81", "compradorCusto": "12901.36"},
      "2028": {"custoBruto": "10000.00", "custoLiquido": "9676.02", "creditos": {"IBSCBS": "323.98"}, "precoEconomico": "12901.36", "noPreco": {"ISS": "645.07"}, "porFora": {"IBS": "12.26", "CBS": "1116.55"}, "totalNota": "14030.17", "lucro": "2580.27", "compradorCredito": "1128.81", "compradorCusto": "12901.36"},
      "2029": {"custoBruto": "10000.00", "custoLiquido": "9642.11", "creditos": {"IBSCBS": "357.89"}, "precoEconomico": "12771.01", "noPreco": {"ISS": "574.70"}, "porFora": {"IBS": "228.07", "CBS": "1073.28"}, "totalNota": "14072.36", "lucro": "2554.20", "compradorCredito": "1301.35", "compradorCusto": "12771.01"},
      "2030": {"custoBruto": "10000.00", "custoLiquido": "9608.19", "creditos": {"IBSCBS": "391.81"}, "precoEconomico": "12642.36", "noPreco": {"ISS": "505.69"}, "porFora": {"IBS": "453.91", "CBS": "1068.03"}, "totalNota": "14164.30", "lucro": "2528.48", "compradorCredito": "1521.94", "compradorCusto": "12642.36"},
      "2031": {"custoBruto": "10000.00", "custoLiquido": "9574.28", "creditos": {"IBSCBS": "425.72"}, "precoEconomico": "12515.40", "noPreco": {"ISS": "438.04"}, "porFora": {"IBS": "677.54", "CBS": "1062.81"}, "totalNota": "14255.75", "lucro": "2503.08", "compradorCredito": "1740.35", "compradorCusto": "12515.40"},
      "2032": {"custoBruto": "10000.00", "custoLiquido": "9540.36", "creditos": {"IBSCBS": "459.64"}, "precoEconomico": "12390.08", "noPreco": {"ISS": "371.70"}, "porFora": {"IBS": "898.97", "CBS": "1057.62"}, "totalNota": "14346.67", "lucro": "2478.02", "compradorCredito": "1956.59", "compradorCusto": "12390.08"},
      "2033": {"custoBruto": "10000.00", "custoLiquido": "9336.87", "creditos": {"IBSCBS": "663.13"}, "precoEconomico": "11671.09", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "2182.49", "CBS": "1027.06"}, "totalNota": "14880.64", "lucro": "2334.22", "compradorCredito": "3209.55", "compradorCusto": "11671.09"},
    },
  },
  "compra-regular-com-resto": {
    colunas: {
      "hoje": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2026": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2027": {"custoBruto": "10921.00", "custoLiquido": "10000.00", "creditos": {"IBSCBS": "921.00"}, "precoEconomico": "13333.33", "noPreco": {"ISS": "666.67"}, "porFora": {"IBS": "12.67", "CBS": "1153.93"}, "totalNota": "14499.93", "lucro": "2666.66", "compradorCredito": "1166.60", "compradorCusto": "13333.33"},
      "2028": {"custoBruto": "10921.00", "custoLiquido": "10000.00", "creditos": {"IBSCBS": "921.00"}, "precoEconomico": "13333.33", "noPreco": {"ISS": "666.67"}, "porFora": {"IBS": "12.67", "CBS": "1153.93"}, "totalNota": "14499.93", "lucro": "2666.66", "compradorCredito": "1166.60", "compradorCusto": "13333.33"},
      "2029": {"custoBruto": "11067.00", "custoLiquido": "10000.00", "creditos": {"IBSCBS": "1067.00"}, "precoEconomico": "13245.03", "noPreco": {"ISS": "596.03"}, "porFora": {"IBS": "236.54", "CBS": "1113.11"}, "totalNota": "14594.68", "lucro": "2649.00", "compradorCredito": "1349.65", "compradorCusto": "13245.03"},
      "2030": {"custoBruto": "11254.00", "custoLiquido": "10000.00", "creditos": {"IBSCBS": "1254.00"}, "precoEconomico": "13157.89", "noPreco": {"ISS": "526.32"}, "porFora": {"IBS": "472.42", "CBS": "1111.58"}, "totalNota": "14741.89", "lucro": "2631.57", "compradorCredito": "1584.00", "compradorCusto": "13157.89"},
      "2031": {"custoBruto": "11441.00", "custoLiquido": "10000.00", "creditos": {"IBSCBS": "1441.00"}, "precoEconomico": "13071.90", "noPreco": {"ISS": "457.52"}, "porFora": {"IBS": "707.67", "CBS": "1110.07"}, "totalNota": "14889.64", "lucro": "2614.38", "compradorCredito": "1817.74", "compradorCusto": "13071.90"},
      "2032": {"custoBruto": "11628.00", "custoLiquido": "10000.00", "creditos": {"IBSCBS": "1628.00"}, "precoEconomico": "12987.01", "noPreco": {"ISS": "389.61"}, "porFora": {"IBS": "942.29", "CBS": "1108.57"}, "totalNota": "15037.87", "lucro": "2597.40", "compradorCredito": "2050.86", "compradorCusto": "12987.01"},
      "2033": {"custoBruto": "12750.00", "custoLiquido": "10000.00", "creditos": {"IBSCBS": "2750.00"}, "precoEconomico": "12500.00", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "2337.50", "CBS": "1100.00"}, "totalNota": "15937.50", "lucro": "2500.00", "compradorCredito": "3437.50", "compradorCusto": "12500.00"},
    },
  },
  "compra-simples-por-fora": {
    colunas: {
      "hoje": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2026": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2027": {"custoBruto": "10921.00", "custoLiquido": "10000.00", "creditos": {"IBSCBS": "921.00"}, "precoEconomico": "13333.33", "noPreco": {"ISS": "666.67"}, "porFora": {"IBS": "12.67", "CBS": "1153.93"}, "totalNota": "14499.93", "lucro": "2666.66", "compradorCredito": "1166.60", "compradorCusto": "13333.33"},
      "2028": {"custoBruto": "10921.00", "custoLiquido": "10000.00", "creditos": {"IBSCBS": "921.00"}, "precoEconomico": "13333.33", "noPreco": {"ISS": "666.67"}, "porFora": {"IBS": "12.67", "CBS": "1153.93"}, "totalNota": "14499.93", "lucro": "2666.66", "compradorCredito": "1166.60", "compradorCusto": "13333.33"},
      "2029": {"custoBruto": "11067.00", "custoLiquido": "10000.00", "creditos": {"IBSCBS": "1067.00"}, "precoEconomico": "13245.03", "noPreco": {"ISS": "596.03"}, "porFora": {"IBS": "236.54", "CBS": "1113.11"}, "totalNota": "14594.68", "lucro": "2649.00", "compradorCredito": "1349.65", "compradorCusto": "13245.03"},
      "2030": {"custoBruto": "11254.00", "custoLiquido": "10000.00", "creditos": {"IBSCBS": "1254.00"}, "precoEconomico": "13157.89", "noPreco": {"ISS": "526.32"}, "porFora": {"IBS": "472.42", "CBS": "1111.58"}, "totalNota": "14741.89", "lucro": "2631.57", "compradorCredito": "1584.00", "compradorCusto": "13157.89"},
      "2031": {"custoBruto": "11441.00", "custoLiquido": "10000.00", "creditos": {"IBSCBS": "1441.00"}, "precoEconomico": "13071.90", "noPreco": {"ISS": "457.52"}, "porFora": {"IBS": "707.67", "CBS": "1110.07"}, "totalNota": "14889.64", "lucro": "2614.38", "compradorCredito": "1817.74", "compradorCusto": "13071.90"},
      "2032": {"custoBruto": "11628.00", "custoLiquido": "10000.00", "creditos": {"IBSCBS": "1628.00"}, "precoEconomico": "12987.01", "noPreco": {"ISS": "389.61"}, "porFora": {"IBS": "942.29", "CBS": "1108.57"}, "totalNota": "15037.87", "lucro": "2597.40", "compradorCredito": "2050.86", "compradorCusto": "12987.01"},
      "2033": {"custoBruto": "12750.00", "custoLiquido": "10000.00", "creditos": {"IBSCBS": "2750.00"}, "precoEconomico": "12500.00", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "2337.50", "CBS": "1100.00"}, "totalNota": "15937.50", "lucro": "2500.00", "compradorCredito": "3437.50", "compradorCusto": "12500.00"},
    },
  },
  "compra-simples-icms": {
    colunas: {
      "hoje": {"custoBruto": "10000.00", "custoLiquido": "9750.00", "creditos": {"ICMS": "250.00"}, "precoEconomico": "16523.46", "noPreco": {"ICMS": "2974.22", "PISCOFINS": "494.55"}, "porFora": {}, "totalNota": "16523.46", "lucro": "3304.69", "compradorCredito": "2974.22", "compradorCusto": "13549.24"},
      "2026": {"custoBruto": "10000.00", "custoLiquido": "9750.00", "creditos": {"ICMS": "250.00"}, "precoEconomico": "16523.46", "noPreco": {"ICMS": "2974.22", "PISCOFINS": "494.55"}, "porFora": {}, "totalNota": "16523.46", "lucro": "3304.69", "compradorCredito": "2974.22", "compradorCusto": "13549.24"},
      "2027": {"custoBruto": "10000.00", "custoLiquido": "9645.72", "creditos": {"IBSCBS": "104.28", "ICMS": "250.00"}, "precoEconomico": "15557.61", "noPreco": {"ICMS": "2800.37"}, "porFora": {"IBS": "12.76", "CBS": "1162.18"}, "totalNota": "16732.55", "lucro": "3111.52", "compradorCredito": "3975.31", "compradorCusto": "12757.24"},
      "2028": {"custoBruto": "10000.00", "custoLiquido": "9645.72", "creditos": {"IBSCBS": "104.28", "ICMS": "250.00"}, "precoEconomico": "15557.61", "noPreco": {"ICMS": "2800.37"}, "porFora": {"IBS": "12.76", "CBS": "1162.18"}, "totalNota": "16732.55", "lucro": "3111.52", "compradorCredito": "3975.31", "compradorCusto": "12757.24"},
      "2029": {"custoBruto": "10000.00", "custoLiquido": "9648.18", "creditos": {"IBSCBS": "126.82", "ICMS": "225.00"}, "precoEconomico": "15122.54", "noPreco": {"ICMS": "2449.85"}, "porFora": {"IBS": "236.98", "CBS": "1115.20"}, "totalNota": "16474.72", "lucro": "3024.51", "compradorCredito": "3802.03", "compradorCusto": "12672.69"},
      "2030": {"custoBruto": "10000.00", "custoLiquido": "9650.64", "creditos": {"IBSCBS": "149.36", "ICMS": "200.00"}, "precoEconomico": "14711.34", "noPreco": {"ICMS": "2118.43"}, "porFora": {"IBS": "470.97", "CBS": "1108.18"}, "totalNota": "16290.49", "lucro": "2942.27", "compradorCredito": "3697.58", "compradorCusto": "12592.91"},
      "2031": {"custoBruto": "10000.00", "custoLiquido": "9653.10", "creditos": {"IBSCBS": "171.90", "ICMS": "175.00"}, "precoEconomico": "14322.11", "noPreco": {"ICMS": "1804.59"}, "porFora": {"IBS": "702.23", "CBS": "1101.54"}, "totalNota": "16125.88", "lucro": "2864.42", "compradorCredito": "3608.36", "compradorCusto": "12517.52"},
      "2032": {"custoBruto": "10000.00", "custoLiquido": "9655.56", "creditos": {"IBSCBS": "194.44", "ICMS": "150.00"}, "precoEconomico": "13953.12", "noPreco": {"ICMS": "1506.94"}, "porFora": {"IBS": "930.97", "CBS": "1095.26"}, "totalNota": "15979.35", "lucro": "2790.62", "compradorCredito": "3533.17", "compradorCusto": "12446.18"},
      "2033": {"custoBruto": "10000.00", "custoLiquido": "9670.33", "creditos": {"IBSCBS": "329.67"}, "precoEconomico": "12087.91", "noPreco": {}, "porFora": {"IBS": "2260.44", "CBS": "1063.74"}, "totalNota": "15412.09", "lucro": "2417.58", "compradorCredito": "3324.18", "compradorCusto": "12087.91"},
    },
  },
  "fracao-do-caso-sem-efeito": {
    colunas: {
      "hoje": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2026": {"custoBruto": "10000.00", "custoLiquido": "10000.00", "creditos": {}, "precoEconomico": "14015.42", "noPreco": {"ISS": "700.77", "PISCOFINS": "511.56"}, "porFora": {}, "totalNota": "14015.42", "lucro": "2803.09", "compradorCredito": "0.00", "compradorCusto": "14015.42"},
      "2027": {"custoBruto": "10000.00", "custoLiquido": "9800.14", "creditos": {"IBSCBS": "199.86"}, "precoEconomico": "13066.85", "noPreco": {"ISS": "653.34"}, "porFora": {"IBS": "12.41", "CBS": "1130.87"}, "totalNota": "14210.13", "lucro": "2613.37", "compradorCredito": "1143.28", "compradorCusto": "13066.85"},
      "2028": {"custoBruto": "10000.00", "custoLiquido": "9800.14", "creditos": {"IBSCBS": "199.86"}, "precoEconomico": "13066.85", "noPreco": {"ISS": "653.34"}, "porFora": {"IBS": "12.41", "CBS": "1130.87"}, "totalNota": "14210.13", "lucro": "2613.37", "compradorCredito": "1143.28", "compradorCusto": "13066.85"},
      "2029": {"custoBruto": "10000.00", "custoLiquido": "9761.01", "creditos": {"IBSCBS": "238.99"}, "precoEconomico": "12928.49", "noPreco": {"ISS": "581.78"}, "porFora": {"IBS": "230.88", "CBS": "1086.51"}, "totalNota": "14245.88", "lucro": "2585.70", "compradorCredito": "1317.39", "compradorCusto": "12928.49"},
      "2030": {"custoBruto": "10000.00", "custoLiquido": "9721.88", "creditos": {"IBSCBS": "278.12"}, "precoEconomico": "12791.95", "noPreco": {"ISS": "511.68"}, "porFora": {"IBS": "459.28", "CBS": "1080.66"}, "totalNota": "14331.89", "lucro": "2558.39", "compradorCredito": "1539.94", "compradorCusto": "12791.95"},
      "2031": {"custoBruto": "10000.00", "custoLiquido": "9682.75", "creditos": {"IBSCBS": "317.25"}, "precoEconomico": "12657.19", "noPreco": {"ISS": "443.00"}, "porFora": {"IBS": "685.22", "CBS": "1074.85"}, "totalNota": "14417.26", "lucro": "2531.44", "compradorCredito": "1760.07", "compradorCusto": "12657.19"},
      "2032": {"custoBruto": "10000.00", "custoLiquido": "9643.62", "creditos": {"IBSCBS": "356.38"}, "precoEconomico": "12524.18", "noPreco": {"ISS": "375.73"}, "porFora": {"IBS": "908.70", "CBS": "1069.06"}, "totalNota": "14501.94", "lucro": "2504.83", "compradorCredito": "1977.76", "compradorCusto": "12524.18"},
      "2033": {"custoBruto": "10000.00", "custoLiquido": "9408.84", "creditos": {"IBSCBS": "591.16"}, "precoEconomico": "11761.05", "noPreco": {"ISS": "0.00"}, "porFora": {"IBS": "2199.32", "CBS": "1034.97"}, "totalNota": "14995.34", "lucro": "2352.21", "compradorCredito": "3234.29", "compradorCusto": "11761.05"},
    },
  },
  "cliente-simples-I": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1397.62", "noPreco": {"DAS": "118.10"}, "porFora": {}, "totalNota": "1397.62", "lucro": "279.52", "compradorCredito": "39.56", "compradorCusto": "1358.06"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1397.62", "noPreco": {"DAS": "118.10"}, "porFora": {}, "totalNota": "1397.62", "lucro": "279.52", "compradorCredito": "39.56", "compradorCusto": "1358.06"},
      "2027": {"custoBruto": "1075.52", "custoLiquido": "1075.52", "creditos": {}, "precoEconomico": "1503.17", "noPreco": {"DAS": "127.02"}, "porFora": {}, "totalNota": "1503.17", "lucro": "300.63", "compradorCredito": "62.24", "compradorCusto": "1440.93"},
      "2028": {"custoBruto": "1075.52", "custoLiquido": "1075.52", "creditos": {}, "precoEconomico": "1503.17", "noPreco": {"DAS": "127.02"}, "porFora": {}, "totalNota": "1503.17", "lucro": "300.63", "compradorCredito": "62.24", "compradorCusto": "1440.93"},
      "2029": {"custoBruto": "1069.49", "custoLiquido": "1069.49", "creditos": {}, "precoEconomico": "1494.74", "noPreco": {"DAS": "126.31"}, "porFora": {}, "totalNota": "1494.74", "lucro": "298.94", "compradorCredito": "61.89", "compradorCusto": "1432.85"},
      "2030": {"custoBruto": "1066.83", "custoLiquido": "1066.83", "creditos": {}, "precoEconomico": "1491.03", "noPreco": {"DAS": "125.99"}, "porFora": {}, "totalNota": "1491.03", "lucro": "298.21", "compradorCredito": "61.74", "compradorCusto": "1429.29"},
      "2031": {"custoBruto": "1064.16", "custoLiquido": "1064.16", "creditos": {}, "precoEconomico": "1487.30", "noPreco": {"DAS": "125.68"}, "porFora": {}, "totalNota": "1487.30", "lucro": "297.46", "compradorCredito": "61.58", "compradorCusto": "1425.72"},
      "2032": {"custoBruto": "1061.50", "custoLiquido": "1061.50", "creditos": {}, "precoEconomico": "1483.58", "noPreco": {"DAS": "125.36"}, "porFora": {}, "totalNota": "1483.58", "lucro": "296.72", "compradorCredito": "61.43", "compradorCusto": "1422.15"},
      "2033": {"custoBruto": "1045.50", "custoLiquido": "1045.50", "creditos": {}, "precoEconomico": "1461.22", "noPreco": {"DAS": "123.47"}, "porFora": {}, "totalNota": "1461.22", "lucro": "292.25", "compradorCredito": "60.50", "compradorCusto": "1400.72"},
    },
  },
  "cliente-simples-I-st": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1344.43", "noPreco": {"DAS": "75.55"}, "porFora": {}, "totalNota": "1344.43", "lucro": "268.88", "compradorCredito": "0.00", "compradorCusto": "1344.43"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1344.43", "noPreco": {"DAS": "75.55"}, "porFora": {}, "totalNota": "1344.43", "lucro": "268.88", "compradorCredito": "0.00", "compradorCusto": "1344.43"},
      "2027": {"custoBruto": "1075.52", "custoLiquido": "1075.52", "creditos": {}, "precoEconomico": "1445.97", "noPreco": {"DAS": "81.25"}, "porFora": {}, "totalNota": "1445.97", "lucro": "289.20", "compradorCredito": "18.94", "compradorCusto": "1427.03"},
      "2028": {"custoBruto": "1075.52", "custoLiquido": "1075.52", "creditos": {}, "precoEconomico": "1445.97", "noPreco": {"DAS": "81.25"}, "porFora": {}, "totalNota": "1445.97", "lucro": "289.20", "compradorCredito": "18.94", "compradorCusto": "1427.03"},
      "2029": {"custoBruto": "1069.49", "custoLiquido": "1069.49", "creditos": {}, "precoEconomico": "1443.35", "noPreco": {"DAS": "85.19"}, "porFora": {}, "totalNota": "1443.35", "lucro": "288.67", "compradorCredito": "22.99", "compradorCusto": "1420.36"},
      "2030": {"custoBruto": "1066.83", "custoLiquido": "1066.83", "creditos": {}, "precoEconomico": "1445.28", "noPreco": {"DAS": "89.40"}, "porFora": {}, "totalNota": "1445.28", "lucro": "289.05", "compradorCredito": "27.11", "compradorCusto": "1418.17"},
      "2031": {"custoBruto": "1064.16", "custoLiquido": "1064.16", "creditos": {}, "precoEconomico": "1447.22", "noPreco": {"DAS": "93.61"}, "porFora": {}, "totalNota": "1447.22", "lucro": "289.45", "compradorCredito": "31.25", "compradorCusto": "1415.97"},
      "2032": {"custoBruto": "1061.50", "custoLiquido": "1061.50", "creditos": {}, "precoEconomico": "1449.18", "noPreco": {"DAS": "97.84"}, "porFora": {}, "totalNota": "1449.18", "lucro": "289.84", "compradorCredito": "35.39", "compradorCusto": "1413.79"},
      "2033": {"custoBruto": "1045.50", "custoLiquido": "1045.50", "creditos": {}, "precoEconomico": "1461.22", "noPreco": {"DAS": "123.47"}, "porFora": {}, "totalNota": "1461.22", "lucro": "292.25", "compradorCredito": "60.50", "compradorCusto": "1400.72"},
    },
  },
  "cliente-simples-I-mono": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1372.50", "noPreco": {"DAS": "98.00"}, "porFora": {}, "totalNota": "1372.50", "lucro": "274.50", "compradorCredito": "38.85", "compradorCusto": "1333.65"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1372.50", "noPreco": {"DAS": "98.00"}, "porFora": {}, "totalNota": "1372.50", "lucro": "274.50", "compradorCredito": "38.85", "compradorCusto": "1333.65"},
      "2027": {"custoBruto": "1075.52", "custoLiquido": "1075.52", "creditos": {}, "precoEconomico": "1503.17", "noPreco": {"DAS": "127.02"}, "porFora": {}, "totalNota": "1503.17", "lucro": "300.63", "compradorCredito": "62.24", "compradorCusto": "1440.93"},
      "2028": {"custoBruto": "1075.52", "custoLiquido": "1075.52", "creditos": {}, "precoEconomico": "1503.17", "noPreco": {"DAS": "127.02"}, "porFora": {}, "totalNota": "1503.17", "lucro": "300.63", "compradorCredito": "62.24", "compradorCusto": "1440.93"},
      "2029": {"custoBruto": "1069.49", "custoLiquido": "1069.49", "creditos": {}, "precoEconomico": "1494.74", "noPreco": {"DAS": "126.31"}, "porFora": {}, "totalNota": "1494.74", "lucro": "298.94", "compradorCredito": "61.89", "compradorCusto": "1432.85"},
      "2030": {"custoBruto": "1066.83", "custoLiquido": "1066.83", "creditos": {}, "precoEconomico": "1491.03", "noPreco": {"DAS": "125.99"}, "porFora": {}, "totalNota": "1491.03", "lucro": "298.21", "compradorCredito": "61.74", "compradorCusto": "1429.29"},
      "2031": {"custoBruto": "1064.16", "custoLiquido": "1064.16", "creditos": {}, "precoEconomico": "1487.30", "noPreco": {"DAS": "125.68"}, "porFora": {}, "totalNota": "1487.30", "lucro": "297.46", "compradorCredito": "61.58", "compradorCusto": "1425.72"},
      "2032": {"custoBruto": "1061.50", "custoLiquido": "1061.50", "creditos": {}, "precoEconomico": "1483.58", "noPreco": {"DAS": "125.36"}, "porFora": {}, "totalNota": "1483.58", "lucro": "296.72", "compradorCredito": "61.43", "compradorCusto": "1422.15"},
      "2033": {"custoBruto": "1045.50", "custoLiquido": "1045.50", "creditos": {}, "precoEconomico": "1461.22", "noPreco": {"DAS": "123.47"}, "porFora": {}, "totalNota": "1461.22", "lucro": "292.25", "compradorCredito": "60.50", "compradorCusto": "1400.72"},
    },
  },
  "cliente-simples-II": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1437.30", "noPreco": {"DAS": "149.84"}, "porFora": {}, "totalNota": "1437.30", "lucro": "287.46", "compradorCredito": "47.95", "compradorCusto": "1389.35"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1437.30", "noPreco": {"DAS": "149.84"}, "porFora": {}, "totalNota": "1437.30", "lucro": "287.46", "compradorCredito": "47.95", "compradorCusto": "1389.35"},
      "2027": {"custoBruto": "1075.52", "custoLiquido": "1075.52", "creditos": {}, "precoEconomico": "1535.03", "noPreco": {"DAS": "152.51"}, "porFora": {}, "totalNota": "1535.03", "lucro": "307.00", "compradorCredito": "74.73", "compradorCusto": "1460.30"},
      "2028": {"custoBruto": "1075.52", "custoLiquido": "1075.52", "creditos": {}, "precoEconomico": "1535.03", "noPreco": {"DAS": "152.51"}, "porFora": {}, "totalNota": "1535.03", "lucro": "307.00", "compradorCredito": "74.73", "compradorCusto": "1460.30"},
      "2029": {"custoBruto": "1069.49", "custoLiquido": "1069.49", "creditos": {}, "precoEconomico": "1526.43", "noPreco": {"DAS": "151.65"}, "porFora": {}, "totalNota": "1526.43", "lucro": "305.29", "compradorCredito": "74.31", "compradorCusto": "1452.12"},
      "2030": {"custoBruto": "1066.83", "custoLiquido": "1066.83", "creditos": {}, "precoEconomico": "1522.63", "noPreco": {"DAS": "151.27"}, "porFora": {}, "totalNota": "1522.63", "lucro": "304.53", "compradorCredito": "74.12", "compradorCusto": "1448.51"},
      "2031": {"custoBruto": "1064.16", "custoLiquido": "1064.16", "creditos": {}, "precoEconomico": "1518.82", "noPreco": {"DAS": "150.89"}, "porFora": {}, "totalNota": "1518.82", "lucro": "303.77", "compradorCredito": "73.93", "compradorCusto": "1444.89"},
      "2032": {"custoBruto": "1061.50", "custoLiquido": "1061.50", "creditos": {}, "precoEconomico": "1515.02", "noPreco": {"DAS": "150.52"}, "porFora": {}, "totalNota": "1515.02", "lucro": "303.00", "compradorCredito": "73.75", "compradorCusto": "1441.27"},
      "2033": {"custoBruto": "1045.50", "custoLiquido": "1045.50", "creditos": {}, "precoEconomico": "1492.19", "noPreco": {"DAS": "148.25"}, "porFora": {}, "totalNota": "1492.19", "lucro": "298.44", "compradorCredito": "72.64", "compradorCusto": "1419.55"},
    },
  },
  "cliente-simples-III-teto": {
    colunas: {
      "hoje": {"custoBruto": "90000.00", "custoLiquido": "90000.00", "creditos": {}, "precoEconomico": "143793.59", "noPreco": {"DAS": "25034.88"}, "porFora": {}, "totalNota": "143793.59", "lucro": "28758.71", "compradorCredito": "0.00", "compradorCusto": "143793.59"},
      "2026": {"custoBruto": "90000.00", "custoLiquido": "90000.00", "creditos": {}, "precoEconomico": "143793.59", "noPreco": {"DAS": "25034.88"}, "porFora": {}, "totalNota": "143793.59", "lucro": "28758.71", "compradorCredito": "0.00", "compradorCusto": "143793.59"},
      "2027": {"custoBruto": "98289.00", "custoLiquido": "98289.00", "creditos": {}, "precoEconomico": "157036.98", "noPreco": {"DAS": "27340.59"}, "porFora": {}, "totalNota": "157036.98", "lucro": "31407.39", "compradorCredito": "4572.06", "compradorCusto": "152464.92"},
      "2028": {"custoBruto": "98289.00", "custoLiquido": "98289.00", "creditos": {}, "precoEconomico": "157036.98", "noPreco": {"DAS": "27340.59"}, "porFora": {}, "totalNota": "157036.98", "lucro": "31407.39", "compradorCredito": "4572.06", "compradorCusto": "152464.92"},
      "2029": {"custoBruto": "99603.00", "custoLiquido": "99603.00", "creditos": {}, "precoEconomico": "159136.37", "noPreco": {"DAS": "27706.10"}, "porFora": {}, "totalNota": "159136.37", "lucro": "31827.27", "compradorCredito": "5573.76", "compradorCusto": "153562.61"},
      "2030": {"custoBruto": "101286.00", "custoLiquido": "101286.00", "creditos": {}, "precoEconomico": "161825.31", "noPreco": {"DAS": "28174.25"}, "porFora": {}, "totalNota": "161825.31", "lucro": "32365.06", "compradorCredito": "6611.17", "compradorCusto": "155214.14"},
      "2031": {"custoBruto": "102969.00", "custoLiquido": "102969.00", "creditos": {}, "precoEconomico": "164514.25", "noPreco": {"DAS": "28642.40"}, "porFora": {}, "totalNota": "164514.25", "lucro": "32902.85", "compradorCredito": "7667.99", "compradorCusto": "156846.26"},
      "2032": {"custoBruto": "104652.00", "custoLiquido": "104652.00", "creditos": {}, "precoEconomico": "167203.19", "noPreco": {"DAS": "29110.55"}, "porFora": {}, "totalNota": "167203.19", "lucro": "33440.64", "compradorCredito": "8745.17", "compradorCusto": "158458.02"},
      "2033": {"custoBruto": "114750.00", "custoLiquido": "114750.00", "creditos": {}, "precoEconomico": "183336.83", "noPreco": {"DAS": "31919.47"}, "porFora": {}, "totalNota": "183336.83", "lucro": "36667.36", "compradorCredito": "15672.46", "compradorCusto": "167664.37"},
    },
  },
  "cliente-simples-IV-teto": {
    colunas: {
      "hoje": {"custoBruto": "90000.00", "custoLiquido": "90000.00", "creditos": {}, "precoEconomico": "140348.69", "noPreco": {"DAS": "22278.95"}, "porFora": {}, "totalNota": "140348.69", "lucro": "28069.74", "compradorCredito": "0.00", "compradorCusto": "140348.69"},
      "2026": {"custoBruto": "90000.00", "custoLiquido": "90000.00", "creditos": {}, "precoEconomico": "140348.69", "noPreco": {"DAS": "22278.95"}, "porFora": {}, "totalNota": "140348.69", "lucro": "28069.74", "compradorCredito": "0.00", "compradorCusto": "140348.69"},
      "2027": {"custoBruto": "98289.00", "custoLiquido": "98289.00", "creditos": {}, "precoEconomico": "153274.80", "noPreco": {"DAS": "24330.84"}, "porFora": {}, "totalNota": "153274.80", "lucro": "30654.96", "compradorCredito": "6111.83", "compradorCusto": "147162.97"},
      "2028": {"custoBruto": "98289.00", "custoLiquido": "98289.00", "creditos": {}, "precoEconomico": "153274.80", "noPreco": {"DAS": "24330.84"}, "porFora": {}, "totalNota": "153274.80", "lucro": "30654.96", "compradorCredito": "6111.83", "compradorCusto": "147162.97"},
      "2029": {"custoBruto": "99603.00", "custoLiquido": "99603.00", "creditos": {}, "precoEconomico": "155323.89", "noPreco": {"DAS": "24656.11"}, "porFora": {}, "totalNota": "155323.89", "lucro": "31064.78", "compradorCredito": "7177.03", "compradorCusto": "148146.86"},
      "2030": {"custoBruto": "101286.00", "custoLiquido": "101286.00", "creditos": {}, "precoEconomico": "157948.41", "noPreco": {"DAS": "25072.73"}, "porFora": {}, "totalNota": "157948.41", "lucro": "31589.68", "compradorCredito": "8274.17", "compradorCusto": "149674.24"},
      "2031": {"custoBruto": "102969.00", "custoLiquido": "102969.00", "creditos": {}, "precoEconomico": "160572.93", "noPreco": {"DAS": "25489.35"}, "porFora": {}, "totalNota": "160572.93", "lucro": "32114.58", "compradorCredito": "9382.72", "compradorCusto": "151190.21"},
      "2032": {"custoBruto": "104652.00", "custoLiquido": "104652.00", "creditos": {}, "precoEconomico": "163197.46", "noPreco": {"DAS": "25905.96"}, "porFora": {}, "totalNota": "163197.46", "lucro": "32639.50", "compradorCredito": "10505.02", "compradorCusto": "152692.44"},
      "2033": {"custoBruto": "114750.00", "custoLiquido": "114750.00", "creditos": {}, "precoEconomico": "178944.58", "noPreco": {"DAS": "28405.66"}, "porFora": {}, "totalNota": "178944.58", "lucro": "35788.92", "compradorCredito": "17611.51", "compradorCusto": "161333.07"},
    },
  },
  "cliente-simples-I-sublimite": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1870.91", "noPreco": {"DAS": "178.67", "ICMS": "318.05"}, "porFora": {}, "totalNota": "1870.91", "lucro": "374.19", "compradorCredito": "318.05", "compradorCusto": "1552.86"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1870.91", "noPreco": {"DAS": "178.67", "ICMS": "318.05"}, "porFora": {}, "totalNota": "1870.91", "lucro": "374.19", "compradorCredito": "318.05", "compradorCusto": "1552.86"},
      "2027": {"custoBruto": "1075.52", "custoLiquido": "1075.52", "creditos": {}, "precoEconomico": "2012.20", "noPreco": {"DAS": "192.16", "ICMS": "342.07"}, "porFora": {}, "totalNota": "2012.20", "lucro": "402.45", "compradorCredito": "408.17", "compradorCusto": "1604.03"},
      "2028": {"custoBruto": "1075.52", "custoLiquido": "1075.52", "creditos": {}, "precoEconomico": "2012.20", "noPreco": {"DAS": "192.16", "ICMS": "342.07"}, "porFora": {}, "totalNota": "2012.20", "lucro": "402.45", "compradorCredito": "408.17", "compradorCusto": "1604.03"},
      "2029": {"custoBruto": "1069.49", "custoLiquido": "1069.49", "creditos": {}, "precoEconomico": "1939.24", "noPreco": {"DAS": "185.20", "ICMS": "296.70"}, "porFora": {}, "totalNota": "1939.24", "lucro": "387.85", "compradorCredito": "360.41", "compradorCusto": "1578.83"},
      "2030": {"custoBruto": "1066.83", "custoLiquido": "1066.83", "creditos": {}, "precoEconomico": "1876.57", "noPreco": {"DAS": "179.21", "ICMS": "255.21"}, "porFora": {}, "totalNota": "1876.57", "lucro": "375.32", "compradorCredito": "316.86", "compradorCusto": "1559.71"},
      "2031": {"custoBruto": "1064.16", "custoLiquido": "1064.16", "creditos": {}, "precoEconomico": "1817.52", "noPreco": {"DAS": "173.57", "ICMS": "216.29"}, "porFora": {}, "totalNota": "1817.52", "lucro": "363.50", "compradorCredito": "276.00", "compradorCusto": "1541.52"},
      "2032": {"custoBruto": "1061.50", "custoLiquido": "1061.50", "creditos": {}, "precoEconomico": "1761.83", "noPreco": {"DAS": "168.25", "ICMS": "179.71"}, "porFora": {}, "totalNota": "1761.83", "lucro": "352.37", "compradorCredito": "237.59", "compradorCusto": "1524.24"},
      "2033": {"custoBruto": "1045.50", "custoLiquido": "1045.50", "creditos": {}, "precoEconomico": "1484.03", "noPreco": {"DAS": "141.72"}, "porFora": {}, "totalNota": "1484.03", "lucro": "296.81", "compradorCredito": "48.75", "compradorCusto": "1435.28"},
    },
  },
  "das-dentro-margem-normal": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1417.43", "noPreco": {"DAS": "133.95"}, "porFora": {}, "totalNota": "1417.43", "lucro": "283.48", "compradorCredito": "44.87", "compradorCusto": "1372.56"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1417.43", "noPreco": {"DAS": "133.95"}, "porFora": {}, "totalNota": "1417.43", "lucro": "283.48", "compradorCredito": "44.87", "compradorCusto": "1372.56"},
      "2027": {"custoBruto": "1075.52", "custoLiquido": "1075.52", "creditos": {}, "precoEconomico": "1524.48", "noPreco": {"DAS": "144.06"}, "porFora": {}, "totalNota": "1524.48", "lucro": "304.90", "compradorCredito": "70.59", "compradorCusto": "1453.89"},
      "2028": {"custoBruto": "1075.52", "custoLiquido": "1075.52", "creditos": {}, "precoEconomico": "1524.48", "noPreco": {"DAS": "144.06"}, "porFora": {}, "totalNota": "1524.48", "lucro": "304.90", "compradorCredito": "70.59", "compradorCusto": "1453.89"},
      "2029": {"custoBruto": "1069.49", "custoLiquido": "1069.49", "creditos": {}, "precoEconomico": "1515.93", "noPreco": {"DAS": "143.26"}, "porFora": {}, "totalNota": "1515.93", "lucro": "303.18", "compradorCredito": "70.19", "compradorCusto": "1445.74"},
      "2030": {"custoBruto": "1066.83", "custoLiquido": "1066.83", "creditos": {}, "precoEconomico": "1512.16", "noPreco": {"DAS": "142.90"}, "porFora": {}, "totalNota": "1512.16", "lucro": "302.43", "compradorCredito": "70.02", "compradorCusto": "1442.14"},
      "2031": {"custoBruto": "1064.16", "custoLiquido": "1064.16", "creditos": {}, "precoEconomico": "1508.38", "noPreco": {"DAS": "142.54"}, "porFora": {}, "totalNota": "1508.38", "lucro": "301.68", "compradorCredito": "69.85", "compradorCusto": "1438.53"},
      "2032": {"custoBruto": "1061.50", "custoLiquido": "1061.50", "creditos": {}, "precoEconomico": "1504.61", "noPreco": {"DAS": "142.19"}, "porFora": {}, "totalNota": "1504.61", "lucro": "300.92", "compradorCredito": "69.67", "compradorCusto": "1434.94"},
      "2033": {"custoBruto": "1045.50", "custoLiquido": "1045.50", "creditos": {}, "precoEconomico": "1481.93", "noPreco": {"DAS": "140.04"}, "porFora": {}, "totalNota": "1481.93", "lucro": "296.39", "compradorCredito": "68.62", "compradorCusto": "1413.31"},
    },
  },
  "das-dentro-margem-st": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1356.56", "noPreco": {"DAS": "85.25"}, "porFora": {}, "totalNota": "1356.56", "lucro": "271.31", "compradorCredito": "0.00", "compradorCusto": "1356.56"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1356.56", "noPreco": {"DAS": "85.25"}, "porFora": {}, "totalNota": "1356.56", "lucro": "271.31", "compradorCredito": "0.00", "compradorCusto": "1356.56"},
      "2027": {"custoBruto": "1075.52", "custoLiquido": "1075.52", "creditos": {}, "precoEconomico": "1459.01", "noPreco": {"DAS": "91.69"}, "porFora": {}, "totalNota": "1459.01", "lucro": "291.80", "compradorCredito": "21.37", "compradorCusto": "1437.64"},
      "2028": {"custoBruto": "1075.52", "custoLiquido": "1075.52", "creditos": {}, "precoEconomico": "1459.01", "noPreco": {"DAS": "91.69"}, "porFora": {}, "totalNota": "1459.01", "lucro": "291.80", "compradorCredito": "21.37", "compradorCusto": "1437.64"},
      "2029": {"custoBruto": "1069.49", "custoLiquido": "1069.49", "creditos": {}, "precoEconomico": "1457.09", "noPreco": {"DAS": "96.18"}, "porFora": {}, "totalNota": "1457.09", "lucro": "291.42", "compradorCredito": "25.96", "compradorCusto": "1431.13"},
      "2030": {"custoBruto": "1066.83", "custoLiquido": "1066.83", "creditos": {}, "precoEconomico": "1459.76", "noPreco": {"DAS": "100.98"}, "porFora": {}, "totalNota": "1459.76", "lucro": "291.95", "compradorCredito": "30.62", "compradorCusto": "1429.14"},
      "2031": {"custoBruto": "1064.16", "custoLiquido": "1064.16", "creditos": {}, "precoEconomico": "1462.44", "noPreco": {"DAS": "105.79"}, "porFora": {}, "totalNota": "1462.44", "lucro": "292.49", "compradorCredito": "35.31", "compradorCusto": "1427.13"},
      "2032": {"custoBruto": "1061.50", "custoLiquido": "1061.50", "creditos": {}, "precoEconomico": "1465.16", "noPreco": {"DAS": "110.63"}, "porFora": {}, "totalNota": "1465.16", "lucro": "293.03", "compradorCredito": "40.01", "compradorCusto": "1425.15"},
      "2033": {"custoBruto": "1045.50", "custoLiquido": "1045.50", "creditos": {}, "precoEconomico": "1481.93", "noPreco": {"DAS": "140.04"}, "porFora": {}, "totalNota": "1481.93", "lucro": "296.39", "compradorCredito": "68.62", "compradorCusto": "1413.31"},
    },
  },
  "das-dentro-margem-mono": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1388.60", "noPreco": {"DAS": "110.88"}, "porFora": {}, "totalNota": "1388.60", "lucro": "277.72", "compradorCredito": "43.96", "compradorCusto": "1344.64"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1388.60", "noPreco": {"DAS": "110.88"}, "porFora": {}, "totalNota": "1388.60", "lucro": "277.72", "compradorCredito": "43.96", "compradorCusto": "1344.64"},
      "2027": {"custoBruto": "1075.52", "custoLiquido": "1075.52", "creditos": {}, "precoEconomico": "1524.48", "noPreco": {"DAS": "144.06"}, "porFora": {}, "totalNota": "1524.48", "lucro": "304.90", "compradorCredito": "70.59", "compradorCusto": "1453.89"},
      "2028": {"custoBruto": "1075.52", "custoLiquido": "1075.52", "creditos": {}, "precoEconomico": "1524.48", "noPreco": {"DAS": "144.06"}, "porFora": {}, "totalNota": "1524.48", "lucro": "304.90", "compradorCredito": "70.59", "compradorCusto": "1453.89"},
      "2029": {"custoBruto": "1069.49", "custoLiquido": "1069.49", "creditos": {}, "precoEconomico": "1515.93", "noPreco": {"DAS": "143.26"}, "porFora": {}, "totalNota": "1515.93", "lucro": "303.18", "compradorCredito": "70.19", "compradorCusto": "1445.74"},
      "2030": {"custoBruto": "1066.83", "custoLiquido": "1066.83", "creditos": {}, "precoEconomico": "1512.16", "noPreco": {"DAS": "142.90"}, "porFora": {}, "totalNota": "1512.16", "lucro": "302.43", "compradorCredito": "70.02", "compradorCusto": "1442.14"},
      "2031": {"custoBruto": "1064.16", "custoLiquido": "1064.16", "creditos": {}, "precoEconomico": "1508.38", "noPreco": {"DAS": "142.54"}, "porFora": {}, "totalNota": "1508.38", "lucro": "301.68", "compradorCredito": "69.85", "compradorCusto": "1438.53"},
      "2032": {"custoBruto": "1061.50", "custoLiquido": "1061.50", "creditos": {}, "precoEconomico": "1504.61", "noPreco": {"DAS": "142.19"}, "porFora": {}, "totalNota": "1504.61", "lucro": "300.92", "compradorCredito": "69.67", "compradorCusto": "1434.94"},
      "2033": {"custoBruto": "1045.50", "custoLiquido": "1045.50", "creditos": {}, "precoEconomico": "1481.93", "noPreco": {"DAS": "140.04"}, "porFora": {}, "totalNota": "1481.93", "lucro": "296.39", "compradorCredito": "68.62", "compradorCusto": "1413.31"},
    },
  },
  "das-dentro-margem-II-f1": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1324.50", "noPreco": {"DAS": "59.60"}, "porFora": {}, "totalNota": "1324.50", "lucro": "264.90", "compradorCredito": "19.07", "compradorCusto": "1305.43"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1324.50", "noPreco": {"DAS": "59.60"}, "porFora": {}, "totalNota": "1324.50", "lucro": "264.90", "compradorCredito": "19.07", "compradorCusto": "1305.43"},
      "2027": {"custoBruto": "1075.52", "custoLiquido": "1075.52", "creditos": {}, "precoEconomico": "1415.16", "noPreco": {"DAS": "56.61"}, "porFora": {}, "totalNota": "1415.16", "lucro": "283.03", "compradorCredito": "28.02", "compradorCusto": "1387.14"},
      "2028": {"custoBruto": "1075.52", "custoLiquido": "1075.52", "creditos": {}, "precoEconomico": "1415.16", "noPreco": {"DAS": "56.61"}, "porFora": {}, "totalNota": "1415.16", "lucro": "283.03", "compradorCredito": "28.02", "compradorCusto": "1387.14"},
      "2029": {"custoBruto": "1069.49", "custoLiquido": "1069.49", "creditos": {}, "precoEconomico": "1407.22", "noPreco": {"DAS": "56.29"}, "porFora": {}, "totalNota": "1407.22", "lucro": "281.44", "compradorCredito": "27.86", "compradorCusto": "1379.36"},
      "2030": {"custoBruto": "1066.83", "custoLiquido": "1066.83", "creditos": {}, "precoEconomico": "1403.72", "noPreco": {"DAS": "56.15"}, "porFora": {}, "totalNota": "1403.72", "lucro": "280.74", "compradorCredito": "27.79", "compradorCusto": "1375.93"},
      "2031": {"custoBruto": "1064.16", "custoLiquido": "1064.16", "creditos": {}, "precoEconomico": "1400.21", "noPreco": {"DAS": "56.01"}, "porFora": {}, "totalNota": "1400.21", "lucro": "280.04", "compradorCredito": "27.72", "compradorCusto": "1372.49"},
      "2032": {"custoBruto": "1061.50", "custoLiquido": "1061.50", "creditos": {}, "precoEconomico": "1396.71", "noPreco": {"DAS": "55.87"}, "porFora": {}, "totalNota": "1396.71", "lucro": "279.34", "compradorCredito": "27.66", "compradorCusto": "1369.05"},
      "2033": {"custoBruto": "1045.50", "custoLiquido": "1045.50", "creditos": {}, "precoEconomico": "1375.66", "noPreco": {"DAS": "55.03"}, "porFora": {}, "totalNota": "1375.66", "lucro": "275.13", "compradorCredito": "27.24", "compradorCusto": "1348.42"},
    },
  },
  "das-dentro-margem-II-f6": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1994.30", "noPreco": {"DAS": "256.41", "ICMS": "339.03"}, "porFora": {}, "totalNota": "1994.30", "lucro": "398.86", "compradorCredito": "339.03", "compradorCusto": "1655.27"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1994.30", "noPreco": {"DAS": "256.41", "ICMS": "339.03"}, "porFora": {}, "totalNota": "1994.30", "lucro": "398.86", "compradorCredito": "339.03", "compradorCusto": "1655.27"},
      "2027": {"custoBruto": "1075.52", "custoLiquido": "1075.52", "creditos": {}, "precoEconomico": "2029.28", "noPreco": {"DAS": "202.93", "ICMS": "344.98"}, "porFora": {}, "totalNota": "2029.28", "lucro": "405.85", "compradorCredito": "414.79", "compradorCusto": "1614.49"},
      "2028": {"custoBruto": "1075.52", "custoLiquido": "1075.52", "creditos": {}, "precoEconomico": "2029.28", "noPreco": {"DAS": "202.93", "ICMS": "344.98"}, "porFora": {}, "totalNota": "2029.28", "lucro": "405.85", "compradorCredito": "414.79", "compradorCusto": "1614.49"},
      "2029": {"custoBruto": "1069.49", "custoLiquido": "1069.49", "creditos": {}, "precoEconomico": "1955.19", "noPreco": {"DAS": "195.52", "ICMS": "299.14"}, "porFora": {}, "totalNota": "1955.19", "lucro": "391.04", "compradorCredito": "366.40", "compradorCusto": "1588.79"},
      "2030": {"custoBruto": "1066.83", "custoLiquido": "1066.83", "creditos": {}, "precoEconomico": "1891.54", "noPreco": {"DAS": "189.15", "ICMS": "257.25"}, "porFora": {}, "totalNota": "1891.54", "lucro": "378.31", "compradorCredito": "322.32", "compradorCusto": "1569.22"},
      "2031": {"custoBruto": "1064.16", "custoLiquido": "1064.16", "creditos": {}, "precoEconomico": "1831.60", "noPreco": {"DAS": "183.16", "ICMS": "217.96"}, "porFora": {}, "totalNota": "1831.60", "lucro": "366.32", "compradorCredito": "280.97", "compradorCusto": "1550.63"},
      "2032": {"custoBruto": "1061.50", "custoLiquido": "1061.50", "creditos": {}, "precoEconomico": "1775.08", "noPreco": {"DAS": "177.51", "ICMS": "181.06"}, "porFora": {}, "totalNota": "1775.08", "lucro": "355.01", "compradorCredito": "242.12", "compradorCusto": "1532.96"},
      "2033": {"custoBruto": "1045.50", "custoLiquido": "1045.50", "creditos": {}, "precoEconomico": "1493.57", "noPreco": {"DAS": "149.36"}, "porFora": {}, "totalNota": "1493.57", "lucro": "298.71", "compradorCredito": "51.38", "compradorCusto": "1442.19"},
    },
  },
  "das-dentro-margem-III-teto": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1600.26", "noPreco": {"DAS": "280.20"}, "porFora": {}, "totalNota": "1600.26", "lucro": "320.06", "compradorCredito": "0.00", "compradorCusto": "1600.26"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1600.26", "noPreco": {"DAS": "280.20"}, "porFora": {}, "totalNota": "1600.26", "lucro": "320.06", "compradorCredito": "0.00", "compradorCusto": "1600.26"},
      "2027": {"custoBruto": "1075.52", "custoLiquido": "1075.52", "creditos": {}, "precoEconomico": "1721.11", "noPreco": {"DAS": "301.37"}, "porFora": {}, "totalNota": "1721.11", "lucro": "344.22", "compradorCredito": "50.51", "compradorCusto": "1670.60"},
      "2028": {"custoBruto": "1075.52", "custoLiquido": "1075.52", "creditos": {}, "precoEconomico": "1721.11", "noPreco": {"DAS": "301.37"}, "porFora": {}, "totalNota": "1721.11", "lucro": "344.22", "compradorCredito": "50.51", "compradorCusto": "1670.60"},
      "2029": {"custoBruto": "1069.49", "custoLiquido": "1069.49", "creditos": {}, "precoEconomico": "1711.46", "noPreco": {"DAS": "299.68"}, "porFora": {}, "totalNota": "1711.46", "lucro": "342.29", "compradorCredito": "60.41", "compradorCusto": "1651.05"},
      "2030": {"custoBruto": "1066.83", "custoLiquido": "1066.83", "creditos": {}, "precoEconomico": "1707.20", "noPreco": {"DAS": "298.93"}, "porFora": {}, "totalNota": "1707.20", "lucro": "341.44", "compradorCredito": "70.26", "compradorCusto": "1636.94"},
      "2031": {"custoBruto": "1064.16", "custoLiquido": "1064.16", "creditos": {}, "precoEconomico": "1702.93", "noPreco": {"DAS": "298.18"}, "porFora": {}, "totalNota": "1702.93", "lucro": "340.59", "compradorCredito": "79.94", "compradorCusto": "1622.99"},
      "2032": {"custoBruto": "1061.50", "custoLiquido": "1061.50", "creditos": {}, "precoEconomico": "1698.67", "noPreco": {"DAS": "297.44"}, "porFora": {}, "totalNota": "1698.67", "lucro": "339.73", "compradorCredito": "89.46", "compradorCusto": "1609.21"},
      "2033": {"custoBruto": "1045.50", "custoLiquido": "1045.50", "creditos": {}, "precoEconomico": "1673.07", "noPreco": {"DAS": "292.95"}, "porFora": {}, "totalNota": "1673.07", "lucro": "334.62", "compradorCredito": "143.84", "compradorCusto": "1529.23"},
    },
  },
  "das-dentro-margem-IV-teto": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1584.66", "noPreco": {"DAS": "267.73"}, "porFora": {}, "totalNota": "1584.66", "lucro": "316.93", "compradorCredito": "0.00", "compradorCusto": "1584.66"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1584.66", "noPreco": {"DAS": "267.73"}, "porFora": {}, "totalNota": "1584.66", "lucro": "316.93", "compradorCredito": "0.00", "compradorCusto": "1584.66"},
      "2027": {"custoBruto": "1075.52", "custoLiquido": "1075.52", "creditos": {}, "precoEconomico": "1704.33", "noPreco": {"DAS": "287.95"}, "porFora": {}, "totalNota": "1704.33", "lucro": "340.86", "compradorCredito": "74.34", "compradorCusto": "1629.99"},
      "2028": {"custoBruto": "1075.52", "custoLiquido": "1075.52", "creditos": {}, "precoEconomico": "1704.33", "noPreco": {"DAS": "287.95"}, "porFora": {}, "totalNota": "1704.33", "lucro": "340.86", "compradorCredito": "74.34", "compradorCusto": "1629.99"},
      "2029": {"custoBruto": "1069.49", "custoLiquido": "1069.49", "creditos": {}, "precoEconomico": "1694.78", "noPreco": {"DAS": "286.33"}, "porFora": {}, "totalNota": "1694.78", "lucro": "338.96", "compradorCredito": "85.34", "compradorCusto": "1609.44"},
      "2030": {"custoBruto": "1066.83", "custoLiquido": "1066.83", "creditos": {}, "precoEconomico": "1690.56", "noPreco": {"DAS": "285.62"}, "porFora": {}, "totalNota": "1690.56", "lucro": "338.11", "compradorCredito": "96.18", "compradorCusto": "1594.38"},
      "2031": {"custoBruto": "1064.16", "custoLiquido": "1064.16", "creditos": {}, "precoEconomico": "1686.33", "noPreco": {"DAS": "284.91"}, "porFora": {}, "totalNota": "1686.33", "lucro": "337.26", "compradorCredito": "106.67", "compradorCusto": "1579.66"},
      "2032": {"custoBruto": "1061.50", "custoLiquido": "1061.50", "creditos": {}, "precoEconomico": "1682.12", "noPreco": {"DAS": "284.19"}, "porFora": {}, "totalNota": "1682.12", "lucro": "336.43", "compradorCredito": "116.87", "compradorCusto": "1565.25"},
      "2033": {"custoBruto": "1045.50", "custoLiquido": "1045.50", "creditos": {}, "precoEconomico": "1656.76", "noPreco": {"DAS": "279.91"}, "porFora": {}, "totalNota": "1656.76", "lucro": "331.35", "compradorCredito": "173.54", "compradorCusto": "1483.22"},
    },
  },
  "das-dentro-total-normal": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "945.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "8055.00", "compradorCredito": "316.58", "compradorCusto": "9683.42"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "945.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "8055.00", "compradorCredito": "316.58", "compradorCusto": "9683.42"},
      "2027": {"custoBruto": "1075.52", "custoLiquido": "1075.52", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "945.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "7979.48", "compradorCredito": "463.06", "compradorCusto": "9536.94"},
      "2028": {"custoBruto": "1075.52", "custoLiquido": "1075.52", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "945.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "7979.48", "compradorCredito": "463.06", "compradorCusto": "9536.94"},
      "2029": {"custoBruto": "1069.49", "custoLiquido": "1069.49", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "945.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "7985.51", "compradorCredito": "463.05", "compradorCusto": "9536.95"},
      "2030": {"custoBruto": "1066.83", "custoLiquido": "1066.83", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "945.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "7988.17", "compradorCredito": "463.05", "compradorCusto": "9536.95"},
      "2031": {"custoBruto": "1064.16", "custoLiquido": "1064.16", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "945.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "7990.84", "compradorCredito": "463.05", "compradorCusto": "9536.95"},
      "2032": {"custoBruto": "1061.50", "custoLiquido": "1061.50", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "945.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "7993.50", "compradorCredito": "463.06", "compradorCusto": "9536.94"},
      "2033": {"custoBruto": "1045.50", "custoLiquido": "1045.50", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "945.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "8009.50", "compradorCredito": "463.05", "compradorCusto": "9536.95"},
    },
  },
  "das-dentro-total-st": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "628.43"}, "porFora": {}, "totalNota": "10000.00", "lucro": "8371.57", "compradorCredito": "0.00", "compradorCusto": "10000.00"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "628.43"}, "porFora": {}, "totalNota": "10000.00", "lucro": "8371.57", "compradorCredito": "0.00", "compradorCusto": "10000.00"},
      "2027": {"custoBruto": "1075.52", "custoLiquido": "1075.52", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "628.43"}, "porFora": {}, "totalNota": "10000.00", "lucro": "8296.05", "compradorCredito": "146.48", "compradorCusto": "9853.52"},
      "2028": {"custoBruto": "1075.52", "custoLiquido": "1075.52", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "628.43"}, "porFora": {}, "totalNota": "10000.00", "lucro": "8296.05", "compradorCredito": "146.48", "compradorCusto": "9853.52"},
      "2029": {"custoBruto": "1069.49", "custoLiquido": "1069.49", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "660.08"}, "porFora": {}, "totalNota": "10000.00", "lucro": "8270.43", "compradorCredito": "178.13", "compradorCusto": "9821.87"},
      "2030": {"custoBruto": "1066.83", "custoLiquido": "1066.83", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "691.74"}, "porFora": {}, "totalNota": "10000.00", "lucro": "8241.43", "compradorCredito": "209.79", "compradorCusto": "9790.21"},
      "2031": {"custoBruto": "1064.16", "custoLiquido": "1064.16", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "723.40"}, "porFora": {}, "totalNota": "10000.00", "lucro": "8212.44", "compradorCredito": "241.45", "compradorCusto": "9758.55"},
      "2032": {"custoBruto": "1061.50", "custoLiquido": "1061.50", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "755.06"}, "porFora": {}, "totalNota": "10000.00", "lucro": "8183.44", "compradorCredito": "273.11", "compradorCusto": "9726.89"},
      "2033": {"custoBruto": "1045.50", "custoLiquido": "1045.50", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "945.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "8009.50", "compradorCredito": "463.05", "compradorCusto": "9536.95"},
    },
  },
  "das-dentro-total-mono": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "798.53"}, "porFora": {}, "totalNota": "10000.00", "lucro": "8201.47", "compradorCredito": "316.58", "compradorCusto": "9683.42"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "798.53"}, "porFora": {}, "totalNota": "10000.00", "lucro": "8201.47", "compradorCredito": "316.58", "compradorCusto": "9683.42"},
      "2027": {"custoBruto": "1075.52", "custoLiquido": "1075.52", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "945.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "7979.48", "compradorCredito": "463.06", "compradorCusto": "9536.94"},
      "2028": {"custoBruto": "1075.52", "custoLiquido": "1075.52", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "945.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "7979.48", "compradorCredito": "463.06", "compradorCusto": "9536.94"},
      "2029": {"custoBruto": "1069.49", "custoLiquido": "1069.49", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "945.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "7985.51", "compradorCredito": "463.05", "compradorCusto": "9536.95"},
      "2030": {"custoBruto": "1066.83", "custoLiquido": "1066.83", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "945.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "7988.17", "compradorCredito": "463.05", "compradorCusto": "9536.95"},
      "2031": {"custoBruto": "1064.16", "custoLiquido": "1064.16", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "945.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "7990.84", "compradorCredito": "463.05", "compradorCusto": "9536.95"},
      "2032": {"custoBruto": "1061.50", "custoLiquido": "1061.50", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "945.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "7993.50", "compradorCredito": "463.06", "compradorCusto": "9536.94"},
      "2033": {"custoBruto": "1045.50", "custoLiquido": "1045.50", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "945.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "8009.50", "compradorCredito": "463.05", "compradorCusto": "9536.95"},
    },
  },
  "das-dentro-total-II-f1": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "450.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "8550.00", "compradorCredito": "144.00", "compradorCusto": "9856.00"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "450.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "8550.00", "compradorCredito": "144.00", "compradorCusto": "9856.00"},
      "2027": {"custoBruto": "1075.52", "custoLiquido": "1075.52", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "400.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "8524.48", "compradorCredito": "198.00", "compradorCusto": "9802.00"},
      "2028": {"custoBruto": "1075.52", "custoLiquido": "1075.52", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "400.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "8524.48", "compradorCredito": "198.00", "compradorCusto": "9802.00"},
      "2029": {"custoBruto": "1069.49", "custoLiquido": "1069.49", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "400.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "8530.51", "compradorCredito": "198.00", "compradorCusto": "9802.00"},
      "2030": {"custoBruto": "1066.83", "custoLiquido": "1066.83", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "400.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "8533.17", "compradorCredito": "198.00", "compradorCusto": "9802.00"},
      "2031": {"custoBruto": "1064.16", "custoLiquido": "1064.16", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "400.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "8535.84", "compradorCredito": "198.00", "compradorCusto": "9802.00"},
      "2032": {"custoBruto": "1061.50", "custoLiquido": "1061.50", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "400.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "8538.50", "compradorCredito": "198.00", "compradorCusto": "9802.00"},
      "2033": {"custoBruto": "1045.50", "custoLiquido": "1045.50", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "400.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "8554.50", "compradorCredito": "198.00", "compradorCusto": "9802.00"},
    },
  },
  "das-dentro-total-II-f6": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "1285.71", "ICMS": "1700.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "6014.29", "compradorCredito": "1700.00", "compradorCusto": "8300.00"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "1285.71", "ICMS": "1700.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "6014.29", "compradorCredito": "1700.00", "compradorCusto": "8300.00"},
      "2027": {"custoBruto": "1075.52", "custoLiquido": "1075.52", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "1000.00", "ICMS": "1700.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "6224.48", "compradorCredito": "2044.00", "compradorCusto": "7956.00"},
      "2028": {"custoBruto": "1075.52", "custoLiquido": "1075.52", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "1000.00", "ICMS": "1700.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "6224.48", "compradorCredito": "2044.00", "compradorCusto": "7956.00"},
      "2029": {"custoBruto": "1069.49", "custoLiquido": "1069.49", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "1000.00", "ICMS": "1530.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "6400.51", "compradorCredito": "1874.00", "compradorCusto": "8126.00"},
      "2030": {"custoBruto": "1066.83", "custoLiquido": "1066.83", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "1000.00", "ICMS": "1360.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "6573.17", "compradorCredito": "1704.00", "compradorCusto": "8296.00"},
      "2031": {"custoBruto": "1064.16", "custoLiquido": "1064.16", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "1000.00", "ICMS": "1190.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "6745.84", "compradorCredito": "1534.00", "compradorCusto": "8466.00"},
      "2032": {"custoBruto": "1061.50", "custoLiquido": "1061.50", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "1000.00", "ICMS": "1020.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "6918.50", "compradorCredito": "1364.00", "compradorCusto": "8636.00"},
      "2033": {"custoBruto": "1045.50", "custoLiquido": "1045.50", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "1000.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "7954.50", "compradorCredito": "344.00", "compradorCusto": "9656.00"},
    },
  },
  "das-dentro-total-III-teto": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "1751.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "7249.00", "compradorCredito": "0.00", "compradorCusto": "10000.00"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "1751.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "7249.00", "compradorCredito": "0.00", "compradorCusto": "10000.00"},
      "2027": {"custoBruto": "1075.52", "custoLiquido": "1075.52", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "1751.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "7173.48", "compradorCredito": "293.48", "compradorCusto": "9706.52"},
      "2028": {"custoBruto": "1075.52", "custoLiquido": "1075.52", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "1751.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "7173.48", "compradorCredito": "293.48", "compradorCusto": "9706.52"},
      "2029": {"custoBruto": "1069.49", "custoLiquido": "1069.49", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "1751.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "7179.51", "compradorCredito": "352.96", "compradorCusto": "9647.04"},
      "2030": {"custoBruto": "1066.83", "custoLiquido": "1066.83", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "1751.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "7182.17", "compradorCredito": "411.58", "compradorCusto": "9588.42"},
      "2031": {"custoBruto": "1064.16", "custoLiquido": "1064.16", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "1751.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "7184.84", "compradorCredito": "469.44", "compradorCusto": "9530.56"},
      "2032": {"custoBruto": "1061.50", "custoLiquido": "1061.50", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "1751.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "7187.50", "compradorCredito": "526.65", "compradorCusto": "9473.35"},
      "2033": {"custoBruto": "1045.50", "custoLiquido": "1045.50", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "1751.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "7203.50", "compradorCredito": "859.74", "compradorCusto": "9140.26"},
    },
  },
  "das-dentro-total-IV-teto": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "1689.50"}, "porFora": {}, "totalNota": "10000.00", "lucro": "7310.50", "compradorCredito": "0.00", "compradorCusto": "10000.00"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "1689.50"}, "porFora": {}, "totalNota": "10000.00", "lucro": "7310.50", "compradorCredito": "0.00", "compradorCusto": "10000.00"},
      "2027": {"custoBruto": "1075.52", "custoLiquido": "1075.52", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "1689.50"}, "porFora": {}, "totalNota": "10000.00", "lucro": "7234.98", "compradorCredito": "436.19", "compradorCusto": "9563.81"},
      "2028": {"custoBruto": "1075.52", "custoLiquido": "1075.52", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "1689.50"}, "porFora": {}, "totalNota": "10000.00", "lucro": "7234.98", "compradorCredito": "436.19", "compradorCusto": "9563.81"},
      "2029": {"custoBruto": "1069.49", "custoLiquido": "1069.49", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "1689.50"}, "porFora": {}, "totalNota": "10000.00", "lucro": "7241.01", "compradorCredito": "503.55", "compradorCusto": "9496.45"},
      "2030": {"custoBruto": "1066.83", "custoLiquido": "1066.83", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "1689.50"}, "porFora": {}, "totalNota": "10000.00", "lucro": "7243.67", "compradorCredito": "568.90", "compradorCusto": "9431.10"},
      "2031": {"custoBruto": "1064.16", "custoLiquido": "1064.16", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "1689.50"}, "porFora": {}, "totalNota": "10000.00", "lucro": "7246.34", "compradorCredito": "632.54", "compradorCusto": "9367.46"},
      "2032": {"custoBruto": "1061.50", "custoLiquido": "1061.50", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "1689.50"}, "porFora": {}, "totalNota": "10000.00", "lucro": "7249.00", "compradorCredito": "694.75", "compradorCusto": "9305.25"},
      "2033": {"custoBruto": "1045.50", "custoLiquido": "1045.50", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "1689.50"}, "porFora": {}, "totalNota": "10000.00", "lucro": "7265.00", "compradorCredito": "1047.49", "compradorCusto": "8952.51"},
    },
  },
  "das-fora-margem-normal": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1417.43", "noPreco": {"DAS": "133.95"}, "porFora": {}, "totalNota": "1417.43", "lucro": "283.48", "compradorCredito": "44.87", "compradorCusto": "1372.56"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1417.43", "noPreco": {"DAS": "133.95"}, "porFora": {}, "totalNota": "1417.43", "lucro": "283.48", "compradorCredito": "44.87", "compradorCusto": "1372.56"},
      "2027": {"custoBruto": "1075.52", "custoLiquido": "1000.00", "creditos": {"IBSCBS": "75.52"}, "precoEconomico": "1388.60", "noPreco": {"DAS": "110.88"}, "porFora": {"IBS": "1.39", "CBS": "126.50"}, "totalNota": "1516.49", "lucro": "277.72", "compradorCredito": "171.85", "compradorCusto": "1344.64"},
      "2028": {"custoBruto": "1075.52", "custoLiquido": "1000.00", "creditos": {"IBSCBS": "75.52"}, "precoEconomico": "1388.60", "noPreco": {"DAS": "110.88"}, "porFora": {"IBS": "1.39", "CBS": "126.50"}, "totalNota": "1516.49", "lucro": "277.72", "compradorCredito": "171.85", "compradorCusto": "1344.64"},
      "2029": {"custoBruto": "1069.49", "custoLiquido": "982.00", "creditos": {"IBSCBS": "87.49"}, "precoEconomico": "1357.64", "noPreco": {"DAS": "104.11"}, "porFora": {"IBS": "25.39", "CBS": "119.47"}, "totalNota": "1502.50", "lucro": "271.53", "compradorCredito": "183.54", "compradorCusto": "1318.96"},
      "2030": {"custoBruto": "1066.83", "custoLiquido": "964.00", "creditos": {"IBSCBS": "102.83"}, "precoEconomico": "1326.95", "noPreco": {"DAS": "97.56"}, "porFora": {"IBS": "49.63", "CBS": "116.77"}, "totalNota": "1493.35", "lucro": "265.39", "compradorCredito": "200.01", "compradorCusto": "1293.34"},
      "2031": {"custoBruto": "1064.16", "custoLiquido": "946.00", "creditos": {"IBSCBS": "118.16"}, "precoEconomico": "1296.52", "noPreco": {"DAS": "91.22"}, "porFora": {"IBS": "72.73", "CBS": "114.09"}, "totalNota": "1483.34", "lucro": "259.30", "compradorCredito": "215.55", "compradorCusto": "1267.79"},
      "2032": {"custoBruto": "1061.50", "custoLiquido": "928.00", "creditos": {"IBSCBS": "133.50"}, "precoEconomico": "1266.36", "noPreco": {"DAS": "85.09"}, "porFora": {"IBS": "94.72", "CBS": "111.44"}, "totalNota": "1472.52", "lucro": "253.27", "compradorCredito": "230.21", "compradorCusto": "1242.31"},
      "2033": {"custoBruto": "1045.50", "custoLiquido": "820.00", "creditos": {"IBSCBS": "225.50"}, "precoEconomico": "1090.71", "noPreco": {"DAS": "52.57"}, "porFora": {"IBS": "203.96", "CBS": "95.98"}, "totalNota": "1390.65", "lucro": "218.14", "compradorCredito": "299.94", "compradorCusto": "1090.71"},
    },
  },
  "das-fora-margem-st": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1356.56", "noPreco": {"DAS": "85.25"}, "porFora": {}, "totalNota": "1356.56", "lucro": "271.31", "compradorCredito": "0.00", "compradorCusto": "1356.56"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1356.56", "noPreco": {"DAS": "85.25"}, "porFora": {}, "totalNota": "1356.56", "lucro": "271.31", "compradorCredito": "0.00", "compradorCusto": "1356.56"},
      "2027": {"custoBruto": "1075.52", "custoLiquido": "1000.00", "creditos": {"IBSCBS": "75.52"}, "precoEconomico": "1330.13", "noPreco": {"DAS": "64.11"}, "porFora": {"IBS": "1.33", "CBS": "121.18"}, "totalNota": "1452.64", "lucro": "266.02", "compradorCredito": "122.51", "compradorCusto": "1330.13"},
      "2028": {"custoBruto": "1075.52", "custoLiquido": "1000.00", "creditos": {"IBSCBS": "75.52"}, "precoEconomico": "1330.13", "noPreco": {"DAS": "64.11"}, "porFora": {"IBS": "1.33", "CBS": "121.18"}, "totalNota": "1452.64", "lucro": "266.02", "compradorCredito": "122.51", "compradorCusto": "1330.13"},
      "2029": {"custoBruto": "1069.49", "custoLiquido": "982.00", "creditos": {"IBSCBS": "87.49"}, "precoEconomico": "1306.19", "noPreco": {"DAS": "62.95"}, "porFora": {"IBS": "24.43", "CBS": "114.94"}, "totalNota": "1445.56", "lucro": "261.24", "compradorCredito": "139.37", "compradorCusto": "1306.19"},
      "2030": {"custoBruto": "1066.83", "custoLiquido": "964.00", "creditos": {"IBSCBS": "102.83"}, "precoEconomico": "1282.25", "noPreco": {"DAS": "61.80"}, "porFora": {"IBS": "47.96", "CBS": "112.84"}, "totalNota": "1443.05", "lucro": "256.45", "compradorCredito": "160.80", "compradorCusto": "1282.25"},
      "2031": {"custoBruto": "1064.16", "custoLiquido": "946.00", "creditos": {"IBSCBS": "118.16"}, "precoEconomico": "1258.31", "noPreco": {"DAS": "60.64"}, "porFora": {"IBS": "70.59", "CBS": "110.73"}, "totalNota": "1439.63", "lucro": "251.67", "compradorCredito": "181.32", "compradorCusto": "1258.31"},
      "2032": {"custoBruto": "1061.50", "custoLiquido": "928.00", "creditos": {"IBSCBS": "133.50"}, "precoEconomico": "1234.36", "noPreco": {"DAS": "59.49"}, "porFora": {"IBS": "92.33", "CBS": "108.62"}, "totalNota": "1435.31", "lucro": "246.87", "compradorCredito": "200.95", "compradorCusto": "1234.36"},
      "2033": {"custoBruto": "1045.50", "custoLiquido": "820.00", "creditos": {"IBSCBS": "225.50"}, "precoEconomico": "1090.71", "noPreco": {"DAS": "52.57"}, "porFora": {"IBS": "203.96", "CBS": "95.98"}, "totalNota": "1390.65", "lucro": "218.14", "compradorCredito": "299.94", "compradorCusto": "1090.71"},
    },
  },
  "das-fora-margem-mono": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1388.60", "noPreco": {"DAS": "110.88"}, "porFora": {}, "totalNota": "1388.60", "lucro": "277.72", "compradorCredito": "43.96", "compradorCusto": "1344.64"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1388.60", "noPreco": {"DAS": "110.88"}, "porFora": {}, "totalNota": "1388.60", "lucro": "277.72", "compradorCredito": "43.96", "compradorCusto": "1344.64"},
      "2027": {"custoBruto": "1075.52", "custoLiquido": "1000.00", "creditos": {"IBSCBS": "75.52"}, "precoEconomico": "1388.60", "noPreco": {"DAS": "110.88"}, "porFora": {"IBS": "1.39", "CBS": "126.50"}, "totalNota": "1516.49", "lucro": "277.72", "compradorCredito": "171.85", "compradorCusto": "1344.64"},
      "2028": {"custoBruto": "1075.52", "custoLiquido": "1000.00", "creditos": {"IBSCBS": "75.52"}, "precoEconomico": "1388.60", "noPreco": {"DAS": "110.88"}, "porFora": {"IBS": "1.39", "CBS": "126.50"}, "totalNota": "1516.49", "lucro": "277.72", "compradorCredito": "171.85", "compradorCusto": "1344.64"},
      "2029": {"custoBruto": "1069.49", "custoLiquido": "982.00", "creditos": {"IBSCBS": "87.49"}, "precoEconomico": "1357.64", "noPreco": {"DAS": "104.11"}, "porFora": {"IBS": "25.39", "CBS": "119.47"}, "totalNota": "1502.50", "lucro": "271.53", "compradorCredito": "183.54", "compradorCusto": "1318.96"},
      "2030": {"custoBruto": "1066.83", "custoLiquido": "964.00", "creditos": {"IBSCBS": "102.83"}, "precoEconomico": "1326.95", "noPreco": {"DAS": "97.56"}, "porFora": {"IBS": "49.63", "CBS": "116.77"}, "totalNota": "1493.35", "lucro": "265.39", "compradorCredito": "200.01", "compradorCusto": "1293.34"},
      "2031": {"custoBruto": "1064.16", "custoLiquido": "946.00", "creditos": {"IBSCBS": "118.16"}, "precoEconomico": "1296.52", "noPreco": {"DAS": "91.22"}, "porFora": {"IBS": "72.73", "CBS": "114.09"}, "totalNota": "1483.34", "lucro": "259.30", "compradorCredito": "215.55", "compradorCusto": "1267.79"},
      "2032": {"custoBruto": "1061.50", "custoLiquido": "928.00", "creditos": {"IBSCBS": "133.50"}, "precoEconomico": "1266.36", "noPreco": {"DAS": "85.09"}, "porFora": {"IBS": "94.72", "CBS": "111.44"}, "totalNota": "1472.52", "lucro": "253.27", "compradorCredito": "230.21", "compradorCusto": "1242.31"},
      "2033": {"custoBruto": "1045.50", "custoLiquido": "820.00", "creditos": {"IBSCBS": "225.50"}, "precoEconomico": "1090.71", "noPreco": {"DAS": "52.57"}, "porFora": {"IBS": "203.96", "CBS": "95.98"}, "totalNota": "1390.65", "lucro": "218.14", "compradorCredito": "299.94", "compradorCusto": "1090.71"},
    },
  },
  "das-fora-margem-II-f1": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1324.50", "noPreco": {"DAS": "59.60"}, "porFora": {}, "totalNota": "1324.50", "lucro": "264.90", "compradorCredito": "19.07", "compradorCusto": "1305.43"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1324.50", "noPreco": {"DAS": "59.60"}, "porFora": {}, "totalNota": "1324.50", "lucro": "264.90", "compradorCredito": "19.07", "compradorCusto": "1305.43"},
      "2027": {"custoBruto": "1075.52", "custoLiquido": "1000.00", "creditos": {"IBSCBS": "75.52"}, "precoEconomico": "1305.14", "noPreco": {"DAS": "44.11"}, "porFora": {"IBS": "1.31", "CBS": "118.90"}, "totalNota": "1425.35", "lucro": "261.03", "compradorCredito": "137.96", "compradorCusto": "1287.39"},
      "2028": {"custoBruto": "1075.52", "custoLiquido": "1000.00", "creditos": {"IBSCBS": "75.52"}, "precoEconomico": "1305.14", "noPreco": {"DAS": "44.11"}, "porFora": {"IBS": "1.31", "CBS": "118.90"}, "totalNota": "1425.35", "lucro": "261.03", "compradorCredito": "137.96", "compradorCusto": "1287.39"},
      "2029": {"custoBruto": "1069.49", "custoLiquido": "982.00", "creditos": {"IBSCBS": "87.49"}, "precoEconomico": "1279.38", "noPreco": {"DAS": "41.50"}, "porFora": {"IBS": "23.92", "CBS": "112.59"}, "totalNota": "1415.89", "lucro": "255.88", "compradorCredito": "152.17", "compradorCusto": "1263.72"},
      "2030": {"custoBruto": "1066.83", "custoLiquido": "964.00", "creditos": {"IBSCBS": "102.83"}, "precoEconomico": "1253.71", "noPreco": {"DAS": "38.97"}, "porFora": {"IBS": "46.89", "CBS": "110.33"}, "totalNota": "1410.93", "lucro": "250.74", "compradorCredito": "170.86", "compradorCusto": "1240.07"},
      "2031": {"custoBruto": "1064.16", "custoLiquido": "946.00", "creditos": {"IBSCBS": "118.16"}, "precoEconomico": "1228.12", "noPreco": {"DAS": "36.50"}, "porFora": {"IBS": "68.90", "CBS": "108.07"}, "totalNota": "1405.09", "lucro": "245.62", "compradorCredito": "188.66", "compradorCusto": "1216.43"},
      "2032": {"custoBruto": "1061.50", "custoLiquido": "928.00", "creditos": {"IBSCBS": "133.50"}, "precoEconomico": "1202.63", "noPreco": {"DAS": "34.11"}, "porFora": {"IBS": "89.96", "CBS": "105.83"}, "totalNota": "1398.42", "lucro": "240.52", "compradorCredito": "205.60", "compradorCusto": "1192.82"},
      "2033": {"custoBruto": "1045.50", "custoLiquido": "820.00", "creditos": {"IBSCBS": "225.50"}, "precoEconomico": "1051.55", "noPreco": {"DAS": "21.24"}, "porFora": {"IBS": "196.64", "CBS": "92.54"}, "totalNota": "1340.73", "lucro": "210.31", "compradorCredito": "289.18", "compradorCusto": "1051.55"},
    },
  },
  "das-fora-margem-II-f6": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1994.30", "noPreco": {"DAS": "256.41", "ICMS": "339.03"}, "porFora": {}, "totalNota": "1994.30", "lucro": "398.86", "compradorCredito": "339.03", "compradorCusto": "1655.27"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1994.30", "noPreco": {"DAS": "256.41", "ICMS": "339.03"}, "porFora": {}, "totalNota": "1994.30", "lucro": "398.86", "compradorCredito": "339.03", "compradorCusto": "1655.27"},
      "2027": {"custoBruto": "1075.52", "custoLiquido": "1000.00", "creditos": {"IBSCBS": "75.52"}, "precoEconomico": "1771.79", "noPreco": {"DAS": "116.23", "ICMS": "301.20"}, "porFora": {"IBS": "1.47", "CBS": "133.97"}, "totalNota": "1907.23", "lucro": "354.36", "compradorCredito": "436.64", "compradorCusto": "1470.59"},
      "2028": {"custoBruto": "1075.52", "custoLiquido": "1000.00", "creditos": {"IBSCBS": "75.52"}, "precoEconomico": "1771.79", "noPreco": {"DAS": "116.23", "ICMS": "301.20"}, "porFora": {"IBS": "1.47", "CBS": "133.97"}, "totalNota": "1907.23", "lucro": "354.36", "compradorCredito": "436.64", "compradorCusto": "1470.59"},
      "2029": {"custoBruto": "1069.49", "custoLiquido": "982.00", "creditos": {"IBSCBS": "87.49"}, "precoEconomico": "1689.03", "noPreco": {"DAS": "110.80", "ICMS": "258.42"}, "porFora": {"IBS": "26.75", "CBS": "125.89"}, "totalNota": "1841.67", "lucro": "337.81", "compradorCredito": "411.06", "compradorCusto": "1430.61"},
      "2030": {"custoBruto": "1066.83", "custoLiquido": "964.00", "creditos": {"IBSCBS": "102.83"}, "precoEconomico": "1610.96", "noPreco": {"DAS": "105.68", "ICMS": "219.09"}, "porFora": {"IBS": "52.06", "CBS": "122.48"}, "totalNota": "1785.50", "lucro": "322.19", "compradorCredito": "393.63", "compradorCusto": "1391.87"},
      "2031": {"custoBruto": "1064.16", "custoLiquido": "946.00", "creditos": {"IBSCBS": "118.16"}, "precoEconomico": "1537.21", "noPreco": {"DAS": "100.84", "ICMS": "182.93"}, "porFora": {"IBS": "75.98", "CBS": "119.18"}, "totalNota": "1732.37", "lucro": "307.44", "compradorCredito": "378.09", "compradorCusto": "1354.28"},
      "2032": {"custoBruto": "1061.50", "custoLiquido": "928.00", "creditos": {"IBSCBS": "133.50"}, "precoEconomico": "1467.43", "noPreco": {"DAS": "96.26", "ICMS": "149.68"}, "porFora": {"IBS": "98.57", "CBS": "115.96"}, "totalNota": "1681.96", "lucro": "293.49", "compradorCredito": "364.21", "compradorCusto": "1317.75"},
      "2033": {"custoBruto": "1045.50", "custoLiquido": "820.00", "creditos": {"IBSCBS": "225.50"}, "precoEconomico": "1116.56", "noPreco": {"DAS": "73.25"}, "porFora": {"IBS": "208.80", "CBS": "98.26"}, "totalNota": "1423.62", "lucro": "223.31", "compradorCredito": "307.06", "compradorCusto": "1116.56"},
    },
  },
  "das-fora-margem-III-teto": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1600.26", "noPreco": {"DAS": "280.20"}, "porFora": {}, "totalNota": "1600.26", "lucro": "320.06", "compradorCredito": "0.00", "compradorCusto": "1600.26"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1600.26", "noPreco": {"DAS": "280.20"}, "porFora": {}, "totalNota": "1600.26", "lucro": "320.06", "compradorCredito": "0.00", "compradorCusto": "1600.26"},
      "2027": {"custoBruto": "1075.52", "custoLiquido": "1000.00", "creditos": {"IBSCBS": "75.52"}, "precoEconomico": "1528.47", "noPreco": {"DAS": "222.78"}, "porFora": {"IBS": "1.53", "CBS": "139.24"}, "totalNota": "1669.24", "lucro": "305.69", "compradorCredito": "140.77", "compradorCusto": "1528.47"},
      "2028": {"custoBruto": "1075.52", "custoLiquido": "1000.00", "creditos": {"IBSCBS": "75.52"}, "precoEconomico": "1528.47", "noPreco": {"DAS": "222.78"}, "porFora": {"IBS": "1.53", "CBS": "139.24"}, "totalNota": "1669.24", "lucro": "305.69", "compradorCredito": "140.77", "compradorCusto": "1528.47"},
      "2029": {"custoBruto": "1069.49", "custoLiquido": "982.00", "creditos": {"IBSCBS": "87.49"}, "precoEconomico": "1487.44", "noPreco": {"DAS": "207.95"}, "porFora": {"IBS": "27.82", "CBS": "130.89"}, "totalNota": "1646.15", "lucro": "297.49", "compradorCredito": "158.71", "compradorCusto": "1487.44"},
      "2030": {"custoBruto": "1066.83", "custoLiquido": "964.00", "creditos": {"IBSCBS": "102.83"}, "precoEconomico": "1447.32", "noPreco": {"DAS": "193.86"}, "porFora": {"IBS": "54.13", "CBS": "127.36"}, "totalNota": "1628.81", "lucro": "289.46", "compradorCredito": "181.49", "compradorCusto": "1447.32"},
      "2031": {"custoBruto": "1064.16", "custoLiquido": "946.00", "creditos": {"IBSCBS": "118.16"}, "precoEconomico": "1408.06", "noPreco": {"DAS": "180.45"}, "porFora": {"IBS": "78.99", "CBS": "123.91"}, "totalNota": "1610.96", "lucro": "281.61", "compradorCredito": "202.90", "compradorCusto": "1408.06"},
      "2032": {"custoBruto": "1061.50", "custoLiquido": "928.00", "creditos": {"IBSCBS": "133.50"}, "precoEconomico": "1369.61", "noPreco": {"DAS": "167.69"}, "porFora": {"IBS": "102.45", "CBS": "120.53"}, "totalNota": "1592.59", "lucro": "273.92", "compradorCredito": "222.98", "compradorCusto": "1369.61"},
      "2033": {"custoBruto": "1045.50", "custoLiquido": "820.00", "creditos": {"IBSCBS": "225.50"}, "precoEconomico": "1153.51", "noPreco": {"DAS": "102.81"}, "porFora": {"IBS": "215.71", "CBS": "101.51"}, "totalNota": "1470.73", "lucro": "230.70", "compradorCredito": "317.22", "compradorCusto": "1153.51"},
    },
  },
  "das-fora-margem-IV-teto": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1584.66", "noPreco": {"DAS": "267.73"}, "porFora": {}, "totalNota": "1584.66", "lucro": "316.93", "compradorCredito": "0.00", "compradorCusto": "1584.66"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "1584.66", "noPreco": {"DAS": "267.73"}, "porFora": {}, "totalNota": "1584.66", "lucro": "316.93", "compradorCredito": "0.00", "compradorCusto": "1584.66"},
      "2027": {"custoBruto": "1075.52", "custoLiquido": "1000.00", "creditos": {"IBSCBS": "75.52"}, "precoEconomico": "1482.21", "noPreco": {"DAS": "185.77"}, "porFora": {"IBS": "1.48", "CBS": "135.03"}, "totalNota": "1618.72", "lucro": "296.44", "compradorCredito": "136.51", "compradorCusto": "1482.21"},
      "2028": {"custoBruto": "1075.52", "custoLiquido": "1000.00", "creditos": {"IBSCBS": "75.52"}, "precoEconomico": "1482.21", "noPreco": {"DAS": "185.77"}, "porFora": {"IBS": "1.48", "CBS": "135.03"}, "totalNota": "1618.72", "lucro": "296.44", "compradorCredito": "136.51", "compradorCusto": "1482.21"},
      "2029": {"custoBruto": "1069.49", "custoLiquido": "982.00", "creditos": {"IBSCBS": "87.49"}, "precoEconomico": "1441.14", "noPreco": {"DAS": "170.91"}, "porFora": {"IBS": "26.95", "CBS": "126.82"}, "totalNota": "1594.91", "lucro": "288.23", "compradorCredito": "153.77", "compradorCusto": "1441.14"},
      "2030": {"custoBruto": "1066.83", "custoLiquido": "964.00", "creditos": {"IBSCBS": "102.83"}, "precoEconomico": "1401.29", "noPreco": {"DAS": "157.03"}, "porFora": {"IBS": "52.41", "CBS": "123.31"}, "totalNota": "1577.01", "lucro": "280.26", "compradorCredito": "175.72", "compradorCusto": "1401.29"},
      "2031": {"custoBruto": "1064.16", "custoLiquido": "946.00", "creditos": {"IBSCBS": "118.16"}, "precoEconomico": "1362.52", "noPreco": {"DAS": "144.01"}, "porFora": {"IBS": "76.44", "CBS": "119.90"}, "totalNota": "1558.86", "lucro": "272.51", "compradorCredito": "196.34", "compradorCusto": "1362.52"},
      "2032": {"custoBruto": "1061.50", "custoLiquido": "928.00", "creditos": {"IBSCBS": "133.50"}, "precoEconomico": "1324.72", "noPreco": {"DAS": "131.78"}, "porFora": {"IBS": "99.09", "CBS": "116.58"}, "totalNota": "1540.39", "lucro": "264.94", "compradorCredito": "215.67", "compradorCusto": "1324.72"},
      "2033": {"custoBruto": "1045.50", "custoLiquido": "820.00", "creditos": {"IBSCBS": "225.50"}, "precoEconomico": "1114.43", "noPreco": {"DAS": "71.55"}, "porFora": {"IBS": "208.40", "CBS": "98.07"}, "totalNota": "1420.90", "lucro": "222.88", "compradorCredito": "306.47", "compradorCusto": "1114.43"},
    },
  },
  "das-fora-total-normal": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "945.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "8055.00", "compradorCredito": "316.58", "compradorCusto": "9683.42"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "945.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "8055.00", "compradorCredito": "316.58", "compradorCusto": "9683.42"},
      "2027": {"custoBruto": "1075.52", "custoLiquido": "1000.00", "creditos": {"IBSCBS": "75.52"}, "precoEconomico": "9156.67", "noPreco": {"DAS": "731.18"}, "porFora": {"IBS": "9.16", "CBS": "834.17"}, "totalNota": "10000.00", "lucro": "7425.49", "compradorCredito": "1133.21", "compradorCusto": "8866.79"},
      "2028": {"custoBruto": "1075.52", "custoLiquido": "1000.00", "creditos": {"IBSCBS": "75.52"}, "precoEconomico": "9156.67", "noPreco": {"DAS": "731.18"}, "porFora": {"IBS": "9.16", "CBS": "834.17"}, "totalNota": "10000.00", "lucro": "7425.49", "compradorCredito": "1133.21", "compradorCusto": "8866.79"},
      "2029": {"custoBruto": "1069.49", "custoLiquido": "982.00", "creditos": {"IBSCBS": "87.49"}, "precoEconomico": "9035.87", "noPreco": {"DAS": "692.93"}, "porFora": {"IBS": "168.97", "CBS": "795.16"}, "totalNota": "10000.00", "lucro": "7360.94", "compradorCredito": "1221.58", "compradorCusto": "8778.42"},
      "2030": {"custoBruto": "1066.83", "custoLiquido": "964.00", "creditos": {"IBSCBS": "102.83"}, "precoEconomico": "8885.73", "noPreco": {"DAS": "653.29"}, "porFora": {"IBS": "332.33", "CBS": "781.94"}, "totalNota": "10000.00", "lucro": "7268.44", "compradorCredito": "1339.31", "compradorCusto": "8660.69"},
      "2031": {"custoBruto": "1064.16", "custoLiquido": "946.00", "creditos": {"IBSCBS": "118.16"}, "precoEconomico": "8740.50", "noPreco": {"DAS": "614.94"}, "porFora": {"IBS": "490.34", "CBS": "769.16"}, "totalNota": "10000.00", "lucro": "7179.56", "compradorCredito": "1453.19", "compradorCusto": "8546.81"},
      "2032": {"custoBruto": "1061.50", "custoLiquido": "928.00", "creditos": {"IBSCBS": "133.50"}, "precoEconomico": "8599.94", "noPreco": {"DAS": "577.83"}, "porFora": {"IBS": "643.27", "CBS": "756.79"}, "totalNota": "10000.00", "lucro": "7094.11", "compradorCredito": "1563.41", "compradorCusto": "8436.59"},
      "2033": {"custoBruto": "1045.50", "custoLiquido": "820.00", "creditos": {"IBSCBS": "225.50"}, "precoEconomico": "7843.13", "noPreco": {"DAS": "378.00"}, "porFora": {"IBS": "1466.67", "CBS": "690.20"}, "totalNota": "10000.00", "lucro": "6645.13", "compradorCredito": "2156.87", "compradorCusto": "7843.13"},
    },
  },
  "das-fora-total-st": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "628.43"}, "porFora": {}, "totalNota": "10000.00", "lucro": "8371.57", "compradorCredito": "0.00", "compradorCusto": "10000.00"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "628.43"}, "porFora": {}, "totalNota": "10000.00", "lucro": "8371.57", "compradorCredito": "0.00", "compradorCusto": "10000.00"},
      "2027": {"custoBruto": "1075.52", "custoLiquido": "1000.00", "creditos": {"IBSCBS": "75.52"}, "precoEconomico": "9156.67", "noPreco": {"DAS": "441.31"}, "porFora": {"IBS": "9.16", "CBS": "834.17"}, "totalNota": "10000.00", "lucro": "7715.36", "compradorCredito": "843.33", "compradorCusto": "9156.67"},
      "2028": {"custoBruto": "1075.52", "custoLiquido": "1000.00", "creditos": {"IBSCBS": "75.52"}, "precoEconomico": "9156.67", "noPreco": {"DAS": "441.31"}, "porFora": {"IBS": "9.16", "CBS": "834.17"}, "totalNota": "10000.00", "lucro": "7715.36", "compradorCredito": "843.33", "compradorCusto": "9156.67"},
      "2029": {"custoBruto": "1069.49", "custoLiquido": "982.00", "creditos": {"IBSCBS": "87.49"}, "precoEconomico": "9035.87", "noPreco": {"DAS": "435.48"}, "porFora": {"IBS": "168.97", "CBS": "795.16"}, "totalNota": "10000.00", "lucro": "7618.39", "compradorCredito": "964.13", "compradorCusto": "9035.87"},
      "2030": {"custoBruto": "1066.83", "custoLiquido": "964.00", "creditos": {"IBSCBS": "102.83"}, "precoEconomico": "8885.73", "noPreco": {"DAS": "428.25"}, "porFora": {"IBS": "332.33", "CBS": "781.94"}, "totalNota": "10000.00", "lucro": "7493.48", "compradorCredito": "1114.27", "compradorCusto": "8885.73"},
      "2031": {"custoBruto": "1064.16", "custoLiquido": "946.00", "creditos": {"IBSCBS": "118.16"}, "precoEconomico": "8740.50", "noPreco": {"DAS": "421.25"}, "porFora": {"IBS": "490.34", "CBS": "769.16"}, "totalNota": "10000.00", "lucro": "7373.25", "compradorCredito": "1259.50", "compradorCusto": "8740.50"},
      "2032": {"custoBruto": "1061.50", "custoLiquido": "928.00", "creditos": {"IBSCBS": "133.50"}, "precoEconomico": "8599.94", "noPreco": {"DAS": "414.47"}, "porFora": {"IBS": "643.27", "CBS": "756.79"}, "totalNota": "10000.00", "lucro": "7257.47", "compradorCredito": "1400.06", "compradorCusto": "8599.94"},
      "2033": {"custoBruto": "1045.50", "custoLiquido": "820.00", "creditos": {"IBSCBS": "225.50"}, "precoEconomico": "7843.13", "noPreco": {"DAS": "378.00"}, "porFora": {"IBS": "1466.67", "CBS": "690.20"}, "totalNota": "10000.00", "lucro": "6645.13", "compradorCredito": "2156.87", "compradorCusto": "7843.13"},
    },
  },
  "das-fora-total-mono": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "798.53"}, "porFora": {}, "totalNota": "10000.00", "lucro": "8201.47", "compradorCredito": "316.58", "compradorCusto": "9683.42"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "798.53"}, "porFora": {}, "totalNota": "10000.00", "lucro": "8201.47", "compradorCredito": "316.58", "compradorCusto": "9683.42"},
      "2027": {"custoBruto": "1075.52", "custoLiquido": "1000.00", "creditos": {"IBSCBS": "75.52"}, "precoEconomico": "9156.67", "noPreco": {"DAS": "731.18"}, "porFora": {"IBS": "9.16", "CBS": "834.17"}, "totalNota": "10000.00", "lucro": "7425.49", "compradorCredito": "1133.21", "compradorCusto": "8866.79"},
      "2028": {"custoBruto": "1075.52", "custoLiquido": "1000.00", "creditos": {"IBSCBS": "75.52"}, "precoEconomico": "9156.67", "noPreco": {"DAS": "731.18"}, "porFora": {"IBS": "9.16", "CBS": "834.17"}, "totalNota": "10000.00", "lucro": "7425.49", "compradorCredito": "1133.21", "compradorCusto": "8866.79"},
      "2029": {"custoBruto": "1069.49", "custoLiquido": "982.00", "creditos": {"IBSCBS": "87.49"}, "precoEconomico": "9035.87", "noPreco": {"DAS": "692.93"}, "porFora": {"IBS": "168.97", "CBS": "795.16"}, "totalNota": "10000.00", "lucro": "7360.94", "compradorCredito": "1221.58", "compradorCusto": "8778.42"},
      "2030": {"custoBruto": "1066.83", "custoLiquido": "964.00", "creditos": {"IBSCBS": "102.83"}, "precoEconomico": "8885.73", "noPreco": {"DAS": "653.29"}, "porFora": {"IBS": "332.33", "CBS": "781.94"}, "totalNota": "10000.00", "lucro": "7268.44", "compradorCredito": "1339.31", "compradorCusto": "8660.69"},
      "2031": {"custoBruto": "1064.16", "custoLiquido": "946.00", "creditos": {"IBSCBS": "118.16"}, "precoEconomico": "8740.50", "noPreco": {"DAS": "614.94"}, "porFora": {"IBS": "490.34", "CBS": "769.16"}, "totalNota": "10000.00", "lucro": "7179.56", "compradorCredito": "1453.19", "compradorCusto": "8546.81"},
      "2032": {"custoBruto": "1061.50", "custoLiquido": "928.00", "creditos": {"IBSCBS": "133.50"}, "precoEconomico": "8599.94", "noPreco": {"DAS": "577.83"}, "porFora": {"IBS": "643.27", "CBS": "756.79"}, "totalNota": "10000.00", "lucro": "7094.11", "compradorCredito": "1563.41", "compradorCusto": "8436.59"},
      "2033": {"custoBruto": "1045.50", "custoLiquido": "820.00", "creditos": {"IBSCBS": "225.50"}, "precoEconomico": "7843.13", "noPreco": {"DAS": "378.00"}, "porFora": {"IBS": "1466.67", "CBS": "690.20"}, "totalNota": "10000.00", "lucro": "6645.13", "compradorCredito": "2156.87", "compradorCusto": "7843.13"},
    },
  },
  "das-fora-total-II-f1": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "450.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "8550.00", "compradorCredito": "144.00", "compradorCusto": "9856.00"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "450.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "8550.00", "compradorCredito": "144.00", "compradorCusto": "9856.00"},
      "2027": {"custoBruto": "1075.52", "custoLiquido": "1000.00", "creditos": {"IBSCBS": "75.52"}, "precoEconomico": "9156.67", "noPreco": {"DAS": "309.50"}, "porFora": {"IBS": "9.16", "CBS": "834.17"}, "totalNota": "10000.00", "lucro": "7847.17", "compradorCredito": "967.86", "compradorCusto": "9032.14"},
      "2028": {"custoBruto": "1075.52", "custoLiquido": "1000.00", "creditos": {"IBSCBS": "75.52"}, "precoEconomico": "9156.67", "noPreco": {"DAS": "309.50"}, "porFora": {"IBS": "9.16", "CBS": "834.17"}, "totalNota": "10000.00", "lucro": "7847.17", "compradorCredito": "967.86", "compradorCusto": "9032.14"},
      "2029": {"custoBruto": "1069.49", "custoLiquido": "982.00", "creditos": {"IBSCBS": "87.49"}, "precoEconomico": "9035.87", "noPreco": {"DAS": "293.12"}, "porFora": {"IBS": "168.97", "CBS": "795.16"}, "totalNota": "10000.00", "lucro": "7760.75", "compradorCredito": "1074.73", "compradorCusto": "8925.27"},
      "2030": {"custoBruto": "1066.83", "custoLiquido": "964.00", "creditos": {"IBSCBS": "102.83"}, "precoEconomico": "8885.73", "noPreco": {"DAS": "276.17"}, "porFora": {"IBS": "332.33", "CBS": "781.94"}, "totalNota": "10000.00", "lucro": "7645.56", "compradorCredito": "1210.95", "compradorCusto": "8789.05"},
      "2031": {"custoBruto": "1064.16", "custoLiquido": "946.00", "creditos": {"IBSCBS": "118.16"}, "precoEconomico": "8740.50", "noPreco": {"DAS": "259.77"}, "porFora": {"IBS": "490.34", "CBS": "769.16"}, "totalNota": "10000.00", "lucro": "7534.73", "compradorCredito": "1342.71", "compradorCusto": "8657.29"},
      "2032": {"custoBruto": "1061.50", "custoLiquido": "928.00", "creditos": {"IBSCBS": "133.50"}, "precoEconomico": "8599.94", "noPreco": {"DAS": "243.89"}, "porFora": {"IBS": "643.27", "CBS": "756.79"}, "totalNota": "10000.00", "lucro": "7428.05", "compradorCredito": "1470.24", "compradorCusto": "8529.76"},
      "2033": {"custoBruto": "1045.50", "custoLiquido": "820.00", "creditos": {"IBSCBS": "225.50"}, "precoEconomico": "7843.13", "noPreco": {"DAS": "158.43"}, "porFora": {"IBS": "1466.67", "CBS": "690.20"}, "totalNota": "10000.00", "lucro": "6864.70", "compradorCredito": "2156.87", "compradorCusto": "7843.13"},
    },
  },
  "das-fora-total-II-f6": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "1285.71", "ICMS": "1700.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "6014.29", "compradorCredito": "1700.00", "compradorCusto": "8300.00"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "1285.71", "ICMS": "1700.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "6014.29", "compradorCredito": "1700.00", "compradorCusto": "8300.00"},
      "2027": {"custoBruto": "1075.52", "custoLiquido": "1000.00", "creditos": {"IBSCBS": "75.52"}, "precoEconomico": "9289.86", "noPreco": {"DAS": "609.41", "ICMS": "1579.28"}, "porFora": {"IBS": "7.71", "CBS": "702.43"}, "totalNota": "10000.00", "lucro": "6101.17", "compradorCredito": "2289.42", "compradorCusto": "7710.58"},
      "2028": {"custoBruto": "1075.52", "custoLiquido": "1000.00", "creditos": {"IBSCBS": "75.52"}, "precoEconomico": "9289.86", "noPreco": {"DAS": "609.41", "ICMS": "1579.28"}, "porFora": {"IBS": "7.71", "CBS": "702.43"}, "totalNota": "10000.00", "lucro": "6101.17", "compradorCredito": "2289.42", "compradorCusto": "7710.58"},
      "2029": {"custoBruto": "1069.49", "custoLiquido": "982.00", "creditos": {"IBSCBS": "87.49"}, "precoEconomico": "9171.16", "noPreco": {"DAS": "601.63", "ICMS": "1403.19"}, "porFora": {"IBS": "145.26", "CBS": "683.58"}, "totalNota": "10000.00", "lucro": "6184.34", "compradorCredito": "2232.03", "compradorCusto": "7767.97"},
      "2030": {"custoBruto": "1066.83", "custoLiquido": "964.00", "creditos": {"IBSCBS": "102.83"}, "precoEconomico": "9022.45", "noPreco": {"DAS": "591.87", "ICMS": "1227.05"}, "porFora": {"IBS": "291.55", "CBS": "686.00"}, "totalNota": "10000.00", "lucro": "6239.53", "compradorCredito": "2204.60", "compradorCusto": "7795.40"},
      "2031": {"custoBruto": "1064.16", "custoLiquido": "946.00", "creditos": {"IBSCBS": "118.16"}, "precoEconomico": "8873.50", "noPreco": {"DAS": "582.10", "ICMS": "1055.95"}, "porFora": {"IBS": "438.56", "CBS": "687.94"}, "totalNota": "10000.00", "lucro": "6289.45", "compradorCredito": "2182.45", "compradorCusto": "7817.55"},
      "2032": {"custoBruto": "1061.50", "custoLiquido": "928.00", "creditos": {"IBSCBS": "133.50"}, "precoEconomico": "8724.52", "noPreco": {"DAS": "572.33", "ICMS": "889.90"}, "porFora": {"IBS": "586.03", "CBS": "689.45"}, "totalNota": "10000.00", "lucro": "6334.29", "compradorCredito": "2165.38", "compradorCusto": "7834.62"},
      "2033": {"custoBruto": "1045.50", "custoLiquido": "820.00", "creditos": {"IBSCBS": "225.50"}, "precoEconomico": "7843.13", "noPreco": {"DAS": "514.51"}, "porFora": {"IBS": "1466.67", "CBS": "690.20"}, "totalNota": "10000.00", "lucro": "6508.62", "compradorCredito": "2156.87", "compradorCusto": "7843.13"},
    },
  },
  "das-fora-total-III-teto": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "1751.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "7249.00", "compradorCredito": "0.00", "compradorCusto": "10000.00"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "1751.00"}, "porFora": {}, "totalNota": "10000.00", "lucro": "7249.00", "compradorCredito": "0.00", "compradorCusto": "10000.00"},
      "2027": {"custoBruto": "1075.52", "custoLiquido": "1000.00", "creditos": {"IBSCBS": "75.52"}, "precoEconomico": "9156.67", "noPreco": {"DAS": "1334.60"}, "porFora": {"IBS": "9.16", "CBS": "834.17"}, "totalNota": "10000.00", "lucro": "6822.07", "compradorCredito": "843.33", "compradorCusto": "9156.67"},
      "2028": {"custoBruto": "1075.52", "custoLiquido": "1000.00", "creditos": {"IBSCBS": "75.52"}, "precoEconomico": "9156.67", "noPreco": {"DAS": "1334.60"}, "porFora": {"IBS": "9.16", "CBS": "834.17"}, "totalNota": "10000.00", "lucro": "6822.07", "compradorCredito": "843.33", "compradorCusto": "9156.67"},
      "2029": {"custoBruto": "1069.49", "custoLiquido": "982.00", "creditos": {"IBSCBS": "87.49"}, "precoEconomico": "9035.87", "noPreco": {"DAS": "1263.26"}, "porFora": {"IBS": "168.97", "CBS": "795.16"}, "totalNota": "10000.00", "lucro": "6790.61", "compradorCredito": "964.13", "compradorCusto": "9035.87"},
      "2030": {"custoBruto": "1066.83", "custoLiquido": "964.00", "creditos": {"IBSCBS": "102.83"}, "precoEconomico": "8885.73", "noPreco": {"DAS": "1190.18"}, "porFora": {"IBS": "332.33", "CBS": "781.94"}, "totalNota": "10000.00", "lucro": "6731.55", "compradorCredito": "1114.27", "compradorCusto": "8885.73"},
      "2031": {"custoBruto": "1064.16", "custoLiquido": "946.00", "creditos": {"IBSCBS": "118.16"}, "precoEconomico": "8740.50", "noPreco": {"DAS": "1120.15"}, "porFora": {"IBS": "490.34", "CBS": "769.16"}, "totalNota": "10000.00", "lucro": "6674.35", "compradorCredito": "1259.50", "compradorCusto": "8740.50"},
      "2032": {"custoBruto": "1061.50", "custoLiquido": "928.00", "creditos": {"IBSCBS": "133.50"}, "precoEconomico": "8599.94", "noPreco": {"DAS": "1052.94"}, "porFora": {"IBS": "643.27", "CBS": "756.79"}, "totalNota": "10000.00", "lucro": "6619.00", "compradorCredito": "1400.06", "compradorCusto": "8599.94"},
      "2033": {"custoBruto": "1045.50", "custoLiquido": "820.00", "creditos": {"IBSCBS": "225.50"}, "precoEconomico": "7843.13", "noPreco": {"DAS": "699.03"}, "porFora": {"IBS": "1466.67", "CBS": "690.20"}, "totalNota": "10000.00", "lucro": "6324.10", "compradorCredito": "2156.87", "compradorCusto": "7843.13"},
    },
  },
  "das-fora-total-IV-teto": {
    colunas: {
      "hoje": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "1689.50"}, "porFora": {}, "totalNota": "10000.00", "lucro": "7310.50", "compradorCredito": "0.00", "compradorCusto": "10000.00"},
      "2026": {"custoBruto": "1000.00", "custoLiquido": "1000.00", "creditos": {}, "precoEconomico": "10000.00", "noPreco": {"DAS": "1689.50"}, "porFora": {}, "totalNota": "10000.00", "lucro": "7310.50", "compradorCredito": "0.00", "compradorCusto": "10000.00"},
      "2027": {"custoBruto": "1075.52", "custoLiquido": "1000.00", "creditos": {"IBSCBS": "75.52"}, "precoEconomico": "9156.67", "noPreco": {"DAS": "1147.62"}, "porFora": {"IBS": "9.16", "CBS": "834.17"}, "totalNota": "10000.00", "lucro": "7009.05", "compradorCredito": "843.33", "compradorCusto": "9156.67"},
      "2028": {"custoBruto": "1075.52", "custoLiquido": "1000.00", "creditos": {"IBSCBS": "75.52"}, "precoEconomico": "9156.67", "noPreco": {"DAS": "1147.62"}, "porFora": {"IBS": "9.16", "CBS": "834.17"}, "totalNota": "10000.00", "lucro": "7009.05", "compradorCredito": "843.33", "compradorCusto": "9156.67"},
      "2029": {"custoBruto": "1069.49", "custoLiquido": "982.00", "creditos": {"IBSCBS": "87.49"}, "precoEconomico": "9035.87", "noPreco": {"DAS": "1071.61"}, "porFora": {"IBS": "168.97", "CBS": "795.16"}, "totalNota": "10000.00", "lucro": "6982.26", "compradorCredito": "964.13", "compradorCusto": "9035.87"},
      "2030": {"custoBruto": "1066.83", "custoLiquido": "964.00", "creditos": {"IBSCBS": "102.83"}, "precoEconomico": "8885.73", "noPreco": {"DAS": "995.74"}, "porFora": {"IBS": "332.33", "CBS": "781.94"}, "totalNota": "10000.00", "lucro": "6925.99", "compradorCredito": "1114.27", "compradorCusto": "8885.73"},
      "2031": {"custoBruto": "1064.16", "custoLiquido": "946.00", "creditos": {"IBSCBS": "118.16"}, "precoEconomico": "8740.50", "noPreco": {"DAS": "923.83"}, "porFora": {"IBS": "490.34", "CBS": "769.16"}, "totalNota": "10000.00", "lucro": "6870.67", "compradorCredito": "1259.50", "compradorCusto": "8740.50"},
      "2032": {"custoBruto": "1061.50", "custoLiquido": "928.00", "creditos": {"IBSCBS": "133.50"}, "precoEconomico": "8599.94", "noPreco": {"DAS": "855.48"}, "porFora": {"IBS": "643.27", "CBS": "756.79"}, "totalNota": "10000.00", "lucro": "6816.46", "compradorCredito": "1400.06", "compradorCusto": "8599.94"},
      "2033": {"custoBruto": "1045.50", "custoLiquido": "820.00", "creditos": {"IBSCBS": "225.50"}, "precoEconomico": "7843.13", "noPreco": {"DAS": "503.54"}, "porFora": {"IBS": "1466.67", "CBS": "690.20"}, "totalNota": "10000.00", "lucro": "6519.59", "compradorCredito": "2156.87", "compradorCusto": "7843.13"},
    },
  },
  "cliente-simples-b2c": {
    colunas: {
      "hoje": {"custoBruto": "90000.00", "custoLiquido": "90000.00", "creditos": {}, "precoEconomico": "132430.84", "noPreco": {"DAS": "15944.67"}, "porFora": {}, "totalNota": "132430.84", "lucro": "26486.17", "compradorCredito": "0.00", "compradorCusto": "132430.84"},
      "2026": {"custoBruto": "90000.00", "custoLiquido": "90000.00", "creditos": {}, "precoEconomico": "132430.84", "noPreco": {"DAS": "15944.67"}, "porFora": {}, "totalNota": "132430.84", "lucro": "26486.17", "compradorCredito": "0.00", "compradorCusto": "132430.84"},
      "2027": {"custoBruto": "98289.00", "custoLiquido": "98289.00", "creditos": {}, "precoEconomico": "144627.72", "noPreco": {"DAS": "17413.18"}, "porFora": {}, "totalNota": "144627.72", "lucro": "28925.54", "compradorCredito": "0.00", "compradorCusto": "144627.72"},
      "2028": {"custoBruto": "98289.00", "custoLiquido": "98289.00", "creditos": {}, "precoEconomico": "144627.72", "noPreco": {"DAS": "17413.18"}, "porFora": {}, "totalNota": "144627.72", "lucro": "28925.54", "compradorCredito": "0.00", "compradorCusto": "144627.72"},
      "2029": {"custoBruto": "99603.00", "custoLiquido": "99603.00", "creditos": {}, "precoEconomico": "146561.21", "noPreco": {"DAS": "17645.97"}, "porFora": {}, "totalNota": "146561.21", "lucro": "29312.24", "compradorCredito": "0.00", "compradorCusto": "146561.21"},
      "2030": {"custoBruto": "101286.00", "custoLiquido": "101286.00", "creditos": {}, "precoEconomico": "149037.67", "noPreco": {"DAS": "17944.14"}, "porFora": {}, "totalNota": "149037.67", "lucro": "29807.53", "compradorCredito": "0.00", "compradorCusto": "149037.67"},
      "2031": {"custoBruto": "102969.00", "custoLiquido": "102969.00", "creditos": {}, "precoEconomico": "151514.13", "noPreco": {"DAS": "18242.30"}, "porFora": {}, "totalNota": "151514.13", "lucro": "30302.83", "compradorCredito": "0.00", "compradorCusto": "151514.13"},
      "2032": {"custoBruto": "104652.00", "custoLiquido": "104652.00", "creditos": {}, "precoEconomico": "153990.58", "noPreco": {"DAS": "18540.47"}, "porFora": {}, "totalNota": "153990.58", "lucro": "30798.11", "compradorCredito": "0.00", "compradorCusto": "153990.58"},
      "2033": {"custoBruto": "114750.00", "custoLiquido": "114750.00", "creditos": {}, "precoEconomico": "168849.32", "noPreco": {"DAS": "20329.46"}, "porFora": {}, "totalNota": "168849.32", "lucro": "33769.86", "compradorCredito": "0.00", "compradorCusto": "168849.32"},
    },
  },
  "cliente-do-simples": {
    colunas: {
      "hoje": {"custoBruto": "90000.00", "custoLiquido": "90000.00", "creditos": {}, "precoEconomico": "132430.84", "noPreco": {"DAS": "15944.67"}, "porFora": {}, "totalNota": "132430.84", "lucro": "26486.17", "compradorCredito": "0.00", "compradorCusto": "132430.84"},
      "2026": {"custoBruto": "90000.00", "custoLiquido": "90000.00", "creditos": {}, "precoEconomico": "132430.84", "noPreco": {"DAS": "15944.67"}, "porFora": {}, "totalNota": "132430.84", "lucro": "26486.17", "compradorCredito": "0.00", "compradorCusto": "132430.84"},
      "2027": {"custoBruto": "98289.00", "custoLiquido": "98289.00", "creditos": {}, "precoEconomico": "144627.72", "noPreco": {"DAS": "17413.18"}, "porFora": {}, "totalNota": "144627.72", "lucro": "28925.54", "compradorCredito": "0.00", "compradorCusto": "144627.72"},
      "2028": {"custoBruto": "98289.00", "custoLiquido": "98289.00", "creditos": {}, "precoEconomico": "144627.72", "noPreco": {"DAS": "17413.18"}, "porFora": {}, "totalNota": "144627.72", "lucro": "28925.54", "compradorCredito": "0.00", "compradorCusto": "144627.72"},
      "2029": {"custoBruto": "99603.00", "custoLiquido": "99603.00", "creditos": {}, "precoEconomico": "146561.21", "noPreco": {"DAS": "17645.97"}, "porFora": {}, "totalNota": "146561.21", "lucro": "29312.24", "compradorCredito": "0.00", "compradorCusto": "146561.21"},
      "2030": {"custoBruto": "101286.00", "custoLiquido": "101286.00", "creditos": {}, "precoEconomico": "149037.67", "noPreco": {"DAS": "17944.14"}, "porFora": {}, "totalNota": "149037.67", "lucro": "29807.53", "compradorCredito": "0.00", "compradorCusto": "149037.67"},
      "2031": {"custoBruto": "102969.00", "custoLiquido": "102969.00", "creditos": {}, "precoEconomico": "151514.13", "noPreco": {"DAS": "18242.30"}, "porFora": {}, "totalNota": "151514.13", "lucro": "30302.83", "compradorCredito": "0.00", "compradorCusto": "151514.13"},
      "2032": {"custoBruto": "104652.00", "custoLiquido": "104652.00", "creditos": {}, "precoEconomico": "153990.58", "noPreco": {"DAS": "18540.47"}, "porFora": {}, "totalNota": "153990.58", "lucro": "30798.11", "compradorCredito": "0.00", "compradorCusto": "153990.58"},
      "2033": {"custoBruto": "114750.00", "custoLiquido": "114750.00", "creditos": {}, "precoEconomico": "168849.32", "noPreco": {"DAS": "20329.46"}, "porFora": {}, "totalNota": "168849.32", "lucro": "33769.86", "compradorCredito": "0.00", "compradorCusto": "168849.32"},
    },
  },
}
