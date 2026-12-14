/**
 * EMENDA 6i (14/12/2026) — o total da nota fixo e o crédito do Simples por dentro pelo DAS, da LINHA DO BANCO ao
 * RESULTADO, com o catálogo real (PGlite, migrations e seeds) e a Calculadora falsa da premissa.
 *
 * Os números saem do gabarito INDEPENDENTE em Python (Fraction), que lê a partilha nova do Simples transcrita da lei
 * (Anexos XVIII a XXII da LC 214) em vez da fórmula do motor. Depois dele, o que a emenda decidiu fica fixado com nome:
 * a partilha da lei, o centavo do total fechado, os avisos, as recusas, o mapeamento das colunas novas e o hash.
 */
import { criarDbTeste, publicarSet, type DbTeste } from '../helpers/db'
import { Money, Rate } from '@/lib/fiscal/motor/money'
import {
  CHAVE_CBS, CHAVE_IBS_ESTADUAL, CHAVE_IBS_MUNICIPAL, CODE_ALIQUOTAS_NOMINAIS,
} from '@/lib/fiscal/motor/aliquotas-nominais'
import { calcularColunas, ENGINE_VERSION_PRECO_OPERACAO } from '@/lib/fiscal/motor/preco-operacao/colunas'
import { custoLiquidoReforma } from '@/lib/fiscal/motor/preco-operacao/custo-liquido'
import { pesosDeRateio } from '@/lib/fiscal/motor/preco-operacao/mistas'
import { precificarOperacao } from '@/lib/fiscal/motor/preco-operacao/precificar'
import { aliquotasSimplesPrecificacao, dasDoAno, parcelaIbsCbsNoDas } from '@/lib/fiscal/motor/preco-operacao/simples'
import type { EspecTributo } from '@/lib/fiscal/motor/preco-engine'
import type { AnexoSimples } from '@/lib/fiscal/motor/regimes/simples'
import type { AliquotasSimplesPrecificacao, Componente, ParametrosReformaCusto, ResultadoColunas } from '@/lib/fiscal/motor/preco-operacao/tipos'
import {
  colunasParaDTO, criarDepsPrecificacao, inputHashDoCaso, mapearCasoParaMotor, mapearComponentes, type AliqIbsCbsFn,
} from '@/app/(app)/precificacao/_lib/precificacao-run'
import type { CasoRow, ColunaDTO, ComponenteRow, ParcelaRow } from '@/app/(app)/precificacao/_lib/types'
import { CASOS_6I, ESPERADO_6I, PREMISSA_6I, type ColunaEsperada6i } from './_fixtures/gabarito-6i'
import { PARTILHA_LC214, type Vigencia } from './_fixtures/partilha-lc214'
import { TABELA_SIMPLES_2018 } from './_fixtures/simples-2018'

const m = (s: string) => Money.fromDecimalString(s)
const r = (s: string) => Rate.fromFractionString(s)

// ── banco de teste: catálogo real + as nominais de 2029-2033 da premissa (os seeds só trazem 2027-2028) ────
let db: DbTeste
beforeAll(async () => {
  db = await criarDbTeste()
  for (const ano of [2029, 2030, 2031, 2032, 2033]) {
    await publicarSet(db, {
      code: CODE_ALIQUOTAS_NOMINAIS, version: 50 + ano - 2029, validFrom: `${ano}-01-01`, validTo: `${ano}-12-31`,
      linhas: [
        { key: CHAVE_CBS, value_json: { aliquotaPct: '8.8', natureza: 'cenario', fonte: 'premissa do teste 6i' } },
        { key: CHAVE_IBS_ESTADUAL, value_json: { aliquotaPct: '1', natureza: 'cenario', fonte: 'premissa do teste 6i' } },
        { key: CHAVE_IBS_MUNICIPAL, value_json: { aliquotaPct: '0', natureza: 'cenario', fonte: 'premissa do teste 6i' } },
      ],
    })
  }
}, 120000)
afterAll(async () => {
  await db?.fechar()
})

const calculadora: AliqIbsCbsFn = async (ano) => {
  const p = PREMISSA_6I[String(ano)]
  if (!p) throw new Error(`premissa sem ${ano}`)
  return { ibs: r(p.ibs), cbs: r(p.cbs), total: Rate.fromScaled(r(p.ibs).scaled + r(p.cbs).scaled) }
}

const AGORA = '2026-12-14T00:00:00Z'
const CASO_ID = '00000000-0000-4000-8000-0000000006c1'

function casoRow(c: Record<string, unknown>, parcelas: Array<Record<string, unknown>> = []): CasoRow {
  return {
    id: CASO_ID, empresa_id: '00000000-0000-4000-8000-0000000006e1',
    regime_vendedor: 'PRESUMIDO', simples_anexo: null, simples_rbt12: null, simples_modo_reforma: null,
    nome: 'Caso 6i', descricao: null, unidade: 'un', naturezas: ['revenda'], ncm: null, nbs: null,
    cclasstrib: null, cst_ibscbs: null, municipio_ibge: null,
    comissao_rate: '0', taxa_financeira_rate: '0', rateio_fixas_rate: '0', margem_alvo_rate: '0.20',
    objetivo: 'keep_margin_percent', preco_hoje: null, lucro_alvo: null,
    cliente_tipo: 'b2b', cliente_regime: 'REGULAR', cliente_credita_pis_cofins: false, cliente_uf: null,
    icms_saida_rate: '0', ipi_saida_rate: '0', is_rate: '0', iss_saida_rate: '0',
    credito_comprador_frac: '1', repasse_fornecedor_frac: '1', anos_ref: [2027, 2033],
    status: 'rascunho', input_hash: null, engine_version: null, created_by: null, created_at: AGORA, updated_at: AGORA,
    ...(c as unknown as Partial<CasoRow>),
    parcelas: parcelas.map(parcelaRow),
  }
}
function componenteRow(l: Record<string, unknown>, i: number): ComponenteRow {
  return {
    id: `00000000-0000-4000-8000-00000000c${String(i).padStart(3, '0')}`, caso_id: CASO_ID, ordem: i,
    descricao: `linha ${i}`, tipo: 'servico_tomado', origem: 'manual', operacao_fiscal_id: null,
    fornecedor_regime: 'REGULAR', regime_item: 'normal', quantidade: null, valor_bruto: '0', aliquota_rate: null,
    tributos_json: {}, com_ibscbs: false, origem_ref_json: {}, creditavel_hoje_override: null,
    creditavel_reforma_override: null, override_by: null, override_at: null, observacao: null, created_at: AGORA, updated_at: AGORA,
    ...(l as unknown as Partial<ComponenteRow>),
    natureza_destino: (l.natureza_destino as ComponenteRow['natureza_destino'] | null | undefined) ?? [],
  }
}
function parcelaRow(p: Record<string, unknown>, i: number): ParcelaRow {
  return {
    id: `00000000-0000-4000-8000-00000000a${String(i).padStart(3, '0')}`, caso_id: CASO_ID, ordem: i,
    natureza: 'revenda', descricao: `item ${i}`, preco_hoje: null, lucro_alvo: null, icms_saida_rate: null,
    iss_saida_rate: null, ipi_saida_rate: null, is_rate: null, simples_anexo: null, lc116_subitem: null,
    origem: 'manual', origem_ref_json: {}, observacao: null, created_at: AGORA, updated_at: AGORA,
    ...(p as unknown as Partial<ParcelaRow>),
  }
}

interface Calculado { res: ResultadoColunas; dto: ReturnType<typeof colunasParaDTO> }
async function calcularLinhas(caso: CasoRow, componentes: ComponenteRow[]): Promise<Calculado> {
  const casoMotor = mapearCasoParaMotor(caso)
  const linhas = mapearComponentes(componentes)
  const prov = await criarDepsPrecificacao(db, calculadora).carregarProvedores(casoMotor, caso, linhas)
  const res = await calcularColunas(casoMotor, linhas, prov)
  return { res, dto: colunasParaDTO(res) }
}
const memo = new Map<string, Promise<Calculado>>()
function cenario(nome: string): Promise<Calculado> {
  let p = memo.get(nome)
  if (!p) {
    const c = CASOS_6I[nome]
    if (!c) throw new Error(`cenário ${nome} não existe na fixture`)
    p = calcularLinhas(casoRow(c.caso, c.parcelas ?? []), c.componentes.map(componenteRow))
    memo.set(nome, p)
  }
  return p
}
function colunaDTO(dto: Calculado['dto'], chave: string): ColunaDTO {
  const c = chave === 'hoje' ? dto.hoje : dto.anos.find((a) => String(a.ano) === chave)
  if (!c) throw new Error(`coluna ${chave} ausente`)
  return c
}
const semZeros = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).filter(([, v]) => Number(v) !== 0))
function noFormatoDoGabarito(c: ColunaDTO, esp: ColunaEsperada6i): Record<string, unknown> {
  if (c.erro || !c.custo || !c.preco || !c.comprador) return { erro: c.motivo ?? 'coluna sem número' }
  return {
    custoBruto: c.custo.custoBruto, custoLiquido: c.custo.custoLiquido, creditos: semZeros(c.custo.creditosPorTributo),
    precoEconomico: c.preco.precoEconomico,
    noPreco: semZeros(Object.fromEntries(c.preco.tributosNoPreco.map((t) => [t.codigo, t.valor]))),
    porFora: semZeros(Object.fromEntries(c.preco.tributosPorFora.map((t) => [t.codigo, t.valor]))),
    totalNota: c.preco.totalNota, lucro: c.preco.lucroUnitario,
    compradorCredito: c.comprador.creditoComprador, compradorCusto: c.comprador.custoCompradorLiquido,
    ...(esp.stBase ? { stBase: c.preco.tributosPorFora.find((t) => t.codigo === 'ICMSST')?.base } : {}),
  }
}
const normalizado = (esp: ColunaEsperada6i) => ({
  ...esp, creditos: semZeros(esp.creditos), noPreco: semZeros(esp.noPreco), porFora: semZeros(esp.porFora),
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════════
describe('6i — gabarito independente: todo cenário, toda coluna, da linha do banco ao resultado', () => {
  it('versão do motor', () => expect(ENGINE_VERSION_PRECO_OPERACAO).toBe('preco-operacao-6i'))
  for (const nome of Object.keys(CASOS_6I)) {
    it(nome, async () => {
      const esperado = ESPERADO_6I[nome]
      const { dto } = await cenario(nome)
      for (const [chave, esp] of Object.entries(esperado.colunas ?? {})) {
        if (!esp) continue
        expect({ coluna: chave, ...noFormatoDoGabarito(colunaDTO(dto, chave), esp) }).toEqual({ coluna: chave, ...normalizado(esp) })
      }
      for (const [i, colunasDoItem] of (esperado.porParcela ?? []).entries()) {
        for (const [chave, esp] of Object.entries(colunasDoItem)) {
          const doItem = colunaDTO(dto, chave).porParcela?.[i]?.coluna
          if (!esp || !doItem) throw new Error(`${nome}: item ${i} sem a coluna ${chave}`)
          expect({ item: i, coluna: chave, ...noFormatoDoGabarito(doItem, esp) }).toEqual({ item: i, coluna: chave, ...normalizado(esp) })
        }
      }
    })
  }
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════════
describe('D-6i-2 — a parcela de IBS e CBS no DAS contra a partilha da lei (Anexos XVIII a XXII da LC 214)', () => {
  /** a tabela do próprio anexo: no II, sem a ida ao Anexo I de 2027 (D-6i-5), que tem o teste dela */
  const daTabela = (anexo: AnexoSimples, rbt12: string): AliquotasSimplesPrecificacao => {
    return { ...aliquotasSimplesPrecificacao(TABELA_SIMPLES_2018, anexo, m(rbt12)), desde2027: undefined }
  }
  const ANEXOS: AnexoSimples[] = ['I', 'II', 'III', 'IV', 'V']
  const ANOS: Vigencia[] = [2027, 2028, 2029, 2030, 2031, 2032, 2033]
  /** uma RBT12 dentro de cada faixa; a 5ª abaixo do limiar do teto do ISS (Anexo III: 14,93%; Anexo IV: 12,5%) */
  const RBT12 = ['150000.00', '300000.00', '600000.00', '1500000.00', '1850000.00', '4200000.00']
  /** tolerância da escala 10 (a efetiva e a parcela arredondam na 10ª casa) */
  const perto = (a: bigint, b: bigint, tolerancia: bigint) => {
    const d = a > b ? a - b : b - a
    expect(d <= tolerancia).toBe(true)
  }

  for (const anexo of ANEXOS) {
    for (const [i, rbt12] of RBT12.entries()) {
      it(`Anexo ${anexo}, ${i + 1}ª faixa: efetiva × (CBS + IBS) da lei, de 2027 a 2033`, () => {
        const s = daTabela(anexo, rbt12)
        expect(s.faixa).toBe(i + 1)
        expect(s.tetoIss === undefined).toBe(true)
        for (const ano of ANOS) {
          const lei = PARTILHA_LC214[anexo]
          const participacao = r((Number(lei.cbs[ano][i]) * 100 + Number(lei.ibs[ano][i]) * 100).toFixed(0)).scaled / BigInt(10000)
          const esperado = (s.aliqEfetiva.scaled * participacao) / BigInt('10000000000')
          const calculado = parcelaIbsCbsNoDas(s, ano).scaled
          // 6ª faixa em 2027 e 2028: a lei tira 0,1 ponto da alíquota nominal (o IBS sai do DAS acima do sublimite) e
          // o motor usa a de 2018 — simplificação declarada na emenda: até 0,08 ponto a mais
          if (i === 5 && ano <= 2028) {
            expect(calculado > esperado).toBe(true)
            perto(calculado, esperado, r('0.0008').scaled)
          } else perto(calculado, esperado, BigInt(5))
        }
      })
    }
  }

  for (const [anexo, rbt12] of [['III', '3600000.00'], ['IV', '3600000.00']] as const) {
    it(`Anexo ${anexo}, 5ª faixa com o ISS no teto: os coeficientes do rodapé, com o teto caindo na régua do ADCT 129`, () => {
      const s = aliquotasSimplesPrecificacao(TABELA_SIMPLES_2018, anexo, m(rbt12))
      expect(s.tetoIss).toBeDefined()
      for (const ano of ANOS) {
        const calculado = parcelaIbsCbsNoDas(s, ano).scaled
        const teto = PARTILHA_LC214[anexo].teto?.[ano]
        if (!teto) {
          // 2033: sem ISS, a partilha volta a ser a da faixa
          const participacao = Math.round((Number(PARTILHA_LC214[anexo].cbs[ano][4]) + Number(PARTILHA_LC214[anexo].ibs[ano][4])) * 100)
          perto(calculado, (s.aliqEfetiva.scaled * BigInt(participacao)) / BigInt(10000), BigInt(5))
          continue
        }
        const livre = s.aliqEfetiva.scaled - r((Number(teto[0]) / 100).toFixed(4)).scaled
        const coeficiente = BigInt(Math.round((Number(teto[1]) + Number(teto[2])) * 100))
        // a lei publica o coeficiente com 2 casas: a diferença fica abaixo de 0,01% de (efetiva − teto)
        perto(calculado, (livre * coeficiente) / BigInt(10000), livre / BigInt(10000) + BigInt(5))
      }
    })
  }

  it('até 2026 o DAS não tem IBS nem CBS: parcela zero', () => {
    const s = aliquotasSimplesPrecificacao(TABELA_SIMPLES_2018, 'III', m('900000.00'))
    expect(parcelaIbsCbsNoDas(s, 2026).scaled).toBe(BigInt(0))
  })

  it('o IPI da tabela do Anexo II não é crédito: em 2033, só PIS/COFINS + ICMS', () => {
    const s = daTabela('II', '1500000.00')
    expect(s.parcelaIpi!.scaled > BigInt(0)).toBe(true)
    expect(parcelaIbsCbsNoDas(s, 2033).scaled).toBe(s.parcelaPis.scaled + s.parcelaCofins.scaled + s.parcelaIcms.scaled)
  })
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════════
describe('D-6i-5 — o DAS da própria empresa de 2027 em diante', () => {
  const das = (anexo: AnexoSimples, rbt12: string, regime: 'normal' | 'st' | 'monofasico', porFora: boolean, ano: number) =>
    dasDoAno(aliquotasSimplesPrecificacao(TABELA_SIMPLES_2018, anexo, m(rbt12)), regime, porFora, ano).scaled

  it('a indústria vai para o Anexo I em 2027 (LC 123 art. 18 §4º I e §5º): 4,5% até 2026 e 4% depois, na 1ª faixa', () => {
    expect(das('II', '180000.00', 'normal', false, 2026)).toBe(r('0.045').scaled)
    expect(das('II', '180000.00', 'normal', false, 2027)).toBe(r('0.04').scaled)
    for (const ano of [2027, 2029, 2033]) {
      for (const porFora of [false, true]) {
        for (const rbt12 of ['900000.00', '4200000.00']) {
          expect(das('II', rbt12, 'normal', porFora, ano)).toBe(das('I', rbt12, 'normal', porFora, ano))
        }
      }
    }
  })
  it('revenda monofásica: o PIS/COFINS sai do DAS até 2026, e em 2027 a CBS entra inteira (LC 214 art. 542 XI e XVI)', () => {
    expect(das('I', '1800000.00', 'monofasico', false, 2026)).toBe(r('0.0798525').scaled)
    for (const ano of [2027, 2030, 2033]) expect(das('I', '1800000.00', 'monofasico', false, ano)).toBe(r('0.0945').scaled)
  })
  it('revenda em ST: só o ICMS que ainda existe fica fora do DAS; em 2033 ele é o cheio (LC 123 art. 18 §4º-A I)', () => {
    const icms = r('0.0316575').scaled // 33,5% de 9,45%
    const cheio = r('0.0945').scaled
    for (const [ano, decimos] of [[2026, 10], [2028, 10], [2029, 9], [2030, 8], [2031, 7], [2032, 6], [2033, 0]] as const) {
      expect(das('I', '1800000.00', 'st', false, ano)).toBe(cheio - (icms * BigInt(decimos)) / BigInt(10))
    }
  })
  it('por fora, o DAS perde exatamente a parcela que o cliente creditaria por dentro (LC 123 art. 13 §9º)', () => {
    for (const [anexo, rbt12] of [['I', '900000.00'], ['II', '2500000.00'], ['III', '3600000.00'], ['IV', '3600000.00'], ['V', '4800000.00']] as const) {
      const s = aliquotasSimplesPrecificacao(TABELA_SIMPLES_2018, anexo, m(rbt12))
      for (const regime of ['normal', 'st', 'monofasico'] as const) {
        for (const ano of [2026, 2027, 2028, 2029, 2030, 2031, 2032, 2033]) {
          expect(dasDoAno(s, regime, false, ano).scaled - dasDoAno(s, regime, true, ano).scaled).toBe(parcelaIbsCbsNoDas(s, ano).scaled)
        }
      }
    }
  })
  it('os avisos dizem o que muda, e só no caso a que se aplicam', async () => {
    const aviso = async (nome: string) => (await cenario(nome)).res.avisos.join(' | ')
    expect(await aviso('das-dentro-margem-mono')).toContain('em 2027 o regime acaba (LC 214 art. 542)')
    expect(await aviso('das-dentro-margem-st')).toContain('o IBS que ocupa o lugar dela de 2029 em diante não é segregado')
    expect(await aviso('das-fora-margem-II-f1')).toContain('o DAS da indústria sai pelo Anexo I')
    const normal = await aviso('das-dentro-margem-normal')
    for (const trecho of ['segregada', 'Anexo II']) expect(normal).not.toContain(trecho)
  })
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════════
describe('D-6i-2 — a linha do fornecedor: avisos, memória e recusas', () => {
  const AVISO = 'fornecedor do Simples por dentro sem o anexo e o faturamento: o crédito de IBS/CBS dessas compras entrou zero'

  it('sem o anexo e o faturamento: crédito zero e UM aviso, quantas forem as linhas e os anos', async () => {
    const linha = { tipo: 'servico_tomado', valor_bruto: '1000.00', fornecedor_regime: 'SIMPLES_POR_DENTRO' }
    const { res } = await calcularLinhas(casoRow({ naturezas: ['servico'], iss_saida_rate: '0.05' }), [linha, linha, linha].map(componenteRow))
    expect(res.avisos.filter((a) => a === AVISO)).toHaveLength(1)
    const c2026 = res.anos.find((a) => a.ano === 2026)
    expect(c2026 && 'avisos' in c2026 ? c2026.avisos : []).not.toContain(AVISO)
  })
  it('com os dados, com "Não" ou com o vendedor por dentro, o aviso não aparece', async () => {
    for (const nome of ['compra-simples-III-f1', 'compra-simples-nao', 'compra-simples-vendedor-por-dentro']) {
      expect((await cenario(nome)).res.avisos).not.toContain(AVISO)
    }
    const semDados = { tipo: 'servico_tomado', valor_bruto: '1000.00', fornecedor_regime: 'SIMPLES_POR_DENTRO', creditavel_reforma_override: false }
    const { res } = await calcularLinhas(casoRow({ naturezas: ['servico'] }), [componenteRow(semDados, 0)])
    expect(res.avisos).not.toContain(AVISO)
  })
  it('a memória da linha mostra a conta, com o anexo e o faturamento do fornecedor', async () => {
    const { dto } = await cenario('compra-simples-III-f1')
    const memoria = colunaDTO(dto, '2027').custo!.componentes[0].memoria.join('\n')
    expect(memoria).toContain('crédito IBSCBS = 10000.00 × 0.00936 (IBS/CBS no DAS do fornecedor: Anexo III, RBT12 180000.00) = 93.60')
    expect(memoria).not.toContain('fração embutida')
  })
  it('fornecedor do Anexo II: de 2027 em diante a indústria é tributada pelo Anexo I (LC 123 art. 18 §4º I e §5º)', async () => {
    for (const faixa of ['f1', 'f4', 'f6']) {
      const [dois, um] = [await cenario(`compra-simples-II-${faixa}`), await cenario(`compra-simples-I-${faixa}`)]
      for (const ano of ['2027', '2030', '2033']) {
        expect(colunaDTO(dois.dto, ano).custo!.custoLiquido).toBe(colunaDTO(um.dto, ano).custo!.custoLiquido)
      }
    }
    const { dto } = await cenario('compra-simples-II-f1')
    expect(colunaDTO(dto, '2027').custo!.componentes[0].memoria.join('\n')).toContain('Anexo II, pela tabela do Anexo I desde 2027')
  })
  it('o faturamento acima do teto do Simples é recusado em voz alta, não vira crédito zero', async () => {
    const linha = componenteRow({ valor_bruto: '1000.00', fornecedor_regime: 'SIMPLES_POR_DENTRO', fornecedor_simples_anexo: 'III', fornecedor_simples_rbt12: '4800000.01' }, 0)
    const { dto } = await calcularLinhas(casoRow({ naturezas: ['servico'] }), [linha]).catch((e: Error) => ({ dto: { erro: e.message } as never }))
    expect(JSON.stringify(dto)).toContain('acima da última faixa')
  })
  it('um dado sem o outro é dado inconsistente: falha alto', () => {
    const base = { valor_bruto: '1.00', fornecedor_regime: 'SIMPLES_POR_DENTRO' }
    expect(() => mapearComponentes([componenteRow({ ...base, fornecedor_simples_anexo: 'III' }, 0)])).toThrow('anexo E do faturamento')
    expect(() => mapearComponentes([componenteRow({ ...base, fornecedor_simples_rbt12: '1.00' }, 0)])).toThrow('anexo E do faturamento')
  })
  it('linha com os dados e sem o provedor da tabela: falha alto, nunca crédito zero mudo', async () => {
    const caso = casoRow({ naturezas: ['servico'] })
    const linhas = mapearComponentes([componenteRow({ valor_bruto: '1000.00', fornecedor_regime: 'SIMPLES_POR_DENTRO', fornecedor_simples_anexo: 'III', fornecedor_simples_rbt12: '900000.00' }, 0)])
    const casoMotor = mapearCasoParaMotor(caso)
    const prov = await criarDepsPrecificacao(db, calculadora).carregarProvedores(casoMotor, caso) // sem as linhas
    const res = await calcularColunas(casoMotor, linhas, prov)
    expect(res.anos.find((a) => a.ano === 2027)).toMatchObject({ erro: true, causa: 'falha', motivo: expect.stringContaining('SIMPLES_DO_FORNECEDOR_AUSENTE') })
  })
  it('a tabela do Simples só é pedida ao catálogo quando alguma linha precisa dela', async () => {
    const caso = casoRow({ naturezas: ['servico'] })
    const prov = async (linha: Record<string, unknown>) =>
      criarDepsPrecificacao(db, calculadora).carregarProvedores(mapearCasoParaMotor(caso), caso, mapearComponentes([componenteRow(linha, 0)]))
    expect((await prov({ valor_bruto: '1.00' })).simplesDoFornecedor).toBeUndefined()
    expect((await prov({ valor_bruto: '1.00', fornecedor_regime: 'SIMPLES_POR_DENTRO' })).simplesDoFornecedor).toBeUndefined()
    expect((await prov({ valor_bruto: '1.00', fornecedor_regime: 'SIMPLES_POR_DENTRO', fornecedor_simples_anexo: 'I', fornecedor_simples_rbt12: '1000.00' })).simplesDoFornecedor).toBeDefined()
  })
  it('chamador antigo (fração digitada presente): alíquota cheia × fração, como até a 6h', () => {
    const linha: Componente = {
      descricao: 'compra', tipo: 'servico_tomado', valorBruto: m('1000.00'), tributos: {}, comIbsCbs: false,
      fornecedorRegime: 'SIMPLES_POR_DENTRO', regimeItem: 'normal', fornecedorSimples: { anexo: 'III', rbt12: m('180000.00') },
    }
    const p: ParametrosReformaCusto = {
      ano: 2027, aliqIbsCbs: r('0.10'), repasseFornecedorFrac: r('1'), creditoSimplesPorDentroFrac: r('0.3'),
      fracaoIcmsQueSai: r('0'), pisCofinsIpiSaem: true,
    }
    const res = custoLiquidoReforma([linha], { regime: 'PRESUMIDO', naturezas: ['servico'] }, p)
    expect(res.custoLiquido.toDecimalString()).toBe('970.00')
    expect(res.avisos).toEqual([])
  })
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════════
describe('D-6i-1 — o total da nota fixo fecha no centavo', () => {
  const servico = (objetivo: string, preco: string, extra: Record<string, unknown> = {}) =>
    casoRow({ regime_vendedor: 'REAL', pis_cofins_regime: 'cumulativo', naturezas: ['servico'], iss_saida_rate: '0.05', objetivo, preco_hoje: preco, ...extra })
  const CUSTO = componenteRow({ descricao: 'custo', valor_bruto: '50.00' }, 0)

  it('varredura de totais: em toda coluna, total = o informado e preço + tributos por fora = total', async () => {
    for (let centavos = 1001; centavos <= 60000; centavos += 1237) {
      const total = (centavos / 100).toFixed(2)
      const { res } = await calcularLinhas(servico('keep_invoice_total', total), [CUSTO])
      for (const c of [res.hoje, ...res.anos]) {
        if ('erro' in c) throw new Error(`${total}/${c.ano}: ${c.motivo}`)
        expect(c.preco.totalNota.toDecimalString()).toBe(total)
        expect(c.preco.precoEconomico.add(c.preco.totalTributosPorFora).toDecimalString()).toBe(total)
      }
    }
  })
  it('ida e volta: o preço que o total fixo acha, mantido, devolve o mesmo total a menos de 1 centavo', async () => {
    const { res } = await cenario('total-servico-cumulativo')
    const c = res.anos.find((a) => a.ano === 2027)
    if (!c || 'erro' in c) throw new Error('2027 em erro')
    const volta = await calcularLinhas(servico('keep_price', c.preco.precoEconomico.toDecimalString()), [componenteRow({ valor_bruto: '90000.00' }, 0)])
    const dif = Number(colunaDTO(volta.dto, '2027').preco!.totalNota) - 100000
    expect(Math.abs(dif)).toBeLessThanOrEqual(0.011)
  })
  it('a memória diz o que foi fixado', async () => {
    const { dto } = await cenario('total-servico-cumulativo')
    expect(colunaDTO(dto, '2027').preco!.memoria).toEqual(expect.arrayContaining([
      { rotulo: 'Objetivo', valor: 'keep_invoice_total (total da nota fixado; os tributos por fora saem de dentro dele)' },
      { rotulo: 'Total da nota (fixado)', valor: '100000.00' },
      { rotulo: 'Preço econômico (total da nota − tributos por fora)', valor: '91954.44' },
    ]))
  })
  it('sem o total, ou com total zero: recusa com código', async () => {
    await expect(calcularLinhas(servico('keep_invoice_total', '0.00'), [CUSTO])).rejects.toMatchObject({ code: 'PRECO_INVALIDO' })
    await expect(calcularLinhas(servico('keep_invoice_total', '1.00', { preco_hoje: null }), [CUSTO])).rejects.toMatchObject({ code: 'OBJETIVO_SEM_PARAMETRO' })
  })
  it('total que não cobre os tributos por fora: recusa, nunca preço zero', () => {
    const st: EspecTributo = { codigo: 'ICMSST', aliquota: r('0.18'), modo: 'OUTSIDE', recuperabilidade: 'NAO_RECUPERAVEL', ruleVersion: 'teste', efetivaExata: BigInt(3) * BigInt(10) ** BigInt(30) }
    expect(() => precificarOperacao({
      custoLiquido: m('1.00'), matriz: { comissao: r('0'), taxaFinanceira: r('0'), rateioFixas: r('0'), margemAlvo: r('0') },
      tributos: [st], objetivo: 'keep_invoice_total', precoHoje: m('0.01'),
    })).toThrow('não cobre os tributos por fora')
  })
  it('a margem-alvo não entra na conta', async () => {
    const com = await calcularLinhas(servico('keep_invoice_total', '1000.00', { margem_alvo_rate: '0.50' }), [CUSTO])
    const sem = await calcularLinhas(servico('keep_invoice_total', '1000.00', { margem_alvo_rate: '0' }), [CUSTO])
    expect(com.dto).toEqual(sem.dto)
  })
  it('rateio dos custos comuns: o critério diz que o peso é o total de cada item', () => {
    const parcelas = [
      { ordem: 0, natureza: 'revenda' as const, descricao: 'a', precoHoje: m('60.00') },
      { ordem: 1, natureza: 'servico' as const, descricao: 'b', precoHoje: m('40.00') },
    ]
    expect(pesosDeRateio([], parcelas, 'keep_invoice_total').criterio).toContain('total da nota informado por item')
    expect(pesosDeRateio([], parcelas, 'keep_price').criterio).toBe('receita bruta informada por item (Lei 10.833 art. 3º §8º II)')
  })
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════════
describe('D-6i-4 e o hash', () => {
  const caso = casoRow({ naturezas: ['servico'] })
  const linha = (extra: Record<string, unknown>) => componenteRow({ valor_bruto: '1000.00', fornecedor_regime: 'SIMPLES_POR_DENTRO', ...extra }, 0)

  it('a fração do caso não chega ao motor, seja qual for', () => {
    expect(mapearCasoParaMotor({ ...caso, credito_comprador_frac: '0.3' }).creditoSimplesPorDentroFrac).toBeUndefined()
  })
  it('o hash só ganha as chaves novas preenchidas: linha antiga mantém o hash, e mudar o fornecedor muda o hash', () => {
    const antigo = inputHashDoCaso(caso, [linha({})])
    expect(inputHashDoCaso(caso, [linha({ fornecedor_simples_anexo: null, fornecedor_simples_rbt12: null })])).toBe(antigo)
    const com = inputHashDoCaso(caso, [linha({ fornecedor_simples_anexo: 'III', fornecedor_simples_rbt12: '180000.00' })])
    expect(com).not.toBe(antigo)
    expect(inputHashDoCaso(caso, [linha({ fornecedor_simples_anexo: 'III', fornecedor_simples_rbt12: 180000 })])).toBe(com)
    expect(inputHashDoCaso(caso, [linha({ fornecedor_simples_anexo: 'III', fornecedor_simples_rbt12: '180000.01' })])).not.toBe(com)
  })
})
