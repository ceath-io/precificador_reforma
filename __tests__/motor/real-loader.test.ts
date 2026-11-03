/**
 * Lucro Real — loader. Round-trip parameter_set → TabelaReal, integração com a calculadora, falha-alto em
 * dado incompleto e consistência SEED(0268 SQL) ↔ fixture canônica. Espelha presumido-loader.test.ts.
 */
import fs from 'fs'
import path from 'path'
import {
  montarTabelaReal, carregarTabelaReal, TabelaRealInvalida,
  REAL_PARAMETER_SET_CODE, type ParameterValueRow,
} from '@/lib/fiscal/motor/regimes/real-loader'
import { calcularReal } from '@/lib/fiscal/motor/regimes/real'
import { TABELA_REAL_CANONICA as TAB } from './_fixtures/real-canonico'

function rowsFrom(): ParameterValueRow[] {
  return [{ key: 'parametros', value_json: TAB.parametros }]
}

describe('Lucro Real · loader — round-trip', () => {
  it('remonta exatamente a fixture', () => {
    expect(montarTabelaReal(rowsFrom())).toEqual(TAB)
  })
  it('integração loader→calculadora: lucro 1.000.000/tri → IRPJ 150.000 + adic 94.000', async () => {
    const tab = await carregarTabelaReal(async () => rowsFrom())
    const r = calcularReal(tab, { meses: 3, lucroReal: '1000000.00', baseCsll: '1000000.00' })
    expect(r.linhas.find((l) => l.tributo === 'IRPJ')?.valor).toBe('150000.00')
    expect(r.linhas.find((l) => l.tributo === 'IRPJ_ADICIONAL')?.valor).toBe('94000.00')
  })
  it('code default', () => {
    expect(REAL_PARAMETER_SET_CODE).toBe('REAL-LEI-9430')
  })
})

describe('Lucro Real · loader — falha ALTO', () => {
  it('parametros ausente', () => {
    expect(() => montarTabelaReal([])).toThrow(/parametros/)
  })
  it('parametros sem limiteCompensacaoPrejuizo', () => {
    const semTrava = { ...TAB.parametros } as Record<string, unknown>
    delete semTrava.limiteCompensacaoPrejuizo
    expect(() => montarTabelaReal([{ key: 'parametros', value_json: semTrava }])).toThrow(/limiteCompensacaoPrejuizo/)
  })
  it('parametros sem pisAliquota (não-cumulativo)', () => {
    const semPis = { ...TAB.parametros } as Record<string, unknown>
    delete semPis.pisAliquota
    expect(() => montarTabelaReal([{ key: 'parametros', value_json: semPis }])).toThrow(/pisAliquota/)
  })
  it('chave duplicada → falha ALTO', () => {
    expect(() => montarTabelaReal([...rowsFrom(), ...rowsFrom()])).toThrow(/duplicada/)
  })
  it('fetch vazio → falha ALTO', async () => {
    await expect(carregarTabelaReal(async () => [])).rejects.toThrow(TabelaRealInvalida)
  })
})

describe('Lucro Real · consistência SEED 0268 (SQL) ↔ fixture', () => {
  it('o value_json gravado pelo 0268 remonta exatamente a fixture canônica', () => {
    const sql = fs.readFileSync(
      path.join(__dirname, '../..', 'db/migrations/0012_seed_real.sql'),
      'utf-8',
    )
    const re = /'([a-zA-Z_]+)',\s*\d+,\s*\$j\$([\s\S]*?)\$j\$::jsonb/g
    const rows: ParameterValueRow[] = []
    let m: RegExpExecArray | null
    while ((m = re.exec(sql)) !== null) rows.push({ key: m[1], value_json: JSON.parse(m[2]) })
    expect(rows).toHaveLength(1) // só parametros
    expect(montarTabelaReal(rows)).toEqual(TAB)
  })
})
