/**
 * A BORDA da Calculadora oficial (Receita Federal) — tradução de falha.
 *
 * Por que este arquivo existe: tudo o que sai de `calcularIbsCbs` como mensagem de erro vira o `motivo`
 * da coluna do ano, é PERSISTIDO no snapshot e é IMPRESSO no PDF que o contador entrega ao cliente.
 * Em 15-set-2026 isso aconteceu em produção: a tela mostrou o corpo cru de um HTTP 422 em JSON.
 *
 * Os dois modos de falha que o código antigo não via:
 *  1. O WAF do piloto responde **HTTP 200** com uma página HTML de bloqueio. Como 200 é `ok`, o código
 *     seguia em frente, e o `r.json()` — que estava FORA do try — lançava `SyntaxError: Unexpected
 *     token '<'`. Status sozinho não é sinal de sucesso: o content-type é.
 *  2. Erro de negócio (422) com corpo RFC-7807: o `detail` tem de ser traduzido, não repassado cru.
 */
jest.mock('server-only', () => ({}))

import {
  calcularIbsCbs, CalculadoraIndisponivelError,
} from '@/lib/fiscal/fontes/calculadora-rtc'

const OP = {
  municipio: 4204202,
  dataHoraEmissao: '2027-06-15T12:00:00-03:00',
  itens: [{ numero: 1, cClassTrib: '000001', cst: '000', baseCalculo: 10000 }],
}

function respostaFake(body: string, init: { status?: number; contentType?: string }): Response {
  return {
    ok: (init.status ?? 200) >= 200 && (init.status ?? 200) < 300,
    status: init.status ?? 200,
    headers: { get: (h: string) => (h.toLowerCase() === 'content-type' ? init.contentType ?? null : null) },
    text: async () => body,
  } as unknown as Response
}

const fetchOriginal = global.fetch
afterEach(() => {
  global.fetch = fetchOriginal
})

describe('borda da Calculadora: nenhuma mensagem técnica chega ao documento do cliente', () => {
  it('WAF respondendo 200 + HTML vira erro humano, não SyntaxError', async () => {
    global.fetch = jest.fn(async () =>
      respostaFake('<html><head><title>Request Rejected</title></head><body>Your support ID is: 123</body></html>', {
        status: 200,
        contentType: 'text/html;charset=utf-8',
      }),
    ) as unknown as typeof fetch

    await expect(calcularIbsCbs(OP)).rejects.toThrow(CalculadoraIndisponivelError)
    const erro = (await calcularIbsCbs(OP).catch((e: Error) => e)) as CalculadoraIndisponivelError
    expect(erro.message).toMatch(/Calculadora oficial da Receita Federal/)
    expect(erro.message).not.toMatch(/Unexpected token|SyntaxError|<html|JSON/)
    // o texto técnico sobrevive, mas SÓ para o log do servidor
    expect(erro.detalheTecnico).toMatch(/Request Rejected|text\/html/)
  })

  it('422 com corpo RFC-7807 usa o `detail` traduzido — e não despeja o JSON', async () => {
    const corpo = JSON.stringify({
      type: 'https://piloto-cbs.tributos.gov.br/errors/aliquotas-nominais-nao-informadas',
      title: 'Alíquotas nominais não informadas',
      status: 422,
      detail: 'As alíquotas nominais (os três campos cbs, ibsEstadual e ibsMunicipal) devem ser informadas para operações com fato gerador a partir de 01/01/2027',
    })
    global.fetch = jest.fn(async () =>
      respostaFake(corpo, { status: 422, contentType: 'application/problem+json' }),
    ) as unknown as typeof fetch

    const erro = (await calcularIbsCbs(OP).catch((e: Error) => e)) as CalculadoraIndisponivelError
    expect(erro).toBeInstanceOf(CalculadoraIndisponivelError)
    expect(erro.message).toContain('alíquotas nominais')
    // nada de estrutura de API no texto que vai para o papel
    expect(erro.message).not.toMatch(/[{}"]|https:\/\/|status|"type"/)
  })

  it('falha de rede vira erro humano', async () => {
    global.fetch = jest.fn(async () => {
      throw new Error('ECONNRESET')
    }) as unknown as typeof fetch

    const erro = (await calcularIbsCbs(OP).catch((e: Error) => e)) as CalculadoraIndisponivelError
    expect(erro).toBeInstanceOf(CalculadoraIndisponivelError)
    expect(erro.message).toMatch(/Não foi possível falar com a Calculadora/)
    expect(erro.message).not.toMatch(/ECONNRESET/)
    expect(erro.detalheTecnico).toMatch(/ECONNRESET/)
  })

  it('JSON válido com content-type certo segue o caminho normal (não vira erro)', async () => {
    const ok = JSON.stringify({
      total: { tribCalc: { IBSCBSTot: { vBCIBSCBS: '10000.00', gIBS: { vIBS: '10.00' }, gCBS: { vCBS: '880.00' } } } },
    })
    global.fetch = jest.fn(async () =>
      respostaFake(ok, { status: 200, contentType: 'application/json' }),
    ) as unknown as typeof fetch

    const r = await calcularIbsCbs(OP)
    expect(r.vIBS).toBe('10.00')
    expect(r.vCBS).toBe('880.00')
  })
})
