/**
 * Precificação por operação (spec v2) — helpers do SIMPLES p/ precificar (repartição da faixa, AC-103) e IBS/CBS
 * SEPARADOS a partir da resposta da Calculadora (§5.2/§6). Âncoras à mão (fixture TABELA_SIMPLES_2018, Anexo I):
 *   RBT12 1.000.000 → 4ª faixa: (1.000.000 × 10,7% − 22.500) ÷ 1.000.000 = 8,45%; repartição ICMS 33,5% +
 *   PIS 2,76% + COFINS 12,74% = 49% ⇒ parcelas 0,0283075 + 0,0023322 + 0,0107653 = 0,041405 (soma EXATA em
 *   scaled — nunca re-arredondar); o que fica no DAS por fora em 2033 = 8,45% − 4,1405% = 4,3095%.
 *   RBT12 4.000.000 (> sublimite 3,6M, ≤ teto 4,8M) → 6ª faixa: (4M × 19% − 378.000) ÷ 4M = 9,55%; ICMS
 *   FORA do DAS (repartição 0) + flag `sublimiteExcedido`.
 *   S3 (§14.3): parcela de ISS dos Anexos III/IV/V — Anexo III faixa 3 (RBT12 500k) efetiva 9,972%, ISS
 *   0,032409; teto ISS da 5ª faixa trava a parcela em 0,05 (AC-304); 6ª faixa → ISS fora do DAS (0).
 *   Calculadora (resposta REAL da API piloto, regime-geral 2030, base 1.000 — ver reforma-rtc.test.ts):
 *   IBS 37 → 3,7%; CBS 85 → 8,5%; total 12,2%.
 */
import { aliquotasSimplesPrecificacao } from '@/lib/fiscal/motor/preco-operacao/simples'
import { aliquotasDeResultadoRTC, IbsCbsInvalido } from '@/lib/fiscal/motor/preco-operacao/ibscbs'
import { SimplesInputInvalido } from '@/lib/fiscal/motor/regimes/simples'
import { parseRegimeGeral } from '@/lib/fiscal/motor/reforma-rtc'
import type { ResultadoRTC } from '@/lib/fiscal/motor/reforma-rtc'
import { Money, Rate } from '@/lib/fiscal/motor/money'
import { TABELA_SIMPLES_2018 as TAB } from './_fixtures/simples-2018'

const m = (s: string) => Money.fromDecimalString(s)
const r = (s: string) => Rate.fromFractionString(s)

describe('preco-operacao · aliquotasSimplesPrecificacao (AC-103 — DAS + repartição da faixa)', () => {
  it('Anexo I, RBT12 1.000.000 → 4ª faixa, DAS efetivo 8,45%, sublimite não excedido', () => {
    const a = aliquotasSimplesPrecificacao(TAB, 'I', m('1000000.00'))
    expect(a.faixa).toBe(4)
    expect(a.aliqEfetiva.scaled).toBe(r('0.0845').scaled)
    expect(a.sublimiteExcedido).toBe(false)
  })

  it('parcelas ICMS/PIS/COFINS = alíquota efetiva × repartição (1 arredondamento cada); soma exata = 4,1405%', () => {
    const a = aliquotasSimplesPrecificacao(TAB, 'I', m('1000000.00'))
    expect(a.parcelaIcms.scaled).toBe(r('0.0283075').scaled) // 8,45% × 33,5%
    expect(a.parcelaPis.scaled).toBe(r('0.0023322').scaled) // 8,45% × 2,76%
    expect(a.parcelaCofins.scaled).toBe(r('0.0107653').scaled) // 8,45% × 12,74%
    const saemDoDas = a.parcelaIcms.scaled + a.parcelaPis.scaled + a.parcelaCofins.scaled
    expect(saemDoDas).toBe(r('0.041405').scaled)
    // Simples por fora em 2033 (tudo que sai já saiu): DAS − parcela = 4,3095% — subtração exata em scaled
    expect(a.aliqEfetiva.scaled - saemDoDas).toBe(r('0.043095').scaled)
  })

  it('RBT12 acima do sublimite (4.000.000, dentro do teto) → 6ª faixa: parcela ICMS = 0 e sublimiteExcedido', () => {
    const a = aliquotasSimplesPrecificacao(TAB, 'I', m('4000000.00'))
    expect(a.faixa).toBe(6)
    expect(a.sublimiteExcedido).toBe(true)
    expect(a.aliqEfetiva.scaled).toBe(r('0.0955').scaled)
    expect(a.parcelaIcms.scaled).toBe(BigInt(0)) // ICMS recolhido FORA do DAS (LC 123 art. 13-A)
    // PIS/COFINS continuam dentro do DAS
    expect(a.parcelaPis.scaled > BigInt(0)).toBe(true)
    expect(a.parcelaCofins.scaled > BigInt(0)).toBe(true)
  })

  it('anexo SEM ICMS na repartição (III, serviços) → parcela ICMS 0 sem lançar; PIS/COFINS presentes', () => {
    const a = aliquotasSimplesPrecificacao(TAB, 'III', m('500000.00'))
    expect(a.faixa).toBe(3)
    expect(a.parcelaIcms.scaled).toBe(BigInt(0))
    expect(a.parcelaPis.scaled > BigInt(0)).toBe(true)
    expect(a.parcelaCofins.scaled > BigInt(0)).toBe(true)
  })

  it('a alíquota não depende de arredondamento intermediário: 2ª faixa (RBT12 300.000) = (300.000×7,3% − 5.940) ÷ 300.000', () => {
    const a = aliquotasSimplesPrecificacao(TAB, 'I', m('300000.00'))
    expect(a.faixa).toBe(2)
    expect(a.aliqEfetiva.scaled).toBe(r('0.0532').scaled) // (21.900 − 5.940) ÷ 300.000
    expect(a.parcelaIcms.scaled).toBe(r('0.018088').scaled) // 5,32% × 34%
  })

  it('erros do motor PROPAGAM (RBT12 acima da última faixa / negativo) — sem fallback silencioso', () => {
    expect(() => aliquotasSimplesPrecificacao(TAB, 'I', m('5000000.00'))).toThrow(SimplesInputInvalido)
    expect(() => aliquotasSimplesPrecificacao(TAB, 'I', m('-1.00'))).toThrow(SimplesInputInvalido)
  })
})

describe('S2 §13.3 — parcela de IPI da repartição (Anexo II; sai do DAS por-fora em corte seco 2027+)', () => {
  it('Anexo II, RBT12 1.000.000 → 4ª faixa: efetiva 8,95% e parcela IPI = 8,95% × 7,5% = 0,0067125', () => {
    // (1.000.000 × 11,2% − 22.500) ÷ 1.000.000 = 8,95%; repartição da faixa 4: IPI 7,5%
    const a = aliquotasSimplesPrecificacao(TAB, 'II', m('1000000.00'))
    expect(a.faixa).toBe(4)
    expect(a.aliqEfetiva.scaled).toBe(r('0.0895').scaled)
    expect(a.parcelaIpi?.scaled).toBe(r('0.0067125').scaled)
    // o que sai do DAS em 2027 (corte seco PIS+COFINS+IPI): 0,00222855 + 0,01030145 + 0,0067125 = 0,0192425
    expect(a.parcelaPis.scaled + a.parcelaCofins.scaled + (a.parcelaIpi?.scaled ?? BigInt(0))).toBe(r('0.0192425').scaled)
    expect(a.parcelaIcms.scaled).toBe(r('0.02864').scaled) // 8,95% × 32% — sai gradual (ADCT 128), não no corte
  })

  it('anexo SEM IPI na repartição (I, comércio) → parcela IPI = 0 sem lançar (mesma regra do ICMS ausente)', () => {
    const a = aliquotasSimplesPrecificacao(TAB, 'I', m('1000000.00'))
    expect(a.parcelaIpi?.scaled).toBe(BigInt(0))
  })

  it('Anexo II, 6ª faixa (RBT12 4M — sublimite): IPI segue NO DAS (12% × 35% = 0,042); ICMS fora (parcela 0)', () => {
    const a = aliquotasSimplesPrecificacao(TAB, 'II', m('4000000.00'))
    expect(a.faixa).toBe(6)
    expect(a.sublimiteExcedido).toBe(true)
    expect(a.aliqEfetiva.scaled).toBe(r('0.12').scaled) // (4M × 30% − 720.000) ÷ 4M
    expect(a.parcelaIpi?.scaled).toBe(r('0.042').scaled)
    expect(a.parcelaIcms.scaled).toBe(BigInt(0)) // sublimite: ICMS fora do DAS (LC 123 art. 13-A)
  })
})

describe('S3 §14.3 — parcela de ISS da repartição (Anexos III/IV/V; sai do DAS por-fora GRADUAL, ADCT 129)', () => {
  it('Anexo III, RBT12 500.000 → 3ª faixa: efetiva 9,972% e parcela ISS = 9,972% × 32,5% = 0,032409', () => {
    // (500.000 × 13,5% − 17.640) ÷ 500.000 = 9,972%; repartição da faixa 3: ISS 32,5%
    const a = aliquotasSimplesPrecificacao(TAB, 'III', m('500000.00'))
    expect(a.faixa).toBe(3)
    expect(a.aliqEfetiva.scaled).toBe(r('0.09972').scaled)
    expect(a.parcelaIss?.scaled).toBe(r('0.032409').scaled)
    // corte seco 2027 = SÓ PIS+COFINS (anexos de serviço não têm IPI nem ICMS na repartição)
    expect(a.parcelaPis.scaled + a.parcelaCofins.scaled).toBe(r('0.01655352').scaled) // 0,002951712 + 0,013601808
    expect(a.parcelaIcms.scaled).toBe(BigInt(0))
    expect(a.parcelaIpi?.scaled).toBe(BigInt(0))
    // Simples por fora em 2033 (tudo que sai já saiu): 0,09972 − 0,01655352 − 0,032409 — subtração exata em scaled
    expect(a.aliqEfetiva.scaled - a.parcelaPis.scaled - a.parcelaCofins.scaled - (a.parcelaIss?.scaled ?? BigInt(0)))
      .toBe(r('0.05075748').scaled)
  })

  it('anexo SEM ISS na repartição (I, comércio) → parcela ISS = 0 sem lançar (mesma regra do ICMS/IPI ausentes)', () => {
    const a = aliquotasSimplesPrecificacao(TAB, 'I', m('1000000.00'))
    expect(a.parcelaIss?.scaled).toBe(BigInt(0))
  })

  it('Anexo IV, RBT12 500.000 → 3ª faixa: efetiva 7,716% e parcela ISS = 7,716% × 40% = 0,030864 (IV não tem CPP na tabela)', () => {
    const a = aliquotasSimplesPrecificacao(TAB, 'IV', m('500000.00'))
    expect(a.faixa).toBe(3)
    expect(a.aliqEfetiva.scaled).toBe(r('0.07716').scaled) // (500.000 × 10,2% − 12.420) ÷ 500.000
    expect(a.parcelaIss?.scaled).toBe(r('0.030864').scaled)
  })

  it('teto ISS 5% da 5ª faixa (AC-304): Anexo III, RBT12 3,6M — efetiva 17,51% > limiar → parcela ISS TRAVADA em 0,05 exato', () => {
    // o TETO vive no motor de regimes (linha ISS = issEfetivoFixo; excedente rateado aos federais) —
    // a precificação só herda a linha já travada, sem recalcular nada
    const a = aliquotasSimplesPrecificacao(TAB, 'III', m('3600000.00'))
    expect(a.faixa).toBe(5)
    expect(a.aliqEfetiva.scaled).toBe(r('0.1751').scaled) // (3,6M × 21% − 125.640) ÷ 3,6M
    expect(a.parcelaIss?.scaled).toBe(r('0.05').scaled)
  })

  it('Anexo III, 6ª faixa (RBT12 4M — sublimite): ISS FORA do DAS (repartição 0) + flag, como o ICMS no comércio', () => {
    const a = aliquotasSimplesPrecificacao(TAB, 'III', m('4000000.00'))
    expect(a.faixa).toBe(6)
    expect(a.sublimiteExcedido).toBe(true)
    expect(a.aliqEfetiva.scaled).toBe(r('0.168').scaled) // (4M × 33% − 648.000) ÷ 4M
    expect(a.parcelaIss?.scaled).toBe(BigInt(0)) // ISS recolhido FORA do DAS (LC 123 art. 13-A)
  })
})

describe('preco-operacao · aliquotasDeResultadoRTC (IBS e CBS separados da MESMA resposta)', () => {
  // Totais da resposta REAL da API piloto (regime-geral, base 1.000, 2030) já parseados.
  const RES_2030: ResultadoRTC = {
    baseCalculo: '1000.00', vIBS: '37.00', vIBSUF: '32.00', vIBSMun: '5.00', vCBS: '85.00', total: '122.00',
  }

  it('ibs = vIBS ÷ base (3,7%), cbs = vCBS ÷ base (8,5%), total = soma exata (12,2%)', () => {
    const a = aliquotasDeResultadoRTC(RES_2030)
    expect(a.ibs.scaled).toBe(r('0.037').scaled)
    expect(a.cbs.scaled).toBe(r('0.085').scaled)
    expect(a.total.scaled).toBe(r('0.122').scaled)
    expect(a.total.scaled).toBe(a.ibs.scaled + a.cbs.scaled)
  })

  it('encadeado com o parser real (parseRegimeGeral → aliquotasDeResultadoRTC) dá o mesmo', () => {
    const res = parseRegimeGeral({
      total: { tribCalc: { IBSCBSTot: { vBCIBSCBS: '1000.00', gIBS: { vIBS: '37.00' }, gCBS: { vCBS: '85.00' } } } },
    })
    const a = aliquotasDeResultadoRTC(res)
    expect(a.ibs.scaled).toBe(r('0.037').scaled)
    expect(a.cbs.scaled).toBe(r('0.085').scaled)
    expect(a.total.scaled).toBe(r('0.122').scaled)
  })

  it('linearidade: base de referência R$10.000 (a de aliqEfetivaIbsCbs) dá as mesmas frações', () => {
    const a = aliquotasDeResultadoRTC({ ...RES_2030, baseCalculo: '10000.00', vIBS: '370.00', vCBS: '850.00', total: '1220.00' })
    expect(a.ibs.scaled).toBe(r('0.037').scaled)
    expect(a.cbs.scaled).toBe(r('0.085').scaled)
    expect(a.total.scaled).toBe(r('0.122').scaled)
  })

  it('divisão inexata: UMA divisão por alíquota, half-up na 10ª casa; total = soma dos dois (não re-divide)', () => {
    const a = aliquotasDeResultadoRTC({ ...RES_2030, baseCalculo: '3.00', vIBS: '1.00', vCBS: '2.00', total: '3.00' })
    expect(a.ibs.scaled).toBe(r('0.3333333333').scaled) // 1 ÷ 3
    expect(a.cbs.scaled).toBe(r('0.6666666667').scaled) // 2 ÷ 3
    expect(a.total.scaled).toBe(r('1').scaled) // soma exata dos dois arredondados
  })

  it('base zero ou negativa → IbsCbsInvalido RTC_BASE_ZERO (falha ALTO, nunca alíquota 0 silenciosa)', () => {
    expect(() => aliquotasDeResultadoRTC({ ...RES_2030, baseCalculo: '0.00' })).toThrow(IbsCbsInvalido)
    expect(() => aliquotasDeResultadoRTC({ ...RES_2030, baseCalculo: '0.00' })).toThrow(/^RTC_BASE_ZERO:/)
    expect(() => aliquotasDeResultadoRTC({ ...RES_2030, baseCalculo: '-10.00' })).toThrow(IbsCbsInvalido)
  })
})
