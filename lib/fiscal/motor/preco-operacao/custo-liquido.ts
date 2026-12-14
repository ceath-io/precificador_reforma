// MATRIZ DE CRÉDITO DO VENDEDOR NA COMPRA — custo líquido HOJE × REFORMA (spec v2 §4 + §13.2 + §14.2;
// fatias 1a comércio + 2a indústria + 3a serviço).
// PURO e determinístico: sem Supabase/fetch/Date. Dinheiro em Money (centavos bigint, half-up), frações em
// Rate (escala 10) — nunca float (ADR-PT-006). UMA divisão exata por grandeza; somas nunca re-arredondam (G04):
// cada linha arredonda o seu IBS/CBS/crédito uma vez e os totais são Σ das linhas.
//
// O que faz: para cada Componente marcado pelo usuário (D2) deriva o crédito de ENTRADA do vendedor pela
// matriz regime × tributo × tipo (§4.1 hoje; §4.2 reforma) — ou pelo override humano (BR-104) — e devolve
// custo bruto, créditos por tributo, custo líquido e memória em texto citando a regra aplicada em cada linha.
// `creditos` de uma linha lista só os créditos EFETIVOS (valor > 0); os zeros e o porquê ficam na memória.
//
// Regras aplicadas aqui:
//   BR-101 mão de obra NUNCA credita (hoje: custo por absorção; reforma: IBS/CBS não incide sobre folha, LC 214).
//   BR-103 `tributo_nao_reformado` NÃO entra no custo — é INCLUDED no preço, idêntico em todas as colunas.
//   BR-104 crédito só por regra explícita (§4) ou override humano registrado (`override=true`) — nunca inferido.
//   §4.1 HOJE: SIMPLES não credita nada; PRESUMIDO (cumulativo) credita ICMS destacado (item normal/monofásico;
//        ST/isento → 0) e não credita PIS/COFINS; REAL (não cumulativo) credita ICMS idem + PIS/COFINS
//        destacados (item monofásico → 0). IPI e ICMS-ST são custo no comércio (já dentro do valorBruto).
//        Fornecedor SIMPLES_*: credita só o que estiver destacado (ICMS informado = LC 123 art. 23).
//        `despesa_direta` e `rateio_indireto`: sem crédito hoje (custo integral).
//   §13.2 S2 INDÚSTRIA: o eixo é `ContextoVendedor.naturezas` — fabricacao pura = industrial; AUSENTE =
//        revenda pura (compat 1a); composição mista/vazia → NATUREZA_NAO_SUPORTADA (AC-206), porque
//        calcular fabricação silenciosamente como comércio esconderia o crédito de IPI (armadilha do recon).
//        Industrial credita o IPI destacado de INSUMO em PRESUMIDO **e** REAL — o crédito de IPI independe
//        do regime de IR (RIPI art. 226); SIMPLES segue sem nada (LC 123 art. 23). `mercadoria_revenda` num
//        caso industrial: IPI continua custo (só insumo da industrialização credita — AC-205; override humano
//        BR-104 disponível e, no industrial, alcança também o IPI). Transição: o IPI remanesce EXATAMENTE
//        enquanto existe (`!pisCofinsIpiSaem` — corte seco em 2027, LC 214, sem fração gradual) ⇒ o invariante
//        2026 ≡ HOJE vale também com o crédito de IPI. ICMS-ST: nunca credita, em qualquer natureza.
//   §14.2 S3 SERVIÇO: o eixo vira TRI-ESTADO (revenda | fabricacao | servico, sempre PURAS). O prestador puro
//        NÃO credita ICMS nem IPI em NENHUM tipo — não é contribuinte deles: sem débito de saída a compensar,
//        o destacado fica no custo com memória própria; override BR-104 disponível (força ICMS+PIS+COFINS —
//        IPI segue exclusivo do industrial e ICMS-ST nunca). PIS/COFINS destacados creditam SÓ no REAL
//        (Lei 10.833 art. 3º — insumos/serviços tomados da prestação); o eixo servico DESLIGA o ramo que
//        creditava ICMS no PRESUMIDO; SIMPLES segue sem nada (LC 123 art. 23). Transição A1 herdada: o
//        remanescente de ICMS é CALCULADO e negado no NÚCLEO (crédito 0 pela MATRIZ, não pelo valor) ⇒
//        2026 ≡ HOJE vale estruturalmente, inclusive sob override. Reforma §4.2: neutra a natureza (intocada).
//   §4.2 REFORMA: vendedor PRESUMIDO/REAL (viram regime regular) e SIMPLES por fora creditam IBS/CBS cheio sobre
//        mercadoria/insumo/serviço tomado e `despesa_direta` marcada `comIbsCbs`; SIMPLES por dentro: nenhum
//        (crédito fica no DAS, LC 214 art. 41). Fornecedor SIMPLES_POR_DENTRO: só o IBS/CBS que ele recolhe no
//        DAS (6i, D-6i-2: `parcelaIbsCbsNoDas`, pelo anexo e pela RBT12 dele — LC 214 art. 47 §9º II; sem os dois,
//        crédito zero, com aviso).
//   §4.3 IPI zerado de 2027 e ICMS-ST inexistente na reforma → saem da base junto com ICMS/PIS/COFINS,
//        NA MEDIDA DO ANO (§5.3): `pisCofinsIpiSaem` (= !pisCofinsVigente(ano): false em 2026, true de 2027) e
//        `fracaoIcmsQueSai` (= 1 − fracaoIcmsVigente(ano), ADCT 128: 0 até 2028; 0,1/0,2/0,3/0,4 em 2029-2032;
//        1 de 2033) — aplicada sobre ICMS + ICMS-ST destacados, com UM arredondamento (uma divisão por grandeza).
//   §4.4 DP-2 base econômica = valorBruto − repasse × (tributos por dentro que saem no ano); IBS/CBS POR FORA
//        sobre a base com a alíquota do ano INJETADA em `ParametrosReformaCusto.aliqIbsCbs` (produção lê da
//        Calculadora oficial). Fornecedor SIMPLES_*: nada sai (base = valorBruto). Piso 0 na base/linha com aviso.
//        6f: a base do IBS/CBS é a base econômica MENOS os tributos velhos que ainda ficam no preço no ano
//        (ICMS+ST não saídos; PIS/COFINS/IPI enquanto vigentes) — LC 214 art. 12 §2º II e V. Com crédito
//        integral o custo líquido não muda; muda o custo bruto (o que se paga) e o crédito parcial.
//   A1/§4.5 TRANSIÇÃO (2026–2032): as linhas com crédito potencial mantêm TAMBÉM os CRÉDITOS VELHOS
//        remanescentes — a MESMA matriz §4.1 aplicada sobre os destacados que NÃO saíram da base no ano:
//        ICMS × (1 − fracaoIcmsQueSai) [UMA divisão]; PIS/COFINS integrais enquanto vigentes (2026), 0 depois;
//        IPI/ICMS-ST nunca creditam. Governança: `creditavelHojeOverride` (é crédito do sistema VELHO, BR-104).
//        Consequências: 2026 (nada sai, IBS/CBS 0) ⇒ custo da coluna ≡ custo de HOJE; 2033 (fração 1 e
//        PIS/COFINS/IPI fora) ⇒ nada remanesce — bloco nem roda (coluna idêntica à de antes desta regra).
//   §4.5 custo bruto = Σ linhas; custo líquido = Σ (linha − créditos) — com o piso 0 por linha, quando há
//        piso o total líquido é a Σ das linhas já pisadas (não `bruto − créditos`).
//
//   6h (D-6h-2/D-6h-3, 02-dez-2026) CRÉDITO POR TRIBUTO E O "SIM" QUE SÓ FORÇA O QUE O REGIME PERMITE:
//        em cada tributo vale, nesta ordem, a FRAÇÃO da linha (cópia da categoria de despesa — `creditoIcmsFrac`,
//        `creditoPisCofinsFrac`, `creditoIbsCbsFrac`), o OVERRIDE (true = integral do que o regime permite; false
//        = nada) e, sem nenhum dos dois, a matriz automática acima — byte a byte. A decisão humana vence a matriz
//        do ITEM (tipo, regime do item, fornecedor) e vale também para despesa direta e rateio; o REGIME DO
//        VENDEDOR vence a decisão humana: Simples não credita nada; Presumido e Real cumulativo, só ICMS (e IPI do
//        industrial); Real não cumulativo, ICMS, PIS/COFINS pela base legal e IPI do industrial; na reforma o
//        Simples por dentro não credita IBS/CBS. Mão de obra e tributo não reformado nunca creditam. Crédito =
//        valor legal × fração: ICMS = o destacado (o que resta, de 2027 a 2032); PIS/COFINS = pela base legal
//        (UMA divisão por tributo); IBS/CBS = o pago na compra. `reducaoIbsCbsFrac` reduz a alíquota de IBS/CBS
//        DA COMPRA (LC 214): IBS/CBS por fora = base × alíquota × (1 − redução), UMA divisão.
//        6i (D-6i-2, 14-dez-2026): na compra do Simples por dentro o valor legal é o IBS/CBS que o fornecedor recolhe
//        no DAS — a fração e o "Sim" incidem sobre ele.
//        D-6h-1: venda isenta de ICMS (`estornaCreditoIcms`) ESTORNA o crédito de ICMS de toda linha (LC 87 art.
//        21 I), também sob decisão humana.
//
// Nada aqui decide alíquota nem cronograma: as frações do ano são INJETADAS em `ParametrosReformaCusto`
// (o orquestrador de colunas as deriva de reforma-transicao.ts) — este arquivo nunca consulta o calendário.

import { Money, Rate, RATE_SCALE, divRound, sumMoney } from '../money'
import type { PassoMemoria } from '../preco-engine'
import {
  TIPOS_COM_CREDITO_POTENCIAL,
  type Componente,
  type ComponenteCusto,
  type ContextoSimples,
  type ContextoVendedor,
  type CreditoComponente,
  type Lado,
  type Natureza,
  type ParametrosReformaCusto,
  type ResultadoCustoLiquido,
} from './tipos'

const RATE_UNIT = BigInt(10) ** RATE_SCALE // 1,0 em escala 10

export class CustoLiquidoInvalido extends Error {
  constructor(public readonly code: string, msg: string) {
    super(`${code}: ${msg}`)
    this.name = 'CustoLiquidoInvalido'
  }
}

/** 6i (D-6i-2): um aviso só por caso, quantas forem as linhas — a tela do hub aponta quais são. */
const AVISO_SIMPLES_SEM_DADOS =
  'fornecedor do Simples por dentro sem o anexo e o faturamento: o crédito de IBS/CBS dessas compras entrou zero'

// ─── Helpers ──────────────────────────────────────────────────────────────────────────────────────

/** Rate → fração em texto (até 10 casas, sem zeros à direita) — só p/ memória/avisos. */
function rateStr(r: Rate): string {
  const neg = r.scaled < BigInt(0)
  const a = neg ? -r.scaled : r.scaled
  const int = a / RATE_UNIT
  const frac = (a % RATE_UNIT).toString().padStart(Number(RATE_SCALE), '0').replace(/0+$/, '')
  return `${neg ? '-' : ''}${int}${frac ? '.' + frac : ''}`
}

/** Tributo destacado ausente = não informado → 0 no cálculo. */
function ou0(v?: Money): Money {
  return v ?? Money.zero()
}

function ehFracao(r: Rate): boolean {
  return r.scaled >= BigInt(0) && r.scaled <= RATE_UNIT
}

/** Só créditos EFETIVOS (valor > 0) entram na lista da linha; os zeros ficam explicados na memória. */
function montarCreditos(entradas: Array<[tributo: string, valor: Money, regra: string]>): CreditoComponente[] {
  return entradas.filter(([, valor]) => valor.gt(Money.zero())).map(([tributo, valor, regra]) => ({ tributo, valor, regra }))
}

/** Linha que entra no custo pelo valor integral, sem crédito (BR-101 / §4.1 / §4.2). */
function linhaIntegral(c: Componente, custoBruto: Money, memoria: string[]): ComponenteCusto {
  return { componente: c, custoBruto, creditos: [], custoLiquido: custoBruto, override: false, memoria }
}

/** Linha `tributo_nao_reformado`: não é custo — é INCLUDED no preço, igual em todas as colunas (BR-103). */
function linhaNaoReformado(c: Componente): ComponenteCusto {
  const memoria = ['não entra no custo — INCLUDED no preço (BR-103)']
  if (temQualquerDecisao(c)) {
    memoria.push('override de crédito ignorado: tributo não reformado não é custo (BR-103)')
  }
  return { componente: c, custoBruto: Money.zero(), creditos: [], custoLiquido: Money.zero(), override: false, memoria }
}

/** Fecha a linha: custo líquido = custo bruto − Σ créditos, piso 0 com aviso (§4.5). */
function fecharLinha(
  c: Componente,
  custoBruto: Money,
  baseEconomica: Money | undefined,
  creditos: CreditoComponente[],
  override: boolean,
  memoria: string[],
  avisos: string[],
): ComponenteCusto {
  const totalCreditos = sumMoney(creditos.map((k) => k.valor))
  let custoLiquido = custoBruto.sub(totalCreditos)
  if (custoLiquido.lt(Money.zero())) {
    avisos.push(
      `"${c.descricao}": créditos ${totalCreditos.toDecimalString()} excedem o custo bruto ${custoBruto.toDecimalString()} — custo líquido no piso 0`,
    )
    memoria.push(`custo líquido ${custoLiquido.toDecimalString()} < 0 → piso 0 aplicado (§4.5)`)
    custoLiquido = Money.zero()
  } else {
    memoria.push(`custo líquido = ${custoBruto.toDecimalString()} − ${totalCreditos.toDecimalString()} = ${custoLiquido.toDecimalString()}`)
  }
  return { componente: c, custoBruto, baseEconomica, creditos, custoLiquido, override, memoria }
}

/**
 * S2 §13.2 / S3 §14.2 / AC-206 — resolve o EIXO TRI-ESTADO da matriz a partir das naturezas do caso.
 * AUSENTE = {revenda} (compat 1a: chamador antigo segue com a semântica de comércio). A v2 só calcula
 * natureza PURA: ['revenda'] (comércio), ['fabricacao'] (industrial → credita IPI de insumo, §13.2) ou
 * ['servico'] (prestador → nunca credita ICMS/IPI, §14.2). Composição mista/vazia → erro explícito —
 * NUNCA calcular silenciosamente como comércio (armadilha do recon: fabricação tratada como comércio
 * esconderia o crédito de IPI; serviço tratado como comércio INVENTARIA crédito de ICMS que o prestador
 * não tem — mistas chegam na Sprint 4 com ponderação por natureza).
 */
function resolverEixo(vendedor: ContextoVendedor): Natureza {
  const naturezas: Natureza[] = vendedor.naturezas ?? ['revenda']
  const pura = naturezas.length === 1 ? naturezas[0] : undefined
  if (pura === undefined) {
    throw new CustoLiquidoInvalido(
      'NATUREZA_NAO_SUPORTADA',
      `naturezas [${naturezas.join(', ')}] não suportadas — a v2 calcula só natureza PURA (revenda, fabricacao ou servico; mistas chegam na Sprint 4) — AC-206`,
    )
  }
  return pura
}

/** Vendedor SIMPLES exige o contexto (anexo/RBT12/modo na reforma); os demais regimes não o usam. */
function contextoSimplesDe(vendedor: ContextoVendedor): ContextoSimples | undefined {
  if (vendedor.regime !== 'SIMPLES') return undefined
  if (!vendedor.simples) {
    throw new CustoLiquidoInvalido('SIMPLES_SEM_CONTEXTO', 'vendedor SIMPLES exige contexto (anexo, rbt12, modoReforma)')
  }
  return vendedor.simples
}

function validarComponentes(componentes: Componente[]): void {
  for (const c of componentes) {
    if (c.valorBruto.minor < BigInt(0)) {
      throw new CustoLiquidoInvalido('VALOR_BRUTO_NEGATIVO', `"${c.descricao}": valorBruto ${c.valorBruto.toDecimalString()} < 0`)
    }
    // 6h: as frações da linha (crédito por tributo e redução de IBS/CBS) são frações de verdade, 0..1
    const fracoes: Array<[string, Rate | null | undefined]> = [
      ['creditoIcmsFrac', c.creditoIcmsFrac], ['creditoPisCofinsFrac', c.creditoPisCofinsFrac],
      ['creditoIbsCbsFrac', c.creditoIbsCbsFrac], ['reducaoIbsCbsFrac', c.reducaoIbsCbsFrac],
    ]
    for (const [campo, f] of fracoes) {
      if (f != null && !ehFracao(f)) {
        throw new CustoLiquidoInvalido('FRACAO_INVALIDA', `"${c.descricao}": ${campo} ${rateStr(f)} fora de 0..1`)
      }
    }
  }
}

// ─── 6h — decisão humana por tributo (D-6h-2/D-6h-3) ──────────────────────────────────────────────

/** A decisão sobre o crédito de UM tributo: fração da linha (categoria), override ou nenhuma (automático).
 *  O override `true` é a fração 1 do que o regime permite; o `false`, nada. */
type Decisao =
  | { modo: 'auto' }
  | { modo: 'nada' }
  | { modo: 'fracao'; fracao: Rate; origem: 'fracao' | 'override' }

function decisaoDe(fracao: Rate | null | undefined, override: boolean | null | undefined): Decisao {
  if (fracao != null) return { modo: 'fracao', fracao, origem: 'fracao' }
  if (override === false) return { modo: 'nada' }
  if (override === true) return { modo: 'fracao', fracao: Rate.fromScaled(RATE_UNIT), origem: 'override' }
  return { modo: 'auto' }
}

/** Fração em % para a memória ('40%', '100%', '33,3333%'). Só exibição. */
function pctStr(r: Rate): string {
  const centesimos = r.scaled * BigInt(100)
  const int = centesimos / RATE_UNIT
  const frac = (centesimos % RATE_UNIT).toString().padStart(Number(RATE_SCALE), '0').replace(/0+$/, '')
  return `${int}${frac ? ',' + frac : ''}%`
}

/** Despesa direta / rateio com decisão humana que pode gerar crédito VELHO (ICMS, PIS/COFINS, IPI): fração
 *  informada (mesmo 0) ou "Sim". O "Não" sozinho não muda nada — a linha já não credita pela matriz. */
function temDecisaoVelha(c: Componente): boolean {
  return c.creditoIcmsFrac != null || c.creditoPisCofinsFrac != null || c.creditavelHojeOverride === true
}

/** Despesa direta / rateio que a decisão humana manda creditar IBS/CBS (fração > 0 ou "Sim") — a linha passa a
 *  carregar IBS/CBS por fora na reforma, como a despesa marcada "com IBS/CBS". */
function decisaoCreditaIbsCbs(c: Componente): boolean {
  return (c.creditoIbsCbsFrac != null && c.creditoIbsCbsFrac.scaled > BigInt(0)) || c.creditavelReformaOverride === true
}

/** Alguma decisão humana de crédito informada na linha (para a memória de quem nunca credita). */
function temQualquerDecisao(c: Componente): boolean {
  return c.creditavelHojeOverride != null || c.creditavelReformaOverride != null
    || c.creditoIcmsFrac != null || c.creditoPisCofinsFrac != null || c.creditoIbsCbsFrac != null
}

/** Linha que, na reforma, carrega IBS/CBS destacado (§4.2): tipos com crédito potencial + despesa direta marcada. */
function temIbsCbsNaReforma(c: Componente): boolean {
  return TIPOS_COM_CREDITO_POTENCIAL.includes(c.tipo) || (c.tipo === 'despesa_direta' && c.comIbsCbs)
    // 6h: despesa/rateio que a decisão humana manda creditar IBS/CBS também carrega IBS/CBS
    || ((c.tipo === 'despesa_direta' || c.tipo === 'rateio_indireto') && decisaoCreditaIbsCbs(c))
}

function somarPorTributo(componentes: ComponenteCusto[], chaves: string[]): Record<string, Money> {
  const por: Record<string, Money> = {}
  for (const k of chaves) por[k] = Money.zero()
  for (const linha of componentes) {
    for (const cr of linha.creditos) por[cr.tributo] = (por[cr.tributo] ?? Money.zero()).add(cr.valor)
  }
  return por
}

function avisoOverrides(componentes: ComponenteCusto[], lado: Lado, avisos: string[]): void {
  const comOverride = componentes.filter((l) => l.override).map((l) => `"${l.componente.descricao}"`)
  if (comOverride.length > 0) {
    avisos.push(`override de crédito (${lado}) em uso — decisão humana, não derivada (BR-104): ${comOverride.join(', ')}`)
  }
}

function fecharResultado(
  lado: Lado,
  ano: number | undefined,
  componentes: ComponenteCusto[],
  chavesTributo: string[],
  cabecalho: PassoMemoria[],
  avisos: string[],
): ResultadoCustoLiquido {
  const custoBruto = sumMoney(componentes.map((l) => l.custoBruto))
  const creditosPorTributo = somarPorTributo(componentes, chavesTributo)
  const creditosTotal = sumMoney(componentes.flatMap((l) => l.creditos.map((k) => k.valor)))
  const custoLiquido = sumMoney(componentes.map((l) => l.custoLiquido)) // Σ das linhas (respeita o piso 0 de cada uma)
  avisoOverrides(componentes, lado, avisos)
  const memoria: PassoMemoria[] = [
    ...cabecalho,
    { rotulo: 'Custo bruto', valor: custoBruto.toDecimalString() },
    ...Object.entries(creditosPorTributo).map(([tributo, valor]) => ({ rotulo: `Créditos ${tributo}`, valor: valor.toDecimalString() })),
    { rotulo: 'Créditos (total)', valor: creditosTotal.toDecimalString() },
    { rotulo: 'Custo líquido', valor: custoLiquido.toDecimalString() },
  ]
  return { lado, ano, custoBruto, creditosTotal, creditosPorTributo, custoLiquido, componentes, memoria, avisos }
}

// ─── Matriz do sistema VELHO (§4.1) — núcleo reutilizado por HOJE e pela transição (A1) ───────────

/** Valores de ICMS/PIS/COFINS/IPI considerados pela matriz §4.1/§13.2/§14.2: HOJE = destacados integrais;
 *  TRANSIÇÃO = remanescentes do ano (os destacados que NÃO saíram da base — A1/§4.5). O IPI só vira
 *  crédito no industrial (insumo por regra, ou override BR-104); no comércio e no serviço o valor é
 *  ignorado. O ICMS nunca credita no eixo servico (prestador não é contribuinte — §14.2). */
interface ValoresSistemaVelho {
  icms: Money
  pis: Money
  cofins: Money
  ipi: Money
  /** 6g: PIS/COFINS ainda existem no ano (HOJE e 2026) — o crédito calculado pela base só vale enquanto existem */
  pisCofinsVigente: boolean
}

/**
 * 6g — crédito de PIS/COFINS do vendedor do Lucro Real não cumulativo PELA BASE LEGAL, e não pelo destacado:
 * alíquota × (valor da aquisição − ICMS − ICMS-ST − IPI creditado). Leis 10.637/10.833 art. 3º (crédito sobre o
 * valor dos bens adquiridos); §2º III, Lei 14.592/2023 (o ICMS da aquisição não entra; STJ Tema 1.364); STJ Tema
 * 1.231 (o ICMS-ST não gera crédito ao substituído); o IPI que já é crédito não é custo. Independe do regime do
 * fornecedor, inclusive do Simples (ADI SRF 15/2007). O ICMS sai da base mesmo quando não credita (item ST,
 * prestador): ele "incidiu sobre a operação de aquisição". Cada tributo com UM arredondamento. O IPI que sai é o
 * que a linha de fato credita: o do insumo do industrial e o que o override humano força no industrial.
 */
function creditoPisCofinsPelaBase(
  c: Componente,
  ipiCreditado: Money,
  aliq: { pis: Rate; cofins: Rate },
  memoria: string[],
  /** 6h: fração da decisão humana (categoria); ausente = integral (a conta e a memória da 6g, byte a byte) */
  fracao?: Rate,
): [pis: Money, cofins: Money] {
  const icms = ou0(c.tributos.icms)
  const icmsSt = ou0(c.tributos.icmsSt)
  let base = c.valorBruto.sub(icms).sub(icmsSt).sub(ipiCreditado)
  if (base.lt(Money.zero())) base = Money.zero()
  const parcial = fracao !== undefined && fracao.scaled !== RATE_UNIT
  // 6h: com fração, UMA divisão por tributo — base × alíquota × fração (escala 20) ÷ 10²⁰
  const aplicar = (a: Rate): Money => (parcial
    ? Money.fromMinor(divRound(base.minor * a.scaled * (fracao as Rate).scaled, RATE_UNIT * RATE_UNIT))
    : base.applyRate(a))
  const pis = aplicar(aliq.pis)
  const cofins = aplicar(aliq.cofins)
  const sufixo = parcial ? ` × ${pctStr(fracao as Rate)} (decisão humana)` : ''
  memoria.push(
    `base do crédito PIS/COFINS = ${c.valorBruto.toDecimalString()} − ICMS ${icms.toDecimalString()} − ICMS-ST ${icmsSt.toDecimalString()}${ipiCreditado.gt(Money.zero()) ? ` − IPI creditado ${ipiCreditado.toDecimalString()}` : ''} = ${base.toDecimalString()} (Lei 14.592/2023; STJ Tema 1.231) → PIS ${rateStr(aliq.pis)}${sufixo} = ${pis.toDecimalString()}, COFINS ${rateStr(aliq.cofins)}${sufixo} = ${cofins.toDecimalString()}`,
  )
  return [pis, cofins]
}

/**
 * 6g — a compra NÃO SUJEITA ao pagamento do PIS/COFINS não dá crédito (Lei 10.833 art. 3º §2º II; Lei 10.637
 * idem): alíquota zero, suspensão, não incidência. O sinal é o da própria nota: fornecedor REGULAR com PIS e
 * COFINS INFORMADOS e ambos zero (ausente ≠ zero — em branco é "não informado" e credita pela base). Fornecedor
 * do Simples nunca destaca PIS/COFINS e credita mesmo assim (ADI SRF 15/2007), por isso o zero dele não conta.
 * O item monofásico tem o seu próprio ramo (regimeItem).
 */
function compraSemPisCofins(c: Componente): boolean {
  return c.fornecedorRegime === 'REGULAR'
    && c.tributos.pis !== undefined && c.tributos.cofins !== undefined
    && c.tributos.pis.minor === BigInt(0) && c.tributos.cofins.minor === BigInt(0)
}

/**
 * NÚCLEO da matriz §4.1/§13.2/§14.2 (regime do vendedor × tributo × tipo × natureza) sobre os valores dados —
 * reutilizado por `creditosHoje` (destacados integrais) e `creditosVelhosRemanescentes` (A1: transição
 * 2026–2032). Governança nos DOIS usos: `creditavelHojeOverride` (é crédito do sistema VELHO — BR-104).
 * `qualif` nomeia os valores na memória: 'destacado' hoje, 'remanescente' na transição. O gate por eixo
 * fica AQUI (e não no chamador) de propósito: HOJE e transição negam/creditam pela MESMA regra, o que
 * preserva o invariante 2026 ≡ HOJE estruturalmente — inclusive sob override (arquitetura da 2a).
 */
function creditosSistemaVelho(
  c: Componente,
  vendedor: ContextoVendedor,
  eixo: Natureza,
  v: ValoresSistemaVelho,
  memoria: string[],
  qualif: 'destacado' | 'remanescente',
  /** 6h: despesa direta / rateio — o tributo SEM decisão humana não credita (a matriz automática não dá
   *  crédito a esses tipos, §4.1); só a decisão humana (fração ou "Sim") credita. */
  autoSemCredito = false,
): { creditos: CreditoComponente[]; override: boolean } {
  const dIcms = decisaoDe(c.creditoIcmsFrac, c.creditavelHojeOverride)
  const dPisCofins = decisaoDe(c.creditoPisCofinsFrac, c.creditavelHojeOverride)
  const dIpi = decisaoDe(undefined, c.creditavelHojeOverride)

  if (dIcms.modo === 'nada' && dPisCofins.modo === 'nada') {
    // "Não" sem fração em nenhum tributo: a memória e o número da 6g, byte a byte
    memoria.push(qualif === 'destacado'
      ? 'override humano: sem crédito hoje (BR-104)'
      : 'override humano: sem crédito velho remanescente (BR-104)')
    return { creditos: [], override: true }
  }
  const humano = dIcms.modo !== 'auto' || dPisCofins.modo !== 'auto' || dIpi.modo !== 'auto'

  if (vendedor.regime === 'SIMPLES') {
    // D-6h-3: o regime do vendedor vence a decisão humana — o optante não credita nada (LC 123 art. 23)
    memoria.push(humano
      ? '§4.1 vendedor SIMPLES: nenhum crédito na compra (carga dentro do DAS) — o regime não permite, nem por decisão humana (D-6h-3)'
      : '§4.1 vendedor SIMPLES: nenhum crédito na compra (carga dentro do DAS)')
    return { creditos: [], override: humano }
  }

  const entradas: Array<[string, Money, string]> = []
  // O IPI que a linha de fato credita — é ele que sai da base do PIS/COFINS (6g). Automático: só o do insumo do
  // industrial (§13.2); decisão humana ("Sim"): o do industrial em qualquer tipo (AC-205). Destacado (o IPI só
  // remanesce enquanto existe, quando o remanescente é o próprio destacado).
  const ipiCreditado = eixo === 'fabricacao'
    && ((dIpi.modo === 'auto' && !autoSemCredito && c.tipo === 'insumo') || dIpi.modo === 'fracao')
    ? ou0(c.tributos.ipi)
    : Money.zero()

  creditoIcmsVelho(c, vendedor, eixo, v.icms, dIcms, qualif, autoSemCredito, memoria, entradas)
  creditoPisCofinsVelho(c, vendedor, v, dPisCofins, ipiCreditado, qualif, autoSemCredito, memoria, entradas)
  creditoIpiVelho(c, eixo, v.ipi, dIpi, qualif, autoSemCredito, memoria, entradas)
  return { creditos: montarCreditos(entradas), override: humano }
}

/** ICMS do sistema velho — vendedor PRESUMIDO ou REAL (o SIMPLES já saiu sem nada). */
function creditoIcmsVelho(
  c: Componente,
  vendedor: ContextoVendedor,
  eixo: Natureza,
  icms: Money,
  d: Decisao,
  qualif: 'destacado' | 'remanescente',
  autoSemCredito: boolean,
  memoria: string[],
  entradas: Array<[string, Money, string]>,
): void {
  if (d.modo === 'nada') {
    memoria.push('decisão humana: sem crédito de ICMS (BR-104)')
    return
  }
  if (vendedor.estornaCreditoIcms) {
    // D-6h-1: venda isenta — o crédito de ICMS das compras é estornado, também sob decisão humana (o regime vence)
    memoria.push(`ICMS 0 — estorno: a venda é isenta de ICMS, o crédito da compra é estornado (LC 87 art. 21 I)${icms.gt(Money.zero()) ? `; ${icms.toDecimalString()} fica no custo` : ''}`)
    return
  }
  if (d.modo === 'fracao') {
    // D-6h-3: a decisão humana vence a matriz do item (tipo, regime do item, prestador) — vale o valor legal
    // (o ICMS destacado; na transição, o que resta no ano) × a fração, com UM arredondamento
    const credito = d.fracao.scaled === RATE_UNIT ? icms : icms.applyRate(d.fracao)
    const regra = d.origem === 'override'
      ? `override humano: credita o ICMS ${qualif} (BR-104)`
      : `decisão humana (categoria): credita ${pctStr(d.fracao)} do ICMS ${qualif} (D-6h-2)`
    memoria.push(`crédito ICMS ${icms.toDecimalString()}${d.fracao.scaled === RATE_UNIT ? '' : ` × ${pctStr(d.fracao)}`} = ${credito.toDecimalString()} — ${regra}`)
    entradas.push(['ICMS', credito, regra])
    return
  }
  if (autoSemCredito) {
    memoria.push('ICMS 0 — despesa/rateio sem decisão humana de crédito de ICMS (§4.1)')
    return
  }
  // PRESUMIDO e REAL creditam o ICMS considerado se o item é normal/monofásico; ST/isento → 0.
  // S3 §14.2: EXCETO no eixo servico — o prestador puro não é contribuinte de ICMS (sem débito de saída,
  // não há o que compensar), então o destacado/remanescente fica no custo em QUALQUER regime e tipo;
  // isso DESLIGA inclusive o ramo que creditava ICMS no PRESUMIDO. Só a decisão humana força (BR-104).
  if (eixo === 'servico') {
    memoria.push(icms.gt(Money.zero())
      ? `ICMS ${icms.toDecimalString()} fica no custo — prestador de serviço não é contribuinte de ICMS (§14.2; override BR-104 disponível)`
      : qualif === 'destacado' ? 'ICMS não destacado → crédito 0 (§14.2)' : 'ICMS remanescente 0 → crédito 0 (§14.2)')
    return
  }
  const icmsPermitido = c.regimeItem === 'normal' || c.regimeItem === 'monofasico'
  if (!icmsPermitido) {
    memoria.push(
      c.regimeItem === 'st'
        ? 'ICMS 0 — item ST: ICMS retido na compra é custo (§4.1)'
        : 'ICMS 0 — item isento: sem ICMS a creditar (§4.1)',
    )
  } else if (icms.gt(Money.zero())) {
    const regra = `§4.1 ${vendedor.regime} credita ICMS ${qualif} (item ${c.regimeItem})`
    memoria.push(`crédito ICMS ${icms.toDecimalString()} — ${regra}`)
    entradas.push(['ICMS', icms, regra])
  } else {
    memoria.push(qualif === 'destacado' ? 'ICMS não destacado → crédito 0 (§4.1)' : 'ICMS remanescente 0 → crédito 0 (§4.1)')
  }
}

/** PIS/COFINS do sistema velho — vendedor PRESUMIDO ou REAL (o SIMPLES já saiu sem nada). */
function creditoPisCofinsVelho(
  c: Componente,
  vendedor: ContextoVendedor,
  v: ValoresSistemaVelho,
  d: Decisao,
  ipiCreditado: Money,
  qualif: 'destacado' | 'remanescente',
  autoSemCredito: boolean,
  memoria: string[],
  entradas: Array<[string, Money, string]>,
): void {
  const { pis, cofins } = v
  const plural = `${qualif}s`
  if (d.modo === 'nada') {
    memoria.push('decisão humana: sem crédito de PIS/COFINS (BR-104)')
    return
  }
  if (d.modo === 'fracao') {
    // D-6h-3: só o Real não cumulativo credita PIS/COFINS; no Presumido e no Real cumulativo nem o "Sim" cria
    // crédito (Lei 10.833 art. 10; Lei 10.637 art. 8º). Valor legal = pela base (6g), qualquer que seja o item.
    if (vendedor.regime !== 'REAL' || vendedor.pisCofinsCumulativo) {
      memoria.push(`PIS/COFINS 0 — o regime não permite: ${vendedor.regime === 'PRESUMIDO' ? 'PRESUMIDO' : 'Real cumulativo'} não credita PIS/COFINS, nem por decisão humana (D-6h-3)`)
      return
    }
    const regra = d.origem === 'override'
      ? `override humano: credita o PIS/COFINS ${qualif} pela base legal (BR-104)`
      : `decisão humana (categoria): credita ${pctStr(d.fracao)} do PIS/COFINS pela base legal (D-6h-2)`
    if (!v.pisCofinsVigente) {
      memoria.push('PIS/COFINS extintos no ano → crédito 0 (§5.3)')
      return
    }
    if (vendedor.aliquotasCreditoPisCofins) {
      const [pisB, cofinsB] = creditoPisCofinsPelaBase(c, ipiCreditado, vendedor.aliquotasCreditoPisCofins, memoria, d.fracao)
      entradas.push(['PIS', pisB, regra], ['COFINS', cofinsB, regra])
      return
    }
    // chamador que não injeta as alíquotas do Real (só teste antigo): o destacado × a fração
    const pisF = d.fracao.scaled === RATE_UNIT ? pis : pis.applyRate(d.fracao)
    const cofinsF = d.fracao.scaled === RATE_UNIT ? cofins : cofins.applyRate(d.fracao)
    memoria.push(`crédito PIS ${pisF.toDecimalString()} + COFINS ${cofinsF.toDecimalString()} ${plural} — ${regra}`)
    entradas.push(['PIS', pisF, regra], ['COFINS', cofinsF, regra])
    return
  }
  if (autoSemCredito) {
    memoria.push('PIS/COFINS 0 — despesa/rateio sem decisão humana de crédito de PIS/COFINS (§4.1)')
    return
  }
  if (vendedor.regime === 'PRESUMIDO') {
    memoria.push('PIS/COFINS 0 — §4.1 PRESUMIDO (cumulativo) não credita')
  } else if (vendedor.pisCofinsCumulativo) {
    // §22 (DP-S3): Lucro Real com receita do art. 10 da Lei 10.833. É CUMULATIVO, e cumulativo não
    // credita — pela mesma razão que o Presumido não credita. Esta metade anda JUNTO com os 3,65% na
    // saída: aplicar a alíquota menor mantendo o crédito daria um número que não existe na lei.
    memoria.push('PIS/COFINS 0 — §22/DP-S3: receita cumulativa (art. 10 da Lei 10.833) não credita')
  } else if (c.regimeItem === 'monofasico') {
    memoria.push('PIS/COFINS 0 — item monofásico (§4.1)')
  } else if (vendedor.aliquotasCreditoPisCofins) {
    // 6g: crédito PELA BASE LEGAL (alíquota × valor sem o ICMS e o ST), qualquer que seja o fornecedor. Os
    // destacados não decidem o crédito — seguem valendo só para o que sai do preço do fornecedor em 2027 (§4.4).
    if (!v.pisCofinsVigente) {
      memoria.push('PIS/COFINS extintos no ano → crédito 0 (§5.3)')
    } else if (compraSemPisCofins(c)) {
      memoria.push('PIS/COFINS 0 — o fornecedor informou PIS e COFINS zero: compra não sujeita ao pagamento, sem crédito (Lei 10.833 art. 3º §2º II)')
    } else {
      const regra = 'REAL (não cumulativo) credita PIS/COFINS sobre o valor da aquisição sem o ICMS e o ST (Lei 14.592/2023; ADI SRF 15/2007)'
      const [pisB, cofinsB] = creditoPisCofinsPelaBase(c, ipiCreditado, vendedor.aliquotasCreditoPisCofins, memoria)
      entradas.push(['PIS', pisB, regra], ['COFINS', cofinsB, regra])
    }
  } else {
    const regra = `§4.1 REAL (não cumulativo) credita PIS/COFINS ${plural}`
    if (pis.gt(Money.zero()) || cofins.gt(Money.zero())) {
      memoria.push(`crédito PIS ${pis.toDecimalString()} + COFINS ${cofins.toDecimalString()} — ${regra}`)
    } else {
      memoria.push(qualif === 'destacado' ? 'PIS/COFINS não destacados → crédito 0 (§4.1)' : 'PIS/COFINS remanescentes 0 → crédito 0 (§4.1)')
    }
    entradas.push(['PIS', pis, regra], ['COFINS', cofins, regra])
  }
}

/** IPI do sistema velho — vendedor PRESUMIDO ou REAL (o SIMPLES já saiu sem nada). */
function creditoIpiVelho(
  c: Componente,
  eixo: Natureza,
  ipi: Money,
  d: Decisao,
  qualif: 'destacado' | 'remanescente',
  autoSemCredito: boolean,
  memoria: string[],
  entradas: Array<[string, Money, string]>,
): void {
  const industrial = eixo === 'fabricacao' // derivação local: mantém o código (e as memórias) da 2a intocados
  if (d.modo === 'nada') {
    memoria.push('decisão humana: sem crédito de IPI (BR-104)')
    return
  }
  if (d.modo === 'fracao') {
    // "Sim": o IPI do industrial em qualquer tipo (AC-205 "override disponível"); fora do industrial o
    // regime não credita IPI (RIPI art. 226 — o comércio e o prestador não são contribuintes) e o ICMS-ST nunca
    if (!industrial) {
      memoria.push(eixo === 'servico'
        ? 'IPI 0 — prestador de serviço não é contribuinte de IPI, nem por decisão humana (§14.2)'
        : 'IPI 0 — comércio não credita IPI, nem por decisão humana (§4.1/§4.3)')
      return
    }
    if (ipi.gt(Money.zero())) {
      const regra = `override humano: credita o IPI ${qualif} do industrial (BR-104)`
      memoria.push(`crédito IPI ${ipi.toDecimalString()} — ${regra}`)
      entradas.push(['IPI', ipi, regra])
    } else {
      memoria.push(qualif === 'destacado' ? 'IPI não destacado → crédito 0 (§13.2)' : 'IPI remanescente 0 → crédito 0 (§13.2)')
    }
    return
  }
  if (autoSemCredito) {
    memoria.push('IPI 0 — despesa/rateio sem decisão humana de crédito (§4.1)')
    return
  }
  // S2 §13.2 — IPI: só o INDUSTRIAL credita, e só sobre INSUMO da industrialização. O crédito de IPI
  // independe do regime de IR (RIPI art. 226), por isso vale em PRESUMIDO e REAL — o SIMPLES já retornou
  // acima sem nada (LC 123 art. 23). Fora de insumo (ex.: mercadoria p/ revenda) o IPI fica no custo (AC-205).
  // S3 §14.2 — prestador puro tampouco é contribuinte de IPI: nunca credita, em nenhum tipo.
  if (eixo === 'servico') {
    memoria.push('IPI 0 — prestador de serviço não é contribuinte de IPI (§14.2)')
  } else if (!industrial) {
    memoria.push('IPI 0 — comércio não credita IPI (§4.1/§4.3)')
  } else if (c.tipo !== 'insumo') {
    memoria.push(`IPI 0 — só insumo da industrialização credita IPI; em "${c.tipo}" o ${qualif} fica no custo (§13.2/AC-205; override BR-104 disponível)`)
  } else if (ipi.gt(Money.zero())) {
    const regra = 'IPI creditado — industrial, insumo (RIPI art. 226 / §13.2)'
    memoria.push(`crédito IPI ${ipi.toDecimalString()} — ${regra}`)
    entradas.push(['IPI', ipi, regra])
  } else {
    memoria.push(qualif === 'destacado' ? 'IPI não destacado → crédito 0 (§13.2)' : 'IPI remanescente 0 → crédito 0 (§13.2)')
  }
}

// ─── HOJE (§4.1) ──────────────────────────────────────────────────────────────────────────────────

/** Créditos de ENTRADA hoje numa linha com crédito potencial (ou despesa/rateio com decisão humana — 6h):
 *  decisão humana por tributo (D-6h-2/D-6h-3) ou matriz §4.1/§13.2/§14.2. */
function creditosHoje(
  c: Componente,
  vendedor: ContextoVendedor,
  eixo: Natureza,
  memoria: string[],
  autoSemCredito = false,
): { creditos: CreditoComponente[]; override: boolean } {
  const industrial = eixo === 'fabricacao' // derivação local: código/memórias da 2a intocados (regressão)
  const ipi = ou0(c.tributos.ipi)
  const icmsSt = ou0(c.tributos.icmsSt)
  if (c.fornecedorRegime !== 'REGULAR') {
    memoria.push(vendedor.aliquotasCreditoPisCofins
      ? 'fornecedor Simples: ICMS só o informado (LC 123 art. 23); PIS/COFINS pela base, como de qualquer fornecedor (ADI SRF 15/2007)'
      : 'fornecedor Simples: credita só o que estiver destacado — ICMS informado = permitido pela LC 123 art. 23 (§4.1)')
  }
  // S2 §13.2: no industrial o IPI de INSUMO deixa de ser custo (o núcleo o credita — RIPI art. 226); o
  // override humano true também o credita (AC-205), então nesses casos NÃO anunciar "fica no custo".
  // ICMS-ST fica no custo SEMPRE (não é crédito simples — cadeia de substituição, §4.1/§4.3).
  const ipiViraCredito = industrial && (c.tipo === 'insumo' || c.creditavelHojeOverride === true)
  if (ipiViraCredito) {
    if (icmsSt.gt(Money.zero())) {
      memoria.push(`ICMS-ST ${icmsSt.toDecimalString()} fica no custo — ST nunca credita (§4.1/§4.3)`)
    }
  } else if (ipi.gt(Money.zero()) || icmsSt.gt(Money.zero())) {
    // S3 §14.2: memória própria do prestador (não é contribuinte de IPI); comércio/indústria byte-idênticas à 2a.
    memoria.push(eixo === 'servico'
      ? `IPI ${ipi.toDecimalString()} e ICMS-ST ${icmsSt.toDecimalString()} ficam no custo — prestador de serviço não é contribuinte de IPI, e ST nunca credita (§14.2; §4.1/§4.3)`
      : industrial
        ? `IPI ${ipi.toDecimalString()} e ICMS-ST ${icmsSt.toDecimalString()} ficam no custo — fora de insumo o industrial não credita IPI, e ST nunca credita (§13.2/AC-205; §4.1/§4.3)`
        : `IPI ${ipi.toDecimalString()} e ICMS-ST ${icmsSt.toDecimalString()} ficam no custo — comércio não credita (§4.1/§4.3)`)
  }
  return creditosSistemaVelho(
    c, vendedor, eixo,
    { icms: ou0(c.tributos.icms), pis: ou0(c.tributos.pis), cofins: ou0(c.tributos.cofins), ipi, pisCofinsVigente: true },
    memoria, 'destacado', autoSemCredito,
  )
}

function linhaHoje(c: Componente, vendedor: ContextoVendedor, eixo: Natureza, avisos: string[]): ComponenteCusto {
  if (c.tipo === 'tributo_nao_reformado') return linhaNaoReformado(c)

  const custoBruto = c.valorBruto
  const memoria = [`custo bruto ${custoBruto.toDecimalString()} (valor pago ao fornecedor)`]
  const overrideIgnorado = c.creditavelHojeOverride === true
    || c.creditoIcmsFrac != null || c.creditoPisCofinsFrac != null
    ? ' — override de crédito ignorado'
    : ''

  switch (c.tipo) {
    case 'mao_de_obra':
      memoria.push(`BR-101 mão de obra: sem crédito (custo por absorção)${overrideIgnorado}`)
      return linhaIntegral(c, custoBruto, memoria)
    case 'despesa_direta':
    case 'rateio_indireto': {
      if (!temDecisaoVelha(c)) {
        memoria.push('despesa/rateio: sem crédito hoje (§4.1)')
        return linhaIntegral(c, custoBruto, memoria)
      }
      // 6h (D-6h-3, CALC-5): a decisão humana (fração da categoria ou "Sim") credita também a despesa direta e o
      // rateio — energia, aluguel e frete do Lucro Real creditam PIS/COFINS (Leis 10.637/10.833 art. 3º) —, só
      // no que o regime do vendedor permite; o tributo sem decisão segue sem crédito (§4.1)
      memoria.push('despesa/rateio: crédito pela decisão humana — só o que o regime do vendedor permite (D-6h-3)')
      const { creditos, override } = creditosHoje(c, vendedor, eixo, memoria, true)
      return fecharLinha(c, custoBruto, undefined, creditos, override, memoria, avisos)
    }
    default: {
      // mercadoria_revenda | insumo | servico_tomado (TIPOS_COM_CREDITO_POTENCIAL)
      const { creditos, override } = creditosHoje(c, vendedor, eixo, memoria)
      return fecharLinha(c, custoBruto, undefined, creditos, override, memoria, avisos)
    }
  }
}

/**
 * Custo líquido do vendedor HOJE (§4.1/§4.5; industrial §13.2; prestador §14.2): Σ valorBruto − Σ créditos
 * elegíveis (ou override).
 * `vendedor.regime='SIMPLES'` sem `simples` → CustoLiquidoInvalido('SIMPLES_SEM_CONTEXTO').
 * `vendedor.naturezas` fora das puras (revenda/fabricacao/servico) → CustoLiquidoInvalido('NATUREZA_NAO_SUPORTADA') (AC-206).
 */
export function custoLiquidoHoje(componentes: Componente[], vendedor: ContextoVendedor): ResultadoCustoLiquido {
  const eixo = resolverEixo(vendedor) // S2 §13.2 / S3 §14.2 / AC-206 — eixo tri-estado (ausente = comércio 1a)
  contextoSimplesDe(vendedor)
  validarComponentes(componentes)
  const avisos: string[] = []
  const linhas = componentes.map((c) => linhaHoje(c, vendedor, eixo, avisos))
  const cabecalho: PassoMemoria[] = [{ rotulo: 'Regime do vendedor', valor: vendedor.regime }]
  // S2: a decomposição só ganha a chave IPI no industrial — o comércio permanece idêntico à 1a (regressão).
  // S3 §14.2: o prestador NUNCA credita ICMS/IPI → serviço semeia só PIS/COFINS (ICMS só aparece, dinâmico,
  // quando um override BR-104 o força — somarPorTributo aceita chave não semeada).
  const chaves = eixo === 'fabricacao'
    ? ['ICMS', 'PIS', 'COFINS', 'IPI']
    : eixo === 'servico'
      ? ['PIS', 'COFINS']
      : ['ICMS', 'PIS', 'COFINS']
  return fecharResultado('hoje', undefined, linhas, chaves, cabecalho, avisos)
}

// ─── REFORMA (§4.2–§4.4) ──────────────────────────────────────────────────────────────────────────

interface Elegibilidade {
  elegivel: boolean
  /** 6h: a fração do IBS/CBS pago que credita (1 = cheio; 0 = nada) */
  fracao: Rate
  override: boolean
  regra: string
}

const RATE_ZERO_C = Rate.fromScaled(BigInt(0))
const RATE_UM_C = Rate.fromScaled(RATE_UNIT)

/** true quando o sistema velho já acabou no ano (2033+): nenhum destacado remanesce — sem créditos velhos. */
function sistemaVelhoEncerrado(p: ParametrosReformaCusto): boolean {
  return p.pisCofinsIpiSaem && p.fracaoIcmsQueSai.scaled === RATE_UNIT
}

/**
 * A1/§4.5 — créditos VELHOS remanescentes na transição (2026–2032): a MESMA matriz §4.1/§13.2, aplicada
 * sobre os destacados que NÃO saíram da base no ano: ICMS × (1 − fracaoIcmsQueSai) [UMA divisão]; PIS/COFINS
 * integrais enquanto vigentes (2026), 0 depois; IPI idem SÓ no industrial (§13.2 — mesmo corte seco de
 * PIS/COFINS: a LC 214 zera o IPI de uma vez em 2027, sem fração gradual; comércio nunca teve crédito de
 * IPI a remanescer); ICMS-ST nunca credita (§4.1/§4.3). Presumido/Real seguem creditando o que a lei mantém
 * no ano; vendedor SIMPLES continua sem nada (a matriz já cobre); fornecedor SIMPLES_* idem (só o ICMS
 * informado — LC 123 art. 23 — × fração vigente). S3 §14.2: p/ o eixo servico o remanescente de ICMS é
 * CALCULADO normalmente aqui e NEGADO no núcleo (crédito 0 pela MATRIZ, não pelo valor) — mesma arquitetura
 * do gate por tipo da 2a, o que preserva o invariante 2026 ≡ HOJE estruturalmente, inclusive sob override.
 */
function creditosVelhosRemanescentes(
  c: Componente,
  vendedor: ContextoVendedor,
  eixo: Natureza,
  p: ParametrosReformaCusto,
  memoria: string[],
  autoSemCredito = false,
): { creditos: CreditoComponente[]; override: boolean } {
  const industrial = eixo === 'fabricacao' // derivação local: 2a intocada; a negativa do servico vive no NÚCLEO
  const fracaoFica = Rate.fromScaled(RATE_UNIT - p.fracaoIcmsQueSai.scaled)
  const icmsDestacado = ou0(c.tributos.icms)
  const icms = icmsDestacado.applyRate(fracaoFica) // 1 arredondamento (fração vigente do ano, ADCT 128)
  const pis = p.pisCofinsIpiSaem ? Money.zero() : ou0(c.tributos.pis)
  const cofins = p.pisCofinsIpiSaem ? Money.zero() : ou0(c.tributos.cofins)
  // S2 §13.2: o IPI remanesce EXATAMENTE enquanto o IPI existe (`!pisCofinsIpiSaem`) — assim o invariante
  // A1 (2026 ≡ HOJE) segue valendo COM o crédito de IPI, sem parâmetro novo; de 2027 nada remanesce.
  // O gate por tipo (só insumo credita por regra) é do NÚCLEO — idêntico ao lado HOJE, o que preserva o
  // invariante também sob override humano (BR-104).
  const ipiDestacado = ou0(c.tributos.ipi)
  const ipi = industrial && !p.pisCofinsIpiSaem ? ipiDestacado : Money.zero()
  memoria.push(
    `créditos velhos remanescentes no ano (A1/§4.5): ICMS ${icmsDestacado.toDecimalString()} × fração vigente ${rateStr(fracaoFica)} = ${icms.toDecimalString()}; PIS/COFINS ${p.pisCofinsIpiSaem ? 'extintos no ano → 0.00' : `vigentes = ${pis.toDecimalString()} + ${cofins.toDecimalString()}`}${industrial ? `; IPI ${p.pisCofinsIpiSaem ? 'zerado no ano (corte seco, LC 214) → 0.00' : `vigente = ${ipiDestacado.toDecimalString()}`}` : ''} — matriz §4.1 sobre o remanescente`,
  )
  return creditosSistemaVelho(c, vendedor, eixo, { icms, pis, cofins, ipi, pisCofinsVigente: !p.pisCofinsIpiSaem }, memoria, 'remanescente', autoSemCredito)
}

/** Elegibilidade do VENDEDOR ao crédito de IBS/CBS na compra (§4.2), como FRAÇÃO 0..1 do IBS/CBS pago.
 *  6h (D-6h-2/D-6h-3): fração da linha → override → automático; o regime do vendedor vence as duas decisões
 *  humanas — o Simples por dentro não credita IBS/CBS nem com o "Sim" (o crédito fica no DAS, LC 214 art. 41). */
function elegibilidadeReforma(c: Componente, vendedor: ContextoVendedor, simples: ContextoSimples | undefined): Elegibilidade {
  const porDentro = vendedor.regime === 'SIMPLES' && simples?.modoReforma === 'por_dentro'
  const d = decisaoDe(c.creditoIbsCbsFrac, c.creditavelReformaOverride)
  if (d.modo === 'nada') return { elegivel: false, fracao: RATE_ZERO_C, override: true, regra: 'override humano: sem crédito na reforma (BR-104)' }
  if (d.modo === 'fracao') {
    if (porDentro) {
      return {
        elegivel: false, fracao: RATE_ZERO_C, override: true,
        regra: '§4.2 vendedor SIMPLES por dentro: sem crédito de entrada (fica no DAS, LC 214 art. 41) — o regime não permite, nem por decisão humana (D-6h-3)',
      }
    }
    if (d.origem === 'override') return { elegivel: true, fracao: d.fracao, override: true, regra: 'override humano: crédito de IBS/CBS (BR-104)' }
    return {
      elegivel: d.fracao.scaled > BigInt(0), fracao: d.fracao, override: true,
      regra: `decisão humana (categoria): credita ${pctStr(d.fracao)} do IBS/CBS pago na compra (D-6h-2)`,
    }
  }
  if (vendedor.regime === 'SIMPLES' && simples) {
    if (simples.modoReforma === 'por_dentro') {
      return { elegivel: false, fracao: RATE_ZERO_C, override: false, regra: '§4.2 vendedor SIMPLES por dentro: sem crédito de entrada (fica no DAS, LC 214 art. 41)' }
    }
    return { elegivel: true, fracao: RATE_UM_C, override: false, regra: '§4.2 vendedor SIMPLES por fora: crédito cheio, como regular' }
  }
  return { elegivel: true, fracao: RATE_UM_C, override: false, regra: `§4.2 vendedor ${vendedor.regime} (regime regular na reforma): crédito cheio` }
}

/** O crédito de IBS/CBS = o valor legal (o pago na compra) × a fração elegível — UM arredondamento; integral = ele. */
function aplicarFracao(valorLegal: Money, fracao: Rate): Money {
  return fracao.scaled === RATE_UNIT ? valorLegal : valorLegal.applyRate(fracao)
}

/**
 * 6i (D-6i-2) — o VALOR LEGAL do crédito na compra de fornecedor do Simples por dentro: o IBS e a CBS que ele recolhe
 * no DAS sobre esta receita = valor da compra × parcela de IBS/CBS da faixa dele no ano (LC 214 art. 47 §9º II; LC 123
 * art. 23 §§1º-A e 2º). UMA divisão. Sem o anexo e a RBT12 do fornecedor não há como saber: zero, com aviso — a
 * alíquota cheia baixaria o custo com um crédito que a nota dele não dá.
 * Chamador antigo (`creditoSimplesPorDentroFrac` presente): alíquota cheia × a fração digitada, como até a 6h.
 */
function creditoNoDasDoFornecedor(
  c: Componente,
  p: ParametrosReformaCusto,
  avisos: string[],
): { valor: Money; conta: string; regra: string } {
  const valorDaCompra = c.valorBruto.toDecimalString()
  if (p.creditoSimplesPorDentroFrac) {
    return {
      valor: Money.fromMinor(divRound(c.valorBruto.minor * p.aliqIbsCbs.scaled * p.creditoSimplesPorDentroFrac.scaled, RATE_UNIT * RATE_UNIT)),
      conta: `${valorDaCompra} × ${rateStr(p.aliqIbsCbs)} × ${rateStr(p.creditoSimplesPorDentroFrac)} (fração embutida, §4.2)`,
      regra: 'fração embutida (§4.2)',
    }
  }
  const regra = 'o IBS/CBS que ele recolhe no DAS (LC 214 art. 47 §9º II)'
  if (!c.fornecedorSimples) {
    // em 2026 o DAS ainda não tem IBS nem CBS: não há crédito a perder, nem o que avisar
    if (p.pisCofinsIpiSaem && !avisos.includes(AVISO_SIMPLES_SEM_DADOS)) avisos.push(AVISO_SIMPLES_SEM_DADOS)
    return { valor: Money.zero(), conta: `${valorDaCompra} × 0 (anexo e faturamento do fornecedor não informados)`, regra }
  }
  if (!p.parcelaIbsCbsNoDas) {
    throw new CustoLiquidoInvalido('SIMPLES_DO_FORNECEDOR_AUSENTE', `"${c.descricao}": a compra do Simples por dentro exige parcelaIbsCbsNoDas`)
  }
  const { anexo, rbt12 } = c.fornecedorSimples
  const parcela = p.parcelaIbsCbsNoDas(c.fornecedorSimples)
  return {
    valor: c.valorBruto.applyRate(parcela),
    conta: `${valorDaCompra} × ${rateStr(parcela)} (IBS/CBS no DAS do fornecedor: Anexo ${anexo}${anexo === 'II' ? ', pela tabela do Anexo I desde 2027' : ''}, RBT12 ${rbt12.toDecimalString()})`,
    regra,
  }
}

/** Linha com IBS/CBS na reforma (§4.2/§4.4): base econômica desonerada, IBS/CBS por fora, crédito ×
 *  elegibilidade + créditos VELHOS remanescentes do ano (A1 — só linhas com crédito potencial hoje). */
function linhaComIbsCbs(
  c: Componente,
  vendedor: ContextoVendedor,
  simples: ContextoSimples | undefined,
  eixo: Natureza,
  p: ParametrosReformaCusto,
  memoria: string[],
  avisos: string[],
  comCreditosVelhos: boolean,
  /** 6h: despesa/rateio — os créditos velhos sem decisão humana não creditam (ver creditosSistemaVelho) */
  autoSemCredito = false,
): ComponenteCusto {
  const eleg = elegibilidadeReforma(c, vendedor, simples)
  const aliq = rateStr(p.aliqIbsCbs)
  // A1: créditos velhos remanescentes só nos tipos com crédito potencial HOJE (§4.1) e enquanto o sistema
  // velho existir no ano (2026–2032); em 2033 nada remanesce e o bloco nem roda. O eixo só importa p/ os
  // velhos — a elegibilidade de IBS/CBS (§4.2) é neutra a natureza (§14.2: zero mudança na reforma).
  // 6h: despesa/rateio com decisão humana de crédito velho também (o mesmo crédito de HOJE, sobre o remanescente)
  const velhos = () => (comCreditosVelhos && !sistemaVelhoEncerrado(p)
    ? creditosVelhosRemanescentes(c, vendedor, eixo, p, memoria, autoSemCredito)
    : { creditos: [] as CreditoComponente[], override: false })

  if (c.fornecedorRegime === 'SIMPLES_POR_DENTRO') {
    // Fornecedor Simples por dentro: nada sai da base, não há IBS/CBS por fora; crédito = o que ele recolhe no DAS
    const base = c.valorBruto
    memoria.push(`fornecedor SIMPLES por dentro: nada sai da base → base econômica = valor bruto ${base.toDecimalString()} (§4.4)`)
    memoria.push(`custo bruto = ${base.toDecimalString()} (IBS/CBS embutido no DAS do fornecedor, sem destaque por fora — §4.2)`)
    if (c.reducaoIbsCbsFrac != null && c.reducaoIbsCbsFrac.scaled > BigInt(0)) {
      // 6h: a redução da emenda é a do IBS/CBS POR FORA da compra — o fornecedor do Simples por dentro não o destaca
      memoria.push(`redução ${pctStr(c.reducaoIbsCbsFrac)} da alíquota de IBS/CBS da compra não se aplica: o fornecedor do Simples por dentro não destaca IBS/CBS por fora (o crédito é ${p.creditoSimplesPorDentroFrac ? 'a fração embutida' : 'o que ele recolhe no DAS'})`)
    }
    let credito = Money.zero()
    let regraDoCredito = ''
    if (eleg.elegivel) {
      const embutido = creditoNoDasDoFornecedor(c, p, avisos)
      // 6h: a fração da decisão humana incide sobre o crédito embutido (o valor legal desta compra)
      credito = aplicarFracao(embutido.valor, eleg.fracao)
      regraDoCredito = embutido.regra
      memoria.push(
        `crédito IBSCBS = ${embutido.conta}${eleg.fracao.scaled === RATE_UNIT ? '' : ` = ${embutido.valor.toDecimalString()} × ${pctStr(eleg.fracao)}`} = ${credito.toDecimalString()} — ${eleg.regra}`,
      )
    } else {
      memoria.push(`crédito IBSCBS 0 — ${eleg.regra}`)
    }
    const creditos = montarCreditos([['IBSCBS', credito, `${eleg.regra}; fornecedor SIMPLES por dentro: ${regraDoCredito}`]])
    const velho = velhos()
    return fecharLinha(c, base, base, [...creditos, ...velho.creditos], eleg.override || velho.override, memoria, avisos)
  }

  // Fornecedor REGULAR (tributos por dentro saem da base, na medida do ano) ou SIMPLES_POR_FORA (nada a retirar)
  let tributosQueSaem = Money.zero()
  // 6f: o que dos tributos VELHOS ainda fica no preço do fornecedor no ano — fora da base do IBS/CBS dele
  // (LC 214 art. 12 §2º II e V: IPI, ICMS, ISS, PIS e COFINS não integram a base de 2026 a 2032).
  let velhosQueFicam = Money.zero()
  if (c.fornecedorRegime === 'REGULAR') {
    const icms = ou0(c.tributos.icms)
    const pis = ou0(c.tributos.pis)
    const cofins = ou0(c.tributos.cofins)
    const ipi = ou0(c.tributos.ipi)
    const icmsSt = ou0(c.tributos.icmsSt)
    // §4.3/§5.3: PIS+COFINS+IPI saem inteiros quando extintos no ano (2027+); ICMS+ST sai só a fração do ano
    // (ADCT 128) — UMA divisão nessa grandeza (applyRate da fração sobre a soma exata).
    const pisCofinsIpi = p.pisCofinsIpiSaem ? sumMoney([pis, cofins, ipi]) : Money.zero()
    const icmsMaisSt = sumMoney([icms, icmsSt])
    const icmsQueSai = icmsMaisSt.applyRate(p.fracaoIcmsQueSai) // 1 arredondamento (fração do ano)
    // 6g: o ISS do serviço tomado sai na régua do ADCT 129 (fracaoIssQueSai; ausente = 0) — UMA divisão
    const iss = ou0(c.tributos.iss)
    const issQueSai = iss.applyRate(p.fracaoIssQueSai ?? Rate.fromScaled(BigInt(0)))
    tributosQueSaem = pisCofinsIpi.add(icmsQueSai).add(issQueSai)
    // o complemento EXATO do que saiu (subtração de valores, sem novo arredondamento): o mesmo ICMS que gera
    // o crédito velho remanescente (A1) é o que fica fora da base do IBS/CBS; idem o ISS que ainda fica
    velhosQueFicam = icmsMaisSt.sub(icmsQueSai).add(iss.sub(issQueSai))
      .add(p.pisCofinsIpiSaem ? Money.zero() : sumMoney([pis, cofins, ipi]))
    memoria.push(
      `tributos que saem da base no ano (§4.3/§4.4/§5.3): PIS ${pis.toDecimalString()} + COFINS ${cofins.toDecimalString()} + IPI ${ipi.toDecimalString()} ${p.pisCofinsIpiSaem ? `saem (extintos no ano) = ${pisCofinsIpi.toDecimalString()}` : 'NÃO saem (vigentes no ano) = 0.00'}; (ICMS ${icms.toDecimalString()} + ICMS-ST ${icmsSt.toDecimalString()}) × fração que sai ${rateStr(p.fracaoIcmsQueSai)} (ADCT 128) = ${icmsQueSai.toDecimalString()}${iss.gt(Money.zero()) ? `; ISS ${iss.toDecimalString()} × fração que sai ${rateStr(p.fracaoIssQueSai ?? Rate.fromScaled(BigInt(0)))} (ADCT 129) = ${issQueSai.toDecimalString()}` : ''}; total ${tributosQueSaem.toDecimalString()}`,
    )
  } else {
    memoria.push('fornecedor SIMPLES por fora: sem tributos por dentro a retirar → base econômica = valor bruto (§4.4)')
  }
  const desoneracao = tributosQueSaem.applyRate(p.repasseFornecedorFrac) // 1 arredondamento (repasse)
  let base = c.valorBruto.sub(desoneracao)
  memoria.push(
    `base econômica = ${c.valorBruto.toDecimalString()} − ${tributosQueSaem.toDecimalString()} × repasse ${rateStr(p.repasseFornecedorFrac)} = ${base.toDecimalString()} (§4.4 DP-2)`,
  )
  if (base.lt(Money.zero())) {
    avisos.push(`"${c.descricao}": tributos que saem excedem o valor bruto — base econômica no piso 0`)
    memoria.push('base econômica < 0 → piso 0 aplicado (§4.4)')
    base = Money.zero()
  }
  // 6f: a base do IBS/CBS é a base econômica SEM os tributos velhos que ainda ficam no preço no ano (LC 214
  // art. 12 §2º V). Fornecedor SIMPLES por fora: nada destacado a tirar (velhosQueFicam = 0). Piso 0.
  let baseIbsCbs = base.sub(velhosQueFicam)
  if (baseIbsCbs.lt(Money.zero())) baseIbsCbs = Money.zero()
  if (velhosQueFicam.gt(Money.zero()) && p.aliqIbsCbs.scaled > BigInt(0)) {
    memoria.push(
      `base do IBS/CBS = ${base.toDecimalString()} − tributos velhos que ficam no preço no ano ${velhosQueFicam.toDecimalString()} (LC 214/2025, art. 12, § 2º, V) = ${baseIbsCbs.toDecimalString()}`,
    )
  }
  // 6h (D-6h-2): redução da alíquota de IBS/CBS DA COMPRA (LC 214: 30%, 60%, alíquota zero) — base × alíquota ×
  // (1 − redução), UMA divisão (escala 20). Sem redução, a conta da 6g (1 arredondamento, IBS/CBS por fora).
  const reducao = c.reducaoIbsCbsFrac
  const comReducao = reducao != null && reducao.scaled > BigInt(0)
  const ibscbsCompra = comReducao
    ? Money.fromMinor(divRound(baseIbsCbs.minor * p.aliqIbsCbs.scaled * (RATE_UNIT - reducao.scaled), RATE_UNIT * RATE_UNIT))
    : baseIbsCbs.applyRate(p.aliqIbsCbs)
  const custoBruto = base.add(ibscbsCompra)
  memoria.push(comReducao
    ? `IBS/CBS por fora = ${baseIbsCbs.toDecimalString()} × ${aliq} (alíquota do ano ${p.ano}, injetada) × (1 − redução ${pctStr(reducao)} da alíquota da compra, LC 214/2025) = ${ibscbsCompra.toDecimalString()}`
    : `IBS/CBS por fora = ${baseIbsCbs.toDecimalString()} × ${aliq} (alíquota do ano ${p.ano}, injetada) = ${ibscbsCompra.toDecimalString()}`)
  memoria.push(`custo bruto = base ${base.toDecimalString()} + IBS/CBS ${ibscbsCompra.toDecimalString()} = ${custoBruto.toDecimalString()}`)
  // crédito = o IBS/CBS pago na compra × a fração elegível (1 = cheio; a da categoria; 0 = nada)
  const credito = eleg.elegivel ? aplicarFracao(ibscbsCompra, eleg.fracao) : Money.zero()
  memoria.push(eleg.elegivel && eleg.fracao.scaled !== RATE_UNIT
    ? `crédito IBSCBS ${ibscbsCompra.toDecimalString()} × ${pctStr(eleg.fracao)} = ${credito.toDecimalString()} — ${eleg.regra}`
    : `crédito IBSCBS ${credito.toDecimalString()} — ${eleg.regra}`)
  const creditos = montarCreditos([['IBSCBS', credito, eleg.regra]])
  const velho = velhos()
  return fecharLinha(c, custoBruto, base, [...creditos, ...velho.creditos], eleg.override || velho.override, memoria, avisos)
}

function linhaReforma(
  c: Componente,
  vendedor: ContextoVendedor,
  simples: ContextoSimples | undefined,
  eixo: Natureza,
  p: ParametrosReformaCusto,
  avisos: string[],
): ComponenteCusto {
  if (c.tipo === 'tributo_nao_reformado') return linhaNaoReformado(c)

  const memoria = [`valor bruto ${c.valorBruto.toDecimalString()} (compra de hoje)`]
  const overrideIgnorado = c.creditavelReformaOverride === true || c.creditoIbsCbsFrac != null
    ? ' — override de crédito ignorado'
    : ''

  switch (c.tipo) {
    case 'mao_de_obra':
      memoria.push(`BR-101 mão de obra: sem crédito, sem IBS/CBS (folha não é operação — LC 214)${overrideIgnorado}`)
      return linhaIntegral(c, c.valorBruto, memoria)
    case 'rateio_indireto':
    case 'despesa_direta': {
      // 6h (D-6h-3): a decisão humana de crédito de IBS/CBS (fração > 0 ou "Sim") faz a linha carregar IBS/CBS
      // por fora, como a despesa marcada "com IBS/CBS"; a de crédito VELHO (fração de ICMS ou PIS/COFINS, ou
      // "Sim" de hoje) traz os créditos velhos remanescentes do ano — o mesmo crédito de HOJE, e 2026 ≡ HOJE
      const comIbs = (c.tipo === 'despesa_direta' && c.comIbsCbs) || decisaoCreditaIbsCbs(c)
      const comVelhos = temDecisaoVelha(c)
      if (!comIbs && !comVelhos) {
        memoria.push(c.tipo === 'rateio_indireto'
          ? 'rateio indireto: integral, sem IBS/CBS destacado (§4.2)'
          : 'despesa direta sem IBS/CBS destacado: integral, sem crédito (§4.2)')
        return linhaIntegral(c, c.valorBruto, memoria)
      }
      if (!comIbs) {
        memoria.push(`${c.tipo === 'rateio_indireto' ? 'rateio indireto' : 'despesa direta'} sem IBS/CBS destacado: integral; créditos velhos pela decisão humana (D-6h-3)`)
        const velho = sistemaVelhoEncerrado(p)
          ? { creditos: [] as CreditoComponente[], override: false }
          : creditosVelhosRemanescentes(c, vendedor, eixo, p, memoria, true)
        return fecharLinha(c, c.valorBruto, undefined, velho.creditos, velho.override, memoria, avisos)
      }
      memoria.push(c.tipo === 'despesa_direta' && c.comIbsCbs
        ? 'despesa direta COM IBS/CBS destacado: creditável na reforma (§4.2)'
        : `${c.tipo === 'rateio_indireto' ? 'rateio indireto' : 'despesa direta'} com decisão humana de crédito de IBS/CBS: tratada com IBS/CBS destacado (D-6h-3)`)
      // créditos velhos só com decisão humana: despesa/rateio não credita HOJE pela matriz (§4.1)
      return linhaComIbsCbs(c, vendedor, simples, eixo, p, memoria, avisos, comVelhos, true)
    }
    default:
      // mercadoria_revenda | insumo | servico_tomado (TIPOS_COM_CREDITO_POTENCIAL) — com créditos velhos (A1)
      return linhaComIbsCbs(c, vendedor, simples, eixo, p, memoria, avisos, true)
  }
}

function validarParametrosReforma(p: ParametrosReformaCusto): void {
  if (p.aliqIbsCbs.scaled < BigInt(0)) {
    throw new CustoLiquidoInvalido('ALIQUOTA_INVALIDA', `aliqIbsCbs ${rateStr(p.aliqIbsCbs)} < 0`)
  }
  if (!ehFracao(p.repasseFornecedorFrac)) {
    throw new CustoLiquidoInvalido('FRACAO_INVALIDA', `repasseFornecedorFrac ${rateStr(p.repasseFornecedorFrac)} fora de 0..1`)
  }
  if (p.creditoSimplesPorDentroFrac && !ehFracao(p.creditoSimplesPorDentroFrac)) {
    throw new CustoLiquidoInvalido('FRACAO_INVALIDA', `creditoSimplesPorDentroFrac ${rateStr(p.creditoSimplesPorDentroFrac)} fora de 0..1`)
  }
  if (!ehFracao(p.fracaoIcmsQueSai)) {
    throw new CustoLiquidoInvalido('FRACAO_INVALIDA', `fracaoIcmsQueSai ${rateStr(p.fracaoIcmsQueSai)} fora de 0..1`)
  }
  if (p.fracaoIssQueSai && !ehFracao(p.fracaoIssQueSai)) {
    throw new CustoLiquidoInvalido('FRACAO_INVALIDA', `fracaoIssQueSai ${rateStr(p.fracaoIssQueSai)} fora de 0..1`)
  }
}

/**
 * Custo líquido do vendedor na REFORMA (§4.2–§4.5; industrial §13.2; prestador §14.2), ano `p.ano`, com a
 * alíquota IBS/CBS combinada INJETADA.
 * `vendedor.regime='SIMPLES'` sem `simples` → CustoLiquidoInvalido('SIMPLES_SEM_CONTEXTO').
 * `vendedor.naturezas` fora das puras (revenda/fabricacao/servico) → CustoLiquidoInvalido('NATUREZA_NAO_SUPORTADA') (AC-206).
 */
export function custoLiquidoReforma(
  componentes: Componente[],
  vendedor: ContextoVendedor,
  p: ParametrosReformaCusto,
): ResultadoCustoLiquido {
  const eixo = resolverEixo(vendedor) // S2 §13.2 / S3 §14.2 / AC-206 — eixo tri-estado (ausente = comércio 1a)
  const simples = contextoSimplesDe(vendedor)
  validarParametrosReforma(p)
  validarComponentes(componentes)
  const avisos: string[] = []

  if (p.repasseFornecedorFrac.scaled !== RATE_UNIT) {
    avisos.push(`repasse do fornecedor ${rateStr(p.repasseFornecedorFrac)} ≠ 1 (DP-2): a desoneração da compra é parcial`)
  }
  if (simples?.modoReforma === 'por_dentro' && componentes.some(temIbsCbsNaReforma)) {
    avisos.push('vendedor SIMPLES por dentro: sem crédito de entrada na reforma (crédito fica no DAS — LC 214 art. 41)')
  }

  const linhas = componentes.map((c) => linhaReforma(c, vendedor, simples, eixo, p, avisos))
  const cabecalho: PassoMemoria[] = [
    { rotulo: 'Ano', valor: String(p.ano) },
    { rotulo: 'Regime do vendedor', valor: simples ? `SIMPLES ${simples.modoReforma}` : `${vendedor.regime} (regular na reforma)` },
    { rotulo: 'Alíquota IBS/CBS (injetada)', valor: rateStr(p.aliqIbsCbs) },
    { rotulo: 'Repasse do fornecedor (DP-2)', valor: rateStr(p.repasseFornecedorFrac) },
    ...(p.creditoSimplesPorDentroFrac
      ? [{ rotulo: 'Fração creditável — fornecedor Simples por dentro', valor: rateStr(p.creditoSimplesPorDentroFrac) }]
      : []),
    { rotulo: 'Fração do ICMS que sai no ano (ADCT 128)', valor: rateStr(p.fracaoIcmsQueSai) },
    { rotulo: 'PIS/COFINS/IPI saem no ano (§5.3)', valor: p.pisCofinsIpiSaem ? 'sim' : 'não' },
  ]
  // A1: enquanto o sistema velho existe no ano, os créditos velhos remanescentes aparecem por tributo;
  // em 2033 nada remanesce e o resultado mantém só a chave IBSCBS (idêntico ao de antes desta regra).
  // S2 §13.2: o industrial soma a chave IPI enquanto o sistema velho existe (0 de 2027 — corte seco);
  // o comércio segue sem a chave, idêntico à 1a (regressão). S3 §14.2: o prestador nunca credita ICMS/IPI
  // → serviço semeia só IBSCBS+PIS+COFINS (ICMS só entraria, dinâmico, por override BR-104).
  const chaves = sistemaVelhoEncerrado(p)
    ? ['IBSCBS']
    : eixo === 'fabricacao'
      ? ['IBSCBS', 'ICMS', 'PIS', 'COFINS', 'IPI']
      : eixo === 'servico'
        ? ['IBSCBS', 'PIS', 'COFINS']
        : ['IBSCBS', 'ICMS', 'PIS', 'COFINS']
  return fecharResultado('reforma', p.ano, linhas, chaves, cabecalho, avisos)
}
