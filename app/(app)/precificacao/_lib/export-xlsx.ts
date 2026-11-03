// ──────────────────────────────────────────────────────────────────────────────────────────────────
// O XLSX — anexo do CONTADOR (spec v2 §16.5, fatia 5a-3).
//
// O PDF é peça de cliente; esta planilha é o rastro que a tela nunca mostrou: 9 colunas, as regras do
// catálogo com `ruleVersion`, o custo componente a componente crédito a crédito, e a memória inteira.
// Aqui o jargão PODE aparecer — quem abre este arquivo é quem vai conferir a conta.
//
// As cinco decisões deste módulo (as três primeiras são spec; as duas últimas são espaço que a spec
// deixou, e estão justificadas onde acontecem):
//
// X1 NADA É RECALCULADO (§16.1). Todo número vem do snapshot, e as LINHAS vêm da ESPINHA
//    (`montarLinhasResultado`) — a mesma função que desenha a tela e o PDF. Reimplementar a lista aqui
//    é reproduzir o modo de falha do §15.11: contrato quebrado na costura, tela dizendo um número e o
//    anexo dizendo outro.
//
// X2 DINHEIRO É NÚMERO, NUNCA STRING (AC-514). Uma célula de texto com 'R$ 291,12' é uma planilha que
//    não soma — e o contador que recebe o anexo vai somar. O mesmo vale para percentual. A espinha
//    devolve texto pt-BR já formatado (é o contrato dela, compartilhado com a tela e com o papel), então
//    a conversão de volta acontece AQUI, em `numeroPtBr`, e é exata: `fmtBRL` imprime 2 casas de um
//    decimal que já tem 2 casas — não há arredondamento a perder. Onde o texto não é número ('—', o
//    motivo de uma coluna em erro), a célula sai como TEXTO. Nunca 0 (§15.11 D1 / AC-512).
//
// X3 UMA ÚNICA FÓRMULA VIVA na pasta inteira (aba Decisão): volume × lucro/unidade, e a diferença entre
//    as duas. Nenhuma célula recalcula tributo, base ou alíquota — um segundo motor dentro do Excel
//    diverge do primeiro no dia seguinte, e quem vai levar a culpa é o número do sistema.
//
// X4 `sufixo` E `detalhe` DA CÉLULA VIRAM LINHAS PRÓPRIAS, recuadas, e NUMÉRICAS. A alternativa
//    (concatenar '(17,00%)' no texto da célula de dinheiro, ou abrir uma coluna vizinha por tributo)
//    perde nas duas pontas: concatenar reintroduz a string em célula de dinheiro que o X2 acabou de
//    proibir, e uma coluna vizinha por ano dobraria a planilha para 19 colunas e quebraria o
//    "9 colunas" que é contrato. Como linha própria, a alíquota vira uma SÉRIE comparável ao longo dos
//    9 anos — e a escada do ICMS (a coisa que o §16.7 chama de LEI) passa a ser visível como a série
//    que ela é, em vez de ficar escondida dentro de um parêntese de texto.
//
// X5 O SINAL VIAJA NO NÚMERO, não só no rótulo. A célula de créditos vem com `glifo: 'menos'` — na tela
//    o sinal é desenhado; numa planilha ele TEM de estar no valor, senão 'custo bruto + créditos' não
//    fecha com o custo líquido para quem selecionar as três células. O rótulo continua trazendo o
//    símbolo (aqui a acentuação é livre: XLSX é UTF-8, a restrição cp1252 é só do PDF).
//
// REQ-010: nenhuma alíquota literal neste arquivo — toda alíquota sai de `preco.tributos*[].aliquotaPct`
// e de `regras[].aliquotaPct`, pela espinha ou pelo DTO.
// ──────────────────────────────────────────────────────────────────────────────────────────────────
import 'server-only'
import ExcelJS from 'exceljs'

import { fmtCnpj, normalizeCnpj } from '@/lib/empresa/doc'
import { ORGANIZACAO_NOME } from '@/lib/marca/organizacao'
import { ENGINE_VERSION_PRECO_OPERACAO } from '@/lib/fiscal/motor/preco-operacao/colunas'
import { decidirSnapshot } from './export-estado'
import { SnapshotIndisponivelError } from './export-estado'
import {
  CLIENTE_TIPO_LABEL, fmtData, NATUREZA_LABEL, numeroPtBr, OBJETIVO_LABEL, REGIME_LABEL,
} from './format'
import { MUNICIPIO_PADRAO_LABEL, premissasEfetivas, type PremissaEfetiva } from './precificacao-run'
import {
  ANO_ANCORA_FINAL, ANO_ANCORA_MEIO, GLIFO_TELA, montarLinhasResultado, textoDoRotulo, unicos,
  type CelulaResultado, type EnfaseLinha,
} from './resultado-linhas'
import type { CasoDetalhe, ColunaDTO, ParcelaColunaDTO, ResultadoDTO } from './types'

// ── Paleta e formatos (molde `simulador-pj-clt/_lib/export-xlsx.ts`) ──────────────────────────────
// Paleta da marca do relatório (Manual da Marca da Contabilidade Ramos — lib/relatorio/marca.ts):
// marinho #15305F nas faixas de título, azul institucional #0E44A9 nos cabeçalhos de tabela.
const NAVY = 'FF15305F'
const TEAL = 'FF0E44A9'
const AMBAR = 'FFFDE68A'
const CINZA = 'FFF1F5F9'
const TEXTO_SUAVE = 'FF334155'
/** Fundo da ÚNICA célula que o leitor deve digitar (aba Decisão). Marcador do teste da entrada única. */
const ENTRADA_BG = 'FFFFF7CC'
const MOEDA = 'R$ #,##0.00'
/**
 * Percentual guardado como o número que a tela mostra (21,65), não como fração — a espinha já entregou
 * o percentual pronto e dividir por 100 aqui seria uma segunda decisão de arredondamento.
 * As duas casas extras são OPCIONAIS (`##`) de propósito: o DTO traz margens com 3 e 4 decimais
 * ('24,999', '21,5686', o DAS '2,836') e um formato de 2 casas fixas mostraria 25,00% onde a tela
 * mostra 24,999% — o valor da célula estaria certo e o que o contador LÊ estaria arredondado.
 */
const PERCENTUAL = '#,##0.00##"%"'
const FONTE = 'Arial'

/** Volume-semente da aba Decisão: só para a fórmula nascer mostrando um número. Não é premissa do
 *  cálculo, não sai do snapshot e está escrito ao lado da célula que o leitor deve substituir. */
const VOLUME_SEMENTE = 1000

const BORDA_FINA: ExcelJS.Borders = {
  top: { style: 'thin', color: { argb: TEXTO_SUAVE } },
  left: { style: 'thin', color: { argb: TEXTO_SUAVE } },
  bottom: { style: 'thin', color: { argb: TEXTO_SUAVE } },
  right: { style: 'thin', color: { argb: TEXTO_SUAVE } },
  diagonal: {},
}

/**
 * O erro de "este snapshot não pode virar documento" é o MESMO nos dois exportadores, então mora num
 * módulo só. Ele foi para `export-pdf.ts` porque é o único dos dois que não importa 'server-only' —
 * o contrário puxaria 'server-only' para dentro do PDF. Reexportado aqui para quem já o importava.
 */
// Reexportados para quem já os importava daqui (a rota e os testes): a DECLARAÇÃO mudou de casa,
// o ponto de uso não precisou mudar.
export { SnapshotIndisponivelError }
export { numeroPtBr }

// ── Conversão texto pt-BR → número (X2) ──────────────────────────────────────────────────────────

/** Decimal cru do DTO ('291.12') → número. null/vazio/lixo → null (nunca 0). */
function numeroDecimal(s: string | null | undefined): number | null {
  if (s == null || s === '') return null
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

/** X5: o valor da célula carrega o próprio sinal quando a espinha marcou a subtração. */
function numeroDaCelula(cel: CelulaResultado): number | null {
  const n = numeroPtBr(cel.valor)
  if (n == null) return null
  return cel.glifo === 'menos' ? -n : n
}

// ── A tabela do Comparativo, derivada da ESPINHA (X1) ────────────────────────────────────────────
type TipoValor = 'moeda' | 'percentual' | 'texto'

interface CelulaPlanilha {
  numero: number | null
  /** usado quando `numero` é null — '—', o motivo da coluna em erro, ou um detalhe que não é número */
  texto: string | null
}

interface LinhaPlanilha {
  key: string
  rotulo: string
  /** 1 = sublinha recuada (a alíquota e a quebra de créditos por tributo — X4) */
  nivel: 0 | 1
  enfase?: EnfaseLinha
  separador?: boolean
  tipo: TipoValor
  celulas: CelulaPlanilha[]
}

/**
 * O tipo da linha sai dos VALORES, não de uma lista de keys: '%' no fim ⇒ percentual, 'R$' no começo
 * ⇒ moeda. Assim uma linha nova na espinha não precisa ser cadastrada aqui.
 *
 * O SINAL entra no reconhecimento da moeda porque o Intl pt-BR o imprime ANTES do símbolo
 * ('-R$ 27,32'). Com a âncora em '^R$', uma linha cujas 9 colunas fossem todas negativas — o lucro de
 * um produto no vermelho, que é justamente o caso em que este documento decide alguma coisa — caía
 * inteira como TEXTO: sem numFmt, e sem somar no Excel.
 */
function tipoDosValores(textos: string[]): TipoValor {
  const uteis = textos.filter((t) => t !== '' && t !== '—')
  if (uteis.length === 0) return 'texto'
  if (uteis.some((t) => /%\s*$/.test(t))) return 'percentual'
  if (uteis.some((t) => /^[+-]?R\$/.test(t))) return 'moeda'
  return 'texto'
}

function celulaDeTexto(cel: CelulaResultado): CelulaPlanilha {
  const n = numeroDaCelula(cel)
  return n == null ? { numero: null, texto: cel.valor || null } : { numero: n, texto: null }
}

/** 'ICMS R$ 0,00' → { chave: 'ICMS', resto: 'R$ 0,00' }. O formato é definido na própria espinha. */
function partirDetalhe(d: string): { chave: string; resto: string } {
  const i = d.indexOf(' ')
  return i <= 0 ? { chave: d, resto: '' } : { chave: d.slice(0, i), resto: d.slice(i + 1) }
}

export function montarLinhasPlanilha(colunas: ColunaDTO[]): LinhaPlanilha[] {
  const out: LinhaPlanilha[] = []

  // AC-512: a coluna que veio em erro (Calculadora indisponível) diz POR QUE, e o resto dela sai '—'.
  // Uma linha só, no topo do corpo, e só quando há erro — repetir o motivo em 25 células seria ruído.
  if (colunas.some((c) => c.erro)) {
    out.push({
      key: 'coluna-indisponivel',
      rotulo: 'Coluna indisponível',
      nivel: 0,
      enfase: 'secundaria',
      tipo: 'texto',
      celulas: colunas.map((c) => ({ numero: null, texto: c.erro ? (c.motivo ?? 'coluna indisponível') : null })),
    })
  }

  for (const linha of montarLinhasResultado(colunas)) {
    if (linha.separador) {
      out.push({
        key: linha.key,
        rotulo: textoDoRotulo(linha, GLIFO_TELA),
        nivel: 0,
        separador: true,
        tipo: 'texto',
        celulas: colunas.map(() => ({ numero: null, texto: null })),
      })
      continue
    }

    const cels = colunas.map((c) => linha.celula(c))
    out.push({
      key: linha.key,
      rotulo: textoDoRotulo(linha, GLIFO_TELA),
      nivel: 0,
      enfase: linha.enfase,
      tipo: tipoDosValores(cels.map((c) => c.valor)),
      celulas: cels.map(celulaDeTexto),
    })

    // X4 — a alíquota (`sufixo`) como linha própria e NUMÉRICA: ao longo dos 9 anos ela é a série
    // que o §16.7 chama de LEI (a escada do ICMS), e série não mora dentro de parêntese de texto.
    if (cels.some((c) => c.sufixo)) {
      // o sufixo da espinha vem entre parênteses ('(17,00%)') porque na tela ele é aposto do valor;
      // aqui ele é o valor da linha, então os parênteses saem ANTES de decidir o tipo — senão o '%'
      // deixa de ser o último caractere e a linha inteira cai como texto, sem numFmt.
      const textos = cels.map((c) => (c.sufixo ?? '').replace(/^\(/, '').replace(/\)$/, ''))
      out.push({
        key: `${linha.key}::aliquota`,
        rotulo: 'alíquota',
        nivel: 1,
        enfase: 'secundaria',
        tipo: tipoDosValores(textos),
        celulas: textos.map((t) => {
          const n = numeroPtBr(t)
          return n == null ? { numero: null, texto: t || null } : { numero: n, texto: null }
        }),
      })
    }

    // X4 — a quebra de créditos por tributo (`detalhe`), uma linha por tributo, casada pela CHAVE
    // (nunca pelo índice do array: a ordem de `Object.entries` pode diferir entre colunas).
    if (cels.some((c) => c.detalhe && c.detalhe.length > 0)) {
      const mapas = cels.map((c) => {
        const m = new Map<string, string>()
        for (const d of c.detalhe ?? []) {
          const { chave, resto } = partirDetalhe(d)
          m.set(chave, resto || d)
        }
        return m
      })
      const chaves = unicos(mapas.flatMap((m) => Array.from(m.keys())))
      for (const chave of chaves) {
        const textos = mapas.map((m) => m.get(chave) ?? '')
        out.push({
          key: `${linha.key}::${chave}`,
          rotulo: chave,
          nivel: 1,
          enfase: 'secundaria',
          tipo: tipoDosValores(textos),
          celulas: textos.map((t) => {
            const n = numeroPtBr(t)
            // X5: a linha-mãe dos créditos é uma subtração; as sublinhas herdam o sinal dela.
            if (n == null) return { numero: null, texto: t || null }
            return { numero: linha.glifo === 'menos' ? -n : n, texto: null }
          }),
        })
      }
    }
  }

  return out
}

// ── Colunas do documento (E3: casadas por `ano`, nunca por índice) ───────────────────────────────
interface ColunaDoc {
  rotulo: string
  ano: number | null
  coluna: ColunaDTO
}

function colunasDoDocumento(resultado: ResultadoDTO): ColunaDoc[] {
  const anos = resultado.anos
    .filter((c): c is ColunaDTO & { ano: number } => typeof c.ano === 'number')
    .slice()
    .sort((a, b) => a.ano - b.ano)
  return [
    { rotulo: 'HOJE', ano: null, coluna: resultado.hoje },
    ...anos.map((c) => ({ rotulo: String(c.ano), ano: c.ano, coluna: c })),
  ]
}

function acharAno(cols: ColunaDoc[], ano: number): ColunaDoc | undefined {
  return cols.find((c) => c.ano === ano)
}

// ── Premissas (§16.7 / AC-506) ───────────────────────────────────────────────────────────────────
const MARCA_ASSUMIDO = '(assumido pelo sistema; não informado no caso)'

function textoPremissa(p: PremissaEfetiva, complemento?: string): string {
  const base = complemento ? `${p.valor} — ${complemento}` : p.valor
  return p.assumido ? `${base} ${MARCA_ASSUMIDO}` : base
}

// ── A pasta ───────────────────────────────────────────────────────────────────────────────────────
/**
 * Monta o anexo do contador. Contrato com a rota de export (`[casoId]/export/route.ts`): assinatura
 * fixa, `ArrayBuffer` de volta.
 *
 * A rota é quem decide 200 × 409 (via `decidirSnapshot`); esta função reaplica a MESMA decisão porque
 * precisa da tarja de motor antigo — e lança `SnapshotIndisponivelError` se for chamada num caso que
 * não pode exportar, para que um erro de fiação nunca vire uma planilha de zeros.
 */
export async function montarWorkbookPrecificacao(
  detalhe: CasoDetalhe,
  emitidoPor: { nome: string; email: string },
): Promise<ArrayBuffer> {
  const { caso, ultimoResultado } = detalhe
  const decisao = decidirSnapshot({
    temSnapshot: ultimoResultado != null,
    desatualizado: detalhe.resultadoDesatualizado,
    engineVersion: ultimoResultado?.engineVersion ?? null,
    engineAtual: ENGINE_VERSION_PRECO_OPERACAO,
    casoFoiCalculado: caso.input_hash != null,
  })
  if (!decisao.podeExportar || !ultimoResultado) {
    throw new SnapshotIndisponivelError(decisao.mensagemRecusa ?? 'Calcule o caso antes de exportar.')
  }
  const resultado = ultimoResultado
  const cols = colunasDoDocumento(resultado)

  const wb = new ExcelJS.Workbook()
  wb.creator = `${ORGANIZACAO_NOME} — Precificação`
  // A data do documento é a do CÁLCULO, não a da impressão (§16.4 item 2): o snapshot é o que está
  // sendo entregue. Sem `new Date()` — o arquivo é função pura do snapshot.
  const dataCalculo = new Date(resultado.calculatedAt)
  wb.created = dataCalculo
  wb.modified = dataCalculo

  abaComparativo(wb, detalhe, resultado, cols, decisao.tarja, emitidoPor)
  abaDecisao(wb, cols)
  abaItens(wb, cols)
  abaRegrasEMemoria(wb, resultado, cols)

  return (await wb.xlsx.writeBuffer()) as ArrayBuffer
}

// ── Helpers de desenho (fechados sobre a worksheet, molde do pj-clt) ─────────────────────────────
function criarHelpers(ws: ExcelJS.Worksheet, span: number) {
  function faixa(texto: string, bg: string, cor = 'FFFFFFFF', altura = 22) {
    const row = ws.addRow([texto])
    ws.mergeCells(row.number, 1, row.number, span)
    const cell = row.getCell(1)
    cell.font = { name: FONTE, bold: true, size: 12, color: { argb: cor } }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } }
    cell.alignment = { vertical: 'middle', wrapText: true }
    row.height = altura
    return row
  }
  function titulo(texto: string) {
    return faixa(texto, NAVY)
  }
  function subtitulo(texto: string) {
    const row = ws.addRow([texto])
    ws.mergeCells(row.number, 1, row.number, span)
    const cell = row.getCell(1)
    cell.font = { name: FONTE, bold: true, size: 10, color: { argb: 'FFFFFFFF' } }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: TEAL } }
    return row
  }
  function nota(texto: string, altura = 30) {
    const row = ws.addRow([texto])
    ws.mergeCells(row.number, 1, row.number, span)
    const cell = row.getCell(1)
    cell.font = { name: FONTE, size: 9, color: { argb: TEXTO_SUAVE } }
    cell.alignment = { vertical: 'top', wrapText: true }
    row.height = altura
    return row
  }
  function kv(chave: string, valor: ExcelJS.CellValue) {
    const row = ws.addRow([chave, valor])
    row.getCell(1).font = { name: FONTE, size: 10, color: { argb: TEXTO_SUAVE } }
    row.getCell(2).font = { name: FONTE, size: 10, bold: true }
    row.getCell(2).alignment = { horizontal: 'left' }
    return row
  }
  function cabecalho(textos: (string | number)[]) {
    const row = ws.addRow(textos)
    row.eachCell((c) => {
      c.font = { name: FONTE, bold: true, size: 10, color: { argb: 'FFFFFFFF' } }
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: TEAL } }
      c.alignment = { horizontal: 'center' }
    })
    row.getCell(1).alignment = { horizontal: 'left' }
    return row
  }
  function vazio() {
    return ws.addRow([])
  }
  return { faixa, titulo, subtitulo, nota, kv, cabecalho, vazio }
}

function numFmtDe(tipo: TipoValor): string | null {
  if (tipo === 'moeda') return MOEDA
  if (tipo === 'percentual') return PERCENTUAL
  return null
}

// ── Aba 1 — Comparativo ──────────────────────────────────────────────────────────────────────────
function abaComparativo(
  wb: ExcelJS.Workbook,
  detalhe: CasoDetalhe,
  resultado: ResultadoDTO,
  cols: ColunaDoc[],
  tarja: string | null,
  emitidoPor: { nome: string; email: string },
) {
  const { caso, empresa } = detalhe
  const span = cols.length + 1
  const ws = wb.addWorksheet('Comparativo', { properties: { tabColor: { argb: NAVY } } })
  ws.columns = [{ width: 46 }, ...Array.from({ length: cols.length }, () => ({ width: 17 }))]
  const h = criarHelpers(ws, span)

  // §16.3: motor antigo exporta COM TARJA, e a tarja vai no topo — não numa nota de rodapé que perde
  // para o número. (Hash divergente nem chega aqui: é 409 antes.)
  if (tarja) {
    const row = h.faixa(tarja, AMBAR, 'FF7C2D12', 34)
    row.getCell(1).font = { name: FONTE, bold: true, size: 10, color: { argb: 'FF7C2D12' } }
  }

  h.titulo(`Preço na Reforma Tributária — ${caso.nome}`)
  h.kv('Empresa', empresa ? nomeComDoc(empresa.nome_empresa, empresa.cnpj) : '—')
  h.kv('Regime do vendedor', regimeComAnexo(detalhe))
  h.kv('Produto/serviço', caso.nome)
  h.kv('Unidade', caso.unidade ?? '—')
  h.kv('Naturezas', caso.naturezas.map((n) => NATUREZA_LABEL[n]).join(' + ') || '—')
  h.kv('Objetivo', OBJETIVO_LABEL[caso.objetivo])
  h.kv('Cliente', CLIENTE_TIPO_LABEL[caso.cliente_tipo])
  h.kv('Data do cálculo', fmtData(resultado.calculatedAt))
  h.kv('engine_version', resultado.engineVersion ?? '—')
  h.kv('resultado_id', resultado.id)
  h.kv('input_hash', resultado.inputHash)
  h.kv('Emitido por', `${emitidoPor.nome} (${emitidoPor.email})`)

  h.vazio()
  h.subtitulo('Sobre estes números — premissas EFETIVAS (as que o cálculo de fato usou)')
  const prem = premissasEfetivas(caso)
  h.kv('Município (IBGE)', textoPremissa(prem.municipioIbge, prem.municipioIbge.assumido ? MUNICIPIO_PADRAO_LABEL : undefined))
  h.kv('cClassTrib', textoPremissa(prem.cClassTrib))
  h.kv('CST IBS/CBS', textoPremissa(prem.cstIbsCbs))
  h.nota(
    'LEI — versionada no catálogo, com ruleVersion na aba "Regras e memória": a escada do ICMS (ADCT art. 128) ' +
      'e a extinção de PIS/COFINS em 2027.',
    26,
  )
  // §17: a redação anterior dizia que as alíquotas de 2027+ "vêm da Calculadora oficial". Isso deixou
  // de ser verdade em 15-set-2026: a API passou a EXIGIR que o chamador as informe e só aplica o que
  // recebe (ela marca a própria resposta com `calculoSimulado`). O anexo do contador é o lugar onde
  // essa distinção precisa estar inteira, com a norma citada.
  h.nota(
    'ALÍQUOTAS DE 2027 EM DIANTE — a alíquota de referência de IBS e CBS ainda NÃO foi fixada: quem a fixa é o ' +
      'Senado Federal (ADCT art. 130; LC 214/2025 art. 18) e o prazo legal para a CBS de 2027 é 15/12/2026. ' +
      'Em 2027 e 2028 a parcela ESTADUAL e MUNICIPAL do IBS é a da Constituição (ADCT art. 127) — direito posto, ' +
      'não estimativa. A CBS desses anos é CENÁRIO adotado pelo escritório, a partir da estimativa oficial da ' +
      'Resolução CGIBS nº 14, de 29/07/2026, reduzida em 0,1 ponto (LC 214/2025, art. 347). De 2029 em diante ' +
      'cada ano terá a sua própria resolução, e por isso não são calculados aqui. ' +
      `Cálculo de ${fmtData(resultado.calculatedAt)}. Os dois decimais impressos são precisão de cálculo, não de norma.`,
    34,
  )
  if (algumOverride(cols)) {
    h.nota(
      'ATENÇÃO (BR-104): há crédito decidido por OVERRIDE HUMANO neste caso — não foi derivado pelo motor. ' +
        'Os componentes marcados [OVERRIDE] estão na aba "Regras e memória".',
      26,
    )
  }

  h.vazio()
  const linhaCabecalho = h.cabecalho(['', ...cols.map((c) => c.rotulo)]).number

  for (const l of montarLinhasPlanilha(cols.map((c) => c.coluna))) {
    const row = ws.addRow([l.rotulo])
    const rotulo = row.getCell(1)
    rotulo.font = {
      name: FONTE,
      size: 10,
      bold: l.enfase === 'forte' || l.enfase === 'total' || l.enfase === 'media' || l.separador === true,
      italic: l.enfase === 'secundaria',
      color: { argb: l.enfase === 'secundaria' ? TEXTO_SUAVE : 'FF000000' },
    }
    if (l.nivel === 1) rotulo.alignment = { indent: 2 }

    if (l.separador) {
      ws.mergeCells(row.number, 1, row.number, span)
      rotulo.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: CINZA } }
      continue
    }

    const fmt = numFmtDe(l.tipo)
    l.celulas.forEach((cel, i) => {
      const c = row.getCell(i + 2)
      if (cel.numero != null) {
        c.value = cel.numero
        if (fmt) c.numFmt = fmt
      } else if (cel.texto != null) {
        c.value = cel.texto
      }
      c.font = {
        name: FONTE,
        size: 10,
        bold: l.enfase === 'forte' || l.enfase === 'total',
        italic: l.enfase === 'secundaria',
        color: { argb: l.enfase === 'secundaria' ? TEXTO_SUAVE : 'FF000000' },
      }
      if (l.enfase === 'total') c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: CINZA } }
    })
  }

  // Congelamento: a coluna de rótulos (xSplit 1) e TUDO até o cabeçalho de anos, inclusive.
  // A spec escreve `ySplit: 1`, que pressupõe a tabela começando na linha 1; com o cabeçalho do
  // documento acima dela, congelar a linha 1 congelaria a tarja e deixaria o cabeçalho de anos
  // rolar para fora — o oposto do que o congelamento existe para fazer.
  ws.views = [{ state: 'frozen', xSplit: 1, ySplit: linhaCabecalho, topLeftCell: `B${linhaCabecalho + 1}`, activeCell: `B${linhaCabecalho + 1}` }]
}

function nomeComDoc(nome: string, cnpj: string | null): string {
  const doc = normalizeCnpj(cnpj)
  return doc ? `${nome} — ${fmtCnpj(doc)}` : nome
}

function regimeComAnexo(detalhe: CasoDetalhe): string {
  const { caso } = detalhe
  const base = REGIME_LABEL[caso.regime_vendedor]
  return caso.simples_anexo ? `${base} — Anexo ${caso.simples_anexo}` : base
}

function algumOverride(cols: ColunaDoc[]): boolean {
  return cols.some((c) => (c.coluna.custo?.componentes ?? []).some((k) => k.override === true))
}

// ── Aba 2 — Decisão (a ÚNICA fórmula viva, X3) ───────────────────────────────────────────────────
function abaDecisao(wb: ExcelJS.Workbook, cols: ColunaDoc[]) {
  const ws = wb.addWorksheet('Decisão', { properties: { tabColor: { argb: TEAL } } })
  ws.columns = [{ width: 46 }, { width: 20 }, { width: 62 }]
  const h = criarHelpers(ws, 3)

  h.titulo('Decisão — o que isto vale no ano')
  h.nota(
    'O lucro por unidade abaixo vem do cálculo (aba Comparativo) e NÃO é recalculado aqui. A única conta viva ' +
      'desta pasta é volume × lucro por unidade: nenhuma célula recalcula tributo, base ou alíquota — um segundo ' +
      'motor dentro do Excel divergiria do primeiro no dia seguinte.',
    40,
  )
  h.vazio()

  const linhaVolume = ws.addRow(['Volume anual (unidades)', VOLUME_SEMENTE, 'DIGITE AQUI o volume anual do produto. As três últimas linhas recalculam sozinhas.'])
  linhaVolume.getCell(1).font = { name: FONTE, size: 10, bold: true }
  const entrada = linhaVolume.getCell(2)
  entrada.value = VOLUME_SEMENTE
  entrada.numFmt = '#,##0'
  entrada.font = { name: FONTE, size: 11, bold: true }
  entrada.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ENTRADA_BG } }
  entrada.border = BORDA_FINA
  entrada.alignment = { horizontal: 'right' }
  linhaVolume.getCell(3).font = { name: FONTE, size: 9, italic: true, color: { argb: TEXTO_SUAVE } }

  h.vazio()
  h.subtitulo('Lucro por unidade (do cálculo — não editar)')

  const hoje = cols.find((c) => c.ano === null)
  const final = acharAno(cols, ANO_ANCORA_FINAL)
  const lucroHoje = numeroDecimal(hoje?.coluna.preco?.lucroUnitario)
  const lucroFinal = numeroDecimal(final?.coluna.preco?.lucroUnitario)

  const rHoje = escreverLucro(ws, 'Lucro por unidade — HOJE', lucroHoje, hoje)
  const rFinal = escreverLucro(ws, `Lucro por unidade — ${ANO_ANCORA_FINAL}`, lucroFinal, final)

  h.vazio()
  h.subtitulo('No ano (volume × lucro por unidade)')

  const podeCalcular = lucroHoje != null && lucroFinal != null
  const rAnualHoje = ws.addRow(['Lucro no ano — HOJE', podeCalcular ? { formula: `B${linhaVolume.number}*B${rHoje}` } : '—'])
  const rAnualFinal = ws.addRow([
    `Lucro no ano — ${ANO_ANCORA_FINAL}`,
    podeCalcular ? { formula: `B${linhaVolume.number}*B${rFinal}` } : '—',
  ])
  const rDiferenca = ws.addRow([
    `Diferença no ano (${ANO_ANCORA_FINAL} − HOJE)`,
    podeCalcular ? { formula: `B${rAnualFinal.number}-B${rAnualHoje.number}` } : '—',
  ])
  for (const [row, forte] of [[rAnualHoje, false], [rAnualFinal, false], [rDiferenca, true]] as const) {
    row.getCell(1).font = { name: FONTE, size: 10, bold: forte }
    const c = row.getCell(2)
    if (podeCalcular) c.numFmt = MOEDA
    c.font = { name: FONTE, size: forte ? 12 : 10, bold: forte }
    if (forte) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: CINZA } }
  }

  if (!podeCalcular) {
    h.vazio()
    h.nota(
      `Sem conta no ano: falta o lucro por unidade de HOJE e/ou de ${ANO_ANCORA_FINAL} no cálculo ` +
        '(coluna indisponível). O motivo está na aba Comparativo.',
      26,
    )
  }
}

function escreverLucro(ws: ExcelJS.Worksheet, rotulo: string, valor: number | null, col: ColunaDoc | undefined): number {
  const motivo = col?.coluna.erro ? (col.coluna.motivo ?? 'coluna indisponível') : '—'
  const row = ws.addRow([rotulo, valor ?? motivo])
  row.getCell(1).font = { name: FONTE, size: 10, color: { argb: TEXTO_SUAVE } }
  const c = row.getCell(2)
  c.font = { name: FONTE, size: 10, bold: true }
  if (valor != null) c.numFmt = MOEDA
  return row.number
}

// ── Aba 3 — Itens do orçamento (só quando há `porParcela`, AC-513) ───────────────────────────────
const METRICAS_ITEM: ReadonlyArray<{ rotulo: string; ler: (c: ColunaDTO) => string | null | undefined }> = [
  { rotulo: 'Preço econômico', ler: (c) => c.preco?.precoEconomico },
  { rotulo: 'Tributos no preço', ler: (c) => c.preco?.totalTributosNoPreco },
  { rotulo: 'Total da nota', ler: (c) => c.preco?.totalNota },
  { rotulo: 'Lucro unitário', ler: (c) => c.preco?.lucroUnitario },
]

function abaItens(wb: ExcelJS.Workbook, cols: ColunaDoc[]) {
  if (!cols.some((c) => (c.coluna.porParcela?.length ?? 0) > 0)) return

  // Âncoras do documento (§16.4/§16.6): HOJE, o ano em que a CBS entra e o regime final.
  const ancoras = [cols.find((c) => c.ano === null), acharAno(cols, ANO_ANCORA_MEIO), acharAno(cols, ANO_ANCORA_FINAL)]
    .filter((c): c is ColunaDoc => c != null)

  const span = 2 + ancoras.length * METRICAS_ITEM.length
  const ws = wb.addWorksheet('Itens do orçamento', { properties: { tabColor: { argb: TEAL } } })
  ws.columns = [{ width: 38 }, { width: 14 }, ...Array.from({ length: span - 2 }, () => ({ width: 16 }))]
  const h = criarHelpers(ws, span)

  h.titulo('Itens do orçamento — a repartição por item (operação mista)')
  h.nota(
    'A coluna do Comparativo é a soma destas linhas. É o que prova por que repartir importa: cada item tem a sua ' +
      'natureza, a sua base e a sua alíquota — e a soma das partes NÃO é a mesma coisa que o total tributado num bloco só.',
    34,
  )
  h.vazio()

  // Cabeçalho em dois andares: o ano manda no grupo, a métrica manda na coluna.
  const topo = ws.addRow(['', '', ...ancoras.flatMap((a) => [a.rotulo, ...METRICAS_ITEM.slice(1).map(() => '')])])
  ancoras.forEach((_, i) => {
    const c0 = 3 + i * METRICAS_ITEM.length
    ws.mergeCells(topo.number, c0, topo.number, c0 + METRICAS_ITEM.length - 1)
  })
  topo.eachCell((c) => {
    c.font = { name: FONTE, bold: true, size: 11, color: { argb: 'FFFFFFFF' } }
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } }
    c.alignment = { horizontal: 'center' }
  })
  h.cabecalho(['Item', 'Natureza', ...ancoras.flatMap(() => METRICAS_ITEM.map((m) => m.rotulo))])

  // As ORDENS de todos os itens vistos em qualquer âncora — casadas por `ordem`, nunca por índice (E3).
  const porOrdem = new Map<number, ParcelaColunaDTO>()
  const ordens: number[] = []
  for (const a of ancoras) {
    for (const p of a.coluna.porParcela ?? []) {
      if (!porOrdem.has(p.ordem)) {
        porOrdem.set(p.ordem, p)
        ordens.push(p.ordem)
      }
    }
  }
  ordens.sort((a, b) => a - b)

  for (const ordem of ordens) {
    const ref = porOrdem.get(ordem)
    const row = ws.addRow([ref?.descricao ?? `Item ${ordem}`, ref ? NATUREZA_LABEL[ref.natureza] : '—'])
    row.getCell(1).font = { name: FONTE, size: 10 }
    row.getCell(2).font = { name: FONTE, size: 10, color: { argb: TEXTO_SUAVE } }
    ancoras.forEach((a, i) => {
      const p = (a.coluna.porParcela ?? []).find((x) => x.ordem === ordem)
      METRICAS_ITEM.forEach((m, j) => {
        const c = row.getCell(3 + i * METRICAS_ITEM.length + j)
        const v = p ? numeroDecimal(m.ler(p.coluna)) : null
        if (v != null) {
          c.value = v
          c.numFmt = MOEDA
        } else {
          // AC-512 vale aqui também: item ausente ou coluna em erro sai com o motivo, jamais 0.
          c.value = p?.coluna.erro ? (p.coluna.motivo ?? 'coluna indisponível') : '—'
        }
        c.font = { name: FONTE, size: 10, bold: m.rotulo === 'Lucro unitário' }
      })
    })
  }

  ws.views = [{ state: 'frozen', xSplit: 2, ySplit: topo.number + 1 }]
}

// ── Aba 4 — Regras e memória (o rastro que a tela nunca mostrou) ─────────────────────────────────
function abaRegrasEMemoria(wb: ExcelJS.Workbook, resultado: ResultadoDTO, cols: ColunaDoc[]) {
  const span = 5
  const ws = wb.addWorksheet('Regras e memória', { properties: { tabColor: { argb: NAVY } } })
  ws.columns = [{ width: 52 }, { width: 22 }, { width: 18 }, { width: 18 }, { width: 62 }]
  const h = criarHelpers(ws, span)

  h.titulo('Regras e memória — de onde saiu cada número')
  h.nota(
    'Esta aba é o rastro de auditoria: a regra do catálogo aplicada em cada coluna (com a versão publicada), o custo ' +
      'componente a componente crédito a crédito, e a memória de cálculo integral. É a única seção que responde ' +
      '"de onde saiu esse crédito?" item a item.',
    34,
  )

  if (resultado.avisos.length > 0) {
    h.vazio()
    h.subtitulo('Avisos do cálculo')
    for (const a of resultado.avisos) h.nota(a, 18)
  }

  for (const col of cols) {
    h.vazio()
    h.titulo(`Coluna ${col.rotulo}`)

    if (col.coluna.erro) {
      h.nota(`Coluna indisponível: ${col.coluna.motivo ?? 'sem motivo informado'}`, 20)
      continue
    }

    const regras = col.coluna.regras ?? []
    if (regras.length > 0) {
      h.subtitulo('Regras aplicadas (catálogo)')
      h.cabecalho(['Tributo', 'Alíquota (%)', 'Modo', 'ruleVersion', ''])
      for (const r of regras) {
        const row = ws.addRow([r.codigo, numeroPtBr(r.aliquotaPct) ?? r.aliquotaPct, r.modo, r.ruleVersion, ''])
        row.getCell(1).font = { name: FONTE, size: 10, bold: true }
        if (numeroPtBr(r.aliquotaPct) != null) row.getCell(2).numFmt = PERCENTUAL
        row.eachCell((c) => {
          if (!c.font?.bold) c.font = { name: FONTE, size: 10 }
        })
      }
    }

    const componentes = col.coluna.custo?.componentes ?? []
    if (componentes.length > 0) {
      h.subtitulo('Custo — componente a componente')
      h.cabecalho(['Componente', 'Tipo', 'Custo bruto', 'Custo líquido', 'Base econômica / observação'])
      for (const k of componentes) {
        // AC-515: o override humano (BR-104) é marcado NA LINHA, não numa lista de avisos no fim.
        const rotulo = k.override ? `[OVERRIDE] ${k.descricao}` : k.descricao
        const row = ws.addRow([rotulo, k.tipo, numeroDecimal(k.custoBruto) ?? '—', numeroDecimal(k.custoLiquido) ?? '—', ''])
        row.getCell(1).font = { name: FONTE, size: 10, bold: true }
        row.getCell(2).font = { name: FONTE, size: 10, color: { argb: TEXTO_SUAVE } }
        for (const i of [3, 4]) {
          if (typeof row.getCell(i).value === 'number') row.getCell(i).numFmt = MOEDA
        }
        const base = numeroDecimal(k.baseEconomica)
        if (base != null) {
          row.getCell(5).value = base
          row.getCell(5).numFmt = MOEDA
        }
        for (const c of k.creditos) {
          const sub = ws.addRow([`crédito ${c.tributo}`, '', numeroDecimal(c.valor) ?? '—', '', c.regra])
          sub.getCell(1).alignment = { indent: 2 }
          sub.getCell(1).font = { name: FONTE, size: 10, color: { argb: TEXTO_SUAVE } }
          if (typeof sub.getCell(3).value === 'number') sub.getCell(3).numFmt = MOEDA
          sub.getCell(5).font = { name: FONTE, size: 9, color: { argb: TEXTO_SUAVE } }
          sub.getCell(5).alignment = { wrapText: true }
        }
        for (const m of k.memoria) {
          const sub = ws.addRow(['', '', '', '', m])
          sub.getCell(5).font = { name: FONTE, size: 9, italic: true, color: { argb: TEXTO_SUAVE } }
          sub.getCell(5).alignment = { wrapText: true }
        }
      }
    }

    const memorias: ReadonlyArray<{ titulo: string; passos: { rotulo: string; valor: string }[] }> = [
      { titulo: 'Memória — custo líquido do vendedor', passos: col.coluna.custo?.memoria ?? [] },
      { titulo: 'Memória — formação do preço', passos: col.coluna.preco?.memoria ?? [] },
      { titulo: 'Memória — custo do comprador', passos: col.coluna.comprador?.memoria ?? [] },
    ]
    for (const m of memorias) {
      if (m.passos.length === 0) continue
      h.subtitulo(m.titulo)
      for (const p of m.passos) {
        // O `valor` da memória é transcrição (às vezes decimal, às vezes prosa com o nome da regra):
        // sai como TEXTO de propósito — esta aba é o registro do que o motor disse, não uma superfície
        // de cálculo. Os números que se somam estão no Comparativo e no bloco de componentes acima.
        const row = ws.addRow([p.rotulo, p.valor])
        ws.mergeCells(row.number, 2, row.number, span)
        row.getCell(1).font = { name: FONTE, size: 10, color: { argb: TEXTO_SUAVE } }
        row.getCell(2).font = { name: FONTE, size: 10 }
        row.getCell(2).alignment = { horizontal: 'left', wrapText: true }
      }
    }

    const avisos = [...(col.coluna.avisos ?? []), ...(col.coluna.custo?.avisos ?? [])]
    if (avisos.length > 0) {
      h.subtitulo('Avisos desta coluna')
      for (const a of unicos(avisos)) h.nota(a, 18)
    }
  }

  ws.views = [{ state: 'frozen', xSplit: 1, ySplit: 0 }]
}
