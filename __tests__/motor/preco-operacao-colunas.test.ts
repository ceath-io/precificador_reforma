/**
 * Orquestrador de COLUNAS — HOJE | anos da reforma (spec v2 §5/§6; AC-101..AC-104, AC-106, AC-110).
 * Provedores FAKE: sets montados à mão no formato SetCatalogo espelhando EXATAMENTE o seed 0323 (keys
 * ICMS/PISCOFINS/DAS/IBS/CBS, 7 vigências, fatorVigencia 0,9..0,6 em 2029-2032), resolvidos pelo resolver REAL
 * (`resolverRegrasTributo`); alíquotas IBS/CBS INJETADAS por ano (2027 = 0,1% + 0,9%; 2033 = 17,7% + 8,8% —
 * didáticas, produção lê da Calculadora); PIS/COFINS hoje injetado (0,0365 Presumido / 0,0925 Real — fonte
 * única na produção = parameter_set do regime); Simples via `aliquotasSimplesPrecificacao` (fixture 2018).
 * Âncoras à mão (AC-101, compra 1.000 c/ ICMS 180 + PIS 16,50 + COFINS 76; matriz 5/2/8/20):
 *   HOJE Presumido: custo 820 → preço 1.863,34; ICMS 335,40 + PISCOFINS 55,77; lucro 372,66 (6f: PIS/COFINS sobre o
 *   preço SEM o ICMS — STF Tema 69: divisor 1 − 0,15 − 0,20 − 0,18 − 0,0365 × 0,82 = 0,440070).
 *   2033: custo 727,50 → preço econ. 1.119,23; IBS 198,10 + CBS 98,49 = 296,59 (2 linhas, G04);
 *   total 1.415,83 (uma divisão exata); comprador B2B 1.415,83 − 296,59 = 1.119,24.
 *   TRANSIÇÃO (A1/A2 — valores extraídos rodando o motor, scratchpad/extrair-dourados.mts 07-set-2026):
 *   2027: custo 727,50 (base 907,50 − crédito velho ICMS 180) → preço 1.547,87 (ICMS 18% no divisor);
 *   comprador credita ICMS INCLUDED 278,62 + IBS 1,27 + CBS 11,42 = 291,31 (6f: IBS/CBS sobre o preço
 *   SEM o ICMS — LC 214 art. 12 §2º V: 1.547,87 × 0,82 × 1%). 2030: custo 727,50 (ICMS×0,8).
 *   2026 ≡ HOJE em custo, preço, lucro E crédito do comprador (invariante do ano-teste).
 *   Simples por fora 2033: DAS = 0,0845 − 0,041405 = 0,043095 INCLUDED + IBS/CBS por fora (valores do motor).
 * 2026 é ano-teste: NUNCA consulta a Calculadora (espião) e sai ≡ estrutura de hoje + aviso.
 *
 * S2 INDÚSTRIA (§13.3; AC-201/203/204/206 — dourados extraídos rodando o motor, scratch 08-set-2026):
 *   sets INDUSTRIA espelham o seed 0325: linha IPI OUTSIDE/CONDICIONAL/'input' SÓ ≤2026 (PRESUMIDO/REAL) e
 *   linha IS OUTSIDE/NAO_RECUPERAVEL/'input' ≥2027 (nos três); DAS no SIMPLES. Insumo dourado AC-201: NF
 *   1.100 (ICMS 180 + IPI 100 + PIS 16,50 + COFINS 76) — HOJE credita ICMS+IPI (§13.2) → custo 820 ≡ AC-101;
 *   IPI de saída 10% por fora = 186,33; total nota 2.049,67 = 1.863,34 + 186,33 (6f); 2033 ≡ AC-101 2033.
 *   Anexo II faixa 4 (RBT12 1M): efetiva 8,95%; parcelas ICMS 0,02864 + PIS 0,00222855 + COFINS 0,01030145 +
 *   IPI 0,0067125 — por fora 2027 = 0,0702575 (PIS/COFINS/IPI saem juntos, corte seco), 2030 = 0,0645295
 *   (ICMS gradual ×0,2), 2033 = 0,0416175.
 *
 * S3 SERVIÇO (§14.3; AC-301/303 + aviso Anexo IV — dourados extraídos rodando o motor, scratch 08-set-2026):
 *   sets SERVICO espelham o seed planejado (0327): ISS INCLUDED/NAO_RECUPERAVEL/'input' nas vigências ≤2032 —
 *   fatorVigencia 0,9..0,6 em 2029-2032 (a rampa ADCT 129 vem do CATÁLOGO) — e some em 2033; PISCOFINS só
 *   ≤2026; IS OUTSIDE/'input' e IBS/CBS ≥2027. AC-301 (mão de obra 300 + insumo 200 c/ ICMS 36 + serviço
 *   tomado 100; ISS 5%): HOJE custo 600 (prestador não credita ICMS, §14.2) → preço 1.064,77 (ISS 53,24 +
 *   PISCOFINS 38,86; lucro 212,95; comprador credita 0 — sem linha ICMS); 2033 custo 564 (crédito IBSCBS
 *   69,96) → preço 867,69, nota 1.097,63, comprador credita 229,94. Anexo III faixa 3 (RBT12 500k): DAS
 *   efetivo 9,972%; parcela ISS 0,032409 sai GRADUAL — 2027 0,08316648 (só PIS/COFINS saem), 2029 0,07992558
 *   (ISS×0,1), 2033 0,05075748. Estes describes exigem a frente B (eixo 'servico' no custo-liquido — §14.2);
 *   os números do Simples usam SÓ mao_de_obra (linha integral nos 2 lados) e são natureza-independentes.
 *
 * S3 — correções da revisão adversarial (dourados extraídos rodando o motor, scratch 09-set-2026):
 *   AC-303b sublimite no SERVIÇO: Anexo III faixa 6 (RBT12 4M) — a linha sintética é ISS (não ICMS), com a
 *     régua do ISS: 0,05 até 2028, 0,045/0,04 em 2029/2030, nada em 2033. HOJE 300 ÷ (1 − 0,35 − 0,168 −
 *     0,05) = 694,44 (sem a linha dava 622,41 — o ISS sumia do preço); 2029 638,62; 2030 631,90; 2033 582,80.
 *   §14.2 item da COMPRA × receita: st/monofásico do insumo NÃO alcança a saída no eixo servico (com aviso);
 *     comércio/indústria intactos (regressão explícita).
 *   §13.3/§14.3 IS × crédito embutido: por dentro com IS 8% credita a MESMA fração de sem IS — indústria
 *     16,32 (2027, 6f) / 435,11 (2033); serviço 5,45 / 144,47.
 */
import {
  calcularColunas, ColunasInvalidas, dataDoAno, DATA_HOJE_CATALOGO, ENGINE_VERSION_PRECO_OPERACAO,
} from '@/lib/fiscal/motor/preco-operacao/colunas'
import {
  ehColunaErro,
  type AliquotasIbsCbs, type CasoPrecificacao, type ColunaResultado, type Componente, type ProvedoresColunas,
  type ResultadoColunas,
} from '@/lib/fiscal/motor/preco-operacao/tipos'
import { aliquotasSimplesPrecificacao } from '@/lib/fiscal/motor/preco-operacao/simples'
import { resolverRegrasTributo, type SetCatalogo } from '@/lib/fiscal/motor/preco-catalogo'
import type { ComponenteTributo } from '@/lib/fiscal/motor/preco-engine'
import { Money, Rate } from '@/lib/fiscal/motor/money'
import { TABELA_SIMPLES_2018 as TAB } from './_fixtures/simples-2018'

const m = (s: string) => Money.fromDecimalString(s)
const r = (s: string) => Rate.fromFractionString(s)

// ─── Sets FAKE espelhando o seed 0323 (mesmas keys, vigências e fatores; status publicado) ───────────
const L_ICMS = { modo: 'INCLUDED', recuperabilidade: 'NAO_RECUPERAVEL', fonteAliquota: 'input' }
const L_PISCOFINS = { modo: 'INCLUDED', recuperabilidade: 'NAO_RECUPERAVEL', fonteAliquota: 'input' }
const L_DAS = { modo: 'INCLUDED', recuperabilidade: 'NAO_RECUPERAVEL', fonteAliquota: 'input' }
const L_IBS = { modo: 'OUTSIDE', recuperabilidade: 'RECUPERAVEL', fonteAliquota: 'calculadora' }
const L_CBS = { modo: 'OUTSIDE', recuperabilidade: 'RECUPERAVEL', fonteAliquota: 'calculadora' }
const NOVO = [{ key: 'IBS', valueJson: L_IBS }, { key: 'CBS', valueJson: L_CBS }]
const icmsComFator = (f: string) => ({ ...L_ICMS, fatorVigencia: f })

function setsComercio(code: string, simples: boolean): SetCatalogo[] {
  const das = [{ key: 'DAS', valueJson: L_DAS }]
  const vigencias: Array<[number, string, string | null, Array<{ key: string; valueJson: unknown }>]> = [
    [1, '2026-01-01', '2026-12-31', simples ? das : [{ key: 'ICMS', valueJson: L_ICMS }, { key: 'PISCOFINS', valueJson: L_PISCOFINS }]],
    [2, '2027-01-01', '2028-12-31', [...(simples ? das : [{ key: 'ICMS', valueJson: L_ICMS }]), ...NOVO]],
    [3, '2029-01-01', '2029-12-31', [...(simples ? das : [{ key: 'ICMS', valueJson: icmsComFator('0.9') }]), ...NOVO]],
    [4, '2030-01-01', '2030-12-31', [...(simples ? das : [{ key: 'ICMS', valueJson: icmsComFator('0.8') }]), ...NOVO]],
    [5, '2031-01-01', '2031-12-31', [...(simples ? das : [{ key: 'ICMS', valueJson: icmsComFator('0.7') }]), ...NOVO]],
    [6, '2032-01-01', '2032-12-31', [...(simples ? das : [{ key: 'ICMS', valueJson: icmsComFator('0.6') }]), ...NOVO]],
    [7, '2033-01-01', null, [...(simples ? das : []), ...NOVO]],
  ]
  return vigencias.map(([version, validFrom, validTo, linhas]) => ({ code, version, status: 'publicado', validFrom, validTo, linhas }))
}
const SETS_PRESUMIDO = setsComercio('PRECIFICACAO-TRIBUTOS-COMERCIO-PRESUMIDO', false)
const SETS_REAL = setsComercio('PRECIFICACAO-TRIBUTOS-COMERCIO-REAL', false)
const SETS_SIMPLES = setsComercio('PRECIFICACAO-TRIBUTOS-COMERCIO-SIMPLES', true)

// ─── Alíquotas IBS/CBS injetadas por ano (didáticas) ─────────────────────────────────────────────────
const ALIQ: Record<number, { ibs: string; cbs: string }> = {
  2027: { ibs: '0.001', cbs: '0.009' }, // 1% total (ano-piloto da CBS)
  2029: { ibs: '0.05', cbs: '0.07' }, // S3: anos da rampa do ISS (didáticas, como as demais)
  2030: { ibs: '0.1', cbs: '0.08' },
  2031: { ibs: '0.14', cbs: '0.08' }, // S3
  2033: { ibs: '0.177', cbs: '0.088' }, // 26,5% total (partição do AC-101)
}
const aliqDoAno = async (ano: number): Promise<AliquotasIbsCbs> => {
  const a = ALIQ[ano]
  if (!a) throw new Error(`teste sem alíquota p/ ${ano}`)
  const ibs = r(a.ibs)
  const cbs = r(a.cbs)
  return { ibs, cbs, total: Rate.fromScaled(ibs.scaled + cbs.scaled) }
}

function provDe(sets: SetCatalogo[], extra: Partial<ProvedoresColunas>): ProvedoresColunas {
  return { regrasDoAno: (data) => resolverRegrasTributo(sets, data), aliqIbsCbs: aliqDoAno, ...extra }
}
const PROV_PRESUMIDO = provDe(SETS_PRESUMIDO, { pisCofinsHoje: r('0.0365') })
const PROV_REAL = provDe(SETS_REAL, { pisCofinsHoje: r('0.0925') })
const SIMPLES_FAIXA4 = aliquotasSimplesPrecificacao(TAB, 'I', m('1000000.00')) // 8,45%; parcelas Σ 4,1405%
const PROV_SIMPLES = provDe(SETS_SIMPLES, { simples: SIMPLES_FAIXA4 })

// ─── Caso e componentes dourados (AC-101) ────────────────────────────────────────────────────────────
const COMPRA_AC101: Componente = {
  descricao: 'Mercadoria AC-101',
  tipo: 'mercadoria_revenda',
  valorBruto: m('1000.00'),
  tributos: { icms: m('180.00'), pis: m('16.50'), cofins: m('76.00') },
  fornecedorRegime: 'REGULAR',
  regimeItem: 'normal',
  comIbsCbs: false,
}
const comp = (o: Partial<Componente> = {}): Componente => ({ ...COMPRA_AC101, ...o })

const CASO_PRESUMIDO: CasoPrecificacao = {
  vendedor: { regime: 'PRESUMIDO' },
  naturezas: ['revenda'],
  matriz: { comissao: r('0.05'), taxaFinanceira: r('0.02'), rateioFixas: r('0.08'), margemAlvo: r('0.20') },
  objetivo: 'keep_margin_percent',
  cliente: { tipo: 'b2b', regime: 'REGULAR', creditaPisCofins: false },
  icmsSaida: r('0.18'),
  repasseFornecedorFrac: r('1'),
  creditoSimplesPorDentroFrac: r('1'),
  anosRef: [2027, 2033],
}
const casoSimples = (modoReforma: 'por_dentro' | 'por_fora', rbt12 = '1000000.00'): CasoPrecificacao => ({
  ...CASO_PRESUMIDO,
  vendedor: { regime: 'SIMPLES', simples: { anexo: 'I', rbt12: m(rbt12), modoReforma } },
})

function colunaDoAno(res: ResultadoColunas, ano: number): ColunaResultado {
  const col = res.anos.find((c) => c.ano === ano)
  if (!col || ehColunaErro(col)) throw new Error(`coluna ${ano} ausente ou em erro`)
  return col
}
const valorTributo = (lista: ComponenteTributo[], codigo: string) =>
  lista.find((c) => c.codigo === codigo)?.valor.toDecimalString()

describe('constantes e datas do catálogo (§8)', () => {
  it('engine version, HOJE = set vigente em 2026, dataDoAno = meio do ano', () => {
    // S4: bump 3a→4a — o `enquadramento_misto` entrou no registro do caso, então o input_hash mudou para
    // TODO caso (inclusive os puros) e os snapshots 1a/2a/3a precisam ficar distinguíveis no banco.
    // 5b: bump 4a→5b — desta vez o input_hash NÃO mudou; mudou a ORIGEM do número de 2027+ (premissa do
    // escritório, catálogo PRECIFICACAO-ALIQUOTAS-NOMINAIS-IBSCBS) e 2029+ deixou de ter número. Sem o bump,
    // '4a' no banco significaria duas coisas incompatíveis e ninguém saberia qual (§17.8).
    // 6d: bump 5b→6d — `pis_cofins_regime` entrou no input_hash (§22.4), que é o gatilho clássico.
    // 6f/6g: o NÚMERO muda com a mesma entrada (bases legais; depois crédito do Real, ISS da compra e ICMS-ST).
    // 6h: emenda da revisão adversarial — campos novos (regime da venda, crédito por tributo) e correções que mudam
    // o número com a mesma entrada (total da nota = soma dos arredondados, ICMS do DAS do comprador na reforma…).
    // 6i (CEATH): o total da nota fixo e o crédito do Simples por dentro pelo DAS (o número muda com a mesma entrada).
    expect(ENGINE_VERSION_PRECO_OPERACAO).toBe('preco-operacao-6i')
    expect(DATA_HOJE_CATALOGO).toBe('2026-06-01')
    expect(dataDoAno(2026)).toBe(DATA_HOJE_CATALOGO)
    expect(dataDoAno(2033)).toBe('2033-06-01')
  })
})

describe('AC-101 — dourado Presumido (comércio, keep_margin_percent 20%)', () => {
  let res: ResultadoColunas
  beforeAll(async () => {
    res = await calcularColunas(CASO_PRESUMIDO, [COMPRA_AC101], PROV_PRESUMIDO, [2027, 2033])
  })

  it('HOJE: custo 820,00 → preço 1.863,34; ICMS 335,40 + PISCOFINS 55,77 sem o ICMS na base (Tema 69, G04); lucro 372,66', () => {
    const h = res.hoje
    expect(h.lado).toBe('hoje')
    expect(h.ano).toBeUndefined()
    expect(h.custo.custoLiquido.toDecimalString()).toBe('820.00')
    expect(h.preco.precoEconomico.toDecimalString()).toBe('1863.34')
    expect(valorTributo(h.preco.tributosNoPreco, 'ICMS')).toBe('335.40')
    expect(valorTributo(h.preco.tributosNoPreco, 'PISCOFINS')).toBe('55.77')
    expect(h.preco.tributosPorFora).toEqual([])
    expect(h.preco.totalNota.toDecimalString()).toBe('1863.34')
    expect(h.preco.lucroUnitario.toDecimalString()).toBe('372.66')
  })

  it('HOJE: comprador B2B regular credita o ICMS destacado (335,40) — §5.5', () => {
    expect(res.hoje.comprador.creditoComprador.toDecimalString()).toBe('335.40')
    expect(res.hoje.comprador.custoCompradorLiquido.toDecimalString()).toBe('1527.94')
  })

  it('HOJE: regras de auditoria citam o set @1 com as alíquotas injetadas', () => {
    expect(res.hoje.regras).toEqual([
      { codigo: 'ICMS', aliquota: '0.18', modo: 'INCLUDED', ruleVersion: 'PRECIFICACAO-TRIBUTOS-COMERCIO-PRESUMIDO@1' },
      { codigo: 'PISCOFINS', aliquota: '0.0365', modo: 'INCLUDED', ruleVersion: 'PRECIFICACAO-TRIBUTOS-COMERCIO-PRESUMIDO@1' },
    ])
  })

  it('2033: custo 727,50 → preço econ. 1.119,23; IBS 198,10 + CBS 98,49; total 1.415,82; lucro 223,85', () => {
    const c = colunaDoAno(res, 2033)
    expect(c.lado).toBe('reforma')
    expect(c.custo.custoLiquido.toDecimalString()).toBe('727.50')
    expect(c.preco.precoEconomico.toDecimalString()).toBe('1119.23')
    expect(valorTributo(c.preco.tributosPorFora, 'IBS')).toBe('198.10')
    expect(valorTributo(c.preco.tributosPorFora, 'CBS')).toBe('98.49')
    expect(c.preco.tributosNoPreco).toEqual([])
    // 6h (D-6h-4/CALC-7): total = preço + cada tributo por fora já arredondado, como a NF-e — 1.119,23 + 198,10 +
    // 98,49 = 1.415,82 (a divisão própria do total dava 1.415,83 e a tabela não fechava)
    expect(c.preco.totalNota.toDecimalString()).toBe('1415.82')
    expect(c.preco.lucroUnitario.toDecimalString()).toBe('223.85')
  })

  it('2033: comprador B2B credita as 2 linhas (296,59) → custo do comprador 1.119,23 (= o preço econômico)', () => {
    const c = colunaDoAno(res, 2033)
    expect(c.comprador.creditoComprador.toDecimalString()).toBe('296.59')
    // 6h (CALC-7): 1.415,82 − 296,59 — com o total = soma, quem credita tudo fica com o custo = preço econômico
    expect(c.comprador.custoCompradorLiquido.toDecimalString()).toBe('1119.23')
  })

  it('2027 (A1): custo 727,50 — base 907,50 − crédito velho ICMS 180 remanescente; ICMS de saída pleno + IBS/CBS do set @2', () => {
    const c = colunaDoAno(res, 2027)
    expect(c.custo.custoLiquido.toDecimalString()).toBe('727.50') // 1.000 − 92,50 − 180 (crédito velho, fração vigente 1)
    expect(c.custo.creditosPorTributo.ICMS.toDecimalString()).toBe('180.00')
    expect(c.custo.creditosPorTributo.IBSCBS.toDecimalString()).toBe('7.28') // (907,50 − ICMS 180 que fica) × 1% — LC 214 art. 12 §2º V
    expect(c.regras).toEqual([
      { codigo: 'ICMS', aliquota: '0.18', modo: 'INCLUDED', ruleVersion: 'PRECIFICACAO-TRIBUTOS-COMERCIO-PRESUMIDO@2' },
      { codigo: 'IBS', aliquota: '0.001', modo: 'OUTSIDE', ruleVersion: 'PRECIFICACAO-TRIBUTOS-COMERCIO-PRESUMIDO@2' },
      { codigo: 'CBS', aliquota: '0.009', modo: 'OUTSIDE', ruleVersion: 'PRECIFICACAO-TRIBUTOS-COMERCIO-PRESUMIDO@2' },
    ])
  })

  it('2027 (A2): comprador credita ICMS INCLUDED 278,62 + IBS 1,27 + CBS 11,42 = 291,31 → custo 1.269,25', () => {
    const c = colunaDoAno(res, 2027)
    expect(c.preco.precoEconomico.toDecimalString()).toBe('1547.87') // 727,50 ÷ (1 − 0,15 − 0,20 − 0,18)
    expect(valorTributo(c.preco.tributosNoPreco, 'ICMS')).toBe('278.62')
    expect(valorTributo(c.preco.tributosPorFora, 'IBS')).toBe('1.27')
    expect(valorTributo(c.preco.tributosPorFora, 'CBS')).toBe('11.42')
    expect(c.comprador.creditoComprador.toDecimalString()).toBe('291.31')
    expect(c.comprador.custoCompradorLiquido.toDecimalString()).toBe('1269.25')
  })

  it('sem avisos de caso no dourado limpo', () => {
    expect(res.avisos).toEqual([])
  })
})

describe('A1/A2 — invariante 2026 ≡ HOJE (ano-teste: nada mudou, nada pode mudar)', () => {
  it('custo, preço econômico, total, lucro e crédito do comprador de 2026 IGUAIS aos de HOJE (AC-101)', async () => {
    const res = await calcularColunas(CASO_PRESUMIDO, [COMPRA_AC101], PROV_PRESUMIDO, [2026])
    const c2026 = colunaDoAno(res, 2026)
    const h = res.hoje
    expect(c2026.custo.custoLiquido.toDecimalString()).toBe(h.custo.custoLiquido.toDecimalString()) // 820,00
    expect(c2026.preco.precoEconomico.toDecimalString()).toBe(h.preco.precoEconomico.toDecimalString()) // 1.863,34
    expect(c2026.preco.totalNota.toDecimalString()).toBe(h.preco.totalNota.toDecimalString())
    expect(c2026.preco.lucroUnitario.toDecimalString()).toBe(h.preco.lucroUnitario.toDecimalString()) // 372,66
    expect(c2026.comprador.creditoComprador.toDecimalString()).toBe(h.comprador.creditoComprador.toDecimalString()) // 335,40
    expect(c2026.comprador.custoCompradorLiquido.toDecimalString()).toBe(h.comprador.custoCompradorLiquido.toDecimalString())
    expect(c2026.custo.custoLiquido.toDecimalString()).toBe('820.00')
    expect(c2026.comprador.creditoComprador.toDecimalString()).toBe('335.40')
  })
})

describe('A4/DP-8 — cliente B2B no Lucro Real (creditaPisCofins): crédito do ADQUIRENTE, taxa injetada', () => {
  const casoLR: CasoPrecificacao = { ...CASO_PRESUMIDO, cliente: { tipo: 'b2b', regime: 'REGULAR', creditaPisCofins: true } }
  const provLR = provDe(SETS_PRESUMIDO, { pisCofinsHoje: r('0.0365'), pisCofinsComprador: r('0.0925') })

  it('HOJE: crédito = ICMS 335,40 + (preço econ. 1.863,34 − ICMS) × 0,0925 = 141,33 → 476,73; 2026 idêntico (invariante)', async () => {
    const res = await calcularColunas(casoLR, [COMPRA_AC101], provLR, [2026])
    expect(res.hoje.comprador.creditoComprador.toDecimalString()).toBe('476.73')
    expect(res.hoje.comprador.custoCompradorLiquido.toDecimalString()).toBe('1386.61')
    const c2026 = colunaDoAno(res, 2026)
    expect(c2026.comprador.creditoComprador.toDecimalString()).toBe('476.73')
    expect(c2026.comprador.custoCompradorLiquido.toDecimalString()).toBe('1386.61')
  })

  it('2027+ (PIS/COFINS extintos): SEM a parcela do adquirente — 2027 = 291,31 (ICMS+IBS+CBS); 2033 = 296,59', async () => {
    const res = await calcularColunas(casoLR, [COMPRA_AC101], provLR, [2027, 2033])
    expect(colunaDoAno(res, 2027).comprador.creditoComprador.toDecimalString()).toBe('291.31')
    expect(colunaDoAno(res, 2033).comprador.creditoComprador.toDecimalString()).toBe('296.59')
  })

  it('prov sem pisCofinsComprador com a flag ligada → ColunasInvalidas PISCOFINS_COMPRADOR_AUSENTE (nunca hard-code)', async () => {
    await expect(calcularColunas(casoLR, [COMPRA_AC101], PROV_PRESUMIDO, [])).rejects.toThrow(ColunasInvalidas)
    await expect(calcularColunas(casoLR, [COMPRA_AC101], PROV_PRESUMIDO, [])).rejects.toThrow(/PISCOFINS_COMPRADOR_AUSENTE/)
  })
})

describe('AC-102 — dourado Real (HOJE credita PIS/COFINS na compra e vende a 27,25% INCLUDED)', () => {
  it('HOJE: custo 727,50 → preço 1.845,74 (Tema 69: 727,50 ÷ (1 − 0,53 − 0,0925 × 0,82)); 2033 idêntico ao Presumido (custo neutro p/ quem credita)', async () => {
    const res = await calcularColunas({ ...CASO_PRESUMIDO, vendedor: { regime: 'REAL' } }, [COMPRA_AC101], PROV_REAL, [2033])
    expect(res.hoje.custo.custoLiquido.toDecimalString()).toBe('727.50')
    expect(res.hoje.preco.precoEconomico.toDecimalString()).toBe('1845.74')
    const c = colunaDoAno(res, 2033)
    expect(c.preco.precoEconomico.toDecimalString()).toBe('1119.23')
    expect(c.preco.totalNota.toDecimalString()).toBe('1415.82') // 6h (CALC-7): 1.119,23 + 198,10 + 98,49
  })
})

describe('AC-103 — Simples Anexo I (faixa 4: DAS efetivo 8,45%)', () => {
  it('por DENTRO: 2027 e 2033 idênticos a HOJE (preço/lucro; DAS preservado, sem IBS/CBS) + aviso', async () => {
    // Compra de fornecedor Simples por dentro: custo reform-neutro p/ vendedor por dentro (nada sai, sem
    // IBS/CBS por fora, crédito 0) → a coluna isola o efeito do PREÇO (LC 214 art. 41: carga do DAS preservada).
    const compra = comp({ descricao: 'Mercadoria de fornecedor Simples', fornecedorRegime: 'SIMPLES_POR_DENTRO', tributos: { icms: m('50.00') } })
    const res = await calcularColunas(casoSimples('por_dentro'), [compra], PROV_SIMPLES, [2027, 2033])
    expect(res.hoje.custo.custoLiquido.toDecimalString()).toBe('1000.00')
    expect(res.hoje.preco.precoEconomico.toDecimalString()).toBe('1768.35')
    expect(valorTributo(res.hoje.preco.tributosNoPreco, 'DAS')).toBe('149.43')
    for (const ano of [2027, 2033]) {
      const c = colunaDoAno(res, ano)
      expect(c.preco.precoEconomico.toDecimalString()).toBe('1768.35')
      expect(c.preco.totalNota.toDecimalString()).toBe('1768.35')
      expect(c.preco.lucroUnitario.toDecimalString()).toBe(res.hoje.preco.lucroUnitario.toDecimalString())
      expect(c.preco.tributosPorFora).toEqual([]) // IBS/CBS removidos (ficam no DAS)
      expect(valorTributo(c.preco.tributosNoPreco, 'DAS')).toBe('149.43')
      expect(c.avisos).toContain('Simples por dentro: não há IBS/CBS por fora, os dois ficam no DAS; o cliente B2B credita o IBS/CBS que está no DAS')
    }
    expect(res.avisos).toContain('Simples por dentro: não há IBS/CBS por fora, os dois ficam no DAS; o cliente B2B credita o IBS/CBS que está no DAS')
    expect(new Set(res.avisos).size).toBe(res.avisos.length) // união sem duplicatas
  })

  it('por DENTRO: comprador B2B credita a fração embutida (preço × IBS/CBS do ano × fração) e, enquanto o ICMS existe, o ICMS do DAS', async () => {
    const compra = comp({ fornecedorRegime: 'SIMPLES_POR_DENTRO', tributos: {} })
    const res = await calcularColunas(casoSimples('por_dentro'), [compra], PROV_SIMPLES, [2027, 2033])
    expect(res.hoje.comprador.creditoComprador.toDecimalString()).toBe('50.06') // hoje: preço × parcela ICMS da faixa
    // 6h (CALC-1, LC 123 art. 23): o ICMS do DAS segue creditável na reforma enquanto o ICMS existe — 2027 = 17,68
    // (1.768,35 × 1%, a fração embutida) + 50,06 (1.768,35 × parcela de ICMS 0,0283075 × fração vigente 1)
    expect(colunaDoAno(res, 2027).comprador.creditoComprador.toDecimalString()).toBe('67.74')
    // 2033: o ICMS acabou (fração vigente 0) — só a fração embutida, 1.768,35 × 26,5%
    expect(colunaDoAno(res, 2033).comprador.creditoComprador.toDecimalString()).toBe('468.61')
  })

  it('por FORA 2033: DAS = 0,0845 − 0,041405 = 0,043095 INCLUDED + IBS/CBS por fora + crédito cheio na compra', async () => {
    const res = await calcularColunas(casoSimples('por_fora'), [COMPRA_AC101], PROV_SIMPLES, [2027, 2033])
    const c = colunaDoAno(res, 2033)
    expect(c.regras).toEqual([
      { codigo: 'DAS', aliquota: '0.043095', modo: 'INCLUDED', ruleVersion: 'PRECIFICACAO-TRIBUTOS-COMERCIO-SIMPLES@7' },
      { codigo: 'IBS', aliquota: '0.177', modo: 'OUTSIDE', ruleVersion: 'PRECIFICACAO-TRIBUTOS-COMERCIO-SIMPLES@7' },
      { codigo: 'CBS', aliquota: '0.088', modo: 'OUTSIDE', ruleVersion: 'PRECIFICACAO-TRIBUTOS-COMERCIO-SIMPLES@7' },
    ])
    // valores CALCULADOS pelo motor (transcritos de execução real — custo 727,50, denom 0,606905):
    expect(c.custo.custoLiquido.toDecimalString()).toBe('727.50') // por fora credita IBS/CBS cheio (§4.2)
    expect(c.preco.precoEconomico.toDecimalString()).toBe('1198.70')
    expect(valorTributo(c.preco.tributosNoPreco, 'DAS')).toBe('51.66')
    expect(valorTributo(c.preco.tributosPorFora, 'IBS')).toBe('212.17')
    expect(valorTributo(c.preco.tributosPorFora, 'CBS')).toBe('105.49')
    expect(c.preco.totalNota.toDecimalString()).toBe('1516.36')
    expect(c.comprador.creditoComprador.toDecimalString()).toBe('317.66') // Σ IBS+CBS por fora
    expect(c.comprador.custoCompradorLiquido.toDecimalString()).toBe('1198.70')
  })

  it('por FORA 2027: só PIS/COFINS saem do DAS (8,45% − 1,30975% = 7,14025%); ICMS ainda pleno', async () => {
    const res = await calcularColunas(casoSimples('por_fora'), [COMPRA_AC101], PROV_SIMPLES, [2027])
    const c = colunaDoAno(res, 2027)
    expect(c.regras.find((x) => x.codigo === 'DAS')?.aliquota).toBe('0.0714025')
  })

  it('sublimite excedido (RBT12 4M → faixa 6): ICMS INCLUDED extra na estrutura de HOJE + aviso', async () => {
    const provSub = provDe(SETS_SIMPLES, { simples: aliquotasSimplesPrecificacao(TAB, 'I', m('4000000.00')) })
    const res = await calcularColunas(casoSimples('por_dentro', '4000000.00'), [COMPRA_AC101], provSub, [])
    expect(res.hoje.regras).toEqual([
      { codigo: 'DAS', aliquota: '0.0955', modo: 'INCLUDED', ruleVersion: 'PRECIFICACAO-TRIBUTOS-COMERCIO-SIMPLES@1' },
      { codigo: 'ICMS', aliquota: '0.18', modo: 'INCLUDED', ruleVersion: 'sublimite@lc123-art13a' },
    ])
    expect(res.hoje.avisos).toContain('sublimite: ICMS fora do DAS')
    expect(res.avisos).toContain('sublimite: ICMS fora do DAS')
  })
})

describe('A5 — sublimite na transição: ICMS sintético segue o velho (pleno 2027-28; × fracaoIcmsVigente 2029-32; nada em 2033)', () => {
  const regraIcmsSub = (c: ColunaResultado) => c.regras.find((x) => x.ruleVersion === 'sublimite@lc123-art13a')
  let res: ResultadoColunas
  beforeAll(async () => {
    const provSub = provDe(SETS_SIMPLES, { simples: aliquotasSimplesPrecificacao(TAB, 'I', m('4000000.00')) })
    res = await calcularColunas(casoSimples('por_dentro', '4000000.00'), [COMPRA_AC101], provSub, [2027, 2030, 2033])
  })

  it('2027: ICMS sintético × 1 (0,18) INCLUDED + aviso na coluna', () => {
    const c = colunaDoAno(res, 2027)
    expect(regraIcmsSub(c)).toEqual({ codigo: 'ICMS', aliquota: '0.18', modo: 'INCLUDED', ruleVersion: 'sublimite@lc123-art13a' })
    expect(c.avisos).toContain('sublimite: ICMS fora do DAS')
  })

  it('2030: ICMS sintético × fracaoIcmsVigente 0,8 → 0,144', () => {
    expect(regraIcmsSub(colunaDoAno(res, 2030))).toEqual({ codigo: 'ICMS', aliquota: '0.144', modo: 'INCLUDED', ruleVersion: 'sublimite@lc123-art13a' })
  })

  it('2033: nada a injetar (ICMS extinto) — só o DAS na estrutura', () => {
    const c = colunaDoAno(res, 2033)
    expect(regraIcmsSub(c)).toBeUndefined()
    expect(c.regras.map((x) => x.codigo)).toEqual(['DAS'])
  })

  it('2027 (A2): comprador B2B credita o ICMS-sublimite INCLUDED (439,68) + fração embutida (24,43) = 464,11', () => {
    // valores extraídos do motor: preço 2.442,67 (DAS 0,0955 + ICMS 0,18 no divisor, custo 914,78 — 6f: IBS/CBS da compra sem o ICMS); por dentro
    // sem IBS/CBS por fora → fração embutida = 2.442,67 × 1% × 1 = 24,43; ICMS INCLUDED credita pela regra A2.
    const c = colunaDoAno(res, 2027)
    expect(valorTributo(c.preco.tributosNoPreco, 'ICMS')).toBe('439.68')
    expect(c.comprador.creditoComprador.toDecimalString()).toBe('464.11')
  })
})

describe('A6 — segregação de receitas do Simples (LC 123 art. 18 §4-A): st/monofásico saem do DAS efetivo', () => {
  it('monofásico HOJE: DAS segregado 0,0845 − (PIS 0,0023322 + COFINS 0,0107653) = 0,0714025 → preço menor; aviso de caso', async () => {
    const res = await calcularColunas(casoSimples('por_dentro'), [comp({ regimeItem: 'monofasico' })], PROV_SIMPLES, [])
    expect(res.hoje.regras).toEqual([
      { codigo: 'DAS', aliquota: '0.0714025', modo: 'INCLUDED', ruleVersion: 'PRECIFICACAO-TRIBUTOS-COMERCIO-SIMPLES@1' },
    ])
    expect(res.hoje.preco.precoEconomico.toDecimalString()).toBe('1728.32') // < 1.768,35 do DAS cheio (AC-103)
    // parcela de ICMS segue no DAS (monofásico só segrega PIS/COFINS): comprador credita 1.728,32 × 0,0283075
    expect(res.hoje.comprador.creditoComprador.toDecimalString()).toBe('48.92')
    expect(res.avisos).toContainEqual(expect.stringContaining('receita segregada: monofásico — parcela de PIS/COFINS fora do DAS até 2026'))
  })

  it('st HOJE: DAS segregado 0,0845 − ICMS 0,0283075 = 0,0561925 e comprador de venda ST credita 0', async () => {
    const res = await calcularColunas(
      casoSimples('por_dentro'), [comp({ regimeItem: 'st', tributos: { icms: m('180.00'), icmsSt: m('50.00') } })], PROV_SIMPLES, [],
    )
    expect(res.hoje.regras).toEqual([
      { codigo: 'DAS', aliquota: '0.0561925', modo: 'INCLUDED', ruleVersion: 'PRECIFICACAO-TRIBUTOS-COMERCIO-SIMPLES@1' },
    ])
    expect(res.hoje.comprador.creditoComprador.toDecimalString()).toBe('0.00') // parcela ICMS segregada = 0
    expect(res.avisos).toContainEqual(expect.stringContaining('receita segregada: ST — parcela de ICMS fora do DAS'))
  })

  it('st POR FORA 2030: dasPorFora parte do DAS já segregado (0,0561925 − PIS/COFINS 0,0130975 = 0,043095) — a parcela de ICMS nunca sai 2×', async () => {
    const res = await calcularColunas(
      casoSimples('por_fora'), [comp({ regimeItem: 'st', tributos: { icms: m('180.00'), icmsSt: m('50.00') } })], PROV_SIMPLES, [2030],
    )
    const c = colunaDoAno(res, 2030)
    expect(c.regras.find((x) => x.codigo === 'DAS')?.aliquota).toBe('0.043095')
  })
})

describe('AC-104 — regime do item prevalente zera a saída (§5.2)', () => {
  it('st: ICMS de saída 0 em HOJE (retido na compra); alíquota 0 nas regras', async () => {
    const res = await calcularColunas(CASO_PRESUMIDO, [comp({ regimeItem: 'st', tributos: { icms: m('180.00'), icmsSt: m('50.00') } })], PROV_PRESUMIDO, [])
    expect(valorTributo(res.hoje.preco.tributosNoPreco, 'ICMS')).toBe('0.00')
    expect(res.hoje.regras.find((x) => x.codigo === 'ICMS')?.aliquota).toBe('0')
    expect(valorTributo(res.hoje.preco.tributosNoPreco, 'PISCOFINS')).toBe('59.49') // segue normal
  })

  it('monofásico: PISCOFINS de saída 0 em HOJE; ICMS segue', async () => {
    const res = await calcularColunas(CASO_PRESUMIDO, [comp({ regimeItem: 'monofasico' })], PROV_PRESUMIDO, [])
    expect(valorTributo(res.hoje.preco.tributosNoPreco, 'PISCOFINS')).toBe('0.00')
    expect(valorTributo(res.hoje.preco.tributosNoPreco, 'ICMS')).toBe('314.04')
  })

  it('isento: ICMS de saída 0', async () => {
    const res = await calcularColunas(CASO_PRESUMIDO, [comp({ regimeItem: 'isento', tributos: {} })], PROV_PRESUMIDO, [])
    expect(valorTributo(res.hoje.preco.tributosNoPreco, 'ICMS')).toBe('0.00')
  })

  it('mistura de regimes: prevalece o de maior Σ valorBruto (st 600 > normal 400) + aviso no caso', async () => {
    const res = await calcularColunas(CASO_PRESUMIDO, [
      comp({ descricao: 'A st', regimeItem: 'st', valorBruto: m('600.00'), tributos: {} }),
      comp({ descricao: 'B normal', valorBruto: m('400.00'), tributos: {} }),
    ], PROV_PRESUMIDO, [])
    expect(valorTributo(res.hoje.preco.tributosNoPreco, 'ICMS')).toBe('0.00')
    expect(res.avisos).toContain('linhas com regimes de item diferentes; prevalece st')
  })
})

describe('AC-106 — tributo_nao_reformado idêntico em todas as colunas (BR-103)', () => {
  const NAO_REF = comp({
    descricao: 'IRPJ/CSLL', tipo: 'tributo_nao_reformado', valorBruto: m('0.00'), tributos: {}, aliquotaNoPreco: r('0.0228'),
  })

  it('2,28% INCLUDED presente com a MESMA alíquota (valor relativo) em HOJE, 2027 e 2033', async () => {
    const res = await calcularColunas(CASO_PRESUMIDO, [COMPRA_AC101, NAO_REF], PROV_PRESUMIDO, [2027, 2033])
    const regraNR = (c: ColunaResultado) => c.regras.find((x) => x.codigo === 'NAO_REFORMADO:IRPJ/CSLL')
    for (const c of [res.hoje, colunaDoAno(res, 2027), colunaDoAno(res, 2033)]) {
      expect(regraNR(c)).toEqual({
        codigo: 'NAO_REFORMADO:IRPJ/CSLL', aliquota: '0.0228', modo: 'INCLUDED', ruleVersion: 'nao-reformado@caso',
      })
      expect(c.preco.tributosNoPreco.some((t) => t.codigo === 'NAO_REFORMADO:IRPJ/CSLL')).toBe(true)
    }
  })

  it('sem aliquotaNoPreco → ColunasInvalidas ALIQUOTA_NAO_REFORMADO_AUSENTE', async () => {
    const semAliquota = comp({ descricao: 'IRPJ/CSLL', tipo: 'tributo_nao_reformado', valorBruto: m('0.00'), tributos: {}, aliquotaNoPreco: undefined })
    await expect(calcularColunas(CASO_PRESUMIDO, [semAliquota], PROV_PRESUMIDO, [])).rejects.toThrow(ColunasInvalidas)
    await expect(calcularColunas(CASO_PRESUMIDO, [semAliquota], PROV_PRESUMIDO, [])).rejects.toThrow(/ALIQUOTA_NAO_REFORMADO_AUSENTE/)
  })
})

describe('transição — fatorVigencia do catálogo e frações do custo por ano (§5.3/§8)', () => {
  it('2030: ICMS de saída reduzido pelo catálogo (0,18 × 0,8 = 0,144 — nunca fracaoIcmsVigente por cima) e custo com crédito velho ICMS × 0,8 (A1)', async () => {
    const res = await calcularColunas(CASO_PRESUMIDO, [COMPRA_AC101], PROV_PRESUMIDO, [2030])
    const c = colunaDoAno(res, 2030)
    expect(c.regras.find((x) => x.codigo === 'ICMS')).toEqual({
      codigo: 'ICMS', aliquota: '0.144', modo: 'INCLUDED', ruleVersion: 'PRECIFICACAO-TRIBUTOS-COMERCIO-PRESUMIDO@4',
    })
    expect(c.custo.creditosPorTributo.ICMS.toDecimalString()).toBe('144.00') // 180 × fração vigente 0,8
    expect(c.custo.custoLiquido.toDecimalString()).toBe('727.50') // 1.000 − 92,50 − 36 (base) − 144 (crédito velho)
  })
})

describe('AC-110 — 2026 compensável e falha isolada por ano', () => {
  it('2026 NUNCA chama aliqIbsCbs (espião); coluna = estrutura de HOJE (set @1) + aviso de ano-teste', async () => {
    const espiao = jest.fn(aliqDoAno)
    const prov = provDe(SETS_PRESUMIDO, { pisCofinsHoje: r('0.0365'), aliqIbsCbs: espiao })
    const res = await calcularColunas(CASO_PRESUMIDO, [COMPRA_AC101], prov, [2026, 2027, 2033])
    expect(espiao.mock.calls.map((c) => c[0])).toEqual(expect.not.arrayContaining([2026]))
    expect(espiao).toHaveBeenCalledTimes(2)
    const c2026 = colunaDoAno(res, 2026)
    expect(c2026.lado).toBe('reforma')
    // estrutura de HOJE: mesmas regras do set vigente em 2026 (ICMS + PISCOFINS, @1), sem IBS/CBS
    expect(c2026.regras.map((x) => `${x.codigo}@${x.ruleVersion}`)).toEqual([
      'ICMS@PRECIFICACAO-TRIBUTOS-COMERCIO-PRESUMIDO@1', 'PISCOFINS@PRECIFICACAO-TRIBUTOS-COMERCIO-PRESUMIDO@1',
    ])
    expect(c2026.preco.tributosPorFora).toEqual([])
    // custo com tudo zerado + créditos VELHOS integrais (A1): 1.000 − 180 = 820 ≡ custo de HOJE
    expect(c2026.custo.custoLiquido.toDecimalString()).toBe('820.00')
    expect(c2026.avisos).toContain('ano-teste: IBS/CBS compensável — coluna equivale a HOJE')
    expect(res.avisos).not.toContain('ano-teste: IBS/CBS compensável — coluna equivale a HOJE') // aviso de coluna, não do caso
    expect(c2026.comprador.creditoComprador.toDecimalString()).toBe('335.40') // A2: ICMS INCLUDED remanescente ≡ hoje
  })

  it('aliqIbsCbs lança em 2030 → SÓ a coluna 2030 vira ColunaErro com motivo; as demais calculam', async () => {
    const comFalha = async (ano: number): Promise<AliquotasIbsCbs> => {
      if (ano === 2030) throw new Error('calculadora fora do ar')
      return aliqDoAno(ano)
    }
    const prov = provDe(SETS_PRESUMIDO, { pisCofinsHoje: r('0.0365'), aliqIbsCbs: comFalha })
    const res = await calcularColunas(CASO_PRESUMIDO, [COMPRA_AC101], prov, [2026, 2027, 2030, 2033])
    const c2030 = res.anos.find((c) => c.ano === 2030)
    expect(c2030 && ehColunaErro(c2030)).toBe(true)
    expect(c2030 && ehColunaErro(c2030) ? c2030.motivo : '').toContain('calculadora fora do ar')
    expect(colunaDoAno(res, 2027).preco.precoEconomico.toDecimalString()).toBe('1547.87') // custo 727,50 (A1) ÷ 0,47
    expect(colunaDoAno(res, 2033).preco.precoEconomico.toDecimalString()).toBe('1119.23')
  })

  it('anos saem ordenados mesmo pedidos fora de ordem', async () => {
    const res = await calcularColunas(CASO_PRESUMIDO, [COMPRA_AC101], PROV_PRESUMIDO, [2033, 2027])
    expect(res.anos.map((c) => c.ano)).toEqual([2027, 2033])
  })
})

describe('erros de contexto (ColunasInvalidas)', () => {
  it('SIMPLES sem prov.simples → SIMPLES_SEM_CONTEXTO', async () => {
    const semSimples = provDe(SETS_SIMPLES, {})
    await expect(calcularColunas(casoSimples('por_dentro'), [COMPRA_AC101], semSimples, [])).rejects.toThrow(ColunasInvalidas)
    await expect(calcularColunas(casoSimples('por_dentro'), [COMPRA_AC101], semSimples, [])).rejects.toThrow(/SIMPLES_SEM_CONTEXTO/)
  })

  it('SIMPLES sem caso.vendedor.simples → SIMPLES_SEM_CONTEXTO', async () => {
    const caso: CasoPrecificacao = { ...CASO_PRESUMIDO, vendedor: { regime: 'SIMPLES' } }
    await expect(calcularColunas(caso, [COMPRA_AC101], PROV_SIMPLES, [])).rejects.toThrow(/SIMPLES_SEM_CONTEXTO/)
  })

  it('PRESUMIDO/REAL sem prov.pisCofinsHoje → PISCOFINS_AUSENTE', async () => {
    const semPisCofins = provDe(SETS_PRESUMIDO, {})
    await expect(calcularColunas(CASO_PRESUMIDO, [COMPRA_AC101], semPisCofins, [])).rejects.toThrow(ColunasInvalidas)
    await expect(calcularColunas(CASO_PRESUMIDO, [COMPRA_AC101], semPisCofins, [])).rejects.toThrow(/PISCOFINS_AUSENTE/)
    const caso: CasoPrecificacao = { ...CASO_PRESUMIDO, vendedor: { regime: 'REAL' } }
    await expect(calcularColunas(caso, [COMPRA_AC101], semPisCofins, [])).rejects.toThrow(/PISCOFINS_AUSENTE/)
  })

  it('a classe expõe code e name no padrão do motor', async () => {
    expect.assertions(2)
    try {
      await calcularColunas(CASO_PRESUMIDO, [COMPRA_AC101], provDe(SETS_PRESUMIDO, {}), [])
    } catch (e) {
      const err = e as ColunasInvalidas
      expect(err.name).toBe('ColunasInvalidas')
      expect(err.code).toBe('PISCOFINS_AUSENTE')
    }
  })
})

describe('avisos do caso — união sem duplicatas (repasse, overrides)', () => {
  it('repasse ≠ 1 e override aparecem UMA vez no caso, vindos das colunas da reforma', async () => {
    const caso = { ...CASO_PRESUMIDO, repasseFornecedorFrac: r('0.5') }
    const res = await calcularColunas(caso, [comp({ creditavelHojeOverride: false })], PROV_PRESUMIDO, [2027, 2033])
    expect(res.avisos.filter((a) => a.includes('repasse do fornecedor 0.5'))).toHaveLength(1)
    expect(res.avisos.filter((a) => a.includes('override de crédito (hoje)'))).toHaveLength(1)
    expect(new Set(res.avisos).size).toBe(res.avisos.length)
  })
})

// ═════════════════════════ S2 — INDÚSTRIA (§13.3; AC-201/203/204/206) ═════════════════════════

// Sets INDUSTRIA espelhando o seed 0325: IPI OUTSIDE/CONDICIONAL/'input' SÓ nas vigências ≤2026 (o catálogo é
// a autoridade da ESTRUTURA — a linha some de 2027, sem consultar ipiVigente na saída); IS OUTSIDE/
// NAO_RECUPERAVEL/'input' só ≥2027. SIMPLES: DAS (sem IPI por fora — o Simples não destaca) + IS ≥2027.
const L_IPI = { modo: 'OUTSIDE', recuperabilidade: 'CONDICIONAL', fonteAliquota: 'input' }
const L_IS = { modo: 'OUTSIDE', recuperabilidade: 'NAO_RECUPERAVEL', fonteAliquota: 'input' }
const NOVO_IND = [...NOVO, { key: 'IS', valueJson: L_IS }]

function setsIndustria(code: string, simples: boolean): SetCatalogo[] {
  const das = [{ key: 'DAS', valueJson: L_DAS }]
  const hoje = simples
    ? das
    : [{ key: 'ICMS', valueJson: L_ICMS }, { key: 'PISCOFINS', valueJson: L_PISCOFINS }, { key: 'IPI', valueJson: L_IPI }]
  const vigencias: Array<[number, string, string | null, Array<{ key: string; valueJson: unknown }>]> = [
    [1, '2026-01-01', '2026-12-31', hoje],
    [2, '2027-01-01', '2028-12-31', [...(simples ? das : [{ key: 'ICMS', valueJson: L_ICMS }]), ...NOVO_IND]],
    [3, '2029-01-01', '2029-12-31', [...(simples ? das : [{ key: 'ICMS', valueJson: icmsComFator('0.9') }]), ...NOVO_IND]],
    [4, '2030-01-01', '2030-12-31', [...(simples ? das : [{ key: 'ICMS', valueJson: icmsComFator('0.8') }]), ...NOVO_IND]],
    [5, '2031-01-01', '2031-12-31', [...(simples ? das : [{ key: 'ICMS', valueJson: icmsComFator('0.7') }]), ...NOVO_IND]],
    [6, '2032-01-01', '2032-12-31', [...(simples ? das : [{ key: 'ICMS', valueJson: icmsComFator('0.6') }]), ...NOVO_IND]],
    [7, '2033-01-01', null, [...(simples ? das : []), ...NOVO_IND]],
  ]
  return vigencias.map(([version, validFrom, validTo, linhas]) => ({ code, version, status: 'publicado', validFrom, validTo, linhas }))
}
const SETS_IND_PRESUMIDO = setsIndustria('PRECIFICACAO-TRIBUTOS-INDUSTRIA-PRESUMIDO', false)
const SETS_IND_SIMPLES = setsIndustria('PRECIFICACAO-TRIBUTOS-INDUSTRIA-SIMPLES', true)
const PROV_IND_PRESUMIDO = provDe(SETS_IND_PRESUMIDO, { pisCofinsHoje: r('0.0365') })

// Insumo dourado AC-201 (§13.6): NF R$ 1.000 + IPI 100 por fora → pago 1.100; destacados do fornecedor
// ICMS 180 + PIS 16,50 + COFINS 76 (mesmos do AC-101 — o que muda é o IPI, que no industrial vira crédito).
const INSUMO_AC201: Componente = {
  descricao: 'Insumo AC-201',
  tipo: 'insumo',
  valorBruto: m('1100.00'),
  tributos: { icms: m('180.00'), ipi: m('100.00'), pis: m('16.50'), cofins: m('76.00') },
  fornecedorRegime: 'REGULAR',
  regimeItem: 'normal',
  comIbsCbs: false,
}
const insumo = (o: Partial<Componente> = {}): Componente => ({ ...INSUMO_AC201, ...o })

const CASO_INDUSTRIAL: CasoPrecificacao = {
  ...CASO_PRESUMIDO,
  naturezas: ['fabricacao'], // colunas.ts injeta no vendedor (§13.2) — é o que liga a matriz industrial
  ipiSaida: r('0.10'),
}
const casoSimplesII = (modoReforma: 'por_dentro' | 'por_fora'): CasoPrecificacao => ({
  ...CASO_INDUSTRIAL,
  ipiSaida: undefined, // Simples não destaca IPI na saída (§13.3) — e o set INDUSTRIA-SIMPLES nem tem a linha
  vendedor: { regime: 'SIMPLES', simples: { anexo: 'II', rbt12: m('1000000.00'), modoReforma } },
})
const PROV_IND_SIMPLES = provDe(SETS_IND_SIMPLES, { simples: aliquotasSimplesPrecificacao(TAB, 'II', m('1000000.00')) })

describe('AC-201 — dourado Presumido INDUSTRIAL (ipi_saida 10%, is 0; insumo credita ICMS + IPI)', () => {
  let res: ResultadoColunas
  beforeAll(async () => {
    res = await calcularColunas(CASO_INDUSTRIAL, [INSUMO_AC201], PROV_IND_PRESUMIDO, [2026, 2027, 2030, 2033])
  })

  it('HOJE: custo 820,00 = 1.100 − ICMS 180 − IPI 100 (§13.2 — o IPI pago volta como crédito; mesmo 820 do AC-101)', () => {
    const h = res.hoje
    expect(h.custo.custoLiquido.toDecimalString()).toBe('820.00')
    expect(h.custo.creditosPorTributo.ICMS.toDecimalString()).toBe('180.00')
    expect(h.custo.creditosPorTributo.IPI.toDecimalString()).toBe('100.00')
    expect(h.custo.creditosTotal.toDecimalString()).toBe('280.00')
  })

  it('HOJE: INCLUDED igual comércio (preço 1.863,34; ICMS 335,40 + PISCOFINS 55,77) e IPI 10% POR FORA = 186,33 (G04)', () => {
    const h = res.hoje
    expect(h.preco.precoEconomico.toDecimalString()).toBe('1863.34') // IPI por fora NÃO entra no divisor
    expect(valorTributo(h.preco.tributosNoPreco, 'ICMS')).toBe('335.40')
    expect(valorTributo(h.preco.tributosNoPreco, 'PISCOFINS')).toBe('55.77')
    expect(valorTributo(h.preco.tributosPorFora, 'IPI')).toBe('186.33') // 10% × preço econômico, 1 arredondamento
    expect(h.preco.totalTributosPorFora.toDecimalString()).toBe('186.33')
    // total da nota = preço econômico + IPI por fora (§13.3)
    expect(h.preco.totalNota.toDecimalString()).toBe('2049.67')
    expect(h.preco.precoEconomico.add(m('186.33')).toDecimalString()).toBe(h.preco.totalNota.toDecimalString())
    expect(h.preco.lucroUnitario.toDecimalString()).toBe('372.66') // lucro não muda: IPI é por fora
  })

  it('HOJE: regras citam a linha IPI OUTSIDE do set INDUSTRIA @1 com a alíquota do caso (fonte input)', () => {
    expect(res.hoje.regras).toEqual([
      { codigo: 'ICMS', aliquota: '0.18', modo: 'INCLUDED', ruleVersion: 'PRECIFICACAO-TRIBUTOS-INDUSTRIA-PRESUMIDO@1' },
      { codigo: 'PISCOFINS', aliquota: '0.0365', modo: 'INCLUDED', ruleVersion: 'PRECIFICACAO-TRIBUTOS-INDUSTRIA-PRESUMIDO@1' },
      { codigo: 'IPI', aliquota: '0.1', modo: 'OUTSIDE', ruleVersion: 'PRECIFICACAO-TRIBUTOS-INDUSTRIA-PRESUMIDO@1' },
    ])
  })

  it('HOJE: comprador NÃO credita o IPI por fora (v1 §13.3) — crédito só ICMS 335,40; memória registra a limitação', () => {
    expect(res.hoje.comprador.creditoComprador.toDecimalString()).toBe('335.40')
    expect(res.hoje.comprador.custoCompradorLiquido.toDecimalString()).toBe('1714.27') // 2.049,67 − 335,40 (paga o IPI)
    expect(res.hoje.comprador.memoria.map((p) => p.valor).join(' '))
      .toContain('IPI por fora não creditado ao comprador (v1 — cliente industrial creditaria; S4)')
  })

  it('2026 ≡ HOJE também no industrial (A1/A2): custo, preço, IPI por fora, total, lucro E comprador', () => {
    const c = colunaDoAno(res, 2026)
    const h = res.hoje
    expect(c.custo.custoLiquido.toDecimalString()).toBe('820.00') // crédito velho de IPI remanesce em 2026
    expect(c.preco.precoEconomico.toDecimalString()).toBe(h.preco.precoEconomico.toDecimalString())
    expect(valorTributo(c.preco.tributosPorFora, 'IPI')).toBe('186.33')
    expect(c.preco.totalNota.toDecimalString()).toBe(h.preco.totalNota.toDecimalString())
    expect(c.preco.lucroUnitario.toDecimalString()).toBe(h.preco.lucroUnitario.toDecimalString())
    // comprador: o IPI por fora é CONDICIONAL e NÃO credita nem no ramo reforma (v1) — invariante preservado
    expect(c.comprador.creditoComprador.toDecimalString()).toBe('335.40')
    expect(c.comprador.custoCompradorLiquido.toDecimalString()).toBe('1714.27')
    expect(c.comprador.memoria.map((p) => p.valor).join(' ')).toContain('IPI por fora não creditado ao comprador')
  })

  it('2027+: SEM linha IPI (estrutura do catálogo) e SEM linha IS (is_rate ausente = 0 → filtro efetiva-0)', () => {
    for (const ano of [2027, 2030, 2033]) {
      const c = colunaDoAno(res, ano)
      expect(c.regras.map((x) => x.codigo)).not.toContain('IPI')
      expect(c.regras.map((x) => x.codigo)).not.toContain('IS')
    }
    expect(colunaDoAno(res, 2027).regras.map((x) => x.codigo)).toEqual(['ICMS', 'IBS', 'CBS'])
  })

  it('2027 (A1): custo 727,50 (base 907,50 + crédito velho ICMS 180; IPI zerou em corte seco) — igual AC-101', () => {
    const c = colunaDoAno(res, 2027)
    expect(c.custo.custoLiquido.toDecimalString()).toBe('727.50')
    expect(c.custo.creditosPorTributo.ICMS.toDecimalString()).toBe('180.00')
    expect(c.custo.creditosPorTributo.IPI.toDecimalString()).toBe('0.00') // IPI não tem remanescente de 2027
    expect(c.preco.precoEconomico.toDecimalString()).toBe('1547.87')
    expect(c.comprador.creditoComprador.toDecimalString()).toBe('291.31') // ICMS 278,62 + IBS 1,27 + CBS 11,42
  })

  it('2033 ≡ AC-101 2033 quando isRate=0 (custo neutro p/ quem credita; sem IPI, sem IS)', () => {
    const c = colunaDoAno(res, 2033)
    expect(c.custo.custoLiquido.toDecimalString()).toBe('727.50')
    expect(c.preco.precoEconomico.toDecimalString()).toBe('1119.23')
    expect(valorTributo(c.preco.tributosPorFora, 'IBS')).toBe('198.10')
    expect(valorTributo(c.preco.tributosPorFora, 'CBS')).toBe('98.49')
    expect(c.preco.totalNota.toDecimalString()).toBe('1415.82') // 6h (CALC-7): 1.119,23 + 198,10 + 98,49
    expect(c.preco.lucroUnitario.toDecimalString()).toBe('223.85')
    expect(c.comprador.creditoComprador.toDecimalString()).toBe('296.59')
    expect(c.comprador.custoCompradorLiquido.toDecimalString()).toBe('1119.23') // 6h (CALC-7): 1.415,82 − 296,59
  })

  it('sem avisos de caso no dourado limpo (nenhum aviso de IS quando is_rate = 0)', () => {
    expect(res.avisos).toEqual([])
  })
})

describe('AC-204 — Imposto Seletivo 8% (2027+ por fora, não creditável, base simplificada)', () => {
  let res: ResultadoColunas
  beforeAll(async () => {
    res = await calcularColunas({ ...CASO_INDUSTRIAL, isRate: r('0.08') }, [INSUMO_AC201], PROV_IND_PRESUMIDO, [2027, 2033])
  })

  it('HOJE: sem linha IS (estrutura ≤2026 não a tem — o catálogo comanda) e colunas ≡ AC-201', () => {
    expect(res.hoje.regras.map((x) => x.codigo)).toEqual(['ICMS', 'PISCOFINS', 'IPI'])
    expect(res.hoje.preco.totalNota.toDecimalString()).toBe('2049.67')
  })

  it('2027: linha IS 8% por fora (123,83) somando na nota (1.684,39); regras citam IS OUTSIDE do set @2', () => {
    const c = colunaDoAno(res, 2027)
    expect(c.regras).toContainEqual(
      { codigo: 'IS', aliquota: '0.08', modo: 'OUTSIDE', ruleVersion: 'PRECIFICACAO-TRIBUTOS-INDUSTRIA-PRESUMIDO@2' },
    )
    expect(valorTributo(c.preco.tributosPorFora, 'IS')).toBe('123.83')
    expect(c.preco.totalTributosPorFora.toDecimalString()).toBe('136.52') // IBS 1,27 + CBS 11,42 + IS 123,83 (o IS não tem base reduzida)
    expect(c.preco.totalNota.toDecimalString()).toBe('1684.39')
  })

  it('2027: comprador NÃO credita o IS (BR-002, NAO_RECUPERAVEL) — crédito segue 291,31; custo paga o IS', () => {
    const c = colunaDoAno(res, 2027)
    expect(c.comprador.creditoComprador.toDecimalString()).toBe('291.31') // ICMS + IBS + CBS, sem IS
    expect(c.comprador.custoCompradorLiquido.toDecimalString()).toBe('1393.08') // 1.684,39 − 291,31
  })

  it('2033: IS 89,54 por fora; total 1.505,36; comprador credita só IBS+CBS 296,59 → custo 1.208,77', () => {
    const c = colunaDoAno(res, 2033)
    expect(valorTributo(c.preco.tributosPorFora, 'IS')).toBe('89.54')
    // 6h (CALC-7): 1.119,23 + IBS 198,10 + CBS 98,49 + IS 89,54 — a soma dos arredondados, como a NF-e
    expect(c.preco.totalNota.toDecimalString()).toBe('1505.36')
    expect(c.comprador.creditoComprador.toDecimalString()).toBe('296.59')
    expect(c.comprador.custoCompradorLiquido.toDecimalString()).toBe('1208.77')
  })

  it('aviso da simplificação v1 nas colunas com IS e na união do caso', () => {
    const AVISO_IS = 'IS: base simplificada — não composto na base do IBS/CBS (v1)'
    expect(colunaDoAno(res, 2027).avisos).toContain(AVISO_IS)
    expect(colunaDoAno(res, 2033).avisos).toContain(AVISO_IS)
    expect(res.avisos).toContain(AVISO_IS)
    expect(res.avisos.filter((a) => a === AVISO_IS)).toHaveLength(1) // união sem duplicatas
  })

  it('is_rate 0 → NENHUMA linha IS em nenhum ano (filtro efetiva-0; selado no AC-201)', async () => {
    const res0 = await calcularColunas({ ...CASO_INDUSTRIAL, isRate: r('0') }, [INSUMO_AC201], PROV_IND_PRESUMIDO, [2027, 2033])
    for (const ano of [2027, 2033]) {
      expect(colunaDoAno(res0, ano).regras.map((x) => x.codigo)).not.toContain('IS')
      expect(colunaDoAno(res0, ano).preco.tributosPorFora.map((t) => t.codigo)).not.toContain('IS')
    }
    expect(res0.avisos).toEqual([])
  })
})

// 6i (D-6i-5): de 2027 em diante a indústria do Simples é tributada pelo Anexo I (LC 123 art. 18 §4º I e §5º, red. LC 214)
// — 8,45% no lugar de 8,95%. Os números de 2027+ foram refeitos à mão a partir da tabela do Anexo I; hoje e 2026 não mudam.
describe('AC-203 — Simples Anexo II (faixa 4: DAS efetivo 8,95% até 2026; Anexo I, 8,45%, de 2027 em diante)', () => {
  it('por FORA: 2026 = DAS cheio do Anexo II (0,0895); 2027 = DAS do Anexo I − (PIS+COFINS) = 0,0714025', async () => {
    const res = await calcularColunas(casoSimplesII('por_fora'), [INSUMO_AC201], PROV_IND_SIMPLES, [2026, 2027])
    expect(colunaDoAno(res, 2026).regras.find((x) => x.codigo === 'DAS')?.aliquota).toBe('0.0895')
    const c27 = colunaDoAno(res, 2027)
    expect(c27.regras.find((x) => x.codigo === 'DAS')?.aliquota).toBe('0.0714025')
    // custo 2027: base 1.100 − (16,50 + 76 + 100) = 907,50 + IBS/CBS creditado pleno (por fora, §4.2)
    expect(c27.custo.custoLiquido.toDecimalString()).toBe('907.50')
    expect(valorTributo(c27.preco.tributosPorFora, 'IBS')).toBe('1.57')
    expect(valorTributo(c27.preco.tributosPorFora, 'CBS')).toBe('14.12')
    expect(c27.preco.precoEconomico.toDecimalString()).toBe('1568.45')
    expect(c27.preco.totalNota.toDecimalString()).toBe('1584.14') // 6h (CALC-7): 1.568,45 + 1,57 + 14,12
  })

  it('por FORA 2030: ICMS gradual — DAS = 0,0714025 − 0,0283075×0,2 = 0,065741', async () => {
    const res = await calcularColunas(casoSimplesII('por_fora'), [INSUMO_AC201], PROV_IND_SIMPLES, [2030])
    expect(colunaDoAno(res, 2030).regras.find((x) => x.codigo === 'DAS')?.aliquota).toBe('0.065741')
  })

  it('por FORA 2033: DAS = 0,0845 − 0,0130975 − 0,0283075 = 0,043095 + IBS/CBS por fora + crédito pleno na compra', async () => {
    const res = await calcularColunas(casoSimplesII('por_fora'), [INSUMO_AC201], PROV_IND_SIMPLES, [2033])
    const c = colunaDoAno(res, 2033)
    expect(c.regras).toEqual([
      { codigo: 'DAS', aliquota: '0.043095', modo: 'INCLUDED', ruleVersion: 'PRECIFICACAO-TRIBUTOS-INDUSTRIA-SIMPLES@7' },
      { codigo: 'IBS', aliquota: '0.177', modo: 'OUTSIDE', ruleVersion: 'PRECIFICACAO-TRIBUTOS-INDUSTRIA-SIMPLES@7' },
      { codigo: 'CBS', aliquota: '0.088', modo: 'OUTSIDE', ruleVersion: 'PRECIFICACAO-TRIBUTOS-INDUSTRIA-SIMPLES@7' },
    ])
    expect(c.custo.custoLiquido.toDecimalString()).toBe('727.50') // crédito IBS/CBS pleno (192,79) na compra
    expect(c.preco.precoEconomico.toDecimalString()).toBe('1198.70')
    expect(valorTributo(c.preco.tributosPorFora, 'IBS')).toBe('212.17')
    expect(valorTributo(c.preco.tributosPorFora, 'CBS')).toBe('105.49')
    expect(c.preco.totalNota.toDecimalString()).toBe('1516.36')
    expect(c.comprador.creditoComprador.toDecimalString()).toBe('317.66') // Σ IBS+CBS por fora
  })

  it('por DENTRO: hoje pelo Anexo II e 2027+ pelo Anexo I (1.100 ÷ (1 − 0,35 − 0,0845)), sem por fora + aviso — compra de fornecedor Simples isola o efeito do preço', async () => {
    // custo reform-neutro (nada sai da base, sem IBS/CBS por fora, crédito 0) — mesmo desenho do AC-103
    const compra = insumo({ descricao: 'Insumo de fornecedor Simples', fornecedorRegime: 'SIMPLES_POR_DENTRO', tributos: { icms: m('50.00') } })
    const res = await calcularColunas(casoSimplesII('por_dentro'), [compra], PROV_IND_SIMPLES, [2027, 2033])
    expect(res.hoje.preco.precoEconomico.toDecimalString()).toBe('1962.53') // custo 1.100 ÷ (1 − 0,35 − 0,0895)
    expect(valorTributo(res.hoje.preco.tributosNoPreco, 'DAS')).toBe('175.65')
    for (const ano of [2027, 2033]) {
      const c = colunaDoAno(res, ano)
      expect(c.preco.precoEconomico.toDecimalString()).toBe('1945.18')
      expect(c.preco.totalNota.toDecimalString()).toBe('1945.18')
      expect(c.preco.tributosPorFora).toEqual([]) // IBS/CBS removidos (ficam no DAS); IS 0 filtrado
      expect(c.preco.lucroUnitario.toDecimalString()).toBe('389.04') // a mesma margem de 20%, sobre o preço menor
      expect(c.avisos).toContain('Simples por dentro: não há IBS/CBS por fora, os dois ficam no DAS; o cliente B2B credita o IBS/CBS que está no DAS')
    }
  })
})

describe('§13.3/recon #8 — regimeItemPrevalente considera insumo (caso industrial detecta ST/monofásico)', () => {
  it('insumo ST: ICMS de saída 0 em HOJE (retido na compra) — antes da S2 o insumo nem era olhado', async () => {
    const res = await calcularColunas(
      CASO_INDUSTRIAL, [insumo({ regimeItem: 'st', tributos: { icms: m('180.00'), icmsSt: m('50.00') } })], PROV_IND_PRESUMIDO, [],
    )
    expect(res.hoje.regras.find((x) => x.codigo === 'ICMS')?.aliquota).toBe('0')
    expect(valorTributo(res.hoje.preco.tributosNoPreco, 'ICMS')).toBe('0.00')
  })

  it('mistura insumo st (600) + mercadoria normal (400): prevalece st (maior Σ valorBruto) + aviso', async () => {
    const res = await calcularColunas(CASO_INDUSTRIAL, [
      insumo({ descricao: 'A st', regimeItem: 'st', valorBruto: m('600.00'), tributos: {} }),
      comp({ descricao: 'B normal', valorBruto: m('400.00'), tributos: {} }),
    ], PROV_IND_PRESUMIDO, [])
    expect(valorTributo(res.hoje.preco.tributosNoPreco, 'ICMS')).toBe('0.00')
    expect(res.avisos).toContain('linhas com regimes de item diferentes; prevalece st')
  })
})

describe('AC-206 — natureza não suportada: erro claro do motor, nunca cálculo silencioso de comércio', () => {
  it('naturezas MISTAS → rejeita com NATUREZA_NAO_SUPORTADA (HOJE não é blindada: erro propaga)', async () => {
    // Nos ANOS o try/catch existente viraria ColunaErro com o motivo; como HOJE calcula primeiro e propaga
    // (desenho da 1a — AC-110 blinda só os anos), o chamador recebe o erro claro do motor.
    // S3/AC-305: 'servico' PURA destravou (frente B, §14.2) — coberta pelos describes S3 adiante; MISTAS
    // seguem erro até a Sprint 4 (AC-206 mantido).
    const misto: CasoPrecificacao = { ...CASO_INDUSTRIAL, naturezas: ['fabricacao', 'servico'] }
    await expect(calcularColunas(misto, [INSUMO_AC201], PROV_IND_PRESUMIDO, [2027])).rejects.toThrow(/NATUREZA_NAO_SUPORTADA/)
  })
})

describe('§13.3 — Simples POR DENTRO industrial com IS: o IS SOBREVIVE ao filtro do por-dentro', () => {
  it('por_dentro remove SÓ IBS/CBS (filtro por código) — a linha IS segue por fora nas colunas 2027+', async () => {
    // Selo contra refactor futuro: se o filtro do por-dentro virar "remove todo OUTSIDE", o IS sumiria —
    // errado: o Imposto Seletivo é devido POR FORA do DAS mesmo no Simples por dentro (LC 214; §13.3).
    const res = await calcularColunas(
      { ...casoSimplesII('por_dentro'), isRate: r('0.08') }, [INSUMO_AC201], PROV_IND_SIMPLES, [2027, 2033],
    )
    for (const ano of [2027, 2033]) {
      const c = colunaDoAno(res, ano)
      expect(c.preco.tributosPorFora.map((t) => t.codigo)).toEqual(['IS']) // IBS/CBS fora (no DAS); IS fica
      expect(c.avisos).toContain('Simples por dentro: não há IBS/CBS por fora, os dois ficam no DAS; o cliente B2B credita o IBS/CBS que está no DAS')
      expect(c.avisos).toContain('IS: base simplificada — não composto na base do IBS/CBS (v1)')
    }
  })
})

// ═════════════════════════ S3 — SERVIÇO (§14.3; AC-301/303/305 + aviso Anexo IV) ═════════════════════════

// Sets SERVICO espelhando o seed planejado 0327 (§14.3): ISS INCLUDED/NAO_RECUPERAVEL/'input' nas vigências
// ≤2032 — a rampa 2029-2032 é o fatorVigencia 0,9..0,6 do CATÁLOGO (nunca fração aplicada por cima, §8) — e a
// linha SOME em 2033; PISCOFINS só na vigência ≤2026; IS OUTSIDE/'input' ≥2027 (o Seletivo alcança serviços
// específicos, ex.: apostas — 0 = não sujeito, linha filtrada) e IBS/CBS ≥2027 (mesma tríade NOVO_IND dos
// sets INDUSTRIA). SIMPLES: DAS em TODAS as vigências + IS/IBS/CBS ≥2027 (molde 0325).
const L_ISS = { modo: 'INCLUDED', recuperabilidade: 'NAO_RECUPERAVEL', fonteAliquota: 'input' }
const issComFator = (f: string) => ({ ...L_ISS, fatorVigencia: f })

function setsServico(code: string, simples: boolean): SetCatalogo[] {
  const das = [{ key: 'DAS', valueJson: L_DAS }]
  const vigencias: Array<[number, string, string | null, Array<{ key: string; valueJson: unknown }>]> = [
    [1, '2026-01-01', '2026-12-31', simples ? das : [{ key: 'ISS', valueJson: L_ISS }, { key: 'PISCOFINS', valueJson: L_PISCOFINS }]],
    [2, '2027-01-01', '2028-12-31', [...(simples ? das : [{ key: 'ISS', valueJson: L_ISS }]), ...NOVO_IND]],
    [3, '2029-01-01', '2029-12-31', [...(simples ? das : [{ key: 'ISS', valueJson: issComFator('0.9') }]), ...NOVO_IND]],
    [4, '2030-01-01', '2030-12-31', [...(simples ? das : [{ key: 'ISS', valueJson: issComFator('0.8') }]), ...NOVO_IND]],
    [5, '2031-01-01', '2031-12-31', [...(simples ? das : [{ key: 'ISS', valueJson: issComFator('0.7') }]), ...NOVO_IND]],
    [6, '2032-01-01', '2032-12-31', [...(simples ? das : [{ key: 'ISS', valueJson: issComFator('0.6') }]), ...NOVO_IND]],
    [7, '2033-01-01', null, [...(simples ? das : []), ...NOVO_IND]],
  ]
  return vigencias.map(([version, validFrom, validTo, linhas]) => ({ code, version, status: 'publicado', validFrom, validTo, linhas }))
}
const SETS_SERV_PRESUMIDO = setsServico('PRECIFICACAO-TRIBUTOS-SERVICO-PRESUMIDO', false)
const SETS_SERV_SIMPLES = setsServico('PRECIFICACAO-TRIBUTOS-SERVICO-SIMPLES', true)
const PROV_SERV_PRESUMIDO = provDe(SETS_SERV_PRESUMIDO, { pisCofinsHoje: r('0.0365') })
const PROV_SERV_SIMPLES_III = provDe(SETS_SERV_SIMPLES, { simples: aliquotasSimplesPrecificacao(TAB, 'III', m('500000.00')) })
const PROV_SERV_SIMPLES_IV = provDe(SETS_SERV_SIMPLES, { simples: aliquotasSimplesPrecificacao(TAB, 'IV', m('500000.00')) })

// Componentes do dourado AC-301 (§14.6 — os MESMOS da frente B): mão de obra 300 + insumo 200 (ICMS 36
// destacado) + serviço tomado 100. HOJE nada credita no prestador Presumido (ICMS fica no custo — §14.2).
const MAO_DE_OBRA_301: Componente = {
  descricao: 'Equipe', tipo: 'mao_de_obra', valorBruto: m('300.00'), tributos: {},
  fornecedorRegime: 'REGULAR', regimeItem: 'normal', comIbsCbs: false,
}
const INSUMO_301: Componente = {
  descricao: 'Material aplicado', tipo: 'insumo', valorBruto: m('200.00'), tributos: { icms: m('36.00') },
  fornecedorRegime: 'REGULAR', regimeItem: 'normal', comIbsCbs: false,
}
const TOMADO_301: Componente = {
  descricao: 'Serviço tomado', tipo: 'servico_tomado', valorBruto: m('100.00'), tributos: {},
  fornecedorRegime: 'REGULAR', regimeItem: 'normal', comIbsCbs: false,
}

const CASO_SERVICO: CasoPrecificacao = {
  ...CASO_PRESUMIDO,
  naturezas: ['servico'], // colunas.ts injeta no vendedor (§13.2/§14.2) — liga a matriz do prestador (frente B)
  icmsSaida: r('0'), // prestador puro não é contribuinte de ICMS — e os sets SERVICO nem têm a key
  issSaida: r('0.05'), // alíquota municipal (fonte 'input', como o ICMS do comércio)
}
const casoSimplesServ = (anexo: 'III' | 'IV', modoReforma: 'por_dentro' | 'por_fora', rbt12 = '500000.00'): CasoPrecificacao => ({
  ...CASO_SERVICO,
  issSaida: undefined, // ISS do Simples fica DENTRO do DAS (§14.3) — o set SERVICO-SIMPLES nem tem a linha
  vendedor: { regime: 'SIMPLES', simples: { anexo, rbt12: m(rbt12), modoReforma } },
})

describe('AC-301 — dourado Presumido SERVIÇO (iss_saida 5%; prestador não credita ICMS → custo 600)', () => {
  let res: ResultadoColunas
  beforeAll(async () => {
    res = await calcularColunas(CASO_SERVICO, [MAO_DE_OBRA_301, INSUMO_301, TOMADO_301], PROV_SERV_PRESUMIDO, [2027, 2029, 2031, 2033])
  })

  it('HOJE: custo 600,00 (ICMS 36 do insumo FICA no custo — §14.2) → preço 1.064,77; ISS 53,24 + PISCOFINS 38,86; lucro 212,95', () => {
    const h = res.hoje
    expect(h.custo.custoLiquido.toDecimalString()).toBe('600.00')
    expect(h.preco.precoEconomico.toDecimalString()).toBe('1064.77') // 600 ÷ (1 − 0,15 − 0,20 − 0,05 − 0,0365)
    expect(valorTributo(h.preco.tributosNoPreco, 'ISS')).toBe('53.24')
    expect(valorTributo(h.preco.tributosNoPreco, 'PISCOFINS')).toBe('38.86')
    expect(h.preco.tributosPorFora).toEqual([])
    expect(h.preco.totalNota.toDecimalString()).toBe('1064.77')
    expect(h.preco.lucroUnitario.toDecimalString()).toBe('212.95')
  })

  it('HOJE: regras citam a linha ISS INCLUDED do set SERVICO @1 com a alíquota do caso (fonte input)', () => {
    expect(res.hoje.regras).toEqual([
      { codigo: 'ISS', aliquota: '0.05', modo: 'INCLUDED', ruleVersion: 'PRECIFICACAO-TRIBUTOS-SERVICO-PRESUMIDO@1' },
      { codigo: 'PISCOFINS', aliquota: '0.0365', modo: 'INCLUDED', ruleVersion: 'PRECIFICACAO-TRIBUTOS-SERVICO-PRESUMIDO@1' },
    ])
  })

  it('HOJE: comprador B2B credita 0 — ISS não credita POR CONSTRUÇÃO (§5.5 credita a linha ICMS, que não existe)', () => {
    expect(res.hoje.comprador.creditoComprador.toDecimalString()).toBe('0.00')
    expect(res.hoje.comprador.custoCompradorLiquido.toDecimalString()).toBe('1064.77')
  })

  it('2027: ISS pleno (0,05) + IBS/CBS por fora; SEM linha IS (is_rate ausente = 0 → filtro efetiva-0)', () => {
    const c = colunaDoAno(res, 2027)
    expect(c.regras.map((x) => x.codigo)).toEqual(['ISS', 'IBS', 'CBS'])
    expect(c.regras.find((x) => x.codigo === 'ISS')?.aliquota).toBe('0.05')
  })

  it('2029/2031: rampa do CATÁLOGO — ISS efetivo 0,045 (0,05×0,9) e 0,035 (0,05×0,7); nunca fracaoIssVigente por cima (§8)', () => {
    expect(colunaDoAno(res, 2029).regras.find((x) => x.codigo === 'ISS')).toEqual(
      { codigo: 'ISS', aliquota: '0.045', modo: 'INCLUDED', ruleVersion: 'PRECIFICACAO-TRIBUTOS-SERVICO-PRESUMIDO@3' },
    )
    expect(colunaDoAno(res, 2031).regras.find((x) => x.codigo === 'ISS')).toEqual(
      { codigo: 'ISS', aliquota: '0.035', modo: 'INCLUDED', ruleVersion: 'PRECIFICACAO-TRIBUTOS-SERVICO-PRESUMIDO@5' },
    )
  })

  it('2033: SEM linha ISS (extinto — o catálogo comanda); custo 564,00 com crédito de entrada PLENO (IBSCBS 69,96)', () => {
    const c = colunaDoAno(res, 2033)
    expect(c.regras).toEqual([
      { codigo: 'IBS', aliquota: '0.177', modo: 'OUTSIDE', ruleVersion: 'PRECIFICACAO-TRIBUTOS-SERVICO-PRESUMIDO@7' },
      { codigo: 'CBS', aliquota: '0.088', modo: 'OUTSIDE', ruleVersion: 'PRECIFICACAO-TRIBUTOS-SERVICO-PRESUMIDO@7' },
    ])
    expect(c.custo.custoLiquido.toDecimalString()).toBe('564.00') // 300 + (200 − ICMS 36 que saiu da base) + 100
    expect(c.custo.creditosPorTributo.IBSCBS.toDecimalString()).toBe('69.96') // 43,46 (insumo) + 26,50 (tomado)
    expect(c.preco.precoEconomico.toDecimalString()).toBe('867.69') // 564 ÷ (1 − 0,15 − 0,20)
    expect(valorTributo(c.preco.tributosPorFora, 'IBS')).toBe('153.58')
    expect(valorTributo(c.preco.tributosPorFora, 'CBS')).toBe('76.36')
    expect(c.preco.totalNota.toDecimalString()).toBe('1097.63')
    expect(c.preco.lucroUnitario.toDecimalString()).toBe('173.54')
  })

  it('2033: comprador B2B credita IBS+CBS (229,94) → custo do comprador 867,69', () => {
    const c = colunaDoAno(res, 2033)
    expect(c.comprador.creditoComprador.toDecimalString()).toBe('229.94')
    expect(c.comprador.custoCompradorLiquido.toDecimalString()).toBe('867.69')
  })

  it('issSaida ausente → linha ISS 0 VISÍVEL (INCLUDED nunca passa pelo filtro efetiva-0 — 0 é informação, NFR-002)', async () => {
    const res0 = await calcularColunas({ ...CASO_SERVICO, issSaida: undefined }, [MAO_DE_OBRA_301, INSUMO_301, TOMADO_301], PROV_SERV_PRESUMIDO, [])
    expect(res0.hoje.regras.find((x) => x.codigo === 'ISS')?.aliquota).toBe('0')
    expect(valorTributo(res0.hoje.preco.tributosNoPreco, 'ISS')).toBe('0.00')
  })
})

describe('AC-303 — Simples SERVIÇO Anexo III por fora (faixa 3: DAS efetivo 9,972%; parcela ISS sai GRADUAL)', () => {
  // Componente SÓ mao_de_obra (linha integral nos DOIS lados, BR-101): isola a régua do DAS com números
  // natureza-independentes — o custo do prestador com créditos é assunto do AC-301/frente B.
  let res: ResultadoColunas
  beforeAll(async () => {
    res = await calcularColunas(casoSimplesServ('III', 'por_fora'), [MAO_DE_OBRA_301], PROV_SERV_SIMPLES_III, [2026, 2027, 2029, 2033])
  })

  it('HOJE e 2026: DAS CHEIO (0,09972) — nada saiu ainda; preço 545,18', () => {
    expect(res.hoje.regras).toEqual([
      { codigo: 'DAS', aliquota: '0.09972', modo: 'INCLUDED', ruleVersion: 'PRECIFICACAO-TRIBUTOS-SERVICO-SIMPLES@1' },
    ])
    expect(res.hoje.preco.precoEconomico.toDecimalString()).toBe('545.18') // 300 ÷ (1 − 0,35 − 0,09972)
    expect(colunaDoAno(res, 2026).regras.find((x) => x.codigo === 'DAS')?.aliquota).toBe('0.09972')
  })

  it('2027: saem SÓ PIS/COFINS (corte seco) — DAS 0,08316648; ISS × (1 − 1) = 0 AINDA no DAS', () => {
    const c = colunaDoAno(res, 2027)
    expect(c.regras.find((x) => x.codigo === 'DAS')?.aliquota).toBe('0.08316648') // 0,09972 − 0,01655352
    expect(valorTributo(c.preco.tributosPorFora, 'IBS')).toBe('0.53')
    expect(valorTributo(c.preco.tributosPorFora, 'CBS')).toBe('4.76')
  })

  it('2029: ISS sai GRADUAL — DAS 0,07992558 = 0,08316648 − 0,032409 × 0,1 (ADCT 129; parcela ICMS inexistente nos anexos de serviço → nada mais sai)', () => {
    expect(colunaDoAno(res, 2029).regras.find((x) => x.codigo === 'DAS')?.aliquota).toBe('0.07992558')
  })

  it('2033: ISS saiu INTEIRO — DAS 0,05075748 + IBS/CBS por fora; preço 500,63, nota 633,30, comprador credita 132,67', () => {
    const c = colunaDoAno(res, 2033)
    expect(c.regras).toEqual([
      { codigo: 'DAS', aliquota: '0.05075748', modo: 'INCLUDED', ruleVersion: 'PRECIFICACAO-TRIBUTOS-SERVICO-SIMPLES@7' },
      { codigo: 'IBS', aliquota: '0.177', modo: 'OUTSIDE', ruleVersion: 'PRECIFICACAO-TRIBUTOS-SERVICO-SIMPLES@7' },
      { codigo: 'CBS', aliquota: '0.088', modo: 'OUTSIDE', ruleVersion: 'PRECIFICACAO-TRIBUTOS-SERVICO-SIMPLES@7' },
    ])
    expect(c.preco.precoEconomico.toDecimalString()).toBe('500.63')
    expect(valorTributo(c.preco.tributosNoPreco, 'DAS')).toBe('25.41')
    expect(valorTributo(c.preco.tributosPorFora, 'IBS')).toBe('88.61')
    expect(valorTributo(c.preco.tributosPorFora, 'CBS')).toBe('44.06')
    expect(c.preco.totalNota.toDecimalString()).toBe('633.30')
    expect(c.comprador.creditoComprador.toDecimalString()).toBe('132.67') // Σ IBS+CBS por fora
  })
})

describe('§14.3 — Anexo IV: aviso ESTRUTURAL do CPP em todas as colunas + DP-5 preservado (regressão)', () => {
  const AVISO_IV = 'Anexo IV: CPP fora do DAS não entra no preço (v1)'

  it('por FORA: aviso em HOJE, 2026, 2027 e 2033 (estrutural do anexo, não do ano) e UMA vez na união do caso', async () => {
    const res = await calcularColunas(casoSimplesServ('IV', 'por_fora'), [MAO_DE_OBRA_301], PROV_SERV_SIMPLES_IV, [2026, 2027, 2033])
    for (const c of [res.hoje, colunaDoAno(res, 2026), colunaDoAno(res, 2027), colunaDoAno(res, 2033)]) {
      expect(c.avisos).toContain(AVISO_IV)
    }
    expect(res.avisos.filter((a) => a === AVISO_IV)).toHaveLength(1) // união sem duplicatas
    // faixa 3 do IV: efetiva 7,716%; 2027 = − PIS/COFINS (0,0185184); 2033 = − ISS 0,030864 inteiro
    expect(res.hoje.regras.find((x) => x.codigo === 'DAS')?.aliquota).toBe('0.07716')
    expect(colunaDoAno(res, 2027).regras.find((x) => x.codigo === 'DAS')?.aliquota).toBe('0.0586416')
    expect(colunaDoAno(res, 2033).regras.find((x) => x.codigo === 'DAS')?.aliquota).toBe('0.0277776')
  })

  it('por DENTRO (DP-5): preço idêntico em todas as colunas (523,71; DAS 40,41; sem por-fora) + os DOIS avisos', async () => {
    const res = await calcularColunas(casoSimplesServ('IV', 'por_dentro'), [MAO_DE_OBRA_301], PROV_SERV_SIMPLES_IV, [2027, 2033])
    expect(res.hoje.preco.precoEconomico.toDecimalString()).toBe('523.71') // 300 ÷ (1 − 0,35 − 0,07716)
    expect(valorTributo(res.hoje.preco.tributosNoPreco, 'DAS')).toBe('40.41')
    expect(res.hoje.avisos).toContain(AVISO_IV)
    for (const ano of [2027, 2033]) {
      const c = colunaDoAno(res, ano)
      expect(c.preco.precoEconomico.toDecimalString()).toBe('523.71')
      expect(c.preco.totalNota.toDecimalString()).toBe('523.71')
      expect(c.preco.tributosPorFora).toEqual([]) // IBS/CBS ficam no DAS; IS 0 filtrado
      expect(c.avisos).toContain(AVISO_IV)
      expect(c.avisos).toContain('Simples por dentro: não há IBS/CBS por fora, os dois ficam no DAS; o cliente B2B credita o IBS/CBS que está no DAS')
    }
    expect(res.avisos).toContain(AVISO_IV)
  })
})

describe('AC-303b — sublimite no SERVIÇO (LC 123 art. 13-A): quem sai do DAS é o ISS, não o ICMS', () => {
  // Anexo III faixa 6 (RBT12 4M > sublimite 3,6M): a repartição zera a parcela de ISS (o município cobra POR
  // FORA) e o set SERVICO-SIMPLES não tem linha ISS. Antes da correção a linha sintética era SEMPRE 'ICMS'
  // com `icmsSaida` (0 no prestador) — o ISS de 5% não voltava em lugar NENHUM e o preço saía ~10% baixo
  // (622,41 em vez de 694,44), com o ISS recolhido por fora comendo o lucro do cliente.
  // Dourados extraídos rodando o motor (scratch 09-set-2026).
  const AVISO_SUB_ISS = 'sublimite: ISS fora do DAS'
  const PROV_SERV_SUB = provDe(SETS_SERV_SIMPLES, { simples: aliquotasSimplesPrecificacao(TAB, 'III', m('4000000.00')) })
  const CASO_SERV_SUB: CasoPrecificacao = {
    ...casoSimplesServ('III', 'por_fora', '4000000.00'),
    issSaida: r('0.05'), // acima do sublimite o ISS sai do DAS: a alíquota municipal volta ao preço
  }
  let res: ResultadoColunas
  beforeAll(async () => {
    res = await calcularColunas(CASO_SERV_SUB, [MAO_DE_OBRA_301], PROV_SERV_SUB, [2027, 2029, 2030, 2033])
  })

  it('HOJE: DAS 16,8% + linha ISS 5% INCLUDED sintética; preço 694,44 (divisor PERDE também o ISS) + aviso de ISS', () => {
    expect(res.hoje.regras).toEqual([
      { codigo: 'DAS', aliquota: '0.168', modo: 'INCLUDED', ruleVersion: 'PRECIFICACAO-TRIBUTOS-SERVICO-SIMPLES@1' },
      { codigo: 'ISS', aliquota: '0.05', modo: 'INCLUDED', ruleVersion: 'sublimite@lc123-art13a' },
    ])
    expect(res.hoje.preco.precoEconomico.toDecimalString()).toBe('694.44') // 300 ÷ (1 − 0,35 − 0,168 − 0,05)
    expect(valorTributo(res.hoje.preco.tributosNoPreco, 'DAS')).toBe('116.67')
    expect(valorTributo(res.hoje.preco.tributosNoPreco, 'ISS')).toBe('34.72')
    expect(res.hoje.avisos).toContain(AVISO_SUB_ISS)
    expect(res.avisos).toContain(AVISO_SUB_ISS)
    expect(res.avisos).not.toContain('sublimite: ICMS fora do DAS') // a string de comércio não vaza p/ serviço
  })

  it('o ISS ESTÁ no divisor: o mesmo caso sem iss_saida devolve a linha 0 e o preço antigo 622,41', async () => {
    const semIss = await calcularColunas({ ...CASO_SERV_SUB, issSaida: undefined }, [MAO_DE_OBRA_301], PROV_SERV_SUB, [])
    expect(semIss.hoje.regras.find((x) => x.ruleVersion === 'sublimite@lc123-art13a')?.aliquota).toBe('0')
    expect(semIss.hoje.preco.precoEconomico.toDecimalString()).toBe('622.41') // 300 ÷ (1 − 0,35 − 0,168)
  })

  it('2027: ISS-sublimite pleno (0,05) e DAS já sem PIS/COFINS (0,13524 — a parcela de ISS é 0 na 6ª faixa)', () => {
    const c = colunaDoAno(res, 2027)
    expect(c.regras.find((x) => x.ruleVersion === 'sublimite@lc123-art13a')).toEqual(
      { codigo: 'ISS', aliquota: '0.05', modo: 'INCLUDED', ruleVersion: 'sublimite@lc123-art13a' },
    )
    expect(c.regras.find((x) => x.codigo === 'DAS')?.aliquota).toBe('0.13524') // 0,168 − 0,03276
    expect(c.avisos).toContain(AVISO_SUB_ISS)
  })

  it('2029/2030: rampa do ISS por fracaoIssVigente — 0,045 (×0,9) e 0,04 (×0,8), UM arredondamento', () => {
    expect(colunaDoAno(res, 2029).regras.find((x) => x.ruleVersion === 'sublimite@lc123-art13a')?.aliquota).toBe('0.045')
    expect(colunaDoAno(res, 2030).regras.find((x) => x.ruleVersion === 'sublimite@lc123-art13a')?.aliquota).toBe('0.04')
    expect(colunaDoAno(res, 2029).preco.precoEconomico.toDecimalString()).toBe('638.62')
    expect(colunaDoAno(res, 2030).preco.precoEconomico.toDecimalString()).toBe('631.90')
  })

  it('2033: nada a injetar (ISS extinto — mesmo tratamento do ICMS) e o aviso some da coluna', () => {
    const c = colunaDoAno(res, 2033)
    expect(c.regras.find((x) => x.ruleVersion === 'sublimite@lc123-art13a')).toBeUndefined()
    expect(c.regras.map((x) => x.codigo)).toEqual(['DAS', 'IBS', 'CBS'])
    expect(c.avisos).not.toContain(AVISO_SUB_ISS)
    expect(c.preco.precoEconomico.toDecimalString()).toBe('582.80')
  })

  it('o ISS-sublimite NÃO credita ao comprador (≠ ICMS-sublimite): 2027 credita só IBS+CBS = 6,13', () => {
    const c = colunaDoAno(res, 2027)
    expect(valorTributo(c.preco.tributosNoPreco, 'ISS')).toBe('32.27') // no preço, mas fora do crédito
    expect(c.comprador.creditoComprador.toDecimalString()).toBe('6.13') // IBS 0,61 + CBS 5,52 — base sem o ISS (LC 214 art. 12 §2º V)
    // 6h (CALC-7): o total da nota passou a ser preço + IBS + CBS arredondados (1 centavo abaixo da divisão própria)
    expect(c.comprador.custoCompradorLiquido.toDecimalString()).toBe('645.49')
    expect(c.preco.totalNota.toDecimalString()).toBe(
      c.preco.precoEconomico.add(c.preco.totalTributosPorFora).toDecimalString(),
    )
  })

  it('REGRESSÃO comércio (1a em produção): acima do sublimite segue ICMS + a string de aviso ANTIGA', async () => {
    const provSub = provDe(SETS_SIMPLES, { simples: aliquotasSimplesPrecificacao(TAB, 'I', m('4000000.00')) })
    const com = await calcularColunas(casoSimples('por_dentro', '4000000.00'), [COMPRA_AC101], provSub, [2030, 2033])
    expect(com.hoje.regras.find((x) => x.ruleVersion === 'sublimite@lc123-art13a')).toEqual(
      { codigo: 'ICMS', aliquota: '0.18', modo: 'INCLUDED', ruleVersion: 'sublimite@lc123-art13a' },
    )
    expect(colunaDoAno(com, 2030).regras.find((x) => x.ruleVersion === 'sublimite@lc123-art13a')?.aliquota).toBe('0.144')
    expect(colunaDoAno(com, 2033).regras.find((x) => x.ruleVersion === 'sublimite@lc123-art13a')).toBeUndefined()
    expect(com.avisos).toContain('sublimite: ICMS fora do DAS')
    expect(com.avisos).not.toContain(AVISO_SUB_ISS)
  })
})

describe('§14.2 — regime do item da COMPRA não contamina o tributo da RECEITA de serviço', () => {
  // A S3 destravou `insumo` no caso de serviço (material aplicado, combustível, autopeça — tipicamente
  // MONOFÁSICOS). `regimeItemPrevalente` governa a SAÍDA (PIS/COFINS zerado, ICMS zerado em ST/isento e a
  // segregação do DAS): marcar corretamente a COMPRA passava a zerar, em silêncio, o tributo da VENDA.
  // A segregação (LC 123 art. 18 §4-A) e o monofásico setorial existem p/ receita de VENDA DE MERCADORIA.
  const AVISO_IGNORADO = 'serviço: ST/monofásico do item comprado não altera o tributo da receita de serviço'
  const SERV_301 = [MAO_DE_OBRA_301, INSUMO_301, TOMADO_301]
  const servComRegime = (regimeItem: 'st' | 'monofasico') =>
    [MAO_DE_OBRA_301, { ...INSUMO_301, regimeItem }, TOMADO_301]

  it('insumo MONOFÁSICO num caso de serviço: PIS/COFINS da saída INTACTO — coluna idêntica à do caso sem marcação', async () => {
    const marcado = await calcularColunas(CASO_SERVICO, servComRegime('monofasico'), PROV_SERV_PRESUMIDO, [2033])
    const limpo = await calcularColunas(CASO_SERVICO, SERV_301, PROV_SERV_PRESUMIDO, [2033])
    expect(valorTributo(marcado.hoje.preco.tributosNoPreco, 'PISCOFINS')).toBe('38.86') // ≡ AC-301, não 0,00
    expect(marcado.hoje.regras).toEqual(limpo.hoje.regras)
    expect(marcado.hoje.preco.precoEconomico.toDecimalString()).toBe(limpo.hoje.preco.precoEconomico.toDecimalString())
    expect(marcado.hoje.preco.lucroUnitario.toDecimalString()).toBe(limpo.hoje.preco.lucroUnitario.toDecimalString())
    expect(colunaDoAno(marcado, 2033).preco.precoEconomico.toDecimalString())
      .toBe(colunaDoAno(limpo, 2033).preco.precoEconomico.toDecimalString())
    // o usuário marcou de propósito: nunca silenciar que a marcação não alcançou a receita
    expect(marcado.avisos).toContain(AVISO_IGNORADO)
    expect(limpo.avisos).not.toContain(AVISO_IGNORADO)
  })

  it('insumo ST num caso de serviço: idem — ICMS de saída não é assunto do prestador e o aviso explica', async () => {
    const marcado = await calcularColunas(CASO_SERVICO, servComRegime('st'), PROV_SERV_PRESUMIDO, [])
    expect(valorTributo(marcado.hoje.preco.tributosNoPreco, 'ISS')).toBe('53.24')
    expect(valorTributo(marcado.hoje.preco.tributosNoPreco, 'PISCOFINS')).toBe('38.86')
    expect(marcado.avisos).toContain(AVISO_IGNORADO)
  })

  it('serviço SIMPLES com insumo monofásico/ST: DAS SEM segregação (0,09972 cheio) e sem aviso de receita segregada', async () => {
    for (const regimeItem of ['monofasico', 'st'] as const) {
      const res = await calcularColunas(
        casoSimplesServ('III', 'por_fora'), [MAO_DE_OBRA_301, { ...INSUMO_301, regimeItem }], PROV_SERV_SIMPLES_III, [2027],
      )
      expect(res.hoje.regras.find((x) => x.codigo === 'DAS')?.aliquota).toBe('0.09972') // não segregado
      expect(colunaDoAno(res, 2027).regras.find((x) => x.codigo === 'DAS')?.aliquota).toBe('0.08316648') // só PIS/COFINS
      expect(res.avisos).not.toContainEqual(expect.stringContaining('receita segregada: monofásico — parcela de PIS/COFINS fora do DAS até 2026'))
      expect(res.avisos).not.toContainEqual(expect.stringContaining('receita segregada: ST — parcela de ICMS fora do DAS'))
      expect(res.avisos).toContain(AVISO_IGNORADO)
    }
  })

  it('REGRESSÃO comércio/indústria (1a/2a em produção): monofásico segue zerando o PIS/COFINS da saída e ST segue segregando o DAS', async () => {
    const mono = await calcularColunas(CASO_PRESUMIDO, [comp({ regimeItem: 'monofasico' })], PROV_PRESUMIDO, [])
    expect(valorTributo(mono.hoje.preco.tributosNoPreco, 'PISCOFINS')).toBe('0.00')
    expect(mono.avisos).not.toContain(AVISO_IGNORADO)
    const monoInd = await calcularColunas(CASO_INDUSTRIAL, [insumo({ regimeItem: 'monofasico' })], PROV_IND_PRESUMIDO, [])
    expect(valorTributo(monoInd.hoje.preco.tributosNoPreco, 'PISCOFINS')).toBe('0.00')
    const st = await calcularColunas(
      casoSimples('por_dentro'), [comp({ regimeItem: 'st', tributos: { icms: m('180.00'), icmsSt: m('50.00') } })], PROV_SIMPLES, [],
    )
    expect(st.hoje.regras.find((x) => x.codigo === 'DAS')?.aliquota).toBe('0.0561925') // segregado (A6)
    expect(st.avisos).toContainEqual(expect.stringContaining('receita segregada: ST — parcela de ICMS fora do DAS'))
  })
})

describe('§13.3/§14.3 — o IS por fora NÃO apaga o crédito embutido do Simples por dentro (LC 214 art. 41)', () => {
  // O "por dentro" REMOVE IBS/CBS do preço, mas a linha de IS (S2, também nos sets de serviço) continua por
  // fora. Com o ramo em `else if`, `tributosPorFora.length > 0` vencia, somava 0 recuperável (IS nunca
  // credita) e o crédito embutido do comprador B2B NUNCA era aplicado. Dourados do motor: com IS e sem IS o
  // crédito é o MESMO (só a nota muda, porque o comprador paga o Seletivo).
  it('INDÚSTRIA Simples por dentro com IS 8%: crédito idêntico ao caso sem IS (61,97 em 2027; 431,26 em 2033)', async () => {
    const comIs = await calcularColunas(
      { ...casoSimplesII('por_dentro'), isRate: r('0.08') }, [INSUMO_AC201], PROV_IND_SIMPLES, [2027, 2033],
    )
    const semIs = await calcularColunas(casoSimplesII('por_dentro'), [INSUMO_AC201], PROV_IND_SIMPLES, [2027, 2033])
    // 6h (CALC-1, LC 123 art. 23): 2027 = 16,18 da fração embutida + 45,79 do ICMS do DAS (1.617,65 × parcela de
    // ICMS 0,0283075 do Anexo I × fração vigente 1); em 2033 o ICMS acabou e fica só a fração embutida
    for (const [ano, credito] of [[2027, '61.97'], [2033, '431.26']] as const) {
      const c = colunaDoAno(comIs, ano)
      expect(c.preco.tributosPorFora.map((t) => t.codigo)).toEqual(['IS']) // IBS/CBS ficam no DAS; o IS não
      expect(c.comprador.creditoComprador.toDecimalString()).toBe(credito)
      expect(c.comprador.creditoComprador.toDecimalString()).toBe(colunaDoAno(semIs, ano).comprador.creditoComprador.toDecimalString())
      // o crédito NÃO vem do por-fora (o IS é NAO_RECUPERAVEL): vem da fração embutida
      expect(c.comprador.memoria.map((p) => p.valor).join(' ')).toContain('LC 214 art. 41')
    }
    // o IS entra na NOTA (o comprador paga o Seletivo). 6h (D-6h-4/CALC-7): o total é o preço + o IS JÁ arredondado
    // — 1.617,65 + 129,41 = 1.747,06
    expect(colunaDoAno(comIs, 2027).preco.precoEconomico.toDecimalString()).toBe('1617.65')
    expect(valorTributo(colunaDoAno(comIs, 2027).preco.tributosPorFora, 'IS')).toBe('129.41')
    expect(colunaDoAno(comIs, 2027).preco.totalNota.toDecimalString()).toBe('1747.06')
    expect(colunaDoAno(comIs, 2027).comprador.custoCompradorLiquido.toDecimalString()).toBe('1685.09') // 1.747,06 − 61,97
  })

  it('SERVIÇO Simples por dentro com IS 8%: mesma coisa (5,45 em 2027; 144,47 em 2033)', async () => {
    const comIs = await calcularColunas(
      { ...casoSimplesServ('III', 'por_dentro'), isRate: r('0.08') }, [MAO_DE_OBRA_301], PROV_SERV_SIMPLES_III, [2027, 2033],
    )
    const semIs = await calcularColunas(casoSimplesServ('III', 'por_dentro'), [MAO_DE_OBRA_301], PROV_SERV_SIMPLES_III, [2027, 2033])
    for (const [ano, credito] of [[2027, '5.45'], [2033, '144.47']] as const) {
      expect(colunaDoAno(comIs, ano).comprador.creditoComprador.toDecimalString()).toBe(credito)
      expect(colunaDoAno(semIs, ano).comprador.creditoComprador.toDecimalString()).toBe(credito)
    }
    expect(colunaDoAno(comIs, 2033).preco.totalNota.toDecimalString()).toBe('588.79') // 545,18 + IS 43,61
  })
})

describe('§14.2/DP-S3 — prestador no Lucro Real: o motor DECLARA a premissa da não-cumulatividade', () => {
  // O art. 10 da Lei 10.833 mantém CUMULATIVAS (3,65%, sem crédito) receitas que são justamente de serviço
  // (telecom, saúde, educação, TI, call center, hotelaria, construção por empreitada). O caso não informa o
  // enquadramento e a v1 não tem campo p/ marcá-lo (decisão pendente do Mauro) — então o motor AVISA em vez
  // de calcular errado calado. Este teste sela o aviso e o seu escopo exato (serviço E Real, mais nada).
  const TRECHO = 'art. 10 da Lei 10.833'
  const PROV_SERV_REAL = provDe(SETS_SERV_PRESUMIDO, { pisCofinsHoje: r('0.0925') }) // estrutura 0327 é a mesma; muda a alíquota
  const CASO_SERV_REAL: CasoPrecificacao = { ...CASO_SERVICO, vendedor: { regime: 'REAL' } }

  it('serviço + REAL: avisa, citando a premissa (não-cumulativo 9,25%) e o dispositivo', async () => {
    const res = await calcularColunas(CASO_SERV_REAL, [MAO_DE_OBRA_301, INSUMO_301, TOMADO_301], PROV_SERV_REAL, [2027])
    const aviso = res.avisos.find((a) => a.includes(TRECHO))
    expect(aviso).toBeDefined()
    expect(aviso).toContain('não-cumulativo')
    // é do enquadramento da RECEITA, não do ano: nasce no nível do caso e vale p/ todas as colunas
    expect(res.avisos.filter((a) => a.includes(TRECHO))).toHaveLength(1) // união sem duplicata
  })

  it('o aviso é gated pelos DOIS eixos: serviço no Presumido e comércio no Real NÃO recebem', async () => {
    const servPresumido = await calcularColunas(CASO_SERVICO, [MAO_DE_OBRA_301], PROV_SERV_PRESUMIDO, [])
    expect(servPresumido.avisos.some((a) => a.includes(TRECHO))).toBe(false)
    const comercioReal = await calcularColunas(
      { ...CASO_PRESUMIDO, vendedor: { regime: 'REAL' } }, [COMPRA_AC101], PROV_REAL, [],
    )
    expect(comercioReal.avisos.some((a) => a.includes(TRECHO))).toBe(false)
  })
})

// ─── AC-410 (S4/§15.8) — REGRESSÃO dos 3 casos PUROS depois do decompositor ───────────────────────
// `calcularColunas` virou transparente (caso misto decompõe, caso puro segue igual). Este describe usa os
// MESMOS dourados 1a/2a/3a acima e prova que o caminho puro continua intocado: `porParcela` ausente, nenhum
// aviso da S4 e — a prova mais forte — os números e as regras IDÊNTICOS aos dos describes originais.
describe('AC-410 — comércio, indústria e serviço PUROS atravessam o dispatcher da S4 sem mudar nada', () => {
  it('comércio (AC-101): porParcela ausente, sem aviso da S4, preço/regras/crédito idênticos', async () => {
    const res = await calcularColunas(CASO_PRESUMIDO, [COMPRA_AC101], PROV_PRESUMIDO, [2027, 2033])
    expect(res.porParcela).toBeUndefined()
    expect(res.hoje.custo.custoLiquido.toDecimalString()).toBe('820.00')
    expect(res.hoje.preco.precoEconomico.toDecimalString()).toBe('1863.34')
    expect(res.hoje.comprador.creditoComprador.toDecimalString()).toBe('335.40')
    expect(colunaDoAno(res, 2033).preco.totalNota.toDecimalString()).toBe('1415.82') // 6h (CALC-7): o mesmo dourado do AC-101
    expect(res.avisos.some((a) => a.includes('enquadramento') || a.includes('retenções na fonte') || a.includes('RBT12'))).toBe(false)
  })

  it('indústria (AC-201): porParcela ausente, IPI por fora e total da nota idênticos', async () => {
    const res = await calcularColunas(CASO_INDUSTRIAL, [INSUMO_AC201], PROV_IND_PRESUMIDO, [2033])
    expect(res.porParcela).toBeUndefined()
    expect(res.hoje.custo.custoLiquido.toDecimalString()).toBe('820.00')
    expect(res.hoje.preco.precoEconomico.toDecimalString()).toBe('1863.34')
    expect(res.hoje.preco.totalNota.toDecimalString()).toBe('2049.67')
    expect(res.avisos.some((a) => a.includes('enquadramento') || a.includes('retenções na fonte'))).toBe(false)
  })

  it('serviço (AC-301): porParcela ausente, custo 600 e preço 1.064,77 idênticos', async () => {
    const res = await calcularColunas(CASO_SERVICO, [MAO_DE_OBRA_301, INSUMO_301, TOMADO_301], PROV_SERV_PRESUMIDO, [2033])
    expect(res.porParcela).toBeUndefined()
    expect(res.hoje.custo.custoLiquido.toDecimalString()).toBe('600.00')
    expect(res.hoje.preco.precoEconomico.toDecimalString()).toBe('1064.77')
    expect(res.hoje.comprador.creditoComprador.toDecimalString()).toBe('0.00')
    expect(res.avisos.some((a) => a.includes('enquadramento') || a.includes('retenções na fonte'))).toBe(false)
  })

  it('o campo `naturezaDestino` no componente é INERTE no caso puro (a S4 só o lê quando há parcelas)', async () => {
    const sem = await calcularColunas(CASO_PRESUMIDO, [COMPRA_AC101], PROV_PRESUMIDO, [2027, 2033])
    const com = await calcularColunas(
      CASO_PRESUMIDO, [{ ...COMPRA_AC101, naturezaDestino: ['revenda', 'servico'] }], PROV_PRESUMIDO, [2027, 2033],
    )
    expect(com.hoje.custo.custoLiquido.toDecimalString()).toBe(sem.hoje.custo.custoLiquido.toDecimalString())
    expect(com.hoje.preco.precoEconomico.toDecimalString()).toBe(sem.hoje.preco.precoEconomico.toDecimalString())
    expect(com.hoje.regras).toEqual(sem.hoje.regras)
    expect(com.avisos).toEqual(sem.avisos)
    expect(colunaDoAno(com, 2033).preco.totalNota.toDecimalString()).toBe(colunaDoAno(sem, 2033).preco.totalNota.toDecimalString())
  })
})
