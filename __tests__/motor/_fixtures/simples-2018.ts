// GERADO de "anexos simples nacional.docx" por scratchpad/gen_fixture.py — NÃO editar à mão.
// Fonte: LC 123/2006 (red. LC 155/2016), vigência 01/01/2018. Usada SÓ em testes; a fonte de runtime é o
// parameter_set no catálogo (S8). Repartição de cada faixa validada (soma = 100%). Teto ISS 5%: III e IV
// (rodapés do docx); Anexo V NÃO tem rodapé no documento fornecido (ISS estrutural máx ~4,9996%, sempre
// < 5%). Parâmetros normativos (teto/sublimite/Fator R) versionados aqui, não em código.
import type { TabelaSimples } from '@/lib/fiscal/motor/regimes/simples'

export const TABELA_SIMPLES_2018: TabelaSimples = {
  parametros: { tetoRbt12: "4800000.00", sublimiteIcmsIss: "3600000.00", fatorRLimiar: "0.28" },
  anexos: {
    I: {
      anexo: "I",
      tributos: ["IRPJ", "CSLL", "COFINS", "PIS", "CPP", "ICMS"],
      faixas: [
        {
          faixa: 1,
          rbt12Ate: "180000.00",
          aliquotaNominal: "0.04",
          deduzir: "0",
          reparticao: { IRPJ: "0.055", CSLL: "0.035", COFINS: "0.1274", PIS: "0.0276", CPP: "0.415", ICMS: "0.34" }
        },
        {
          faixa: 2,
          rbt12Ate: "360000.00",
          aliquotaNominal: "0.073",
          deduzir: "5940.00",
          reparticao: { IRPJ: "0.055", CSLL: "0.035", COFINS: "0.1274", PIS: "0.0276", CPP: "0.415", ICMS: "0.34" }
        },
        {
          faixa: 3,
          rbt12Ate: "720000.00",
          aliquotaNominal: "0.095",
          deduzir: "13860.00",
          reparticao: { IRPJ: "0.055", CSLL: "0.035", COFINS: "0.1274", PIS: "0.0276", CPP: "0.42", ICMS: "0.335" }
        },
        {
          faixa: 4,
          rbt12Ate: "1800000.00",
          aliquotaNominal: "0.107",
          deduzir: "22500.00",
          reparticao: { IRPJ: "0.055", CSLL: "0.035", COFINS: "0.1274", PIS: "0.0276", CPP: "0.42", ICMS: "0.335" }
        },
        {
          faixa: 5,
          rbt12Ate: "3600000.00",
          aliquotaNominal: "0.143",
          deduzir: "87300.00",
          reparticao: { IRPJ: "0.055", CSLL: "0.035", COFINS: "0.1274", PIS: "0.0276", CPP: "0.42", ICMS: "0.335" }
        },
        {
          faixa: 6,
          rbt12Ate: "4800000.00",
          aliquotaNominal: "0.19",
          deduzir: "378000.00",
          reparticao: { IRPJ: "0.135", CSLL: "0.10", COFINS: "0.2827", PIS: "0.0613", CPP: "0.421", ICMS: "0" }
        }
      ]
    },
    II: {
      anexo: "II",
      tributos: ["IRPJ", "CSLL", "COFINS", "PIS", "CPP", "IPI", "ICMS"],
      faixas: [
        {
          faixa: 1,
          rbt12Ate: "180000.00",
          aliquotaNominal: "0.045",
          deduzir: "0",
          reparticao: { IRPJ: "0.055", CSLL: "0.035", COFINS: "0.1151", PIS: "0.0249", CPP: "0.375", IPI: "0.075", ICMS: "0.32" }
        },
        {
          faixa: 2,
          rbt12Ate: "360000.00",
          aliquotaNominal: "0.078",
          deduzir: "5940.00",
          reparticao: { IRPJ: "0.055", CSLL: "0.035", COFINS: "0.1151", PIS: "0.0249", CPP: "0.375", IPI: "0.075", ICMS: "0.32" }
        },
        {
          faixa: 3,
          rbt12Ate: "720000.00",
          aliquotaNominal: "0.10",
          deduzir: "13860.00",
          reparticao: { IRPJ: "0.055", CSLL: "0.035", COFINS: "0.1151", PIS: "0.0249", CPP: "0.375", IPI: "0.075", ICMS: "0.32" }
        },
        {
          faixa: 4,
          rbt12Ate: "1800000.00",
          aliquotaNominal: "0.112",
          deduzir: "22500.00",
          reparticao: { IRPJ: "0.055", CSLL: "0.035", COFINS: "0.1151", PIS: "0.0249", CPP: "0.375", IPI: "0.075", ICMS: "0.32" }
        },
        {
          faixa: 5,
          rbt12Ate: "3600000.00",
          aliquotaNominal: "0.147",
          deduzir: "85500.00",
          reparticao: { IRPJ: "0.055", CSLL: "0.035", COFINS: "0.1151", PIS: "0.0249", CPP: "0.375", IPI: "0.075", ICMS: "0.32" }
        },
        {
          faixa: 6,
          rbt12Ate: "4800000.00",
          aliquotaNominal: "0.30",
          deduzir: "720000.00",
          reparticao: { IRPJ: "0.085", CSLL: "0.075", COFINS: "0.2096", PIS: "0.0454", CPP: "0.235", IPI: "0.35", ICMS: "0" }
        }
      ]
    },
    III: {
      anexo: "III",
      tributos: ["IRPJ", "CSLL", "COFINS", "PIS", "CPP", "ISS"],
      faixas: [
        {
          faixa: 1,
          rbt12Ate: "180000.00",
          aliquotaNominal: "0.06",
          deduzir: "0",
          reparticao: { IRPJ: "0.04", CSLL: "0.035", COFINS: "0.1282", PIS: "0.0278", CPP: "0.434", ISS: "0.335" }
        },
        {
          faixa: 2,
          rbt12Ate: "360000.00",
          aliquotaNominal: "0.112",
          deduzir: "9360.00",
          reparticao: { IRPJ: "0.04", CSLL: "0.035", COFINS: "0.1405", PIS: "0.0305", CPP: "0.434", ISS: "0.32" }
        },
        {
          faixa: 3,
          rbt12Ate: "720000.00",
          aliquotaNominal: "0.135",
          deduzir: "17640.00",
          reparticao: { IRPJ: "0.04", CSLL: "0.035", COFINS: "0.1364", PIS: "0.0296", CPP: "0.434", ISS: "0.325" }
        },
        {
          faixa: 4,
          rbt12Ate: "1800000.00",
          aliquotaNominal: "0.16",
          deduzir: "35640.00",
          reparticao: { IRPJ: "0.04", CSLL: "0.035", COFINS: "0.1364", PIS: "0.0296", CPP: "0.434", ISS: "0.325" }
        },
        {
          faixa: 5,
          rbt12Ate: "3600000.00",
          aliquotaNominal: "0.21",
          deduzir: "125640.00",
          reparticao: { IRPJ: "0.04", CSLL: "0.035", COFINS: "0.1282", PIS: "0.0278", CPP: "0.434", ISS: "0.335" }
        },
        {
          faixa: 6,
          rbt12Ate: "4800000.00",
          aliquotaNominal: "0.33",
          deduzir: "648000.00",
          reparticao: { IRPJ: "0.35", CSLL: "0.15", COFINS: "0.1603", PIS: "0.0347", CPP: "0.305", ISS: "0" }
        }
      ],
      tetoIss: { faixa: 5, limiarAliquotaEfetiva: "0.14925373134", issEfetivoFixo: "0.05", coefExcedente: {"IRPJ": "0.0602", "CSLL": "0.0526", "COFINS": "0.1928", "PIS": "0.0418", "CPP": "0.6526"} }
    },
    IV: {
      anexo: "IV",
      tributos: ["IRPJ", "CSLL", "COFINS", "PIS", "ISS"],
      faixas: [
        {
          faixa: 1,
          rbt12Ate: "180000.00",
          aliquotaNominal: "0.045",
          deduzir: "0",
          reparticao: { IRPJ: "0.188", CSLL: "0.152", COFINS: "0.1767", PIS: "0.0383", ISS: "0.445" }
        },
        {
          faixa: 2,
          rbt12Ate: "360000.00",
          aliquotaNominal: "0.09",
          deduzir: "8100.00",
          reparticao: { IRPJ: "0.198", CSLL: "0.152", COFINS: "0.2055", PIS: "0.0445", ISS: "0.40" }
        },
        {
          faixa: 3,
          rbt12Ate: "720000.00",
          aliquotaNominal: "0.102",
          deduzir: "12420.00",
          reparticao: { IRPJ: "0.208", CSLL: "0.152", COFINS: "0.1973", PIS: "0.0427", ISS: "0.40" }
        },
        {
          faixa: 4,
          rbt12Ate: "1800000.00",
          aliquotaNominal: "0.14",
          deduzir: "39780.00",
          reparticao: { IRPJ: "0.178", CSLL: "0.192", COFINS: "0.189", PIS: "0.041", ISS: "0.40" }
        },
        {
          faixa: 5,
          rbt12Ate: "3600000.00",
          aliquotaNominal: "0.22",
          deduzir: "183780.00",
          reparticao: { IRPJ: "0.188", CSLL: "0.192", COFINS: "0.1808", PIS: "0.0392", ISS: "0.40" }
        },
        {
          faixa: 6,
          rbt12Ate: "4800000.00",
          aliquotaNominal: "0.33",
          deduzir: "828000.00",
          reparticao: { IRPJ: "0.535", CSLL: "0.215", COFINS: "0.2055", PIS: "0.0445", ISS: "0" }
        }
      ],
      tetoIss: { faixa: 5, limiarAliquotaEfetiva: "0.125", issEfetivoFixo: "0.05", coefExcedente: {"IRPJ": "0.3133", "CSLL": "0.32", "COFINS": "0.3013", "PIS": "0.0654"} }
    },
    V: {
      anexo: "V",
      tributos: ["IRPJ", "CSLL", "COFINS", "PIS", "CPP", "ISS"],
      faixas: [
        {
          faixa: 1,
          rbt12Ate: "180000.00",
          aliquotaNominal: "0.155",
          deduzir: "0",
          reparticao: { IRPJ: "0.25", CSLL: "0.15", COFINS: "0.141", PIS: "0.0305", CPP: "0.2885", ISS: "0.14" }
        },
        {
          faixa: 2,
          rbt12Ate: "360000.00",
          aliquotaNominal: "0.18",
          deduzir: "4500.00",
          reparticao: { IRPJ: "0.23", CSLL: "0.15", COFINS: "0.141", PIS: "0.0305", CPP: "0.2785", ISS: "0.17" }
        },
        {
          faixa: 3,
          rbt12Ate: "720000.00",
          aliquotaNominal: "0.195",
          deduzir: "9900.00",
          reparticao: { IRPJ: "0.24", CSLL: "0.15", COFINS: "0.1492", PIS: "0.0323", CPP: "0.2385", ISS: "0.19" }
        },
        {
          faixa: 4,
          rbt12Ate: "1800000.00",
          aliquotaNominal: "0.205",
          deduzir: "17100.00",
          reparticao: { IRPJ: "0.21", CSLL: "0.15", COFINS: "0.1574", PIS: "0.0341", CPP: "0.2385", ISS: "0.21" }
        },
        {
          faixa: 5,
          rbt12Ate: "3600000.00",
          aliquotaNominal: "0.23",
          deduzir: "62100.00",
          reparticao: { IRPJ: "0.23", CSLL: "0.125", COFINS: "0.141", PIS: "0.0305", CPP: "0.2385", ISS: "0.235" }
        },
        {
          faixa: 6,
          rbt12Ate: "4800000.00",
          aliquotaNominal: "0.305",
          deduzir: "540000.00",
          reparticao: { IRPJ: "0.35", CSLL: "0.155", COFINS: "0.1644", PIS: "0.0356", CPP: "0.295", ISS: "0" }
        }
      ]
    }
  },
}
