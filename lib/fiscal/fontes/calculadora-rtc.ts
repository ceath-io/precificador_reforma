import 'server-only'

// Chamada HTTP à Calculadora oficial de IBS/CBS (Receita Federal) — POST /calculadora/regime-geral.
// A lógica pura (payload + parse) fica em motor/reforma-rtc.ts. Base URL por env (default = piloto público,
// que já responde server-a-servidor — o WAF só barra os caminhos de docs). Timeout curto; erro → throw claro.
//
// TODA mensagem que sai daqui é VISÍVEL PARA O CLIENTE FINAL. Quando um ano falha, o texto do erro vira o
// `motivo` da coluna (colunas.ts), é persistido no snapshot e é IMPRESSO no PDF que o contador entrega. Em
// 15-set-2026 isso aconteceu de verdade: o usuário viu na tela o corpo cru de um HTTP 422 em JSON. Por isso
// aqui não se repassa payload de API — traduz-se.
import {
  montarPayloadRegimeGeral, parseRegimeGeral, type OperacaoRTC, type ResultadoRTC,
} from '@/lib/fiscal/motor/reforma-rtc'

const BASE = process.env.CALCULADORA_RTC_BASE_URL
  ?? 'https://piloto-cbs.tributos.gov.br/servico/calculadora-consumo/api'

/** Falha da Calculadora já TRADUZIDA para quem lê o documento — nunca o corpo cru da API. */
export class CalculadoraIndisponivelError extends Error {
  /** o texto técnico original, para o log do servidor (NUNCA para a tela) */
  readonly detalheTecnico: string
  constructor(mensagem: string, detalheTecnico: string) {
    super(mensagem)
    this.name = 'CalculadoraIndisponivelError'
    this.detalheTecnico = detalheTecnico
  }
}

/** Extrai o `detail`/`title` de um corpo de erro RFC-7807 da Calculadora; '' quando não for JSON. */
function detalheDoErro(corpo: string): string {
  try {
    const j = JSON.parse(corpo) as { detail?: unknown; title?: unknown }
    const d = typeof j.detail === 'string' ? j.detail : ''
    const t = typeof j.title === 'string' ? j.title : ''
    return d || t
  } catch {
    return ''
  }
}

export async function calcularIbsCbs(op: OperacaoRTC): Promise<ResultadoRTC> {
  const payload = montarPayloadRegimeGeral(op)
  let r: Response
  try {
    r = await fetch(`${BASE}/calculadora/regime-geral`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(20000),
    })
  } catch (e) {
    const tecnico = (e as Error).message
    throw new CalculadoraIndisponivelError(
      'Não foi possível falar com a Calculadora oficial da Receita Federal. Tente novamente mais tarde.',
      `fetch: ${tecnico}`,
    )
  }

  const corpo = await r.text().catch(() => '')

  // O WAF do piloto responde HTTP **200** com uma página HTML de bloqueio ("Request Rejected"). Como 200 é
  // `ok`, o código antigo seguia em frente e o `r.json()` — que estava FORA do try — lançava um SyntaxError
  // cru ("Unexpected token '<'") que ia parar no PDF do cliente. Status sozinho não é sinal de sucesso aqui:
  // o tipo do conteúdo é.
  const tipo = r.headers.get('content-type') ?? ''
  if (!tipo.includes('json')) {
    throw new CalculadoraIndisponivelError(
      'A Calculadora oficial da Receita Federal recusou a consulta (bloqueio no servidor dela). Tente novamente mais tarde.',
      `HTTP ${r.status} content-type=${tipo || '(vazio)'} corpo=${corpo.slice(0, 200)}`,
    )
  }

  if (!r.ok) {
    const detalhe = detalheDoErro(corpo)
    throw new CalculadoraIndisponivelError(
      detalhe
        ? `A Calculadora oficial da Receita Federal recusou este ano: ${detalhe}`
        : 'A Calculadora oficial da Receita Federal recusou este ano.',
      `HTTP ${r.status}: ${corpo.slice(0, 300)}`,
    )
  }

  let json: unknown
  try {
    json = JSON.parse(corpo)
  } catch {
    throw new CalculadoraIndisponivelError(
      'A Calculadora oficial da Receita Federal devolveu uma resposta ilegível. Tente novamente mais tarde.',
      `corpo não-JSON com content-type ${tipo}: ${corpo.slice(0, 200)}`,
    )
  }
  return parseRegimeGeral(json)
}
