/**
 * Conversão de timestamp na fronteira do banco — e a regressão do PRIMEIRO USO REAL: o parser antigo
 * embrulhava `types.getTypeParser(1184)`; quando o Next recarregava o módulo, ele passava a embrulhar a si
 * mesmo e toda leitura de data quebrava (`parseTimestamp(...).toISOString is not a function`). Nenhum teste
 * com PGlite pegava, porque o PGlite usava outro parser. Agora os dois usam a MESMA função.
 */
import { types } from 'pg'
import { isoDeTimestamp } from '@/lib/db/conversao'

describe('isoDeTimestamp', () => {
  it.each([
    ['2026-11-03 13:15:00.123456+00', '2026-11-03T13:15:00.123Z'],
    ['2026-11-03 10:15:00-03', '2026-11-03T13:15:00.000Z'],
    ['2026-11-03 10:15:00.5-03:00', '2026-11-03T13:15:00.500Z'],
    ['2026-11-03 18:45:00+05:30', '2026-11-03T13:15:00.000Z'],
    ['2026-11-03 13:15:00', '2026-11-03T13:15:00.000Z'],
    ['2026-11-03T13:15:00Z'.replace('Z', '+00'), '2026-11-03T13:15:00.000Z'],
  ])('%s → %s', (entrada, esperado) => {
    expect(isoDeTimestamp(entrada)).toBe(esperado)
  })

  it('infinity passa intacto; lixo é erro alto (nunca data inventada)', () => {
    expect(isoDeTimestamp('infinity')).toBe('infinity')
    expect(() => isoDeTimestamp('ontem')).toThrow(/formato inesperado/)
  })

  it("aceita o 'Z' de UTC (saída ISO não quebra quem relê)", () => {
    expect(isoDeTimestamp('2026-11-03T13:15:00Z')).toBe('2026-11-03T13:15:00.000Z')
  })
})

describe('lib/db/pg registra o parser sem depender do parser anterior (recarga de módulo)', () => {
  it('registrar DUAS vezes (o que a recarga do Next faz) mantém timestamptz como ISO', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { registrarConversores } = require('@/lib/db/pg') as typeof import('@/lib/db/pg')
    registrarConversores(types)
    registrarConversores(types)
    const parser = types.getTypeParser(1184) as (v: string) => unknown
    expect(parser('2026-11-03 10:15:00-03')).toBe('2026-11-03T13:15:00.000Z')
    expect((types.getTypeParser(1082) as (v: string) => unknown)('2026-11-03')).toBe('2026-11-03')
  })
})
