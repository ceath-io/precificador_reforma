/** @jest-environment jsdom */
/**
 * A LISTA e o ESTADO DO SNAPSHOT (spec v2 §16.3/§16.6, fatia 5a).
 *
 * Duas coisas são provadas aqui, e as duas são regras de HONESTIDADE, não de layout:
 *
 * 1. `decidirSnapshot` — os quatro desfechos possíveis, com a distinção que dois desenhos concorrentes
 *    erraram em direções opostas: hash divergente RECUSA (o papel misturaria premissa viva com número
 *    velho) e motor antigo EXPORTA COM TARJA (arquivar é terminal: recusar tornaria todo caso arquivado
 *    sob motor antigo impossível de imprimir, e bloquearia os 2 únicos casos que existem em produção).
 *
 * 2. `resumoParaLista` — que a lista mostra o TOTAL DA NOTA e não o preço econômico, e que onde não há
 *    número honesto vai traço + o motivo. Os números vêm das fixtures REAIS de produção.
 */
import fs from 'fs'
import path from 'path'
import { decidirSnapshot } from '@/app/(app)/precificacao/_lib/export-estado'
import { resumoParaLista } from '@/app/(app)/precificacao/_lib/resultado-linhas'
import type { ColunaDTO, ResultadoDTO, ResumoPrecoCaso } from '@/app/(app)/precificacao/_lib/types'

const APP = path.join(__dirname, '../..')
const read = (p: string) => fs.readFileSync(path.join(APP, p), 'utf-8')
/**
 * Código SEM comentários. Necessário porque nesta base os comentários explicam o que o arquivo
 * deliberadamente NÃO faz ("sem registrarEvento", "sem createAdminClient") — e um teste estático que
 * varre o texto cru acusa a EXPLICAÇÃO como se fosse a infração. Foi assim que este arquivo nasceu
 * vermelho contra uma rota correta.
 */
const semComentarios = (src: string) =>
  src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*(\/\/|\*).*$/gm, '')
const FIXTURES = path.join(__dirname, '../fixtures/precificacao')
const lerColunas = (n: string) => JSON.parse(fs.readFileSync(path.join(FIXTURES, n), 'utf-8')) as ColunaDTO[]

const ENGINE_DA_FIXTURE = 'preco-operacao-1a'
const ENGINE_NOVO = 'preco-operacao-9z'

function resultadoDe(arquivo: string, hash = 'hash-do-caso'): ResultadoDTO {
  const cols = lerColunas(arquivo)
  return {
    id: 'a1d49dd5-a021-46ab-bf50-ee6f3c3d5f9e',
    engineVersion: ENGINE_DA_FIXTURE,
    inputHash: hash,
    calculatedAt: '2026-09-08T20:27:55.884Z',
    hoje: cols.find((c) => c.lado === 'hoje')!,
    anos: cols.filter((c) => c.lado === 'reforma'),
    avisos: [],
  }
}

describe('§16.3 — decidirSnapshot: quando há número, quando há tarja, quando recusa', () => {
  const base = { engineVersion: ENGINE_DA_FIXTURE, engineAtual: ENGINE_DA_FIXTURE }

  it('sem snapshot nenhum: recusa com 409 e a lista mostra Rascunho', () => {
    const d = decidirSnapshot({ ...base, temSnapshot: false, desatualizado: false })
    expect(d.estado).toBe('sem_snapshot')
    expect(d.podeExportar).toBe(false)
    expect(d.httpStatus).toBe(409)
    expect(d.mostraNumero).toBe(false)
    expect(d.chip).toBe('Rascunho')
  })

  it('caso JÁ CALCULADO cujo snapshot não carregou não vira "rascunho" — vira "Não carregado"', () => {
    // A leitura de precificacao_resultados em getCasoDetalhe só loga o erro e segue, e a lista tem teto.
    // Chamar isso de rascunho seria a tela AFIRMAR que o caso nunca foi calculado quando ele foi.
    const d = decidirSnapshot({ ...base, temSnapshot: false, desatualizado: false, casoFoiCalculado: true })
    expect(d.estado).toBe('nao_carregado')
    expect(d.chip).toBe('Não carregado')
    expect(d.podeExportar).toBe(false)
    expect(d.mostraNumero).toBe(false)
  })

  it('hash divergente RECUSA: o documento misturaria premissa viva com número de anteontem', () => {
    const d = decidirSnapshot({ ...base, temSnapshot: true, desatualizado: true })
    expect(d.estado).toBe('desatualizado')
    expect(d.podeExportar).toBe(false)
    expect(d.httpStatus).toBe(409)
    expect(d.mensagemRecusa).toMatch(/[Rr]ecalcule/)
    expect(d.mostraNumero).toBe(false)
    expect(d.chip).toBe('Recalcular')
  })

  // O primeiro uso em produção (15-set) caiu exatamente aqui: os 2 casos existentes foram calculados
  // em 08-set, e as sprints seguintes acrescentaram campos ao `inputHashDoCaso` (IPI de saída e IS na
  // 2a, ISS na 3a, itens do orçamento na 4a). O hash deixou de bater SEM ninguém editar nada, e a tela
  // acusava "o caso foi editado" — mandando o usuário procurar uma mudança que não existia.
  it('hash divergente COM motor antigo diz que o SISTEMA mudou, não que o usuário editou', () => {
    const d = decidirSnapshot({
      temSnapshot: true, desatualizado: true, engineVersion: ENGINE_DA_FIXTURE, engineAtual: ENGINE_NOVO,
    })
    expect(d.mensagemRecusa).toContain('versão anterior do sistema')
    expect(d.mensagemRecusa).not.toContain('editado')
    expect(d.podeExportar).toBe(false)
  })

  it('hash divergente com o motor ATUAL diz que o caso foi editado — aí é verdade', () => {
    const d = decidirSnapshot({ ...base, temSnapshot: true, desatualizado: true })
    expect(d.mensagemRecusa).toContain('editado')
  })

  it('motor antigo EXPORTA, com tarja — e a lista mostra o número com o chip da versão', () => {
    const d = decidirSnapshot({
      temSnapshot: true, desatualizado: false, engineVersion: ENGINE_DA_FIXTURE, engineAtual: ENGINE_NOVO,
    })
    expect(d.estado).toBe('motor_antigo')
    expect(d.podeExportar).toBe(true)
    expect(d.httpStatus).toBe(200)
    expect(d.tarja).toContain(ENGINE_DA_FIXTURE)
    expect(d.tarja).toContain(ENGINE_NOVO)
    expect(d.mostraNumero).toBe(true)
    expect(d.chip).toBe('motor 1a')
  })

  it('engineVersion NULL conta como motor antigo (não como "em dia")', () => {
    const d = decidirSnapshot({ temSnapshot: true, desatualizado: false, engineVersion: null, engineAtual: ENGINE_NOVO })
    expect(d.estado).toBe('motor_antigo')
    expect(d.podeExportar).toBe(true)
  })

  it('em dia: exporta limpo, sem tarja e sem chip', () => {
    const d = decidirSnapshot({ ...base, temSnapshot: true, desatualizado: false })
    expect(d.estado).toBe('em_dia')
    expect(d.podeExportar).toBe(true)
    expect(d.tarja).toBeNull()
    expect(d.chip).toBeNull()
    expect(d.mostraNumero).toBe(true)
  })
})

describe('§16.6 — resumoParaLista com os snapshots REAIS de produção', () => {
  it('Presumido/revenda: a lista mostra o TOTAL DA NOTA, 291,12 → 230,91, Δ −20,68%', () => {
    const r = resumoParaLista({
      casoInputHash: 'hash-do-caso',
      resultado: resultadoDe('colunas-presumido-revenda.json'),
      engineAtual: ENGINE_DA_FIXTURE,
    })
    expect(r.estado).toBe('em_dia')
    expect(r.mostraNumero).toBe(true)
    expect(r.totalHoje).toBe('291.12')
    expect(r.totalFinal).toBe('230.91')
    expect(r.anoFinal).toBe(2033)
    expect(r.deltaPct).toBe('-20,68%')
    expect(r.motivoFinal).toBeNull()
  })

  it('NÃO é o preço econômico: ele cairia para 181,82 (−37,54%) e contaria a história errada', () => {
    // Em 2033 IBS/CBS saem de dentro do preço e vão POR FORA. O comprador paga 230,91, não 181,82:
    // anunciar o econômico numa coluna de preço vende uma queda que ninguém sente.
    const cols = lerColunas('colunas-presumido-revenda.json')
    const final = cols.find((c) => c.ano === 2033)!
    expect(final.preco?.precoEconomico).toBe('181.82')
    expect(final.preco?.totalNota).toBe('230.91')

    const r = resumoParaLista({
      casoInputHash: 'h', resultado: resultadoDe('colunas-presumido-revenda.json', 'h'), engineAtual: ENGINE_DA_FIXTURE,
    })
    expect(r.totalFinal).not.toBe('181.82')
  })

  it('Simples/revenda: o total da nota SOBE (1,04 → 1,30) — o Δ tem de sair positivo', () => {
    const r = resumoParaLista({
      casoInputHash: 'h',
      resultado: { ...resultadoDe('colunas-simples-revenda.json', 'h') },
      engineAtual: ENGINE_DA_FIXTURE,
    })
    expect(r.totalHoje).toBe('1.04')
    expect(r.totalFinal).toBe('1.30')
    expect(r.deltaPct!.startsWith('+')).toBe(true)
  })

  it('motor antigo: mostra o número COM o chip — traço aqui seria esconder um número correto', () => {
    const r = resumoParaLista({
      casoInputHash: 'h', resultado: resultadoDe('colunas-presumido-revenda.json', 'h'), engineAtual: ENGINE_NOVO,
    })
    expect(r.mostraNumero).toBe(true)
    expect(r.totalHoje).toBe('291.12')
    expect(r.chip).toBe('motor 1a')
  })

  it('hash divergente: traço, chip, e NENHUM número — o snapshot não descreve mais este caso', () => {
    const r = resumoParaLista({
      casoInputHash: 'hash-novo-do-caso',
      resultado: resultadoDe('colunas-presumido-revenda.json', 'hash-antigo'),
      engineAtual: ENGINE_DA_FIXTURE,
    })
    expect(r.mostraNumero).toBe(false)
    expect(r.totalHoje).toBeNull()
    expect(r.totalFinal).toBeNull()
    expect(r.deltaPct).toBeNull()
    expect(r.chip).toBe('Recalcular')
  })

  it('rascunho: sem snapshot e sem cálculo anterior', () => {
    const r = resumoParaLista({ casoInputHash: null, resultado: undefined, engineAtual: ENGINE_DA_FIXTURE })
    expect(r.estado).toBe('sem_snapshot')
    expect(r.chip).toBe('Rascunho')
    expect(r.totalHoje).toBeNull()
  })

  // §17.4 mudou a semântica daqui, e é de propósito: com 2029-2033 BLOQUEADOS até o Senado fixar as
  // alíquotas, uma âncora fixa em 2033 faria a carteira inteira mostrar traço — o produto voltaria a
  // não ter número. A âncora passou a ser o ÚLTIMO ano calculável.
  it('2033 em erro: a âncora CAI para o último ano com número, e diz qual é', () => {
    const cheio = resultadoDe('colunas-presumido-revenda.json', 'h')
    const comErro: ResultadoDTO = {
      ...cheio,
      anos: cheio.anos.map((a) =>
        a.ano === 2033 ? ({ lado: 'reforma', ano: 2033, erro: true, motivo: 'Calculadora indisponível' } as ColunaDTO) : a,
      ),
    }
    const r = resumoParaLista({ casoInputHash: 'h', resultado: comErro, engineAtual: ENGINE_DA_FIXTURE })
    expect(r.totalHoje).toBe('291.12')
    expect(r.anoFinal).toBe(2032)
    expect(r.totalFinal).toBe('258.71') // o total da nota de 2032 na fixture real
    expect(r.deltaPct).not.toBeNull()
    expect(r.motivoFinal).toBeNull() // 2032 não deu erro; o motivo é de quem errou
  })

  it('TODOS os anos da reforma em erro: aí sim traço, com o motivo do último', () => {
    const cheio = resultadoDe('colunas-presumido-revenda.json', 'h')
    const todosComErro: ResultadoDTO = {
      ...cheio,
      anos: cheio.anos.map((a) => ({
        lado: 'reforma', ano: a.ano, erro: true, motivo: 'alíquota ainda não fixada pelo Senado',
      } as ColunaDTO)),
    }
    const r = resumoParaLista({ casoInputHash: 'h', resultado: todosComErro, engineAtual: ENGINE_DA_FIXTURE })
    expect(r.totalHoje).toBe('291.12') // HOJE sobrevive: ele não depende da Calculadora
    expect(r.anoFinal).toBeNull()
    expect(r.totalFinal).toBeNull()
    expect(r.deltaPct).toBeNull()
  })
})

// Port: no sistema de origem o "mais recente por caso" era feito em JS (o PostgREST não tem SQL livre). Com SQL direto
// a 2ª leitura usa DISTINCT ON — mesmo resultado, mesma ordem, e o teto continua explícito.
describe('§16.6 — a leitura da lista é em DOIS PASSOS, sem view e sem arrow-select', () => {
  const queries = read('app/(app)/precificacao/_lib/queries.ts')

  it('o select do caso passa a trazer input_hash e engine_version', () => {
    expect(queries).toMatch(/input_hash, engine_version\s+from precificacao\.precificacao_casos/)
  })

  it('a segunda leitura é por `caso_id = any(ids)`, o mais recente de cada caso (caso_id + calculated_at desc)', () => {
    expect(queries).toMatch(/select distinct on \(caso_id\)/)
    expect(queries).toMatch(/where caso_id = any\(\$1::uuid\[\]\)\s+order by caso_id, calculated_at desc/)
  })

  it('NÃO usa arrow-select posicional de jsonb (padrão inédito no repo e que falha calado)', () => {
    expect(semComentarios(queries)).not.toMatch(/colunas_json->/)
  })

  it('o teto de snapshots é explícito e AVISA — truncar em silêncio viraria "rascunho" mentiroso', () => {
    expect(queries).toContain('TETO_RESULTADOS_LISTA')
    expect(queries).toMatch(/console\.warn\([\s\S]{0,200}teto de/)
  })
})

describe('§16.8 — a rota de export não copia o que quebraria em produção', () => {
  const rota = 'app/(app)/precificacao/[casoId]/export/route.ts'

  it('a rota existe', () => {
    expect(fs.existsSync(path.join(APP, rota))).toBe(true)
  })

  it('não registra evento nem vira o status para "exportada" (não há tabela de eventos, e o CHECK só aceita rascunho|calculado|arquivado)', () => {
    const src = semComentarios(read(rota))
    expect(src).not.toContain('registrarEvento')
    expect(src).not.toContain("'exportada'")
  })

  it('não escreve SQL na rota — a leitura é via getCasoDetalhe (a trilha usa o helper auditar)', () => {
    const src = semComentarios(read(rota))
    expect(src).not.toMatch(/\bselect\s+[\w*]/i)
    expect(src).toContain('getCasoDetalhe(casoId)')
  })

  it('é force-dynamic e exige precificacao:read no servidor', () => {
    const src = read(rota)
    expect(src).toContain("export const dynamic = 'force-dynamic'")
    expect(src).toContain("requirePermission('precificacao:read')")
  })

  it('decide 409/200 pelo decidirSnapshot, e não por um if próprio', () => {
    expect(read(rota)).toContain('decidirSnapshot')
  })
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════
/**
 * AC-510 RENDERIZADO — a regra "número, ou TRAÇO + chip" na tela, não só no objeto.
 *
 * `resumoParaLista` acima prova a REGRA; nada provava que a lista a OBEDECE. Sem isto, trocar o ramo
 * do `mostraNumero` na página deixaria os 10 testes de cima verdes e a tela mostrando um número que o
 * §16.3 manda esconder — que é a costura em que esta frente já escorregou duas vezes (§15.11).
 *
 * A página é um Server Component `async`: `await PrecificacaoPage()` devolve o elemento, e o
 * `@testing-library/react` o renderiza. Os mocks são só a fronteira (a query e a permissão).
 */
jest.mock('@/lib/auth', () => ({ can: jest.fn(async () => false) }))
jest.mock('@/app/(app)/precificacao/_lib/queries', () => ({ listarCasos: jest.fn() }))
// A linha da lista é clicável (LinhaClicavel usa o router do App Router, que não existe fora do Next).
jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }) }))

describe('§16.6 — a LISTA renderizada: número, ou traço + chip (AC-510)', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { render, screen } = require('@testing-library/react') as typeof import('@testing-library/react')
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createElement } = require('react') as typeof import('react')
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { listarCasos } = require('@/app/(app)/precificacao/_lib/queries') as { listarCasos: jest.Mock }
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const PrecificacaoPage = require('@/app/(app)/precificacao/page').default as () => Promise<React.ReactElement>

  function linha(resumo: ResumoPrecoCaso) {
    return {
      id: 'c1',
      nome: 'Máquina de solda',
      objetivo: 'keep_margin_percent',
      empresa: { nome_empresa: 'Comércio Modelo Ltda', cnpj: null, codigo_jb: null },
      regime_vendedor: 'PRESUMIDO',
      naturezas: ['revenda'],
      status: 'calculado',
      updated_at: '2026-09-08',
      resumo,
    }
  }

  /** Renderiza e devolve a LINHA do caso — é nela que a regra "número × traço + chip" se lê. */
  async function renderizar(resumo: ResumoPrecoCaso): Promise<HTMLTableRowElement> {
    listarCasos.mockResolvedValue([linha(resumo)])
    render(createElement('div', null, await PrecificacaoPage()))
    const tr = screen.getByText('Máquina de solda').closest('tr')
    if (!tr) throw new Error('linha do caso não renderizada')
    return tr as HTMLTableRowElement
  }

  /** As células que o §16.3 manda fundir quando não há número honesto (as 3 colunas viram uma). */
  const fundidas = (tr: HTMLTableRowElement): HTMLTableCellElement[] =>
    Array.from(tr.querySelectorAll('td')).filter((td) => td.colSpan > 1)

  afterEach(() => {
    jest.clearAllMocks()
  })

  it('em dia: as TRÊS colunas trazem os números do snapshot real, e não há chip', async () => {
    const resumo = resumoParaLista({
      casoInputHash: 'h',
      resultado: resultadoDe('colunas-presumido-revenda.json', 'h'),
      engineAtual: ENGINE_DA_FIXTURE,
    })
    const tr = await renderizar(resumo)
    screen.getByText('R$ 291,12')
    screen.getByText('R$ 230,91')
    expect(screen.getByText(/-20,68%/)).toBeTruthy()
    expect(screen.queryByText('Recalcular')).toBeNull()
    expect(screen.queryByText('Rascunho')).toBeNull()
    // três colunas de verdade, cada uma na sua célula
    expect(fundidas(tr)).toHaveLength(0)
  })

  it('hash divergente: TRAÇO e chip, e NENHUM dos dois números na tela', async () => {
    const resumo = resumoParaLista({
      casoInputHash: 'hash-novo',
      resultado: resultadoDe('colunas-presumido-revenda.json', 'hash-antigo'),
      engineAtual: ENGINE_DA_FIXTURE,
    })
    const tr = await renderizar(resumo)
    screen.getByText('Recalcular')
    // número esmaecido é lido como número: onde não há número honesto, não há número nenhum
    expect(tr.textContent).not.toMatch(/R\$/)
    // e o traço ocupa AS TRÊS colunas, com o chip do motivo — não três células de '—' soltas
    const [fundida] = fundidas(tr)
    expect(fundida).toBeDefined()
    expect(fundida.colSpan).toBe(3)
    expect(fundida.textContent).toContain('—')
    expect(fundida.textContent).toContain('Recalcular')
  })

  it('rascunho: traço e o chip que diz por quê', async () => {
    const resumo = resumoParaLista({ casoInputHash: null, resultado: undefined, engineAtual: ENGINE_DA_FIXTURE })
    const tr = await renderizar(resumo)
    screen.getByText('Rascunho')
    expect(tr.textContent).not.toMatch(/R\$/)
    expect(fundidas(tr)).toHaveLength(1)
  })

  it('motor antigo: o NÚMERO sai, acompanhado do chip da versão (esconder seria pior)', async () => {
    const resumo = resumoParaLista({
      casoInputHash: 'h',
      resultado: resultadoDe('colunas-presumido-revenda.json', 'h'),
      engineAtual: ENGINE_NOVO,
    })
    const tr = await renderizar(resumo)
    screen.getByText('R$ 291,12')
    screen.getByText('motor 1a')
    expect(fundidas(tr)).toHaveLength(0)
  })

  it('anos bloqueados: a linha mostra o último ano com número, e DIZ qual ano é', async () => {
    const cheio = resultadoDe('colunas-presumido-revenda.json', 'h')
    const resumo = resumoParaLista({
      casoInputHash: 'h',
      engineAtual: ENGINE_DA_FIXTURE,
      resultado: {
        ...cheio,
        // o cenário REAL da 5b: 2029 em diante bloqueados até o Senado fixar as alíquotas
        anos: cheio.anos.map((a) =>
          (a.ano ?? 0) >= 2029
            ? ({ lado: 'reforma', ano: a.ano, erro: true, motivo: 'alíquota ainda não fixada' } as ColunaDTO)
            : a,
        ),
      },
    })
    const tr = await renderizar(resumo)
    screen.getByText('R$ 291,12')
    expect(screen.queryByText('R$ 230,91')).toBeNull() // 2033 não existe mais na linha
    // e o usuário NÃO fica adivinhando de que ano é o número que sobrou
    screen.getByText('em 2028')
    expect(fundidas(tr)).toHaveLength(0)
  })
})
