/**
 * Projeção da Reforma ano-a-ano. O `calc` (chamada real à Calculadora oficial) é INJETADO, então testamos a
 * orquestração sem rede: uma chamada por ano, com a data daquele ano; ordena por ano; um ano que falha vira
 * linha `erro` sem derrubar os demais.
 */
import {
  projetarReforma, dataFatoGerador, ANOS_REFORMA, ProjecaoReformaInvalida,
  type OperacaoBaseReforma,
} from '@/lib/fiscal/motor/reforma-projecao'
import type { OperacaoRTC, ResultadoRTC } from '@/lib/fiscal/motor/reforma-rtc'

const OP: OperacaoBaseReforma = {
  municipio: 4204202,
  itens: [{ numero: 1, cClassTrib: '000001', cst: '000', baseCalculo: 1000 }],
}

// calc fake: cada CAMPO leva um marcador DISTINTO derivado do ano — prova que a data certa chegou E que o
// mapeamento campo-a-campo (inclusive aliquotas) foi preservado (dropar/trocar um campo quebra a asserção).
function calcFake(recebidas: OperacaoRTC[]): (o: OperacaoRTC) => Promise<ResultadoRTC> {
  return async (o) => {
    recebidas.push(o)
    const ano = o.dataHoraEmissao.slice(0, 4)
    return {
      baseCalculo: `${ano}.01`, vIBS: `${ano}.11`, vIBSUF: `${ano}.22`, vIBSMun: `${ano}.33`,
      vCBS: `${ano}.44`, total: `${ano}.55`, aliquotas: { pIBSUF: `${ano}.1`, pIBSMun: `${ano}.2`, pCBS: `${ano}.3` },
    }
  }
}

describe('reforma · dataFatoGerador', () => {
  it('usa 01/06 meio-dia no fuso -03:00', () => {
    expect(dataFatoGerador(2030)).toBe('2030-06-01T12:00:00-03:00')
  })
})

describe('reforma · projetarReforma', () => {
  it('chama a calculadora uma vez por ano, com a data de cada ano, e ordena por ano', async () => {
    const recebidas: OperacaoRTC[] = []
    const proj = await projetarReforma(OP, ANOS_REFORMA, calcFake(recebidas))
    expect(proj.linhas.map((l) => l.ano)).toEqual([...ANOS_REFORMA])
    expect(recebidas).toHaveLength(ANOS_REFORMA.length)
    // cada chamada levou a base original + a data do seu ano
    for (const ano of ANOS_REFORMA) {
      const chamada = recebidas.find((o) => o.dataHoraEmissao === dataFatoGerador(ano))
      expect(chamada?.municipio).toBe(4204202)
      expect(chamada?.itens[0]?.baseCalculo).toBe(1000)
    }
    // cada CAMPO da linha é mapeado do resultado do calc (data correta + mapeamento preservado)
    for (const l of proj.linhas) {
      expect(l.erro).toBe(false)
      expect(l.baseCalculo).toBe(`${l.ano}.01`)
      expect(l.vIBS).toBe(`${l.ano}.11`)
      expect(l.vIBSUF).toBe(`${l.ano}.22`)
      expect(l.vIBSMun).toBe(`${l.ano}.33`)
      expect(l.vCBS).toBe(`${l.ano}.44`)
      expect(l.total).toBe(`${l.ano}.55`)
      expect(l.aliquotas).toEqual({ pIBSUF: `${l.ano}.1`, pIBSMun: `${l.ano}.2`, pCBS: `${l.ano}.3` })
    }
  })

  it('ordena mesmo com anos fora de ordem', async () => {
    const proj = await projetarReforma(OP, [2033, 2026, 2030], calcFake([]))
    expect(proj.linhas.map((l) => l.ano)).toEqual([2026, 2030, 2033])
  })

  it('um ano que falha vira linha erro, sem derrubar os demais', async () => {
    const calc = async (o: OperacaoRTC): Promise<ResultadoRTC> => {
      if (o.dataHoraEmissao.startsWith('2028')) throw new Error('API fora do ar')
      return {
        baseCalculo: '1000.00', vIBS: '10.00', vIBSUF: '0.00', vIBSMun: '0.00',
        vCBS: '5.00', total: '15.00',
      }
    }
    const proj = await projetarReforma(OP, [2027, 2028, 2029], calc)
    const l2028 = proj.linhas.find((l) => l.ano === 2028)!
    expect(l2028.erro).toBe(true)
    expect(l2028.total).toBeUndefined()
    expect(l2028.motivo).toContain('API fora do ar') // o PORQUÊ é preservado (não some no catch)
    // os outros anos vieram normalmente
    expect(proj.linhas.filter((l) => !l.erro).map((l) => l.ano)).toEqual([2027, 2029])
    expect(proj.linhas.find((l) => l.ano === 2027)?.total).toBe('15.00')
  })

  it('sem anos → falha alto', async () => {
    await expect(projetarReforma(OP, [], calcFake([]))).rejects.toThrow(ProjecaoReformaInvalida)
  })
})
