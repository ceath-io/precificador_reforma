// Tabela canônica do LUCRO REAL. Alíquotas federais fixas (Lei 9.430/96, 7.689/88) + PIS/COFINS
// não-cumulativo (Lei 10.637/02, 10.833/03) + trava de 30% na compensação de prejuízo (Lei 9.065/95).
// Usada em teste; a fonte de runtime será o parameter_set no catálogo (sprint futuro). O selo definitivo
// é uma apuração real de Lucro Real (DARF/LALUR), pendente como foi o PGDAS do Simples.
import type { TabelaReal } from '@/lib/fiscal/motor/regimes/real'

export const TABELA_REAL_CANONICA: TabelaReal = {
  parametros: {
    irpjAliquota: '0.15',
    irpjAdicionalAliquota: '0.10',
    irpjAdicionalLimiteMensal: '20000.00',
    csllAliquota: '0.09',
    pisAliquota: '0.0165', // não-cumulativo
    cofinsAliquota: '0.076', // não-cumulativo
    limiteCompensacaoPrejuizo: '0.30', // trava dos 30%
  },
}
