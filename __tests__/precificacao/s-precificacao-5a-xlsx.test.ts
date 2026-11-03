/**
 * O XLSX da precificação (spec v2 §16.5, fatia 5a-3) — GOLDEN de ida e volta.
 *
 * O teste gera a pasta e a REABRE com o ExcelJS, como o contador vai abrir. Ler o buffer de volta (e
 * não inspecionar o objeto em memória) é o que prova as coisas que só existem depois de serializar:
 * o TIPO da célula, o `numFmt`, o congelamento e a fórmula. Um teste que só checasse o que foi passado
 * para `addRow` passaria com dinheiro em string — exatamente o defeito que o AC-514 existe para barrar.
 *
 * A massa preferencial são as fixtures REAIS de produção (`__tests__/fixtures/precificacao/`, o
 * `colunas_json` de dois resultados do banco). Os dois casos que a produção ainda não tem — coluna em
 * ERRO (AC-512) e operação MISTA com `porParcela` (AC-513) — são derivados dessas mesmas fixtures,
 * mexendo só no que o caso exige: assim o resto do documento continua sendo dado real.
 */
jest.mock('server-only', () => ({}))

import fs from 'fs'
import path from 'path'
import ExcelJS from 'exceljs'
import { montarWorkbookPrecificacao, numeroPtBr } from '@/app/(app)/precificacao/_lib/export-xlsx'
import { fmtBRL } from '@/app/(app)/precificacao/_lib/format'
import { ANO_ANCORA_FINAL as ANO_FINAL } from '@/app/(app)/precificacao/_lib/resultado-linhas'
import { ENGINE_VERSION_PRECO_OPERACAO } from '@/lib/fiscal/motor/preco-operacao/colunas'
import type {
  CasoDetalhe, CasoDTO, ColunaDTO, EmpresaPrecificacaoPick, ParcelaColunaDTO, PrecoColunaDTO, ResultadoDTO,
} from '@/app/(app)/precificacao/_lib/types'

// ── Massa ─────────────────────────────────────────────────────────────────────────────────────────
const FIXTURES = path.join(__dirname, '../fixtures/precificacao')
const lerFixture = (n: string) => JSON.parse(fs.readFileSync(path.join(FIXTURES, n), 'utf-8')) as ColunaDTO[]
const PRESUMIDO = lerFixture('colunas-presumido-revenda.json')
const SIMPLES = lerFixture('colunas-simples-revenda.json')

const EMITENTE = { nome: 'Usuária de Teste', email: 'usuaria@exemplo.com.br' }

const EMPRESA: EmpresaPrecificacaoPick = {
  id: 'e0000000-0000-4000-8000-000000000001',
  nome_empresa: 'Comércio Modelo Ltda',
  cnpj: '11222333000181',
  nome_fantasia: null,
  regime_tributario: 'PRESUMIDO',
  estado: 'SC',
  municipio: 'Chapecó',
  municipio_ibge: '4204202',
  inscricao_estadual: null,
  ativa: true,
}

/**
 * Caso mínimo porém realista. As três premissas de consulta ficam NULL de propósito: é assim que estão
 * os 2 casos de produção, e é o que faz o AC-506 valer alguma coisa (o documento tem de imprimir o
 * valor EFETIVO assumido, nunca "não informado").
 * Todas as alíquotas do caso vão a '0' — elas não entram no documento (o número vem do snapshot) e
 * escrever percentual de produção aqui daria a impressão de alíquota literal no repositório (REQ-010).
 */
function casoBase(over: Partial<CasoDTO> = {}): CasoDTO {
  return {
    id: '405a2b70-c368-40c9-8897-bb8fd50ad0eb',
    empresa_id: EMPRESA.id,
    regime_vendedor: 'PRESUMIDO',
    simples_anexo: null,
    simples_rbt12: null,
    simples_modo_reforma: null,
    nome: 'Máquina com instalação',
    descricao: null,
    unidade: 'un',
    naturezas: ['revenda'],
    ncm: null,
    nbs: null,
    cclasstrib: null,
    cst_ibscbs: null,
    municipio_ibge: null,
    comissao_rate: '0',
    taxa_financeira_rate: '0',
    rateio_fixas_rate: '0',
    margem_alvo_rate: '0',
    objetivo: 'keep_margin_percent',
    preco_hoje: null,
    lucro_alvo: null,
    cliente_tipo: 'b2b',
    cliente_regime: 'REGULAR',
    cliente_credita_pis_cofins: true,
    cliente_uf: 'SC',
    icms_saida_rate: '0',
    ipi_saida_rate: '0',
    is_rate: '0',
    iss_saida_rate: '0',
    credito_comprador_frac: '0',
    repasse_fornecedor_frac: '0',
    anos_ref: [],
    enquadramento_misto: null,
  pis_cofins_regime: null,
    parcelas: [],
    status: 'calculado',
    input_hash: 'ab12cd34ef56ab12cd34ef56ab12cd34',
    engine_version: ENGINE_VERSION_PRECO_OPERACAO,
    created_at: '2026-09-08T20:00:00.000Z',
    updated_at: '2026-09-08T20:27:55.884Z',
    ...over,
  }
}

function resultadoDe(colunas: ColunaDTO[], over: Partial<ResultadoDTO> = {}): ResultadoDTO {
  const hoje = colunas.find((c) => c.lado === 'hoje')
  if (!hoje) throw new Error('fixture sem coluna HOJE')
  return {
    id: 'a1d49dd5-a021-46ab-bf50-ee6f3c3d5f9e',
    engineVersion: ENGINE_VERSION_PRECO_OPERACAO,
    inputHash: 'ab12cd34ef56ab12cd34ef56ab12cd34',
    calculatedAt: '2026-09-08T20:27:55.884Z',
    hoje,
    anos: colunas.filter((c) => c.lado !== 'hoje'),
    avisos: ['aviso de cálculo (fixture)'],
    ...over,
  }
}

function detalheDe(colunas: ColunaDTO[], over: Partial<CasoDetalhe> = {}): CasoDetalhe {
  return {
    caso: casoBase(),
    componentes: [],
    empresa: EMPRESA,
    ultimoResultado: resultadoDe(colunas),
    resultadoDesatualizado: false,
    ...over,
  }
}

async function gerar(detalhe: CasoDetalhe): Promise<ExcelJS.Workbook> {
  const buf = await montarWorkbookPrecificacao(detalhe, EMITENTE)
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(buf as unknown as Parameters<typeof wb.xlsx.load>[0])
  return wb
}

// ── Utilitários de leitura da planilha ───────────────────────────────────────────────────────────
function acharLinha(ws: ExcelJS.Worksheet, rotulo: string, aPartirDe = 1): ExcelJS.Row {
  for (let i = aPartirDe; i <= ws.rowCount; i++) {
    if (String(ws.getRow(i).getCell(1).value ?? '') === rotulo) return ws.getRow(i)
  }
  throw new Error(`linha "${rotulo}" não encontrada em "${ws.name}" a partir da linha ${aPartirDe}`)
}

function linhaDoCabecalho(ws: ExcelJS.Worksheet): number {
  for (let i = 1; i <= ws.rowCount; i++) {
    if (String(ws.getRow(i).getCell(2).value ?? '') === 'HOJE') return i
  }
  throw new Error('cabeçalho de colunas não encontrado')
}

function textoDaAba(ws: ExcelJS.Worksheet): string {
  const partes: string[] = []
  ws.eachRow((row) => {
    row.eachCell({ includeEmpty: false }, (cell) => {
      const v = cell.value
      if (v == null) return
      if (typeof v === 'object' && 'formula' in v) return
      partes.push(String(typeof v === 'object' && 'richText' in v ? cell.text : v))
    })
  })
  return partes.join('\n')
}

function formulasDaAba(ws: ExcelJS.Worksheet): string[] {
  const out: string[] = []
  ws.eachRow((row) => {
    row.eachCell({ includeEmpty: false }, (cell) => {
      if (cell.formula) out.push(cell.formula)
    })
  })
  return out
}

const MOEDA = 'R$ #,##0.00'
const ENTRADA_BG = 'FFFFF7CC'

// ── AC-514 — moeda NUMÉRICA, congelamento e as 9 colunas ─────────────────────────────────────────
describe('5a XLSX — Comparativo (AC-514)', () => {
  let wb: ExcelJS.Workbook
  let ws: ExcelJS.Worksheet
  beforeAll(async () => {
    wb = await gerar(detalheDe(PRESUMIDO))
    ws = wb.getWorksheet('Comparativo')!
  })

  it('abre com as abas na ordem, a primeira sendo o Comparativo (a de itens só existe no misto)', () => {
    expect(wb.worksheets.map((w) => w.name)).toEqual(['Comparativo', 'Decisão', 'Regras e memória'])
  })

  it('tem as 9 colunas do documento (HOJE + 2026…2033) na ordem', () => {
    const cab = ws.getRow(linhaDoCabecalho(ws))
    const rotulos: string[] = []
    for (let c = 2; c <= 10; c++) rotulos.push(String(cab.getCell(c).value ?? ''))
    expect(rotulos).toEqual(['HOJE', '2026', '2027', '2028', '2029', '2030', '2031', '2032', '2033'])
    // a 11ª coluna não existe — 9 colunas de valor, nem uma a mais
    expect(cab.getCell(11).value).toBeFalsy()
  })

  it('dinheiro é NÚMERO com numFmt em todas as 9 colunas (nunca string)', () => {
    const row = acharLinha(ws, '= TOTAL DA NOTA')
    for (let c = 2; c <= 10; c++) {
      const cell = row.getCell(c)
      expect(typeof cell.value).toBe('number')
      expect(cell.numFmt).toBe(MOEDA)
    }
    // os números do snapshot de produção, byte a byte o que a tela mostra (§16.1)
    expect(row.getCell(2).value).toBe(291.12)
    expect(row.getCell(10).value).toBe(230.91)
  })

  it('percentual também é número, com o seu próprio numFmt', () => {
    const row = acharLinha(ws, 'Δ do total vs hoje')
    expect(row.getCell(2).value).toBe('—') // HOJE não tem Δ contra si mesmo
    expect(typeof row.getCell(10).value).toBe('number')
    expect(row.getCell(10).value).toBeCloseTo(-20.68, 2)
    expect(row.getCell(10).numFmt).toBe('#,##0.00##"%"')
  })

  it('congela a coluna de rótulos e o cabeçalho de anos (a linha do cabeçalho, não a linha 1)', () => {
    const view = ws.views?.[0] as { state?: string; xSplit?: number; ySplit?: number } | undefined
    expect(view?.state).toBe('frozen')
    expect(view?.xSplit).toBe(1)
    expect(view?.ySplit).toBe(linhaDoCabecalho(ws))
    expect(view?.ySplit).toBeGreaterThan(1)
  })

  it('X5 — a subtração carrega o sinal no NÚMERO, para que bruto + créditos = líquido feche na planilha', () => {
    const cab = linhaDoCabecalho(ws)
    const col2027 = 4 // HOJE=2, 2026=3, 2027=4
    expect(String(ws.getRow(cab).getCell(col2027).value)).toBe('2027')
    const bruto = acharLinha(ws, 'Custo bruto').getCell(col2027).value as number
    const cred = acharLinha(ws, '− Créditos na compra').getCell(col2027).value as number
    const liquido = acharLinha(ws, '= Custo líquido do vendedor').getCell(col2027).value as number
    expect(cred).toBe(-8.5)
    expect(bruto + cred).toBeCloseTo(liquido, 2)
  })

  it('X4 — a alíquota (sufixo) vira LINHA própria e numérica: a escada do ICMS aparece como série', () => {
    // 'ICMS' aparece duas vezes: como sublinha de créditos (recuada) e como tributo no preço, depois
    // do separador. A que interessa aqui é a segunda — procurada a partir do separador, não por índice.
    const separador = acharLinha(ws, 'Tributos no preço')
    const icms = acharLinha(ws, 'ICMS', separador.number + 1)
    // a linha logo abaixo do tributo é a sua alíquota
    const aliq = ws.getRow(icms.number + 1)
    expect(String(aliq.getCell(1).value)).toBe('alíquota')
    const serie: (number | string)[] = []
    for (let c = 2; c <= 10; c++) serie.push(aliq.getCell(c).value as number | string)
    expect(serie.slice(0, 8)).toEqual([17, 17, 17, 17, 15.3, 13.6, 11.9, 10.2])
    expect(aliq.getCell(2).numFmt).toBe('#,##0.00##"%"')
    // 2033 não tem ICMS no preço — e sai vazio, jamais 0
    expect(aliq.getCell(10).value).toBeFalsy()
    expect(aliq.getCell(10).value).not.toBe(0)
  })

  it('X4 — o detalhe (créditos por tributo) vira uma linha por tributo, numérica', () => {
    const creditos = acharLinha(ws, '− Créditos na compra')
    const abaixo = [1, 2, 3].map((d) => String(ws.getRow(creditos.number + d).getCell(1).value ?? ''))
    expect(abaixo).toEqual(expect.arrayContaining(['ICMS', 'PIS', 'COFINS']))
    const icmsCred = ws.getRow(creditos.number + abaixo.indexOf('ICMS') + 1)
    expect(icmsCred.getCell(2).numFmt).toBe(MOEDA)
  })

  it('a espinha do SIMPLES (DAS) sai igual — os códigos de tributo são dinâmicos, não uma lista fixa', async () => {
    const outro = await gerar(detalheDe(SIMPLES))
    const w = outro.getWorksheet('Comparativo')!
    expect(textoDaAba(w)).toContain('DAS')
    expect(typeof acharLinha(w, '= TOTAL DA NOTA').getCell(2).value).toBe('number')
  })

  it('a moeda NUNCA sai como string: nenhuma célula de valor contém "R$"', () => {
    const cab = linhaDoCabecalho(ws)
    for (let r = cab + 1; r <= ws.rowCount; r++) {
      for (let c = 2; c <= 10; c++) {
        const v = ws.getRow(r).getCell(c).value
        if (typeof v === 'string') expect(v).not.toMatch(/R\$/)
      }
    }
  })
})

// ── A ÚNICA fórmula viva ─────────────────────────────────────────────────────────────────────────
describe('5a XLSX — aba Decisão: a única fórmula viva da pasta', () => {
  let wb: ExcelJS.Workbook
  let ws: ExcelJS.Worksheet
  beforeAll(async () => {
    wb = await gerar(detalheDe(PRESUMIDO))
    ws = wb.getWorksheet('Decisão')!
  })

  it('tem EXATAMENTE uma célula de entrada (a marcada para o leitor digitar)', () => {
    let entradas = 0
    ws.eachRow((row) => {
      row.eachCell({ includeEmpty: false }, (cell) => {
        const f = cell.fill as ExcelJS.FillPattern | undefined
        if (f?.fgColor?.argb === ENTRADA_BG) entradas++
      })
    })
    expect(entradas).toBe(1)
    const volume = acharLinha(ws, 'Volume anual (unidades)')
    expect(typeof volume.getCell(2).value).toBe('number')
    expect(volume.getCell(2).formula).toBeUndefined()
    expect(String(volume.getCell(3).value)).toMatch(/DIGITE AQUI/)
  })

  it('as fórmulas só multiplicam e subtraem referências — nenhuma alíquota, base ou tributo', () => {
    const fs_ = formulasDaAba(ws)
    expect(fs_).toHaveLength(3)
    for (const f of fs_) {
      // só referências de célula ligadas por * ou -; um literal numérico já reprova
      expect(f).toMatch(/^\$?[A-Z]+\$?\d+([*-]\$?[A-Z]+\$?\d+)+$/)
      expect(f).not.toMatch(/\d+[.,]\d+/)
      expect(f).not.toMatch(/ICMS|PISCOFINS|COFINS|IBS|CBS|DAS|IPI|ISS|SELETIVO|ALIQ/i)
      expect(f).not.toMatch(/SUM|IF|ROUND|VLOOKUP|PROCV/i)
    }
  })

  it('as três contas são volume × lucro (hoje e 2033) e a diferença entre elas', () => {
    const volume = acharLinha(ws, 'Volume anual (unidades)').number
    const lucroHoje = acharLinha(ws, 'Lucro por unidade — HOJE').number
    const lucro2033 = acharLinha(ws, 'Lucro por unidade — 2033').number
    const anoHoje = acharLinha(ws, 'Lucro no ano — HOJE')
    const ano2033 = acharLinha(ws, 'Lucro no ano — 2033')
    const dif = acharLinha(ws, 'Diferença no ano (2033 − HOJE)')
    expect(anoHoje.getCell(2).formula).toBe(`B${volume}*B${lucroHoje}`)
    expect(ano2033.getCell(2).formula).toBe(`B${volume}*B${lucro2033}`)
    expect(dif.getCell(2).formula).toBe(`B${ano2033.number}-B${anoHoje.number}`)
    // o resultado da conta viva também é dinheiro, e sai formatado como dinheiro
    for (const r of [anoHoje, ano2033, dif]) expect(r.getCell(2).numFmt).toBe(MOEDA)
    // o lucro por unidade é o do snapshot, e é o MESMO do Comparativo (nada recalculado)
    expect(acharLinha(ws, 'Lucro por unidade — HOJE').getCell(2).value).toBe(72.78)
    expect(acharLinha(ws, 'Lucro por unidade — 2033').getCell(2).value).toBe(45.46)
    const comp = wb.getWorksheet('Comparativo')!
    expect(acharLinha(comp, 'Lucro unitário').getCell(2).value).toBe(72.78)
    expect(acharLinha(comp, 'Lucro unitário').getCell(10).value).toBe(45.46)
  })

  it('nenhuma OUTRA aba tem fórmula — a pasta inteira tem 3, e todas na Decisão', () => {
    for (const outra of wb.worksheets.filter((w) => w.name !== 'Decisão')) {
      expect(formulasDaAba(outra)).toEqual([])
    }
  })
})

// ── AC-506 — premissas efetivas ──────────────────────────────────────────────────────────────────
describe('5a XLSX — premissas efetivas (AC-506)', () => {
  const MARCA = '(assumido pelo sistema; não informado no caso)'

  it('imprime o valor ASSUMIDO com a marca — nunca "não informado"', async () => {
    const wb = await gerar(detalheDe(PRESUMIDO))
    const ws = wb.getWorksheet('Comparativo')!
    const municipio = String(acharLinha(ws, 'Município (IBGE)').getCell(2).value)
    const cclass = String(acharLinha(ws, 'cClassTrib').getCell(2).value)
    const cst = String(acharLinha(ws, 'CST IBS/CBS').getCell(2).value)
    expect(municipio).toContain('4204202')
    expect(municipio).toContain('Chapecó/SC')
    expect(municipio).toContain(MARCA)
    expect(cclass).toBe(`000001 ${MARCA}`)
    expect(cst).toBe(`000 ${MARCA}`)
    expect(textoDaAba(ws)).not.toMatch(/não informado(?!\s+no caso)/)
  })

  it('quando o caso INFORMA a premissa, sai o valor do caso e sem a marca de assumido', async () => {
    const detalhe = detalheDe(PRESUMIDO)
    detalhe.caso = casoBase({ municipio_ibge: '3550308', cclasstrib: '000002', cst_ibscbs: '200' })
    const ws = (await gerar(detalhe)).getWorksheet('Comparativo')!
    expect(String(acharLinha(ws, 'Município (IBGE)').getCell(2).value)).toBe('3550308')
    expect(String(acharLinha(ws, 'cClassTrib').getCell(2).value)).toBe('000002')
    expect(String(acharLinha(ws, 'CST IBS/CBS').getCell(2).value)).toBe('200')
  })

  // §17 reescreveu esta nota: dizer que as alíquotas de 2027+ "vêm da Calculadora oficial" virou FALSO
  // em 15-set-2026 — a API passou a exigir que o chamador as informe e só aplica o que recebe. E parte
  // do número de 2027-2028 não é estimativa nenhuma: o IBS é o da Constituição.
  it('separa LEI de CENÁRIO, cita quem fixa e o prazo, e não vende premissa como norma (AC-508)', async () => {
    const ws = (await gerar(detalheDe(PRESUMIDO))).getWorksheet('Comparativo')!
    const txt = textoDaAba(ws)
    expect(txt).toMatch(/LEI —/)
    expect(txt).toContain('Senado Federal')
    expect(txt).toContain('15/12/2026')
    expect(txt).toContain('ADCT art. 127')
    expect(txt).toContain('CENÁRIO')
    expect(txt).toContain('Resolução CGIBS')
    expect(txt).toContain('08/09/2026') // a data do CÁLCULO, não a da impressão
    // a afirmação que deixou de ser verdadeira não pode voltar
    expect(txt).not.toContain('vêm da Calculadora')
  })

  it('o cabeçalho leva a cadeia de auditoria: engine, resultado_id, input_hash e emissor', async () => {
    const ws = (await gerar(detalheDe(PRESUMIDO))).getWorksheet('Comparativo')!
    expect(String(acharLinha(ws, 'engine_version').getCell(2).value)).toBe(ENGINE_VERSION_PRECO_OPERACAO)
    expect(String(acharLinha(ws, 'resultado_id').getCell(2).value)).toBe('a1d49dd5-a021-46ab-bf50-ee6f3c3d5f9e')
    expect(String(acharLinha(ws, 'input_hash').getCell(2).value)).toBe('ab12cd34ef56ab12cd34ef56ab12cd34')
    expect(String(acharLinha(ws, 'Emitido por').getCell(2).value)).toContain(EMITENTE.nome)
    expect(String(acharLinha(ws, 'Emitido por').getCell(2).value)).toContain(EMITENTE.email)
    expect(String(acharLinha(ws, 'Empresa').getCell(2).value)).toContain('11.222.333/0001-81')
  })
})

// ── AC-512 — coluna em erro ──────────────────────────────────────────────────────────────────────
describe('5a XLSX — coluna em erro (AC-512)', () => {
  const MOTIVO = 'Calculadora oficial indisponível (piloto fora do ar)'
  const COL_2029 = 6 // HOJE=2, 2026=3, 2027=4, 2028=5, 2029=6

  function comErro(): ColunaDTO[] {
    return PRESUMIDO.map((c) =>
      c.ano === 2029 ? ({ lado: 'reforma', ano: 2029, erro: true, motivo: MOTIVO } as ColunaDTO) : c,
    )
  }

  let ws: ExcelJS.Worksheet
  beforeAll(async () => {
    ws = (await gerar(detalheDe(comErro()))).getWorksheet('Comparativo')!
  })

  it('a coluna em erro diz o MOTIVO, em texto', () => {
    const row = acharLinha(ws, 'Coluna indisponível')
    expect(row.getCell(COL_2029).value).toBe(MOTIVO)
    // as colunas saudáveis não ganham ruído nenhum
    expect(row.getCell(2).value).toBeFalsy()
    expect(row.getCell(10).value).toBeFalsy()
  })

  it('nenhuma célula da coluna em erro é 0 — as grandezas ausentes saem "—"', () => {
    const cab = linhaDoCabecalho(ws)
    expect(String(ws.getRow(cab).getCell(COL_2029).value)).toBe('2029')
    let vistas = 0
    for (let r = cab + 1; r <= ws.rowCount; r++) {
      const v = ws.getRow(r).getCell(COL_2029).value
      if (v == null || v === '') continue
      vistas++
      expect(typeof v).not.toBe('number')
      expect(v).not.toBe(0)
    }
    expect(vistas).toBeGreaterThan(5)
    expect(acharLinha(ws, '= TOTAL DA NOTA').getCell(COL_2029).value).toBe('—')
  })

  it('as colunas saudáveis seguem numéricas ao lado da coluna quebrada', () => {
    expect(acharLinha(ws, '= TOTAL DA NOTA').getCell(2).value).toBe(291.12)
    expect(acharLinha(ws, '= TOTAL DA NOTA').getCell(10).value).toBe(230.91)
  })

  it('a aba de regras registra a coluna indisponível com o motivo', async () => {
    const wb = await gerar(detalheDe(comErro()))
    expect(textoDaAba(wb.getWorksheet('Regras e memória')!)).toContain(MOTIVO)
  })
})

// ── AC-513 — itens do orçamento (misto) ──────────────────────────────────────────────────────────
describe('5a XLSX — itens do orçamento (AC-513)', () => {
  function precoDe(economico: string, tributos: string, total: string, lucro: string): PrecoColunaDTO {
    return {
      precoEconomico: economico,
      tributosNoPreco: [],
      tributosPorFora: [],
      totalTributosNoPreco: tributos,
      totalTributosPorFora: '0.00',
      totalNota: total,
      receitaLiquida: '0.00',
      comissao: '0.00',
      taxaFinanceira: '0.00',
      rateioFixas: '0.00',
      lucroUnitario: lucro,
      margemSobrePrecoEconomicoPct: '25,00',
      margemSobreTotalPct: '25,00',
      memoria: [{ rotulo: 'Objetivo', valor: 'keep_margin_percent' }],
    }
  }

  /** Reparte a coluna real em 2 itens (máquina + instalação) — a 4a no papel. */
  function comParcelas(): ColunaDTO[] {
    return PRESUMIDO.map((c) => {
      const parcelas: ParcelaColunaDTO[] = [
        {
          ordem: 1,
          natureza: 'revenda',
          descricao: 'Máquina',
          coluna: { lado: c.lado, ano: c.ano, preco: precoDe('120.00', '20.00', '140.00', '30.00') },
        },
        {
          ordem: 2,
          natureza: 'servico',
          descricao: 'Instalação',
          coluna: { lado: c.lado, ano: c.ano, preco: precoDe('60.00', '10.00', '70.00', '15.00') },
        },
      ]
      return { ...c, porParcela: parcelas }
    })
  }

  it('a aba SOME quando não há porParcela', async () => {
    const wb = await gerar(detalheDe(PRESUMIDO))
    expect(wb.worksheets.map((w) => w.name)).not.toContain('Itens do orçamento')
  })

  it('a aba aparece com porParcela, uma linha por item × as colunas âncora', async () => {
    const wb = await gerar(detalheDe(comParcelas()))
    expect(wb.worksheets.map((w) => w.name)).toEqual([
      'Comparativo', 'Decisão', 'Itens do orçamento', 'Regras e memória',
    ])
    const ws = wb.getWorksheet('Itens do orçamento')!
    const maquina = acharLinha(ws, 'Máquina')
    const instalacao = acharLinha(ws, 'Instalação')
    expect(String(maquina.getCell(2).value)).toBe('Revenda')
    expect(String(instalacao.getCell(2).value)).toBe('Serviço')

    // 3 âncoras (HOJE · 2027 · 2033) × 4 métricas, tudo numérico com numFmt
    for (let c = 3; c <= 14; c++) {
      expect(typeof maquina.getCell(c).value).toBe('number')
      expect(maquina.getCell(c).numFmt).toBe(MOEDA)
    }
    // preço econômico · tributos no preço · total da nota · lucro, na ordem, para a 1ª âncora
    expect([3, 4, 5, 6].map((c) => maquina.getCell(c).value)).toEqual([120, 20, 140, 30])
    expect([3, 4, 5, 6].map((c) => instalacao.getCell(c).value)).toEqual([60, 10, 70, 15])
  })

  it('o cabeçalho da aba nomeia as três âncoras e as quatro métricas', async () => {
    const ws = (await gerar(detalheDe(comParcelas()))).getWorksheet('Itens do orçamento')!
    const txt = textoDaAba(ws)
    for (const t of ['HOJE', '2027', '2033', 'Preço econômico', 'Tributos no preço', 'Total da nota', 'Lucro unitário']) {
      expect(txt).toContain(t)
    }
  })
})

// ── Regras e memória ─────────────────────────────────────────────────────────────────────────────
describe('5a XLSX — Regras e memória', () => {
  let ws: ExcelJS.Worksheet
  beforeAll(async () => {
    ws = (await gerar(detalheDe(PRESUMIDO))).getWorksheet('Regras e memória')!
  })

  it('traz o ruleVersion do catálogo por coluna, com a alíquota como número', () => {
    const txt = textoDaAba(ws)
    expect(txt).toContain('PRECIFICACAO-TRIBUTOS-COMERCIO-PRESUMIDO@1')
    expect(txt).toContain('PRECIFICACAO-TRIBUTOS-COMERCIO-PRESUMIDO@7')
    expect(txt).toContain('ruleVersion')
    // a linha da regra do ICMS em HOJE: código, alíquota numérica, modo, versão
    const icms = acharLinha(ws, 'ICMS')
    expect(typeof icms.getCell(2).value).toBe('number')
    expect(icms.getCell(2).numFmt).toBe('#,##0.00##"%"')
    expect(String(icms.getCell(3).value)).toBe('INCLUDED')
    expect(String(icms.getCell(4).value)).toMatch(/^PRECIFICACAO-TRIBUTOS-COMERCIO-PRESUMIDO@/)
  })

  it('marca [OVERRIDE] no componente cujo crédito foi decisão humana (BR-104 / AC-515)', () => {
    expect(textoDaAba(ws)).toContain('[OVERRIDE] Mercadoria (edite)')
  })

  it('não marca [OVERRIDE] quando nenhum componente tem override', async () => {
    const semOverride = PRESUMIDO.map((c) =>
      c.custo
        ? { ...c, custo: { ...c.custo, componentes: c.custo.componentes.map((k) => ({ ...k, override: false })) } }
        : c,
    )
    const wb = await gerar(detalheDe(semOverride))
    expect(textoDaAba(wb.getWorksheet('Regras e memória')!)).not.toContain('[OVERRIDE]')
    // e o alerta de override some do cabeçalho do Comparativo
    expect(textoDaAba(wb.getWorksheet('Comparativo')!)).not.toContain('BR-104')
  })

  it('traz uma seção por coluna e as três memórias (custo, preço, comprador)', () => {
    const txt = textoDaAba(ws)
    expect(txt).toContain('Coluna HOJE')
    expect(txt).toContain('Coluna 2033')
    expect(txt).toContain('Memória — custo líquido do vendedor')
    expect(txt).toContain('Memória — formação do preço')
    expect(txt).toContain('Memória — custo do comprador')
    expect(txt).toContain('Regime do vendedor')
  })

  it('une os avisos do resultado, da coluna e do custo — inclusive o selo ano-teste (AC-507)', () => {
    const txt = textoDaAba(ws)
    expect(txt).toContain('aviso de cálculo (fixture)')
    expect(txt).toContain('ano-teste')
    expect(txt).toMatch(/override de crédito .*BR-104/)
  })
})

// ── §16.3 — tarja de motor antigo e recusas ──────────────────────────────────────────────────────
describe('5a XLSX — estado do snapshot (§16.3)', () => {
  it('motor antigo EXPORTA, com a tarja no topo da primeira aba', async () => {
    const detalhe = detalheDe(PRESUMIDO)
    detalhe.ultimoResultado = resultadoDe(PRESUMIDO, { engineVersion: 'preco-operacao-1a' })
    const ws = (await gerar(detalhe)).getWorksheet('Comparativo')!
    const topo = String(ws.getRow(1).getCell(1).value ?? '')
    expect(topo).toContain('preco-operacao-1a')
    expect(topo).toContain(ENGINE_VERSION_PRECO_OPERACAO)
    expect(topo).toMatch(/recalcule/i)
    // e os números continuam sendo os do cálculo original
    expect(acharLinha(ws, '= TOTAL DA NOTA').getCell(2).value).toBe(291.12)
  })

  it('em dia NÃO leva tarja (a linha 1 já é o título do documento)', async () => {
    const ws = (await gerar(detalheDe(PRESUMIDO))).getWorksheet('Comparativo')!
    expect(String(ws.getRow(1).getCell(1).value ?? '')).toMatch(/^Preço na Reforma Tributária/)
  })

  it('recusa sem snapshot e com hash divergente (a rota devolve 409; aqui nunca sai planilha de zeros)', async () => {
    // rascunho que nunca rodou
    await expect(
      montarWorkbookPrecificacao(
        detalheDe(PRESUMIDO, { caso: casoBase({ input_hash: null, status: 'rascunho' }), ultimoResultado: null }),
        EMITENTE,
      ),
    ).rejects.toThrow(/Calcule o caso antes de exportar/)
    // caso JÁ calculado cujo snapshot não foi lido — não é a mesma coisa que rascunho
    await expect(
      montarWorkbookPrecificacao(detalheDe(PRESUMIDO, { ultimoResultado: null }), EMITENTE),
    ).rejects.toThrow(/Não foi possível ler o cálculo deste caso/)
    // hash divergente: as premissas VIVAS ao lado de um número velho seria misturar duas verdades
    await expect(
      montarWorkbookPrecificacao(detalheDe(PRESUMIDO, { resultadoDesatualizado: true }), EMITENTE),
    ).rejects.toThrow(/Recalcule antes de exportar/)
  })

  it('arquivado exporta — o gate é permissão + snapshot, nunca o status (AC-505)', async () => {
    const detalhe = detalheDe(PRESUMIDO)
    detalhe.caso = casoBase({ status: 'arquivado' })
    const ws = (await gerar(detalhe)).getWorksheet('Comparativo')!
    expect(acharLinha(ws, '= TOTAL DA NOTA').getCell(2).value).toBe(291.12)
  })

  it('a pasta é função do SNAPSHOT: a data do arquivo é a do cálculo, não a da geração', async () => {
    const wb = await gerar(detalheDe(PRESUMIDO))
    // A planilha sai com a marca da organização do relatório (lib/marca/organizacao.ts)
    expect(wb.creator).toBe('Contabilidade Ramos — Precificação')
    // o OOXML guarda a data com precisão de segundo — o que importa é que ela é a do CÁLCULO
    expect(new Date(wb.created).toISOString().slice(0, 19)).toBe('2026-09-08T20:27:55')
  })
})

// ── O conversor que sustenta o X2 ────────────────────────────────────────────────────────────────
describe('5a XLSX — numeroPtBr (o que sustenta "dinheiro é número, ausência não é zero")', () => {
  it('converte moeda, percentual, negativo e sufixo entre parênteses', () => {
    expect(numeroPtBr('R$ 291,12')).toBe(291.12)
    expect(numeroPtBr('R$ 291,12')).toBe(291.12)
    expect(numeroPtBr('R$ 1.234.567,89')).toBe(1234567.89)
    expect(numeroPtBr('21,65%')).toBe(21.65)
    expect(numeroPtBr('+1,73%')).toBe(1.73)
    expect(numeroPtBr('-20,68%')).toBe(-20.68)
    expect(numeroPtBr('(17,00%)')).toBe(17)
  })

  it('devolve null — NUNCA zero — para o que não é número', () => {
    for (const t of ['—', '', 'Calculadora indisponível', 'n/d', null, undefined]) {
      expect(numeroPtBr(t)).toBeNull()
    }
  })
})

// ── X2 — dinheiro NEGATIVO também é número (o prejuízo não pode sumir da soma) ───────────────────
/**
 * O defeito que estas asserções cobrem: a moeda pt-BR do Intl imprime o sinal ANTES do símbolo
 * ('-R$ 27,32'), e o conversor tirava o 'R$' com uma âncora de início de string. Toda célula de
 * dinheiro negativo voltava `null`, saía como TEXTO sem numFmt e — porque o tipo da linha é deduzido
 * dos valores — arrastava a LINHA INTEIRA para texto. O contador selecionava a coluna do lucro, somava,
 * e o prejuízo simplesmente não entrava no total: nenhum erro, nenhum aviso, número errado.
 */
describe('5a XLSX — dinheiro NEGATIVO é NÚMERO, não texto (X2 / AC-514)', () => {
  /** Mesma fixture de produção, com o lucro unitário no vermelho em TODAS as 9 colunas. */
  function lucroNegativo(valor = '-27.32'): ColunaDTO[] {
    return PRESUMIDO.map((c) => (c.preco ? { ...c, preco: { ...c.preco, lucroUnitario: valor } } : c))
  }

  it('a linha inteira sai numérica e com numFmt de moeda — as 9 colunas', async () => {
    const ws = (await gerar(detalheDe(lucroNegativo()))).getWorksheet('Comparativo')!
    const row = acharLinha(ws, 'Lucro unitário')
    for (let c = 2; c <= 10; c++) {
      expect(typeof row.getCell(c).value).toBe('number')
      expect(row.getCell(c).value).toBe(-27.32)
      expect(row.getCell(c).numFmt).toBe(MOEDA)
    }
    // e a soma que o contador faz ao selecionar a coluna dá o prejuízo, não zero
    const soma = Array.from({ length: 9 }, (_, i) => row.getCell(i + 2).value as number).reduce((a, b) => a + b, 0)
    expect(soma).toBeCloseTo(-27.32 * 9, 2)
  })

  it('milhar negativo também (o separador de milhar não podia atrapalhar o sinal)', async () => {
    const ws = (await gerar(detalheDe(lucroNegativo('-1234.56')))).getWorksheet('Comparativo')!
    const row = acharLinha(ws, 'Lucro unitário')
    expect(row.getCell(2).value).toBe(-1234.56)
    expect(row.getCell(2).numFmt).toBe(MOEDA)
  })

  it('linha MISTA (positivo hoje, negativo em 2033) não perde nem o tipo nem o sinal', async () => {
    const colunas = PRESUMIDO.map((c) =>
      c.preco && c.ano === ANO_FINAL ? { ...c, preco: { ...c.preco, lucroUnitario: '-45.46' } } : c,
    )
    const ws = (await gerar(detalheDe(colunas))).getWorksheet('Comparativo')!
    const row = acharLinha(ws, 'Lucro unitário')
    expect(row.getCell(2).value).toBe(72.78)
    expect(row.getCell(10).value).toBe(-45.46)
    expect(row.getCell(10).numFmt).toBe(MOEDA)
  })

  it('e a aba Decisão multiplica o volume pelo lucro NEGATIVO — é o que converte -27,32/un em -27.320/ano', async () => {
    const wb = await gerar(detalheDe(lucroNegativo()))
    const ws = wb.getWorksheet('Decisão')!
    expect(acharLinha(ws, 'Lucro por unidade — HOJE').getCell(2).value).toBe(-27.32)
    expect(acharLinha(ws, 'Lucro por unidade — 2033').getCell(2).value).toBe(-27.32)
    // a fórmula existe: sem número, ela nem seria escrita (o ramo do '—')
    expect(acharLinha(ws, 'Lucro no ano — HOJE').getCell(2).formula).toBeTruthy()
  })

  it('numeroPtBr: o sinal é lido antes e depois do símbolo da moeda', () => {
    expect(numeroPtBr('-R$ 27,32')).toBe(-27.32)
    expect(numeroPtBr('-R$ 1.234.567,89')).toBe(-1234567.89)
    expect(numeroPtBr('R$ -27,32')).toBe(-27.32)
    // o formato que o Intl de fato produz nesta máquina — o NBSP incluído
    expect(numeroPtBr(fmtBRL('-27.32'))).toBe(-27.32)
    expect(numeroPtBr(fmtBRL('-1234.56'))).toBe(-1234.56)
    // e zero não ganha sinal (um '-0' viraria "-R$ 0,00" na planilha)
    expect(Object.is(numeroPtBr(fmtBRL('-0.00')), 0)).toBe(true)
  })
})

// ── AC-515 — o lado POSITIVO do override, que faltava ───────────────────────────────────────────
describe('5a XLSX — AC-515: o aviso de override no cabeçalho do Comparativo', () => {
  it('APARECE quando algum componente tem override (o negativo sozinho não provava nada)', async () => {
    const ws = (await gerar(detalheDe(PRESUMIDO))).getWorksheet('Comparativo')!
    const txt = textoDaAba(ws)
    // a fixture de produção tem override de verdade
    expect(PRESUMIDO.some((c) => (c.custo?.componentes ?? []).some((k) => k.override === true))).toBe(true)
    expect(txt).toContain('BR-104')
    expect(txt).toMatch(/OVERRIDE HUMANO/)
  })
})
