/**
 * S9c-c — loader do Simples. Prova o ROUND-TRIP parameter_set → TabelaSimples: as linhas que o seed 0258
 * grava (value_json por anexo + 'parametros') remontam EXATAMENTE a fixture (mesma fonte canônica), e a
 * tabela carregada produz o mesmo DAS na calculadora. Cobre falha-alto em dado incompleto/malformado.
 */
import fs from 'fs'
import path from 'path'
import {
  montarTabelaSimples, carregarTabelaSimples, TabelaSimplesInvalida, SIMPLES_PARAMETER_SET_CODE,
  type ParameterValueRow,
} from '@/lib/fiscal/motor/regimes/simples-loader'
import { calcularSimples } from '@/lib/fiscal/motor/regimes/simples'
import { Money } from '@/lib/fiscal/motor/money'
import { TABELA_SIMPLES_2018 as TAB } from './_fixtures/simples-2018'

// Constrói as linhas do parameter_set a partir da fixture — é exatamente o que o seed 0258 grava.
function rowsFrom(): ParameterValueRow[] {
  return [
    { key: 'parametros', value_json: TAB.parametros },
    ...(['I', 'II', 'III', 'IV', 'V'] as const).map((ax) => ({ key: `anexo_${ax}`, value_json: TAB.anexos[ax] })),
  ]
}

describe('S9c-c · loader — round-trip parameter_set → TabelaSimples', () => {
  it('remonta exatamente a fixture (o seed 0258 espelha a fixture)', () => {
    expect(montarTabelaSimples(rowsFrom())).toEqual(TAB)
  })
  it('ordem das linhas não importa', () => {
    expect(montarTabelaSimples([...rowsFrom()].reverse())).toEqual(TAB)
  })
  it('integração loader→calculadora: tabela carregada dá o mesmo DAS (Comércio 4ª = 8.450,00)', async () => {
    const tab = await carregarTabelaSimples(async () => rowsFrom())
    const r = calcularSimples(tab, {
      anexo: 'I', rbt12: Money.fromDecimalString('1000000.00'), receitaMes: Money.fromDecimalString('100000.00'),
    })
    expect(r.das).toBe('8450.00')
  })
  it('code default é o do Simples 2018', () => {
    expect(SIMPLES_PARAMETER_SET_CODE).toBe('SIMPLES-NACIONAL-2018')
  })
})

describe('S9c-c · loader — falha ALTO em dado incompleto/malformado', () => {
  it('parametros ausente', () => {
    expect(() => montarTabelaSimples(rowsFrom().filter((r) => r.key !== 'parametros'))).toThrow(/parametros/)
  })
  it('um anexo ausente', () => {
    expect(() => montarTabelaSimples(rowsFrom().filter((r) => r.key !== 'anexo_IV'))).toThrow(/anexo_IV ausente/)
  })
  it('anexo com campo "anexo" trocado (I rotulado como II)', () => {
    const rows = rowsFrom().map((r) =>
      r.key === 'anexo_I' ? { key: 'anexo_I', value_json: { ...TAB.anexos.I, anexo: 'II' } } : r)
    expect(() => montarTabelaSimples(rows)).toThrow(/esperado I/)
  })
  it('parametros sem tetoRbt12', () => {
    const rows = rowsFrom().map((r) =>
      r.key === 'parametros' ? { key: 'parametros', value_json: { sublimiteIcmsIss: '3600000.00', fatorRLimiar: '0.28' } } : r)
    expect(() => montarTabelaSimples(rows)).toThrow(/tetoRbt12/)
  })
  it('carregarTabelaSimples com fetch vazio → falha ALTO', async () => {
    await expect(carregarTabelaSimples(async () => [])).rejects.toThrow(TabelaSimplesInvalida)
  })

  // F2: interior das faixas/tetoIss validado no LOAD (não estoura tarde na calculadora)
  it('aliquotaNominal como NÚMERO (não string) → falha ALTO no load', () => {
    const anexoI = TAB.anexos.I
    const ruim: unknown = { ...anexoI, faixas: [{ ...anexoI.faixas[0], aliquotaNominal: 0.04 }, ...anexoI.faixas.slice(1)] }
    const rows = rowsFrom().map((r) => (r.key === 'anexo_I' ? { key: 'anexo_I', value_json: ruim } : r))
    expect(() => montarTabelaSimples(rows)).toThrow(/aliquotaNominal/)
  })
  it('repartição de uma faixa sem um tributo → falha ALTO no load', () => {
    const anexoI = TAB.anexos.I
    const ruim: unknown = { ...anexoI, faixas: [{ ...anexoI.faixas[0], reparticao: { IRPJ: '0.055' } }, ...anexoI.faixas.slice(1)] }
    const rows = rowsFrom().map((r) => (r.key === 'anexo_I' ? { key: 'anexo_I', value_json: ruim } : r))
    expect(() => montarTabelaSimples(rows)).toThrow(/repartição sem/)
  })
  it('tetoIss.coefExcedente com valor não-string → falha ALTO no load', () => {
    const anexoIII = TAB.anexos.III
    const ruim: unknown = {
      ...anexoIII,
      tetoIss: { faixa: 5, limiarAliquotaEfetiva: '0.149', issEfetivoFixo: '0.05', coefExcedente: { IRPJ: 0.0602 } },
    }
    const rows = rowsFrom().map((r) => (r.key === 'anexo_III' ? { key: 'anexo_III', value_json: ruim } : r))
    expect(() => montarTabelaSimples(rows)).toThrow(/coefExcedente/)
  })
  // F3: chave duplicada (parameter_set com >1 versão publicada) → ambiguidade falha alto
  it('chave duplicada (ex.: dois anexo_I) → falha ALTO', () => {
    const rows = [...rowsFrom(), { key: 'anexo_I', value_json: TAB.anexos.I }]
    expect(() => montarTabelaSimples(rows)).toThrow(/duplicada/)
  })
})

describe('S9c-c · consistência SEED 0258 (SQL) ↔ fixture (TS)', () => {
  // Fecha o buraco: fixture e seed vêm de scripts diferentes (mesma fonte canônica). Aqui lemos o VALUE_JSON
  // real do 0258, remontamos via loader e provamos que é IDÊNTICO à fixture — sem isso, um drift entre os
  // dois geradores passaria despercebido.
  it('o value_json gravado pelo 0258 remonta exatamente a fixture', () => {
    const sql = fs.readFileSync(
      path.join(__dirname, '../..', 'db/migrations/0009_seed_simples_2018.sql'),
      'utf-8',
    )
    const re = /'([a-zA-Z_]+)',\s*\d+,\s*\$j\$([\s\S]*?)\$j\$::jsonb/g
    const rows: ParameterValueRow[] = []
    let m: RegExpExecArray | null
    while ((m = re.exec(sql)) !== null) rows.push({ key: m[1], value_json: JSON.parse(m[2]) })
    expect(rows).toHaveLength(6) // parametros + anexo_I..V
    expect(montarTabelaSimples(rows)).toEqual(TAB)
  })
})
