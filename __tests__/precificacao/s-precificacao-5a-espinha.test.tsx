/** @jest-environment jsdom */
/**
 * CARACTERIZAÇÃO da espinha do resultado (spec v2 §16.2, fatia 5a).
 *
 * Por que este arquivo existe ANTES do código da 5a: a tabela do Bloco 4 mora dentro de
 * `CasoEditor.tsx` (client, ~1975 linhas, EM PRODUÇÃO desde 08-set) e vai ser extraída para um módulo
 * puro que a tela, o PDF e o XLSX passam a compartilhar. Os 4 testes estáticos existentes (1a/1b/2a/3a)
 * leem esse arquivo como TEXTO e nenhum toca as linhas da tabela — ou seja, o refactor mais arriscado da
 * sprint aconteceria exatamente onde não há rede. A lição do §15.11 (portões verdes com produto errado,
 * duas vezes, sempre na costura entre camadas) diz o que fazer: congelar o comportamento observável
 * ANTES de mexer.
 *
 * O que ele congela: a matriz {rótulo × coluna} que o navegador realmente mostra, renderizada com o
 * `colunas_json` REAL de dois casos de produção (fixtures em `__tests__/fixtures/precificacao/`, extraídas
 * do banco — não objeto digitado à mão, que só provaria que o teste concorda com quem o escreveu).
 * Depois da extração, a mesma matriz tem de sair idêntica: rótulo, símbolo, valor e detalhe.
 *
 * Os dois casos cobrem o ramo DINÂMICO da espinha (os códigos de tributo saem do snapshot, não de uma
 * lista fixa): o Presumido devolve ICMS+PISCOFINS hoje e IBS+CBS por fora em 2033; o Simples devolve DAS.
 */
import fs from 'fs'
import path from 'path'
import { render } from '@testing-library/react'
import type { ColunaDTO, ResultadoDTO } from '@/app/(app)/precificacao/_lib/types'

// Lidas por fs (e não `import ... from '*.json'`) pelo motivo do resto do repo: o arquivo é DADO, não
// módulo — o TypeScript não precisa inferir o tipo literal de 20 KB de snapshot.
const FIXTURES = path.join(__dirname, '../fixtures/precificacao')
const lerFixture = (n: string) => JSON.parse(fs.readFileSync(path.join(FIXTURES, n), 'utf-8')) as unknown
const presumido = lerFixture('colunas-presumido-revenda.json')
const simples = lerFixture('colunas-simples-revenda.json')

// A tela importa as server actions; em jest elas não podem ser carregadas de verdade ('use server' →
// next/headers → supabase). O mock cobre CasoEditor E PickerNfeModal: os dois importam '../actions',
// que resolve para este mesmo módulo.
jest.mock('@/app/(app)/precificacao/actions', () => ({
  salvarCaso: jest.fn(),
  recalcularCaso: jest.fn(),
  arquivarCaso: jest.fn(),
  sugerirIcms: jest.fn(),
  enviarXmlNfe: jest.fn(),
}))
jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh: jest.fn(), push: jest.fn() }) }))

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { ResultadoBloco } = require('@/app/(app)/precificacao/_components/CasoEditor') as {
  ResultadoBloco: (p: { resultado: ResultadoDTO; anosRef: number[] }) => React.ReactElement
}

const TODOS_OS_ANOS = [2026, 2027, 2028, 2029, 2030, 2031, 2032, 2033]

function resultadoDaFixture(colunas: unknown): ResultadoDTO {
  const cols = colunas as ColunaDTO[]
  const hoje = cols.find((c) => c.lado === 'hoje')
  if (!hoje) throw new Error('fixture sem coluna HOJE')
  return {
    id: 'a1d49dd5-a021-46ab-bf50-ee6f3c3d5f9e',
    engineVersion: 'preco-operacao-1a',
    inputHash: 'fixture',
    calculatedAt: '2026-09-08T20:27:55.884Z',
    hoje,
    anos: cols.filter((c) => c.lado === 'reforma'),
    avisos: [],
  }
}

// A PRIMEIRA tabela é a do comparativo. A página tem outras (a quebra por item e o <details> da
// transição) — pegá-las por engano faria o teste medir a tela errada.
function tabelaDoComparativo(container: HTMLElement): HTMLTableElement {
  const tabela = container.querySelector('table')
  if (!tabela) throw new Error('tabela do resultado não renderizou')
  return tabela as HTMLTableElement
}

/** A matriz que o usuário vê: uma entrada por LINHA da tabela, com o rótulo e o texto de cada coluna. */
function matrizDaTela(container: HTMLElement): Array<{ rotulo: string; celulas: string[] }> {
  const tabela = tabelaDoComparativo(container)
  return Array.from(tabela.querySelectorAll('tbody tr')).map((tr) => {
    const tds = Array.from(tr.querySelectorAll('td'))
    return {
      rotulo: (tds[0]?.textContent ?? '').trim(),
      // `\n` separa as sublinhas (a quebra de créditos por tributo e a alíquota em cinza ao lado do
      // valor) — é justamente o que um contrato de célula "string pura" apagaria.
      celulas: tds.slice(1).map((td) => (td.textContent ?? '').replace(/\s+/g, ' ').trim()),
    }
  })
}

/** Cabeçalho: HOJE + os anos, na ordem em que aparecem. */
function colunasDaTela(container: HTMLElement): string[] {
  const ths = Array.from(tabelaDoComparativo(container).querySelectorAll('thead th'))
  return ths.slice(1).map((th) => (th.textContent ?? '').trim())
}

describe('§16.2 — espinha do resultado: caracterização contra o snapshot REAL', () => {
  describe('Presumido · revenda (caso 405a2b70, resultado a1d49dd5)', () => {
    const resultado = resultadoDaFixture(presumido)

    it('as 9 colunas do snapshot aparecem na ordem HOJE → 2026 … 2033', () => {
      const { container } = render(<ResultadoBloco resultado={resultado} anosRef={TODOS_OS_ANOS} />)
      expect(colunasDaTela(container)).toEqual(['HOJE', '2026', '2027', '2028', '2029', '2030', '2031', '2032', '2033'])
    })

    it('a matriz {rótulo × coluna} é a de hoje — e tem de sobreviver à extração', () => {
      const { container } = render(<ResultadoBloco resultado={resultado} anosRef={TODOS_OS_ANOS} />)
      expect(matrizDaTela(container)).toMatchSnapshot()
    })

    // Âncoras explícitas: um snapshot atualizado às cegas continuaria "passando"; estas linhas não.
    it('as linhas âncora existem, na ordem, com os símbolos que a tela mostra hoje', () => {
      const { container } = render(<ResultadoBloco resultado={resultado} anosRef={TODOS_OS_ANOS} />)
      const rotulos = matrizDaTela(container).map((l) => l.rotulo)
      const ancoras = [
        'Custo bruto',
        '− Créditos na compra',
        '= Custo líquido do vendedor',
        '→ Preço econômico',
        '= TOTAL DA NOTA',
        'Δ do total vs hoje',
        'Total no preço',
        'Receita líquida',
        'Comissão',
        'Taxa financeira',
        'Custos fixos (rateio)',
        'Lucro unitário',
        'Margem s/ preço econômico (BR-105)',
        'Margem s/ total da nota',
        'Crédito do comprador',
        'Custo líquido do comprador',
      ]
      let i = -1
      for (const a of ancoras) {
        const pos = rotulos.indexOf(a, i + 1)
        expect([a, pos > i]).toEqual([a, true])
        i = pos
      }
    })

    it('a célula de créditos leva a QUEBRA POR TRIBUTO junto do total (não é uma string só)', () => {
      const { container } = render(<ResultadoBloco resultado={resultado} anosRef={TODOS_OS_ANOS} />)
      const linha = matrizDaTela(container).find((l) => l.rotulo === '− Créditos na compra')
      expect(linha).toBeDefined()
      // A coluna HOJE do caso Presumido credita ICMS: o texto da célula tem o total E a linha do tributo.
      expect(linha!.celulas[0]).toMatch(/ICMS/)
    })

    it('a célula de tributo por fora leva a ALÍQUOTA ao lado do valor', () => {
      const { container } = render(<ResultadoBloco resultado={resultado} anosRef={TODOS_OS_ANOS} />)
      const porFora = matrizDaTela(container).filter((l) => l.rotulo.includes('(por fora)'))
      expect(porFora.length).toBeGreaterThan(0)
      // 2033 é a última coluna: IBS/CBS saem por fora, com o percentual em cinza ao lado.
      expect(porFora.some((l) => /%/.test(l.celulas[l.celulas.length - 1]))).toBe(true)
    })

    it('com anos_ref reduzido a tela mostra HOJE + só os anos pedidos', () => {
      const { container } = render(<ResultadoBloco resultado={resultado} anosRef={[2027, 2033]} />)
      expect(colunasDaTela(container)).toEqual(['HOJE', '2027', '2033'])
    })
  })

  describe('Simples · revenda (caso 13777f56, resultado ddf0e8ae)', () => {
    const resultado = resultadoDaFixture(simples)

    it('a matriz do Simples é a de hoje — os códigos de tributo são DINÂMICOS', () => {
      const { container } = render(<ResultadoBloco resultado={resultado} anosRef={TODOS_OS_ANOS} />)
      expect(matrizDaTela(container)).toMatchSnapshot()
    })

    it('o Simples aparece com a linha do DAS, não com ICMS+PISCOFINS separados', () => {
      const { container } = render(<ResultadoBloco resultado={resultado} anosRef={TODOS_OS_ANOS} />)
      const rotulos = matrizDaTela(container).map((l) => l.rotulo)
      expect(rotulos.some((r) => /DAS/i.test(r))).toBe(true)
    })
  })
})
