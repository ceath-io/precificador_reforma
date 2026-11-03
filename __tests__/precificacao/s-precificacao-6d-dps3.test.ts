/**
 * DP-S3 IMPLEMENTADO (spec v2 §22, fatia 6d) — o enquadramento do PIS/COFINS é do contador.
 *
 * O motor assumia PIS/COFINS não-cumulativo no Lucro Real e AVISAVA quando o caso era de serviço. O
 * art. 10 da Lei 10.833 mantém cumulativas várias receitas de serviço (telecom, saúde, educação, call
 * center, hotelaria, TI, construção por empreitada). A diferença não é pequena: a alíquota maior NÃO é
 * compensada pelo crédito, porque o custo dominante do prestador é mão de obra, que não credita.
 *
 * As três coisas que este arquivo protege, e que são fáceis de quebrar sem perceber:
 *  1. As DUAS METADES andam juntas. Alíquota cumulativa COM crédito produziria um número que não existe
 *     na lei. Quem separá-las quebra aqui.
 *  2. NULL ≠ `false`. Os dois calculam igual; só um ainda pergunta. Colapsá-los apaga a diferença entre
 *     "ninguém olhou" e "olhei e conferi" — a mesma família do ausência ≠ zero e do §17.9.
 *  3. A alíquota vem do CATÁLOGO, e de um set cuja fonte legal é a CERTA (§22.2).
 */
import fs from 'fs'
import path from 'path'
import { custoLiquidoHoje } from '@/lib/fiscal/motor/preco-operacao/custo-liquido'
import {
  CHAVE_COFINS, CHAVE_PIS, CODE_PISCOFINS_CUMULATIVO, PisCofinsCumulativoIndisponivel,
  resolverPisCofinsCumulativo,
} from '@/lib/fiscal/motor/piscofins-cumulativo'
import { Money, Rate } from '@/lib/fiscal/motor/money'
import type { Componente, ContextoVendedor } from '@/lib/fiscal/motor/preco-operacao/tipos'
import type { SetCatalogo } from '@/lib/fiscal/motor/preco-catalogo'
import { inputHashDoCaso } from '@/app/(app)/precificacao/_lib/precificacao-run'
import type { CasoRow, ComponenteRow } from '@/app/(app)/precificacao/_lib/types'

const APP = path.join(__dirname, '../..')
const read = (p: string) => fs.readFileSync(path.join(APP, p), 'utf-8')
const m = (s: string) => Money.fromDecimalString(s)

/** A MESMA compra dourada do AC-101/AC-102 — é o contraste que dá o número. */
const COMPRA: Componente = {
  descricao: 'Mercadoria AC-101', tipo: 'mercadoria_revenda', valorBruto: m('1000.00'),
  tributos: { icms: m('180.00'), pis: m('16.50'), cofins: m('76.00') },
  fornecedorRegime: 'REGULAR', regimeItem: 'normal', comIbsCbs: false,
}
const REAL: ContextoVendedor = { regime: 'REAL' }
const REAL_CONFERIDO: ContextoVendedor = { regime: 'REAL', pisCofinsCumulativo: false }
const REAL_CUMULATIVO: ContextoVendedor = { regime: 'REAL', pisCofinsCumulativo: true }

const linhas = [
  { key: CHAVE_PIS, valueJson: { aliquotaPct: '0.65', fonte: 'Lei 9.715/1998, art. 8º, I' } },
  { key: CHAVE_COFINS, valueJson: { aliquotaPct: '3.00', fonte: 'Lei 9.718/1998, art. 8º' } },
]
const setCumulativo = (version = 1, l = linhas): SetCatalogo => ({
  code: CODE_PISCOFINS_CUMULATIVO, version, status: 'publicado',
  validFrom: '1999-02-01', validTo: null, linhas: l,
})

describe('§22.3 — AC-903: cumulativo NÃO credita, e a metade do crédito é a que mais importa', () => {
  it('Real comum credita ICMS+PIS+COFINS = 272,50 (o dourado AC-102, intacto)', () => {
    expect(custoLiquidoHoje([COMPRA], REAL).creditosTotal.toDecimalString()).toBe('272.50')
  })

  it('Real CUMULATIVO credita só o ICMS = 180,00 — o PIS/COFINS some', () => {
    // Cobrar a alíquota cumulativa MANTENDO o crédito daria um número que não existe na lei. É por isso
    // que a marca governa as duas metades, e é isto que este teste trava.
    const res = custoLiquidoHoje([COMPRA], REAL_CUMULATIVO)
    expect(res.creditosTotal.toDecimalString()).toBe('180.00')
    expect(res.creditosPorTributo.PIS.toDecimalString()).toBe('0.00')
    expect(res.creditosPorTributo.COFINS.toDecimalString()).toBe('0.00')
    expect(res.custoLiquido.toDecimalString()).toBe('820.00') // o mesmo do Presumido, e pela mesma razão
    expect(res.componentes[0].memoria.join(' | ')).toContain('art. 10 da Lei 10.833')
  })

  it('AC-902: `false` (conferido, não-cumulativo) credita igual ao Real comum', () => {
    expect(custoLiquidoHoje([COMPRA], REAL_CONFERIDO).creditosTotal.toDecimalString()).toBe('272.50')
  })

  it('AC-906: PRESUMIDO e SIMPLES ignoram a marca — número inalterado', () => {
    const presumido = custoLiquidoHoje([COMPRA], { regime: 'PRESUMIDO' })
    const presumidoMarcado = custoLiquidoHoje([COMPRA], { regime: 'PRESUMIDO', pisCofinsCumulativo: true })
    expect(presumidoMarcado.custoLiquido.toDecimalString()).toBe(presumido.custoLiquido.toDecimalString())

    const simples: ContextoVendedor = { regime: 'SIMPLES', simples: { anexo: 'I', rbt12: m('1000000.00'), modoReforma: 'por_dentro' } }
    const simplesMarcado: ContextoVendedor = { ...simples, pisCofinsCumulativo: true }
    expect(custoLiquidoHoje([COMPRA], simplesMarcado).custoLiquido.toDecimalString())
      .toBe(custoLiquidoHoje([COMPRA], simples).custoLiquido.toDecimalString())
  })
})

describe('§22.2 — AC-904: a alíquota vem do catálogo, e o número não mora no código', () => {
  it('resolve 0,65% + 3,00% como fração, e devolve a proveniência', () => {
    const r = resolverPisCofinsCumulativo([setCumulativo()], '2026-06-01')
    expect(r.total.scaled).toBe(Rate.fromFractionString('0.0365').scaled)
    expect(r.ruleVersion).toBe(`${CODE_PISCOFINS_CUMULATIVO}@1`)
  })

  it('soma sem resíduo de ponto flutuante (0,65 + 3 em float dá 3,6500000000000004)', () => {
    // Resíduo de float não entra em alíquota fiscal: o teste existe porque a soma é feita em number
    // antes de virar Rate, e é exatamente ali que o lixo apareceria.
    // O Rate guarda bigint em escala fixa: comparar `scaled` compara o valor EXATO. Se a soma em
    // number vazasse resíduo, ele apareceria aqui como um escalado diferente por 1 unidade.
    const total = resolverPisCofinsCumulativo([setCumulativo()], '2026-06-01').total
    expect(total.scaled).toBe(Rate.fromFractionString('0.0365').scaled)
    expect(total.scaled).not.toBe(Rate.fromFractionString('0.0366').scaled)
  })

  it('vence a MAIOR version, como no resto do catálogo', () => {
    const outro = setCumulativo(2, [
      { key: CHAVE_PIS, valueJson: { aliquotaPct: '1.00', fonte: 'hipotético' } },
      { key: CHAVE_COFINS, valueJson: { aliquotaPct: '4.00', fonte: 'hipotético' } },
    ])
    const r = resolverPisCofinsCumulativo([setCumulativo(), outro], '2026-06-01')
    expect(r.ruleVersion).toBe(`${CODE_PISCOFINS_CUMULATIVO}@2`)
    expect(r.total.scaled).toBe(Rate.fromFractionString('0.05').scaled)
  })

  it('set AUSENTE é ERRO, nunca volta calado para 9,25%', () => {
    // Cair de volta devolveria justamente o número que o usuário acabou de dizer que está errado — e
    // sem avisar. Meio-caminho é pior que ausência (§17.3).
    expect(() => resolverPisCofinsCumulativo([], '2026-06-01')).toThrow(PisCofinsCumulativoIndisponivel)
    expect(() => resolverPisCofinsCumulativo([], '2026-06-01')).toThrow(/não está disponível no catálogo/)
  })

  it('set INCOMPLETO (falta COFINS) é erro — meio-caminho é pior que ausência', () => {
    const meio = [setCumulativo(1, linhas.slice(0, 1))]
    expect(() => resolverPisCofinsCumulativo(meio, '2026-06-01')).toThrow(/COFINS/)
  })

  it('percentual que não é string decimal é recusado (float não atravessa dado fiscal)', () => {
    const ruim = [setCumulativo(1, [
      { key: CHAVE_PIS, valueJson: { aliquotaPct: 0.65 as unknown as string, fonte: 'x' } },
      linhas[1],
    ])]
    expect(() => resolverPisCofinsCumulativo(ruim, '2026-06-01')).toThrow(/aliquotaPct inválida/)
  })

  it('rascunho não vale — só set publicado entra', () => {
    const rascunho = [{ ...setCumulativo(), status: 'rascunho' }]
    expect(() => resolverPisCofinsCumulativo(rascunho, '2026-06-01')).toThrow(PisCofinsCumulativoIndisponivel)
  })

  it('REQ-010: o módulo da alíquota cumulativa não conhece nenhum número', () => {
    const codigo = read('lib/fiscal/motor/piscofins-cumulativo.ts')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*(\/\/|\*).*$/gm, '')
    expect(codigo).not.toMatch(/0[.,]0365|0[.,]0925|3[.,]65|9[.,]25|0[.,]65\b/)
  })
})

describe('§22.4 — AC-907: o enquadramento entra no input_hash', () => {
  const casoBase = {
    regime_vendedor: 'REAL', simples_anexo: null, simples_rbt12: null, simples_modo_reforma: null,
    naturezas: ['servico'], cclasstrib: '000001', cst_ibscbs: '000', municipio_ibge: '4204202',
    comissao_rate: 0, taxa_financeira_rate: 0, rateio_fixas_rate: 0, margem_alvo_rate: '0.2',
    objetivo: 'keep_margin_percent', preco_hoje: null, lucro_alvo: null,
    cliente_tipo: 'b2b', cliente_regime: 'REGULAR', cliente_credita_pis_cofins: false, cliente_uf: null,
    icms_saida_rate: 0, ipi_saida_rate: 0, is_rate: 0, iss_saida_rate: '0.05',
    credito_comprador_frac: 1, repasse_fornecedor_frac: 1, enquadramento_misto: null, anos_ref: [2026],
  } as unknown as CasoRow
  const comps: ComponenteRow[] = []

  it('mudar o enquadramento MUDA o hash — senão o resultado velho ficaria valendo', () => {
    const naoInformado = inputHashDoCaso({ ...casoBase }, comps)
    const cumulativo = inputHashDoCaso({ ...casoBase, pis_cofins_regime: 'cumulativo' }, comps)
    const naoCumulativo = inputHashDoCaso({ ...casoBase, pis_cofins_regime: 'nao_cumulativo' }, comps)

    expect(cumulativo).not.toBe(naoInformado)
    expect(naoCumulativo).not.toBe(naoInformado)
    // e os dois estados INFORMADOS também diferem entre si: calculam igual, mas não são a mesma coisa
    expect(cumulativo).not.toBe(naoCumulativo)
  })

  it('a allowlist do hash cita o campo (guard estático do molde S2/S3/S4)', () => {
    expect(read('app/(app)/precificacao/_lib/precificacao-run.ts'))
      .toMatch(/pis_cofins_regime: caso\.pis_cofins_regime \?\? null/)
  })
})

describe('§22.5 — AC-901/902: o aviso virou PEDIDO DE RESPOSTA', () => {
  const codigo = read('lib/fiscal/motor/preco-operacao/colunas.ts')

  it('só sai quando NINGUÉM respondeu — `undefined`, não `false`', () => {
    // Se alguém trocar por `!caso.vendedor.pisCofinsCumulativo`, o aviso volta a sair para quem JÁ
    // respondeu "não-cumulativo" — e o pedido de decisão vira ruído permanente.
    expect(codigo).toMatch(/pisCofinsCumulativo === undefined/)
    expect(codigo).not.toMatch(/!caso\.vendedor\.pisCofinsCumulativo/)
  })
})

describe('§22.1 — AC-908: a tela só pergunta no Lucro Real', () => {
  const tela = read('app/(app)/precificacao/_components/CasoEditor.tsx')

  it('o campo é condicionado a REAL', () => {
    expect(tela).toMatch(/\{regime === 'REAL' && \(/)
    expect(tela).toContain('prec-piscofins-regime')
  })

  it('os TRÊS estados estão na tela, com "não informado" primeiro', () => {
    const i = tela.indexOf('prec-piscofins-regime')
    const bloco = tela.slice(i, i + 1400)
    expect(bloco.indexOf('Não informado')).toBeGreaterThan(-1)
    expect(bloco.indexOf('Não informado')).toBeLessThan(bloco.indexOf('nao_cumulativo'))
    expect(bloco).toContain('cumulativo')
  })

  it('trocar de regime LIMPA a resposta — ela não fica escondida num caso onde não vale', () => {
    expect(tela).toMatch(/pis_cofins_regime: regime === 'REAL' \? pisCofinsRegime \|\| null : null/)
  })
})
