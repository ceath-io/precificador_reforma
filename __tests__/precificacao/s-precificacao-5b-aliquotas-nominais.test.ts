/**
 * ALÍQUOTAS NOMINAIS DE IBS/CBS (spec v2 §17, fatia 5b).
 *
 * O que mudou em 15-set-2026: a Calculadora oficial parou de devolver a alíquota de 2027 em diante e
 * passou a EXIGIR que o chamador a informe — porque o Senado ainda não fixou nenhuma (prazo 15/12/2026).
 * A autoridade da alíquota saiu da API e foi para o CATÁLOGO.
 *
 * Os três comportamentos que este arquivo protege, e que são fáceis de quebrar sem perceber:
 *  1. O campo vai DENTRO do item (na raiz a API devolve o mesmo 422 de campo ausente — erro mudo).
 *  2. Antes de 2027 o campo é PROIBIDO: mandar sempre derruba a coluna de 2026, a única que sobreviveu.
 *  3. A AUSÊNCIA de linha no catálogo para 2029+ é o BLOQUEIO, não um esquecimento — e ela não pode ser
 *     "consertada" com um valor inventado.
 */
import fs from 'fs'
import path from 'path'
import {
  AliquotaNaoFixadaError, AliquotaNominalInvalida, CHAVE_CBS, CHAVE_IBS_ESTADUAL, CHAVE_IBS_MUNICIPAL,
  CODE_ALIQUOTAS_NOMINAIS, resolverAliquotasNominais,
} from '@/lib/fiscal/motor/aliquotas-nominais'
import {
  ANO_ALIQUOTAS_NOMINAIS, montarPayloadRegimeGeral, parseRegimeGeral,
} from '@/lib/fiscal/motor/reforma-rtc'
import { ENGINE_VERSION_PRECO_OPERACAO } from '@/lib/fiscal/motor/preco-operacao/colunas'
import { decidirSnapshot } from '@/app/(app)/precificacao/_lib/export-estado'
import type { SetCatalogo } from '@/lib/fiscal/motor/preco-catalogo'

const APP = path.join(__dirname, '../..')
const read = (p: string) => fs.readFileSync(path.join(APP, p), 'utf-8')

const linhasOk = [
  { key: CHAVE_CBS, valueJson: { aliquotaPct: '9.11', natureza: 'cenario', fonte: 'Resolução CGIBS nº 14/2026' } },
  { key: CHAVE_IBS_ESTADUAL, valueJson: { aliquotaPct: '0.05', natureza: 'lei', fonte: 'ADCT art. 127' } },
  { key: CHAVE_IBS_MUNICIPAL, valueJson: { aliquotaPct: '0.05', natureza: 'lei', fonte: 'ADCT art. 127' } },
]

function set(version: number, from: string, to: string | null, linhas = linhasOk): SetCatalogo {
  return { code: CODE_ALIQUOTAS_NOMINAIS, version, status: 'publicado', validFrom: from, validTo: to, linhas }
}

const SETS = [set(1, '2027-01-01', '2027-12-31'), set(2, '2028-01-01', '2028-12-31')]

describe('§17.3 — resolução por vigência, e o que a ausência significa', () => {
  it('2027 e 2028 resolvem os três percentuais, com a natureza de cada um', () => {
    const r = resolverAliquotasNominais(SETS, '2027-06-01')!
    expect(r.paraApi).toEqual({ cbs: 9.11, ibsEstadual: 0.05, ibsMunicipal: 0.05 })
    // o que é LEI e o que é CENÁRIO — é isso que o documento precisa distinguir
    expect(r.ibsEstadual.natureza).toBe('lei')
    expect(r.ibsMunicipal.natureza).toBe('lei')
    expect(r.cbs.natureza).toBe('cenario')
    expect(r.ruleVersion).toBe(`${CODE_ALIQUOTAS_NOMINAIS}@1`)
    expect(resolverAliquotasNominais(SETS, '2028-06-01')!.ruleVersion).toBe(`${CODE_ALIQUOTAS_NOMINAIS}@2`)
  })

  it('2029 em diante: NULL — e null aqui é informação, não falha', () => {
    for (const ano of [2029, 2030, 2031, 2032, 2033]) {
      expect(resolverAliquotasNominais(SETS, `${ano}-06-01`)).toBeNull()
    }
  })

  it('2026 também é null — e é por isso que a chamada daquele ano sai SEM o campo', () => {
    expect(resolverAliquotasNominais(SETS, '2026-06-01')).toBeNull()
  })

  it('fronteiras da vigência são fechadas nos dois lados', () => {
    expect(resolverAliquotasNominais(SETS, '2026-12-31')).toBeNull()
    expect(resolverAliquotasNominais(SETS, '2027-01-01')).not.toBeNull()
    expect(resolverAliquotasNominais(SETS, '2028-12-31')).not.toBeNull()
    expect(resolverAliquotasNominais(SETS, '2029-01-01')).toBeNull()
  })

  it('sobreposição: vence a MAIOR version (mesma regra do catálogo de tributos)', () => {
    const comSobreposicao = [...SETS, set(9, '2027-01-01', '2027-12-31', [
      { key: CHAVE_CBS, valueJson: { aliquotaPct: '8.70', natureza: 'cenario', fonte: 'cenário SERT 26,50%' } },
      ...linhasOk.slice(1),
    ])]
    const r = resolverAliquotasNominais(comSobreposicao, '2027-06-01')!
    expect(r.paraApi.cbs).toBe(8.7)
    expect(r.ruleVersion).toBe(`${CODE_ALIQUOTAS_NOMINAIS}@9`)
  })

  it('rascunho não vale — só set PUBLICADO entra', () => {
    const rascunho = [{ ...set(1, '2027-01-01', '2027-12-31'), status: 'rascunho' }]
    expect(resolverAliquotasNominais(rascunho, '2027-06-01')).toBeNull()
  })
})

describe('§17.3 — set que cobre a data mas está quebrado é ERRO (meio-caminho é pior que ausência)', () => {
  it('faltando uma das três chaves', () => {
    const incompleto = [set(1, '2027-01-01', '2027-12-31', linhasOk.slice(0, 2))]
    expect(() => resolverAliquotasNominais(incompleto, '2027-06-01')).toThrow(AliquotaNominalInvalida)
    expect(() => resolverAliquotasNominais(incompleto, '2027-06-01')).toThrow(/IBS_MUNICIPAL/)
  })

  it('percentual que não é string decimal', () => {
    const ruim = [set(1, '2027-01-01', '2027-12-31', [
      // número solto em vez de string: a convenção do catálogo é string (float não atravessa dado fiscal)
      { key: CHAVE_CBS, valueJson: { aliquotaPct: 9.11 as unknown as string, natureza: 'cenario', fonte: 'x' } },
      ...linhasOk.slice(1),
    ])]
    expect(() => resolverAliquotasNominais(ruim, '2027-06-01')).toThrow(/INVALID_TAX_RATE/)
  })

  it('percentual fora da faixa', () => {
    const ruim = [set(1, '2027-01-01', '2027-12-31', [
      { key: CHAVE_CBS, valueJson: { aliquotaPct: '101', natureza: 'cenario', fonte: 'x' } },
      ...linhasOk.slice(1),
    ])]
    expect(() => resolverAliquotasNominais(ruim, '2027-06-01')).toThrow(/INVALID_TAX_RATE/)
  })

  it('sem FONTE declarada — número sem origem é indefensável num documento assinado', () => {
    const ruim = [set(1, '2027-01-01', '2027-12-31', [
      { key: CHAVE_CBS, valueJson: { aliquotaPct: '9.11', natureza: 'cenario', fonte: '  ' } },
      ...linhasOk.slice(1),
    ])]
    expect(() => resolverAliquotasNominais(ruim, '2027-06-01')).toThrow(/sem fonte declarada/)
  })

  it('natureza que não é lei nem cenário', () => {
    const ruim = [set(1, '2027-01-01', '2027-12-31', [
      { key: CHAVE_CBS, valueJson: { aliquotaPct: '9.11', natureza: 'chute', fonte: 'x' } },
      ...linhasOk.slice(1),
    ])]
    expect(() => resolverAliquotasNominais(ruim, '2027-06-01')).toThrow(/natureza inválida/)
  })
})

describe('§17.2 — o payload: DENTRO do item, e só de 2027 em diante', () => {
  const base = {
    municipio: 4204202,
    dataHoraEmissao: '2027-06-15T12:00:00-03:00',
    itens: [{ numero: 1, cClassTrib: '000001', cst: '000', baseCalculo: 10000 }],
  }

  it('sem alíquotas: o corpo é o de sempre (o que 2026 precisa)', () => {
    const p = montarPayloadRegimeGeral(base) as { itens: Array<Record<string, unknown>> }
    expect(p.itens[0]).not.toHaveProperty('aliquotasNominais')
    expect(p).not.toHaveProperty('aliquotasNominais')
  })

  it('com alíquotas: elas vão DENTRO do item — nunca na raiz', () => {
    const p = montarPayloadRegimeGeral({
      ...base,
      itens: [{ ...base.itens[0], aliquotasNominais: { cbs: 9.11, ibsEstadual: 0.05, ibsMunicipal: 0.05 } }],
    }) as { itens: Array<Record<string, unknown>> }
    expect(p.itens[0].aliquotasNominais).toEqual({ cbs: 9.11, ibsEstadual: 0.05, ibsMunicipal: 0.05 })
    // a posição é o ponto: na raiz a API responde o MESMO 422 de campo ausente, e o erro fica mudo
    expect(p).not.toHaveProperty('aliquotasNominais')
  })

  it('o ano do gate é 2027 — o mesmo do SPA oficial da Receita', () => {
    expect(ANO_ALIQUOTAS_NOMINAIS).toBe(2027)
  })
})

describe('§17.5 — `calculoSimulado`: a própria API diz se o número é dela ou nosso', () => {
  const resposta = (extra: Record<string, unknown>) => ({
    total: { tribCalc: { IBSCBSTot: { vBCIBSCBS: '10000.00', gIBS: { vIBS: '10.00' }, gCBS: { vCBS: '880.00' } } } },
    objetos: [{ ...extra }],
  })

  it('true quando a alíquota foi informada por nós (2027+)', () => {
    expect(parseRegimeGeral(resposta({ calculoSimulado: true })).calculoSimulado).toBe(true)
  })
  it('false quando a alíquota é da Receita (até 2026)', () => {
    expect(parseRegimeGeral(resposta({ calculoSimulado: false })).calculoSimulado).toBe(false)
  })
  it('ausente vira undefined — nunca `false` por omissão, que afirmaria "é oficial" sem base', () => {
    expect(parseRegimeGeral(resposta({})).calculoSimulado).toBeUndefined()
  })
})

describe('§17.4 — a recusa do ano não fixado é texto de gente, com prazo', () => {
  it('nomeia o ano, o Senado e a data-limite', () => {
    const e = new AliquotaNaoFixadaError(2031)
    expect(e.message).toContain('2031')
    expect(e.message).toContain('Senado Federal')
    expect(e.message).toContain('15/12/2026')
    expect(e.ano).toBe(2031)
    // nada de jargão de API no texto que vai para o papel
    expect(e.message).not.toMatch(/422|aliquotasNominais|HTTP|null/)
  })
})

describe('REQ-010 — nenhum percentual de produção no código', () => {
  it('o módulo das alíquotas nominais não conhece nenhum número', () => {
    const codigo = read('lib/fiscal/motor/aliquotas-nominais.ts')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*(\/\/|\*).*$/gm, '')
    // os percentuais do domínio: CBS de cenário, IBS do ADCT, e o 18,7 que NÃO é alíquota de 2027
    expect(codigo).not.toMatch(/9[.,]11|8[.,]70|0[.,]05\b|18[.,]7|26[.,]5|27[.,]91/)
  })

  it('a fiação também não — ela resolve do catálogo', () => {
    const codigo = read('app/(app)/precificacao/_lib/precificacao-run.ts')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*(\/\/|\*).*$/gm, '')
    expect(codigo).not.toMatch(/9[.,]11|18[.,]7|27[.,]91/)
    expect(codigo).toContain('resolverAliquotasNominais')
    expect(codigo).toContain('AliquotaNaoFixadaError')
  })
})

describe('§17.8 — a ETIQUETA do motor: um snapshot pré-5b não pode passar por atual', () => {
  // POR QUE ESTE BLOCO EXISTE. Nos bumps anteriores (3a→4a) o gatilho foi o `input_hash` mudar: o
  // próprio hash já separava os mundos e a tela pedia recálculo sozinha. Na 5b o hash NÃO muda —
  // nenhum campo entrou no registro do caso. O que mudou foi a ORIGEM do número: sob 4a, 2027+ vinha
  // da alíquota que a Calculadora arbitrava; sob 5b, 2027-2028 vêm da premissa do escritório e 2029+ não vêm.
  // Sem bump, os dois resultados ficariam gravados com o MESMO rótulo e nada no registro diria qual é
  // qual — perda de rastreio num módulo que existe para entregar número com premissa declarada.
  // Atualizado na 6d: o que importa é que exista um motor ANTERIOR ao atual e que ele seja
  // reconhecido como antigo — não o rótulo específico. Segue nomeado para a mensagem ficar legível.
  const PRE_5B = 'preco-operacao-5b'

  it('a etiqueta mudou de fato — 4a e 5b não são a mesma coisa no banco', () => {
    // 6h: emenda da revisão adversarial (campos novos e números que mudam com a mesma entrada)
    // 6i (CEATH): o total da nota fixo e o crédito do Simples por dentro pelo DAS (o número muda com a mesma entrada).
    expect(ENGINE_VERSION_PRECO_OPERACAO).toBe('preco-operacao-6i')
    expect(ENGINE_VERSION_PRECO_OPERACAO).not.toBe(PRE_5B)
  })

  it('snapshot gravado sob 4a com o hash BATENDO deixa de ser "em dia" e vira "motor antigo"', () => {
    // Este é o caso real de produção: o recálculo de 15-set sob 4a, que guardou os erros 422 do
    // incidente. Com o hash batendo, ele não entra pelo ramo `desatualizado` — antes do bump saía
    // `em_dia`, sem chip e sem tarja, como se fosse cálculo de hoje.
    const d = decidirSnapshot({
      temSnapshot: true,
      desatualizado: false,
      engineVersion: PRE_5B,
      engineAtual: ENGINE_VERSION_PRECO_OPERACAO,
    })
    expect(d.estado).toBe('motor_antigo')
    expect(d.chip).toBe('motor 5b')
  })

  it('e continua EXPORTÁVEL com número — a etiqueta avisa, não bloqueia (§16.6)', () => {
    // A regra da 5a vale aqui: recusar tornaria impossível imprimir caso arquivado sob motor velho.
    // O bump não pode virar, de carona, uma trava de export — seria regressão silenciosa.
    const d = decidirSnapshot({
      temSnapshot: true,
      desatualizado: false,
      engineVersion: PRE_5B,
      engineAtual: ENGINE_VERSION_PRECO_OPERACAO,
    })
    expect(d.podeExportar).toBe(true)
    expect(d.httpStatus).toBe(200)
    expect(d.mostraNumero).toBe(true)
    expect(d.mensagemRecusa).toBeNull()
    // a tarja nomeia AS DUAS pontas: sem isso o leitor do PDF não sabe de onde veio o número
    expect(d.tarja).toContain(PRE_5B)
    expect(d.tarja).toContain(ENGINE_VERSION_PRECO_OPERACAO)
  })

  it('cálculo feito AGORA continua em dia, sem chip e sem tarja', () => {
    const d = decidirSnapshot({
      temSnapshot: true,
      desatualizado: false,
      engineVersion: ENGINE_VERSION_PRECO_OPERACAO,
      engineAtual: ENGINE_VERSION_PRECO_OPERACAO,
    })
    expect(d.estado).toBe('em_dia')
    expect(d.chip).toBeNull()
    expect(d.tarja).toBeNull()
  })

  it('a run grava a etiqueta pela CONSTANTE, nunca por literal solto', () => {
    // Se alguém escrever a string na mão em actions.ts, o bump seguinte deixa de alcançar o registro
    // e volta o problema que esta fatia conserta.
    const codigo = read('app/(app)/precificacao/actions.ts')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*(\/\/|\*).*$/gm, '')
    expect(codigo).toContain('ENGINE_VERSION_PRECO_OPERACAO')
    expect(codigo).not.toMatch(/'preco-operacao-[0-9]/)
  })
})
