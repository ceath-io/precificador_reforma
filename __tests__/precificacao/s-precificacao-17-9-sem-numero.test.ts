/**
 * §17.9 — AS DUAS AUSÊNCIAS DE NÚMERO NÃO PODEM SER DESENHADAS IGUAIS.
 *
 * O defeito que originou este arquivo apareceu no primeiro uso real depois da 5b: o Mauro abriu a
 * tela, viu o bloco âmbar de alerta em 2029-2033 e reportou como ERRO. Ele leu certo o que estava
 * desenhado — a tela usava a MESMA aparência para:
 *
 *   · `falha`          a Calculadora caiu / natureza não suportada → defeito, pede ação, tem de gritar
 *   · `aguardando_lei` o Senado não fixou a alíquota do ano (§17.4) → não é defeito, não há o que fazer
 *
 * E, com cinco anos bloqueados, repetia a mesma frase cinco vezes. Painel de alerta para um estado
 * que é normal é o jeito mais rápido de ensinar alguém a ignorar alerta de verdade.
 *
 * O que este arquivo protege, e que é fácil quebrar sem perceber:
 *  1. a causa vem do DADO (`ColunaDTO.causa`), nunca de casar o texto do motivo;
 *  2. AUSÊNCIA de causa é `falha` — o lado que grita (snapshot velho não tem o campo);
 *  3. anos vizinhos de MESMA causa agrupam; um ano que FALHOU no meio NÃO é absorvido pelo grupo.
 */
import { causaSemNumero, spansDeSemNumero } from '@/app/(app)/precificacao/_lib/resultado-linhas'
import type { ColunaDTO } from '@/app/(app)/precificacao/_lib/types'

const ok = (ano: number): ColunaDTO => ({ lado: 'reforma', ano, preco: { totalNota: '100,00' } } as ColunaDTO)
const aguardando = (ano: number): ColunaDTO =>
  ({ lado: 'reforma', ano, erro: true, motivo: 'A alíquota ... não foi fixada', causa: 'aguardando_lei' } as ColunaDTO)
const falhou = (ano: number): ColunaDTO =>
  ({ lado: 'reforma', ano, erro: true, motivo: 'calculadora-rtc 500', causa: 'falha' } as ColunaDTO)
const erroSemCausa = (ano: number): ColunaDTO =>
  ({ lado: 'reforma', ano, erro: true, motivo: 'snapshot antigo' } as ColunaDTO)

describe('§17.9 — a causa vem do dado, e a ausência é o lado que grita', () => {
  it('coluna com número não tem causa nenhuma', () => {
    expect(causaSemNumero(ok(2027))).toBeNull()
  })

  it('distingue o ano que aguarda a lei do ano que falhou', () => {
    expect(causaSemNumero(aguardando(2030))).toBe('aguardando_lei')
    expect(causaSemNumero(falhou(2030))).toBe('falha')
  })

  it('erro SEM causa (snapshot gravado antes da §17.9) conta como FALHA, não como espera', () => {
    // O padrão tem de ser o que grita: assumir "aguardando lei" afirmaria, sem base, que não houve
    // defeito — e um snapshot velho de um ano que realmente quebrou passaria a parecer normal.
    expect(causaSemNumero(erroSemCausa(2031))).toBe('falha')
  })

  it('não olha para o TEXTO do motivo — mensagem é redação e muda', () => {
    // mesma frase de "aguardando lei", mas marcada como falha no dado: vale o dado.
    const enganoso = { ...aguardando(2030), causa: 'falha' } as ColunaDTO
    expect(causaSemNumero(enganoso)).toBe('falha')
  })
})

describe('§17.9 — agrupamento de anos vizinhos', () => {
  it('2029-2033 bloqueados viram UMA célula de cinco colunas', () => {
    const colunas = [ok(2026), ok(2027), ok(2028), aguardando(2029), aguardando(2030), aguardando(2031), aguardando(2032), aguardando(2033)]
    expect(spansDeSemNumero(colunas)).toEqual([1, 1, 1, 5, 0, 0, 0, 0])
  })

  it('tabela inteira calculada: nenhum agrupamento, todo mundo span 1', () => {
    const colunas = [ok(2026), ok(2027), ok(2028)]
    expect(spansDeSemNumero(colunas)).toEqual([1, 1, 1])
  })

  it('UM ano que falhou NO MEIO dos que aguardam não é absorvido pelo grupo', () => {
    // Este é o caso que justifica agrupar por CAUSA e não por "não tem número": se o 2031 caísse
    // dentro do bloco neutro, um defeito real ficaria escondido atrás de "está tudo normal".
    const colunas = [ok(2028), aguardando(2029), aguardando(2030), falhou(2031), aguardando(2032), aguardando(2033)]
    expect(spansDeSemNumero(colunas)).toEqual([1, 2, 0, 1, 2, 0])
  })

  it('dois anos que falharam lado a lado agrupam entre si — mas nunca com os que aguardam', () => {
    const colunas = [falhou(2029), falhou(2030), aguardando(2031), aguardando(2032)]
    expect(spansDeSemNumero(colunas)).toEqual([2, 0, 2, 0])
  })

  it('a soma dos spans fecha o número de colunas — nenhuma coluna some nem é desenhada 2x', () => {
    // Invariante do layout: se isto falhar, a tabela desalinha (célula a mais ou a menos na linha).
    const colunas = [ok(2026), aguardando(2027), falhou(2028), aguardando(2029), aguardando(2030)]
    const spans = spansDeSemNumero(colunas)
    expect(spans.reduce((a, b) => a + b, 0)).toBe(colunas.length)
  })

  it('bloqueio logo na primeira coluna também agrupa', () => {
    const colunas = [aguardando(2029), aguardando(2030), ok(2031)]
    expect(spansDeSemNumero(colunas)).toEqual([2, 0, 1])
  })
})
