/**
 * OPERAÇÕES MISTAS — decompositor + somador (spec v2 §15; fatia 4a — AC-401..AC-410).
 *
 * Provedores FAKE no molde do arquivo de colunas: sets montados à mão espelhando os seeds 0323 (COMERCIO) e
 * 0327 (SERVICO), resolvidos pelo resolver REAL (`resolverRegrasTributo`); alíquotas IBS/CBS injetadas por ano
 * (didáticas — produção lê da Calculadora oficial); PIS/COFINS do regime injetado (0,0365 Presumido — em
 * produção é o parameter_set, fonte única); Simples via `aliquotasSimplesPrecificacao` (fixture 2018).
 * TODOS os números abaixo foram EXTRAÍDOS RODANDO O MOTOR (09-set-2026), nunca calculados à mão.
 *
 * O DOURADO (§15.0, AC-401): Presumido, {revenda, servico}, custos líquidos 10.000 (máquina) + 2.000
 * (instalação), ICMS 18% na mercadoria e ISS 5% no serviço, PIS/COFINS 3,65%, matriz 5/2/8 + margem 20%,
 * keep_margin_percent. Denominadores: mercadoria 1 − 0,35 − (0,18 + 0,0365 × 0,82) = 0,440070 (6f: PIS/COFINS sem o ICMS, Tema 69); serviço 1 − 0,35 −
 * (0,05 + 0,0365) = 0,5635 (o ISS fica na base do PIS/COFINS — ver BASE_PIS_COFINS_SEM em colunas.ts).
 *   repartido  → 22.723,66 + 3.549,25 = 26.272,91 · lucro 5.254,59 · margem 20,00003045%
 *   achatado   → 30.763,71 (+4.490,80 = +17,0928%), com ICMS 5.537,47 sobre a INSTALAÇÃO e ISS 1.538,19
 *                sobre a MÁQUINA — a bitributação que a decomposição existe para evitar
 *   2033       → repartido 15.384,62 + 3.076,92 = 18.461,54 ≡ achatado 18.461,54 AO CENTAVO
 *
 * CORREÇÕES DO CONTRATO ENTRE CAMADAS (09-set, pós-auditoria) — os 4 ALTA eram a MESMA família de bug: cada
 * camada foi testada contra o que ELA acreditava, e o produto saía errado com os portões verdes.
 *   C1 "ausência ≠ zero": alíquota em branco na parcela HERDA a do caso; `0` explícito é ISENÇÃO. O dourado
 *      com parcelas NUAS devolve 26.272,91 (antes 19.559,90 — as 4 colunas eram `not null default 0`, e o
 *      motor coalescia p/ 0: −26,44% no preço). O 19.559,90 agora só é alcançável com 0 EXPLÍCITO nos dois.
 *   C2 enquadramento só quando serviço encontra mercadoria: {revenda, fabricacao} calcula sem enquadramento
 *      (22.723,66 + 6.025,55 = 28.749,21); {revenda, servico} sem enquadramento continua recusado.
 *   C3 keep_unit_profit: lucro-alvo POR ITEM (simétrico ao preço); em branco herda o do caso, nunca estoura.
 *   C4 decompor sempre que há ITENS: duas mercadorias 9.000@18% + 3.000@7% dão ICMS 1.830,00 — achatar no
 *      caso daria 2.160,00, descartando as alíquotas por item que a §15.3 nomeia como o cenário a corrigir.
 *   C5 enquadramento FORA do domínio é IGNORADO (nunca colapsa): {revenda, fabricacao} com `icms_total`
 *      segue 28.749,21 decomposto — o colapso dava 29.988,47, R$ 841,39 de uma pergunta nunca feita.
 */
import { calcularColunas, ColunasInvalidas } from '@/lib/fiscal/motor/preco-operacao/colunas'
import {
  casoDaParcela, componentesDaParcela, ehCasoMisto, ehMistoDeFato, exigeEnquadramentoMisto, MistaInvalida,
  parcelasOrdenadas, pesosDeRateio, ratearMoney, temItensDeOrcamento,
} from '@/lib/fiscal/motor/preco-operacao/mistas'
import {
  ehColunaErro,
  type AliquotasIbsCbs, type CasoPrecificacao, type ColunaResultado, type Componente, type Natureza,
  type Parcela, type ProvedoresColunas, type ResultadoColunas, type ResultadoParcela,
} from '@/lib/fiscal/motor/preco-operacao/tipos'
import { aliquotasSimplesPrecificacao } from '@/lib/fiscal/motor/preco-operacao/simples'
import { resolverRegrasTributo, type SetCatalogo } from '@/lib/fiscal/motor/preco-catalogo'
import type { ComponenteTributo } from '@/lib/fiscal/motor/preco-engine'
import { Money, Rate } from '@/lib/fiscal/motor/money'
import { TABELA_SIMPLES_2018 as TAB } from './_fixtures/simples-2018'

const m = (s: string) => Money.fromDecimalString(s)
const r = (s: string) => Rate.fromFractionString(s)

// ─── Sets FAKE (mesmas keys/vigências/fatores dos seeds 0323 COMERCIO e 0327 SERVICO) ────────────────
const L_ICMS = { modo: 'INCLUDED', recuperabilidade: 'NAO_RECUPERAVEL', fonteAliquota: 'input' }
const L_ISS = { modo: 'INCLUDED', recuperabilidade: 'NAO_RECUPERAVEL', fonteAliquota: 'input' }
const L_PISCOFINS = { modo: 'INCLUDED', recuperabilidade: 'NAO_RECUPERAVEL', fonteAliquota: 'input' }
const L_DAS = { modo: 'INCLUDED', recuperabilidade: 'NAO_RECUPERAVEL', fonteAliquota: 'input' }
const L_IBS = { modo: 'OUTSIDE', recuperabilidade: 'RECUPERAVEL', fonteAliquota: 'calculadora' }
const L_CBS = { modo: 'OUTSIDE', recuperabilidade: 'RECUPERAVEL', fonteAliquota: 'calculadora' }
const NOVO = [{ key: 'IBS', valueJson: L_IBS }, { key: 'CBS', valueJson: L_CBS }]
const comFator = (linha: object, f: string) => ({ ...linha, fatorVigencia: f })

type Linhas = Array<{ key: string; valueJson: unknown }>
/** 7 vigências no molde dos seeds: velho pleno ≤2028, rampa 0,9..0,6 em 2029-2032 (fatorVigencia do CATÁLOGO,
 *  nunca fração aplicada por cima — §8/§14.3), só IBS/CBS de 2033. */
function montarSets(code: string, hoje: Linhas, velho: (f?: string) => Linhas): SetCatalogo[] {
  const vigencias: Array<[number, string, string | null, Linhas]> = [
    [1, '2026-01-01', '2026-12-31', hoje],
    [2, '2027-01-01', '2028-12-31', [...velho(), ...NOVO]],
    [3, '2029-01-01', '2029-12-31', [...velho('0.9'), ...NOVO]],
    [4, '2030-01-01', '2030-12-31', [...velho('0.8'), ...NOVO]],
    [5, '2031-01-01', '2031-12-31', [...velho('0.7'), ...NOVO]],
    [6, '2032-01-01', '2032-12-31', [...velho('0.6'), ...NOVO]],
    [7, '2033-01-01', null, [...NOVO]],
  ]
  return vigencias.map(([version, validFrom, validTo, linhas]) => ({ code, version, status: 'publicado', validFrom, validTo, linhas }))
}

const SETS_COMERCIO = montarSets(
  'PRECIFICACAO-TRIBUTOS-COMERCIO-PRESUMIDO',
  [{ key: 'ICMS', valueJson: L_ICMS }, { key: 'PISCOFINS', valueJson: L_PISCOFINS }],
  (f) => [{ key: 'ICMS', valueJson: f ? comFator(L_ICMS, f) : L_ICMS }],
)
const SETS_SERVICO = montarSets(
  'PRECIFICACAO-TRIBUTOS-SERVICO-PRESUMIDO',
  [{ key: 'ISS', valueJson: L_ISS }, { key: 'PISCOFINS', valueJson: L_PISCOFINS }],
  (f) => [{ key: 'ISS', valueJson: f ? comFator(L_ISS, f) : L_ISS }],
)
// Família que NÃO existe em produção: ICMS **e** ISS no MESMO divisor. Serve só à contraprova do AC-402 — é
// literalmente a patologia que a decomposição evita (ICMS sobre a instalação e ISS sobre a máquina).
const SETS_ACHATADO = montarSets(
  'ACHATADO-CONTRAPROVA-AC402',
  [{ key: 'ICMS', valueJson: L_ICMS }, { key: 'ISS', valueJson: L_ISS }, { key: 'PISCOFINS', valueJson: L_PISCOFINS }],
  (f) => [
    { key: 'ICMS', valueJson: f ? comFator(L_ICMS, f) : L_ICMS },
    { key: 'ISS', valueJson: f ? comFator(L_ISS, f) : L_ISS },
  ],
)
const SO_DAS: Linhas = [{ key: 'DAS', valueJson: L_DAS }]
const SETS_COM_SIMPLES = montarSets('PRECIFICACAO-TRIBUTOS-COMERCIO-SIMPLES', SO_DAS, () => SO_DAS)
const SETS_SERV_SIMPLES = montarSets('PRECIFICACAO-TRIBUTOS-SERVICO-SIMPLES', SO_DAS, () => SO_DAS)

// ─── Alíquotas IBS/CBS injetadas por ano (didáticas) ─────────────────────────────────────────────────
const ALIQ: Record<number, { ibs: string; cbs: string }> = {
  2027: { ibs: '0.001', cbs: '0.009' },
  2029: { ibs: '0.05', cbs: '0.07' },
  2030: { ibs: '0.1', cbs: '0.08' },
  2031: { ibs: '0.14', cbs: '0.08' },
  2032: { ibs: '0.16', cbs: '0.085' },
  2033: { ibs: '0.177', cbs: '0.088' }, // 26,5% total
}
const aliqDoAno = async (ano: number): Promise<AliquotasIbsCbs> => {
  const a = ALIQ[ano]
  if (!a) throw new Error(`teste sem alíquota p/ ${ano}`)
  const ibs = r(a.ibs)
  const cbs = r(a.cbs)
  return { ibs, cbs, total: Rate.fromScaled(ibs.scaled + cbs.scaled) }
}

const regrasPorNatureza = (natureza: Natureza) => (data: string) =>
  resolverRegrasTributo(natureza === 'servico' ? SETS_SERVICO : SETS_COMERCIO, data)

/** Provedor do caso MISTO: uma família por natureza (§15.4). `regrasDoAno` fica com a do COMÉRCIO de propósito:
 *  se o resolvedor por natureza não fosse usado, a parcela de serviço sairia com ICMS — o teste veria. */
const PROV_MISTO: ProvedoresColunas = {
  regrasDoAno: (data) => resolverRegrasTributo(SETS_COMERCIO, data),
  regrasDoAnoPorNatureza: regrasPorNatureza,
  aliqIbsCbs: aliqDoAno,
  pisCofinsHoje: r('0.0365'),
}
const PROV_ACHATADO: ProvedoresColunas = {
  regrasDoAno: (data) => resolverRegrasTributo(SETS_ACHATADO, data),
  aliqIbsCbs: aliqDoAno,
  pisCofinsHoje: r('0.0365'),
}
const PROV_SIMPLES_MISTO: ProvedoresColunas = {
  regrasDoAno: (d) => resolverRegrasTributo(SETS_COM_SIMPLES, d),
  regrasDoAnoPorNatureza: (n) => (d) => resolverRegrasTributo(n === 'servico' ? SETS_SERV_SIMPLES : SETS_COM_SIMPLES, d),
  aliqIbsCbs: aliqDoAno,
  simplesPorAnexo: (anexo) => aliquotasSimplesPrecificacao(TAB, anexo, m('1000000.00')),
}
/** RBT12 4.000.000 > sublimite 3.600.000 (fixture 2018) ⇒ 6ª faixa: ICMS (Anexo I) e ISS (Anexo III) saem do
 *  DAS e voltam como linha sintética INCLUDED com `ruleVersion` do sublimite — o insumo do C6. */
const PROV_SIMPLES_SUBLIMITE: ProvedoresColunas = {
  ...PROV_SIMPLES_MISTO,
  simplesPorAnexo: (anexo) => aliquotasSimplesPrecificacao(TAB, anexo, m('4000000.00')),
}

// ─── Caso dourado do §15.0 ───────────────────────────────────────────────────────────────────────────
// Custos LÍQUIDOS iguais aos brutos (nada destacado na compra), exatamente como a contraprova da spec.
const MAQUINA: Componente = {
  descricao: 'Máquina', tipo: 'mercadoria_revenda', valorBruto: m('10000.00'), tributos: {},
  fornecedorRegime: 'REGULAR', regimeItem: 'normal', comIbsCbs: false, naturezaDestino: ['revenda'],
}
const EQUIPE: Componente = {
  descricao: 'Equipe de instalação', tipo: 'mao_de_obra', valorBruto: m('2000.00'), tributos: {},
  fornecedorRegime: 'REGULAR', regimeItem: 'normal', comIbsCbs: false, naturezaDestino: ['servico'],
}
/** C2: insumo apropriado ao item FABRICADO — mesma família de catálogo da mercadoria, base própria de ICMS. */
const PECA: Componente = {
  descricao: 'Aço', tipo: 'insumo', valorBruto: m('3000.00'), tributos: {},
  fornecedorRegime: 'REGULAR', regimeItem: 'normal', comIbsCbs: false, naturezaDestino: ['fabricacao'],
}
const COMPONENTES_401 = [MAQUINA, EQUIPE]

const P_MERCADORIA: Parcela = { ordem: 1, natureza: 'revenda', descricao: 'Máquina', icmsSaida: r('0.18') }
const P_SERVICO: Parcela = { ordem: 2, natureza: 'servico', descricao: 'Instalação', issSaida: r('0.05'), lc116Subitem: '14.01' }
// C1 — os MESMOS itens com as alíquotas EM BRANCO: o contador preencheu 18%/5% no caso e deixou os itens
// nus. Devem herdar do caso e reproduzir o dourado ao centavo.
const P_M_NUA: Parcela = { ordem: 1, natureza: 'revenda', descricao: 'Máquina' }
const P_S_NUA: Parcela = { ordem: 2, natureza: 'servico', descricao: 'Instalação', lc116Subitem: '14.01' }

const CASO_MISTO: CasoPrecificacao = {
  vendedor: { regime: 'PRESUMIDO' },
  naturezas: ['revenda', 'servico'],
  matriz: { comissao: r('0.05'), taxaFinanceira: r('0.02'), rateioFixas: r('0.08'), margemAlvo: r('0.20') },
  objetivo: 'keep_margin_percent',
  cliente: { tipo: 'b2b', regime: 'REGULAR', creditaPisCofins: false },
  // §15.10: as alíquotas do CASO ficam preenchidas de propósito — a decomposição não pode deixá-las vazar de
  // uma parcela para a outra (ICMS na instalação / ISS na máquina é a bitributação que a S4 existe p/ evitar).
  icmsSaida: r('0.18'),
  issSaida: r('0.05'),
  repasseFornecedorFrac: r('1'),
  creditoSimplesPorDentroFrac: r('1'),
  anosRef: [2027, 2033],
  parcelas: [P_MERCADORIA, P_SERVICO],
  enquadramentoMisto: 'bases_separadas_lc116_ressalva',
}

/** O MESMO caso achatado: natureza única e um divisor só com ICMS + ISS + PIS/COFINS (a patologia). */
const CASO_ACHATADO: CasoPrecificacao = {
  ...CASO_MISTO, naturezas: ['revenda'], parcelas: undefined, enquadramentoMisto: undefined,
}

/** keep_price: o contador transcreve o preço de cada ITEM da proposta (§15.1) — o total é a Σ deles. */
const casoKeepPrice = (mercadoria: string, servico: string): CasoPrecificacao => ({
  ...CASO_MISTO,
  objetivo: 'keep_price',
  parcelas: [{ ...P_MERCADORIA, precoHoje: m(mercadoria) }, { ...P_SERVICO, precoHoje: m(servico) }],
})

function colunaDoAno(res: ResultadoColunas, ano: number): ColunaResultado {
  const col = res.anos.find((c) => c.ano === ano)
  if (!col || ehColunaErro(col)) throw new Error(`coluna ${ano} ausente ou em erro`)
  return col
}
const valorTributo = (lista: ComponenteTributo[], codigo: string) => lista.find((c) => c.codigo === codigo)?.valor.toDecimalString()
function item(res: ResultadoColunas, ordem: number): ResultadoParcela {
  const p = res.porParcela?.find((x) => x.ordem === ordem)
  if (!p) throw new Error(`item ${ordem} ausente em porParcela`)
  return p
}
const codigosDe = (c: ColunaResultado) => c.regras.map((x) => x.codigo)
const regraDe = (c: ColunaResultado, codigo: string) => c.regras.find((x) => x.codigo === codigo)

// ══════════════════════════════════════════════════════════════════════════════════════════════════
// AC-407 (parte 1) — `ratearMoney`: a peça que pode perder centavo
// ══════════════════════════════════════════════════════════════════════════════════════════════════
describe('AC-407 — ratearMoney: maior resto, Σ EXATA, empate determinístico', () => {
  const soma = (partes: Money[]) => partes.reduce((a, b) => a.add(b), Money.zero()).toDecimalString()
  const txt = (partes: Money[]) => partes.map((p) => p.toDecimalString())

  it('100,00 em 3 pesos iguais → 33,34 + 33,33 + 33,33 (a sobra vai ao maior resto; empate = menor índice)', () => {
    const partes = ratearMoney(m('100.00'), [BigInt(1), BigInt(1), BigInt(1)])
    expect(txt(partes)).toEqual(['33.34', '33.33', '33.33'])
    expect(soma(partes)).toBe('100.00')
  })

  it('empate resolve pelo MENOR índice: 0,05 em 3 pesos iguais → 0,02 + 0,02 + 0,01 (2 centavos de sobra)', () => {
    expect(txt(ratearMoney(m('0.05'), [BigInt(1), BigInt(1), BigInt(1)]))).toEqual(['0.02', '0.02', '0.01'])
  })

  it('pesos TODOS zero → distribuição igual pela mesma regra (o valor nunca evapora)', () => {
    const partes = ratearMoney(m('10.00'), [BigInt(0), BigInt(0), BigInt(0)])
    expect(txt(partes)).toEqual(['3.34', '3.33', '3.33'])
    expect(soma(partes)).toBe('10.00')
  })

  it('pesos desiguais: 0,07 em [2,1,1] → 0,03 + 0,02 + 0,02 (restos 2/3/3 — os dois maiores levam a sobra)', () => {
    expect(txt(ratearMoney(m('0.07'), [BigInt(2), BigInt(1), BigInt(1)]))).toEqual(['0.03', '0.02', '0.02'])
  })

  it('Σ das partes = valor EXATO em toda combinação testada (nenhum centavo criado nem perdido)', () => {
    const valores = ['0.01', '0.02', '0.99', '1.00', '12.34', '100.00', '999.99', '10000.00', '123456.78']
    const pesosCasos: bigint[][] = [
      [BigInt(1), BigInt(1)],
      [BigInt(1), BigInt(1), BigInt(1)],
      [BigInt(1), BigInt(2), BigInt(3), BigInt(7)],
      [BigInt(1000000), BigInt(200000)],
      [BigInt(0), BigInt(5), BigInt(0)],
      [BigInt(7), BigInt(11), BigInt(13), BigInt(17), BigInt(19)],
    ]
    for (const v of valores) {
      for (const pesos of pesosCasos) {
        const partes = ratearMoney(m(v), pesos)
        expect(partes).toHaveLength(pesos.length)
        expect(soma(partes)).toBe(m(v).toDecimalString())
      }
    }
  })

  it('determinismo: a mesma entrada devolve o mesmo vetor em toda rodada', () => {
    const pesos = [BigInt(3), BigInt(3), BigInt(3), BigInt(1)]
    const a = txt(ratearMoney(m('87.65'), pesos))
    for (let i = 0; i < 5; i++) expect(txt(ratearMoney(m('87.65'), pesos))).toEqual(a)
  })

  it('valor negativo é repartido pelo módulo e volta com o sinal (Σ exata, nenhuma parte troca de sinal)', () => {
    const partes = ratearMoney(m('-100.00'), [BigInt(1), BigInt(1), BigInt(1)])
    expect(txt(partes)).toEqual(['-33.34', '-33.33', '-33.33'])
    expect(soma(partes)).toBe('-100.00')
  })

  it('lista de pesos vazia → nenhuma parte; peso negativo → erro explícito (nunca rateio silencioso)', () => {
    expect(ratearMoney(m('10.00'), [])).toEqual([])
    expect(() => ratearMoney(m('10.00'), [BigInt(1), BigInt(-1)])).toThrow(MistaInvalida)
    expect(() => ratearMoney(m('10.00'), [BigInt(1), BigInt(-1)])).toThrow(/PESO_NEGATIVO/)
  })
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════
// Decompositor — as peças puras
// ══════════════════════════════════════════════════════════════════════════════════════════════════
describe('decompositor — temItensDeOrcamento, casoDaParcela, componentesDaParcela', () => {
  it('C4 — decompor é HAVER ITENS, não contar naturezas (duas mercadorias são dois itens, §15.3)', () => {
    expect(temItensDeOrcamento(CASO_MISTO)).toBe(true)
    expect(temItensDeOrcamento({ ...CASO_MISTO, parcelas: [P_MERCADORIA] })).toBe(true)
    expect(temItensDeOrcamento({ ...CASO_MISTO, parcelas: [P_MERCADORIA, { ...P_MERCADORIA, ordem: 2 }] })).toBe(true)
    // sem parcelas (ou vazio) = caminho puro 1a/2a/3a, sem uma linha nova
    expect(temItensDeOrcamento({ ...CASO_MISTO, parcelas: undefined })).toBe(false)
    expect(temItensDeOrcamento({ ...CASO_MISTO, parcelas: [] })).toBe(false)
  })

  it('misturar DE FATO (2+ naturezas) é outra pergunta — só governa os avisos da mistura', () => {
    expect(ehMistoDeFato(CASO_MISTO)).toBe(true)
    expect(ehMistoDeFato({ ...CASO_MISTO, parcelas: [P_MERCADORIA] })).toBe(false)
    expect(ehMistoDeFato({ ...CASO_MISTO, parcelas: [P_MERCADORIA, { ...P_MERCADORIA, ordem: 2 }] })).toBe(false)
    expect(ehMistoDeFato({ ...CASO_MISTO, parcelas: undefined })).toBe(false)
    // o nome antigo continua exportado com a MESMA semântica de então (alias p/ importadores externos)
    expect(ehCasoMisto).toBe(ehMistoDeFato)
  })

  it('C2 — enquadramento é exigido só quando serviço encontra mercadoria (§15.2), como na zod/RPC/tela', () => {
    const comFabricacao = { ...P_MERCADORIA, ordem: 2, natureza: 'fabricacao' as const, descricao: 'Peça' }
    expect(exigeEnquadramentoMisto(CASO_MISTO)).toBe(true) // revenda + servico
    expect(exigeEnquadramentoMisto({ ...CASO_MISTO, parcelas: [comFabricacao, P_SERVICO] })).toBe(true) // fabricacao + servico
    expect(exigeEnquadramentoMisto({ ...CASO_MISTO, parcelas: [P_MERCADORIA, comFabricacao] })).toBe(false) // 2 bases de ICMS
    expect(exigeEnquadramentoMisto({ ...CASO_MISTO, parcelas: [P_SERVICO] })).toBe(false)
    expect(exigeEnquadramentoMisto({ ...CASO_MISTO, parcelas: undefined })).toBe(false)
  })

  it('parcelasOrdenadas ordena pela `ordem` (a identidade do item) e recusa ordem repetida', () => {
    const invertido = { ...CASO_MISTO, parcelas: [P_SERVICO, P_MERCADORIA] }
    expect(parcelasOrdenadas(invertido).map((p) => p.ordem)).toEqual([1, 2])
    expect(() => parcelasOrdenadas({ ...CASO_MISTO, parcelas: [P_MERCADORIA, { ...P_SERVICO, ordem: 1 }] }))
      .toThrow(/PARCELA_INVALIDA/)
  })

  it('casoDaParcela: a alíquota PRÓPRIA do item prevalece sobre a do caso e vira um caso de natureza PURA', () => {
    const merc = casoDaParcela(CASO_MISTO, { ...P_MERCADORIA, icmsSaida: r('0.12') })
    expect(merc.naturezas).toEqual(['revenda'])
    expect(merc.vendedor.naturezas).toEqual(['revenda'])
    expect(merc.icmsSaida.scaled).toBe(r('0.12').scaled) // 12% do item, não os 18% do caso
    const serv = casoDaParcela(CASO_MISTO, P_SERVICO)
    expect(serv.naturezas).toEqual(['servico'])
    expect(serv.issSaida?.scaled).toBe(r('0.05').scaled)
    // a parcela é um caso PURO: não recursa e não carrega enquadramento
    expect(serv.parcelas).toBeUndefined()
    expect(serv.enquadramentoMisto).toBeUndefined()
  })

  it('C1 — alíquota AUSENTE na parcela HERDA a do caso; `0` explícito é ISENÇÃO e não herda nada', () => {
    // As 4 colunas de alíquota da parcela nasceram `not null default 0` e o motor coalescia p/ 0: item em
    // branco virava 0% e o preço saía ~26% abaixo. Quatro camadas documentavam "em branco herda a do caso".
    const nua = casoDaParcela(CASO_MISTO, { ordem: 9, natureza: 'revenda', descricao: 'Sem alíquota' })
    expect(nua.icmsSaida.scaled).toBe(r('0.18').scaled)
    expect(nua.issSaida?.scaled).toBe(r('0.05').scaled)
    const isenta = casoDaParcela(CASO_MISTO, {
      ordem: 9, natureza: 'revenda', descricao: 'Isenta', icmsSaida: r('0'), issSaida: r('0'),
    })
    expect(isenta.icmsSaida.scaled).toBe(BigInt(0))
    expect(isenta.issSaida?.scaled).toBe(BigInt(0))
  })

  it('C1/§15.10 — herdar NÃO recria a bitributação: quem barra a alíquota da outra ponta é a FAMÍLIA do catálogo', async () => {
    // A parcela de serviço leva icmsSaida 18% herdado, mas o set SERVICO não tem linha ICMS ⇒ ele não entra
    // no divisor; idem o ISS 5% herdado pela mercadoria no set COMERCIO. É a prova de que herança e §15.10
    // convivem: a alíquota herdada é INERTE fora da sua família.
    const res = await calcularColunas({ ...CASO_MISTO, parcelas: [P_M_NUA, P_S_NUA] }, COMPONENTES_401, PROV_MISTO, [])
    expect(codigosDe(item(res, 1).colunas.hoje)).toEqual(['ICMS', 'PISCOFINS'])
    expect(codigosDe(item(res, 2).colunas.hoje)).toEqual(['ISS', 'PISCOFINS'])
    expect(valorTributo(item(res, 1).colunas.hoje.preco.tributosNoPreco, 'ISS')).toBeUndefined()
    expect(valorTributo(item(res, 2).colunas.hoje.preco.tributosNoPreco, 'ICMS')).toBeUndefined()
  })

  it('C3 — lucro-alvo AUSENTE na parcela herda o do caso (o objetivo keep_unit_profit não estoura)', () => {
    const caso = { ...CASO_MISTO, objetivo: 'keep_unit_profit' as const, lucroAlvo: m('5323.47') }
    expect(casoDaParcela(caso, P_MERCADORIA).lucroAlvo?.toDecimalString()).toBe('5323.47')
    expect(casoDaParcela(caso, { ...P_MERCADORIA, lucroAlvo: m('800.00') }).lucroAlvo?.toDecimalString()).toBe('800.00')
  })

  it('C1 — o PREÇO é a exceção: NÃO herda (o do caso é a Σ dos itens, §15.3 — herdá-lo daria a nota a cada item)', () => {
    const caso = { ...CASO_MISTO, objetivo: 'keep_price' as const, precoHoje: m('26617.30') }
    expect(casoDaParcela(caso, P_MERCADORIA).precoHoje).toBeUndefined()
    expect(casoDaParcela(caso, { ...P_MERCADORIA, precoHoje: m('23068.05') }).precoHoje?.toDecimalString()).toBe('23068.05')
  })

  it('Simples: o ANEXO é da parcela (LC 123 art. 18 §4º); RBT12 e modo continuam do CASO (§1º-A)', () => {
    const caso: CasoPrecificacao = {
      ...CASO_MISTO,
      vendedor: { regime: 'SIMPLES', simples: { anexo: 'I', rbt12: m('1000000.00'), modoReforma: 'por_fora' } },
    }
    const serv = casoDaParcela(caso, { ...P_SERVICO, simplesAnexo: 'III' })
    expect(serv.vendedor.simples).toEqual({ anexo: 'III', rbt12: m('1000000.00'), modoReforma: 'por_fora' })
  })

  it('diretos vão INTEIROS (mesma linha, sem sub-linha); a linha de outra natureza nem aparece', () => {
    const parcelas = [P_MERCADORIA, P_SERVICO]
    expect(componentesDaParcela(COMPONENTES_401, P_MERCADORIA, parcelas)).toEqual([MAQUINA])
    expect(componentesDaParcela(COMPONENTES_401, P_SERVICO, parcelas)).toEqual([EQUIPE])
  })

  it('natureza_destino que não casa com nenhum item → NATUREZA_SEM_PARCELA (o custo nunca fica sem dono)', () => {
    const orfao: Componente = { ...MAQUINA, descricao: 'Órfão', naturezaDestino: ['fabricacao'] }
    expect(() => componentesDaParcela([orfao], P_MERCADORIA, [P_MERCADORIA, P_SERVICO])).toThrow(/NATUREZA_SEM_PARCELA/)
  })

  it('pesos: receita informada por item vence (§8º II); sem preço, custo direto como PROXY declarado', () => {
    const comPreco = pesosDeRateio(COMPONENTES_401, casoKeepPrice('9000.00', '3000.00').parcelas ?? [])
    expect(comPreco.pesos).toEqual([BigInt(900000), BigInt(300000)])
    expect(comPreco.aproximado).toBe(false)
    expect(comPreco.criterio).toContain('Lei 10.833 art. 3º §8º II')
    const semPreco = pesosDeRateio(COMPONENTES_401, [P_MERCADORIA, P_SERVICO])
    expect(semPreco.pesos).toEqual([BigInt(1000000), BigInt(200000)]) // custos diretos 10.000 e 2.000
    expect(semPreco.aproximado).toBe(true)
    expect(semPreco.criterio).toContain('PROXY')
  })
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════
// AC-401 — o dourado do §15.0
// ══════════════════════════════════════════════════════════════════════════════════════════════════
describe('AC-401 — dourado misto Presumido {revenda, servico}: 22.723,66 + 3.549,25 = 26.272,91', () => {
  let res: ResultadoColunas
  beforeAll(async () => {
    res = await calcularColunas(CASO_MISTO, COMPONENTES_401, PROV_MISTO, [2033])
  })

  it('HOJE consolidado: custo 12.000,00 → preço 26.272,91; lucro 5.254,59; margem 20,00003045%', () => {
    const h = res.hoje
    expect(h.lado).toBe('hoje')
    expect(h.ano).toBeUndefined()
    expect(h.custo.custoLiquido.toDecimalString()).toBe('12000.00')
    expect(h.preco.precoEconomico.toDecimalString()).toBe('26272.91')
    expect(h.preco.totalNota.toDecimalString()).toBe('26272.91')
    expect(h.preco.lucroUnitario.toDecimalString()).toBe('5254.59')
    // BR-105: lucro ÷ preço econômico, UMA divisão sobre as somas (não a média das margens das parcelas)
    expect(h.preco.margemSobrePrecoEconomico.scaled).toBe(BigInt(2000003045))
  })

  it('as parcelas: mercadoria 22.723,66 (÷0,440070) e serviço 3.549,25 (÷0,5635) — Σ = o consolidado', () => {
    const merc = item(res, 1).colunas.hoje
    const serv = item(res, 2).colunas.hoje
    expect(item(res, 1).natureza).toBe('revenda')
    expect(item(res, 2).natureza).toBe('servico')
    expect(merc.custo.custoLiquido.toDecimalString()).toBe('10000.00')
    expect(serv.custo.custoLiquido.toDecimalString()).toBe('2000.00')
    expect(merc.preco.precoEconomico.toDecimalString()).toBe('22723.66')
    expect(serv.preco.precoEconomico.toDecimalString()).toBe('3549.25')
    expect(merc.preco.lucroUnitario.toDecimalString()).toBe('4544.74')
    expect(serv.preco.lucroUnitario.toDecimalString()).toBe('709.85')
    expect(merc.preco.precoEconomico.add(serv.preco.precoEconomico).toDecimalString()).toBe('26272.91')
  })

  it('ICMS SÓ na mercadoria e ISS SÓ no serviço — cada parcela com a família do catálogo da sua natureza', () => {
    const merc = item(res, 1).colunas.hoje
    const serv = item(res, 2).colunas.hoje
    expect(merc.regras).toEqual([
      { codigo: 'ICMS', aliquota: '0.18', modo: 'INCLUDED', ruleVersion: 'PRECIFICACAO-TRIBUTOS-COMERCIO-PRESUMIDO@1' },
      { codigo: 'PISCOFINS', aliquota: '0.0365', modo: 'INCLUDED', ruleVersion: 'PRECIFICACAO-TRIBUTOS-COMERCIO-PRESUMIDO@1' },
    ])
    expect(serv.regras).toEqual([
      { codigo: 'ISS', aliquota: '0.05', modo: 'INCLUDED', ruleVersion: 'PRECIFICACAO-TRIBUTOS-SERVICO-PRESUMIDO@1' },
      { codigo: 'PISCOFINS', aliquota: '0.0365', modo: 'INCLUDED', ruleVersion: 'PRECIFICACAO-TRIBUTOS-SERVICO-PRESUMIDO@1' },
    ])
    expect(valorTributo(merc.preco.tributosNoPreco, 'ICMS')).toBe('4090.26')
    expect(valorTributo(merc.preco.tributosNoPreco, 'ISS')).toBeUndefined()
    expect(valorTributo(serv.preco.tributosNoPreco, 'ISS')).toBe('177.46')
    expect(valorTributo(serv.preco.tributosNoPreco, 'ICMS')).toBeUndefined()
  })

  it('consolidado por CÓDIGO: ICMS 4.090,26 + ISS 177,46 + PIS/COFINS 809,67 (= 680,12 + 129,55, Σ sem re-arredondar)', () => {
    const h = res.hoje
    expect(valorTributo(h.preco.tributosNoPreco, 'ICMS')).toBe('4090.26')
    expect(valorTributo(h.preco.tributosNoPreco, 'ISS')).toBe('177.46')
    expect(valorTributo(h.preco.tributosNoPreco, 'PISCOFINS')).toBe('809.67')
    expect(h.preco.totalTributosNoPreco.toDecimalString()).toBe('5077.39')
    // PIS/COFINS veio das DUAS famílias com a MESMA alíquota → alíquota preservada verbatim e as 2 ruleVersions
    expect(regraDe(h, 'PISCOFINS')).toEqual({
      codigo: 'PISCOFINS',
      aliquota: '0.0365',
      modo: 'INCLUDED',
      ruleVersion: 'PRECIFICACAO-TRIBUTOS-COMERCIO-PRESUMIDO@1 | PRECIFICACAO-TRIBUTOS-SERVICO-PRESUMIDO@1',
    })
  })

  it('comprador B2B credita SÓ o ICMS da mercadoria (4.090,26) — o ISS não credita por construção (§5.5)', () => {
    expect(res.hoje.comprador.creditoComprador.toDecimalString()).toBe('4090.26')
    expect(item(res, 2).colunas.hoje.comprador.creditoComprador.toDecimalString()).toBe('0.00')
    expect(res.hoje.comprador.custoCompradorLiquido.toDecimalString()).toBe('22182.65')
  })

  it('a memória consolidada cita cada item do orçamento e o enquadramento respondido', () => {
    const memoria = [...res.hoje.custo.memoria, ...res.hoje.preco.memoria].map((p) => `${p.rotulo}=${p.valor}`)
    expect(memoria).toContain('Custo líquido · item 1 (revenda) Máquina=10000.00')
    expect(memoria).toContain('Custo líquido · item 2 (servico) Instalação=2000.00')
    expect(memoria).toContain('Preço econômico (Σ dos itens)=26272.91')
    expect(memoria.some((p) => p.includes('Enquadramento (§15.2)') && p.includes('bases_separadas_lc116_ressalva'))).toBe(true)
  })

  it('avisos do caso: enquadramento com o subitem VERBATIM + rateio declarado + retenções fora da v1', () => {
    expect(res.avisos.some((a) => a.includes('bases_separadas_lc116_ressalva') && a.includes('LC 116 subitem 14.01'))).toBe(true)
    expect(res.avisos.some((a) => a.startsWith('rateio dos custos comuns:') && a.includes('PROXY'))).toBe(true)
    expect(res.avisos.some((a) => a.includes('retenções na fonte'))).toBe(true)
  })
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════
// C1 (AC-401 bis) — "ausência ≠ zero": o dourado com os ITENS NUS
// ══════════════════════════════════════════════════════════════════════════════════════════════════
describe('C1 — parcela SEM alíquota herda a do caso: o dourado do §15.0 sai igual, 26.272,91', () => {
  it('itens NUS (alíquota só no caso) devolvem o dourado AO CENTAVO — antes da correção davam 19.559,90', async () => {
    const res = await calcularColunas({ ...CASO_MISTO, parcelas: [P_M_NUA, P_S_NUA] }, COMPONENTES_401, PROV_MISTO, [])
    expect(res.hoje.preco.precoEconomico.toDecimalString()).toBe('26272.91')
    expect(res.hoje.preco.lucroUnitario.toDecimalString()).toBe('5254.59')
    expect(res.hoje.preco.margemSobrePrecoEconomico.scaled).toBe(BigInt(2000003045))
    expect(item(res, 1).colunas.hoje.preco.precoEconomico.toDecimalString()).toBe('22723.66') // ÷0,440070 (ICMS 18%, PIS/COFINS sem o ICMS)
    expect(item(res, 2).colunas.hoje.preco.precoEconomico.toDecimalString()).toBe('3549.25') // ÷0,5635 (ISS 5%)
    expect(valorTributo(res.hoje.preco.tributosNoPreco, 'ICMS')).toBe('4090.26')
    expect(valorTributo(res.hoje.preco.tributosNoPreco, 'ISS')).toBe('177.46')
  })

  it('itens nus ≡ itens com a MESMA alíquota escrita à mão (herdar não é um caminho de cálculo à parte)', async () => {
    const [nus, escritos] = await Promise.all([
      calcularColunas({ ...CASO_MISTO, parcelas: [P_M_NUA, P_S_NUA] }, COMPONENTES_401, PROV_MISTO, [2029, 2033]),
      calcularColunas(CASO_MISTO, COMPONENTES_401, PROV_MISTO, [2029, 2033]),
    ])
    expect(nus.hoje.regras).toEqual(escritos.hoje.regras)
    expect(nus.hoje.preco.precoEconomico.toDecimalString()).toBe(escritos.hoje.preco.precoEconomico.toDecimalString())
    expect(colunaDoAno(nus, 2029).preco.totalNota.toDecimalString()).toBe(colunaDoAno(escritos, 2029).preco.totalNota.toDecimalString())
    expect(colunaDoAno(nus, 2033).preco.totalNota.toDecimalString()).toBe(colunaDoAno(escritos, 2033).preco.totalNota.toDecimalString())
  })

  it('`0` EXPLÍCITO é ISENÇÃO, não ausência: 16.299,92 + 3.259,98 = 19.559,90 — o número que o bug dava calado', async () => {
    const isentos = await calcularColunas(
      { ...CASO_MISTO, parcelas: [{ ...P_M_NUA, icmsSaida: r('0') }, { ...P_S_NUA, issSaida: r('0') }] },
      COMPONENTES_401, PROV_MISTO, [],
    )
    expect(item(isentos, 1).colunas.hoje.preco.precoEconomico.toDecimalString()).toBe('16299.92')
    expect(item(isentos, 2).colunas.hoje.preco.precoEconomico.toDecimalString()).toBe('3259.98')
    expect(isentos.hoje.preco.precoEconomico.toDecimalString()).toBe('19559.90')
    // as linhas continuam VISÍVEIS a 0% (INCLUDED com 0 é informação, não "não incide")
    expect(valorTributo(isentos.hoje.preco.tributosNoPreco, 'ICMS')).toBe('0.00')
    expect(valorTributo(isentos.hoje.preco.tributosNoPreco, 'ISS')).toBe('0.00')
  })

  it('isenção e herança convivem no mesmo caso: mercadoria a 0% + serviço herdando 5% = 19.849,17', async () => {
    const res = await calcularColunas(
      { ...CASO_MISTO, parcelas: [{ ...P_M_NUA, icmsSaida: r('0') }, P_S_NUA] }, COMPONENTES_401, PROV_MISTO, [],
    )
    expect(item(res, 1).colunas.hoje.preco.precoEconomico.toDecimalString()).toBe('16299.92')
    expect(item(res, 2).colunas.hoje.preco.precoEconomico.toDecimalString()).toBe('3549.25')
    expect(res.hoje.preco.precoEconomico.toDecimalString()).toBe('19849.17')
  })
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════
// C2 — enquadramento só quando serviço encontra mercadoria (§15.2)
// ══════════════════════════════════════════════════════════════════════════════════════════════════
describe('C2 — {revenda, fabricacao} calcula sem enquadramento; {revenda, servico} continua exigindo', () => {
  const P_FABRICADA: Parcela = { ordem: 2, natureza: 'fabricacao', descricao: 'Peça fabricada', icmsSaida: r('0.12') }
  const CASO_DUAS_MERCADORIAS: CasoPrecificacao = {
    ...CASO_MISTO,
    naturezas: ['revenda', 'fabricacao'],
    enquadramentoMisto: undefined, // duas bases de ICMS: não há o que enquadrar
    parcelas: [P_MERCADORIA, P_FABRICADA],
  }

  it('revenda + fabricação SEM enquadramento: 22.723,66 (÷0,440070) + 6.025,55 = 28.749,21', async () => {
    const res = await calcularColunas(CASO_DUAS_MERCADORIAS, [MAQUINA, PECA], PROV_MISTO, [])
    expect(res.porParcela).toHaveLength(2)
    expect(item(res, 1).colunas.hoje.preco.precoEconomico.toDecimalString()).toBe('22723.66')
    expect(item(res, 2).colunas.hoje.preco.precoEconomico.toDecimalString()).toBe('6025.55')
    expect(res.hoje.preco.precoEconomico.toDecimalString()).toBe('28749.21')
    // cada item com a SUA alíquota de ICMS; consolidada = efetiva do agregado (Σ valor ÷ Σ base)
    expect(regraDe(item(res, 1).colunas.hoje, 'ICMS')?.aliquota).toBe('0.18')
    expect(regraDe(item(res, 2).colunas.hoje, 'ICMS')?.aliquota).toBe('0.12')
    expect(valorTributo(res.hoje.preco.tributosNoPreco, 'ICMS')).toBe('4813.33') // 4.090,26 + 723,07
  })

  it('sem enquadramento respondido, NADA de enquadramento na memória nem nos avisos (nunca "não informado")', async () => {
    const res = await calcularColunas(CASO_DUAS_MERCADORIAS, [MAQUINA, PECA], PROV_MISTO, [])
    expect(res.avisos.some((a) => a.includes('enquadramento'))).toBe(false)
    expect(res.hoje.custo.memoria.some((p) => p.rotulo.includes('Enquadramento'))).toBe(false)
    // a operação segue MISTA (revenda + fabricação), então o aviso de retenções da §15.9 continua valendo
    expect(res.avisos.some((a) => a.includes('retenções na fonte'))).toBe(true)
  })

  it('enquadramento fora do domínio NÃO colapsa: `icms_total` em {revenda, fabricacao} segue 28.749,21', async () => {
    // O bug: o dispatcher olhava só `enquadramentoMisto` para colapsar, sem perguntar se ele governava
    // algo ali. Com `icms_total` num caso de duas mercadorias, o caso virava UMA parcela e devolvia
    // 29.988,47 — R$ 841,39 a mais, por uma resposta a uma pergunta que nunca foi feita.
    const res = await calcularColunas(
      { ...CASO_DUAS_MERCADORIAS, enquadramentoMisto: 'icms_total' }, [MAQUINA, PECA], PROV_MISTO, [],
    )
    expect(res.porParcela).toHaveLength(2) // decompôs, não colapsou
    expect(res.hoje.preco.precoEconomico.toDecimalString()).toBe('28749.21')
    expect(res.avisos.some((a) => a.includes('IGNORADO') && a.includes('§15.2'))).toBe(true)
    // nem no colapso disfarçado: nenhum aviso afirmando que o enquadramento foi APLICADO
    expect(res.avisos.some((a) => a.startsWith('enquadramento icms_total'))).toBe(false)
  })

  it('o outro lado: serviço + mercadoria sem enquadramento continua RECUSADO (§15.2 intocada)', async () => {
    const semEnq = { ...CASO_MISTO, enquadramentoMisto: undefined }
    await expect(calcularColunas(semEnq, COMPONENTES_401, PROV_MISTO, [])).rejects.toThrow(/ENQUADRAMENTO_OBRIGATORIO/)
    const fabricacaoComServico = {
      ...CASO_MISTO, enquadramentoMisto: undefined, parcelas: [{ ...P_FABRICADA, ordem: 1 }, { ...P_SERVICO, ordem: 2 }],
    }
    await expect(calcularColunas(fabricacaoComServico, [PECA, EQUIPE], PROV_MISTO, []))
      .rejects.toThrow(/ENQUADRAMENTO_OBRIGATORIO/)
  })
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════
// C3 — keep_unit_profit: lucro-alvo POR ITEM
// ══════════════════════════════════════════════════════════════════════════════════════════════════
describe('C3 — keep_unit_profit no misto: lucro-alvo por item, com herança do caso como rede', () => {
  const casoLucro = (extra: Partial<CasoPrecificacao>): CasoPrecificacao => ({
    ...CASO_MISTO, objetivo: 'keep_unit_profit', ...extra,
  })

  it('lucro-alvo POR ITEM (5.000 + 1.000): 23.434,94 + 3.929,27 = 27.364,21 e a Σ dos lucros bate', async () => {
    const res = await calcularColunas(casoLucro({
      parcelas: [{ ...P_MERCADORIA, lucroAlvo: m('5000.00') }, { ...P_SERVICO, lucroAlvo: m('1000.00') }],
    }), COMPONENTES_401, PROV_MISTO, [])
    expect(item(res, 1).colunas.hoje.preco.precoEconomico.toDecimalString()).toBe('23434.94') // (10.000+5.000)÷0,640070
    expect(item(res, 2).colunas.hoje.preco.precoEconomico.toDecimalString()).toBe('3929.27') // (2.000+1.000)÷0,7635
    expect(res.hoje.preco.precoEconomico.toDecimalString()).toBe('27364.21')
    // cada item entrega o SEU lucro-alvo; o R$ 0,01 do item 1 é o arredondamento do divisor (G04), não drift
    expect(item(res, 1).colunas.hoje.preco.lucroUnitario.toDecimalString()).toBe('4999.99')
    expect(item(res, 2).colunas.hoje.preco.lucroUnitario.toDecimalString()).toBe('1000.00')
    expect(res.hoje.preco.lucroUnitario.toDecimalString()).toBe('5999.99') // Σ dos itens, sem re-arredondar
  })

  it('lucro só no CASO: cada item HERDA e persegue esse lucro — calcula, não estoura em OBJETIVO_SEM_PARAMETRO', async () => {
    // A rede do motor, e a PROVA de por que ela não pode ser o caminho normal: com o alvo só no caso,
    // CADA item persegue o total (5.323,47 × 2 = 10.646,93 de lucro para um alvo de 5.323,47) e o preço
    // sai ~N× inflado, sem erro nenhum. É por isso que a zod dá o issue NO ITEM e a RPC devolve
    // PARCELA_SEM_LUCRO: ninguém chega aqui por acidente — só dado antigo, e mesmo ele calcula.
    const res = await calcularColunas(casoLucro({ lucroAlvo: m('5323.47') }), COMPONENTES_401, PROV_MISTO, [])
    expect(item(res, 1).colunas.hoje.preco.lucroUnitario.toDecimalString()).toBe('5323.47')
    expect(item(res, 2).colunas.hoje.preco.lucroUnitario.toDecimalString()).toBe('5323.46')
    expect(res.hoje.preco.precoEconomico.toDecimalString()).toBe('33532.27')
    expect(res.hoje.preco.lucroUnitario.toDecimalString()).toBe('10646.93')
  })

  it('sem lucro-alvo em lugar nenhum, o motor recusa em vez de inventar (a zod da tela exige por item)', async () => {
    await expect(calcularColunas(casoLucro({ lucroAlvo: undefined }), COMPONENTES_401, PROV_MISTO, []))
      .rejects.toThrow(/OBJETIVO_SEM_PARAMETRO/)
  })
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════
// C4 — decompor sempre que houver ITENS (§15.3): duas mercadorias com alíquotas diferentes
// ══════════════════════════════════════════════════════════════════════════════════════════════════
describe('C4 — duas mercadorias com alíquotas próprias são DOIS itens, não uma natureza só', () => {
  const P_18: Parcela = { ordem: 1, natureza: 'revenda', descricao: 'Item 18%', precoHoje: m('9000.00'), icmsSaida: r('0.18') }
  const P_07: Parcela = { ordem: 2, natureza: 'revenda', descricao: 'Cesta básica 7%', precoHoje: m('3000.00'), icmsSaida: r('0.07') }
  const CASO_NCM: CasoPrecificacao = {
    ...CASO_MISTO,
    naturezas: ['revenda'],
    objetivo: 'keep_price',
    precoHoje: m('12000.00'), // derivado: Σ dos itens (§15.3)
    enquadramentoMisto: undefined,
    parcelas: [P_18, P_07],
  }

  it('decompõe: porParcela presente e CADA item com a sua alíquota — ICMS 1.620,00 + 210,00 = 1.830,00', async () => {
    const res = await calcularColunas(CASO_NCM, [MAQUINA], PROV_MISTO, [])
    expect(res.porParcela).toHaveLength(2)
    expect(regraDe(item(res, 1).colunas.hoje, 'ICMS')?.aliquota).toBe('0.18')
    expect(regraDe(item(res, 2).colunas.hoje, 'ICMS')?.aliquota).toBe('0.07')
    expect(valorTributo(item(res, 1).colunas.hoje.preco.tributosNoPreco, 'ICMS')).toBe('1620.00')
    expect(valorTributo(item(res, 2).colunas.hoje.preco.tributosNoPreco, 'ICMS')).toBe('210.00')
    expect(valorTributo(res.hoje.preco.tributosNoPreco, 'ICMS')).toBe('1830.00')
    expect(res.hoje.preco.totalNota.toDecimalString()).toBe('12000.00')
  })

  it('a contraprova: descartar os itens (uma natureza, alíquota do caso) cobraria 18% sobre tudo = 2.160,00', async () => {
    const achatado = await calcularColunas({ ...CASO_NCM, parcelas: undefined }, [MAQUINA], PROV_MISTO, [])
    expect(achatado.porParcela).toBeUndefined()
    expect(valorTributo(achatado.hoje.preco.tributosNoPreco, 'ICMS')).toBe('2160.00') // 12.000 × 18%
    expect(achatado.hoje.comprador.creditoComprador.toDecimalString()).toBe('2160.00') // e o cliente creditaria a mais
  })

  it('o custo alcança os DOIS itens da mesma natureza: 10.000 vira 7.500/2.500 pela receita (não entra inteiro em cada)', async () => {
    const res = await calcularColunas(CASO_NCM, [MAQUINA], PROV_MISTO, [])
    expect(item(res, 1).colunas.hoje.custo.custoLiquido.toDecimalString()).toBe('7500.00')
    expect(item(res, 2).colunas.hoje.custo.custoLiquido.toDecimalString()).toBe('2500.00')
    expect(res.hoje.custo.custoLiquido.toDecimalString()).toBe('10000.00') // Σ exata: nenhum centavo criado
  })

  it('UM item só = caso puro com o item explícito: mesmo preço do caminho puro (22.723,66), com porParcela de 1 linha', async () => {
    const [comItem, semItem] = await Promise.all([
      calcularColunas({ ...CASO_MISTO, naturezas: ['revenda'], enquadramentoMisto: undefined, parcelas: [P_MERCADORIA] },
        [MAQUINA], PROV_MISTO, [2033]),
      calcularColunas({ ...CASO_MISTO, naturezas: ['revenda'], enquadramentoMisto: undefined, parcelas: undefined },
        [MAQUINA], PROV_MISTO, [2033]),
    ])
    expect(comItem.porParcela).toHaveLength(1)
    expect(semItem.porParcela).toBeUndefined()
    expect(comItem.hoje.preco.precoEconomico.toDecimalString()).toBe(semItem.hoje.preco.precoEconomico.toDecimalString())
    expect(comItem.hoje.preco.precoEconomico.toDecimalString()).toBe('22723.66')
    expect(comItem.hoje.regras).toEqual(semItem.hoje.regras)
    expect(colunaDoAno(comItem, 2033).preco.totalNota.toDecimalString()).toBe(colunaDoAno(semItem, 2033).preco.totalNota.toDecimalString())
    // com um item só não há rateio a explicar nem mistura a avisar: nada de ruído na memória/avisos
    expect(comItem.avisos).toEqual([])
    expect(comItem.hoje.custo.memoria.some((p) => p.rotulo.includes('Rateio dos custos comuns'))).toBe(false)
  })
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════
// C6 — sublimite duplo: detecção ESTRUTURAL (ruleVersion), não casamento de strings de aviso
// ══════════════════════════════════════════════════════════════════════════════════════════════════
describe('C6 — §15.6: os dois eixos fora do DAS são lidos da estrutura do resultado', () => {
  const CASO_SUB: CasoPrecificacao = {
    ...CASO_MISTO,
    vendedor: { regime: 'SIMPLES', simples: { anexo: 'I', rbt12: m('4000000.00'), modoReforma: 'por_fora' } },
    parcelas: [{ ...P_MERCADORIA, simplesAnexo: 'I' }, { ...P_SERVICO, simplesAnexo: 'III' }],
  }

  it('ICMS e ISS saem do DAS ao mesmo tempo → aviso do sublimite DUPLO', async () => {
    const res = await calcularColunas(CASO_SUB, COMPONENTES_401, PROV_SIMPLES_SUBLIMITE, [])
    // a marca estrutural: a linha sintética do sublimite carrega a ruleVersion do art. 13-A em cada eixo
    const sublimiteDe = (ordem: number) => item(res, ordem).colunas.hoje.regras
      .filter((x) => x.ruleVersion === 'sublimite@lc123-art13a').map((x) => x.codigo)
    expect(sublimiteDe(1)).toEqual(['ICMS'])
    expect(sublimiteDe(2)).toEqual(['ISS'])
    expect(res.avisos.some((a) => a.includes('sublimite em dois eixos'))).toBe(true)
    expect(res.hoje.preco.precoEconomico.toDecimalString()).toBe('31331.90')
  })

  it('um eixo só (duas mercadorias acima do sublimite) NÃO dispara o aviso duplo', async () => {
    const res = await calcularColunas({
      ...CASO_SUB,
      naturezas: ['revenda'],
      enquadramentoMisto: undefined,
      parcelas: [
        { ...P_MERCADORIA, ordem: 1, descricao: 'A', simplesAnexo: 'I' },
        { ...P_MERCADORIA, ordem: 2, descricao: 'B', icmsSaida: r('0.07'), simplesAnexo: 'I' },
      ],
    }, [MAQUINA], PROV_SIMPLES_SUBLIMITE, [])
    expect(res.avisos).toContain('sublimite: ICMS fora do DAS')
    expect(res.avisos.some((a) => a.includes('sublimite em dois eixos'))).toBe(false)
  })
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════
// AC-402 — a contraprova do divisor único
// ══════════════════════════════════════════════════════════════════════════════════════════════════
describe('AC-402 — achatar num divisor único custaria +4.490,80 (+17,0928%)', () => {
  it('mesmo custo (12.000) num divisor com ICMS 18% + ISS 5% + PIS/COFINS → 30.763,71', async () => {
    const achatado = await calcularColunas(CASO_ACHATADO, COMPONENTES_401, PROV_ACHATADO, [])
    expect(achatado.hoje.custo.custoLiquido.toDecimalString()).toBe('12000.00')
    expect(achatado.hoje.preco.precoEconomico.toDecimalString()).toBe('30763.71') // 12.000 ÷ 0,39007 (PIS/COFINS sem o ICMS; o ISS fica)
    expect(achatado.porParcela).toBeUndefined()
  })

  it('a patologia: ICMS 5.537,47 incide sobre a INSTALAÇÃO e ISS 1.538,19 sobre a MÁQUINA (bitributação)', async () => {
    const achatado = await calcularColunas(CASO_ACHATADO, COMPONENTES_401, PROV_ACHATADO, [])
    expect(valorTributo(achatado.hoje.preco.tributosNoPreco, 'ICMS')).toBe('5537.47')
    expect(valorTributo(achatado.hoje.preco.tributosNoPreco, 'ISS')).toBe('1538.19')
    // ...e a margem exibida continua "20%" sobre uma carga que não existe
    expect(achatado.hoje.preco.margemSobrePrecoEconomico.scaled).toBe(BigInt(1999996099))
  })

  it('Δ = 30.763,71 − 26.272,91 = 4.490,80 = +17,0928% sobre o preço repartido', async () => {
    const [misto, achatado] = await Promise.all([
      calcularColunas(CASO_MISTO, COMPONENTES_401, PROV_MISTO, []),
      calcularColunas(CASO_ACHATADO, COMPONENTES_401, PROV_ACHATADO, []),
    ])
    const repartido = misto.hoje.preco.precoEconomico
    const delta = achatado.hoje.preco.precoEconomico.sub(repartido)
    expect(delta.toDecimalString()).toBe('4490.80')
    // fração com 6 casas, em bigint (nunca float): 4.490,80 ÷ 26.272,91 = 0,170928 → +17,0928%
    expect((delta.minor * BigInt(1000000)) / repartido.minor).toBe(BigInt(170928))
  })
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════
// AC-403 — keep_price com os itens da proposta
// ══════════════════════════════════════════════════════════════════════════════════════════════════
describe('AC-403 — keep_price: mudar a repartição informada muda as colunas SEM mudar o total', () => {
  let a: ResultadoColunas
  let b: ResultadoColunas
  beforeAll(async () => {
    a = await calcularColunas(casoKeepPrice('23068.05', '3549.25'), COMPONENTES_401, PROV_MISTO, [])
    b = await calcularColunas(casoKeepPrice('24000.00', '2617.30'), COMPONENTES_401, PROV_MISTO, [])
  })

  it('o total da nota é o MESMO nas duas repartições: 26.617,30 (o preço do caso é Σ dos itens, §15.3)', () => {
    expect(a.hoje.preco.precoEconomico.toDecimalString()).toBe('26617.30')
    expect(b.hoje.preco.precoEconomico.toDecimalString()).toBe('26617.30')
    expect(a.hoje.preco.totalNota.toDecimalString()).toBe('26617.30')
    expect(b.hoje.preco.totalNota.toDecimalString()).toBe('26617.30')
  })

  it('mais mercadoria ⇒ mais ICMS, menos ISS e MAIS crédito ao cliente — a repartição é decisão fiscal real', () => {
    expect(valorTributo(a.hoje.preco.tributosNoPreco, 'ICMS')).toBe('4152.25')
    expect(valorTributo(b.hoje.preco.tributosNoPreco, 'ICMS')).toBe('4320.00') // 24.000 × 18%
    expect(valorTributo(a.hoje.preco.tributosNoPreco, 'ISS')).toBe('177.46')
    expect(valorTributo(b.hoje.preco.tributosNoPreco, 'ISS')).toBe('130.87') // 2.617,30 × 5%
    expect(a.hoje.comprador.creditoComprador.toDecimalString()).toBe('4152.25')
    expect(b.hoje.comprador.creditoComprador.toDecimalString()).toBe('4320.00')
  })

  it('cada item recebe o preço DA SUA linha da proposta (nunca um percentual do total)', () => {
    expect(item(b, 1).colunas.hoje.preco.precoEconomico.toDecimalString()).toBe('24000.00')
    expect(item(b, 2).colunas.hoje.preco.precoEconomico.toDecimalString()).toBe('2617.30')
  })

  it('com preço por item o rateio deixa de ser aproximação: o aviso de PROXY some', () => {
    expect(a.avisos.some((x) => x.includes('PROXY'))).toBe(false)
  })
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════
// AC-404 — 2033: a repartição vale R$ 0 no preço (e continua obrigatória no direito, §15.5)
// ══════════════════════════════════════════════════════════════════════════════════════════════════
describe('AC-404 — 2033 neutro: repartido ≡ achatado AO CENTAVO; crédito do comprador integral', () => {
  let misto: ResultadoColunas
  let achatado: ResultadoColunas
  beforeAll(async () => {
    misto = await calcularColunas(CASO_MISTO, COMPONENTES_401, PROV_MISTO, [2033])
    achatado = await calcularColunas(CASO_ACHATADO, COMPONENTES_401, PROV_ACHATADO, [2033])
  })

  it('preço econômico 18.461,54 (12.000 ÷ 0,65) nos DOIS caminhos — alíquota uniforme, IBS/CBS por fora', () => {
    const rep = colunaDoAno(misto, 2033)
    const ach = colunaDoAno(achatado, 2033)
    expect(rep.custo.custoLiquido.toDecimalString()).toBe('12000.00')
    expect(rep.preco.precoEconomico.toDecimalString()).toBe('18461.54')
    expect(ach.preco.precoEconomico.toDecimalString()).toBe('18461.54')
    expect(item(misto, 1).colunas.anos.find((c) => c.ano === 2033)).toBeDefined()
  })

  it('as parcelas somam o preço exato: 15.384,62 + 3.076,92 = 18.461,54', () => {
    const merc = item(misto, 1).colunas.anos.find((c) => c.ano === 2033)
    const serv = item(misto, 2).colunas.anos.find((c) => c.ano === 2033)
    if (!merc || ehColunaErro(merc) || !serv || ehColunaErro(serv)) throw new Error('coluna 2033 em erro')
    expect(merc.preco.precoEconomico.toDecimalString()).toBe('15384.62')
    expect(serv.preco.precoEconomico.toDecimalString()).toBe('3076.92')
  })

  it('crédito do comprador INTEGRAL nos dois caminhos (= Σ IBS/CBS por fora); ±R$ 0,01 entre eles é G04', () => {
    const rep = colunaDoAno(misto, 2033)
    const ach = colunaDoAno(achatado, 2033)
    expect(rep.comprador.creditoComprador.toDecimalString()).toBe(rep.preco.totalTributosPorFora.toDecimalString())
    expect(ach.comprador.creditoComprador.toDecimalString()).toBe(ach.preco.totalTributosPorFora.toDecimalString())
    expect(rep.comprador.creditoComprador.toDecimalString()).toBe('4892.32') // 3.267,70 + 1.624,62 (2 parcelas)
    expect(ach.comprador.creditoComprador.toDecimalString()).toBe('4892.31') // 3.267,69 + 1.624,62 (1 rodada)
    // 6h (D-6h-4/CALC-7): o total de cada item é o preço + os tributos por fora arredondados, e o consolidado é a
    // Σ dos itens — 18.461,54 + 4.892,32 = 23.353,86 (a divisão própria por item dava 23.353,85)
    expect(rep.preco.totalNota.toDecimalString()).toBe('23353.86')
  })
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════
// AC-405 — transição: as duas réguas rodam juntas, na mesma coluna
// ══════════════════════════════════════════════════════════════════════════════════════════════════
describe('AC-405 — 2029-2032: ICMS ×0,9..0,6 (ADCT 128) e ISS ×0,9..0,6 (ADCT 129) na MESMA coluna', () => {
  let res: ResultadoColunas
  beforeAll(async () => {
    res = await calcularColunas(CASO_MISTO, COMPONENTES_401, PROV_MISTO, [2029, 2030, 2031, 2032])
  })

  it.each([
    [2029, '0.162', '0.045', 3],
    [2030, '0.144', '0.04', 4],
    [2031, '0.126', '0.035', 5],
    [2032, '0.108', '0.03', 6],
  ])('%i: ICMS %s e ISS %s juntos na mesma coluna, cada um com a SUA ruleVersion (@%i)', (ano, icms, iss, versao) => {
    const c = colunaDoAno(res, ano as number)
    expect(regraDe(c, 'ICMS')).toEqual({
      codigo: 'ICMS', aliquota: icms, modo: 'INCLUDED', ruleVersion: `PRECIFICACAO-TRIBUTOS-COMERCIO-PRESUMIDO@${versao}`,
    })
    expect(regraDe(c, 'ISS')).toEqual({
      codigo: 'ISS', aliquota: iss, modo: 'INCLUDED', ruleVersion: `PRECIFICACAO-TRIBUTOS-SERVICO-PRESUMIDO@${versao}`,
    })
    // e o IBS/CBS do ano vem das DUAS famílias na mesma linha consolidada
    expect(regraDe(c, 'IBS')?.ruleVersion).toContain(' | ')
  })

  it('2029: ICMS 3.319,67 só sobre a mercadoria e ISS 148,76 só sobre o serviço — preço 23.797,59', () => {
    const c = colunaDoAno(res, 2029)
    expect(c.preco.precoEconomico.toDecimalString()).toBe('23797.59')
    expect(valorTributo(c.preco.tributosNoPreco, 'ICMS')).toBe('3319.67')
    expect(valorTributo(c.preco.tributosNoPreco, 'ISS')).toBe('148.76')
    expect(c.preco.totalNota.toDecimalString()).toBe('26237.09')
  })

  it('2032 (fim da rampa): ICMS 1.992,62 e ISS 96,77 — preço 21.675,99, nota 26.474,71 (IBS/CBS sem o ICMS/ISS)', () => {
    const c = colunaDoAno(res, 2032)
    expect(c.preco.precoEconomico.toDecimalString()).toBe('21675.99')
    expect(valorTributo(c.preco.tributosNoPreco, 'ICMS')).toBe('1992.62')
    expect(valorTributo(c.preco.tributosNoPreco, 'ISS')).toBe('96.77')
    expect(c.preco.totalNota.toDecimalString()).toBe('26474.71')
  })

  it('um ano em erro numa parcela derruba SÓ aquele ano do consolidado, com o motivo citando o item', async () => {
    const provComFalha: ProvedoresColunas = {
      ...PROV_MISTO,
      aliqIbsCbs: async (ano) => {
        if (ano === 2031) throw new Error('Calculadora indisponível')
        return aliqDoAno(ano)
      },
    }
    const parcial = await calcularColunas(CASO_MISTO, COMPONENTES_401, provComFalha, [2030, 2031, 2032])
    const erro = parcial.anos.find((c) => c.ano === 2031)
    if (!erro || !ehColunaErro(erro)) throw new Error('2031 deveria estar em erro')
    expect(erro.motivo).toContain('item 1 (revenda)')
    expect(erro.motivo).toContain('Calculadora indisponível')
    expect(ehColunaErro(colunaDoAno(parcial, 2030))).toBe(false)
    expect(ehColunaErro(colunaDoAno(parcial, 2032))).toBe(false)
  })
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════
// AC-406 — o enquadramento: o sistema não classifica, ele pergunta
// ══════════════════════════════════════════════════════════════════════════════════════════════════
describe('AC-406 — enquadramento obrigatório; icms_total/iss_total COLAPSAM para caso puro', () => {
  it('sem enquadramento_misto o motor RECUSA — mista não implica repartir (§15.2)', async () => {
    const semEnq = { ...CASO_MISTO, enquadramentoMisto: undefined }
    await expect(calcularColunas(semEnq, COMPONENTES_401, PROV_MISTO, [])).rejects.toThrow(ColunasInvalidas)
    await expect(calcularColunas(semEnq, COMPONENTES_401, PROV_MISTO, [])).rejects.toThrow(/ENQUADRAMENTO_OBRIGATORIO/)
  })

  it('icms_total: ICMS sobre o TOTAL (12.000 ÷ 0,440070 = 27.268,39), sem ISS, sem porParcela', async () => {
    const res = await calcularColunas({ ...CASO_MISTO, enquadramentoMisto: 'icms_total' }, COMPONENTES_401, PROV_MISTO, [])
    expect(res.porParcela).toBeUndefined()
    expect(res.hoje.custo.custoLiquido.toDecimalString()).toBe('12000.00')
    expect(res.hoje.preco.precoEconomico.toDecimalString()).toBe('27268.39')
    expect(codigosDe(res.hoje)).toEqual(['ICMS', 'PISCOFINS'])
    expect(valorTributo(res.hoje.preco.tributosNoPreco, 'ICMS')).toBe('4908.31')
    expect(res.avisos.some((a) => a.includes('enquadramento icms_total')
      && a.includes('LC 87 art. 13 §1º II') && a.includes('LC 116 subitem 14.01'))).toBe(true)
  })

  it('iss_total: ISS sobre o TOTAL (12.000 ÷ 0,5635 = 21.295,47), sem ICMS, memória citando o subitem', async () => {
    const res = await calcularColunas({ ...CASO_MISTO, enquadramentoMisto: 'iss_total' }, COMPONENTES_401, PROV_MISTO, [])
    expect(res.porParcela).toBeUndefined()
    expect(res.hoje.preco.precoEconomico.toDecimalString()).toBe('21295.47')
    expect(codigosDe(res.hoje)).toEqual(['ISS', 'PISCOFINS'])
    expect(valorTributo(res.hoje.preco.tributosNoPreco, 'ISS')).toBe('1064.77')
    expect(res.hoje.comprador.creditoComprador.toDecimalString()).toBe('0.00') // não há linha de ICMS a creditar
    expect(res.avisos.some((a) => a.includes('enquadramento iss_total') && a.includes('LC 116 subitem 14.01'))).toBe(true)
  })

  it('colapso FORA do domínio (sem item de serviço) é IGNORADO: reparte igualzinho ao caso sem enquadramento', async () => {
    // {revenda, fabricacao} pedindo `iss_total`: são duas bases de ICMS, não há duas bases a enquadrar.
    // O colapso aqui daria a nota inteira ao ISS — número que ninguém pediu. O motor IGNORA (a tela, a zod
    // e a RPC já anulam o valor fora de domínio; quem chega aqui é dado ANTIGO) e diz que ignorou.
    const semServico: CasoPrecificacao = {
      ...CASO_MISTO,
      naturezas: ['revenda', 'fabricacao'],
      enquadramentoMisto: 'iss_total',
      parcelas: [P_MERCADORIA, { ...P_MERCADORIA, ordem: 2, natureza: 'fabricacao', descricao: 'Peça fabricada' }],
    }
    expect(ehCasoMisto(semServico)).toBe(true)
    const res = await calcularColunas(semServico, [MAQUINA, PECA], PROV_MISTO, [])
    const semNada = await calcularColunas(
      { ...semServico, enquadramentoMisto: undefined }, [MAQUINA, PECA], PROV_MISTO, [],
    )
    // IDÊNTICO ao caso sem enquadramento nenhum — é isso que "ignorar" significa, ao centavo
    expect(res.porParcela).toHaveLength(2)
    expect(res.hoje.preco.precoEconomico.toDecimalString())
      .toBe(semNada.hoje.preco.precoEconomico.toDecimalString())
    expect(codigosDe(res.hoje)).toEqual(codigosDe(semNada.hoje))
    // ...e nunca em silêncio: o usuário vê que a resposta antiga não foi aplicada
    expect(res.avisos.some((a) => a.includes('IGNORADO'))).toBe(true)
    expect(semNada.avisos.some((a) => a.includes('IGNORADO'))).toBe(false)
    // a memória do consolidado não registra enquadramento que não governou nada
    expect(res.hoje.custo.memoria.some((p) => p.rotulo.includes('Enquadramento'))).toBe(false)
  })
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════
// AC-407 (parte 2) — custo comum: o crédito segue o custo
// ══════════════════════════════════════════════════════════════════════════════════════════════════
describe('AC-407 — custo COMUM vira sub-linha virtual; o crédito segue o custo', () => {
  const INSUMO_COMUM: Componente = {
    descricao: 'Insumo comum', tipo: 'insumo', valorBruto: m('1000.00'), tributos: { icms: m('180.00') },
    fornecedorRegime: 'REGULAR', regimeItem: 'normal', comIbsCbs: false, naturezaDestino: ['revenda', 'servico'],
  }
  const CASO = casoKeepPrice('9000.00', '3000.00') // pesos de receita 3:1
  let res: ResultadoColunas
  beforeAll(async () => {
    res = await calcularColunas(CASO, [MAQUINA, EQUIPE, INSUMO_COMUM], PROV_MISTO, [])
  })

  it('a linha comum vira duas sub-linhas com valor e ICMS destacado rateados pelos MESMOS pesos (750/250 e 135/45)', () => {
    const linhas = (ordem: number) => item(res, ordem).colunas.hoje.custo.componentes
      .map((l) => `${l.componente.descricao}=${l.custoBruto.toDecimalString()}/icms=${l.componente.tributos.icms?.toDecimalString()}`)
    expect(linhas(1)).toEqual(['Máquina=10000.00/icms=undefined', 'Insumo comum — item 1 (revenda)=750.00/icms=135.00'])
    expect(linhas(2)).toEqual(['Equipe de instalação=2000.00/icms=undefined', 'Insumo comum — item 2 (servico)=250.00/icms=45.00'])
  })

  it('crédito de ICMS SÓ na fatia de mercadoria (135,00) — o prestador não é contribuinte (§14.2)', () => {
    expect(item(res, 1).colunas.hoje.custo.creditosPorTributo.ICMS.toDecimalString()).toBe('135.00')
    expect(item(res, 2).colunas.hoje.custo.creditosPorTributo.ICMS).toBeUndefined()
    expect(res.hoje.custo.creditosPorTributo.ICMS.toDecimalString()).toBe('135.00')
  })

  it('os custos das duas fatias somam o custo comum inteiro: 10.615 + 2.250 = 12.865 (nenhum centavo se perde)', () => {
    expect(item(res, 1).colunas.hoje.custo.custoLiquido.toDecimalString()).toBe('10615.00') // 10.000 + 750 − 135
    expect(item(res, 2).colunas.hoje.custo.custoLiquido.toDecimalString()).toBe('2250.00') // 2.000 + 250
    expect(res.hoje.custo.custoLiquido.toDecimalString()).toBe('12865.00')
    expect(res.hoje.custo.custoBruto.toDecimalString()).toBe('13000.00') // 12.000 + 1.000, exato
  })

  it('componente sem naturezaDestino é COMUM a TODOS os itens (default seguro: nunca vai inteiro p/ um só)', () => {
    const semDestino: Componente = { ...INSUMO_COMUM, descricao: 'Frete', naturezaDestino: undefined }
    const parcelas = CASO.parcelas ?? []
    const fatias = parcelas.map((p) => componentesDaParcela([semDestino], p, parcelas)[0].valorBruto.toDecimalString())
    expect(fatias).toEqual(['750.00', '250.00'])
  })
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════
// AC-408 — IRPJ/CSLL por atividade, sem código novo no motor
// ══════════════════════════════════════════════════════════════════════════════════════════════════
describe('AC-408 — duas linhas tributo_nao_reformado (8% × 32%), cada uma no SEU divisor', () => {
  // Lei 9.249 art. 15 §2º: presunção 8% na mercadoria e 32% no serviço; sobre ela IRPJ 15% + CSLL 9% = 24%
  // ⇒ 1,92% e 7,68% do preço. A alíquota é do CASO (BR-103) e NUNCA é rateada — fatiá-la mudaria o percentual.
  const IRPJ_MERCADORIA: Componente = {
    descricao: 'IRPJ/CSLL presumido 8%', tipo: 'tributo_nao_reformado', valorBruto: m('0.00'), tributos: {},
    fornecedorRegime: 'REGULAR', regimeItem: 'normal', comIbsCbs: false,
    aliquotaNoPreco: r('0.0192'), naturezaDestino: ['revenda'],
  }
  const IRPJ_SERVICO: Componente = {
    ...IRPJ_MERCADORIA, descricao: 'IRPJ/CSLL presumido 32%', aliquotaNoPreco: r('0.0768'), naturezaDestino: ['servico'],
  }
  let res: ResultadoColunas
  beforeAll(async () => {
    res = await calcularColunas(CASO_MISTO, [...COMPONENTES_401, IRPJ_MERCADORIA, IRPJ_SERVICO], PROV_MISTO, [])
  })

  it('cada divisor recebe SÓ a sua presunção: mercadoria 23.760,31 (1,92%), serviço 4.109,31 (7,68%)', () => {
    const merc = item(res, 1).colunas.hoje
    const serv = item(res, 2).colunas.hoje
    expect(codigosDe(merc)).toEqual(['ICMS', 'PISCOFINS', 'NAO_REFORMADO:IRPJ/CSLL presumido 8%'])
    expect(codigosDe(serv)).toEqual(['ISS', 'PISCOFINS', 'NAO_REFORMADO:IRPJ/CSLL presumido 32%'])
    expect(merc.preco.precoEconomico.toDecimalString()).toBe('23760.31')
    expect(serv.preco.precoEconomico.toDecimalString()).toBe('4109.31')
    expect(merc.preco.margemSobrePrecoEconomico.scaled).toBe(BigInt(1999994950)) // margem-alvo preservada (a menos de 1 centavo de arredondamento)
  })

  it('consolidado: 456,20 (8%) + 315,59 (32%) em linhas SEPARADAS; preço 27.869,62', () => {
    expect(valorTributo(res.hoje.preco.tributosNoPreco, 'NAO_REFORMADO:IRPJ/CSLL presumido 8%')).toBe('456.20')
    expect(valorTributo(res.hoje.preco.tributosNoPreco, 'NAO_REFORMADO:IRPJ/CSLL presumido 32%')).toBe('315.59')
    expect(res.hoje.preco.precoEconomico.toDecimalString()).toBe('27869.62')
  })

  it('a alíquota NÃO é rateada: cada linha chega INTEIRA na sua parcela (rateá-la mudaria o percentual)', () => {
    expect(regraDe(item(res, 1).colunas.hoje, 'NAO_REFORMADO:IRPJ/CSLL presumido 8%')?.aliquota).toBe('0.0192')
    expect(regraDe(item(res, 2).colunas.hoje, 'NAO_REFORMADO:IRPJ/CSLL presumido 32%')?.aliquota).toBe('0.0768')
  })
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════
// AC-409 — Simples misto
// ══════════════════════════════════════════════════════════════════════════════════════════════════
describe('AC-409 — Simples misto: um anexo por item sobre a RBT12 ÚNICA da empresa', () => {
  const CASO_SIMPLES: CasoPrecificacao = {
    ...CASO_MISTO,
    vendedor: { regime: 'SIMPLES', simples: { anexo: 'I', rbt12: m('1000000.00'), modoReforma: 'por_fora' } },
    parcelas: [
      { ...P_MERCADORIA, simplesAnexo: 'I' },
      // ISS do Simples fica DENTRO do DAS (§14.3): 0 EXPLÍCITO na parcela, não ausência — deixar em branco
      // hoje HERDARIA os 5% do caso (C1), e ainda que o set SERVICO-SIMPLES não tenha linha ISS, a intenção
      // do dourado é "isento na saída", não "herdo do caso".
      { ...P_SERVICO, issSaida: r('0'), simplesAnexo: 'III' },
    ],
  }
  let res: ResultadoColunas
  beforeAll(async () => {
    res = await calcularColunas(CASO_SIMPLES, COMPONENTES_401, PROV_SIMPLES_MISTO, [])
  })

  it('cada item roda com o SEU anexo (LC 123 art. 18 §4º): DAS 8,45% na mercadoria e 12,436% no serviço', () => {
    expect(regraDe(item(res, 1).colunas.hoje, 'DAS')?.aliquota).toBe('0.0845') // Anexo I faixa 4
    expect(regraDe(item(res, 2).colunas.hoje, 'DAS')?.aliquota).toBe('0.12436') // Anexo III faixa 4
    expect(item(res, 1).colunas.hoje.preco.precoEconomico.toDecimalString()).toBe('17683.47')
    expect(item(res, 2).colunas.hoje.preco.precoEconomico.toDecimalString()).toBe('3804.89')
  })

  it('consolidado: DAS 1.967,43 (1.494,25 + 473,18) e alíquota EFETIVA ponderada 9,15579411%', () => {
    expect(valorTributo(res.hoje.preco.tributosNoPreco, 'DAS')).toBe('1967.43')
    expect(res.hoje.preco.precoEconomico.toDecimalString()).toBe('21488.36')
    // alíquotas divergentes entre os itens ⇒ a consolidada é Σ valor ÷ Σ base, UMA divisão (média ponderada)
    expect(regraDe(res.hoje, 'DAS')?.aliquota).toBe('0.0915579411')
    expect(regraDe(res.hoje, 'DAS')?.ruleVersion).toBe(
      'PRECIFICACAO-TRIBUTOS-COMERCIO-SIMPLES@1 | PRECIFICACAO-TRIBUTOS-SERVICO-SIMPLES@1',
    )
  })

  it('aviso obrigatório da RBT12 única (§1º-A): a receita de um item encarece o DAS do outro', () => {
    expect(res.avisos.some((a) => a.includes('RBT12 é ÚNICA') && a.includes('LC 123 art. 18 §1º-A'))).toBe(true)
  })
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════
// AC-410 — REGRESSÃO: caso puro passa pelo dispatcher sem tocar em nada
// ══════════════════════════════════════════════════════════════════════════════════════════════════
describe('AC-410 — caso PURO segue o caminho 1a/2a/3a byte a byte (sem parcelas no caminho)', () => {
  const casoPuro = (naturezas: Natureza[], extra: Partial<CasoPrecificacao> = {}): CasoPrecificacao => ({
    ...CASO_MISTO, naturezas, parcelas: undefined, enquadramentoMisto: undefined, ...extra,
  })
  const provPuro = (natureza: Natureza): ProvedoresColunas => ({
    regrasDoAno: regrasPorNatureza(natureza), aliqIbsCbs: aliqDoAno, pisCofinsHoje: r('0.0365'),
  })

  it.each<[string, Natureza, Componente]>([
    ['comércio', 'revenda', MAQUINA],
    ['serviço', 'servico', { ...EQUIPE, naturezaDestino: undefined }],
  ])('%s puro: porParcela AUSENTE e resultado idêntico com/sem parcelas no objeto do caso', async (_rotulo, natureza, componente) => {
    const res = await calcularColunas(casoPuro([natureza]), [componente], provPuro(natureza), [2027, 2033])
    expect(res.porParcela).toBeUndefined()
    expect(res.hoje.preco.memoria.some((p) => p.rotulo.includes('Consolidado misto'))).toBe(false)
    expect(res.avisos.some((a) => a.includes('enquadramento'))).toBe(false)
    expect(res.avisos.some((a) => a.includes('retenções na fonte'))).toBe(false)
  })

  it('naturezaDestino num caso PURO é IGNORADO: o componente entra inteiro, como nas fatias 1a/2a/3a', async () => {
    const comDestino = await calcularColunas(casoPuro(['revenda']), [MAQUINA], provPuro('revenda'), [2027, 2033])
    const semDestino = await calcularColunas(
      casoPuro(['revenda']), [{ ...MAQUINA, naturezaDestino: undefined }], provPuro('revenda'), [2027, 2033],
    )
    expect(comDestino.hoje.preco.precoEconomico.toDecimalString()).toBe(semDestino.hoje.preco.precoEconomico.toDecimalString())
    expect(comDestino.hoje.custo.custoLiquido.toDecimalString()).toBe(semDestino.hoje.custo.custoLiquido.toDecimalString())
    expect(comDestino.hoje.regras).toEqual(semDestino.hoje.regras)
    expect(comDestino.avisos).toEqual(semDestino.avisos)
  })

  it('uma parcela só: decompõe (o item é explícito) mas NÃO exige enquadramento e dá o mesmo preço do puro', async () => {
    const res = await calcularColunas(
      { ...casoPuro(['revenda']), parcelas: [P_MERCADORIA] }, [MAQUINA], provPuro('revenda'), [],
    )
    expect(res.porParcela).toHaveLength(1)
    expect(res.hoje.preco.precoEconomico.toDecimalString()).toBe('22723.66')
  })

  it('natureza mista sem parcelas continua BARRADA pelo motor profundo (a guarda do resolverEixo)', async () => {
    await expect(calcularColunas(casoPuro(['revenda', 'servico']), [MAQUINA], provPuro('revenda'), []))
      .rejects.toThrow(/NATUREZA_NAO_SUPORTADA/)
  })
})
