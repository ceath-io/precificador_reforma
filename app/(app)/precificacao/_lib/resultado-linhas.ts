// ──────────────────────────────────────────────────────────────────────────────────────────────────
// A ESPINHA do resultado (spec v2 §16.2, fatia 5a) — o contrato ÚNICO da tabela HOJE × anos.
//
// Módulo PURO: sem 'use client', sem 'server-only', sem JSX. É consumido por três lugares que antes
// teriam de concordar de boca — a tela (`CasoEditor.tsx`), o PDF e o XLSX. Reimplementar esta lista
// no exportador seria reproduzir exatamente o modo de falha que esta frente já pagou duas vezes
// (§15.11): contrato quebrado na costura, tela dizendo um número e o papel dizendo outro.
//
// As cinco decisões que valem IDÊNTICAS nas quatro camadas (tela · PDF · XLSX · testes):
//
// E1 A célula é {valor, sufixo?, detalhe?}, NUNCA uma string. A tela mostra hoje a quebra dos créditos
//    por tributo e a alíquota em cinza ao lado de cada tributo; um contrato de string apagaria as duas.
// E2 Símbolo fora do cp1252 morre AQUI, por campo semântico. O rótulo é texto puro — acento pode
//    (a helvetica WinAnsi do jsPDF cobre ç/ã/õ de graça), símbolo fora do cp1252 não. '−' (U+2212),
//    '→' (U+2192) e 'Δ' (U+0394) viram `glifo`; '=' e '+' ficam literais porque SÃO cp1252.
//    A tela mapeia de volta para os mesmos símbolos: a aparência não muda um pixel.
// E3 Colunas casadas por `ColunaDTO.ano`, nunca por índice do array.
// E4 Coluna com `erro:true` não é problema da espinha: ela devolve a linha normalmente e o CONSUMIDOR
//    decide (na tela, o rowSpan do AC-110). Valor ausente sai '—', jamais R$ 0,00 (§15.11 D1).
// E5 `deltaPct` e `unicos` moram aqui, não em cada consumidor: quatro implementações do mesmo
//    arredondamento divergem no primeiro centavo.
//
// Os códigos de tributo são DINÂMICOS (saem do snapshot, não de uma lista fixa): o Presumido devolve
// ICMS+PISCOFINS hoje e IBS+CBS por fora em 2033; o Simples devolve DAS.
// ──────────────────────────────────────────────────────────────────────────────────────────────────
import { decidirSnapshot } from './export-estado'
import { fmtBRL, fmtPct } from './format'
import type { ColunaDTO, ResultadoDTO, ResumoPrecoCaso, TributoPrecoDTO } from './types'

/** §17.9: reexportado do DTO para a tela não precisar conhecer dois caminhos para o mesmo conceito. */
export type CausaSemNumero = NonNullable<ColunaDTO['causa']>

/**
 * As ÂNCORAS do documento e da lista (§16.4/§16.6) — fixas, e de propósito não seguem `caso.anos_ref`
 * (que o motor ignora: a action chama `calcularColunas` sem o argumento de anos e roda a transição
 * inteira). 2027 é quando a CBS entra e PIS/COFINS saem; 2033 é o regime final. As colunas são casadas
 * por `ColunaDTO.ano` — nunca por posição no array.
 */
export const ANO_ANCORA_MEIO = 2027
export const ANO_ANCORA_FINAL = 2033

/** Símbolos que a fonte embutida do jsPDF (WinAnsi/cp1252) NÃO cobre — por isso viajam como token. */
export type Glifo = 'menos' | 'seta' | 'delta'

/** Como cada camada desenha o glifo. A tela usa o símbolo tipográfico; o papel, o equivalente ASCII. */
export const GLIFO_TELA: Record<Glifo, string> = { menos: '−', seta: '→', delta: 'Δ' }
export const GLIFO_ASCII: Record<Glifo, string> = { menos: '-', seta: '>', delta: 'Delta' }

export interface CelulaResultado {
  /** o número, já formatado em pt-BR; '—' quando a grandeza não existe nesta coluna */
  valor: string
  /** símbolo que PRECEDE o valor (só quando fora do cp1252) */
  glifo?: Glifo
  /** texto secundário na MESMA linha do valor (ex.: '(17,00%)') */
  sufixo?: string
  /** sublinhas abaixo do valor (ex.: a quebra dos créditos por tributo) */
  detalhe?: string[]
}

export type EnfaseLinha = 'media' | 'forte' | 'total' | 'secundaria'

export interface LinhaResultado {
  key: string
  /** TEXTO PURO: acento sim, símbolo fora do cp1252 nunca (esse vem em `glifo`) */
  rotulo: string
  glifo?: Glifo
  enfase?: EnfaseLinha
  /** linha de seção (só rótulo, sem valores) */
  separador?: boolean
  celula: (c: ColunaDTO) => CelulaResultado
}

/** Δ% entre dois valores decimais do DTO — SÓ exibição. */
export function deltaPct(base: string | undefined, outro: string | undefined): string {
  const a = Number(base)
  const b = Number(outro)
  if (!Number.isFinite(a) || a === 0 || !Number.isFinite(b)) return '—'
  const d = ((b - a) / a) * 100
  const s = d.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return `${d > 0 ? '+' : ''}${s}%`
}

export function unicos(xs: string[]): string[] {
  return Array.from(new Set(xs))
}

/** Texto de uma célula em uma linha, como as três camadas devem lê-lo (glifo + valor + sufixo). */
export function textoDaCelula(c: CelulaResultado, glifos: Record<Glifo, string> = GLIFO_TELA): string {
  const pre = c.glifo ? `${glifos[c.glifo]} ` : ''
  const suf = c.sufixo ? ` ${c.sufixo}` : ''
  return `${pre}${c.valor}${suf}`
}

/** Rótulo completo de uma linha (glifo + texto), para quem imprime em uma coluna só. */
export function textoDoRotulo(l: LinhaResultado, glifos: Record<Glifo, string> = GLIFO_TELA): string {
  return l.glifo ? `${glifos[l.glifo]} ${l.rotulo}` : l.rotulo
}

const VAZIO: CelulaResultado = { valor: '' }

/** 6h (D-6h-1): o ICMS-ST retido pelo fabricante substituto vem com o código do catálogo de compras ('ICMSST');
 *  na espinha ele precisa dizer o que é. Os demais códigos seguem crus, como sempre foram (E1). */
const ROTULO_POR_FORA: Record<string, string> = { ICMSST: 'ICMS-ST retido' }

/**
 * 6h (CALC-10): o texto ao lado do valor do tributo. Com a base no DTO (só quando ela difere do preço econômico),
 * a alíquota sai acompanhada dela — '(9,25% de R$ 112,14)' —, porque "alíquota × preço" não chega ao valor e
 * quem confere precisa da base certa. O ICMS-ST do substituto é base × interna MENOS o ICMS próprio: o sufixo
 * diz isso por extenso (o '−' tipográfico não é cp1252 — E2). Sem base (snapshot antigo, ou base = preço), a
 * célula é a de sempre: '(17,00%)'.
 */
function sufixoDoTributo(t: TributoPrecoDTO): string {
  if (!t.base) return `(${t.aliquotaPct}%)`
  const menosProprio = t.codigo === 'ICMSST' ? ', menos o ICMS próprio' : ''
  return `(${t.aliquotaPct}% de ${fmtBRL(t.base)}${menosProprio})`
}

/**
 * Monta a espinha para o conjunto de colunas que vai ser exibido. Recebe TODAS as colunas (HOJE + anos)
 * porque duas coisas dependem do conjunto: os códigos de tributo (união do que aparece em cada coluna,
 * ignorando as que vieram em erro) e o Δ vs hoje.
 */
export function montarLinhasResultado(colunas: ColunaDTO[]): LinhaResultado[] {
  const semErro = colunas.filter((c) => !c.erro)
  const codigosPorFora = unicos(semErro.flatMap((c) => c.preco?.tributosPorFora.map((t) => t.codigo) ?? []))
  const codigosNoPreco = unicos(semErro.flatMap((c) => c.preco?.tributosNoPreco.map((t) => t.codigo) ?? []))
  const totalHoje = colunas.find((c) => c.lado === 'hoje')?.preco?.totalNota

  return [
    { key: 'custo-bruto', rotulo: 'Custo bruto', celula: (c) => ({ valor: fmtBRL(c.custo?.custoBruto) }) },
    {
      key: 'creditos',
      rotulo: 'Créditos na compra',
      glifo: 'menos',
      celula: (c) =>
        c.custo
          ? {
              valor: fmtBRL(c.custo.creditosTotal),
              glifo: 'menos',
              detalhe: Object.entries(c.custo.creditosPorTributo).map(([trib, v]) => `${trib} ${fmtBRL(v)}`),
            }
          : { valor: '—' },
    },
    {
      key: 'custo-liquido',
      rotulo: '= Custo líquido do vendedor',
      enfase: 'media',
      celula: (c) => ({ valor: fmtBRL(c.custo?.custoLiquido) }),
    },
    {
      key: 'preco-economico',
      rotulo: 'Preço econômico',
      glifo: 'seta',
      enfase: 'forte',
      celula: (c) => ({ valor: fmtBRL(c.preco?.precoEconomico) }),
    },
    ...codigosPorFora.map(
      (cod): LinhaResultado => ({
        key: `fora-${cod}`,
        rotulo: `+ ${ROTULO_POR_FORA[cod] ?? cod} (por fora)`,
        celula: (c) => {
          const t = c.preco?.tributosPorFora.find((x) => x.codigo === cod)
          return t ? { valor: fmtBRL(t.valor), sufixo: sufixoDoTributo(t) } : { valor: '—' }
        },
      }),
    ),
    {
      key: 'total-nota',
      rotulo: '= TOTAL DA NOTA',
      enfase: 'total',
      celula: (c) => ({ valor: fmtBRL(c.preco?.totalNota) }),
    },
    {
      key: 'delta',
      rotulo: 'do total vs hoje',
      glifo: 'delta',
      enfase: 'secundaria',
      celula: (c) => ({ valor: c.lado === 'hoje' ? '—' : deltaPct(totalHoje, c.preco?.totalNota) }),
    },
    { key: 'sep-tributos', rotulo: 'Tributos no preço', separador: true, celula: () => VAZIO },
    ...codigosNoPreco.map(
      (cod): LinhaResultado => ({
        key: `preco-${cod}`,
        rotulo: cod,
        celula: (c) => {
          const t = c.preco?.tributosNoPreco.find((x) => x.codigo === cod)
          return t ? { valor: fmtBRL(t.valor), sufixo: sufixoDoTributo(t) } : { valor: '—' }
        },
      }),
    ),
    {
      key: 'tributos-total',
      rotulo: 'Total no preço',
      enfase: 'secundaria',
      celula: (c) => ({ valor: fmtBRL(c.preco?.totalTributosNoPreco) }),
    },
    { key: 'receita', rotulo: 'Receita líquida', celula: (c) => ({ valor: fmtBRL(c.preco?.receitaLiquida) }) },
    { key: 'comissao', rotulo: 'Comissão', celula: (c) => ({ valor: fmtBRL(c.preco?.comissao) }) },
    { key: 'taxa', rotulo: 'Taxa financeira', celula: (c) => ({ valor: fmtBRL(c.preco?.taxaFinanceira) }) },
    { key: 'fixas', rotulo: 'Custos fixos (rateio)', celula: (c) => ({ valor: fmtBRL(c.preco?.rateioFixas) }) },
    {
      key: 'lucro',
      rotulo: 'Lucro unitário',
      enfase: 'forte',
      celula: (c) => ({ valor: fmtBRL(c.preco?.lucroUnitario) }),
    },
    {
      key: 'margem-economico',
      rotulo: 'Margem s/ preço econômico (BR-105)',
      celula: (c) => ({ valor: fmtPct(c.preco?.margemSobrePrecoEconomicoPct) }),
    },
    {
      key: 'margem-total',
      rotulo: 'Margem s/ total da nota',
      enfase: 'secundaria',
      celula: (c) => ({ valor: fmtPct(c.preco?.margemSobreTotalPct) }),
    },
    { key: 'sep-comprador', rotulo: 'Comprador (B2B)', separador: true, celula: () => VAZIO },
    {
      key: 'credito-comprador',
      rotulo: 'Crédito do comprador',
      celula: (c) => ({ valor: fmtBRL(c.comprador?.creditoComprador) }),
    },
    {
      key: 'custo-comprador',
      rotulo: 'Custo líquido do comprador',
      enfase: 'media',
      celula: (c) => ({ valor: fmtBRL(c.comprador?.custoCompradorLiquido) }),
    },
  ]
}

/**
 * O que a LISTA mostra por caso (§16.6): o total da NOTA hoje × 2033 e o Δ.
 *
 * Mora aqui, e não na camada de query, para poder ser testado sem banco — e porque é a mesma regra de
 * "quando há número honesto" que a rota e a tela aplicam, via `decidirSnapshot`.
 *
 * É o total da nota, e NÃO o preço econômico: em 2033 IBS/CBS saem de dentro do preço e vão por fora,
 * então o econômico despenca (~-37% no caso dourado) enquanto o total cai ~-21%. Só o total é
 * comparável entre os dois mundos — mostrar o econômico numa coluna chamada "preço" contaria ao dono
 * uma queda que o comprador dele nunca sente.
 */
export function resumoParaLista(input: {
  /** `precificacao_casos.input_hash` — o caso já foi calculado alguma vez? */
  casoInputHash: string | null
  /** o último snapshot lido, ou undefined quando não veio */
  resultado: ResultadoDTO | undefined
  engineAtual: string
}): ResumoPrecoCaso {
  const { casoInputHash, resultado, engineAtual } = input
  const decisao = decidirSnapshot({
    temSnapshot: resultado != null,
    desatualizado: resultado != null && resultado.inputHash !== casoInputHash,
    engineVersion: resultado?.engineVersion ?? null,
    engineAtual,
    casoFoiCalculado: casoInputHash != null,
  })
  const base: ResumoPrecoCaso = {
    estado: decisao.estado,
    mostraNumero: decisao.mostraNumero,
    chip: decisao.chip,
    anoFinal: null,
    totalHoje: null,
    totalFinal: null,
    deltaPct: null,
    motivoFinal: null,
  }
  if (!decisao.mostraNumero || !resultado) return base

  // §17.4: a âncora final é o ÚLTIMO ano CALCULÁVEL, não 2033 fixo. Com 2029-2033 bloqueados até o
  // Senado fixar as alíquotas, uma âncora fixa mostraria traço em toda a carteira — e o produto voltaria
  // a não ter número na tela. Quando o catálogo ganhar 2029+, ela volta a 2033 sozinha.
  const ano = anoAncoraFinal(resultado.anos)
  const final = ano == null ? undefined : resultado.anos.find((a) => a.ano === ano)
  const totalHoje = resultado.hoje.erro ? null : resultado.hoje.preco?.totalNota ?? null
  const totalFinal = final && !final.erro ? final.preco?.totalNota ?? null : null
  return {
    ...base,
    anoFinal: ano,
    totalHoje,
    totalFinal,
    // Δ só quando as DUAS pontas vieram do MESMO snapshot: sem isso o número compararia mundos
    // diferentes — exatamente o erro que esta sprint existe para não cometer no papel.
    deltaPct: totalHoje != null && totalFinal != null ? deltaPct(totalHoje, totalFinal) : null,
    motivoFinal: final?.erro ? final.motivo ?? 'ano indisponível no cálculo' : null,
  }
}

/**
 * A ÚLTIMA coluna de reforma que tem número (§17.4) — a âncora final do documento e da lista.
 *
 * Nasceu de uma consequência que só apareceu ao juntar as peças da 5b: com 2029-2033 bloqueados até o
 * Senado fixar as alíquotas, uma âncora FIXA em 2033 faria a lista mostrar traço em todos os casos e o
 * número de capa do PDF virar "—". O produto voltaria a não mostrar número — exatamente o que a 5a
 * existiu para consertar.
 *
 * Então a âncora passa a ser o último ano CALCULÁVEL. Hoje isso é 2028; quando a resolução do Senado
 * sair e o catálogo ganhar 2029-2033, ela volta a ser 2033 sozinha, sem deploy. Devolve `null` quando
 * nenhum ano tem número (aí o documento diz isso, em vez de fingir).
 */
export function anoAncoraFinal(anos: ColunaDTO[]): number | null {
  const comNumero = anos.filter((c) => !c.erro && c.ano !== undefined && c.preco != null)
  if (comNumero.length === 0) return null
  return comNumero.reduce((a, b) => ((b.ano ?? 0) > (a.ano ?? 0) ? b : a)).ano ?? null
}

/**
 * §17.9 — O QUE A TELA DESENHA QUANDO NÃO HÁ NÚMERO.
 *
 * Duas ausências de número vinham saindo IGUAIS — âmbar, `role="alert"`, a palavra "Indisponível" —
 * e elas não são a mesma coisa:
 *
 *  · `falha`          quebrou (a Calculadora caiu, natureza não suportada). Defeito, pede ação, GRITA.
 *  · `aguardando_lei` o Senado não fixou a alíquota do ano (prazo 15/12/2026, §17.4). Não é defeito,
 *                     não há o que fazer, e some sozinho quando o catálogo ganhar o ano.
 *
 * Com 2029-2033 bloqueados, a tabela enchia de CINCO blocos de alerta repetindo a mesma frase com o
 * ano trocado. O usuário leu como painel de erro — e leu certo, porque era isso que estava desenhado.
 * É o mesmo princípio do papel (§17.5): lá o documento separa LEI de ESTIMATIVA; aqui a tela tem de
 * separar QUEBROU de AINDA NÃO EXISTE.
 */
export function causaSemNumero(c: ColunaDTO): CausaSemNumero | null {
  if (!c.erro) return null
  // Ausente = `falha`, o lado ALTO: snapshot gravado antes da §17.9 não traz o campo, e assumir
  // "aguardando lei" afirmaria, sem base, que não houve defeito.
  return c.causa === 'aguardando_lei' ? 'aguardando_lei' : 'falha'
}

/**
 * Quantas colunas a célula de CADA índice deve ocupar, agrupando vizinhas de MESMA causa.
 *
 * Devolve um número por coluna: `1` = célula normal; `n > 1` = esta célula cobre n colunas; `0` =
 * esta coluna já foi coberta pela anterior e não deve desenhar nada.
 *
 * Só agrupa quem é ADJACENTE e tem a MESMA causa. Duas consequências pensadas:
 *  · 2029-2033 (cinco anos, mesma causa, lado a lado) viram UMA célula — a frase aparece uma vez.
 *  · um ano que FALHOU no meio de anos que apenas aguardam a lei NÃO é absorvido pelo grupo: ele
 *    quebra a sequência e aparece sozinho, em alerta. Era o risco de agrupar por cor em vez de por
 *    causa — esconder um defeito real dentro de um bloco "está tudo normal".
 */
export function spansDeSemNumero(colunas: ColunaDTO[]): number[] {
  const spans = colunas.map(() => 1)
  let i = 0
  while (i < colunas.length) {
    const causa = causaSemNumero(colunas[i])
    if (causa == null) { i += 1; continue }
    let j = i + 1
    while (j < colunas.length && causaSemNumero(colunas[j]) === causa) j += 1
    spans[i] = j - i
    for (let k = i + 1; k < j; k += 1) spans[k] = 0
    i = j
  }
  return spans
}
