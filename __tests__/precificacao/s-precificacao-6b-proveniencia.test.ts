/**
 * QUAL premissa mudou (spec v2 §19, fatia 6b).
 *
 * A §18.6 previu esta fatia como "exige migration". O recon derrubou isso: cada regra já grava
 * `ruleVersion = "code@version"` dentro de `colunas_json[].regras[]` DESDE A 1a — terceira vez nesta
 * frente que o dado estava guardado e ninguém lia.
 *
 * O buraco real era outro e ficava na premissa que mais importa: as alíquotas nominais de IBS/CBS (a
 * única do catálogo que é CENÁRIO em vez de lei) não deixavam rastro — o resolver calculava o
 * ruleVersion e ele morria na função.
 *
 * O que este arquivo protege:
 *  1. A COMPARAÇÃO É POR ANO. Global daria falso positivo garantido no dado real (ver o teste).
 *  2. Nomear quando dá; admitir a inferência quando não dá (§19.4).
 *  3. Código de set desconhecido aparece CRU — seed novo não pode virar silêncio.
 */
import {
  explicarPremissa, montarHistorico, nomeDoSet, partirRuleVersion, premissasQueMudaram,
} from '@/app/(app)/precificacao/_lib/historico'
import type { ColunaDTO, ResultadoDTO } from '@/app/(app)/precificacao/_lib/types'

const PRESUMIDO = 'PRECIFICACAO-TRIBUTOS-COMERCIO-PRESUMIDO'
const NOMINAIS = 'PRECIFICACAO-ALIQUOTAS-NOMINAIS-IBSCBS'

function ano(n: number, o: { set?: string; nominais?: string; total?: string } = {}): ColunaDTO {
  return {
    lado: 'reforma',
    ano: n,
    preco: { totalNota: o.total ?? '287.39' },
    regras: [{ codigo: 'ICMS', aliquotaPct: '17,00', modo: 'INCLUDED', ruleVersion: o.set ?? `${PRESUMIDO}@1` }],
    ...(o.nominais ? { premissaAliquotasNominais: o.nominais } : {}),
  } as ColunaDTO
}
const anoSemNumero = (n: number): ColunaDTO =>
  ({ lado: 'reforma', ano: n, erro: true, causa: 'aguardando_lei', motivo: 'Senado' } as ColunaDTO)

function calc(anos: ColunaDTO[], o: { hash?: string; motor?: string } = {}): ResultadoDTO {
  return {
    id: 'r', calculatedAt: '2026-09-16T00:00:00Z',
    engineVersion: o.motor ?? 'preco-operacao-5b', inputHash: o.hash ?? 'h1',
    hoje: { lado: 'hoje', preco: { totalNota: '291.12' } } as ColunaDTO,
    anos, avisos: [],
  } as ResultadoDTO
}

describe('§19.2 — a comparação é por ANO, e o dado real prova por quê', () => {
  it('ano que PAROU de calcular não vira "premissa removida"', () => {
    // O caso real: 08-set usou as versions @1..@7 (8 anos calculando); 15-set usou @1,@2 (2029-2033
    // pararam, §17.4). Um diff GLOBAL diria "saíram @3..@7" — e não saiu premissa nenhuma.
    const antes = calc([
      ano(2027, { set: `${PRESUMIDO}@1` }), ano(2028, { set: `${PRESUMIDO}@2` }),
      ano(2029, { set: `${PRESUMIDO}@3` }), ano(2030, { set: `${PRESUMIDO}@4` }),
    ])
    const agora = calc([
      ano(2027, { set: `${PRESUMIDO}@1` }), ano(2028, { set: `${PRESUMIDO}@2` }),
      anoSemNumero(2029), anoSemNumero(2030),
    ])
    expect(premissasQueMudaram(agora, antes)).toEqual([])
  })

  it('ano que VOLTOU a calcular também não inventa mudança', () => {
    const antes = calc([ano(2027, { set: `${PRESUMIDO}@1` }), anoSemNumero(2029)])
    const agora = calc([ano(2027, { set: `${PRESUMIDO}@1` }), ano(2029, { set: `${PRESUMIDO}@3` })])
    expect(premissasQueMudaram(agora, antes)).toEqual([])
  })

  it('versão diferente NO MESMO ano é mudança de verdade, e é nomeada', () => {
    const antes = calc([ano(2027, { set: `${PRESUMIDO}@1` })])
    const agora = calc([ano(2027, { set: `${PRESUMIDO}@2` })])
    expect(premissasQueMudaram(agora, antes)).toEqual([
      { ano: 2027, code: PRESUMIDO, nome: 'Tributos — comércio, Lucro Presumido', de: '1', para: '2' },
    ])
  })

  it('set que NÃO existia naquele ano antes não é reportado — é ruído, não troca de versão', () => {
    const antes = calc([ano(2027, {})])
    const agora = calc([ano(2027, { nominais: `${NOMINAIS}@1` })])
    expect(premissasQueMudaram(agora, antes)).toEqual([])
  })
})

describe('§19.1 — a premissa nominal, que era a única sem rastro', () => {
  it('troca de version das alíquotas nominais é detectada e nomeada', () => {
    // O cenário que a fatia existe para cobrir: o Senado publica, o catálogo ganha a version 3, o preço
    // de 2027 muda — e o histórico agora sabe dizer exatamente isso.
    const antes = calc([ano(2027, { nominais: `${NOMINAIS}@2`, total: '287.39' })])
    const agora = calc([ano(2027, { nominais: `${NOMINAIS}@3`, total: '299.00' })])
    expect(premissasQueMudaram(agora, antes)).toEqual([
      { ano: 2027, code: NOMINAIS, nome: 'Alíquotas nominais de IBS/CBS', de: '2', para: '3' },
    ])
  })

  it('ela NÃO entra em regras[] — o PDF filtra aquele array por código e vazaria para o cliente', () => {
    const c = ano(2027, { nominais: `${NOMINAIS}@2` })
    expect((c.regras ?? []).map((r) => r.ruleVersion)).not.toContain(`${NOMINAIS}@2`)
    expect(c.premissaAliquotasNominais).toBe(`${NOMINAIS}@2`)
  })
})

describe('§19.3/§19.4 — o texto: nomear quando dá, admitir quando não dá', () => {
  it('nomeia o set, as duas versões e o ano', () => {
    const t = explicarPremissa([
      { ano: 2027, code: NOMINAIS, nome: 'Alíquotas nominais de IBS/CBS', de: '2', para: '3' },
    ])
    expect(t).toBe('Alíquotas nominais de IBS/CBS: versão 2 → 3 (em 2027)')
  })

  it('sem nenhuma versão diferente, MANTÉM o texto de inferência por eliminação', () => {
    // Caso real: a própria Calculadora oficial mudou o cálculo dela sem avisar (15-set). Trocar
    // honestidade por certeza aqui seria pior que não ter a fatia.
    expect(explicarPremissa([])).toMatch(/eliminação|não guarda qual versão do catálogo/)
  })

  it('código sem nome no de-para aparece CRU — seed novo não vira silêncio', () => {
    expect(nomeDoSet('PRECIFICACAO-ALGO-QUE-AINDA-NAO-EXISTE')).toBe('PRECIFICACAO-ALGO-QUE-AINDA-NAO-EXISTE')
  })

  it('ruleVersion mal formado não explode: vira code inteiro e versão nula', () => {
    expect(partirRuleVersion('SEM-ARROBA')).toEqual({ code: 'SEM-ARROBA', version: null })
    expect(partirRuleVersion('COM@MUITOS@3')).toEqual({ code: 'COM@MUITOS', version: '3' })
  })
})

describe('§19 — a ligação com o histórico (§18)', () => {
  const antes = calc([ano(2027, { set: `${PRESUMIDO}@1` })], { hash: 'h', motor: 'preco-operacao-5b' })
  const agora = calc([ano(2027, { set: `${PRESUMIDO}@2`, total: '300.00' })], { hash: 'h', motor: 'preco-operacao-5b' })

  it('mudança de premissa chega à linha do histórico já nomeada', () => {
    const l = montarHistorico([agora, antes], 'h')
    expect(l[0].veredito).toBe('premissa_mudou')
    expect(l[0].mudancasDePremissa).toHaveLength(1)
    expect(l[0].mudancasDePremissa[0].nome).toBe('Tributos — comércio, Lucro Presumido')
  })

  it('nos OUTROS vereditos a lista vem vazia — versão ali sugeriria causa errada', () => {
    // Num caso editado, a versão do catálogo pode ter mudado junto e não explica nada: quem mudou o
    // número foi a pessoa. Listar set ali mandaria o contador investigar o catálogo à toa.
    const editado = calc([ano(2027, { set: `${PRESUMIDO}@2` })], { hash: 'OUTRO' })
    const l = montarHistorico([editado, antes], 'OUTRO')
    expect(l[0].veredito).toBe('caso_editado')
    expect(l[0].mudancasDePremissa).toEqual([])
  })

  it('REGRESSÃO: snapshot antigo, sem o campo novo, não quebra a comparação', () => {
    const velho = calc([{ lado: 'reforma', ano: 2027, preco: { totalNota: '287.39' } } as ColunaDTO], { hash: 'h' })
    const novo = calc([ano(2027, { nominais: `${NOMINAIS}@2`, total: '290.00' })], { hash: 'h' })
    expect(() => montarHistorico([novo, velho], 'h')).not.toThrow()
    expect(premissasQueMudaram(novo, velho)).toEqual([])
  })
})
