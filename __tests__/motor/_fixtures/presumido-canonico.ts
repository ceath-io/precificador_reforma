// Tabela canônica do Lucro Presumido (Lei 9.249/95 art. 15/20). Usada em teste; a fonte de runtime será
// o parameter_set no catálogo (S1b). Presunção por categoria (IRPJ/CSLL) + alíquotas fixas. Casos de borda
// de categoria (ex.: CSLL de transporte de passageiros) são ajustáveis por OVERRIDE no cálculo, e o golden
// do contador (DARF real) sela os valores finais.
import type { TabelaPresumido } from '@/lib/fiscal/motor/regimes/presumido'

export const TABELA_PRESUMIDO_CANONICA: TabelaPresumido = {
  parametros: {
    irpjAliquota: '0.15',
    irpjAdicionalAliquota: '0.10',
    irpjAdicionalLimiteMensal: '20000.00',
    csllAliquota: '0.09',
    pisAliquota: '0.0065',
    cofinsAliquota: '0.03',
  },
  presuncao: {
    revenda_combustivel: { irpj: '0.016', csll: '0.12' },
    comercio_industria: { irpj: '0.08', csll: '0.12' },
    transporte_carga: { irpj: '0.08', csll: '0.12' },
    transporte_passageiros: { irpj: '0.16', csll: '0.12' },
    servico_hospitalar: { irpj: '0.08', csll: '0.12' },
    servico_pequeno_porte: { irpj: '0.16', csll: '0.32' },
    servico_geral: { irpj: '0.32', csll: '0.32' },
    profissao_regulamentada: { irpj: '0.32', csll: '0.32' },
  },
}

// v2 do parameter_set (S2b) — igual à canônica + os parâmetros da majoração LC 224/25 (ver
// [[reference_lc224_presumido]]). É o que o catálogo publica como versão 2 (o runtime pega a maior versão),
// e o que a calculadora usa quando o toggle lc224 está ligado. Presunção idêntica à v1.
export const TABELA_PRESUMIDO_LC224: TabelaPresumido = {
  ...TABELA_PRESUMIDO_CANONICA,
  parametros: {
    ...TABELA_PRESUMIDO_CANONICA.parametros,
    lc224MajoracaoFrac: '0.10', // +10% na presunção (art. 4º §4º VII)
    lc224LimiteAnual: '5000000.00', // R$ 5 mi/ano (proporcional = meses/12 por período)
  },
}
