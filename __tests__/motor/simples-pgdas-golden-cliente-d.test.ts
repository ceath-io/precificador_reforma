/**
 * GOLDEN DO CONTADOR — confronta a calculadora do Simples com uma apuração OFICIAL do PGDAS-D (Receita
 * Federal), não com o próprio oráculo. É o selo de conformidade ao centavo por tributo.
 *
 * Fonte: PGDAS-D Declaratório, empresa REAL anonimizada ("cliente D")
 * (CNPJ e nº da declaração removidos), PA 07/2026, transmitido em ago/2026.
 * RBT12 = 1.207.021,99 (ambas as atividades). Empresa com DUAS atividades no mesmo PA (segregação de
 * receitas): cada atividade é uma apuração de UM anexo — validamos cada uma isoladamente (a segregação
 * em si é responsabilidade do orquestrador/UI, fora da calculadora; ver contrato em simples.ts).
 */
import { calcularSimples } from '@/lib/fiscal/motor/regimes/simples'
import { Money } from '@/lib/fiscal/motor/money'
import { TABELA_SIMPLES_2018 as TAB } from './_fixtures/simples-2018'

const M = (s: string) => Money.fromDecimalString(s)

interface CasoPGDAS {
  nome: string
  anexo: 'I' | 'II' | 'III' | 'IV' | 'V'
  rbt12: string
  receita: string
  das: string
  tributos: Record<string, string> // valores oficiais do PGDAS por tributo
}

// Valores EXATOS transcritos do PGDAS-D (seção 2.7, "Valor do Débito por Tributo para a Atividade").
const CASOS: CasoPGDAS[] = [
  {
    nome: 'Atividade 1 — Revenda de mercadorias (Anexo I)',
    anexo: 'I', rbt12: '1207021.99', receita: '6139.80', das: '542.51',
    tributos: { IRPJ: '29.84', CSLL: '18.99', COFINS: '69.12', PIS: '14.97', CPP: '227.85', ICMS: '181.74' },
  },
  {
    nome: 'Atividade 2 — Prestação de serviços Anexo III (sem Fator r)',
    anexo: 'III', rbt12: '1207021.99', receita: '7671.33', das: '1000.90',
    tributos: { IRPJ: '40.04', CSLL: '35.03', COFINS: '136.52', PIS: '29.63', CPP: '434.39', ISS: '325.29' },
  },
]

describe('GOLDEN PGDAS-D real (cliente D, 07/2026) — Simples ao centavo vs Receita', () => {
  it.each(CASOS)('$nome: DAS e repartição batem com o PGDAS', (caso) => {
    const r = calcularSimples(TAB, { anexo: caso.anexo, rbt12: M(caso.rbt12), receitaMes: M(caso.receita) })
    // DAS total = soma dos débitos por tributo do PGDAS
    expect(r.das).toBe(caso.das)
    const porTributo = Object.fromEntries(r.linhas.map((l) => [l.tributo, l.valor]))
    for (const [tributo, valorOficial] of Object.entries(caso.tributos)) {
      expect({ tributo, valor: porTributo[tributo] }).toEqual({ tributo, valor: valorOficial })
    }
    // e o motor não inventa tributo fora do que o PGDAS lista (ex.: ISS não aparece na revenda)
    expect(r.linhas.filter((l) => l.valor !== '0.00').map((l) => l.tributo).sort())
      .toEqual(Object.keys(caso.tributos).sort())
  })
})
