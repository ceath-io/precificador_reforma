/**
 * CAMADA DE PAPEL da Sprint 5 — O PDF e a rota de export (spec v2 §16.4/§16.7/§16.8, fatia 5a).
 *
 * Dois modos, no molde dos 5a/4a/3a-app: análise ESTÁTICA por `fs` na rota (onde não há função pura a
 * chamar, e onde o que precisa ser provado é a AUSÊNCIA das armadilhas do molde dos simuladores) e
 * asserts COMPORTAMENTAIS sobre os bytes reais do PDF, gerados a partir do `colunas_json` REAL de
 * produção (fixtures de `__tests__/fixtures/precificacao/`).
 *
 * Os bytes do PDF são lidos de verdade — não é um smoke de "começa com %PDF". O jsPDF sem compressão e
 * com as fontes padrão grava o texto EM CLARO dentro dos content streams, então dá para extrair a lista
 * ORDENADA das strings desenhadas e afirmar coisas fortes sobre a peça:
 *
 *  · AC-502: a helvetica embutida é WinAnsi. Quando UM caractere fora do cp1252 entra numa string, o
 *    jsPDF vira a STRING INTEIRA para UTF-16 (bytes intercalados com NUL) e o cliente recebe garrancho.
 *    O teste antigo (`__tests__/unit/simulador-rescisao/export.test.ts:66`) só proibia U+2212 — e, pior,
 *    procurava o caractere U+2212 num buffer decodificado em latin1, onde ele NUNCA pode aparecer. Aqui
 *    a verificação é a que pega o defeito de verdade: nenhum byte de controle e nenhum slot indefinido
 *    do cp1252 (0x81/0x8D/0x8F/0x90/0x9D) dentro do que foi desenhado.
 *  · AC-503: o número de capa é o TOTAL DA NOTA. Não basta "contém 230,91" (o preço econômico de 2033 e
 *    o custo do comprador valem 181,82 no dourado, e a variação do LUCRO é −37,54%, a mesma do preço
 *    econômico — asserts por valor solto se enganariam). O teste olha a ORDEM: o que é desenhado logo
 *    depois de 'Hoje' e de 'Em 2033' na caixa de capa tem de ser o total da nota.
 */
// A rota importa o XLSX (que é 'server-only') e as camadas de auth/queries. O primeiro mock existe só
// para o módulo CARREGAR em jest; os outros dois são a fronteira do teste da rota — o que se exercita
// aqui é o handler, nunca o Supabase.
jest.mock('server-only', () => ({}))
jest.mock('@/lib/auth', () => ({ requirePermission: jest.fn() }))
jest.mock('@/app/(app)/precificacao/_lib/queries', () => ({ getCasoDetalhe: jest.fn() }))
// A rota grava a exportação na trilha (audit_log): nos testes o banco é um dublê que registra a chamada.
const consultasDaTrilha: Array<{ sql: string; params?: unknown[] }> = []
jest.mock('@/lib/db/server', () => ({
  getDb: () => ({
    query: async (sql: string, params?: unknown[]) => {
      consultasDaTrilha.push({ sql, params })
      return { rows: [] }
    },
  }),
}))

import fs from 'fs'
import { fontesUsadas, textosDoPdf } from '../helpers/pdf-texto'
import path from 'path'
import { ENGINE_VERSION_PRECO_OPERACAO } from '@/lib/fiscal/motor/preco-operacao/colunas'
import {
  montarPdfPrecificacao, paraPapel, paraPapelDoSistema,
} from '@/app/(app)/precificacao/_lib/export-pdf'
// A recusa mora ao lado do `decidirSnapshot`: é a mesma decisão vista do outro lado da fronteira.
import { SnapshotIndisponivelError } from '@/app/(app)/precificacao/_lib/export-estado'
import { montarLinhasResultado } from '@/app/(app)/precificacao/_lib/resultado-linhas'
import type {
  CasoDetalhe, CasoDTO, ColunaDTO, EmpresaPrecificacaoPick, ParcelaColunaDTO, ResultadoDTO,
} from '@/app/(app)/precificacao/_lib/types'

const APP = path.join(__dirname, '../..')
const read = (p: string) => fs.readFileSync(path.join(APP, p), 'utf-8')
const exists = (p: string) => fs.existsSync(path.join(APP, p))

const ROTA = 'app/(app)/precificacao/[casoId]/export/route.ts'
const FIXTURE_PRESUMIDO = '__tests__/fixtures/precificacao/colunas-presumido-revenda.json'
const FIXTURE_SIMPLES = '__tests__/fixtures/precificacao/colunas-simples-revenda.json'

const EMITIDO = { nome: 'Usuária de Teste', email: 'teste@escritorio.com.br' }

// ── Fixtures reais (o jsonb que o motor de fato produziu em produção) ────────────────────────────
function colunasDaFixture(arquivo: string): ColunaDTO[] {
  if (!exists(arquivo)) throw new Error(`fixture ausente: ${arquivo}`)
  return JSON.parse(read(arquivo)) as ColunaDTO[]
}
const clonar = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T

/** Troca TODO '0.00' por '9.99' — usado no teste de coluna em erro, para que qualquer 'R$ 0,00' que
 *  sobre no papel só possa ter vindo da coluna que falhou (o dourado tem taxa/rateio zerados de fato). */
function semZeros<T>(v: T): T {
  const anda = (x: unknown): unknown => {
    if (typeof x === 'string') return x === '0.00' ? '9.99' : x
    if (Array.isArray(x)) return x.map(anda)
    if (x && typeof x === 'object') {
      return Object.fromEntries(Object.entries(x as Record<string, unknown>).map(([k, val]) => [k, anda(val)]))
    }
    return x
  }
  return anda(clonar(v)) as T
}

// ── CasoDetalhe mínimo porém realista (o caso/empresa são de teste; os NÚMEROS são de produção) ──
function casoDTO(over: Partial<CasoDTO> = {}): CasoDTO {
  return {
    id: '405a2b70-c368-40c9-8897-bb8fd50ad0eb',
    empresa_id: '5b2f0d7e-3a41-4a3b-9c31-2f6a1e2d4c55',
    regime_vendedor: 'PRESUMIDO',
    simples_anexo: null,
    simples_rbt12: null,
    simples_modo_reforma: null,
    nome: 'Máquina de solda - instalação',
    descricao: null,
    unidade: 'unidade',
    naturezas: ['revenda'],
    ncm: null,
    nbs: null,
    cclasstrib: null,
    cst_ibscbs: null,
    municipio_ibge: null,
    comissao_rate: '0.2000000000',
    taxa_financeira_rate: '0',
    rateio_fixas_rate: '0',
    margem_alvo_rate: '0.2500000000',
    objetivo: 'keep_margin_percent',
    preco_hoje: null,
    lucro_alvo: null,
    cliente_tipo: 'b2b',
    cliente_regime: 'REGULAR',
    cliente_credita_pis_cofins: true,
    cliente_uf: 'SC',
    icms_saida_rate: '0.1700000000',
    ipi_saida_rate: '0',
    is_rate: '0',
    iss_saida_rate: '0',
    credito_comprador_frac: '1',
    repasse_fornecedor_frac: '1',
    anos_ref: [],
    enquadramento_misto: null,
  pis_cofins_regime: null,
    parcelas: [],
    status: 'calculado',
    input_hash: 'deadbeefcafef00d1234567890abcdef',
    engine_version: ENGINE_VERSION_PRECO_OPERACAO,
    created_at: '2026-09-08T12:00:00.000Z',
    updated_at: '2026-09-08T20:27:55.884Z',
    ...over,
  }
}

const EMPRESA: EmpresaPrecificacaoPick = {
  id: '5b2f0d7e-3a41-4a3b-9c31-2f6a1e2d4c55',
  nome_empresa: 'Comércio de Máquinas Ltda',
  cnpj: '12345678000195',
  nome_fantasia: null,
  regime_tributario: 'PRESUMIDO',
  estado: 'SC',
  municipio: 'Chapecó',
  municipio_ibge: '4204202',
  inscricao_estadual: '2551234567',
  ativa: true,
}

function resultadoDTO(colunas: ColunaDTO[], over: Partial<ResultadoDTO> = {}): ResultadoDTO {
  const hoje = colunas.find((c) => c.lado === 'hoje')
  if (!hoje) throw new Error('fixture sem coluna HOJE')
  return {
    id: 'a1d49dd5-a021-46ab-bf50-ee6f3c3d5f9e',
    engineVersion: ENGINE_VERSION_PRECO_OPERACAO,
    inputHash: 'deadbeefcafef00d1234567890abcdef',
    calculatedAt: '2026-09-08T20:27:55.884Z',
    hoje,
    anos: colunas.filter((c) => c.lado === 'reforma'),
    avisos: [],
    ...over,
  }
}

function detalheDe(
  colunas: ColunaDTO[],
  over: { caso?: Partial<CasoDTO>; resultado?: Partial<ResultadoDTO>; desatualizado?: boolean } = {},
): CasoDetalhe {
  return {
    caso: casoDTO(over.caso),
    componentes: [],
    empresa: EMPRESA,
    ultimoResultado: resultadoDTO(colunas, over.resultado),
    resultadoDesatualizado: over.desatualizado ?? false,
  }
}

// ── Leitura dos bytes do PDF ─────────────────────────────────────────────────────────────────────
// As strings DESENHADAS, na ordem: com as fontes da marca (Identity-H) o texto é glifo em hex,
// decodificado pelo ToUnicode de cada fonte — ver __tests__/helpers/pdf-texto.ts.
const textoDoPdf = (bytes: Uint8Array): string => textosDoPdf(bytes).join('\n')
/** O mesmo texto em fluxo contínuo: a prosa longa é quebrada em várias linhas pelo `splitTextToSize`,
 *  então frase inteira só se afirma aqui (o `textoDoPdf` serve para o que é escopo de LINHA). */
const textoCorrido = (bytes: Uint8Array): string => textosDoPdf(bytes).join(' ').replace(/\s+/g, ' ')
/** Nº de páginas: o jsPDF grava um objeto '/Type /Page\n' por página ('/Type /Pages' é a árvore). */
const paginasDoPdf = (bytes: Uint8Array): number =>
  (Buffer.from(bytes).toString('latin1').match(/\/Type \/Page\n/g) ?? []).length

/** A marca de estimativa que o papel usa nas colunas de 2027 em diante (§16.7). */
const MARCA_ESTIMATIVA = '(e)'

/** Byte de controle ou slot INDEFINIDO do cp1252 — a assinatura do texto que virou UTF-16. */
const FORA_DO_CP1252 = /[\u0000-\u001f\u007f-\u009f]/
function primeiroForaDoCp1252(textos: string[]): string | null {
  for (const t of textos) if (FORA_DO_CP1252.test(t)) return t
  return null
}

// ══════════════════════════════════════════════════════════════════════════════════════════════════
describe('5a — cp1252: ENCODING para TUDO, LIMPEZA só para o texto do SISTEMA', () => {
  it('acento passa intacto (a WinAnsi cobre latin-1 de graça)', () => {
    expect(paraPapel('Instalação de máquina em Chapecó/SC — ação')).toBe(
      'Instalação de máquina em Chapecó/SC - ação',
    )
  })

  it('a PONTUAÇÃO tipográfica vira ASCII em qualquer texto — ela não reescreve palavra', () => {
    expect(paraPapel('− 20,68%')).toBe('- 20,68%')
    expect(paraPapel('“aspas” e retic…')).toBe('"aspas" e retic...')
    expect(paraPapel('⚠ cuidado')).toBe(' cuidado')
  })

  it('o símbolo que se lê como PALAVRA só é traduzido no texto do sistema', () => {
    expect(paraPapelDoSistema('a → b')).toBe('a > b')
    expect(paraPapelDoSistema('Δ do total')).toBe('Delta do total')
    expect(paraPapelDoSistema('Σ tributos')).toBe('Soma tributos')
    expect(paraPapelDoSistema('a ≠ b')).toBe('a diferente de b')
    // no texto do USUÁRIO o mesmo símbolo não vira palavra: sai '?', visível e honesto — o papel não
    // pode reescrever uma palavra dentro de um nome que o cliente escolheu.
    expect(paraPapel('Δ do total')).toBe('? do total')
  })

  it('NBSP e NARROW NBSP do Intl viram espaço comum (imune à versão do ICU)', () => {
    expect(paraPapel('R$ 291,12')).toBe('R$ 291,12')
    expect(paraPapel('R$ 291,12')).toBe('R$ 291,12')
  })

  it('nada do que sai daqui está fora do cp1252 imprimível', () => {
    const bicho = 'преço 漢字 — • € 🚀'
    expect(FORA_DO_CP1252.test(paraPapel(bicho))).toBe(false)
    expect(FORA_DO_CP1252.test(paraPapelDoSistema(bicho))).toBe(false)
  })

  it('§16.1: código de regra do repositório NÃO chega ao papel do cliente', () => {
    expect(paraPapelDoSistema('Margem s/ preço econômico (BR-105)')).toBe('Margem s/ preço econômico')
    expect(paraPapelDoSistema('decisão humana, não derivada (BR-104): "Mercadoria"')).toBe(
      'decisão humana, não derivada: "Mercadoria"',
    )
    // o que NÃO é jargão continua inteiro
    expect(paraPapelDoSistema('+ ICMS (por fora) (17,00%)')).toBe('+ ICMS (por fora) (17,00%)')
    expect(paraPapelDoSistema('Lucro Presumido (Anexo III)')).toBe('Lucro Presumido (Anexo III)')
  })

  it('código composto do catálogo vira nome de tributo (chave de dicionário não vaza pro cliente)', () => {
    expect(paraPapelDoSistema('PISCOFINS')).toBe('PIS/Cofins')
    expect(paraPapelDoSistema('IBSCBS R$ 8,50')).toBe('IBS/CBS R$ 8,50')
    expect(paraPapelDoSistema('ICMS')).toBe('ICMS') // código simples se lê sozinho, não é tocado
  })

  // ── O motivo do split: a limpeza é CORRETA no texto do sistema e MUTILA o do usuário ───────────
  it('TEXTO DO USUÁRIO sai inteiro — nome de produto, § de contrato e sigla passam', () => {
    // um produto pode se chamar como o dono quiser, inclusive com um código entre parênteses que casa
    // com o padrão de código de regra do repositório
    expect(paraPapel('Bomba (G-100) inox')).toBe('Bomba (G-100) inox')
    expect(paraPapel('Serviço conforme § 2º do contrato')).toBe('Serviço conforme § 2º do contrato')
    expect(paraPapel('Consultoria PISCOFINS Ltda')).toBe('Consultoria PISCOFINS Ltda')
    expect(paraPapel('Cabo (BR-101) 5m')).toBe('Cabo (BR-101) 5m')
    // e a MESMA limpeza, aplicada a esse mesmo texto, é o que o mutilava — por isso ela não o vê
    expect(paraPapelDoSistema('Bomba (G-100) inox')).toBe('Bomba inox')
    expect(paraPapelDoSistema('Serviço conforme § 2º do contrato')).toBe('Serviço conformeº do contrato')
  })

  it('texto em NFD (o que o macOS cola) sai com ACENTO, não com "?" em cada um', () => {
    expect(paraPapel('Máquina de solda')).toBe('Máquina de solda')
    expect(paraPapel('Instalação no cliente')).toBe('Instalação no cliente')
    expect(paraPapel('Chapecó/SC')).toBe('Chapecó/SC')
    // e o resultado é idêntico ao da forma composta: é a MESMA palavra
    expect(paraPapel('Máquina')).toBe(paraPapel('Máquina'))
  })
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════
describe('5a — o TEXTO DO USUÁRIO chega ao papel como ele o escreveu', () => {
  it('nome do caso com código entre parênteses e em NFD sai inteiro e acentuado', async () => {
    const detalhe = detalheDe(colunasDaFixture(FIXTURE_PRESUMIDO), {
      caso: { nome: 'Máquina (G-100) bomba', unidade: 'peça' },
    })
    const t = textoDoPdf(await montarPdfPrecificacao(detalhe, EMITIDO))
    expect(t).toContain('Máquina (G-100) bomba')
    expect(t).toContain('peça')
    expect(t).not.toContain('Ma?quina')
  })

  it('descrição de item do orçamento também: o § e o código sobrevivem', async () => {
    const colunas = colunasComItens()
    for (const c of colunas) {
      for (const p of c.porParcela ?? []) {
        if (p.ordem === 1) p.descricao = 'Bomba (G-100), § 2º do contrato'
      }
    }
    const t = textoCorrido(await montarPdfPrecificacao(detalheDe(colunas), EMITIDO))
    expect(t).toContain('Bomba (G-100), § 2º do contrato')
  })

  it('mas o RÓTULO da espinha, que é do sistema, continua sem o código da regra', async () => {
    const t = textoDoPdf(await montarPdfPrecificacao(detalheDe(colunasDaFixture(FIXTURE_PRESUMIDO)), EMITIDO))
    expect(t).toContain('Margem s/ preço econômico')
    expect(t).not.toContain('BR-105')
  })
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════
describe('5a — AC-502: o PDF inteiro cabe no cp1252 e sai SÓ nas fontes da marca', () => {
  it('caso PURO em dia (Presumido/revenda, jsonb real)', async () => {
    const bytes = await montarPdfPrecificacao(detalheDe(colunasDaFixture(FIXTURE_PRESUMIDO)), EMITIDO)
    expect(String.fromCharCode(...bytes.slice(0, 4))).toBe('%PDF')
    expect(primeiroForaDoCp1252(textosDoPdf(bytes))).toBeNull()
    // Fontes da MARCA (Forum/Lora/Montserrat — manual da Contabilidade Ramos) e nenhuma helvetica: um
    // texto desenhado na fonte padrão do jsPDF seria um "esqueci de trocar a fonte" passando calado.
    expect(fontesUsadas(bytes)).toEqual(['Forum', 'Lora', 'Montserrat'])
    // E todo glifo desenhado tem ToUnicode (nenhum quadradinho de glifo ausente).
    expect(textosDoPdf(bytes).filter((t) => t.includes('\ufffd'))).toEqual([])
  })

  it('caso do SIMPLES (outro conjunto de tributos: DAS no lugar de ICMS+PIS/Cofins)', async () => {
    const bytes = await montarPdfPrecificacao(
      detalheDe(colunasDaFixture(FIXTURE_SIMPLES), { caso: { regime_vendedor: 'SIMPLES', simples_anexo: 'I' } }),
      EMITIDO,
    )
    expect(primeiroForaDoCp1252(textosDoPdf(bytes))).toBeNull()
    expect(fontesUsadas(bytes)).toEqual(['Forum', 'Lora', 'Montserrat'])
  })

  it('caso com TARJA de motor antigo e com OVERRIDE humano do crédito', async () => {
    const bytes = await montarPdfPrecificacao(
      detalheDe(colunasDaFixture(FIXTURE_PRESUMIDO), { resultado: { engineVersion: 'preco-operacao-1a' } }),
      EMITIDO,
    )
    expect(primeiroForaDoCp1252(textosDoPdf(bytes))).toBeNull()
    expect(fontesUsadas(bytes)).toEqual(['Forum', 'Lora', 'Montserrat'])
    expect(textoDoPdf(bytes)).toContain('preco-operacao-1a')
  })

  it('caso com coluna em ERRO e com quebra por item (misto)', async () => {
    const bytes = await montarPdfPrecificacao(detalheDe(colunasComItens()), EMITIDO)
    expect(primeiroForaDoCp1252(textosDoPdf(bytes))).toBeNull()
    expect(fontesUsadas(bytes)).toEqual(['Forum', 'Lora', 'Montserrat'])
  })
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════
describe('5a — AC-503: o número de capa é o TOTAL DA NOTA, nunca o preço econômico', () => {
  it('as caixas de capa trazem 291,12 (hoje) e 230,91 (2033), nessa ordem', async () => {
    const bytes = await montarPdfPrecificacao(detalheDe(colunasDaFixture(FIXTURE_PRESUMIDO)), EMITIDO)
    const textos = textosDoPdf(bytes)
    const naoVazio = (i: number) => textos.slice(i + 1).find((s) => s.trim() !== '')

    const iHoje = textos.indexOf('Hoje')
    const i2033 = textos.indexOf(`Em 2033 ${MARCA_ESTIMATIVA}`)
    expect(iHoje).toBeGreaterThan(-1)
    expect(i2033).toBeGreaterThan(iHoje)
    // logo depois do rótulo da linha vem a PRIMEIRA caixa: "O que o seu cliente paga"
    expect(naoVazio(iHoje)).toBe('R$ 291,12')
    expect(naoVazio(i2033)).toBe('R$ 230,91')
    expect(textos).toContain('O que o seu cliente paga')
    expect(textos).toContain('Custo do seu cliente B2B, já descontado o crédito')
  })

  it('o preço econômico existe como LINHA da conta, não como número de capa', async () => {
    const bytes = await montarPdfPrecificacao(detalheDe(colunasDaFixture(FIXTURE_PRESUMIDO)), EMITIDO)
    const textos = textosDoPdf(bytes)
    const iEconomico = textos.findIndex((t) => t.includes('Preço econômico'))
    expect(iEconomico).toBeGreaterThan(-1)
    // ele aparece DEPOIS das caixas de capa (que já foram desenhadas), nunca antes
    expect(iEconomico).toBeGreaterThan(textos.indexOf('O que o seu cliente paga'))
    // e a variação anunciada é a do TOTAL (-20,68%), não a do econômico
    expect(textoDoPdf(bytes)).toContain('-20,68%')
  })

  it('em B2C a terceira caixa vira "Tributos na nota" (não existe crédito a descontar)', async () => {
    const bytes = await montarPdfPrecificacao(
      detalheDe(colunasDaFixture(FIXTURE_PRESUMIDO), { caso: { cliente_tipo: 'b2c' } }),
      EMITIDO,
    )
    const textos = textosDoPdf(bytes)
    expect(textos).toContain('Tributos na nota')
    expect(textos).not.toContain('Custo do seu cliente B2B, já descontado o crédito')
    // no preço + por fora de HOJE: 60,12 + 0,00
    expect(textos.slice(textos.indexOf('Hoje') + 1).filter((s) => s.trim() !== '')[2]).toBe('R$ 60,12')
  })

  it('a variação do custo do comprador em 2027 é NOMEADA quando sobe (218,42 vs 214,70)', async () => {
    const t = textoCorrido(await montarPdfPrecificacao(detalheDe(colunasDaFixture(FIXTURE_PRESUMIDO)), EMITIDO))
    expect(t).toContain('R$ 218,42')
    expect(t).toContain('+1,73%')
    expect(t).toMatch(/SOBE/)
  })
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════
describe('5a — AC-506: a premissa impressa é a EFETIVA, com a marca de assumida', () => {
  it('município/cClassTrib/CST nulos saem com o valor usado e a marca', async () => {
    const detalhe = detalheDe(colunasDaFixture(FIXTURE_PRESUMIDO), {
      caso: { municipio_ibge: null, cclasstrib: null, cst_ibscbs: null },
    })
    const t = textoDoPdf(await montarPdfPrecificacao(detalhe, EMITIDO))
    expect(t).toContain('4204202')
    expect(t).toContain('Chapecó')
    expect(t).toContain('000001')
    expect(t).toMatch(/\b000\b/)
    expect(t).toContain('assumido pelo sistema')
    // e NUNCA "não informado" sozinho: toda ocorrência vem colada na marca de assumido
    for (const linha of t.split('\n')) {
      if (linha.includes('não informado')) expect(linha).toContain('assumido pelo sistema; não informado')
    }
  })

  it('premissa INFORMADA no caso sai marcada como informada, sem o nome do padrão', async () => {
    const detalhe = detalheDe(colunasDaFixture(FIXTURE_PRESUMIDO), {
      caso: { municipio_ibge: '3550308', cclasstrib: '200011', cst_ibscbs: '200' },
    })
    const t = textoDoPdf(await montarPdfPrecificacao(detalhe, EMITIDO))
    expect(t).toContain('3550308')
    expect(t).toContain('informado no caso')
    expect(t).not.toContain('4204202')
  })
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════
describe('5a — AC-508: lei × estimativa, e a marca nas colunas de 2027 em diante', () => {
  it('as colunas de 2027+ são marcadas e a nota nomeia fonte, data e natureza de estimativa', async () => {
    const t = textoCorrido(await montarPdfPrecificacao(detalheDe(colunasDaFixture(FIXTURE_PRESUMIDO)), EMITIDO))
    expect(t).toContain('2027 (e)')
    expect(t).toContain('2033 (e)')
    expect(t).not.toContain('2026 (e)') // 2026 é ano-teste: equivale a hoje, não depende da estimativa
    // §17: quem fixa, até quando, e o que JÁ é direito posto dentro do próprio número de 2027-2028
    expect(t).toContain('Senado Federal')
    expect(t).toContain('15/12/2026')
    expect(t).toContain('ADCT art. 127')
    expect(t).toContain('CENÁRIO')
    expect(t).toContain('08/09/2026') // a data da CONSULTA = calculatedAt
    expect(t).toMatch(/ainda NÃO foi fixada|AINDA NÃO/)
    // LEI, e nomeada como tal — a escada do ICMS e o fim de PIS/Cofins não são estimativa
    expect(t).toContain('já é LEI')
    expect(t).toContain('Emenda Constitucional 132')
  })

  it('REQ-010: as alíquotas de referência vêm do snapshot (IBS 18,50% / CBS 8,50%)', async () => {
    const t = textoCorrido(await montarPdfPrecificacao(detalheDe(colunasDaFixture(FIXTURE_PRESUMIDO)), EMITIDO))
    expect(t).toContain('IBS 18,50%')
    expect(t).toContain('CBS 8,50%')
    // prova de que não é literal: mudando o snapshot, muda o papel
    const outras = clonar(colunasDaFixture(FIXTURE_PRESUMIDO))
    for (const c of outras) for (const r of c.regras ?? []) if (r.codigo === 'IBS') r.aliquotaPct = '19,90'
    const t2 = textoCorrido(await montarPdfPrecificacao(detalheDe(outras), EMITIDO))
    expect(t2).toContain('IBS 19,90%')
    expect(t2).not.toContain('IBS 18,50%')
  })
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════
describe('5a — AC-507/AC-515: avisos, selo de ano-teste e override humano', () => {
  it('o selo de ano-teste fica ENCOSTADO na linha de 2026, não numa lista no fim', async () => {
    const t = textoDoPdf(await montarPdfPrecificacao(detalheDe(colunasDaFixture(FIXTURE_PRESUMIDO)), EMITIDO))
    const linhas = t.split('\n')
    const iSelo = linhas.findIndex((l) => l.toLowerCase().includes('ano-teste'))
    expect(iSelo).toBeGreaterThan(-1)
    // desenhado dentro da MESMA célula da tabela ano a ano: o '2026' vem imediatamente antes
    expect(linhas.slice(Math.max(0, iSelo - 2), iSelo).join(' ')).toContain('2026')
  })

  it('a união de avisos (resultado ∪ coluna ∪ custo) é impressa, deduplicada e sem sigla interna', async () => {
    const colunas = clonar(colunasDaFixture(FIXTURE_PRESUMIDO))
    const detalhe = detalheDe(colunas, { resultado: { avisos: ['aviso do resultado inteiro'] } })
    const t = textoDoPdf(await montarPdfPrecificacao(detalhe, EMITIDO))
    expect(t).toContain('aviso do resultado inteiro')
    expect(t).toContain('override de crédito') // veio de coluna.avisos + custo.avisos
    expect(t).not.toContain('BR-104') // §16.1: jargão de repositório não vai ao cliente
    expect(t).not.toContain('BR-105')
    // DEDUP medido contra o snapshot: o override aparece em `coluna.avisos` E em `custo.avisos`, nas
    // 9 colunas — 18 ocorrências no jsonb, de 2 textos distintos ('(hoje)' e '(reforma)'). A lista
    // impressa tem de ter exatamente 2 linhas. A asserção anterior procurava a frase
    // 'override de crédito em uso', que NÃO existe no aviso real (ele traz '(hoje)'/'(reforma)' no
    // meio): casava com ZERO linhas, e passaria igual sem dedup nenhum.
    const brutos = colunas
      .flatMap((c) => [...(c.avisos ?? []), ...(c.custo?.avisos ?? [])])
      .filter((a) => a.includes('override de crédito'))
    expect(brutos.length).toBeGreaterThan(10)
    expect(new Set(brutos).size).toBe(2)
    expect(t.split('\n').filter((l) => l.includes('override de crédito'))).toHaveLength(2)
  })

  it('AC-515: o override do crédito é dito na PÁGINA 1, junto do número', async () => {
    const bytes = await montarPdfPrecificacao(detalheDe(colunasDaFixture(FIXTURE_PRESUMIDO)), EMITIDO)
    const textos = textosDoPdf(bytes)
    const iOverride = textos.findIndex((s) => s.includes('definido manualmente'))
    expect(iOverride).toBeGreaterThan(-1)
    // antes da caixa de capa ⇒ está no topo da página 1
    expect(iOverride).toBeLessThan(textos.indexOf('O que o seu cliente paga'))
    // O 'BR-104' está DE VERDADE no snapshot (é o aviso do motor), e é isso que dá conteúdo à regra.
    // A asserção anterior olhava só a frase literal da página 1 — um texto escrito neste arquivo, que
    // nunca poderia conter a sigla: ela não tinha como falhar. Agora o alvo é o documento INTEIRO.
    const avisosBrutos = colunasDaFixture(FIXTURE_PRESUMIDO)
      .flatMap((c) => [...(c.avisos ?? []), ...(c.custo?.avisos ?? [])])
    expect(avisosBrutos.some((a) => a.includes('BR-104'))).toBe(true)
    expect(textos.filter((l) => l.includes('BR-10'))).toHaveLength(0)
  })

  it('sem override no snapshot, a frase não aparece', async () => {
    const colunas = clonar(colunasDaFixture(FIXTURE_PRESUMIDO))
    for (const c of colunas) for (const comp of c.custo?.componentes ?? []) comp.override = false
    const t = textoDoPdf(await montarPdfPrecificacao(detalheDe(colunas), EMITIDO))
    expect(t).not.toContain('definido manualmente')
  })
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════
describe('5a — AC-509: o rodapé sai em TODAS as páginas (passe final)', () => {
  it('disclaimer, engine, resultado_id, hash8, calculated_at, emissor e "Página X de Y"', async () => {
    const bytes = await montarPdfPrecificacao(detalheDe(colunasDaFixture(FIXTURE_PRESUMIDO)), EMITIDO)
    const textos = textosDoPdf(bytes)
    const paginas = paginasDoPdf(bytes)
    expect(paginas).toBeGreaterThanOrEqual(2) // um documento de 1 página não provaria nada

    const id = 'a1d49dd5-a021-46ab-bf50-ee6f3c3d5f9e'
    expect(textos.filter((s) => s.includes(id)).length).toBe(paginas)
    expect(textos.filter((s) => s.includes('não substitui a análise do seu contador')).length).toBe(paginas)
    expect(textos.filter((s) => s.includes(ENGINE_VERSION_PRECO_OPERACAO)).length).toBe(paginas)
    expect(textos.filter((s) => s.includes('deadbeef')).length).toBe(paginas)
    expect(textos.filter((s) => s.includes('Emitido por Usuária de Teste')).length).toBe(paginas)
    for (let p = 1; p <= paginas; p++) expect(textos).toContain(`Página ${p} de ${paginas}`)
    // o hash vai ABREVIADO (8), nunca inteiro
    expect(textoDoPdf(bytes)).not.toContain('deadbeefcafef00d1234567890abcdef')
  })

  it('a tarja âmbar é repetida no rodapé de todas as páginas', async () => {
    const bytes = await montarPdfPrecificacao(
      detalheDe(colunasDaFixture(FIXTURE_PRESUMIDO), { resultado: { engineVersion: 'preco-operacao-1a' } }),
      EMITIDO,
    )
    const textos = textosDoPdf(bytes)
    const paginas = paginasDoPdf(bytes)
    // 1 na tarja da página 1 (quebrada em N linhas) + 1 no rodapé de cada página. O fragmento é o COMEÇO
    // da frase: a quebra de linha depende da largura da fonte (Montserrat é mais larga que a helvetica).
    expect(textos.filter((s) => s.includes('gerado pelo motor preco-operacao-1a')).length).toBeGreaterThanOrEqual(paginas + 1)
  })
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════
describe('5a — AC-512: coluna em ERRO sai com o motivo, jamais R$ 0,00', () => {
  const MOTIVO = 'Calculadora oficial indisponível'

  function colunasComErroEm2027(): ColunaDTO[] {
    const colunas = semZeros(colunasDaFixture(FIXTURE_PRESUMIDO))
    const i = colunas.findIndex((c) => c.ano === 2027)
    colunas[i] = { lado: 'reforma', ano: 2027, erro: true, motivo: MOTIVO }
    return colunas
  }

  it('a espinha devolve traço para toda grandeza da coluna em erro (E4)', () => {
    const colunas = colunasComErroEm2027()
    const erro = colunas.find((c) => c.erro)
    if (!erro) throw new Error('coluna de erro não montada')
    for (const linha of montarLinhasResultado(colunas)) {
      const cel = linha.celula(erro)
      expect(cel.valor).not.toMatch(/R\$/)
      expect(cel.valor === '' || cel.valor === '—').toBe(true)
    }
  })

  it('o PDF nomeia o motivo e não põe R$ 0,00 no lugar da coluna', async () => {
    const bytes = await montarPdfPrecificacao(detalheDe(colunasComErroEm2027()), EMITIDO)
    const t = textoDoPdf(bytes)
    expect(t).toContain(MOTIVO)
    expect(t).not.toContain('R$ 0,00')
    expect(primeiroForaDoCp1252(textosDoPdf(bytes))).toBeNull()
  })

  // §17.4 mudou a âncora final: ela deixou de ser 2033 fixo e passou a ser o ÚLTIMO ano CALCULÁVEL,
  // porque com 2029-2033 bloqueados o número de capa viraria "—" e a peça perderia o motivo de existir.
  // Então tirar 2033 NÃO produz mais coluna ausente: produz 2032 como âncora.
  it('sem 2033, a âncora CAI para o último ano com número — e o papel diz qual é', async () => {
    const colunas = semZeros(colunasDaFixture(FIXTURE_PRESUMIDO)).filter((c) => c.ano !== 2033)
    const t = textoDoPdf(await montarPdfPrecificacao(detalheDe(colunas), EMITIDO))
    expect(t).toContain('Em 2032')
    expect(t).not.toContain('Em 2033')
    expect(t).not.toContain('não foi calculado neste estudo')
    expect(t).not.toContain('R$ 0,00')
  })

  it('com TODOS os anos da reforma ausentes, aí sim o papel diz que o ano não foi calculado', async () => {
    const colunas = semZeros(colunasDaFixture(FIXTURE_PRESUMIDO)).filter((c) => c.lado === 'hoje')
    const t = textoDoPdf(await montarPdfPrecificacao(detalheDe(colunas), EMITIDO))
    expect(t).toContain('não foi calculado neste estudo')
    expect(t).not.toContain('R$ 0,00')
  })
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════
/** Caso MISTO sintético: os itens do orçamento pendurados nas colunas reais, mais um ano em erro. */
function colunasComItens(): ColunaDTO[] {
  const colunas = semZeros(colunasDaFixture(FIXTURE_PRESUMIDO))
  const item = (ordem: number, descricao: string, natureza: 'revenda' | 'servico', base: ColunaDTO): ParcelaColunaDTO => ({
    ordem,
    natureza,
    descricao,
    coluna: clonar(base),
  })
  for (const c of colunas) {
    if (c.erro) continue
    c.porParcela = [
      item(1, 'Máquina de solda', 'revenda', c),
      item(2, 'Instalação no cliente', 'servico', c),
    ]
  }
  const i = colunas.findIndex((c) => c.ano === 2029)
  colunas[i] = { lado: 'reforma', ano: 2029, erro: true, motivo: 'Calculadora oficial indisponível' }
  return colunas
}

describe('5a — AC-513: quebra por item quando a operação é mista', () => {
  it('a tabela de itens sai com descrição, natureza, total hoje, total 2033 e variação', async () => {
    const t = textoCorrido(await montarPdfPrecificacao(detalheDe(colunasComItens()), EMITIDO))
    expect(t).toContain('Quebra por item do orçamento')
    expect(t).toContain('Máquina de solda')
    expect(t).toContain('Instalação no cliente')
    expect(t).toContain('Total em 2033')
  })

  it('sem porParcela, a seção inteira some (o caso puro fica igual ao que era)', async () => {
    const t = textoDoPdf(await montarPdfPrecificacao(detalheDe(colunasDaFixture(FIXTURE_PRESUMIDO)), EMITIDO))
    expect(t).not.toContain('Quebra por item do orçamento')
  })
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════
describe('5a — a frase de capa é GERADA POR REGRA, nunca digitada (§16.4 item 3)', () => {
  it('keep_margin_percent fala de margem mantida e lucro que cai em reais', async () => {
    const t = textoCorrido(await montarPdfPrecificacao(detalheDe(colunasDaFixture(FIXTURE_PRESUMIDO)), EMITIDO))
    expect(t).toContain('Mantendo a sua margem de 25,00%')
    expect(t).toContain('cai de R$ 72,78 para R$ 45,46')
    expect(t).not.toContain('keep_margin_percent')
  })

  it('keep_unit_profit vira outra frase, sobre o total da nota', async () => {
    const t = textoCorrido(
      await montarPdfPrecificacao(
        detalheDe(colunasDaFixture(FIXTURE_PRESUMIDO), { caso: { objetivo: 'keep_unit_profit' } }),
        EMITIDO,
      ),
    )
    expect(t).toContain('Para manter o seu lucro de R$ 72,78')
    expect(t).not.toContain('Mantendo a sua margem')
    expect(t).not.toContain('keep_unit_profit')
  })

  it('sem NENHUM ano da reforma a frase não inventa número: diz que o ano não foi calculado', async () => {
    const colunas = colunasDaFixture(FIXTURE_PRESUMIDO).filter((c) => c.lado === 'hoje')
    const t = textoCorrido(await montarPdfPrecificacao(detalheDe(colunas), EMITIDO))
    expect(t).toContain('não pôde ser calculada neste estudo')
    expect(t).not.toContain('Mantendo a sua margem')
  })

  // O cenário REAL da 5b: 2029+ bloqueados, 2027-2028 calculando. A frase tem de falar de 2028 — e o
  // número dela tem de ser o de 2028, não o de um ano que o estudo não calculou.
  it('com 2029+ bloqueados, a frase se ancora em 2028 e continua dizendo a verdade', async () => {
    const colunas = colunasDaFixture(FIXTURE_PRESUMIDO).filter((c) => c.lado === 'hoje' || (c.ano ?? 0) <= 2028)
    const t = textoCorrido(await montarPdfPrecificacao(detalheDe(colunas), EMITIDO))
    expect(t).toContain('2028')
    expect(t).toContain('Mantendo a sua margem')
    expect(t).not.toContain('não pôde ser calculada neste estudo')
  })
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════
describe('5a — a rota de export (§16.8): o que ela NÃO copia do molde dos simuladores', () => {
  /** O CÓDIGO da rota, sem comentários: o cabeçalho do arquivo NOMEIA as armadilhas que não copiou
   *  ('sem registrarEvento', 'sem createAdminClient'), e um teste que casasse no comentário puniria
   *  justamente a documentação que faz a próxima cópia não recair nelas. */
  const rota = () =>
    read(ROTA)
      // CRLF→LF ANTES de qualquer asserção. Sem isso, toda busca por literal com `\n` (a da ordem
      // try/carga/catch, logo abaixo) dá -1 num checkout Windows e passa no CI Linux: o teste vira
      // dependente de plataforma e reprova código correto na máquina de quem desenvolve.
      .replace(/\r\n/g, '\n')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^[ \t]*\/\/.*$/gm, '')

  it('a rota existe e é dinâmica', () => {
    expect(exists(ROTA)).toBe(true)
    expect(rota()).toMatch(/export const dynamic = 'force-dynamic'/)
  })

  it('o gate é a permissão de leitura da precificação, e 403 é texto', () => {
    const code = rota()
    expect(code).toContain("requirePermission('precificacao:read')")
    expect(code).toMatch(/status:\s*403/)
  })

  it('AC-511: zero registrarEvento, zero flip de status, zero createAdminClient, zero .from(', () => {
    const code = rota()
    expect(code).not.toMatch(/registrarEvento/)
    expect(code).not.toMatch(/'exportada'/)
    expect(code).not.toMatch(/createAdminClient/)
    expect(code).not.toMatch(/\.from\(/)
    expect(code).not.toMatch(/\.update\(/)
  })

  it('AC-505: arquivado exporta — a rota não gateia por status', () => {
    const code = rota()
    expect(code).not.toMatch(/status !== 'calculado'/)
    expect(code).not.toMatch(/'rascunho'/)
    expect(code).not.toMatch(/detalhe\.caso\.status/)
  })

  it('§16.8: a CARGA está DENTRO do try (getCasoDetalhe lança em caso misto)', () => {
    const code = rota()
    const iTry = code.indexOf('  try {\n    const detalhe')
    expect(iTry).toBeGreaterThan(-1)
    const iCarga = code.indexOf('await getCasoDetalhe(')
    const iCatch = code.indexOf('} catch (e) {')
    expect(iCarga).toBeGreaterThan(iTry)
    expect(iCarga).toBeLessThan(iCatch)
  })

  it('AC-504: os desfechos 409/200 vêm inteiros de decidirSnapshot, não de ifs da rota', () => {
    const code = rota()
    expect(code).toContain('decidirSnapshot({')
    expect(code).toContain('decisao.podeExportar')
    expect(code).toContain('status: decisao.httpStatus')
    expect(code).toContain('decisao.mensagemRecusa')
    expect(code).not.toMatch(/status:\s*409/) // nenhum 409 escrito à mão
  })

  it('404 quando o caso não existe; xlsx pelo ?formato; PDF é o default', () => {
    const code = rota()
    expect(code).toMatch(/if \(!detalhe\) return new Response\('Caso não encontrado\.', \{ status: 404 \}\)/)
    expect(code).toContain("searchParams.get('formato')")
    expect(code).toContain('montarWorkbookPrecificacao')
    expect(code).toContain('montarPdfPrecificacao')
  })

  it('o nome do arquivo translitera o acento ANTES do _ e carrega 8 dígitos do resultado', () => {
    const code = rota()
    expect(code).toContain("normalize('NFD')")
    const iNfd = code.indexOf("normalize('NFD')")
    const iUnderscore = code.indexOf("replace(/[^\\w-]/g, '_')")
    expect(iUnderscore).toBeGreaterThan(iNfd)
    expect(code).toContain('referencia.slice(0, 8)')
    expect(code).toContain('ultimoResultado.id')
    expect(code).toContain("'Content-Disposition'")
    expect(code).toContain("attachment; filename=")
    expect(code).toContain("'Cache-Control': 'no-store'")
    expect(code).toContain('body as unknown as BodyInit')
  })
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════
/**
 * Massa no formato do objetivo `keep_price`. O motor fixa o preço ECONÔMICO (`precoFixado`, em
 * `motor/preco-operacao/precificar.ts`) e calcula cada tributo por fora como preço × alíquota; o total
 * da nota é preço + Σ por fora. Esta função reproduz exatamente essa regra sobre as colunas reais, sem
 * tocar a fixture: em 2033, IBS 18,50% + CBS 8,50% sobre R$ 291,12 dão R$ 369,73 de nota — o número
 * que a frase de capa anunciava como sendo R$ 291,12.
 */
function colunasKeepPrice(): ColunaDTO[] {
  const colunas = clonar(colunasDaFixture(FIXTURE_PRESUMIDO))
  const hoje = colunas.find((c) => c.lado === 'hoje')
  const preco = Number(hoje?.preco?.precoEconomico)
  if (!Number.isFinite(preco)) throw new Error('fixture sem preço econômico em HOJE')
  for (const c of colunas) {
    if (c.erro || !c.preco) continue
    c.preco.precoEconomico = preco.toFixed(2)
    let porFora = 0
    for (const t of c.preco.tributosPorFora) {
      const aliq = Number(t.aliquotaPct.replace(',', '.'))
      const valor = Math.round(preco * aliq) / 100
      t.valor = valor.toFixed(2)
      porFora += valor
    }
    c.preco.totalTributosPorFora = porFora.toFixed(2)
    c.preco.totalNota = (preco + porFora).toFixed(2)
  }
  return colunas
}

describe('5a — a frase de capa diz a VERDADE sobre o que o objetivo mantém', () => {
  it('keep_price mantém o preço DO VENDEDOR, e a frase diz para quanto vai o total da nota', async () => {
    const bytes = await montarPdfPrecificacao(
      detalheDe(colunasKeepPrice(), { caso: { objetivo: 'keep_price', preco_hoje: '291.12' } }),
      EMITIDO,
    )
    const t = textoCorrido(bytes)
    expect(t).toContain('Mantendo o preço que fica com você, R$ 291,12')
    expect(t).toContain('sobe de R$ 291,12 para R$ 369,73')
    expect(t).toContain('+27,00%')
    // a afirmação antiga — "R$ 291,12 na nota" — era desmentida pela caixa logo abaixo
    expect(t).not.toContain('R$ 291,12 na nota')
  })

  it('e a frase concorda com a CAIXA: as duas dizem R$ 369,73 em 2033', async () => {
    const textos = textosDoPdf(
      await montarPdfPrecificacao(
        detalheDe(colunasKeepPrice(), { caso: { objetivo: 'keep_price', preco_hoje: '291.12' } }),
        EMITIDO,
      ),
    )
    const i = textos.indexOf(`Em 2033 ${MARCA_ESTIMATIVA}`)
    expect(i).toBeGreaterThan(-1)
    expect(textos.slice(i + 1).find((x) => x.trim() !== '')).toBe('R$ 369,73')
  })

  it('keep_margin_percent com lucro que CAI: a moral vale, e é dita', async () => {
    const t = textoCorrido(await montarPdfPrecificacao(detalheDe(colunasDaFixture(FIXTURE_PRESUMIDO)), EMITIDO))
    expect(t).toContain('cai de R$ 72,78 para R$ 45,46')
    expect(t).toContain('manter a margem em percentual não mantém o lucro em reais')
  })

  it('keep_margin_percent com lucro que NÃO cai (Simples real): a moral NÃO é dita', async () => {
    // Fixture de produção: lucro R$ 0,00 em todos os anos. A moral fixa saía como
    // "o lucro fica em R$ 0,00 ... : manter a margem não mantém o lucro em reais" — desmentida pelos
    // próprios números — e calava o único fato do caso: o total da nota sobe 25%.
    const t = textoCorrido(
      await montarPdfPrecificacao(
        detalheDe(colunasDaFixture(FIXTURE_SIMPLES), { caso: { regime_vendedor: 'SIMPLES', simples_anexo: 'I' } }),
        EMITIDO,
      ),
    )
    expect(t).not.toContain('manter a margem em percentual não mantém o lucro em reais')
    expect(t).not.toContain('Mantendo a sua margem de 0,00%')
    expect(t).toContain('sobe de R$ 1,04 para R$ 1,30')
    expect(t).toContain('+25,00%')
  })
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════
describe('5a — o título do ano de virada sai do SINAL, como o resto da prosa', () => {
  it('Presumido real: o custo do comprador SOBE em 2027 — o título afirma a dor', async () => {
    const t = textoCorrido(await montarPdfPrecificacao(detalheDe(colunasDaFixture(FIXTURE_PRESUMIDO)), EMITIDO))
    expect(t).toContain('Por que 2027 já dói')
  })

  it('quando total da nota e custo do comprador CAEM em 2027, o título não inventa dor', async () => {
    const colunas = clonar(colunasDaFixture(FIXTURE_PRESUMIDO))
    const c2027 = colunas.find((c) => c.ano === 2027)
    if (!c2027?.comprador) throw new Error('fixture sem comprador em 2027')
    c2027.comprador.custoCompradorLiquido = '200.00' // hoje = 214,70 ⇒ cai
    const t = textoCorrido(await montarPdfPrecificacao(detalheDe(colunas), EMITIDO))
    expect(t).not.toContain('Por que 2027 já dói')
    expect(t).toContain('O que muda em 2027')
  })
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════
describe('5a — "O que já é LEI" é DERIVADO das regras do snapshot, não texto fixo', () => {
  /** A frase da LEI isolada do resto da página (a prosa da estimativa vem logo depois). */
  const fraseDaLei = (t: string): string =>
    t.slice(t.indexOf('O que já é LEI'), t.indexOf('Emenda Constitucional'))

  it('Presumido: nomeia a escada do ICMS e o fim de PIS/Cofins, com os ANOS vindos do snapshot', async () => {
    const t = textoCorrido(await montarPdfPrecificacao(detalheDe(colunasDaFixture(FIXTURE_PRESUMIDO)), EMITIDO))
    const frase = fraseDaLei(t)
    expect(frase).toContain('redução gradual do ICMS a partir de 2029')
    expect(frase).toContain('PIS/Cofins em 2027')
  })

  it('REQ-010: mudando o ano em que a alíquota cai no snapshot, a frase muda junto', async () => {
    const colunas = clonar(colunasDaFixture(FIXTURE_PRESUMIDO))
    // antecipa a queda do ICMS para 2028 no próprio snapshot
    const c2028 = colunas.find((c) => c.ano === 2028)
    const icms = (c2028?.regras ?? []).find((r) => r.codigo === 'ICMS')
    if (!icms) throw new Error('fixture sem ICMS em 2028')
    icms.aliquotaPct = '15,30'
    const frase = fraseDaLei(textoCorrido(await montarPdfPrecificacao(detalheDe(colunas), EMITIDO)))
    expect(frase).toContain('a partir de 2028')
    expect(frase).not.toContain('a partir de 2029')
  })

  it('SERVIÇO puro (só ISS): a frase não fala de ICMS nem de PIS/Cofins, que o caso não tem', async () => {
    const colunas = clonar(colunasDaFixture(FIXTURE_PRESUMIDO)).map((c) => {
      if (!c.regras) return c
      const iss = { codigo: 'ISS', aliquotaPct: '5,00', modo: 'INCLUDED' as const, ruleVersion: 'PRECIFICACAO-SERVICO@1' }
      const daReforma = c.regras.filter((r) => r.codigo === 'IBS' || r.codigo === 'CBS')
      return { ...c, regras: c.lado === 'hoje' || c.ano === 2026 ? [iss] : daReforma }
    })
    const t = textoCorrido(await montarPdfPrecificacao(detalheDe(colunas, { caso: { naturezas: ['servico'] } }), EMITIDO))
    const frase = fraseDaLei(t)
    expect(frase).toContain('o fim do ISS em 2027')
    expect(frase).not.toContain('ICMS')
    expect(frase).not.toMatch(/PIS|Cofins/)
  })
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════
describe('5a — B2C: o papel não fala do crédito que o consumidor final não tem', () => {
  const b2c = () => detalheDe(colunasDaFixture(FIXTURE_PRESUMIDO), { caso: { cliente_tipo: 'b2c' } })

  it('a prosa do ano de virada deixa de falar do "seu cliente empresa"', async () => {
    const t = textoCorrido(await montarPdfPrecificacao(b2c(), EMITIDO))
    expect(t).not.toContain('seu cliente empresa')
    expect(t).toContain('não há crédito a aproveitar')
    // em B2B a mesma seção continua nomeando o comprador
    const b2b = textoCorrido(await montarPdfPrecificacao(detalheDe(colunasDaFixture(FIXTURE_PRESUMIDO)), EMITIDO))
    expect(b2b).toContain('seu cliente empresa')
  })

  it('a quarta coluna do ano a ano vira "Tributos na nota", a mesma grandeza da capa', async () => {
    const textos = textosDoPdf(await montarPdfPrecificacao(b2c(), EMITIDO))
    expect(textos.filter((s) => s === 'Tributos na nota').length).toBeGreaterThanOrEqual(2) // capa + tabela
    expect(textos).not.toContain('Custo do comprador')
  })

  it('o bloco de comprador da espinha continua (AC-501), mas dizendo por que está ali', async () => {
    const t = textoCorrido(await montarPdfPrecificacao(b2c(), EMITIDO))
    expect(t).toContain('Comprador (B2B)') // a key da espinha não some do papel
    expect(t).toContain('venda é a CONSUMIDOR FINAL (B2C)')
  })

  it('em B2B nada disso muda', async () => {
    const t = textoCorrido(await montarPdfPrecificacao(detalheDe(colunasDaFixture(FIXTURE_PRESUMIDO)), EMITIDO))
    expect(t).toContain('Custo do comprador')
    expect(t).not.toContain('venda é a CONSUMIDOR FINAL')
  })
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════
describe('5a — a tarja de motor antigo CABE na página (não sai cortada na borda)', () => {
  it('toda linha do rodapé cabe na largura útil, tarja inclusive', async () => {
    const bytes = await montarPdfPrecificacao(
      detalheDe(colunasDaFixture(FIXTURE_PRESUMIDO), { resultado: { engineVersion: 'preco-operacao-1a' } }),
      EMITIDO,
    )
    const { jsPDF } = await import('jspdf')
    const regua = new jsPDF({ format: 'a4', unit: 'pt', orientation: 'portrait' })
    regua.setFont('helvetica', 'normal')
    regua.setFontSize(6.5) // o corpo do rodapé
    const util = regua.internal.pageSize.getWidth() - 2 * 40

    const linhas = textosDoPdf(bytes).filter(
      (s) => s.includes('preco-operacao-1a') || s.includes('não substitui a análise'),
    )
    expect(linhas.length).toBeGreaterThan(0)
    for (const l of linhas) expect(regua.getTextWidth(l)).toBeLessThanOrEqual(util)
    // e ela foi QUEBRADA, não encurtada: o fim da frase continua no papel
    expect(textoCorrido(bytes)).toContain('recalcule o caso antes de usar este documento')
  })
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════
describe('5a — §16.3: o PDF recusa o que o XLSX já recusava (defesa em profundidade)', () => {
  const cols = () => colunasDaFixture(FIXTURE_PRESUMIDO)

  it('rascunho que nunca rodou', async () => {
    const d = detalheDe(cols())
    d.ultimoResultado = null
    d.caso = casoDTO({ input_hash: null, status: 'rascunho' })
    await expect(montarPdfPrecificacao(d, EMITIDO)).rejects.toThrow(SnapshotIndisponivelError)
    await expect(montarPdfPrecificacao(d, EMITIDO)).rejects.toThrow(/Calcule o caso antes de exportar/)
  })

  it('caso calculado cujo snapshot não foi lido — não é a mesma coisa que rascunho', async () => {
    const d = detalheDe(cols())
    d.ultimoResultado = null
    await expect(montarPdfPrecificacao(d, EMITIDO)).rejects.toThrow(/Não foi possível ler o cálculo/)
  })

  it('hash divergente: o papel misturaria premissa VIVA com número de anteontem', async () => {
    const d = detalheDe(cols(), { desatualizado: true })
    await expect(montarPdfPrecificacao(d, EMITIDO)).rejects.toThrow(SnapshotIndisponivelError)
    await expect(montarPdfPrecificacao(d, EMITIDO)).rejects.toThrow(/Recalcule antes de exportar/)
  })

  it('motor antigo NÃO é recusa: sai documento, com tarja (§16.3, AC-504)', async () => {
    const bytes = await montarPdfPrecificacao(
      detalheDe(cols(), { resultado: { engineVersion: 'preco-operacao-1a' } }),
      EMITIDO,
    )
    expect(textoDoPdf(bytes)).toContain('preco-operacao-1a')
  })

  it('arquivado exporta — o gate é permissão + snapshot, nunca o status (AC-505)', async () => {
    const t = textoDoPdf(
      await montarPdfPrecificacao(detalheDe(cols(), { caso: { status: 'arquivado' } }), EMITIDO),
    )
    expect(t).toContain('R$ 291,12')
  })
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════
/**
 * A ROTA, EXERCITADA DE VERDADE (§16.3 / AC-504 / AC-505).
 *
 * O bloco acima lê o ARQUIVO da rota e prova a ausência das armadilhas do molde — o que uma análise
 * estática faz bem. O que ela não faz é provar COMPORTAMENTO: com o gate do 409 neutralizado
 * (`if (false && ...)`, todas as strings que os testes estáticos procuram intactas no arquivo), as 107
 * asserções da sprint continuavam VERDES e a rota devolvia 200 para um caso sem cálculo nenhum.
 *
 * Aqui o handler `GET` é chamado de verdade. Os únicos mocks são a fronteira: a permissão e a leitura
 * do caso. Os exportadores rodam inteiros, sobre o `colunas_json` REAL de produção, para que o
 * content-type e o nome do arquivo sejam os que o navegador vai receber.
 */
describe('5a — a rota de export, chamada de verdade', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { requirePermission } = require('@/lib/auth') as { requirePermission: jest.Mock }
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { getCasoDetalhe } = require('@/app/(app)/precificacao/_lib/queries') as { getCasoDetalhe: jest.Mock }
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { GET } = require('@/app/(app)/precificacao/[casoId]/export/route') as {
    GET: (req: Request, ctx: { params: Promise<{ casoId: string }> }) => Promise<Response>
  }

  const chamar = (query = '') =>
    GET(new Request(`https://controle.f5/precificacao/${casoDTO().id}/export${query}`), {
      params: Promise.resolve({ casoId: casoDTO().id }),
    })

  beforeEach(() => {
    jest.clearAllMocks()
    consultasDaTrilha.length = 0
    requirePermission.mockResolvedValue({ id: 'u0000000-0000-4000-8000-000000000001', nome: 'Usuária de Teste', email: EMITIDO.email })
    getCasoDetalhe.mockResolvedValue(detalheDe(colunasDaFixture(FIXTURE_PRESUMIDO)))
  })

  it('403 quando a permissão de export é negada — e o caso nem chega a ser lido', async () => {
    requirePermission.mockRejectedValue(new Error('sem permissão'))
    const r = await chamar()
    expect(r.status).toBe(403)
    expect(await r.text()).toMatch(/Sem permissão/)
    expect(getCasoDetalhe).not.toHaveBeenCalled()
  })

  it('404 quando o caso não existe', async () => {
    getCasoDetalhe.mockResolvedValue(null)
    const r = await chamar()
    expect(r.status).toBe(404)
  })

  // ── Os TRÊS estados que recusam (§16.3). Um `it` por estado: o 409 não é um só. ────────────────
  it('409 no rascunho que nunca foi calculado', async () => {
    const d = detalheDe(colunasDaFixture(FIXTURE_PRESUMIDO))
    d.ultimoResultado = null
    d.caso = casoDTO({ input_hash: null, status: 'rascunho' })
    getCasoDetalhe.mockResolvedValue(d)
    const r = await chamar()
    expect(r.status).toBe(409)
    expect(await r.text()).toBe('Calcule o caso antes de exportar.')
    expect(r.headers.get('Content-Type')).toMatch(/text\/plain/)
  })

  it('409 no caso calculado cujo snapshot NÃO carregou (≠ rascunho)', async () => {
    const d = detalheDe(colunasDaFixture(FIXTURE_PRESUMIDO))
    d.ultimoResultado = null
    getCasoDetalhe.mockResolvedValue(d)
    const r = await chamar()
    expect(r.status).toBe(409)
    expect(await r.text()).toMatch(/Não foi possível ler o cálculo/)
  })

  it('409 com hash divergente — premissa viva ao lado de número velho', async () => {
    getCasoDetalhe.mockResolvedValue(detalheDe(colunasDaFixture(FIXTURE_PRESUMIDO), { desatualizado: true }))
    const r = await chamar()
    expect(r.status).toBe(409)
    expect(await r.text()).toMatch(/Recalcule antes de exportar/)
  })

  // ── Os que SAEM ───────────────────────────────────────────────────────────────────────────────
  it('200 em dia: PDF de verdade, com o Content-Disposition transliterado', async () => {
    const r = await chamar()
    expect(r.status).toBe(200)
    expect(r.headers.get('Content-Type')).toBe('application/pdf')
    expect(r.headers.get('Cache-Control')).toBe('no-store')
    // 'Máquina de solda - instalação' → sem acento, sem '?' no nome do anexo
    expect(r.headers.get('Content-Disposition')).toBe(
      'attachment; filename="precificacao-Maquina_de_solda_-_instalacao-a1d49dd5.pdf"',
    )
    const corpo = new Uint8Array(await r.arrayBuffer())
    expect(String.fromCharCode(...corpo.slice(0, 4))).toBe('%PDF')
    // Papel que sai da tela vai para a trilha: quem levou qual snapshot, em qual formato.
    const trilha = consultasDaTrilha.filter((c) => /insert into precificacao\.audit_log/.test(c.sql))
    expect(trilha).toHaveLength(1)
    expect(trilha[0].params).toContain('precificacao_exportada')
    expect(String(trilha[0].params?.[6])).toContain('a1d49dd5-a021-46ab-bf50-ee6f3c3d5f9e')
  })

  it('200 com TARJA quando o motor é antigo (AC-504: motor velho não é 409)', async () => {
    getCasoDetalhe.mockResolvedValue(
      detalheDe(colunasDaFixture(FIXTURE_PRESUMIDO), { resultado: { engineVersion: 'preco-operacao-1a' } }),
    )
    const r = await chamar()
    expect(r.status).toBe(200)
    expect(textoDoPdf(new Uint8Array(await r.arrayBuffer()))).toContain('preco-operacao-1a')
  })

  it('AC-505: caso ARQUIVADO exporta — arquivado é justamente o histórico que se imprime', async () => {
    getCasoDetalhe.mockResolvedValue(
      detalheDe(colunasDaFixture(FIXTURE_PRESUMIDO), { caso: { status: 'arquivado' } }),
    )
    const r = await chamar()
    expect(r.status).toBe(200)
  })

  it('?formato=xlsx devolve a planilha, com o content-type do OOXML e a extensão certa', async () => {
    const r = await chamar('?formato=xlsx')
    expect(r.status).toBe(200)
    expect(r.headers.get('Content-Type')).toBe(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    )
    expect(r.headers.get('Content-Disposition')).toContain('.xlsx"')
    // a assinatura ZIP do OOXML: é uma pasta de verdade, não um PDF renomeado
    expect(Array.from(new Uint8Array(await r.arrayBuffer()).slice(0, 2))).toEqual([0x50, 0x4b])
  })

  it('?formato=XLSX (caixa alta) devolve a PLANILHA, não um PDF calado', async () => {
    const r = await chamar('?formato=XLSX')
    expect(r.status).toBe(200)
    expect(r.headers.get('Content-Type')).toBe(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    )
  })

  it('?formato desconhecido é 400 — quem pediu errado fica sabendo', async () => {
    for (const q of ['?formato=json', '?formato=csv', '?formato=xls']) {
      const r = await chamar(q)
      expect(r.status).toBe(400)
      expect(await r.text()).toMatch(/Formato inválido/)
    }
  })

  it('?formato ausente ou vazio continua sendo PDF (é o link da tela)', async () => {
    for (const q of ['', '?formato=']) {
      const r = await chamar(q)
      expect(r.status).toBe(200)
      expect(r.headers.get('Content-Type')).toBe('application/pdf')
    }
  })

  it('500 quando a CARGA lança (getCasoDetalhe lança em caso misto, §15.11 D5)', async () => {
    getCasoDetalhe.mockRejectedValue(new Error('falha lendo precificacao_parcelas'))
    const erro = jest.spyOn(console, 'error').mockImplementation(() => {})
    const r = await chamar()
    expect(r.status).toBe(500)
    erro.mockRestore()
  })
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════
describe('§16.1 — nenhuma CHAVE do motor sobrevive no papel do cliente', () => {
  // Achado ao LER o PDF gerado com os números de produção, depois de os portões estarem verdes: a
  // quebra dos créditos usa a chave de `creditosPorTributo` como rótulo, e o crédito de IBS/CBS
  // chegava à peça comercial como `IBSCBS R$ 27,00`. Nenhum teste pegava, porque todos olhavam para
  // rótulo de LINHA e para texto do usuário — ninguém olhava para a SUBLINHA da célula.
  const COMPOSTOS = ['IBSCBS', 'PISCOFINS']

  it('o caso Presumido (crédito de IBS/CBS nos anos da reforma) não imprime a chave crua', async () => {
    const bytes = await montarPdfPrecificacao(detalheDe(colunasDaFixture(FIXTURE_PRESUMIDO)), EMITIDO)
    const texto = textoDoPdf(bytes)
    // a sonda: o crédito composto EXISTE no snapshot, senão o teste passaria por ausência de dado
    const temCredito = colunasDaFixture(FIXTURE_PRESUMIDO).some((c) => Object.keys(c.custo?.creditosPorTributo ?? {}).includes('IBSCBS'))
    expect(temCredito).toBe(true)
    for (const chave of COMPOSTOS) expect(texto).not.toContain(chave)
    // e o nome legível ESTÁ lá, no lugar da chave
    expect(texto).toContain('IBS/CBS')
  })

  it('o caso Simples também não imprime chave crua', async () => {
    const bytes = await montarPdfPrecificacao(
      detalheDe(colunasDaFixture(FIXTURE_SIMPLES), { caso: { regime_vendedor: 'SIMPLES', simples_anexo: 'I' } }),
      EMITIDO,
    )
    const texto = textoDoPdf(bytes)
    for (const chave of COMPOSTOS) expect(texto).not.toContain(chave)
  })
})
