/**
 * Conector RTC (Calculadora oficial IBS/CBS) — parte PURA. Testa o payload do regime-geral e o parse da
 * resposta REAL da API piloto (base R$1.000, ano 2030 via dataHoraEmissao): IBS 37 / CBS 85.
 */
import {
  montarPayloadRegimeGeral, parseRegimeGeral, RtcRespostaInvalida, CALCULADORA_RTC_VERSAO,
} from '@/lib/fiscal/motor/reforma-rtc'

// Resposta REAL capturada da API piloto (regime-geral, base 1000, 2030) — memórias omitidas por brevidade.
const RESPOSTA_2030 = {
  objetos: [{
    nObj: 1,
    tribCalc: {
      IBSCBS: {
        CST: '000', cClassTrib: '000001',
        gIBSCBS: {
          vBC: '1000.00',
          gIBSUF: { pIBSUF: '3.20', vIBSUF: '32.00' },
          gIBSMun: { pIBSMun: '0.50', vIBSMun: '5.00' },
          vIBS: '37.00',
          gCBS: { pCBS: '8.50', vCBS: '85.00' },
        },
      },
    },
  }],
  total: {
    tribCalc: {
      IBSCBSTot: {
        vBCIBSCBS: '1000.00',
        gIBS: {
          gIBSUF: { vDif: '0.00', vDevTrib: '0.00', vIBSUF: '32.00' },
          gIBSMun: { vDif: '0.00', vDevTrib: '0.00', vIBSMun: '5.00' },
          vIBS: '37.00', vCredPres: '0.00', vCredPresCondSus: '0.00',
        },
        gCBS: { vDif: '0.00', vDevTrib: '0.00', vCBS: '85.00', vCredPres: '0.00', vCredPresCondSus: '0.00' },
      },
    },
  },
}

describe('RTC · montarPayloadRegimeGeral', () => {
  it('monta o corpo com versao/municipio/id/dataHoraEmissao + itens', () => {
    const p = montarPayloadRegimeGeral({
      municipio: 4204202, dataHoraEmissao: '2030-06-01T12:00:00-03:00',
      itens: [{ numero: 1, cClassTrib: '000001', cst: '000', baseCalculo: 1000 }],
    })
    expect(p.versao).toBe(CALCULADORA_RTC_VERSAO)
    expect(p.municipio).toBe(4204202)
    expect(p.id).toBe('op1') // default
    expect(p.dataHoraEmissao).toBe('2030-06-01T12:00:00-03:00')
    expect((p.itens as unknown[])).toHaveLength(1)
    expect((p.itens as Array<Record<string, unknown>>)[0]).toEqual({ numero: 1, cClassTrib: '000001', cst: '000', baseCalculo: 1000 })
  })
})

describe('RTC · parseRegimeGeral', () => {
  it('extrai os totais IBS/CBS da resposta real (2030)', () => {
    const r = parseRegimeGeral(RESPOSTA_2030)
    expect(r.baseCalculo).toBe('1000.00')
    expect(r.vIBSUF).toBe('32.00')
    expect(r.vIBSMun).toBe('5.00')
    expect(r.vIBS).toBe('37.00')
    expect(r.vCBS).toBe('85.00')
    expect(r.total).toBe('122.00') // 37 + 85
    expect(r.aliquotas).toEqual({ pIBSUF: '3.20', pIBSMun: '0.50', pCBS: '8.50' })
  })

  it('resposta malformada (sem IBSCBSTot ou sem campos) → falha ALTO', () => {
    expect(() => parseRegimeGeral({})).toThrow(RtcRespostaInvalida)
    expect(() => parseRegimeGeral({ total: { tribCalc: { IBSCBSTot: {} } } })).toThrow(RtcRespostaInvalida)
    expect(() => parseRegimeGeral(null)).toThrow(RtcRespostaInvalida)
  })
})
