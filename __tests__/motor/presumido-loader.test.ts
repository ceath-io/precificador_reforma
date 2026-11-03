/**
 * Presumido S1b — loader. Round-trip parameter_set → TabelaPresumido, integração com a calculadora,
 * falha-alto em dado incompleto e consistência SEED(0264 SQL) ↔ fixture canônica.
 */
import fs from 'fs'
import path from 'path'
import {
  montarTabelaPresumido, carregarTabelaPresumido, TabelaPresumidoInvalida,
  PRESUMIDO_PARAMETER_SET_CODE, type ParameterValueRow,
} from '@/lib/fiscal/motor/regimes/presumido-loader'
import { calcularPresumido } from '@/lib/fiscal/motor/regimes/presumido'
import { TABELA_PRESUMIDO_CANONICA as TAB, TABELA_PRESUMIDO_LC224 as TAB_LC224 } from './_fixtures/presumido-canonico'

function rowsFrom(): ParameterValueRow[] {
  return [
    { key: 'parametros', value_json: TAB.parametros },
    { key: 'presuncao', value_json: TAB.presuncao },
  ]
}

describe('Presumido S1b · loader — round-trip', () => {
  it('remonta exatamente a fixture', () => {
    expect(montarTabelaPresumido(rowsFrom())).toEqual(TAB)
  })
  it('ordem das linhas não importa', () => {
    expect(montarTabelaPresumido([...rowsFrom()].reverse())).toEqual(TAB)
  })
  it('integração loader→calculadora: comércio 300k/tri → total 17.790,00', async () => {
    const tab = await carregarTabelaPresumido(async () => rowsFrom())
    const r = calcularPresumido(tab, { meses: 3, atividades: [{ categoria: 'comercio_industria', receita: '300000.00' }] })
    expect(r.total).toBe('17790.00')
  })
  it('code default', () => {
    expect(PRESUMIDO_PARAMETER_SET_CODE).toBe('PRESUMIDO-LEI-9249')
  })
})

describe('Presumido S1b · loader — falha ALTO', () => {
  it('parametros ausente', () => {
    expect(() => montarTabelaPresumido(rowsFrom().filter((r) => r.key !== 'parametros'))).toThrow(/parametros/)
  })
  it('presuncao ausente', () => {
    expect(() => montarTabelaPresumido(rowsFrom().filter((r) => r.key !== 'presuncao'))).toThrow(/presuncao/)
  })
  it('entrada de presunção malformada (sem csll) → falha ALTO', () => {
    const rows: ParameterValueRow[] = [
      { key: 'parametros', value_json: TAB.parametros },
      { key: 'presuncao', value_json: { comercio_industria: { irpj: '0.08' } } },
    ]
    expect(() => montarTabelaPresumido(rows)).toThrow(/csll/)
  })
  it('parametros sem irpjAliquota', () => {
    const semIrpj = { ...TAB.parametros } as Record<string, unknown>
    delete semIrpj.irpjAliquota
    expect(() => montarTabelaPresumido([{ key: 'parametros', value_json: semIrpj }, { key: 'presuncao', value_json: TAB.presuncao }]))
      .toThrow(/irpjAliquota/)
  })
  it('chave duplicada → falha ALTO', () => {
    expect(() => montarTabelaPresumido([...rowsFrom(), { key: 'presuncao', value_json: TAB.presuncao }])).toThrow(/duplicada/)
  })
  it('categoria canônica AUSENTE (catálogo incompleto) → falha ALTO no load [fold review]', () => {
    const semServicoGeral = { ...TAB.presuncao } as Record<string, unknown>
    delete semServicoGeral.servico_geral
    expect(() => montarTabelaPresumido([{ key: 'parametros', value_json: TAB.parametros }, { key: 'presuncao', value_json: semServicoGeral }]))
      .toThrow(/categoria canônica ausente/)
  })
  it('categoria DESCONHECIDA (typo/extra) → falha ALTO no load [fold review]', () => {
    const comTypo = { ...TAB.presuncao, servico_gera: { irpj: '0.32', csll: '0.32' } }
    expect(() => montarTabelaPresumido([{ key: 'parametros', value_json: TAB.parametros }, { key: 'presuncao', value_json: comTypo }]))
      .toThrow(/categoria desconhecida/)
  })
  it('fetch vazio → falha ALTO', async () => {
    await expect(carregarTabelaPresumido(async () => [])).rejects.toThrow(TabelaPresumidoInvalida)
  })
})

function rowsDoSeed(arquivo: string): ParameterValueRow[] {
  const sql = fs.readFileSync(path.join(__dirname, '../..', 'db/migrations', arquivo), 'utf-8')
  const re = /'([a-zA-Z_]+)',\s*\d+,\s*\$j\$([\s\S]*?)\$j\$::jsonb/g
  const rows: ParameterValueRow[] = []
  let m: RegExpExecArray | null
  while ((m = re.exec(sql)) !== null) rows.push({ key: m[1], value_json: JSON.parse(m[2]) })
  return rows
}

describe('Presumido S1b · consistência SEED 0264 (SQL) ↔ fixture', () => {
  it('o value_json gravado pelo 0264 (v1) remonta exatamente a fixture canônica', () => {
    const rows = rowsDoSeed('0010_seed_presumido.sql')
    expect(rows).toHaveLength(2) // parametros + presuncao
    expect(montarTabelaPresumido(rows)).toEqual(TAB)
  })
})

describe('Presumido S2b · consistência SEED 0266 (v2, LC 224/25) ↔ fixture', () => {
  it('o value_json gravado pelo 0266 (v2) remonta exatamente a fixture com params LC 224/25', () => {
    const rows = rowsDoSeed('0011_seed_presumido_lc224.sql')
    expect(rows).toHaveLength(2)
    expect(montarTabelaPresumido(rows)).toEqual(TAB_LC224)
  })
  it('a v2 só acrescenta os params da LC 224/25 (presunção e alíquotas base idênticas à v1)', () => {
    expect(TAB_LC224.presuncao).toEqual(TAB.presuncao)
    expect(TAB_LC224.parametros.lc224MajoracaoFrac).toBe('0.10')
    expect(TAB_LC224.parametros.lc224LimiteAnual).toBe('5000000.00')
  })
})
