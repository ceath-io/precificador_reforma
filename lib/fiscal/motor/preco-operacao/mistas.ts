// DECOMPOSITOR + SOMADOR das OPERAÇÕES MISTAS (spec v2 §15; fatia 4a — AC-401..AC-410).
// PURO e determinístico: sem Supabase/fetch/Date/float. Dinheiro em Money (centavos bigint, half-up) e frações
// em Rate (escala 10) — ADR-PT-006. Nenhuma alíquota de produção aqui: tudo vem do caso/parcela/catálogo.
//
// A TESE (§15.0) — uma operação mista NÃO é um caso "de natureza mista": são N operações PURAS vendidas na
// mesma nota. O motor profundo não muda (formarPreco, custo-liquido.ts, precificar.ts e as 3 famílias de
// catálogo ficam como estão): esta camada acrescenta um DECOMPOSITOR antes (cada parcela vira um
// `CasoPrecificacao` de natureza pura) e um SOMADOR depois (consolida por grandeza). Por isso `resolverEixo`
// continua rejeitando natureza mista: deixa de ser o limite do produto e passa a ser a GUARDA que prova que a
// decomposição aconteceu — natureza mista chegando ao custo-liquido é bug, não caso de uso.
//
// A DEFINIÇÃO DO DONO DO PRODUTO (Mauro, 09-set) sela o modelo: "são itens separados lançados no orçamento, na
// proposta e na execução... dentro das compras acontece o mesmo processo, existe a definição do que será
// adquirido para cada atividade". Logo a repartição da RECEITA é DADO, em R$, item a item — nunca percentual,
// nunca derivada do custo — e `Componente.naturezaDestino` é dado de NEGÓCIO, não marcação fiscal da tela.
//
// AUSÊNCIA ≠ ZERO (convenção da casa, e o contrato desta camada com a tela/RPC): alíquota, lucro-alvo e anexo
// AUSENTES na parcela HERDAM os do caso; `0` explícito é ISENÇÃO e não herda nada. Só o PREÇO não herda — o
// `preco_hoje` do caso é DERIVADO (Σ das parcelas, §15.3), então herdá-lo multiplicaria o total pelo nº de itens.
//
// Custos COMUNS (§15.4): apropriação DIRETA sempre que possível (Lei 10.833 art. 3º §8º I); na impossibilidade,
// proporcional à RECEITA BRUTA de cada item (§8º II). Quando não há preço por item (keep_margin_percent) o
// custo direto entra como PROXY da receita — aproximação DECLARADA (aviso + memória), nunca silenciosa. Os
// tributos destacados da linha (icms, icmsSt, pis, cofins, ipi) viajam com os MESMOS pesos: o crédito segue o
// custo (insumo partido mercadoria/serviço credita ICMS só na fatia de mercadoria — LC 87 art. 20 §3º/art. 21).
//
// Consolidação (G04): UMA divisão por grandeza, arredondamento POR COMPONENTE, somas NUNCA re-arredondam.
// Ruído de ±R$ 0,01 entre "Σ das parcelas" e uma rodada única é CORRETO e já é convenção do repo (IBS+CBS em
// duas linhas, Cenário B) — o consolidado é a Σ das parcelas, jamais um recálculo do agregado.

import { Money, Rate, RATE_SCALE, divRound, sumMoney } from '../money'
import type { ComponenteTributo, EstrategiaPreco, PassoMemoria } from '../preco-engine'
import {
  ehColunaErro,
  type CasoPrecificacao,
  type ColunaAno,
  type ColunaPreco,
  type ColunaResultado,
  type Componente,
  type Objetivo,
  type Parcela,
  type ResultadoColunas,
  type ResultadoComprador,
  type ResultadoCustoLiquido,
  type ResultadoParcela,
  type TributosDestacados,
} from './tipos'

const RATE_UNIT = BigInt(10) ** RATE_SCALE // 1,0 em escala 10
const RATE_ZERO = Rate.fromScaled(BigInt(0))

/** Chaves de tributo destacado que acompanham o rateio do valor da linha — o crédito segue o custo (§15.4). */
const CHAVES_DESTACADOS: ReadonlyArray<keyof TributosDestacados> = ['icms', 'icmsSt', 'pis', 'cofins', 'ipi', 'iss']

export class MistaInvalida extends Error {
  constructor(public readonly code: string, msg: string) {
    super(`${code}: ${msg}`)
    this.name = 'MistaInvalida'
  }
}

// ─── Helpers de texto ─────────────────────────────────────────────────────────────────────────────

/** Rate → fração em texto (até 10 casas, sem zeros à direita) — p/ a lista de auditoria (NFR-002). */
function rateStr(r: Rate): string {
  const neg = r.scaled < BigInt(0)
  const a = neg ? -r.scaled : r.scaled
  const int = a / RATE_UNIT
  const frac = (a % RATE_UNIT).toString().padStart(Number(RATE_SCALE), '0').replace(/0+$/, '')
  return `${neg ? '-' : ''}${int}${frac ? '.' + frac : ''}`
}

/** Rótulo curto e estável de um item do orçamento, usado na memória consolidada e nos motivos de erro. */
function rotuloParcela(p: { ordem: number; natureza: string; descricao: string }): string {
  return `item ${p.ordem} (${p.natureza}) ${p.descricao}`.trimEnd()
}

/** União preservando a ordem de aparição, sem duplicatas (mesmo critério dos avisos de caso em colunas.ts). */
function uniao(listas: string[][]): string[] {
  const saida: string[] = []
  for (const lista of listas) {
    for (const a of lista) if (!saida.includes(a)) saida.push(a)
  }
  return saida
}

// ─── Rateio por MAIOR RESTO (§15.4) ───────────────────────────────────────────────────────────────

/**
 * Reparte `valor` entre `pesos` de modo que **Σ das partes = valor EXATO** (sem drift, G02/G04): quota inteira
 * = valor × peso ÷ Σpesos e a sobra (no máximo n−1 centavos) vai aos MAIORES RESTOS; empate resolve pelo MENOR
 * índice — determinístico, o mesmo resultado em toda rodada e em todo ambiente.
 * Pesos todos zero ⇒ distribuição IGUAL pela mesma regra (nunca "some" custo por falta de critério).
 * Valor negativo é repartido pelo módulo e devolvido com o sinal (nenhuma parte muda de sinal).
 */
export function ratearMoney(valor: Money, pesos: bigint[]): Money[] {
  if (pesos.length === 0) return []
  if (pesos.some((p) => p < BigInt(0))) {
    throw new MistaInvalida('PESO_NEGATIVO', `rateio exige pesos >= 0; recebido [${pesos.join(', ')}]`)
  }
  const negativo = valor.minor < BigInt(0)
  const total = negativo ? -valor.minor : valor.minor
  const somaBruta = pesos.reduce((a, b) => a + b, BigInt(0))
  // Σpesos = 0: nenhum critério informado ⇒ partes iguais (o valor NUNCA evapora nem vira 0 em silêncio).
  const efetivos = somaBruta === BigInt(0) ? pesos.map(() => BigInt(1)) : pesos
  const soma = somaBruta === BigInt(0) ? BigInt(pesos.length) : somaBruta

  const quotas = efetivos.map((p) => (total * p) / soma)
  const restos = efetivos.map((p, i) => total * p - quotas[i] * soma)
  let sobra = total - quotas.reduce((a, b) => a + b, BigInt(0))
  const ordem = restos
    .map((resto, i) => ({ resto, i }))
    .sort((a, b) => (a.resto === b.resto ? a.i - b.i : a.resto > b.resto ? -1 : 1))
  for (const { i } of ordem) {
    if (sobra <= BigInt(0)) break
    quotas[i] += BigInt(1)
    sobra -= BigInt(1)
  }
  return quotas.map((q) => Money.fromMinor(negativo ? -q : q))
}

// ─── Decompositor ─────────────────────────────────────────────────────────────────────────────────

/**
 * O caso traz ITENS DE ORÇAMENTO? É a ÚNICA pergunta que decide decompor (§15.3). Deliberadamente NÃO conta
 * naturezas distintas: "duas mercadorias com NCM/ST diferentes são duas parcelas, cada uma com a sua
 * alíquota" é o cenário que a própria §15.3 nomeia como corrigido, e contar naturezas o descartava em
 * SILÊNCIO — as alíquotas e os preços por item sumiam e tudo era precificado pela alíquota única do caso.
 * Um item só = caso puro com o item EXPLÍCITO (mesmo resultado, com `porParcela` de uma linha).
 * Sem `parcelas` (ou vazio) = caminho puro 1a/2a/3a, byte a byte.
 */
export function temItensDeOrcamento(caso: CasoPrecificacao): boolean {
  return (caso.parcelas?.length ?? 0) > 0
}

/**
 * MISTO DE FATO = os itens cobrem 2+ naturezas DISTINTAS. NÃO governa a decomposição (isso é
 * `temItensDeOrcamento`): governa só o que é próprio da MISTURA — os avisos de operação mista (RBT12 única,
 * §15.6; retenções na fonte, §15.9), que numa nota de duas mercadorias seriam ruído.
 */
export function ehMistoDeFato(caso: CasoPrecificacao): boolean {
  return new Set((caso.parcelas ?? []).map((p) => p.natureza)).size >= 2
}

/**
 * @deprecated nome da 4a antes da correção do contrato. Semântica PRESERVADA (= `ehMistoDeFato`), mas hoje
 * quem decide decompor é `temItensDeOrcamento` — alias mantido só para importadores externos.
 */
export const ehCasoMisto = ehMistoDeFato

/**
 * §15.2 — `enquadramento_misto` é obrigatório SÓ quando serviço se mistura a mercadoria: é aí que existem
 * duas bases possíveis (ICMS × ISS) e a licitude de separá-las depende da ressalva da LC 116. Itens
 * {revenda, fabricacao} são duas bases de ICMS — repartir por item é o normal, não há o que enquadrar.
 * Mesmo critério da zod, da RPC e da tela: o motor era o único a exigir em QUALQUER misto, e por isso um
 * caso {revenda, fabricacao} salvava e nunca calculava.
 */
export function exigeEnquadramentoMisto(caso: CasoPrecificacao): boolean {
  const naturezas = new Set((caso.parcelas ?? []).map((p) => p.natureza))
  return naturezas.has('servico') && (naturezas.has('revenda') || naturezas.has('fabricacao'))
}

/** As parcelas na ordem do orçamento — `ordem` é a identidade do item (§15.3), e ela governa todo o rateio. */
export function parcelasOrdenadas(caso: CasoPrecificacao): Parcela[] {
  const parcelas = [...(caso.parcelas ?? [])].sort((a, b) => a.ordem - b.ordem)
  const ordens = new Set(parcelas.map((p) => p.ordem))
  if (ordens.size !== parcelas.length) {
    throw new MistaInvalida('PARCELA_INVALIDA', 'as parcelas do caso têm `ordem` repetida — a ordem é a identidade do item (§15.3)')
  }
  return parcelas
}

/**
 * Normaliza uma parcela num `CasoPrecificacao` de natureza PURA. Com isso `ehServico`, `prevalenteDeSaida`,
 * `dasDoAno`, `sublimiteDoEixo`, `filtrarOutsideInputZero` e a escolha da família do
 * catálogo funcionam sem uma linha nova (§15.4).
 *
 * AUSÊNCIA ≠ ZERO: alíquota em branco na parcela HERDA a do caso; `0` explícito é ISENÇÃO e não herda.
 * Herdar NÃO ressuscita o bug §15.10 (ICMS na instalação / ISS na máquina): quem decide se uma alíquota entra
 * no divisor é a FAMÍLIA do catálogo da natureza da parcela — o set COMERCIO não tem linha ISS e o SERVICO não
 * tem linha ICMS, então a alíquota herdada da outra ponta é simplesmente ignorada na formação do preço.
 * O PREÇO é a exceção: não herda, porque `preco_hoje` do caso é DERIVADO (Σ das parcelas, §15.3) — herdá-lo
 * daria a cada item o total da nota.
 * O contexto do Simples segue do CASO (a RBT12 é ÚNICA da empresa, LC 123 art. 18 §1º-A); só o ANEXO é da
 * parcela (segregação por atividade, art. 18 §4º).
 */
export function casoDaParcela(caso: CasoPrecificacao, parcela: Parcela): CasoPrecificacao {
  const simples = caso.vendedor.simples
  return {
    ...caso,
    naturezas: [parcela.natureza],
    vendedor: {
      ...caso.vendedor,
      naturezas: [parcela.natureza],
      simples: simples && parcela.simplesAnexo ? { ...simples, anexo: parcela.simplesAnexo } : simples,
    },
    objetivo: caso.objetivo,
    // keep_price: o preço é o do ITEM da proposta (6i — keep_invoice_total: o total do item, com os tributos por
    // fora dentro). Sem herança — o do caso é a Σ destes (§15.3).
    precoHoje: parcela.precoHoje,
    // keep_unit_profit: o lucro-alvo é dado do orçamento item a item, simétrico ao preço. Em branco, herda o
    // do caso para o item não estourar em OBJETIVO_SEM_PARAMETRO — mas ninguém deve chegar aqui sem o alvo
    // próprio: a zod (issue no ITEM) e a RPC (PARCELA_SEM_LUCRO, molde do PARCELA_SEM_PRECO) exigem o valor
    // POR ITEM. Sem essas duas guardas, este fallback fazia CADA item perseguir o lucro TOTAL da nota — com
    // o caso já gravando a Σ dos itens, o preço saía ~N× inflado, sem erro e sem aviso em lugar nenhum.
    lucroAlvo: parcela.lucroAlvo ?? caso.lucroAlvo,
    icmsSaida: parcela.icmsSaida ?? caso.icmsSaida,
    issSaida: parcela.issSaida ?? caso.issSaida,
    ipiSaida: parcela.ipiSaida ?? caso.ipiSaida,
    isRate: parcela.isRate ?? caso.isRate,
    // 6h (D-6h-1): o regime da VENDA é do item (duas mercadorias, uma em ST e outra normal, são dois itens) e os
    // seus parâmetros também; em branco no item, herda o do caso — campo a campo, como as alíquotas acima. No item
    // de serviço, um regime herdado diferente de 'normal' é tratado como normal, com o aviso do eixo.
    regimeDaSaida: parcela.regimeDaSaida ?? caso.regimeDaSaida,
    mvaSt: parcela.mvaSt ?? caso.mvaSt,
    icmsInternoDestino: parcela.icmsInternoDestino ?? caso.icmsInternoDestino,
    pisMonofasico: parcela.pisMonofasico ?? caso.pisMonofasico,
    cofinsMonofasico: parcela.cofinsMonofasico ?? caso.cofinsMonofasico,
    // A parcela é um caso PURO: não recursa (e `resolverEixo` a aceita — a guarda prova a decomposição).
    parcelas: undefined,
    enquadramentoMisto: undefined,
  }
}

/**
 * As parcelas ALCANÇADAS por uma linha de custo. Cardinalidade 1 em `naturezaDestino` = apropriação direta
 * (Lei 10.833 art. 3º §8º I); ≥2 = custo comum; ausente/vazia = comum a TODAS (default seguro: nunca atribui
 * custo silenciosamente a um item só).
 *
 * O alcance é medido em PARCELAS, não em naturezas: duas mercadorias com NCM diferente são dois itens, e um
 * `naturezaDestino: ['revenda']` alcança os dois — entrar "inteiro" em cada um DOBRARIA o custo. Um alvo com
 * uma parcela é direto; com duas ou mais, rateia entre elas.
 */
function parcelasAlvo(c: Componente, todas: Parcela[]): Parcela[] {
  const destino = c.naturezaDestino
  if (!destino || destino.length === 0) return todas
  const alvo = todas.filter((p) => destino.includes(p.natureza))
  if (alvo.length === 0) {
    throw new MistaInvalida(
      'NATUREZA_SEM_PARCELA',
      `"${c.descricao}": natureza_destino [${destino.join(', ')}] não corresponde a nenhum item do orçamento — o custo ficaria sem dono`,
    )
  }
  return alvo
}

/** Σ do valor das linhas apropriadas DIRETAMENTE a esta parcela (alvo unitário) — proxy da receita quando não
 *  há preço por item. `tributo_nao_reformado` tem valorBruto 0 e não interfere. */
function custoDiretoDa(componentes: Componente[], parcela: Parcela, todas: Parcela[]): Money {
  return sumMoney(
    componentes
      .filter((c) => {
        const alvo = parcelasAlvo(c, todas)
        return alvo.length === 1 && alvo[0].ordem === parcela.ordem
      })
      .map((c) => c.valorBruto),
  )
}

export interface CriterioRateio {
  /** alinhado a `parcelas` (mesma ordem) */
  pesos: bigint[]
  /** texto do critério p/ a memória/auditoria — cita o inciso aplicado */
  criterio: string
  /** true = proxy declarado (não há receita informada por item) */
  aproximado: boolean
}

/**
 * Pesos do rateio dos custos COMUNS (§15.4). Preferência absoluta pela RECEITA BRUTA informada item a item
 * (Lei 10.833 art. 3º §8º II) — é o dado que o Mauro disse existir de verdade no orçamento. Só quando NENHUM
 * preço foi informado (objetivo keep_margin_percent) caímos no custo direto como PROXY da receita, e isso vira
 * aproximação DECLARADA: repartir a receita pelo custo é justamente o que a definição do produto proíbe, então
 * o usuário tem de ver que foi o que sobrou de critério.
 */
export function pesosDeRateio(componentes: Componente[], parcelas: Parcela[], objetivo?: Objetivo): CriterioRateio {
  const precos = parcelas.map((p) => p.precoHoje)
  const temReceita = parcelas.length > 0 && precos.every((v): v is Money => v !== undefined)
  if (temReceita && precos.some((v) => (v as Money).minor > BigInt(0))) {
    return {
      pesos: precos.map((v) => (v as Money).minor),
      // 6i: no total fixo o valor do item traz os tributos por fora dentro — é a receita que há, dita como é
      criterio: objetivo === 'keep_invoice_total'
        ? 'total da nota informado por item, no lugar da receita bruta (Lei 10.833 art. 3º §8º II)'
        : 'receita bruta informada por item (Lei 10.833 art. 3º §8º II)',
      aproximado: false,
    }
  }
  const diretos = parcelas.map((p) => custoDiretoDa(componentes, p, parcelas).minor)
  // 6h (CALC-6): item SEM custo direto ao lado de item com custo direto — o proxy daria 0% de todo custo comum
  // ao item, e em margem-alvo o caso inteiro caía com INVALID_COST (custo 0). O custo direto não serve de proxy
  // da receita de quem não tem custo direto: os custos comuns vão em PARTES IGUAIS entre os itens, e a memória
  // e o aviso dizem qual item motivou. Todos sem custo direto já davam partes iguais (ratearMoney, Σpesos = 0).
  const semDireto = parcelas.filter((_, i) => diretos[i] === BigInt(0))
  if (semDireto.length > 0 && semDireto.length < parcelas.length) {
    return {
      pesos: parcelas.map(() => BigInt(1)),
      criterio: `partes iguais entre os itens — ${semDireto.map(rotuloParcela).join(', ')} sem custo direto, e o custo direto não serve de proxy da receita (não há preço por item)`,
      aproximado: true,
    }
  }
  return {
    pesos: diretos,
    criterio: 'custo direto de cada item como PROXY da receita — aproximação declarada (não há preço por item)',
    aproximado: true,
  }
}

/** Sub-linha VIRTUAL de um custo comum: a fatia do valor e a fatia de CADA tributo destacado, pelos MESMOS
 *  pesos. Chave ausente continua ausente (ausente = não informado ≠ zero — o rateio não inventa destaque). */
function subLinhaVirtual(c: Componente, parcela: Parcela, pesosAlvo: bigint[], idx: number): Componente {
  const tributos: TributosDestacados = {}
  for (const chave of CHAVES_DESTACADOS) {
    const v = c.tributos[chave]
    if (v === undefined) continue
    tributos[chave] = ratearMoney(v, pesosAlvo)[idx]
  }
  return {
    ...c,
    id: c.id === undefined ? undefined : `${c.id}#${parcela.ordem}`,
    descricao: `${c.descricao} — item ${parcela.ordem} (${parcela.natureza})`,
    valorBruto: ratearMoney(c.valorBruto, pesosAlvo)[idx],
    tributos,
    // a fatia passa a ser DIRETA do item: a matriz de crédito roda sob o eixo dessa parcela
    naturezaDestino: [parcela.natureza],
  }
}

/**
 * Os componentes que entram no caso puro DESTA parcela: os diretos inteiros e as fatias virtuais dos comuns.
 * `tributo_nao_reformado` NUNCA é rateado — é uma ALÍQUOTA sobre o preço (BR-103), não um valor a repartir;
 * fatiá-la mudaria o percentual. Vai INTEIRA para cada item que alcança, e é assim que o IRPJ/CSLL presumido
 * por atividade (8% mercadoria × 32% serviço, Lei 9.249 art. 15 §2º) sai de graça: duas linhas com
 * `naturezaDestino` diferente, cada uma entrando no divisor da sua parcela (§15.4).
 */
export function componentesDaParcela(componentes: Componente[], parcela: Parcela, todasAsParcelas: Parcela[]): Componente[] {
  const { pesos } = pesosDeRateio(componentes, todasAsParcelas)
  const saida: Componente[] = []
  for (const c of componentes) {
    const alvo = parcelasAlvo(c, todasAsParcelas)
    const idx = alvo.findIndex((p) => p.ordem === parcela.ordem)
    if (idx < 0) continue
    if (c.tipo === 'tributo_nao_reformado' || alvo.length === 1) {
      saida.push(c)
      continue
    }
    const pesosAlvo = alvo.map((p) => pesos[todasAsParcelas.findIndex((x) => x.ordem === p.ordem)])
    saida.push(subLinhaVirtual(c, parcela, pesosAlvo, idx))
  }
  return saida
}

// ─── Somador ──────────────────────────────────────────────────────────────────────────────────────

/** Fração lucro ÷ base como Rate (UMA divisão, mesmo critério de `margemDe` em precificar.ts). Base 0 só é
 *  alcançável se nenhuma parcela tivesse preço — impossível aqui (o motor recusa preço ≤ 0). */
function fracaoDe(valor: Money, base: Money): Rate {
  if (base.minor <= BigInt(0)) return RATE_ZERO
  return Rate.fromScaled(divRound(valor.minor * RATE_UNIT, base.minor))
}

/**
 * Mescla os componentes tributários das parcelas POR CÓDIGO: base e valor somam (nunca re-arredondam, G04).
 * A alíquota consolidada é a das parcelas quando todas coincidem — verbatim, sem re-derivar. Quando divergem
 * (duas mercadorias com NCM diferente), vira a EFETIVA do agregado, Σ valor ÷ Σ base numa única divisão: é a
 * média ponderada real, não uma escolha arbitrária. `ruleVersion` lista as versões distintas, porque num caso
 * misto o mesmo código pode vir de duas famílias do catálogo — a auditoria (NFR-002) precisa ver as duas.
 */
function mesclarTributos(listas: ComponenteTributo[][]): ComponenteTributo[] {
  const acc = new Map<string, { base: Money; valor: Money; aliquotas: Rate[]; ruleVersions: string[]; modelo: ComponenteTributo }>()
  for (const lista of listas) {
    for (const t of lista) {
      const atual = acc.get(t.codigo)
      if (!atual) {
        acc.set(t.codigo, { base: t.base, valor: t.valor, aliquotas: [t.aliquota], ruleVersions: [t.ruleVersion], modelo: t })
        continue
      }
      atual.base = atual.base.add(t.base)
      atual.valor = atual.valor.add(t.valor)
      atual.aliquotas.push(t.aliquota)
      if (!atual.ruleVersions.includes(t.ruleVersion)) atual.ruleVersions.push(t.ruleVersion)
    }
  }
  return [...acc.entries()].map(([codigo, a]) => {
    const iguais = a.aliquotas.every((r) => r.scaled === a.aliquotas[0].scaled)
    return {
      codigo,
      base: a.base,
      aliquota: iguais ? a.aliquotas[0] : fracaoDe(a.valor, a.base),
      valor: a.valor,
      modo: a.modelo.modo,
      recuperabilidade: a.modelo.recuperabilidade,
      ruleVersion: a.ruleVersions.length === 1 ? a.ruleVersions[0] : a.ruleVersions.join(' | '),
    }
  })
}

function somarCusto(colunas: ResultadoCustoLiquido[], parcelas: ResultadoParcela[]): ResultadoCustoLiquido {
  const custoBruto = sumMoney(colunas.map((c) => c.custoBruto))
  const creditosTotal = sumMoney(colunas.map((c) => c.creditosTotal))
  const custoLiquido = sumMoney(colunas.map((c) => c.custoLiquido))
  const creditosPorTributo: Record<string, Money> = {}
  for (const c of colunas) {
    for (const [tributo, valor] of Object.entries(c.creditosPorTributo)) {
      creditosPorTributo[tributo] = (creditosPorTributo[tributo] ?? Money.zero()).add(valor)
    }
  }
  const memoria: PassoMemoria[] = [
    ...colunas.flatMap((c, i) => [
      { rotulo: `Custo bruto · ${rotuloParcela(parcelas[i])}`, valor: c.custoBruto.toDecimalString() },
      { rotulo: `Créditos · ${rotuloParcela(parcelas[i])}`, valor: c.creditosTotal.toDecimalString() },
      { rotulo: `Custo líquido · ${rotuloParcela(parcelas[i])}`, valor: c.custoLiquido.toDecimalString() },
    ]),
    { rotulo: 'Custo bruto', valor: custoBruto.toDecimalString() },
    ...Object.entries(creditosPorTributo).map(([tributo, valor]) => ({
      rotulo: `Créditos ${tributo}`,
      valor: valor.toDecimalString(),
    })),
    { rotulo: 'Créditos (total)', valor: creditosTotal.toDecimalString() },
    { rotulo: 'Custo líquido', valor: custoLiquido.toDecimalString() },
  ]
  return {
    lado: colunas[0].lado,
    ano: colunas[0].ano,
    custoBruto,
    creditosTotal,
    creditosPorTributo,
    custoLiquido,
    componentes: colunas.flatMap((c) => c.componentes),
    memoria,
    avisos: uniao(colunas.map((c) => c.avisos)),
  }
}

function somarPreco(colunas: ColunaPreco[], parcelas: ResultadoParcela[]): ColunaPreco {
  const precoEconomico = sumMoney(colunas.map((c) => c.precoEconomico))
  const totalNota = sumMoney(colunas.map((c) => c.totalNota))
  const lucroUnitario = sumMoney(colunas.map((c) => c.lucroUnitario))
  // A estratégia do consolidado é informativa (a verdade por item está em `porParcela`): quando as famílias
  // divergem no ano — velho INCLUDED num item, IVA por fora no outro — a nota como um todo É de transição.
  const estrategias = colunas.map((c) => c.estrategia)
  const estrategia: EstrategiaPreco = estrategias.every((e) => e === estrategias[0]) ? estrategias[0] : 'TRANSICAO_MISTA'
  const memoria: PassoMemoria[] = [
    { rotulo: 'Consolidado misto (Σ das parcelas, sem re-arredondar — G04)', valor: parcelas.map((p) => rotuloParcela(p)).join(' · ') },
    ...colunas.map((c, i) => ({
      rotulo: `Preço econômico · ${rotuloParcela(parcelas[i])}`,
      valor: c.precoEconomico.toDecimalString(),
    })),
    ...colunas.map((c, i) => ({ rotulo: `Lucro · ${rotuloParcela(parcelas[i])}`, valor: c.lucroUnitario.toDecimalString() })),
    { rotulo: 'Preço econômico (Σ dos itens)', valor: precoEconomico.toDecimalString() },
    { rotulo: 'Total da nota (Σ dos itens)', valor: totalNota.toDecimalString() },
    { rotulo: 'Lucro (Σ dos itens)', valor: lucroUnitario.toDecimalString() },
    { rotulo: 'Margem s/ preço econômico (BR-105)', valor: rateStr(fracaoDe(lucroUnitario, precoEconomico)) },
  ]
  return {
    estrategia,
    precoEconomico,
    tributosNoPreco: mesclarTributos(colunas.map((c) => c.tributosNoPreco)),
    tributosPorFora: mesclarTributos(colunas.map((c) => c.tributosPorFora)),
    totalTributosNoPreco: sumMoney(colunas.map((c) => c.totalTributosNoPreco)),
    totalTributosPorFora: sumMoney(colunas.map((c) => c.totalTributosPorFora)),
    totalNota,
    receitaLiquida: sumMoney(colunas.map((c) => c.receitaLiquida)),
    comissao: sumMoney(colunas.map((c) => c.comissao)),
    taxaFinanceira: sumMoney(colunas.map((c) => c.taxaFinanceira)),
    rateioFixas: sumMoney(colunas.map((c) => c.rateioFixas)),
    lucroUnitario,
    margemSobrePrecoEconomico: fracaoDe(lucroUnitario, precoEconomico),
    margemSobreTotal: fracaoDe(lucroUnitario, totalNota),
    memoria,
  }
}

function somarComprador(colunas: ResultadoComprador[], parcelas: ResultadoParcela[]): ResultadoComprador {
  const creditoComprador = sumMoney(colunas.map((c) => c.creditoComprador))
  const custoCompradorLiquido = sumMoney(colunas.map((c) => c.custoCompradorLiquido))
  return {
    creditoComprador,
    custoCompradorLiquido,
    memoria: [
      ...colunas.map((c, i) => ({
        rotulo: `Crédito do comprador · ${rotuloParcela(parcelas[i])}`,
        valor: c.creditoComprador.toDecimalString(),
      })),
      { rotulo: 'Crédito do comprador (Σ dos itens)', valor: creditoComprador.toDecimalString() },
      { rotulo: 'Custo líquido do comprador (Σ dos itens)', valor: custoCompradorLiquido.toDecimalString() },
    ],
  }
}

/** Consolida UMA coluna (HOJE ou um ano) das parcelas. `regras` sai dos tributos já mesclados — fonte única
 *  da auditoria do consolidado; a lista fiel por família continua em `porParcela[i].colunas[...].regras`. */
function somarColuna(parcelas: ResultadoParcela[], colunas: ColunaResultado[], notas: PassoMemoria[]): ColunaResultado {
  const preco = somarPreco(colunas.map((c) => c.preco), parcelas)
  const custo = somarCusto(colunas.map((c) => c.custo), parcelas)
  return {
    lado: colunas[0].lado,
    ano: colunas[0].ano,
    custo: { ...custo, memoria: [...notas, ...custo.memoria] },
    preco,
    comprador: somarComprador(colunas.map((c) => c.comprador), parcelas),
    regras: [...preco.tributosNoPreco, ...preco.tributosPorFora].map((t) => ({
      codigo: t.codigo,
      aliquota: rateStr(t.aliquota),
      modo: t.modo,
      ruleVersion: t.ruleVersion,
    })),
    avisos: uniao(colunas.map((c) => c.avisos)),
  }
}

/**
 * Soma o resultado das parcelas POR GRANDEZA e devolve o consolidado com `porParcela` preenchido (§15.4).
 * Nada é recalculado a partir do agregado: cada grandeza é a Σ das parcelas já arredondadas (G04). Um ano em
 * erro numa parcela derruba SÓ aquele ano do consolidado, com o motivo citando o item — nunca some do total
 * em silêncio, nunca derruba os demais anos.
 * `notas` entram na memória do custo consolidado (ex.: o critério de rateio dos custos comuns).
 */
export function somarColunas(porParcela: ResultadoParcela[], notas: PassoMemoria[] = []): ResultadoColunas {
  if (porParcela.length === 0) {
    throw new MistaInvalida('SEM_PARCELAS', 'somarColunas exige ao menos um item do orçamento')
  }
  const hoje = somarColuna(porParcela, porParcela.map((p) => p.colunas.hoje), notas)

  const anos: ColunaAno[] = []
  for (const referencia of porParcela[0].colunas.anos) {
    const ano = referencia.ano
    // toda coluna de `anos` tem ano (só a de HOJE não tem) — se não tiver, o resultado veio corrompido
    if (ano === undefined) throw new MistaInvalida('COLUNA_SEM_ANO', 'coluna de ano sem `ano` no resultado da parcela')
    const doAno = porParcela.map((p) => p.colunas.anos.find((c) => c.ano === ano))
    const ausente = doAno.findIndex((c) => c === undefined)
    if (ausente >= 0) {
      anos.push({ lado: 'reforma', ano, erro: true, motivo: `${rotuloParcela(porParcela[ausente])}: sem coluna ${ano}` })
      continue
    }
    const colunas = doAno as ColunaAno[]
    const comErro = colunas.findIndex((c) => ehColunaErro(c))
    if (comErro >= 0) {
      const erro = colunas[comErro]
      anos.push({
        lado: 'reforma',
        ano,
        erro: true,
        motivo: `${rotuloParcela(porParcela[comErro])}: ${ehColunaErro(erro) ? erro.motivo : ''}`,
      })
      continue
    }
    anos.push(somarColuna(porParcela, colunas as ColunaResultado[], notas))
  }

  return {
    hoje,
    anos,
    avisos: uniao(porParcela.map((p) => p.colunas.avisos)),
    porParcela,
  }
}
