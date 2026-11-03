// GERADO por scratchpad/oracle_simples.py — valores esperados (golden) do Simples, computados por um
// ORÁCULO INDEPENDENTE em Decimal (mesmo spec G02/G04) e ancorados em cálculo à mão (I/4ª=8450,00;
// III/2ª=2020,00; III-teto=42030,00 c/ ISS=12500,00). Teste diferencial vs a calculadora bigint. NÃO editar à mão.
export interface GoldenSimples {
  nome: string
  entrada: { anexo: 'I'|'II'|'III'|'IV'|'V'; rbt12: string; receita: string }
  aliquotaEfetiva: string
  das: string
  tetoIss: boolean
  linhas: Record<string, string>
}
export const GOLDEN_SIMPLES: GoldenSimples[] = [
  { nome: "anx I 4a faixa", entrada: { anexo: "I", rbt12: "1000000.00", receita: "100000.00" }, aliquotaEfetiva: "0.0845", das: "8450.00", tetoIss: false, linhas: { "IRPJ": "464.75", "CSLL": "295.75", "COFINS": "1076.53", "PIS": "233.22", "CPP": "3549.00", "ICMS": "2830.75" } },
  { nome: "anx III 2a faixa", entrada: { anexo: "III", rbt12: "300000.00", receita: "25000.00" }, aliquotaEfetiva: "0.0808", das: "2020.00", tetoIss: false, linhas: { "IRPJ": "80.80", "CSLL": "70.70", "COFINS": "283.81", "PIS": "61.61", "CPP": "876.68", "ISS": "646.40" } },
  { nome: "anx I 1a faixa", entrada: { anexo: "I", rbt12: "120000.00", receita: "10000.00" }, aliquotaEfetiva: "0.04", das: "400.00", tetoIss: false, linhas: { "IRPJ": "22.00", "CSLL": "14.00", "COFINS": "50.96", "PIS": "11.04", "CPP": "166.00", "ICMS": "136.00" } },
  { nome: "anx III teto ISS 5a", entrada: { anexo: "III", rbt12: "3000000.00", receita: "250000.00" }, aliquotaEfetiva: "0.16812", das: "42030.00", tetoIss: true, linhas: { "IRPJ": "1777.71", "CSLL": "1553.28", "COFINS": "5693.38", "PIS": "1234.35", "CPP": "19271.28", "ISS": "12500.00" } },
  { nome: "anx IV teto ISS 5a", entrada: { anexo: "IV", rbt12: "3000000.00", receita: "250000.00" }, aliquotaEfetiva: "0.15874", das: "39685.00", tetoIss: true, linhas: { "IRPJ": "8517.06", "CSLL": "8699.20", "COFINS": "8190.84", "PIS": "1777.90", "ISS": "12500.00" } },
  { nome: "anx I 6a faixa sublimite", entrada: { anexo: "I", rbt12: "4000000.00", receita: "300000.00" }, aliquotaEfetiva: "0.0955", das: "28650.00", tetoIss: false, linhas: { "IRPJ": "3867.75", "CSLL": "2865.00", "COFINS": "8099.36", "PIS": "1756.24", "CPP": "12061.65", "ICMS": "0.00" } },
  { nome: "anx V 5a faixa", entrada: { anexo: "V", rbt12: "2000000.00", receita: "150000.00" }, aliquotaEfetiva: "0.19895", das: "29842.50", tetoIss: false, linhas: { "IRPJ": "6863.77", "CSLL": "3730.31", "COFINS": "4207.79", "PIS": "910.20", "CPP": "7117.44", "ISS": "7012.99" } },
  { nome: "anx II industria 3a", entrada: { anexo: "II", rbt12: "500000.00", receita: "40000.00" }, aliquotaEfetiva: "0.07228", das: "2891.20", tetoIss: false, linhas: { "IRPJ": "159.02", "CSLL": "101.19", "COFINS": "332.78", "PIS": "71.99", "CPP": "1084.20", "IPI": "216.84", "ICMS": "925.18" } },
  { nome: "anx III teto ISS receita suja", entrada: { anexo: "III", rbt12: "3000000.00", receita: "233333.33" }, aliquotaEfetiva: "0.16812", das: "39228.00", tetoIss: true, linhas: { "IRPJ": "1659.19", "CSLL": "1449.73", "COFINS": "5313.83", "PIS": "1152.06", "CPP": "17986.52", "ISS": "11666.67" } },
  { nome: "anx IV teto ISS receita suja", entrada: { anexo: "IV", rbt12: "3000000.00", receita: "233333.33" }, aliquotaEfetiva: "0.15874", das: "37039.33", tetoIss: true, linhas: { "IRPJ": "7949.26", "CSLL": "8119.25", "COFINS": "7644.78", "PIS": "1659.37", "ISS": "11666.67" } },
  { nome: "anx III rbt e receita sujas", entrada: { anexo: "III", rbt12: "333333.33", receita: "20000.00" }, aliquotaEfetiva: "0.0839199997", das: "1678.40", tetoIss: false, linhas: { "IRPJ": "67.14", "CSLL": "58.74", "COFINS": "235.81", "PIS": "51.19", "CPP": "728.43", "ISS": "537.09" } },
  { nome: "anx I 4a receita suja", entrada: { anexo: "I", rbt12: "1000000.00", receita: "33333.33" }, aliquotaEfetiva: "0.0845", das: "2816.67", tetoIss: false, linhas: { "IRPJ": "154.92", "CSLL": "98.58", "COFINS": "358.84", "PIS": "77.74", "CPP": "1183.00", "ICMS": "943.59" } }
]
