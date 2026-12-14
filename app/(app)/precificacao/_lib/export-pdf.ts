// ──────────────────────────────────────────────────────────────────────────────────────────────────
// O PDF da precificação — PEÇA DE CLIENTE (spec v2 §16.4, fatia 5a). A4 RETRATO, jsPDF + autotable.
//
// Três regras que governam este arquivo inteiro, e que são a diferença entre um estudo e um panfleto:
//
//  1. O PAPEL É O SNAPSHOT. Nada é recalculado aqui: cada número sai de `ResultadoDTO`, e as LINHAS
//     saem da ESPINHA (`montarLinhasResultado`) — a mesma que a tela consome. Reimplementar a tabela
//     seria reproduzir o modo de falha do §15.11: tela dizendo um número e papel dizendo outro.
//  2. O NÚMERO GRANDE É O `preco.totalNota`, NUNCA o preço econômico. No dourado o econômico cai
//     −37,54% e o total cai −20,68%, porque em 2033 IBS/CBS saem POR FORA. Anunciar −37% é vender uma
//     queda que o comprador não sente, e o primeiro contador que conferir derruba a peça. Pela mesma
//     razão `comprador.custoCompradorLiquido` é rotulado "custo do seu cliente B2B, já descontado o
//     crédito" — e não "o que seu cliente paga".
//  3. ZERO CARACTERE FORA DO CP1252. No sistema de origem o papel usava a helvetica embutida (WinAnsi), em que
//     um só '−' '→' 'Δ' virava a string inteira em garrancho. Aqui o papel usa as fontes da MARCA
//     (lib/relatorio/marca.ts), recortadas EXATAMENTE para o cp1252: a mesma disciplina agora garante
//     que todo caractere tem glifo — fora dele sairia o quadradinho de glifo ausente. Por isso TODO texto que chega ao papel
//     passa por `paraPapel()` — a disciplina não é de revisão, é estrutural. E `paraPapel()` faz SÓ
//     encoding: a limpeza de jargão e as trocas que reescrevem palavra moram em
//     `limparJargaoDoSistema()`, que só toca string GERADA PELO SISTEMA (ver o bloco cp1252 abaixo).
//
// Prosa: as seções "a frase" e "por que 2027 já dói" são GERADAS POR REGRA a partir do snapshot
// (objetivo do caso, `regras[]` do ano, sinal do custo do comprador). Nada de texto livre, e nada de
// jargão de repositório (sem BR-104, DP-8, §4.3, keep_margin_percent, fração crua).
//
// Premissas (§16.7): o valor EFETIVAMENTE usado, via `premissasEfetivas()` — o exportador nunca
// reimplementa o `??`. E toda coluna de 2027 em diante é marcada como ESTIMATIVA (a alíquota de
// referência de IBS/CBS vem do ambiente piloto da Receita e não está fixada em lei), enquanto a escada
// do ICMS e o fim de PIS/Cofins são LEI. REQ-010: nenhuma alíquota é literal — todas vêm do snapshot.
// ──────────────────────────────────────────────────────────────────────────────────────────────────
import type { jsPDF } from 'jspdf'
import type { CellHookData, RowInput } from 'jspdf-autotable'
import { fmtCnpj } from '@/lib/empresa/doc'
import { COR, FONTE, logo, ORGANIZACAO_RELATORIO, registrarFontes, type Rgb } from '@/lib/relatorio/marca'
import { ENGINE_VERSION_PRECO_OPERACAO } from '@/lib/fiscal/motor/preco-operacao/colunas'
import { decidirSnapshot, SnapshotIndisponivelError } from './export-estado'
import { fmtBRL, fmtPct, NATUREZA_LABEL, numeroPtBr, REGIME_LABEL } from './format'
import { MUNICIPIO_PADRAO_LABEL, premissasEfetivas } from './precificacao-run'
import {
  ANO_ANCORA_FINAL, ANO_ANCORA_MEIO, anoAncoraFinal, deltaPct, GLIFO_ASCII, montarLinhasResultado,
  textoDaCelula, textoDoRotulo, unicos, type LinhaResultado,
} from './resultado-linhas'
import type { CasoDetalhe, ColunaDTO, ResultadoDTO } from './types'

// ── Marca do relatório (Manual da Marca da Contabilidade Ramos — ver lib/relatorio/marca.ts) ──────
const MARINHO: Rgb = COR.marinho
const AZUL: Rgb = COR.azul
const GRAFITE: Rgb = COR.grafite
const CINZA: Rgb = COR.cinza
const AMBAR_FUNDO: Rgb = COR.alertaFundo
const AMBAR_TEXTO: Rgb = COR.alertaTexto
const FUNDO_SUAVE: Rgb = COR.fundoSuave
/** Topo do corpo a partir da página 2 (abaixo do cabeçalho discreto com o logo). */
const TOPO_PAGINA = 70

const M = 40
/**
 * PISO do espaço reservado ao rodapé de TODAS as páginas (§16.4 item 10). O valor EFETIVO é medido por
 * documento dentro de `montarPdfPrecificacao` — a tarja de motor antigo ocupa linhas a mais — e é ele
 * que vai no `margin.bottom` de toda tabela. Reservar um número fixo é o que fazia a tarja do rodapé
 * ser desenhada numa linha só, larga demais, e sair cortada na borda de todas as páginas.
 */
const MARGEM_INFERIOR_BASE = 40
/** Altura de uma linha do rodapé (corpo 6,5pt). */
const LINHA_RODAPE = 9
/** Distância da ÚLTIMA linha do rodapé até a borda inferior da página. */
const BASE_RODAPE = 11
/** Largura tomada pelo "Página X de Y", que divide a última linha com a emissão. */
const LARGURA_PAGINACAO = 70

const DISCLAIMER =
  `Estudo gerado por ${ORGANIZACAO_RELATORIO} a partir do cálculo registrado; não substitui a análise do seu ` +
  'contador nem constitui garantia de tributação futura.'


// ── cp1252: DUAS responsabilidades, DUAS funções ─────────────────────────────────────────────────
//
// A separação existe porque as duas coisas que este bloco fazia juntas têm DOMÍNIOS diferentes:
//
//  · ENCODING (`paraPapel`) é a garantia ESTRUTURAL de que nada fora do cp1252 chega ao jsPDF, e por
//    isso vale para TUDO — inclusive o nome do caso, a descrição, o nome da empresa, a descrição do
//    componente e a do item do orçamento, que são TEXTO DO USUÁRIO.
//  · LIMPEZA (`limparJargaoDoSistema`) REESCREVE o texto: apaga código de regra, troca chave de
//    dicionário por nome de tributo e transforma símbolo em palavra. Isso só pode acontecer em string
//    que o SISTEMA gerou. Aplicada ao texto do usuário ela mutilava: um produto chamado
//    'Bomba (G-100)' perdia o '(G-100)', uma descrição citando '§ 2º' perdia o trecho e um 'Δ' dentro
//    de um nome virava 'Delta' — o papel passava a mostrar um nome que ninguém cadastrou.

/**
 * TROCAS TIPOGRÁFICAS — transliteração de PONTUAÇÃO, e por isso segura em qualquer texto: nenhuma
 * delas reescreve palavra (NBSP vira espaço, travessão vira hífen, aspa curva vira aspa reta).
 * Os espaços "especiais" entram aqui de propósito: o `toLocaleString` do Intl devolve NBSP (U+00A0) —
 * e, em ICUs mais novos, NARROW NBSP (U+202F, que NÃO é cp1252) dentro de 'R$ 1.234,56'. Normalizar
 * todos para espaço comum torna o papel imune à versão do Node que rodar o build.
 */
const TROCAS_TIPOGRAFICAS: ReadonlyArray<readonly [RegExp, string]> = [
  // NBSP e parentes: o Intl devolve U+00A0 e, em ICU novo, U+202F (que NAO e cp1252)
  [/[\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]/g, ' '],
  // hifens, travessoes e o MENOS tipografico (U+2212)
  [/[\u2010-\u2015\u2212]/g, '-'],
  [/[\u26a0\u26a1\ufe0f]/g, ''],
  [/[\u201c\u201d\u201e\u2033]/g, '"'],
  [/[\u2018\u2019\u201a\u2032]/g, "'"],
  [/\u2026/g, '...'],
  [/\u2022/g, '-'],
  [/\u20ac/g, 'EUR'],
]

/**
 * TROCAS SEMÂNTICAS — estas viram PALAVRA ('Δ' → 'Delta', '≠' → 'diferente de', '→' → '>'), então só
 * valem para texto do SISTEMA, onde o símbolo é notação e a palavra é a leitura certa. Em texto do
 * usuário o mesmo símbolo é parte do nome que ele escolheu: ali ele cai no varredor do cp1252 e sai
 * '?' — visível, e honesto, em vez de o papel inventar uma palavra.
 * A espinha já entrega '−', '→' e 'Δ' como `glifo` (E2, §16.2) e o papel os desenha por `GLIFO_ASCII`;
 * estas linhas são a rede para a string do sistema que não passou pela espinha.
 */
const TROCAS_SEMANTICAS: ReadonlyArray<readonly [RegExp, string]> = [
  [/[\u2192\u21d2\u27a1]/g, '>'],
  [/\u0394/g, 'Delta'],
  [/\u03a3/g, 'Soma'],
  [/\u2260/g, 'diferente de'],
  [/\u2264/g, '<='],
  [/\u2265/g, '>='],
]

/**
 * JARGÃO DE REPOSITÓRIO (§16.1: "nada de BR-104, DP-8, §4.3"). Não é preciosismo de copy: o rótulo da
 * ESPINHA é literalmente 'Margem s/ preço econômico (BR-105)' e o aviso de override do motor termina em
 * '(BR-104)'. Os dois são CORRETOS na tela — o operador do escritório quer a referência da regra — e
 * ilegíveis no papel que vai ao cliente. Em vez de bifurcar o contrato (dois rótulos por linha, que a
 * próxima sprint esqueceria de manter em par), o código da regra é raspado AQUI, na fronteira do papel:
 * a tela segue idêntica, e o PDF nunca mostra sigla interna. Só casa código de regra entre parênteses —
 * '(17,00%)', '(por fora)' e '(Anexo III)' passam intactos.
 */
const JARGAO: ReadonlyArray<RegExp> = [
  /\s*\((?:BR|DP|AC|NFR|REQ|ADR|G)-?\s?\d+[^)]*\)/g,
  /\s*\(?§+\s?\d+(?:\.\d+)*[a-zA-Z]?\)?/g,
]

/**
 * Os códigos COMPOSTOS do catálogo, que a espinha usa como rótulo de linha e como chave da quebra de
 * créditos (`creditosPorTributo`) porque lá eles são identificadores. No papel do cliente 'PISCOFINS' e
 * 'IBSCBS' não são nome de tributo nenhum — são chave de dicionário vazando. Os códigos SIMPLES (ICMS,
 * IPI, ISS, IBS, CBS) já se leem sozinhos e não são tocados.
 */
const CODIGOS_COMPOSTOS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bPISCOFINS\b/g, 'PIS/Cofins'],
  [/\bIBSCBS\b/g, 'IBS/CBS'],
]

/**
 * LIMPEZA de texto GERADO PELO SISTEMA: rótulo da espinha, aviso do motor, motivo de coluna em erro,
 * nome de regra do catálogo. Apaga o código de regra, abre a chave de dicionário e lê o símbolo como
 * palavra. NUNCA chame com texto que o usuário digitou — é exatamente o que este split desfaz.
 */
export function limparJargaoDoSistema(s: string): string {
  let t = s
  for (const re of JARGAO) t = t.replace(re, '')
  for (const [re, rep] of CODIGOS_COMPOSTOS) t = t.replace(re, rep)
  for (const [re, rep] of TROCAS_SEMANTICAS) t = t.replace(re, rep)
  return t
}

/**
 * ENCODING — TODO texto que chega ao papel passa por aqui, o do usuário inclusive. Devolve SÓ code
 * points que a WinAnsi imprime: '\n' (autotable quebra linha com ele), ASCII imprimível e latin-1 alto
 * (acentos). O que sobrar perde o acento exótico; se nem assim couber, vira '?' — visível, nunca um
 * garrancho silencioso.
 *
 * Normaliza para NFC ANTES de varrer: um 'á' DECOMPOSTO ('a' + U+0301 — o que o macOS costuma pôr na
 * área de transferência) passava o 'a' e transformava o acento solto em '?'. 'Máquina' saía 'Ma?quina',
 * um '?' por acento, num nome de produto que o cliente vai ler.
 */
export function paraPapel(s: string): string {
  let t = s.normalize('NFC')
  for (const [re, rep] of TROCAS_TIPOGRAFICAS) t = t.replace(re, rep)
  let out = ''
  for (const ch of t) {
    const c = ch.codePointAt(0) ?? 0
    if (c === 0x0a || (c >= 0x20 && c <= 0x7e) || (c >= 0xa0 && c <= 0xff)) {
      out += ch
      continue
    }
    const sem = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    out += sem.length > 0 && /^[\x20-\x7e]+$/.test(sem) ? sem : '?'
  }
  return out
}

/** Texto do SISTEMA pronto para o papel: limpeza + encoding, nessa ordem. */
export function paraPapelDoSistema(s: string): string {
  return paraPapel(limparJargaoDoSistema(s))
}

// ── Rótulos de tributo: código do catálogo → português de gente (§16.1: sem jargão) ───────────────
const TRIBUTO_LABEL: Record<string, string> = {
  ICMS: 'ICMS',
  ICMSST: 'ICMS-ST',
  ICMS_ST: 'ICMS-ST',
  IPI: 'IPI',
  PIS: 'PIS',
  COFINS: 'Cofins',
  PISCOFINS: 'PIS/Cofins',
  ISS: 'ISS',
  DAS: 'Simples Nacional (DAS)',
  IBS: 'IBS',
  CBS: 'CBS',
  IBSCBS: 'IBS/CBS',
  IS: 'Imposto Seletivo',
}
const tributoLabel = (codigo: string): string => TRIBUTO_LABEL[codigo] ?? codigo

const ANEXO_LABEL = (anexo: string | null): string => (anexo ? ` (Anexo ${anexo})` : '')

/** timestamptz → 'dd/mm/aaaa hh:mm' no fuso de Brasília (o servidor roda em UTC; local != UTC). */
function dataHora(iso: string | null | undefined): string {
  if (!iso) return '-'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '-'
  return d.toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  })
}

/** Número decimal do DTO → centavos inteiros. SÓ EXIBIÇÃO (o motor é quem calcula com Money). */
function centavos(s: string | null | undefined): number | null {
  if (s == null || s === '') return null
  const n = Number(s)
  return Number.isFinite(n) ? Math.round(n * 100) : null
}

/** Soma de exibição de duas grandezas já fechadas pelo motor (usada só na caixa B2C). */
function somaBRL(a: string | undefined, b: string | undefined): string {
  const ca = centavos(a)
  const cb = centavos(b)
  if (ca == null && cb == null) return fmtBRL(null)
  return fmtBRL((((ca ?? 0) + (cb ?? 0)) / 100).toFixed(2))
}

/** Coluna de ano que o snapshot não trouxe: E4 — sai '—' + motivo, jamais R$ 0,00. */
const colunaAusente = (ano: number): ColunaDTO => ({
  lado: 'reforma',
  ano,
  erro: true,
  motivo: 'este ano não foi calculado neste estudo',
})

const ehAnoTeste = (aviso: string): boolean => aviso.trim().toLowerCase().startsWith('ano-teste')

export interface EmitidoPor {
  nome: string
  email: string
}

// ──────────────────────────────────────────────────────────────────────────────────────────────────
export async function montarPdfPrecificacao(
  detalhe: CasoDetalhe,
  emitidoPor: EmitidoPor,
): Promise<Uint8Array> {
  const { jsPDF: JsPDF } = await import('jspdf')
  const autoTableMod = await import('jspdf-autotable')
  const autoTable = (autoTableMod.default ??
    (autoTableMod as unknown as { autoTable: typeof autoTableMod.default }).autoTable) as typeof autoTableMod.default

  const { caso, empresa } = detalhe
  const decisao = decidirSnapshot({
    temSnapshot: detalhe.ultimoResultado != null,
    desatualizado: detalhe.resultadoDesatualizado,
    engineVersion: detalhe.ultimoResultado?.engineVersion ?? null,
    engineAtual: ENGINE_VERSION_PRECO_OPERACAO,
    casoFoiCalculado: caso.input_hash != null,
  })
  // Simetria com o XLSX (§16.3): a rota gateia antes (409), e os DOIS exportadores recusam por conta
  // própria. Antes só o XLSX recusava — o PDF gerava documento a partir de um snapshot que o sistema
  // já havia recusado, inclusive com hash divergente (premissa viva ao lado de número velho).
  if (!decisao.podeExportar || !detalhe.ultimoResultado) {
    throw new SnapshotIndisponivelError(decisao.mensagemRecusa ?? 'Calcule o caso antes de exportar.')
  }
  const resultado: ResultadoDTO = detalhe.ultimoResultado

  // ── Colunas: casadas por ANO (E3) ───────────────────────────────────────────────────────────────
  // A âncora FINAL é o último ano CALCULÁVEL, não 2033 fixo (§17.4). Com 2029-2033 bloqueados até o
  // Senado fixar as alíquotas, uma âncora fixa poria "—" no número de capa — e a peça inteira perderia
  // o motivo de existir. Quando o catálogo ganhar 2029+, a âncora volta a 2033 sozinha, sem deploy.
  const porAno = new Map<number, ColunaDTO>()
  for (const a of resultado.anos) if (a.ano != null) porAno.set(a.ano, a)
  const anoFinalDoc = anoAncoraFinal(resultado.anos) ?? ANO_ANCORA_FINAL
  for (const ano of [ANO_ANCORA_MEIO, anoFinalDoc]) if (!porAno.has(ano)) porAno.set(ano, colunaAusente(ano))
  const anosDoc = [...porAno.values()].sort((a, b) => (a.ano ?? 0) - (b.ano ?? 0))

  const cHoje = resultado.hoje
  const cMeio = porAno.get(ANO_ANCORA_MEIO) as ColunaDTO
  const cFinal = porAno.get(anoFinalDoc) as ColunaDTO
  const todas: ColunaDTO[] = [cHoje, ...anosDoc]

  // A ESPINHA — duas montagens sobre o MESMO `hoje`, então o Δ% é bit a bit o mesmo (E5).
  const linhasAncora = montarLinhasResultado([cHoje, cMeio, cFinal])
  const linhasTodas = montarLinhasResultado(todas)
  const porKey = new Map(linhasTodas.map((l) => [l.key, l]))
  const linhaDe = (key: string): LinhaResultado | undefined => porKey.get(key)

  const temOverride = todas.some((c) => (c.custo?.componentes ?? []).some((k) => k.override === true))
  const avisos = unicos(
    [
      ...resultado.avisos,
      ...todas.flatMap((c) => [...(c.avisos ?? []), ...(c.custo?.avisos ?? [])]),
    ]
      .map((a) => (a ?? '').trim())
      .filter((a) => a.length > 0),
  ).filter((a) => !ehAnoTeste(a))
  const seloAnoTeste = todas
    .flatMap((c) => c.avisos ?? [])
    .find(ehAnoTeste)

  // ── Documento ─────────────────────────────────────────────────────────────────────────────────
  const doc: jsPDF = new JsPDF({ format: 'a4', unit: 'pt', orientation: 'portrait' })
  registrarFontes(doc)
  doc.setProperties({ title: paraPapel(`Preço na Reforma Tributária — ${caso.nome}`), author: paraPapel(ORGANIZACAO_RELATORIO) })
  const W = doc.internal.pageSize.getWidth()
  const H = doc.internal.pageSize.getHeight()

  // O RODAPÉ É MEDIDO PRIMEIRO. Ele é o mesmo em todas as páginas, então a altura dele é o que sobra
  // de margem inferior para o corpo — e a tarja de motor antigo tem 192 caracteres, que a 6,5pt medem
  // 565pt contra 515pt de página útil. Desenhada numa linha só (o que se fazia aqui), ela saía cortada
  // na borda em TODAS as páginas: o aviso de "este número é velho" era justamente o que não se lia.
  const rodape = montarRodape(doc, W, decisao.tarja, resultado, emitidoPor)
  const MARGEM_INFERIOR = Math.max(
    MARGEM_INFERIOR_BASE,
    BASE_RODAPE + (rodape.length - 1) * LINHA_RODAPE + 8,
  )
  const LIMITE = H - MARGEM_INFERIOR - 6
  const finalY = (): number => (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 0
  let y = 0

  const espaco = (altura: number): void => {
    if (y + altura > LIMITE) {
      doc.addPage()
      y = TOPO_PAGINA
    }
  }
  const escrever = (
    texto: string,
    opts: { size?: number; cor?: Rgb; estilo?: 'normal' | 'bold' | 'italic'; salto?: number; fonte?: string } = {},
  ): void => {
    const size = opts.size ?? 9
    doc.setFont(opts.fonte ?? FONTE.corpo, opts.estilo ?? 'normal')
    doc.setFontSize(size)
    doc.setTextColor(...(opts.cor ?? GRAFITE))
    const linhas = doc.splitTextToSize(paraPapel(texto), W - 2 * M) as string[]
    const alturaLinha = size + 3
    for (const l of linhas) {
      espaco(alturaLinha)
      doc.text(l, M, y)
      y += alturaLinha
    }
    y += opts.salto ?? 6
  }
  // Título de seção: Lora (a serifa de leitura da marca) + fio azul fino — o "respiro" do manual.
  const titulo = (t: string): void => {
    espaco(40)
    y += 12
    doc.setFont(FONTE.secao, 'bold')
    doc.setFontSize(13)
    doc.setTextColor(...MARINHO)
    doc.text(paraPapel(t), M, y)
    y += 6
    doc.setDrawColor(...AZUL)
    doc.setLineWidth(0.8)
    doc.line(M, y, W - M, y)
    y += 15
  }
  const tabela = (opts: Parameters<typeof autoTable>[1]): void => {
    espaco(70)
    autoTable(doc, {
      margin: { left: M, right: M, bottom: MARGEM_INFERIOR, top: TOPO_PAGINA },
      startY: y,
      ...opts,
      // Vocabulário único das tabelas: Montserrat, fio fino da paleta, texto grafite.
      styles: { font: FONTE.corpo, lineColor: COR.fio, lineWidth: 0.4, cellPadding: 4.5, textColor: GRAFITE, ...opts?.styles },
      headStyles: { font: FONTE.corpo, fontStyle: 'bold', fillColor: MARINHO, textColor: 255, ...opts?.headStyles },
      alternateRowStyles: { fillColor: FUNDO_SUAVE, ...opts?.alternateRowStyles },
    })
    y = finalY() + 16
  }

  // ── 1. Faixa de marca ─────────────────────────────────────────────────────────────────────────
  // Faixa marinho com o logo BRANCO (versão para fundo de cor, manual pág. 7) — proporção preservada.
  {
    const FAIXA = 64
    doc.setFillColor(...MARINHO)
    doc.rect(0, 0, W, FAIXA, 'F')
    const lg = logo('logo-ramos-branco')
    const alturaLogo = 26
    doc.addImage(lg.dataUrl, 'PNG', M, (FAIXA - alturaLogo) / 2, alturaLogo * lg.proporcao, alturaLogo, 'logo-branco', 'FAST')
    doc.setTextColor(255, 255, 255)
    doc.setFont(FONTE.corpo, 'bold')
    doc.setFontSize(7)
    doc.text(paraPapel('ESTUDO DE PRECIFICAÇÃO'), W - M, FAIXA / 2 - 2, { align: 'right', charSpace: 1.1 })
    doc.setFont(FONTE.corpo, 'normal')
    doc.setTextColor(206, 216, 235)
    doc.text(paraPapel(`Cálculo de ${dataHora(resultado.calculatedAt)}`), W - M, FAIXA / 2 + 9, { align: 'right' })
  }
  // Título em FORUM (a letra de destaque da marca) — texto FIXO do sistema, nunca do usuário.
  doc.setFont(FONTE.titulo, 'normal')
  doc.setFontSize(25)
  doc.setTextColor(...MARINHO)
  doc.text(paraPapel('Preço na Reforma Tributária'), M, 104)
  doc.setFillColor(...AZUL)
  doc.rect(M, 112, 36, 2, 'F')

  y = 134
  escrever(
    [
      caso.nome,
      caso.unidade ? `por ${caso.unidade}` : null,
      caso.naturezas.map((n) => NATUREZA_LABEL[n]).join(' + '),
    ]
      .filter(Boolean)
      .join('  ·  '),
    { size: 11.5, cor: MARINHO, estilo: 'bold', salto: 3, fonte: FONTE.secao },
  )

  // ── 2. A quem se destina ──────────────────────────────────────────────────────────────────────
  escrever(
    [
      empresa?.nome_empresa ?? 'Empresa não identificada',
      empresa?.cnpj ? `CNPJ ${fmtCnpj(empresa.cnpj)}` : null,
      `${REGIME_LABEL[caso.regime_vendedor]}${ANEXO_LABEL(caso.simples_anexo)}`,
      `Cálculo de ${dataHora(resultado.calculatedAt)}`,
    ]
      .filter(Boolean)
      .join('  ·  '),
    { size: 8.5, cor: CINZA, salto: 14 },
  )

  // ── Tarja âmbar (motor antigo) — página 1, em destaque, e repetida no rodapé ───────────────────
  if (decisao.tarja) {
    const linhas = doc.splitTextToSize(paraPapelDoSistema(decisao.tarja), W - 2 * M - 16) as string[]
    const altura = linhas.length * 11 + 14
    espaco(altura + 6)
    doc.setFillColor(...AMBAR_FUNDO)
    doc.rect(M, y - 9, W - 2 * M, altura, 'F')
    doc.setTextColor(...AMBAR_TEXTO)
    doc.setFont(FONTE.corpo, 'bold')
    doc.setFontSize(8.5)
    let yy = y + 2
    for (const l of linhas) {
      doc.text(l, M + 8, yy)
      yy += 11
    }
    y = y + altura + 8
  }

  // ── Override humano do crédito (BR-104) — junto do número, nunca numa lista no fim ─────────────
  if (temOverride) {
    escrever(
      'Atenção: o crédito de uma ou mais compras deste estudo foi definido manualmente, e não derivado ' +
        'das regras do sistema. Confira essas linhas antes de usar o documento com o cliente.',
      { size: 8.5, cor: AMBAR_TEXTO, estilo: 'bold', salto: 10 },
    )
  }

  // ── 3. A frase — GERADA POR REGRA a partir do objetivo do caso. Caixa clara, fio azul no topo e a
  //       serifa de leitura da marca (Lora): é a frase que o cliente lê primeiro.
  {
    const frase = fraseDoObjetivo(caso.objetivo, cHoje, cFinal)
    doc.setFont(FONTE.secao, 'bold')
    doc.setFontSize(12.5)
    const linhas = doc.splitTextToSize(paraPapel(frase), W - 2 * M - 28) as string[]
    const altura = linhas.length * 17 + 22
    espaco(altura + 6)
    doc.setFillColor(...FUNDO_SUAVE)
    doc.rect(M, y - 12, W - 2 * M, altura, 'F')
    doc.setFillColor(...AZUL)
    doc.rect(M, y - 12, W - 2 * M, 2, 'F')
    doc.setTextColor(...MARINHO)
    let yy = y + 6
    for (const l of linhas) {
      doc.text(l, M + 14, yy)
      yy += 17
    }
    y = y + altura + 12
  }

  // ── 4. Os três números ────────────────────────────────────────────────────────────────────────
  // `b2c` e a terceira grandeza saem do bloco de propósito: a tabela "ano a ano" (item 7) usa as
  // MESMAS duas, e em B2C ela mostrava "Custo do comprador" — crédito que o consumidor final não tem.
  const b2c = caso.cliente_tipo === 'b2c'
  const terceira = b2c ? 'Tributos na nota' : 'Custo do seu cliente B2B, já descontado o crédito'
  const valorTerceira = (c: ColunaDTO): string =>
    b2c
      ? somaBRL(c.preco?.totalTributosNoPreco, c.preco?.totalTributosPorFora)
      : fmtBRL(c.comprador?.custoCompradorLiquido)
  const terceiraBase = (c: ColunaDTO): string | undefined =>
    b2c
      ? (() => {
          const ca = centavos(c.preco?.totalTributosNoPreco)
          const cb = centavos(c.preco?.totalTributosPorFora)
          return ca == null && cb == null ? undefined : (((ca ?? 0) + (cb ?? 0)) / 100).toFixed(2)
        })()
      : c.comprador?.custoCompradorLiquido
  {
    const linhaValores = (c: ColunaDTO): string[] => [
      fmtBRL(c.preco?.totalNota),
      fmtBRL(c.preco?.lucroUnitario),
      valorTerceira(c),
    ]
    const body: RowInput[] = [
      ['Hoje', ...linhaValores(cHoje)],
      // A MARCA de estimativa na CAPA (§16.7): é aqui que o leitor vê o número pela primeira vez, em
      // 13pt e em negrito. A legenda "(e)" existia só na página 2, o que deixava a capa — a parte que
      // sempre é lida — dizendo "R$ 230,91" com cara de fato apurado.
      [`Em ${anoFinalDoc} ${MARCA_ESTIMATIVA}`, ...linhaValores(cFinal)],
      [
        'Variação',
        deltaPct(cHoje.preco?.totalNota, cFinal.preco?.totalNota),
        deltaPct(cHoje.preco?.lucroUnitario, cFinal.preco?.lucroUnitario),
        deltaPct(terceiraBase(cHoje), terceiraBase(cFinal)),
      ],
    ].map((linha) => linha.map(paraPapel))

    tabela({
      head: [['', 'O que o seu cliente paga', 'O seu lucro por unidade', paraPapel(terceira)]],
      body,
      theme: 'grid',
      headStyles: { fillColor: MARINHO, textColor: 255, fontStyle: 'bold', fontSize: 7.5, halign: 'center' },
      bodyStyles: { halign: 'center', textColor: AZUL, fontSize: 14, fontStyle: 'bold', cellPadding: 7 },
      columnStyles: { 0: { cellWidth: 62, halign: 'left', fontSize: 8, fontStyle: 'normal', textColor: CINZA } },
      didParseCell: (data: CellHookData) => {
        if (data.section !== 'body') return
        if (data.row.index === 2) {
          data.cell.styles.fontSize = 9
          data.cell.styles.textColor = CINZA
        }
      },
    })
    escrever(NOTA_ESTIMATIVA, { size: 7.5, cor: AMBAR_TEXTO, salto: 2 })
  }

  // ── 5. A conta lado a lado — HOJE · 2027 · 2033 (a ESPINHA) ───────────────────────────────────
  const ancoras = [cHoje, cMeio, cFinal]
  titulo('A conta, por unidade')
  tabela({
    head: [['', ...ancoras.map(rotuloColuna)].map(paraPapel)],
    body: linhasAncora.map((l): RowInput =>
      l.separador
        ? [paraPapelDoSistema(textoDoRotulo(l, GLIFO_ASCII)), '', '', '']
        : [paraPapelDoSistema(textoDoRotulo(l, GLIFO_ASCII)), ...ancoras.map((c) => celulaEmTexto(l, c))],
    ),
    theme: 'grid',
    headStyles: { fillColor: MARINHO, textColor: 255, fontSize: 8, halign: 'right' },
    bodyStyles: { fontSize: 8, textColor: GRAFITE },
    columnStyles: { 0: { halign: 'left', cellWidth: 190 }, 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' } },
    didParseCell: (data: CellHookData) => {
      if (data.section === 'head') {
        if (data.column.index === 0) data.cell.styles.halign = 'left'
        return
      }
      const l = linhasAncora[data.row.index]
      if (!l) return
      if (l.separador) {
        data.cell.styles.fillColor = FUNDO_SUAVE
        data.cell.styles.fontStyle = 'bold'
        return
      }
      if (l.enfase === 'total') {
        data.cell.styles.fontStyle = 'bold'
        data.cell.styles.fontSize = 9.5
        data.cell.styles.textColor = MARINHO
        data.cell.styles.fillColor = COR.fundoDestaque
      } else if (l.enfase === 'forte' || l.enfase === 'media') {
        data.cell.styles.fontStyle = 'bold'
      } else if (l.enfase === 'secundaria') {
        data.cell.styles.textColor = CINZA
      }
    },
  })
  for (const c of ancoras) {
    if (c.erro) {
      escrever(paraPapelDoSistema(`${rotuloAno(c)}: ${c.motivo ?? 'coluna indisponível neste cálculo'}.`), { size: 8, salto: 2 })
    }
  }
  if (b2c) {
    // O bloco "Comprador (B2B)" vem da ESPINHA e as suas keys são contrato (AC-501): elas não somem do
    // papel. O que faltava era dizer POR QUE estão ali num estudo de venda ao consumidor final.
    escrever(
      'Esta venda é a CONSUMIDOR FINAL (B2C): quem compra não aproveita crédito de tributo nenhum, ' +
        'então o custo dele é o total da nota — as linhas de comprador acima existem só para comparação.',
      { size: 8, salto: 2 },
    )
  }

  // ── 6. O ano de virada — TÍTULO e prosa derivados do sinal ────────────────────────────────────
  titulo(tituloDoAnoDeVirada(cHoje, cMeio, b2c))
  for (const p of prosaDoAnoDeVirada(cHoje, cMeio, cFinal, linhaDe('delta'), b2c)) {
    escrever(paraPapelDoSistema(p), { size: 9, cor: MARINHO, salto: 4 })
  }

  // ── 7. Ano a ano até 2033 ─────────────────────────────────────────────────────────────────────
  titulo(`Ano a ano até ${ANO_ANCORA_FINAL}`) // a TABELA mostra a transição inteira, inclusive os anos bloqueados (com o motivo)
  {
    const lTotal = linhaDe('total-nota')
    const lDelta = linhaDe('delta')
    const lLucro = linhaDe('lucro')
    const lComprador = linhaDe('custo-comprador')
    tabela({
      head: [
        // Em B2C a quarta coluna é a MESMA grandeza da terceira caixa da capa: não existe crédito a
        // descontar, e "custo do comprador" ali seria o total da nota com outro nome.
        ['Ano', 'Total da nota', 'Variação vs hoje', 'Lucro por unidade', b2c ? 'Tributos na nota' : 'Custo do comprador'].map(paraPapel),
      ],
      body: anosDoc.map((c): RowInput => {
        const selo = c.ano === 2026 && seloAnoTeste ? `\n${seloAnoTeste}` : ''
        const motivo = c.erro ? `\n(${c.motivo ?? 'não calculado'})` : ''
        return [
          paraPapelDoSistema(`${rotuloColuna(c)}${selo}${motivo}`),
          lTotal ? celulaEmTexto(lTotal, c) : '-',
          lDelta ? celulaEmTexto(lDelta, c) : '-',
          lLucro ? celulaEmTexto(lLucro, c) : '-',
          b2c ? paraPapel(valorTerceira(c)) : lComprador ? celulaEmTexto(lComprador, c) : '-',
        ]
      }),
      theme: 'striped',
      headStyles: { fillColor: MARINHO, textColor: 255, fontSize: 8 },
      bodyStyles: { fontSize: 8, textColor: GRAFITE },
      columnStyles: {
        0: { cellWidth: 132 },
        1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' },
      },
    })
  }

  // ── 8. Quebra por item do orçamento (só quando a operação é mista) ────────────────────────────
  if ((cHoje.porParcela ?? []).length > 0) {
    titulo('Quebra por item do orçamento')
    escrever(
      'Cada item da proposta tem a sua própria tributação. A soma destes itens é o total da nota das ' +
        'tabelas acima.',
      { size: 8.5, salto: 4 },
    )
    const itensFinal = new Map((cFinal.porParcela ?? []).map((p) => [p.ordem, p]))
    tabela({
      head: [
        ['Item', 'Natureza', 'Total hoje', `Total em ${anoFinalDoc}`, 'Variação'].map(paraPapel),
      ],
      body: (cHoje.porParcela ?? []).map((p): RowInput => {
        const noFinal = itensFinal.get(p.ordem)
        const totalHoje = p.coluna.preco?.totalNota
        const totalFinal = noFinal && !noFinal.coluna.erro ? noFinal.coluna.preco?.totalNota : undefined
        return [
          paraPapel(p.descricao),
          paraPapel(NATUREZA_LABEL[p.natureza]),
          paraPapel(fmtBRL(totalHoje)),
          paraPapel(noFinal ? fmtBRL(totalFinal) : fmtBRL(null)),
          paraPapel(totalFinal ? deltaPct(totalHoje, totalFinal) : fmtBRL(null)),
        ]
      }),
      theme: 'grid',
      headStyles: { fillColor: MARINHO, textColor: 255, fontSize: 8 },
      bodyStyles: { fontSize: 8, textColor: GRAFITE },
      columnStyles: { 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' } },
    })
  }

  // ── 9. Sobre estes números (premissas + lei × estimativa + avisos) ────────────────────────────
  titulo('Sobre estes números')
  {
    const p = premissasEfetivas(caso)
    const marca = (assumido: boolean): string =>
      assumido ? ' (assumido pelo sistema; não informado no caso)' : ' (informado no caso)'
    tabela({
      head: [['Premissa do cálculo', 'Valor usado'].map(paraPapel)],
      body: [
        [
          'Município de destino (IBS)',
          `${p.municipioIbge.valor}${p.municipioIbge.assumido ? ` — ${MUNICIPIO_PADRAO_LABEL}` : ''}${marca(p.municipioIbge.assumido)}`,
        ],
        [
          'Classificação tributária de IBS/CBS',
          `${p.cClassTrib.valor} — tributação integral, sem benefício${marca(p.cClassTrib.assumido)}`,
        ],
        [
          'Situação tributária (CST) de IBS/CBS',
          `${p.cstIbsCbs.valor} — tributação integral${marca(p.cstIbsCbs.assumido)}`,
        ],
        ['Tipo de cliente', caso.cliente_tipo === 'b2c' ? 'Consumidor final (B2C)' : 'Empresa (B2B)'],
      ].map((linha) => linha.map(paraPapel)),
      theme: 'grid',
      headStyles: { fillColor: MARINHO, textColor: 255, fontSize: 8 },
      bodyStyles: { fontSize: 8, textColor: GRAFITE },
      columnStyles: { 0: { cellWidth: 190 } },
    })

    escrever(
      paraPapelDoSistema(prosaDoQueEhLei(cHoje, anosDoc)),
      { size: 8.5, cor: MARINHO, salto: 4 },
    )
    // §17.3 — a separação que o leitor precisa fazer, e que mudou de natureza em 15-set: parte do
    // número de 2027-2028 é DIREITO POSTO (o IBS da Constituição) e parte é PREMISSA (a CBS). Dizer
    // "tudo estimativa" subestima o que já é lei; dizer "tudo oficial" vende premissa como norma.
    escrever(
      `O que ainda é ESTIMATIVA (colunas marcadas com "${MARCA_ESTIMATIVA}", de ${ANO_ANCORA_MEIO} em diante): ` +
        `${aliquotasDeReferencia(anosDoc)}. A alíquota de referência de IBS e CBS ainda NÃO foi fixada: quem a ` +
        'fixa é o Senado Federal, e o prazo legal para a CBS de 2027 é 15/12/2026. Em 2027 e 2028 a parcela ' +
        'ESTADUAL e MUNICIPAL do IBS é a da Constituição (ADCT art. 127) e não depende dessa fixação; a CBS ' +
        'desses dois anos é CENÁRIO, adotado pelo escritório a partir da estimativa oficial mais recente ' +
        '(Resolução CGIBS nº 14, de 29/07/2026) e reduzido em 0,1 ponto conforme a LC 214/2025, art. 347. ' +
        `Cálculo de ${dataHora(resultado.calculatedAt)} — se a alíquota mudar, estes valores mudam junto.`,
      { size: 8.5, cor: AMBAR_TEXTO, salto: 6 },
    )

    if (avisos.length > 0) {
      escrever('Observações do cálculo:', { size: 8.5, cor: MARINHO, estilo: 'bold', salto: 2 })
      // Aviso do MOTOR: texto do sistema, e é aqui que o '(BR-104)' do override é raspado.
      for (const a of avisos) escrever(paraPapelDoSistema(`- ${a}`), { size: 8, salto: 1 })
    }
  }

  // ── 10. Rodapé em TODAS as páginas (passe final) ──────────────────────────────────────────────
  // As linhas já vêm quebradas na LARGURA DA PÁGINA (`montarRodape`, lá em cima) e são desenhadas de
  // baixo para cima: a última encosta em BASE_RODAPE e a pilha cresce para dentro do espaço que
  // MARGEM_INFERIOR reservou. Foi assim que a tarja deixou de sair cortada.
  const total = doc.getNumberOfPages()
  const lgPagina = logo('logo-ramos-navy')
  for (let p = 1; p <= total; p++) {
    doc.setPage(p)
    if (p > 1) {
      // Cabeçalho discreto: logo em cor sólida sobre branco (manual pág. 7) + fio fino.
      const alturaLogo = 15
      doc.addImage(lgPagina.dataUrl, 'PNG', M, 26, alturaLogo * lgPagina.proporcao, alturaLogo, 'logo-pagina', 'FAST')
      doc.setFont(FONTE.corpo, 'normal')
      doc.setFontSize(7)
      doc.setTextColor(...CINZA)
      doc.text(paraPapel(`Preço na Reforma Tributária · ${caso.nome}`), W - M, 37, { align: 'right', maxWidth: W - 2 * M - 120 })
      doc.setDrawColor(...COR.fio)
      doc.setLineWidth(0.5)
      doc.line(M, 48, W - M, 48)
    }
    // Fio acima do rodapé, em todas as páginas.
    doc.setDrawColor(...COR.fio)
    doc.setLineWidth(0.5)
    doc.line(M, H - BASE_RODAPE - (rodape.length - 1) * LINHA_RODAPE - 9, W - M, H - BASE_RODAPE - (rodape.length - 1) * LINHA_RODAPE - 9)
    doc.setFont(FONTE.corpo, 'normal')
    doc.setFontSize(6.5)
    rodape.forEach((linha, i) => {
      const y = H - BASE_RODAPE - (rodape.length - 1 - i) * LINHA_RODAPE
      doc.setTextColor(...(linha.cor === 'ambar' ? AMBAR_TEXTO : CINZA))
      doc.text(linha.texto, M, y)
    })
    doc.setTextColor(...CINZA)
    doc.text(paraPapel(`Página ${p} de ${total}`), W - M, H - BASE_RODAPE, { align: 'right' })
  }

  return new Uint8Array(doc.output('arraybuffer') as ArrayBuffer)
}

// ── O rodapé ──────────────────────────────────────────────────────────────────────────────────────
interface LinhaRodape {
  texto: string
  cor: 'ambar' | 'cinza'
}

/**
 * Quebra o rodapé nas linhas que CABEM na página, e devolve na ordem de cima para baixo. Medir antes de
 * desenhar é o que permite reservar a margem inferior certa: a tarja de motor antigo mede ~565pt a
 * 6,5pt contra 515pt úteis, e numa linha só ela era cortada pela borda em todas as páginas.
 * A última linha (emissão) divide a faixa com o "Página X de Y", por isso é quebrada mais estreita.
 */
function montarRodape(
  doc: jsPDF,
  W: number,
  tarja: string | null,
  resultado: ResultadoDTO,
  emitidoPor: EmitidoPor,
): LinhaRodape[] {
  doc.setFont(FONTE.corpo, 'normal')
  doc.setFontSize(6.5)
  const largura = W - 2 * M
  const quebrar = (texto: string, reserva = 0): string[] =>
    doc.splitTextToSize(texto, largura - reserva) as string[]

  const auditoria = [
    `Cálculo ${resultado.engineVersion ?? 'versão desconhecida'}`,
    `registro ${resultado.id}`,
    `entrada ${resultado.inputHash.slice(0, 8)}`,
    `calculado em ${dataHora(resultado.calculatedAt)}`,
  ].join('  ·  ')
  const emissao = `Emitido por ${emitidoPor.nome || emitidoPor.email || 'usuário'} em ${dataHora(new Date().toISOString())}`

  return [
    ...(tarja ? quebrar(paraPapelDoSistema(tarja)).map((t): LinhaRodape => ({ texto: t, cor: 'ambar' })) : []),
    ...quebrar(paraPapel(DISCLAIMER)).map((t): LinhaRodape => ({ texto: t, cor: 'cinza' })),
    ...quebrar(paraPapel(auditoria)).map((t): LinhaRodape => ({ texto: t, cor: 'cinza' })),
    ...quebrar(paraPapel(emissao), LARGURA_PAGINACAO).map((t): LinhaRodape => ({ texto: t, cor: 'cinza' })),
  ]
}

// ── Rótulos de coluna e leitura da espinha ────────────────────────────────────────────────────────
/** Marca de estimativa das colunas de 2027 em diante (§16.7) — ASCII, cabe na WinAnsi. */
const MARCA_ESTIMATIVA = '(e)'
/** A legenda da marca, impressa JUNTO das caixas de capa — não só na página das premissas. */
/**
 * §17: a redação anterior ("vem do ambiente piloto da Receita") ficou FALSA em 15-set-2026. A
 * Calculadora parou de devolver a alíquota de 2027 em diante e passou a exigir que o chamador a
 * informe — o número dessas colunas deixou de ser da Receita e passou a ser premissa do escritório. E a parte
 * do IBS de 2027-2028 não é nem estimativa: é a alíquota da Constituição (ADCT art. 127).
 * Sem percentual literal aqui: os valores usados aparecem na tabela, vindos do snapshot (REQ-010).
 */
const NOTA_ESTIMATIVA =
  `${MARCA_ESTIMATIVA} As alíquotas de IBS e CBS de ${ANO_ANCORA_MEIO} em diante ainda NÃO foram fixadas ` +
  'pelo Senado Federal (prazo legal: 15/12/2026). Veja "Sobre estes números".'

function rotuloAno(c: ColunaDTO): string {
  return c.lado === 'hoje' ? 'Hoje' : String(c.ano ?? '')
}

function rotuloColuna(c: ColunaDTO): string {
  const base = rotuloAno(c)
  return c.lado === 'hoje' || (c.ano ?? 0) < ANO_ANCORA_MEIO ? base : `${base} ${MARCA_ESTIMATIVA}`
}

/**
 * Uma célula da espinha em texto de papel: glifo ASCII + valor + sufixo, com o detalhe em sublinhas.
 *
 * Vai por `paraPapelDoSistema`, e NÃO pelo encoding puro, porque o conteúdo da célula é inteiramente
 * gerado pelo sistema — em particular o `detalhe`, que é a quebra dos créditos e cujas sublinhas têm
 * como rótulo a CHAVE de `creditosPorTributo`. Com o encoding puro, um crédito de IBS/CBS chegava ao
 * papel do cliente como a string `IBSCBS R$ 27,00`: chave de dicionário do motor vazando para a peça
 * comercial, que é exatamente o que o §16.1 proíbe. (Achado ao LER o PDF gerado, não por teste — por
 * isso existe o AC abaixo.)
 */
function celulaEmTexto(l: LinhaResultado, c: ColunaDTO): string {
  const cel = l.celula(c)
  const partes = [textoDaCelula(cel, GLIFO_ASCII), ...(cel.detalhe ?? [])]
  return paraPapelDoSistema(partes.join('\n'))
}

// ── A prosa, gerada por regra ─────────────────────────────────────────────────────────────────────
/** 'cai de X para Y' / 'sobe de X para Y' / 'fica em X' — o verbo sai do SINAL, nunca do redator. */
function movimento(de: string | undefined, para: string | undefined): string {
  const a = centavos(de)
  const b = centavos(para)
  if (a == null || b == null) return `parte de ${fmtBRL(de)}`
  if (b < a) return `cai de ${fmtBRL(de)} para ${fmtBRL(para)}`
  if (b > a) return `sobe de ${fmtBRL(de)} para ${fmtBRL(para)}`
  return `fica em ${fmtBRL(de)}`
}

/**
 * A única linha que o empresário lê se ler uma só (§16.4 item 3). Escolhida pelo OBJETIVO do caso —
 * nunca digitada, e nunca com o nome interno do objetivo no papel.
 */
function fraseDoObjetivo(objetivo: string, cHoje: ColunaDTO, cFinal: ColunaDTO): string {
  if (cFinal.erro || !cFinal.preco || !cHoje.preco) {
    return (
      `Hoje o total desta nota é ${fmtBRL(cHoje.preco?.totalNota)} por unidade. A coluna de ${ANO_ANCORA_FINAL} ` +
      'não pôde ser calculada neste estudo — veja o motivo na tabela ano a ano.'
    )
  }
  const lucro = movimento(cHoje.preco.lucroUnitario, cFinal.preco.lucroUnitario)
  const total = movimento(cHoje.preco.totalNota, cFinal.preco.totalNota)
  const variacaoTotal = deltaPct(cHoje.preco.totalNota, cFinal.preco.totalNota)
  const totalComVariacao = variacaoTotal === '—' ? total : `${total} (${variacaoTotal})`
  switch (objetivo) {
    case 'keep_margin_percent': {
      // A MORAL ("manter a margem em percentual não mantém o lucro em reais") só pode ser dita quando o
      // lucro de fato CAI. No caso Simples de produção o lucro é R$ 0,00 em todos os anos: a frase saía
      // "o lucro fica em R$ 0,00 ... : manter a margem não mantém o lucro", desmentida pelos números da
      // caixa logo abaixo, e calava o único fato real do caso — o total da nota, que SOBE 25%.
      const de = centavos(cHoje.preco.lucroUnitario)
      const para = centavos(cFinal.preco.lucroUnitario)
      const margem = fmtPct(cHoje.preco.margemSobrePrecoEconomicoPct)
      if (de != null && para != null && para < de) {
        return (
          `Mantendo a sua margem de ${margem}, o lucro deste produto ${lucro} por unidade até ` +
          `${ANO_ANCORA_FINAL}: manter a margem em percentual não mantém o lucro em reais.`
        )
      }
      return (
        `Mantendo a sua margem, o seu lucro ${lucro} por unidade até ${ANO_ANCORA_FINAL} — o que muda é o ` +
        `total da nota, que ${totalComVariacao}: é o seu cliente quem paga essa diferença.`
      )
    }
    case 'keep_price':
      // O que este objetivo mantém é o preço ECONÔMICO — o que fica com o vendedor. O total da nota
      // NÃO é mantido: os tributos por fora somam em cima dele, e em 2033 IBS/CBS estão inteiros por
      // fora. Dizer "R$ X na nota" era anunciar como fixo justamente o número que mais muda — e a
      // caixa de capa, duas linhas abaixo, já mostrava outro.
      return (
        `Mantendo o preço que fica com você, ${fmtBRL(cHoje.preco.precoEconomico)} por unidade, o total da ` +
        `nota — o que o seu cliente paga — ${totalComVariacao} até ${ANO_ANCORA_FINAL}, porque os tributos ` +
        `somam por fora do seu preço. O seu lucro ${lucro} por unidade.`
      )
    case 'keep_invoice_total':
      // 6i: aqui o fixo é o que o cliente paga; IBS e CBS saem de dentro, e o que muda é o que sobra
      return (
        `Mantendo o total da nota em ${fmtBRL(cHoje.preco.totalNota)} — o que o seu cliente paga —, o seu lucro ` +
        `${lucro} por unidade até ${ANO_ANCORA_FINAL}: o IBS e a CBS saem de dentro desse valor.`
      )
    case 'keep_unit_profit':
      return (
        `Para manter o seu lucro de ${fmtBRL(cHoje.preco.lucroUnitario)} por unidade, o total da nota ` +
        `${totalComVariacao} até ${ANO_ANCORA_FINAL}.`
      )
    default:
      return `Até ${ANO_ANCORA_FINAL} o total desta nota ${totalComVariacao} e o seu lucro ${lucro} por unidade.`
  }
}

/**
 * O TÍTULO do ano de virada sai do SINAL, como o resto da prosa (§16.4 item 6). "Por que 2027 já dói"
 * era fixo e podia ser desmentido pela própria seção: quando o total da nota e o custo do comprador
 * CAEM em 2027, o papel anunciava uma dor que os seus próprios números negavam.
 */
function tituloDoAnoDeVirada(cHoje: ColunaDTO, cMeio: ColunaDTO, b2c: boolean): string {
  if (cMeio.erro || !cMeio.preco) return `O que muda em ${ANO_ANCORA_MEIO}`
  const sobe = (de: string | undefined, para: string | undefined): boolean => {
    const a = centavos(de)
    const b = centavos(para)
    return a != null && b != null && b > a
  }
  const doi =
    sobe(cHoje.preco?.totalNota, cMeio.preco.totalNota) ||
    (!b2c && sobe(cHoje.comprador?.custoCompradorLiquido, cMeio.comprador?.custoCompradorLiquido))
  return doi ? `Por que ${ANO_ANCORA_MEIO} já dói` : `O que muda em ${ANO_ANCORA_MEIO}`
}

/** Lista 'ICMS (17,00%)' a partir das regras da coluna — REQ-010: alíquota nenhuma é literal. */
function listaDeRegras(c: ColunaDTO, codigos: string[]): string {
  const regras = (c.regras ?? []).filter((r) => codigos.includes(r.codigo))
  if (regras.length === 0) return codigos.map(tributoLabel).join(', ')
  return regras
    .map((r) => `${tributoLabel(r.codigo)} ${r.aliquotaPct}% ${r.modo === 'INCLUDED' ? '(por dentro do preço)' : '(por fora)'}`)
    .join(', ')
}

/**
 * "Por que 2027 já dói" (§16.4 item 6): o Δ% do total, os tributos que saem/entram/permanecem — lidos
 * de `regras[]`, separados por `modo` — e o sinal do custo do comprador, NOMEADO quando sobe. É a única
 * frase que agenda a conversa seguinte, e é ela que explica por que o cliente do cliente reclama antes
 * de o preço cair.
 */
function prosaDoAnoDeVirada(
  cHoje: ColunaDTO,
  cMeio: ColunaDTO,
  cFinal: ColunaDTO,
  linhaDelta: LinhaResultado | undefined,
  b2c: boolean,
): string[] {
  if (cMeio.erro || !cMeio.preco) {
    return [
      `A coluna de ${ANO_ANCORA_MEIO} não pôde ser calculada neste estudo` +
        `${cMeio.motivo ? `: ${cMeio.motivo}` : ''}.`,
    ]
  }
  const out: string[] = []
  const delta = linhaDelta ? textoDaCelula(linhaDelta.celula(cMeio), GLIFO_ASCII) : deltaPct(cHoje.preco?.totalNota, cMeio.preco.totalNota)
  out.push(
    `Em ${ANO_ANCORA_MEIO} o total da nota ${movimento(cHoje.preco?.totalNota, cMeio.preco.totalNota)} ` +
      `(${delta}) — e esse é o primeiro ano em que o cliente sente a mudança.`,
  )

  const deHoje = unicos((cHoje.regras ?? []).map((r) => r.codigo))
  const doAno = unicos((cMeio.regras ?? []).map((r) => r.codigo))
  const saem = deHoje.filter((cod) => !doAno.includes(cod))
  const entram = doAno.filter((cod) => !deHoje.includes(cod))
  const ficam = doAno.filter((cod) => deHoje.includes(cod))
  const partes: string[] = []
  if (saem.length > 0) partes.push(`saem ${listaDeRegras(cHoje, saem)}`)
  if (entram.length > 0) partes.push(`entram ${listaDeRegras(cMeio, entram)}`)
  if (ficam.length > 0) partes.push(`permanecem ${listaDeRegras(cMeio, ficam)}`)
  if (partes.length > 0) out.push(`O que muda na nota: ${partes.join('; ')}.`)

  if (b2c) {
    // Consumidor final não credita nada: falar do "custo líquido já descontado o crédito" dele seria
    // descrever um alívio que não existe. O que muda para ele é o tributo dentro da nota.
    const tribHoje = somaBRL(cHoje.preco?.totalTributosNoPreco, cHoje.preco?.totalTributosPorFora)
    const tribMeio = somaBRL(cMeio.preco?.totalTributosNoPreco, cMeio.preco?.totalTributosPorFora)
    out.push(
      `Como a venda é a consumidor final, não há crédito a aproveitar: o tributo desta nota sai de ` +
        `${tribHoje} para ${tribMeio} em ${ANO_ANCORA_MEIO}, e quem paga a diferença inteira é quem compra.`,
    )
    return out
  }

  const compHoje = cHoje.comprador?.custoCompradorLiquido
  const compMeio = cMeio.comprador?.custoCompradorLiquido
  const a = centavos(compHoje)
  const b = centavos(compMeio)
  if (a != null && b != null) {
    const variacao = deltaPct(compHoje, compMeio)
    if (b > a) {
      const final = cFinal.erro ? null : cFinal.comprador?.custoCompradorLiquido
      out.push(
        `Atenção ao seu cliente empresa: o custo líquido dele, já descontado o crédito, SOBE de ` +
          `${fmtBRL(compHoje)} para ${fmtBRL(compMeio)} (${variacao}) em ${ANO_ANCORA_MEIO}` +
          `${final ? `, antes de cair para ${fmtBRL(final)} em ${ANO_ANCORA_FINAL}` : ''}. ` +
          'É neste ano que ele vai pedir desconto, mesmo com a reforma "barateando" no fim.',
      )
    } else {
      out.push(
        `Para o seu cliente empresa, o custo líquido já descontado o crédito ${movimento(compHoje, compMeio)} ` +
          `(${variacao}) em ${ANO_ANCORA_MEIO}.`,
      )
    }
  }
  return out
}

/**
 * Percentual pt-BR do DTO ('17,00') em número — só para COMPARAR alíquotas entre colunas.
 * Delega ao `numeroPtBr` do `format.ts`, a inversa única do `fmtBRL`/`fmtPct`: um segundo parser do
 * mesmo formato foi exatamente o que produziu o defeito do dinheiro negativo na planilha.
 */
const pctNumero = (s: string | null | undefined): number | null => numeroPtBr(s)

/**
 * Junta 'a', 'b' e 'c' em 'a, b e c'. Quando alguma parte já tem vírgula dentro (a escada de um tributo
 * traz 'a partir de X, até a extinção em Y'), a lista passa a separar por ponto-e-vírgula: senão as
 * duas vírgulas se confundem e a frase perde o limite entre um tributo e o seguinte.
 */
function comE(partes: string[]): string {
  if (partes.length <= 1) return partes[0] ?? ''
  const sep = partes.some((p) => p.includes(',')) ? '; ' : ', '
  return `${partes.slice(0, -1).join(sep)}${sep}e ${partes[partes.length - 1]}`
}

/**
 * "O que já é LEI" (§16.7) DERIVADO das `regras[]` do snapshot. Era texto fixo citando a escada do ICMS
 * e o fim de PIS/Cofins — e num caso de SERVIÇO PURO, que só tem ISS, o papel afirmava a transição de
 * dois tributos que não aparecem em lugar nenhum do cálculo. Aqui cada tributo é lido do próprio
 * snapshot: o ANO em que a alíquota começa a cair e o ANO em que ele deixa de existir saem dos dados,
 * nunca de uma constante (REQ-010 vale para o papel).
 */
function prosaDoQueEhLei(cHoje: ColunaDTO, anos: ColunaDTO[]): string {
  const uteis = anos.filter((c) => !c.erro && (c.regras ?? []).length > 0)
  const deHoje = (cHoje.regras ?? []).filter((r) => r.codigo !== 'IBS' && r.codigo !== 'CBS' && r.codigo !== 'IBSCBS')
  const partes: string[] = []

  for (const regra of deHoje) {
    const base = pctNumero(regra.aliquotaPct)
    const label = tributoLabel(regra.codigo)
    const anoQueda = uteis.find((c) => {
      const r = (c.regras ?? []).find((x) => x.codigo === regra.codigo)
      const v = pctNumero(r?.aliquotaPct)
      return r != null && base != null && v != null && v < base
    })?.ano
    const anoSaida = uteis.find((c) => !(c.regras ?? []).some((x) => x.codigo === regra.codigo))?.ano
    if (anoQueda != null && anoSaida != null) {
      partes.push(`a redução gradual do ${label} a partir de ${anoQueda}, até a extinção em ${anoSaida}`)
    } else if (anoSaida != null) {
      partes.push(`o fim do ${label} em ${anoSaida}`)
    } else if (anoQueda != null) {
      partes.push(`a redução gradual do ${label} a partir de ${anoQueda}`)
    }
  }

  if (partes.length === 0) {
    return (
      'O que já é LEI: as regras de transição aplicadas neste estudo estão fixadas na Emenda ' +
      'Constitucional 132 e no catálogo versionado do sistema, cada uma com a sua versão publicada.'
    )
  }
  return (
    `O que já é LEI: ${comE(partes)}. Esses percentuais estão fixados na Emenda Constitucional 132 e no ` +
    'catálogo versionado do sistema.'
  )
}

/** 'IBS 18,50% e CBS 8,50%' — do snapshot, nunca literal (REQ-010). */
function aliquotasDeReferencia(anos: ColunaDTO[]): string {
  const codigos = ['IBS', 'CBS', 'IBSCBS']
  const coluna = [...anos]
    .reverse()
    .find((c) => !c.erro && (c.regras ?? []).some((r) => codigos.includes(r.codigo)))
  const regras = (coluna?.regras ?? []).filter((r) => codigos.includes(r.codigo))
  if (regras.length === 0) return 'a alíquota de referência de IBS e CBS usada no cálculo'
  const lista = regras.map((r) => `${tributoLabel(r.codigo)} ${r.aliquotaPct}%`)
  return lista.length === 1 ? lista[0] : `${lista.slice(0, -1).join(', ')} e ${lista[lista.length - 1]}`
}
