/**
 * ICMS S0 — loader. Round-trip parameter_set → TabelaIcms, falha-alto em dado incompleto e consistência
 * SEED(0270 SQL) ↔ fixture canônica. Espelha presumido-loader.test.ts / real-loader.test.ts.
 */
import fs from 'fs'
import path from 'path'
import {
  montarTabelaIcms, carregarTabelaIcms, TabelaIcmsInvalida,
  ICMS_PARAMETER_SET_CODE, type ParameterValueRow,
} from '@/lib/fiscal/motor/regimes/icms-loader'
import { TABELA_ICMS_SC as TAB } from './_fixtures/icms-canonico'

function rowsFrom(): ParameterValueRow[] {
  return [{ key: 'tabela', value_json: TAB }]
}

describe('ICMS S0 · loader — round-trip', () => {
  it('remonta exatamente a fixture', () => {
    expect(montarTabelaIcms(rowsFrom())).toEqual(TAB)
  })
  it('carrega via leitor injetado', async () => {
    await expect(carregarTabelaIcms(async () => rowsFrom())).resolves.toEqual(TAB)
  })
  it('code default', () => {
    expect(ICMS_PARAMETER_SET_CODE).toBe('ICMS-ALIQUOTAS-SC')
  })
})

describe('ICMS S0 · loader — falha ALTO', () => {
  it('tabela ausente', () => {
    expect(() => montarTabelaIcms([])).toThrow(/tabela ausente/)
  })
  it('internas sem alíquota geral', () => {
    const t = { ...TAB, internas: { entreContribuintes: '0.12', superfluos: '0.25', energiaComunicacao: '0.17' } }
    expect(() => montarTabelaIcms([{ key: 'tabela', value_json: t }])).toThrow(/geral/)
  })
  it('interestaduais sem ufs12 (array)', () => {
    const t = { ...TAB, interestaduais: { com12: '0.12', demais: '0.07', importado: '0.04' } }
    expect(() => montarTabelaIcms([{ key: 'tabela', value_json: t }])).toThrow(/ufs12/)
  })
  it('classificacaoNcm com item não-string', () => {
    const t = { ...TAB, classificacaoNcm: { superfluos: [2402], cestaReduzida: [], cestaIsenta: [] } }
    expect(() => montarTabelaIcms([{ key: 'tabela', value_json: t }])).toThrow(/superfluos/)
  })
  it('basePorDentro não-boolean', () => {
    const t = { ...TAB, basePorDentro: 'sim' }
    expect(() => montarTabelaIcms([{ key: 'tabela', value_json: t }])).toThrow(/basePorDentro/)
  })
  it('chave duplicada → falha ALTO', () => {
    expect(() => montarTabelaIcms([...rowsFrom(), ...rowsFrom()])).toThrow(/duplicada/)
  })
  it('fetch vazio → falha ALTO', async () => {
    await expect(carregarTabelaIcms(async () => [])).rejects.toThrow(TabelaIcmsInvalida)
  })
})

describe('ICMS S0 · consistência SEED 0270 (SQL) ↔ fixture', () => {
  it('o value_json gravado pelo 0270 remonta exatamente a fixture canônica', () => {
    const sql = fs.readFileSync(
      path.join(__dirname, '../..', 'db/migrations/0013_seed_icms_sc.sql'),
      'utf-8',
    )
    const m = /'tabela',\s*\d+,\s*\$j\$([\s\S]*?)\$j\$::jsonb/.exec(sql)
    expect(m).not.toBeNull()
    const rows: ParameterValueRow[] = [{ key: 'tabela', value_json: JSON.parse(m![1]) }]
    expect(montarTabelaIcms(rows)).toEqual(TAB)
  })
})
