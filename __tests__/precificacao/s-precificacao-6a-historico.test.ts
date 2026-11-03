/**
 * POR QUE O NÚMERO MUDOU (spec v2 §18, fatia 6a).
 *
 * `precificacao_resultados` é append-only desde a 1a e, até esta fatia, NENHUMA tela jamais leu nada
 * além do último cálculo. O dado da auditoria estava guardado e nunca foi entregue.
 *
 * O que este arquivo protege — e as três primeiras são fáceis de quebrar sem perceber:
 *  1. a PRECEDÊNCIA do veredito. Quando o caso é editado, o motor pode ter mudado junto e o número
 *     quase certamente mudou; dizer "a premissa mudou" nesse caso seria falso.
 *  2. "nada mudou" só quando NADA mudou — inclusive a CAUSA da ausência. Um ano que saiu de `falha`
 *     para `aguardando_lei` mudou de significado com os dois sem número: foi o que a 5b fez com
 *     2029-2033, e chamar isso de "nada mudou" apagaria a evidência de que o conserto funcionou.
 *  3. o Δ do ano-âncora SÓ existe quando as duas pontas falam do MESMO ano. A âncora varia por cálculo
 *     (era 2033 antes da 5b, é 2028 hoje) e comparar 2033 com 2028 daria uma "queda de preço" que é só
 *     troca de ano.
 *
 * Os números usados são os do histórico REAL de produção (recon 16-set, §18.2).
 */
import fs from 'fs'
import path from 'path'
import { montarHistorico, motorCurto, vereditoEntre, VEREDITO_TEXTO } from '@/app/(app)/precificacao/_lib/historico'
import type { ColunaDTO, ResultadoDTO } from '@/app/(app)/precificacao/_lib/types'

const anoOk = (ano: number, total: string): ColunaDTO =>
  ({ lado: 'reforma', ano, preco: { totalNota: total } } as ColunaDTO)
const anoAguardando = (ano: number): ColunaDTO =>
  ({ lado: 'reforma', ano, erro: true, causa: 'aguardando_lei', motivo: 'Senado' } as ColunaDTO)
const anoFalhou = (ano: number): ColunaDTO =>
  ({ lado: 'reforma', ano, erro: true, causa: 'falha', motivo: '422' } as ColunaDTO)

function calc(o: {
  id?: string
  quando?: string
  motor?: string | null
  hash?: string
  hoje?: string
  anos?: ColunaDTO[]
}): ResultadoDTO {
  return {
    id: o.id ?? 'r',
    calculatedAt: o.quando ?? '2026-09-15T12:00:00.000Z',
    engineVersion: o.motor === undefined ? 'preco-operacao-5b' : o.motor,
    inputHash: o.hash ?? 'h1',
    hoje: { lado: 'hoje', preco: { totalNota: o.hoje ?? '291.12' } } as ColunaDTO,
    anos: o.anos ?? [anoOk(2027, '287.39'), anoOk(2028, '287.39')],
    avisos: [],
  } as ResultadoDTO
}

describe('§18.1 — o veredito, e a ordem em que as causas vencem', () => {
  it('hash diferente ⇒ o CASO foi editado', () => {
    expect(vereditoEntre(calc({ hash: 'novo' }), calc({ hash: 'velho' }))).toBe('caso_editado')
  })

  it('o caso editado VENCE, mesmo com o motor e o número também diferentes', () => {
    // Se a precedência inverter, a tela passa a culpar a premissa por uma edição humana — e manda o
    // contador procurar uma mudança de catálogo que não houve.
    const atual = calc({ hash: 'novo', motor: 'preco-operacao-5b', hoje: '300.00' })
    const anterior = calc({ hash: 'velho', motor: 'preco-operacao-1a', hoje: '291.12' })
    expect(vereditoEntre(atual, anterior)).toBe('caso_editado')
  })

  it('mesmo hash, motor diferente ⇒ o SISTEMA mudou', () => {
    const atual = calc({ motor: 'preco-operacao-5b' })
    const anterior = calc({ motor: 'preco-operacao-4a' })
    expect(vereditoEntre(atual, anterior)).toBe('sistema_mudou')
  })

  it('o sistema mudou VENCE a premissa quando os dois poderiam explicar', () => {
    const atual = calc({ motor: 'preco-operacao-5b', hoje: '300.00' })
    const anterior = calc({ motor: 'preco-operacao-4a', hoje: '291.12' })
    expect(vereditoEntre(atual, anterior)).toBe('sistema_mudou')
  })

  it('mesmo hash e mesmo motor, número diferente ⇒ a PREMISSA mudou', () => {
    // É o REQ-010 pagando: alíquota é dado versionado por vigência e muda o preço SEM deploy.
    expect(vereditoEntre(calc({ hoje: '300.00' }), calc({ hoje: '291.12' }))).toBe('premissa_mudou')
  })

  it('a premissa também conta quando muda só um ANO, não o total de hoje', () => {
    const atual = calc({ anos: [anoOk(2027, '290.00'), anoOk(2028, '287.39')] })
    const anterior = calc({ anos: [anoOk(2027, '287.39'), anoOk(2028, '287.39')] })
    expect(vereditoEntre(atual, anterior)).toBe('premissa_mudou')
  })

  it('tudo igual ⇒ NADA mudou', () => {
    expect(vereditoEntre(calc({}), calc({}))).toBe('nada_mudou')
  })

  it('a explicação da premissa ADMITE que é inferência por eliminação', () => {
    // Prometer que sabemos QUAL premissa mudou exigiria proveniência no snapshot (§18.6). O texto não
    // pode afirmar mais do que o dado sustenta — é a regra que vale no papel e vale aqui.
    expect(VEREDITO_TEXTO.premissa_mudou.explicacao).toMatch(/não guarda qual versão do catálogo|eliminação/)
  })
})

describe('§18.1 — a CAUSA da ausência entra na comparação', () => {
  it('ano que saiu de FALHA para AGUARDANDO A LEI não é "nada mudou"', () => {
    // Este é o caso da 5b: os dois estados não têm número, mas significam coisas diferentes. Ignorar a
    // causa apagaria a única evidência, no histórico, de que o conserto funcionou.
    const atual = calc({ anos: [anoAguardando(2029)] })
    const anterior = calc({ anos: [anoFalhou(2029)] })
    expect(vereditoEntre(atual, anterior)).toBe('premissa_mudou')
  })

  it('ano que GANHOU número não é "nada mudou"', () => {
    const atual = calc({ anos: [anoOk(2027, '287.39')] })
    const anterior = calc({ anos: [anoFalhou(2027)] })
    expect(vereditoEntre(atual, anterior)).toBe('premissa_mudou')
  })
})

describe('§18.3 — as linhas do histórico', () => {
  // O histórico REAL do caso de produção (recon 16-set): o incidente 422 e a 5b consertando 2 anos.
  const ANOS_5B = [anoOk(2027, '287.39'), anoOk(2028, '287.39'), anoAguardando(2029), anoAguardando(2030)]
  const ANOS_422 = [anoFalhou(2027), anoFalhou(2028), anoFalhou(2029), anoFalhou(2030)]
  const HISTORICO = [
    calc({ id: 'c', quando: '2026-09-15T23:09:00Z', motor: 'preco-operacao-5b', hash: 'h2', anos: ANOS_5B }),
    calc({ id: 'b', quando: '2026-09-15T12:44:00Z', motor: 'preco-operacao-4a', hash: 'h2', anos: ANOS_422 }),
    calc({ id: 'a', quando: '2026-09-08T20:27:00Z', motor: 'preco-operacao-1a', hash: 'h1', hoje: '168.49' }),
  ]

  it('o mais recente é marcado como o que está no ar, e só ele', () => {
    const l = montarHistorico(HISTORICO, 'h2')
    expect(l.map((x) => x.noAr)).toEqual([true, false, false])
  })

  it('quem tem entrada diferente da do caso HOJE é marcado como superado', () => {
    const l = montarHistorico(HISTORICO, 'h2')
    expect(l.map((x) => x.superado)).toEqual([false, false, true])
  })

  it('superado sai do HASH DO CASO, não da posição na lista', () => {
    // Um caso pode ser editado e voltar ao estado anterior: aí um cálculo antigo VOLTA a valer, e
    // marcá-lo como superado por ser velho seria errado.
    const l = montarHistorico(HISTORICO, 'h1')
    expect(l.map((x) => x.superado)).toEqual([true, true, false])
  })

  it('a linha mais ANTIGA não tem veredito — não há anterior com que comparar', () => {
    expect(montarHistorico(HISTORICO, 'h2')[2].veredito).toBeNull()
  })

  it('reconta a história real: 5b vs o incidente = o sistema mudou; antes = o caso foi editado', () => {
    const l = montarHistorico(HISTORICO, 'h2')
    expect(l[0].veredito).toBe('sistema_mudou')
    expect(l[1].veredito).toBe('caso_editado')
  })

  it('§17.9 num número: falha e espera são contadas SEPARADAMENTE', () => {
    const l = montarHistorico(HISTORICO, 'h2')
    expect({ falha: l[0].semNumeroFalha, aguardando: l[0].semNumeroAguardando }).toEqual({ falha: 0, aguardando: 2 })
    expect({ falha: l[1].semNumeroFalha, aguardando: l[1].semNumeroAguardando }).toEqual({ falha: 4, aguardando: 0 })
  })

  it('a âncora final é o último ano CALCULÁVEL de cada cálculo', () => {
    const l = montarHistorico(HISTORICO, 'h2')
    expect(l[0].anoFinal).toBe(2028) // 2029-2030 aguardam a lei
    expect(l[1].anoFinal).toBeNull() // no incidente, nenhum ano tinha número
  })

  it('lista vazia devolve lista vazia — a tela é que diz a frase', () => {
    expect(montarHistorico([], 'h1')).toEqual([])
  })
})

describe('§18.3 — o Δ do ano-âncora só existe quando o ano é o MESMO', () => {
  it('âncoras diferentes: nenhum Δ, e a tela recebe de qual ano veio', () => {
    // Comparar o total de 2033 com o de 2028 daria uma "queda" que é só troca de ano de referência.
    const atual = calc({ anos: [anoOk(2028, '287.39'), anoAguardando(2033)] })
    const anterior = calc({ anos: [anoOk(2028, '287.39'), anoOk(2033, '230.91')] })
    const l = montarHistorico([atual, anterior], 'h1')
    expect(l[0].anoFinal).toBe(2028)
    expect(l[0].deltaFinal).toBeNull()
    expect(l[0].ancoraMudouDe).toBe(2033)
  })

  it('mesma âncora: o Δ sai, e a tela não recebe aviso de troca de ano', () => {
    const atual = calc({ anos: [anoOk(2028, '300.00')] })
    const anterior = calc({ anos: [anoOk(2028, '287.39')] })
    const l = montarHistorico([atual, anterior], 'h1')
    expect(l[0].deltaFinal).toBe('+4,39%')
    expect(l[0].ancoraMudouDe).toBeNull()
  })

  it('o Δ de hoje existe sempre que há um anterior', () => {
    const l = montarHistorico([calc({ hoje: '300.00' }), calc({ hoje: '291.12' })], 'h1')
    expect(l[0].deltaHoje).toBe('+3,05%')
    expect(l[1].deltaHoje).toBeNull()
  })
})

describe('§18.3 — o rótulo do motor', () => {
  it('usa o mesmo formato curto do chip da lista', () => {
    expect(motorCurto('preco-operacao-5b')).toBe('motor 5b')
    expect(motorCurto('preco-operacao-1a')).toBe('motor 1a')
  })

  it('motor nulo não vira string vazia — diz que é desconhecido', () => {
    expect(motorCurto(null)).toBe('motor desconhecido')
  })
})

describe('§18.4 — o que a tela do histórico NÃO faz, e as regras da casa', () => {
  const APP = path.join(__dirname, '../..')
  const semComentarios = (src: string) =>
    src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*(\/\/|\*).*$/gm, '')
  const pagina = () =>
    semComentarios(fs.readFileSync(path.join(APP, 'app/(app)/precificacao/[casoId]/historico/page.tsx'), 'utf-8'))

  it('NÃO exporta cálculo antigo — o decidirSnapshot governa o papel, e ele olha para o último', () => {
    expect(pagina()).not.toMatch(/export\?formato=/)
  })

  it('NÃO restaura cálculo antigo — ressuscitar número velho como atual é o defeito que a 5a impede', () => {
    expect(pagina()).not.toMatch(/restaurar|reverter|aplicar este/i)
  })

  it('não fala com o banco direto: a leitura é da camada de queries', () => {
    const p = pagina()
    expect(p).not.toMatch(/createClient|\.from\(/)
    expect(p).toContain('listarHistoricoDoCaso')
  })

  it('cantos retos: zero rounded-* na tela nova', () => {
    expect(pagina()).not.toMatch(/rounded-(?!none)/)
  })

  it('o teto da consulta é explícito e a tela avisa quando bate nele — nunca some em silêncio', () => {
    const p = pagina()
    expect(p).toContain('TETO_HISTORICO')
    expect(p).toMatch(/Há mais no banco/)
  })

  it('o link do caso para o histórico NÃO é gated pela permissão de export', () => {
    // Quem confere costuma não ter export, e é justamente quem mais precisa saber por que o número
    // mudou. Se alguém mover o link para dentro do `podeExportar`, este teste reprova.
    const editor = fs.readFileSync(path.join(APP, 'app/(app)/precificacao/_components/CasoEditor.tsx'), 'utf-8')
    const i = editor.indexOf('prec-historico')
    const j = editor.indexOf('podeExportar && resultado')
    expect(i).toBeGreaterThan(-1)
    expect(j).toBeGreaterThan(-1)
    expect(i).toBeLessThan(j)
  })
})
