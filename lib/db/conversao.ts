// Conversão de tipos do Postgres na fronteira — a MESMA função para o `pg` (produção) e o PGlite (testes),
// para que o código testado veja exatamente as formas que verá em produção.
//
// Pura e idempotente de propósito: em desenvolvimento o Next recarrega módulos, e um parser que
// "embrulha o parser anterior" passa a embrulhar a si mesmo na segunda carga (foi o defeito encontrado
// no primeiro uso real: `parseTimestamp(...).toISOString is not a function`).

/**
 * timestamptz/timestamp em texto do Postgres → ISO 8601 em UTC.
 *   '2026-11-03 13:15:00.123456+00'    → '2026-11-03T13:15:00.123Z'
 *   '2026-11-03 10:15:00-03'           → '2026-11-03T13:15:00.000Z'
 *   '2026-11-03 13:15:00' (sem fuso)   → tratado como UTC
 * 'infinity'/'-infinity' passam como vieram (não há instante para converter).
 */
export function isoDeTimestamp(v: string): string {
  if (v === 'infinity' || v === '-infinity') return v
  const m = /^(\d{4,}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})(?:\.(\d+))?(?:Z|([+-]\d{2})(?::?(\d{2}))?(?::?(\d{2}))?)?$/.exec(v)
  if (!m) throw new Error(`timestamp em formato inesperado: ${v}`)
  const [, data, hora, frac = '', offH, offM = '00'] = m
  const ms = (frac + '000').slice(0, 3)
  const fuso = offH ? `${offH}:${offM}` : 'Z'
  const d = new Date(`${data}T${hora}.${ms}${fuso}`)
  if (Number.isNaN(d.getTime())) throw new Error(`timestamp inválido: ${v}`)
  return d.toISOString()
}
