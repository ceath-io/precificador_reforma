/** @jest-environment jsdom */
/**
 * §17.9 NA TELA — o teste que teria pego o defeito original.
 *
 * O bug não estava em cálculo nenhum: estava no DESENHO. A tabela pintava de âmbar, com
 * `role="alert"` e a palavra "Indisponível", TANTO o ano que quebrou QUANTO o ano que a lei ainda não
 * fixou — e, com 2029-2033 bloqueados, repetia isso cinco vezes. O primeiro usuário real leu a tela
 * e reportou como erro; leu certo o que estava desenhado.
 *
 * Os testes de unidade do agrupamento (s-precificacao-17-9-sem-numero) provam o AJUDANTE. Este aqui
 * renderiza a tabela de verdade e olha para o que o navegador mostraria — que é onde o defeito vivia.
 * A lição do §15.11 e a do PDF da 5a são a mesma: quem audita tem de seguir o valor até a saída.
 */
import fs from 'fs'
import path from 'path'
import { render } from '@testing-library/react'
import type { ColunaDTO, ResultadoDTO } from '@/app/(app)/precificacao/_lib/types'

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

// Colunas REAIS de produção, não forma inventada: a espinha lê ~30 campos aninhados, e um fake
// incompleto testaria uma tabela que não existe. Mesmo caminho do teste de caracterização da 5a.
const FIXTURES = path.join(__dirname, '../fixtures/precificacao')
const COLUNAS = JSON.parse(
  fs.readFileSync(path.join(FIXTURES, 'colunas-presumido-revenda.json'), 'utf-8'),
) as ColunaDTO[]
const HOJE = COLUNAS.find((c) => c.lado === 'hoje') as ColunaDTO
const MOLDE = COLUNAS.find((c) => c.lado === 'reforma' && !c.erro) as ColunaDTO

const ok = (ano: number): ColunaDTO => ({ ...MOLDE, ano })
const aguardando = (ano: number): ColunaDTO => ({
  lado: 'reforma', ano, erro: true, causa: 'aguardando_lei',
  motivo: `A alíquota de IBS/CBS de ${ano} ainda não foi fixada pelo Senado Federal (prazo legal: 15/12/2026).`,
} as ColunaDTO)
const falhou = (ano: number): ColunaDTO => ({
  lado: 'reforma', ano, erro: true, causa: 'falha', motivo: 'calculadora-rtc 500: serviço indisponível',
} as ColunaDTO)

function resultadoCom(anos: ColunaDTO[]): ResultadoDTO {
  return {
    id: 'r1', engineVersion: 'preco-operacao-5b', inputHash: 'h', calculatedAt: '2026-09-15T22:00:00.000Z',
    hoje: HOJE, anos, avisos: [],
  } as ResultadoDTO
}

/** A PRIMEIRA tabela é a do comparativo — a página tem outras (quebra por item, transição). */
const tabela = (c: HTMLElement) => c.querySelector('table') as HTMLTableElement

function renderizar(anos: ColunaDTO[]) {
  const { container } = render(<ResultadoBloco resultado={resultadoCom(anos)} anosRef={TODOS_OS_ANOS} />)
  return tabela(container)
}

const CENARIO_REAL = [
  ok(2026), ok(2027), ok(2028),
  aguardando(2029), aguardando(2030), aguardando(2031), aguardando(2032), aguardando(2033),
]

describe('§17.9 — ano que AGUARDA A LEI não é desenhado como defeito', () => {
  it('não vira alerta: nenhum role="alert" quando o único motivo é o Senado não ter fixado', () => {
    // ESTE é o defeito reportado. Antes da §17.9 havia 5 alertas aqui.
    const t = renderizar(CENARIO_REAL)
    expect(t.querySelectorAll('[role="alert"]')).toHaveLength(0)
  })

  it('não usa a palavra "Indisponível", que é vocabulário de coisa quebrada', () => {
    expect(renderizar(CENARIO_REAL).textContent).not.toContain('Indisponível')
  })

  it('diz o que É: de quem depende, qual o prazo, e que volta sozinho', () => {
    const texto = renderizar(CENARIO_REAL).textContent ?? ''
    expect(texto).toContain('Senado Federal')
    expect(texto).toContain('15/12/2026')
    expect(texto).toMatch(/não depende de atualização do sistema/)
  })

  it('a frase aparece UMA vez, não uma por ano bloqueado', () => {
    const texto = renderizar(CENARIO_REAL).textContent ?? ''
    expect(texto.split('Senado Federal').length - 1).toBe(1)
  })

  it('os cinco anos viram UMA célula com colSpan 5, e o período é nomeado', () => {
    const t = renderizar(CENARIO_REAL)
    const celula = [...t.querySelectorAll('td')].find((td) => td.colSpan === 5)
    expect(celula).toBeTruthy()
    expect(celula?.textContent).toContain('2029 a 2033')
  })

  it('os cabeçalhos dos anos bloqueados CONTINUAM na tabela — agrupar a mensagem não some com os anos', () => {
    const ths = [...renderizar(CENARIO_REAL).querySelectorAll('thead th')].map((th) => th.textContent)
    for (const ano of ['2029', '2030', '2031', '2032', '2033']) expect(ths).toContain(ano)
  })
})

describe('§17.9 — falha de verdade CONTINUA gritando', () => {
  const COM_FALHA = [ok(2026), ok(2027), falhou(2028)]

  it('ano que quebrou é alerta e usa "Indisponível"', () => {
    const t = renderizar(COM_FALHA)
    expect(t.querySelectorAll('[role="alert"]')).toHaveLength(1)
    expect(t.textContent).toContain('Indisponível')
  })

  it('e mostra o motivo técnico do que quebrou — é o que dá o que fazer', () => {
    expect(renderizar(COM_FALHA).textContent).toContain('calculadora-rtc 500')
  })

  it('uma falha NO MEIO de anos que aguardam não é engolida pelo bloco neutro', () => {
    // O caso que justifica agrupar por CAUSA: se o 2031 entrasse no bloco "aguardando", um defeito
    // real ficaria escondido atrás de "está tudo normal" — e ninguém iria atrás.
    const t = renderizar([ok(2028), aguardando(2029), aguardando(2030), falhou(2031), aguardando(2032)])
    expect(t.querySelectorAll('[role="alert"]')).toHaveLength(1)
    expect(t.textContent).toContain('calculadora-rtc 500')
    expect(t.textContent).toContain('Senado Federal')
  })
})

describe('§17.9 — snapshot gravado ANTES da §17.9', () => {
  it('erro sem `causa` é tratado como falha: grita, em vez de virar "normal" por omissão', () => {
    const velho = { lado: 'reforma', ano: 2030, erro: true, motivo: 'erro antigo' } as ColunaDTO
    const t = renderizar([ok(2026), velho])
    expect(t.querySelectorAll('[role="alert"]')).toHaveLength(1)
    expect(t.textContent).toContain('Indisponível')
  })
})

describe('§17.9 — REGRESSÃO: tabela sem nenhum bloqueio não mudou', () => {
  it('todos os anos calculados: zero alerta, zero bloco de espera, todas as colunas desenhadas', () => {
    const t = renderizar(TODOS_OS_ANOS.map(ok))
    expect(t.querySelectorAll('[role="alert"]')).toHaveLength(0)
    expect(t.textContent).not.toContain('Senado Federal')
    expect(t.textContent).not.toContain('Indisponível')
    // 1 rótulo + HOJE + 8 anos
    expect(t.querySelectorAll('thead th')).toHaveLength(10)
  })
})
