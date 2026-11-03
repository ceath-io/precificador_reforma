// ──────────────────────────────────────────────────────────────────────────────────────────────────
// POR QUE O NÚMERO MUDOU (spec v2 §18, fatia 6a) — a comparação entre cálculos consecutivos.
//
// Módulo PURO: sem I/O, sem JSX, sem Supabase. A tela só desenha o que sai daqui, e é por isso que a
// regra do veredito pode ser provada por teste sem renderizar nada.
//
// O QUE ESTA FATIA ENTREGA, e por que ela existe
// `precificacao_resultados` é append-only desde a 1a: recalcular grava linha nova e nunca sobrescreve.
// Em 16-set há 7 cálculos gravados em produção e NENHUMA tela jamais leu nenhum além do último. O dado
// da auditoria está guardado há uma semana e nunca foi entregue — o mesmo padrão da 5a.
//
// A pergunta não é "quais cálculos existem". É POR QUE O NÚMERO MUDOU, e ela tem quatro respostas que
// se distinguem por DADO (§18.1):
//   · `input_hash` diferente ............. o CASO foi editado
//   · só `engine_version` diferente ...... o SISTEMA mudou (deploy nosso)
//   · nem hash nem motor, número mudou ... a PREMISSA mudou (o catálogo)
//   · nada ............................... nada mudou
//
// ⚠ 'premissa_mudou' é INFERÊNCIA POR ELIMINAÇÃO, e quem consome tem de dizer isso na tela. NÃO
//   gravamos, por cálculo, quais `parameter_sets`/`version` foram usados; sabemos que não foi o caso
//   nem o motor, e "foi a premissa" é o que sobra. Nomear QUAL premissa exigiria proveniência no
//   snapshot — fatia própria (§18.6). Prometer mais do que se sabe é o defeito que este módulo inteiro
//   existe para não cometer.
// ──────────────────────────────────────────────────────────────────────────────────────────────────
import { anoAncoraFinal, causaSemNumero, deltaPct } from './resultado-linhas'
import type { ColunaDTO, ResultadoDTO } from './types'

export type Veredito = 'caso_editado' | 'sistema_mudou' | 'premissa_mudou' | 'nada_mudou'

export interface LinhaHistorico {
  /** id da linha de `precificacao_resultados` — o elo para o audit_log (§16.8) */
  id: string
  calculatedAt: string
  engineVersion: string | null
  /** 'motor 1a' — mesmo rótulo curto do chip da lista (§16.6), para a tela não inventar um segundo */
  motorCurto: string
  totalHoje: string | undefined
  /** o ÚLTIMO ano calculável DESTE cálculo (§17.4-bis) — varia entre cálculos, e isso importa */
  anoFinal: number | null
  totalFinal: string | undefined
  /** §17.9: contados SEPARADAMENTE. Somar os dois repetiria, num número, o defeito que a 17.9 consertou
   *  na tela: "quebrou" e "a lei ainda não fixou" não são a mesma ausência. */
  semNumeroFalha: number
  semNumeroAguardando: number
  /** a entrada deste cálculo não é mais a do caso — não é "errado", é de uma versão anterior */
  superado: boolean
  /** o mais recente: é este que a página do caso mostra e que o export usa */
  noAr: boolean
  /** null na linha mais ANTIGA: não existe anterior com que comparar, e inventar um seria mentir */
  veredito: Veredito | null
  /** Δ% do total de hoje vs o cálculo anterior; '—' quando não dá para comparar */
  deltaHoje: string | null
  /** Δ% do total no ano-âncora, SÓ quando os dois cálculos têm o MESMO ano-âncora (ver abaixo) */
  deltaFinal: string | null
  /** quando a âncora mudou de ano, a tela diz isso em vez de comparar mundos diferentes */
  ancoraMudouDe: number | null
  /** §19: QUAIS sets do catálogo trocaram de versão. Só é preenchido quando o veredito é
   *  `premissa_mudou` — nos outros a causa já está nomeada, e listar versão ali seria ruído. Vazio
   *  mesmo no `premissa_mudou` é um desfecho legítimo (§19.4): a mudança veio de fora do catálogo. */
  mudancasDePremissa: MudancaDePremissa[]
}

/**
 * A assinatura NUMÉRICA de um cálculo — o que precisa ser igual para "nada mudou" ser verdade.
 *
 * Inclui o total de hoje, e por ano: o total da nota OU a ausência com a sua causa. A causa entra de
 * propósito: um ano que saiu de `falha` para `aguardando_lei` MUDOU de significado mesmo com os dois
 * sem número — foi exatamente o que a 5b fez com 2029-2033, e chamar isso de "nada mudou" apagaria a
 * única evidência de que o conserto funcionou.
 */
function assinaturaNumerica(r: ResultadoDTO): string {
  const porAno = [...r.anos]
    .sort((a, b) => (a.ano ?? 0) - (b.ano ?? 0))
    .map((c) => `${c.ano}:${c.erro ? `x${causaSemNumero(c)}` : c.preco?.totalNota ?? '?'}`)
  return [`hoje:${r.hoje.preco?.totalNota ?? '?'}`, ...porAno].join('|')
}

function contarSemNumero(anos: ColunaDTO[]): { falha: number; aguardando: number } {
  let falha = 0
  let aguardando = 0
  for (const c of anos) {
    const causa = causaSemNumero(c)
    if (causa === 'falha') falha += 1
    else if (causa === 'aguardando_lei') aguardando += 1
  }
  return { falha, aguardando }
}

/**
 * O VEREDITO entre dois cálculos, na ordem de precedência do §18.1.
 *
 * A ordem não é arbitrária: quando o caso foi editado, o motor TAMBÉM pode ter mudado, e o número quase
 * certamente mudou. Dizer "a premissa mudou" nesse caso seria falso. A causa mais forte vence, e a mais
 * forte é a que explica sozinha tudo o que veio depois.
 */
export function vereditoEntre(atual: ResultadoDTO, anterior: ResultadoDTO): Veredito {
  if (atual.inputHash !== anterior.inputHash) return 'caso_editado'
  if (atual.engineVersion !== anterior.engineVersion) return 'sistema_mudou'
  if (assinaturaNumerica(atual) !== assinaturaNumerica(anterior)) return 'premissa_mudou'
  return 'nada_mudou'
}

/** Rótulo curto do motor, igual ao chip da lista. `null` (snapshot pré-1a) não vira string vazia. */
export function motorCurto(engineVersion: string | null): string {
  if (!engineVersion) return 'motor desconhecido'
  return `motor ${engineVersion.replace(/^preco-operacao-/, '')}`
}

/**
 * Monta as linhas do histórico, do MAIS RECENTE para o mais antigo.
 *
 * `resultados` já vem ordenado por `calculatedAt` desc (é como a query lê). `inputHashDoCaso` é o hash
 * do caso HOJE: é ele que decide quem está superado — e não a posição na lista, porque um caso pode ser
 * editado e depois voltar ao estado anterior, e aí um cálculo antigo volta a valer.
 */
export function montarHistorico(resultados: ResultadoDTO[], inputHashDoCaso: string | null): LinhaHistorico[] {
  return resultados.map((r, i) => {
    const anterior = resultados[i + 1]
    const veredito = anterior ? vereditoEntre(r, anterior) : null
    const { falha, aguardando } = contarSemNumero(r.anos)
    const ano = anoAncoraFinal(r.anos)
    const totalFinal = ano == null ? undefined : r.anos.find((c) => c.ano === ano)?.preco?.totalNota
    const anoAnterior = anterior ? anoAncoraFinal(anterior.anos) : null
    // A âncora VARIA entre cálculos (era 2033 antes da 5b, é 2028 hoje). Comparar o total de 2033 com o
    // de 2028 daria um Δ com cara de queda de preço que na verdade é troca de ano — número honesto só
    // quando as duas pontas falam do MESMO ano.
    const mesmaAncora = anterior != null && ano != null && anoAnterior === ano
    const totalFinalAnterior = mesmaAncora
      ? anterior.anos.find((c) => c.ano === ano)?.preco?.totalNota
      : undefined
    return {
      id: r.id,
      calculatedAt: r.calculatedAt,
      engineVersion: r.engineVersion,
      motorCurto: motorCurto(r.engineVersion),
      totalHoje: r.hoje.preco?.totalNota,
      anoFinal: ano,
      totalFinal,
      semNumeroFalha: falha,
      semNumeroAguardando: aguardando,
      superado: inputHashDoCaso != null && r.inputHash !== inputHashDoCaso,
      noAr: i === 0,
      veredito,
      // Só no `premissa_mudou`: nos outros vereditos a causa já está nomeada, e listar troca de versão
      // ali seria ruído — pior, sugeriria que a premissa explica o que foi edição humana ou deploy.
      mudancasDePremissa:
        veredito === 'premissa_mudou' && anterior ? premissasQueMudaram(r, anterior) : [],
      deltaHoje: anterior ? deltaPct(anterior.hoje.preco?.totalNota, r.hoje.preco?.totalNota) : null,
      deltaFinal: mesmaAncora ? deltaPct(totalFinalAnterior, totalFinal) : null,
      ancoraMudouDe: anterior != null && ano != null && anoAnterior != null && anoAnterior !== ano ? anoAnterior : null,
    }
  })
}

/** O texto de cada veredito. Mora aqui (e não na tela) porque o PDF ou um e-mail diriam o mesmo. */
export const VEREDITO_TEXTO: Record<Veredito, { titulo: string; explicacao: string }> = {
  caso_editado: {
    titulo: 'O caso foi editado',
    explicacao: 'A entrada mudou entre um cálculo e outro — custo, alíquota, objetivo ou componentes.',
  },
  sistema_mudou: {
    titulo: 'O sistema mudou',
    explicacao: 'Mesma entrada, versão diferente do motor de cálculo. A diferença veio de uma atualização nossa.',
  },
  premissa_mudou: {
    titulo: 'A premissa mudou',
    explicacao:
      'Mesma entrada e mesmo motor, número diferente — o que sobra é o catálogo de alíquotas e regras, '
      + 'que muda por vigência sem precisar de atualização do sistema. Este veredito é por eliminação: '
      + 'o cálculo não guarda qual versão do catálogo usou, então não dá para dizer QUAL premissa mudou.',
  },
  nada_mudou: {
    titulo: 'Nada mudou',
    explicacao: 'Mesma entrada, mesmo motor e os mesmos números: este recálculo confirmou o anterior.',
  },
}

// ── §19 · QUAL premissa mudou ──────────────────────────────────────────────────────────────────────

/**
 * De-para de código do catálogo → nome de gente. Código que não estiver aqui aparece CRU, nunca some:
 * um seed novo não pode virar silêncio na tela de auditoria (AC-705).
 */
export const NOME_DO_SET: Record<string, string> = {
  'PRECIFICACAO-ALIQUOTAS-NOMINAIS-IBSCBS': 'Alíquotas nominais de IBS/CBS',
  'PRECIFICACAO-TRIBUTOS-COMERCIO-SIMPLES': 'Tributos — comércio, Simples',
  'PRECIFICACAO-TRIBUTOS-COMERCIO-PRESUMIDO': 'Tributos — comércio, Lucro Presumido',
  'PRECIFICACAO-TRIBUTOS-COMERCIO-REAL': 'Tributos — comércio, Lucro Real',
  'PRECIFICACAO-TRIBUTOS-INDUSTRIA-SIMPLES': 'Tributos — indústria, Simples',
  'PRECIFICACAO-TRIBUTOS-INDUSTRIA-PRESUMIDO': 'Tributos — indústria, Lucro Presumido',
  'PRECIFICACAO-TRIBUTOS-INDUSTRIA-REAL': 'Tributos — indústria, Lucro Real',
  'PRECIFICACAO-TRIBUTOS-SERVICO-SIMPLES': 'Tributos — serviço, Simples',
  'PRECIFICACAO-TRIBUTOS-SERVICO-PRESUMIDO': 'Tributos — serviço, Lucro Presumido',
  'PRECIFICACAO-TRIBUTOS-SERVICO-REAL': 'Tributos — serviço, Lucro Real',
}

/** Quebra 'CODE@3' em {code, version}. Formato estranho não explode: vira version null e o code inteiro. */
export function partirRuleVersion(rv: string): { code: string; version: string | null } {
  const i = rv.lastIndexOf('@')
  if (i <= 0) return { code: rv, version: null }
  return { code: rv.slice(0, i), version: rv.slice(i + 1) }
}

export function nomeDoSet(code: string): string {
  return NOME_DO_SET[code] ?? code
}

/**
 * As versões de catálogo usadas por UM ano de UM cálculo: as regras de tributo + a premissa nominal.
 *
 * Devolve `Map<code, version>`. É mapa por CODE (e não lista de strings) porque a pergunta da tela é
 * "este set mudou de versão?", e não "o conjunto ficou diferente".
 */
function versoesDoAno(c: ColunaDTO): Map<string, string | null> {
  const m = new Map<string, string | null>()
  for (const r of c.regras ?? []) {
    const { code, version } = partirRuleVersion(r.ruleVersion)
    m.set(code, version)
  }
  if (c.premissaAliquotasNominais) {
    const { code, version } = partirRuleVersion(c.premissaAliquotasNominais)
    m.set(code, version)
  }
  return m
}

export interface MudancaDePremissa {
  ano: number
  code: string
  nome: string
  de: string | null
  para: string | null
}

/**
 * QUAIS premissas mudaram entre dois cálculos — comparando ANO A ANO (§19.2).
 *
 * ⚠ A comparação NÃO pode ser do conjunto global de versões. O dado real mostra por quê: o cálculo de
 * 08-set usou as versions @1..@7 e o de 15-set usou @1,@2. Um diff global diria "saíram @3..@7" — e não
 * saiu premissa nenhuma: 2029-2033 simplesmente PARARAM de calcular (§17.4), então as vigências daqueles
 * anos nunca foram resolvidas. Dizer "a premissa mudou" ali seria inventar.
 *
 * Por isso só entram anos que têm NÚMERO NOS DOIS cálculos: fora disso não há o que comparar. Também
 * não se reporta set que só existe de um lado — set novo num ano é o mesmo tipo de ruído.
 */
export function premissasQueMudaram(atual: ResultadoDTO, anterior: ResultadoDTO): MudancaDePremissa[] {
  const antesPorAno = new Map<number, ColunaDTO>()
  for (const c of anterior.anos) if (!c.erro && c.ano != null) antesPorAno.set(c.ano, c)

  const saida: MudancaDePremissa[] = []
  for (const c of atual.anos) {
    if (c.erro || c.ano == null) continue
    const antes = antesPorAno.get(c.ano)
    if (!antes) continue
    const vAgora = versoesDoAno(c)
    const vAntes = versoesDoAno(antes)
    for (const [code, para] of vAgora) {
      const de = vAntes.get(code)
      if (de === undefined) continue // set que não existia neste ano antes: não é troca de versão
      if (de !== para) saida.push({ ano: c.ano, code, nome: nomeDoSet(code), de, para })
    }
  }
  return saida.sort((a, b) => a.ano - b.ano || a.code.localeCompare(b.code))
}

/**
 * A frase do veredito `premissa_mudou`, agora podendo NOMEAR (§19.3) — ou continuando a admitir que é
 * inferência quando não há versão diferente nenhuma (§19.4).
 *
 * O segundo caso é real e não é bug: a própria Calculadora oficial pode mudar o cálculo dela sem avisar
 * (foi o que aconteceu em 15-set). Trocar honestidade por certeza aqui seria pior que não ter a fatia.
 */
export function explicarPremissa(mudancas: MudancaDePremissa[]): string {
  if (mudancas.length === 0) return VEREDITO_TEXTO.premissa_mudou.explicacao
  return mudancas
    .map((m) => `${m.nome}: versão ${m.de ?? '?'} → ${m.para ?? '?'} (em ${m.ano})`)
    .join(' · ')
}
