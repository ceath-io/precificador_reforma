/**
 * EMENDA 6h (revisão adversarial de 02/12/2026) — o motor da LINHA DO BANCO ao RESULTADO.
 *
 * Caminho de produção inteiro, com um Postgres de verdade (PGlite, as migrations e os seeds reais do catálogo):
 * linhas snake_case como o banco (e o hub) as entregam → `mapearCasoParaMotor`/`mapearComponentes` →
 * `carregarProvedores` (catálogo publicado, PIS/COFINS do regime, Simples da faixa; a Calculadora é falsa e
 * devolve a premissa do caso) → `calcularColunas` → `colunasParaDTO` → espinha (`montarLinhasResultado`).
 *
 * De onde vêm os números: do gabarito INDEPENDENTE em Python (Fraction, derivado da lei e do texto da emenda,
 * nada portado do motor) — scratchpad/implementacao-6h/motor/gabarito/{gabarito_6h,sondas_6h}.py, que gera a
 * fixture `_fixtures/gabarito-6h.ts`. A primeira parte confere TODO cenário em TODA coluna (hoje, 2026…2033);
 * as demais fixam, com nome, o que a emenda decidiu: os avisos que o hub casa pelo começo da frase, a memória,
 * a recusa, o mapeamento das colunas novas, o hash, a base do tributo (CALC-10) e as linhas da espinha.
 * As provas `test.failing` da revisão (que afirmavam o número da lei e falhavam na 6g) estão no bloco
 * "provas da revisão": agora passam.
 */
import { criarDbTeste, publicarSet, type DbTeste } from '../helpers/db'
import { Money, Rate } from '@/lib/fiscal/motor/money'
import {
  CHAVE_CBS, CHAVE_IBS_ESTADUAL, CHAVE_IBS_MUNICIPAL, CODE_ALIQUOTAS_NOMINAIS,
} from '@/lib/fiscal/motor/aliquotas-nominais'
import { calcularColunas, ENGINE_VERSION_PRECO_OPERACAO } from '@/lib/fiscal/motor/preco-operacao/colunas'
import { custoLiquidoHoje, custoLiquidoReforma } from '@/lib/fiscal/motor/preco-operacao/custo-liquido'
import { pesosDeRateio } from '@/lib/fiscal/motor/preco-operacao/mistas'
import { resolverBases, type EspecTributo } from '@/lib/fiscal/motor/preco-engine'
import { ehColunaErro, type ColunaResultado, type Componente, type ResultadoColunas } from '@/lib/fiscal/motor/preco-operacao/tipos'
import {
  colunasParaDTO, criarDepsPrecificacao, inputHashDoCaso, mapearCasoParaMotor, mapearComponentes, mapearParcelas,
  type AliqIbsCbsFn,
} from '@/app/(app)/precificacao/_lib/precificacao-run'
import { montarLinhasResultado } from '@/app/(app)/precificacao/_lib/resultado-linhas'
import { fmtBRL } from '@/app/(app)/precificacao/_lib/format'
import type { CasoRow, ColunaDTO, ComponenteRow, ParcelaRow } from '@/app/(app)/precificacao/_lib/types'
import { CASOS_6H, ESPERADO_6H, PREMISSA_6H, type ColunaEsperada6h } from './_fixtures/gabarito-6h'

const m = (s: string) => Money.fromDecimalString(s)
const r = (s: string) => Rate.fromFractionString(s)

// ── banco de teste: catálogo real (seeds) + as alíquotas nominais de 2029-2033 da premissa ─────────────
// Os seeds só publicam as nominais de 2027-2028 (2029+ aguardam a lei, §17.4); a premissa do teste cobre a
// transição inteira para conferir a régua do ICMS-ST e do ICMS que resta. As nominais não mudam o número (a
// Calculadora falsa devolve a premissa): elas só destravam o ano.
const NOMINAIS_2029_2033: Record<number, { cbs: string; ibs: string }> = {
  2029: { cbs: '8.8', ibs: '1.87' }, 2030: { cbs: '8.8', ibs: '3.74' }, 2031: { cbs: '8.8', ibs: '5.61' },
  2032: { cbs: '8.8', ibs: '7.48' }, 2033: { cbs: '8.8', ibs: '18.7' },
}
let db: DbTeste
beforeAll(async () => {
  db = await criarDbTeste()
  for (const [ano, p] of Object.entries(NOMINAIS_2029_2033)) {
    await publicarSet(db, {
      code: CODE_ALIQUOTAS_NOMINAIS, version: 50 + Number(ano) - 2029, validFrom: `${ano}-01-01`, validTo: `${ano}-12-31`,
      linhas: [
        { key: CHAVE_CBS, value_json: { aliquotaPct: p.cbs, natureza: 'cenario', fonte: 'premissa do teste 6h' } },
        { key: CHAVE_IBS_ESTADUAL, value_json: { aliquotaPct: p.ibs, natureza: 'cenario', fonte: 'premissa do teste 6h' } },
        { key: CHAVE_IBS_MUNICIPAL, value_json: { aliquotaPct: '0', natureza: 'cenario', fonte: 'premissa do teste 6h' } },
      ],
    })
  }
}, 120000)
afterAll(async () => {
  await db?.fechar()
})

/** A Calculadora falsa: IBS e CBS da premissa, separados, como a oficial devolve. */
const calculadora: AliqIbsCbsFn = async (ano) => {
  const p = PREMISSA_6H[String(ano)]
  if (!p) throw new Error(`premissa sem ${ano}`)
  const ibs = r(p.ibs)
  const cbs = r(p.cbs)
  return { ibs, cbs, total: Rate.fromScaled(ibs.scaled + cbs.scaled) }
}

// ── linhas do banco a partir das do gabarito (o que faltar recebe o padrão das colunas) ────────────────
const AGORA = '2026-12-09T00:00:00Z'

function casoRow(c: Record<string, unknown>, parcelas: Array<Record<string, unknown>> = []): CasoRow {
  return {
    id: '00000000-0000-4000-8000-0000000006a1', empresa_id: '00000000-0000-4000-8000-0000000006e1',
    regime_vendedor: 'PRESUMIDO', simples_anexo: null, simples_rbt12: null, simples_modo_reforma: null,
    nome: 'Caso 6h', descricao: null, unidade: 'un', naturezas: ['revenda'], ncm: null, nbs: null,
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
    id: `00000000-0000-4000-8000-00000000c${String(i).padStart(3, '0')}`, caso_id: '00000000-0000-4000-8000-0000000006a1',
    ordem: i, descricao: `linha ${i}`, tipo: 'mercadoria_revenda',
    origem: 'manual', operacao_fiscal_id: null, fornecedor_regime: 'REGULAR', regime_item: 'normal',
    quantidade: null, valor_bruto: '0', aliquota_rate: null, tributos_json: {}, com_ibscbs: false, origem_ref_json: {},
    creditavel_hoje_override: null, creditavel_reforma_override: null, override_by: null, override_at: null,
    observacao: null, created_at: AGORA, updated_at: AGORA,
    ...(l as unknown as Partial<ComponenteRow>),
    natureza_destino: (l.natureza_destino as ComponenteRow['natureza_destino'] | null | undefined) ?? [],
  }
}

function parcelaRow(p: Record<string, unknown>, i: number): ParcelaRow {
  return {
    id: `00000000-0000-4000-8000-00000000p${String(i).padStart(3, '0')}`, caso_id: '00000000-0000-4000-8000-0000000006a1',
    ordem: i, natureza: 'revenda', descricao: `item ${i}`, preco_hoje: null, lucro_alvo: null,
    icms_saida_rate: null, iss_saida_rate: null, ipi_saida_rate: null, is_rate: null, simples_anexo: null,
    lc116_subitem: null, origem: 'manual', origem_ref_json: {}, observacao: null, created_at: AGORA, updated_at: AGORA,
    ...(p as unknown as Partial<ParcelaRow>),
  }
}

interface Calculado {
  caso: CasoRow
  componentes: ComponenteRow[]
  res: ResultadoColunas
  dto: ReturnType<typeof colunasParaDTO>
}

async function calcularLinhas(caso: CasoRow, componentes: ComponenteRow[]): Promise<Calculado> {
  const casoMotor = mapearCasoParaMotor(caso)
  const prov = await criarDepsPrecificacao(db, calculadora).carregarProvedores(casoMotor, caso)
  const res = await calcularColunas(casoMotor, mapearComponentes(componentes), prov)
  return { caso, componentes, res, dto: colunasParaDTO(res) }
}

const memo = new Map<string, Promise<Calculado>>()
/** Um cenário do gabarito pelo caminho do banco (memorizado: os testes nomeados relêem os mesmos). */
function cenario(nome: string): Promise<Calculado> {
  let p = memo.get(nome)
  if (!p) {
    const c = CASOS_6H[nome]
    if (!c) throw new Error(`cenário ${nome} não existe na fixture`)
    p = calcularLinhas(casoRow(c.caso, c.parcelas ?? []), c.componentes.map(componenteRow))
    memo.set(nome, p)
  }
  return p
}

function colunaDTO(dto: Calculado['dto'], chave: string): ColunaDTO {
  if (chave === 'hoje') return dto.hoje
  const c = dto.anos.find((a) => String(a.ano) === chave)
  if (!c) throw new Error(`coluna ${chave} ausente`)
  return c
}

function colunaMotor(res: ResultadoColunas, ano: number): ColunaResultado {
  const c = res.anos.find((a) => a.ano === ano)
  if (!c || ehColunaErro(c)) throw new Error(`coluna ${ano} ausente ou em erro`)
  return c
}

const semZeros = (o: Record<string, string>): Record<string, string> =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => Number(v) !== 0))

/** A coluna do DTO no formato do gabarito (créditos e tributos por código, sem os zeros). */
function noFormatoDoGabarito(c: ColunaDTO, esp: ColunaEsperada6h): Record<string, unknown> {
  if (c.erro || !c.custo || !c.preco || !c.comprador) return { erro: c.motivo ?? 'coluna sem número' }
  return {
    custoBruto: c.custo.custoBruto,
    custoLiquido: c.custo.custoLiquido,
    creditos: semZeros(c.custo.creditosPorTributo),
    precoEconomico: c.preco.precoEconomico,
    noPreco: semZeros(Object.fromEntries(c.preco.tributosNoPreco.map((t) => [t.codigo, t.valor]))),
    porFora: semZeros(Object.fromEntries(c.preco.tributosPorFora.map((t) => [t.codigo, t.valor]))),
    totalNota: c.preco.totalNota,
    lucro: c.preco.lucroUnitario,
    compradorCredito: c.comprador.creditoComprador,
    compradorCusto: c.comprador.custoCompradorLiquido,
    ...(esp.stBase ? { stBase: c.preco.tributosPorFora.find((t) => t.codigo === 'ICMSST')?.base } : {}),
  }
}

function esperadoNormalizado(esp: ColunaEsperada6h): Record<string, unknown> {
  return { ...esp, creditos: semZeros(esp.creditos), noPreco: semZeros(esp.noPreco), porFora: semZeros(esp.porFora) }
}

const avisosDe = async (nome: string) => (await cenario(nome)).res.avisos

// ══════════════════════════════════════════════════════════════════════════════════════════════════════
describe('gabarito independente: todo cenário, toda coluna, da linha do banco ao resultado', () => {
  for (const nome of Object.keys(CASOS_6H)) {
    const esperado = ESPERADO_6H[nome]
    if (esperado.erro) {
      it(`${nome}: recusa com ${esperado.erro}`, async () => {
        await expect(cenario(nome)).rejects.toMatchObject({ code: esperado.erro })
      })
      continue
    }
    it(nome, async () => {
      const { dto } = await cenario(nome)
      for (const [chave, esp] of Object.entries(esperado.colunas ?? {})) {
        if (!esp) continue
        expect({ coluna: chave, ...noFormatoDoGabarito(colunaDTO(dto, chave), esp) })
          .toEqual({ coluna: chave, ...esperadoNormalizado(esp) })
      }
      for (const [i, colunasDoItem] of (esperado.porParcela ?? []).entries()) {
        for (const [chave, esp] of Object.entries(colunasDoItem)) {
          if (!esp) continue
          const doItem = colunaDTO(dto, chave).porParcela?.[i]?.coluna
          if (!doItem) throw new Error(`${nome}: item ${i} sem a coluna ${chave}`)
          expect({ item: i, coluna: chave, ...noFormatoDoGabarito(doItem, esp) })
            .toEqual({ item: i, coluna: chave, ...esperadoNormalizado(esp) })
        }
      }
    })
  }

  it('versão do motor', () => {
    // 6i: esta suíte segue provando as regras da 6h sob o motor atual; os dois cenários do Simples por dentro foram
    // regerados com o crédito pelo DAS (emenda 6i)
    expect(ENGINE_VERSION_PRECO_OPERACAO).toBe('preco-operacao-6i')
  })

  it('invariantes em todos os cenários: total = preço + Σ por fora (D-6h-4) e 2026 ≡ hoje (agora também no comprador do Simples)', async () => {
    for (const nome of Object.keys(CASOS_6H)) {
      if (ESPERADO_6H[nome].erro) continue
      const { dto } = await cenario(nome)
      for (const c of [dto.hoje, ...dto.anos]) {
        if (c.erro || !c.preco) continue
        const porFora = c.preco.tributosPorFora.reduce((s, t) => s.add(m(t.valor)), Money.zero())
        expect({ nome, ano: c.ano ?? 'hoje', total: c.preco.totalNota })
          .toEqual({ nome, ano: c.ano ?? 'hoje', total: m(c.preco.precoEconomico).add(porFora).toDecimalString() })
      }
      const hoje = dto.hoje
      const de2026 = colunaDTO(dto, '2026')
      const resumo = (c: ColunaDTO) => [c.custo?.custoLiquido, c.preco?.precoEconomico, c.preco?.totalNota,
        c.comprador?.creditoComprador, c.comprador?.custoCompradorLiquido]
      expect({ nome, de2026: resumo(de2026) }).toEqual({ nome, de2026: resumo(hoje) })
    }
  })
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════════
describe('provas da revisão adversarial (eram test.failing na 6g e agora passam)', () => {
  it('CALC-1: comprador regular de vendedor do Simples — 2026 = hoje (3,08) e 2027 credita o ICMS do DAS (13,99; custo 119,37)', async () => {
    const { res } = await cenario('calc1-por-fora')
    expect(res.hoje.comprador.creditoComprador.toDecimalString()).toBe('3.08')
    expect(colunaMotor(res, 2026).comprador.creditoComprador.toDecimalString()).toBe('3.08')
    expect(colunaMotor(res, 2027).comprador.creditoComprador.toDecimalString()).toBe('13.99')
    expect(colunaMotor(res, 2027).comprador.custoCompradorLiquido.toDecimalString()).toBe('119.37')
    // a régua do ICMS (ADCT 128): em 2033 o ICMS acabou e o DAS não tem mais o que dar ao comprador
    expect(colunaMotor(res, 2033).comprador.memoria.some((p) => p.rotulo === 'Crédito ICMS (DAS)')).toBe(false)
    expect(colunaMotor(res, 2030).comprador.memoria.find((p) => p.rotulo === 'Fração vigente do ICMS no ano')?.valor).toBe('0.8')
  })

  // 6i: com a fração digitada de 10% eram 4,23 (3,00 de ICMS + 1,23); agora o IBS/CBS é o que está no DAS: 1,39
  it('CALC-1 por dentro: 2027 credita 4,39 (ICMS do DAS 3,00 + IBS/CBS do DAS 1,39) e o custo do comprador é 128,61', async () => {
    const { res } = await cenario('calc1-por-dentro')
    expect(colunaMotor(res, 2027).comprador.creditoComprador.toDecimalString()).toBe('4.39')
    expect(colunaMotor(res, 2027).comprador.custoCompradorLiquido.toDecimalString()).toBe('128.61')
  })

  it('CALC-2: com o regime da venda informado, o insumo isento não zera o ICMS do industrial (405,10; preço 2.250,58)', async () => {
    const { res } = await cenario('calc2-isento-normal')
    expect(res.hoje.preco.tributosNoPreco.find((t) => t.codigo === 'ICMS')?.valor.toDecimalString()).toBe('405.10')
    expect(res.hoje.preco.precoEconomico.toDecimalString()).toBe('2250.58')
    // sem o campo, o legado da 6g (o prevalente das compras) segue igual — é o que o hub nunca mais manda
    const legado = await cenario('calc2-isento-legado')
    expect(legado.res.hoje.preco.precoEconomico.toDecimalString()).toBe('1739.36')
  })

  it('CALC-2: o insumo monofásico não zera o PIS/COFINS do industrial do Real (145,42; preço 1.917,19)', async () => {
    const { res } = await cenario('calc2-mono-normal')
    expect(res.hoje.preco.tributosNoPreco.find((t) => t.codigo === 'PISCOFINS')?.valor.toDecimalString()).toBe('145.42')
    expect(res.hoje.preco.precoEconomico.toDecimalString()).toBe('1917.19')
  })

  it('CALC-3: venda B2C do industrial — ICMS sobre (P + IPI): preço 143,17, ICMS 28,35, nota 157,49', async () => {
    const { res, dto } = await cenario('calc3-b2c')
    expect(res.hoje.preco.precoEconomico.toDecimalString()).toBe('143.17')
    expect(res.hoje.preco.tributosNoPreco.find((t) => t.codigo === 'ICMS')?.valor.toDecimalString()).toBe('28.35')
    expect(res.hoje.preco.totalNota.toDecimalString()).toBe('157.49')
    // a base do ICMS viaja no DTO (CALC-10) e a memória cita o fundamento: 143,17 + IPI 14,32
    expect(dto.hoje.preco?.tributosNoPreco.find((t) => t.codigo === 'ICMS')?.base).toBe('157.49')
    expect(res.hoje.preco.memoria.map((p) => p.rotulo).join(' | ')).toContain('Base de ICMS (preço econômico + IPI — com o IPI: venda a consumidor final, CF art. 155, § 2º, XI)')
  })

  it('CALC-4: o "Sim" força só o que o regime permite — Presumido 82,00 (só o ICMS); Simples 100,00 (nada)', async () => {
    expect((await cenario('calc4-presumido-sim')).res.hoje.custo.custoLiquido.toDecimalString()).toBe('82.00')
    const simples = await cenario('calc4-simples-sim')
    expect(simples.res.hoje.custo.custoLiquido.toDecimalString()).toBe('100.00')
    expect(simples.res.hoje.custo.componentes[0].memoria.join(' | ')).toContain('o regime não permite')
  })

  it('CALC-5: a energia (despesa direta) do Real credita com a decisão humana — PIS 0,68 e COFINS 3,12 sobre 41,00', async () => {
    const { res } = await cenario('calc5-energia-sim')
    const energia = res.hoje.custo.componentes[1]
    expect(energia.creditos.map((k) => [k.tributo, k.valor.toDecimalString()])).toEqual([
      ['ICMS', '9.00'], ['PIS', '0.68'], ['COFINS', '3.12'],
    ])
    // com as frações da categoria (ICMS 0, PIS/COFINS 1): só o PIS/COFINS
    const soPc = await cenario('calc5-energia-so-pc')
    expect(soPc.res.hoje.custo.componentes[1].creditos.map((k) => k.tributo)).toEqual(['PIS', 'COFINS'])
    // na reforma a mesma energia (com IBS/CBS) credita o IBS/CBS e o ICMS que resta, como hoje
    expect(colunaMotor(res, 2027).custo.creditosPorTributo.IBSCBS.toDecimalString()).toBe('10.13')
  })

  it('CALC-6: item sem custo direto em margem-alvo não derruba o caso — custos comuns em partes iguais, com aviso', async () => {
    const { res } = await cenario('calc6-margem')
    expect(res.porParcela?.map((p) => p.colunas.hoje.custo.custoBruto.toDecimalString())).toEqual(['1150.00', '150.00'])
    expect(res.avisos).toContain(
      'rateio dos custos comuns: partes iguais entre os itens — item 1 (servico) Instalacao sem custo direto, e o custo direto não serve de proxy da receita (não há preço por item)',
    )
    const lucro = await cenario('calc6-lucro')
    expect(lucro.res.porParcela?.map((p) => p.colunas.hoje.custo.custoBruto.toDecimalString())).toEqual(['1250.00', '250.00'])
  })

  it('CALC-7: total da nota = preço + IBS + CBS já arredondados (117,34 + 0,10 + 8,77 = 126,21)', async () => {
    const c = colunaMotor((await cenario('calc7-real')).res, 2027)
    expect(c.preco.precoEconomico.toDecimalString()).toBe('117.34')
    expect(c.preco.totalNota.toDecimalString()).toBe('126.21')
    expect(c.comprador.custoCompradorLiquido.toDecimalString()).toBe('96.22') // = o preço sem o ICMS, ao centavo
  })

  it('CALC-8: o crédito de PIS/COFINS do comprador leva o IPI que ele não recupera (286,12)', async () => {
    const { res } = await cenario('calc8-ipi')
    expect(res.hoje.comprador.creditoComprador.toDecimalString()).toBe('286.12')
    expect(res.hoje.comprador.memoria.map((p) => p.rotulo)).toContain('Base do crédito PIS/COFINS (preço econômico − ICMS destacado + IPI não recuperado)')
  })

  it('COMP-1: a linha "sem crédito" da planilha com as frações da categoria (0) não credita PIS/COFINS no Real (1.244,15)', async () => {
    expect((await cenario('comp1-auto')).res.hoje.custo.custoLiquido.toDecimalString()).toBe('1197.90') // sem a categoria: a 6g
    expect((await cenario('comp1-categoria')).res.hoje.custo.custoLiquido.toDecimalString()).toBe('1244.15')
  })

  it('COMP-2: a despesa da planilha (mercadoria normal) não derruba o ST quando o regime da venda é informado', async () => {
    const { res } = await cenario('revenda-st-planilha')
    expect(res.hoje.preco.tributosNoPreco.find((t) => t.codigo === 'ICMS')?.valor.toDecimalString()).toBe('0.00')
    const legado = await cenario('revenda-st-planilha-legado')
    expect(legado.res.hoje.preco.tributosNoPreco.find((t) => t.codigo === 'ICMS')?.valor.toDecimalString()).toBe('762.62')
  })

  it('COMP-3/COMP-4/COMP-5 (lado do motor): CST 60 como ST; PIS/COFINS zero informado sem crédito; crédito do CSOSN 101', async () => {
    const st = await cenario('comp3-cst60')
    expect(st.res.hoje.preco.tributosNoPreco.find((t) => t.codigo === 'ICMS')?.valor.toDecimalString()).toBe('0.00')
    expect((await cenario('comp4-zero')).res.hoje.custo.custoLiquido.toDecimalString()).toBe('880.00')
    expect((await cenario('comp4-branco')).res.hoje.custo.custoLiquido.toDecimalString()).toBe('798.60')
    expect((await cenario('comp5-csosn101')).res.hoje.custo.creditosPorTributo.ICMS.toDecimalString()).toBe('20.48')
  })
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════════
describe('D-6h-1 — o regime da VENDA: avisos, memória e recusa', () => {
  it('fabricante substituto: ICMS-ST por fora com a base da NF-e e a memória da conta; o comprador não credita ICMS', async () => {
    const { res, dto } = await cenario('fab-st-substituto')
    const st = res.hoje.preco.tributosPorFora.find((t) => t.codigo === 'ICMSST')
    expect(st?.valor.toDecimalString()).toBe('213.52')
    expect(st?.recuperabilidade).toBe('NAO_RECUPERAVEL')
    expect(st?.ruleVersion).toBe('icms-st@lc87-art8')
    expect(res.hoje.preco.memoria).toContainEqual({ rotulo: 'Base do ICMS-ST ((preço econômico + IPI) × (1 + MVA 0.4) — LC 87 art. 8º, II)', valor: '2091.75' })
    expect(res.hoje.preco.memoria).toContainEqual({ rotulo: 'ICMS-ST = base × interna 0.18 − ICMS próprio 162.99 (por fora, não credita)', valor: '213.52' })
    expect(res.avisos).toContain('ICMS-ST retido pelo substituto: por fora (LC 87 art. 8º) — entra no total da nota e no custo do comprador, não credita e fica fora da base do PIS/COFINS e do IBS/CBS')
    expect(res.hoje.comprador.memoria.map((p) => p.valor).join(' ')).toContain('venda do fabricante substituto')
    // a régua do ICMS (ADCT 128): inteiro até 2028, × 0,8 em 2030 (a interna que se mostra também), nada em 2033
    expect(colunaMotor(res, 2028).regras.find((x) => x.codigo === 'ICMSST')?.aliquota).toBe('0.18')
    expect(colunaMotor(res, 2030).regras.find((x) => x.codigo === 'ICMSST')?.aliquota).toBe('0.144')
    expect(colunaMotor(res, 2033).preco.tributosPorFora.some((t) => t.codigo === 'ICMSST')).toBe(false)
    // o ST não entra na base do PIS/COFINS nem na do IBS/CBS (não está no preço econômico)
    expect(dto.hoje.preco?.tributosNoPreco.find((t) => t.codigo === 'PISCOFINS')?.base).toBe('1195.29') // 1.358,28 − ICMS 162,99
    expect(colunaDTO(dto, '2027').preco?.tributosPorFora.find((t) => t.codigo === 'CBS')?.base).toBe('1019.12') // 1.158,09 − 138,97
  })

  it('substituto sem MVA, a consumidor final e com o ICMS próprio cobrindo a cadeia: sem ST, cada um com o seu aviso', async () => {
    expect(await avisosDe('fab-st-sem-mva')).toContain('ICMS-ST do substituto não calculado: informe a MVA e a alíquota interna do destino')
    expect(await avisosDe('fab-st-b2c')).toContain('venda a consumidor final: sem operação subsequente, não há ICMS-ST a reter (LC 87 art. 8º, II) — só o ICMS próprio')
    expect(await avisosDe('fab-st-piso')).toContain('ICMS-ST do substituto: o ICMS próprio cobre o imposto da cadeia — ICMS-ST 0 (piso)')
    for (const nome of ['fab-st-sem-mva', 'fab-st-b2c', 'fab-st-piso']) {
      expect((await cenario(nome)).res.hoje.preco.tributosPorFora.some((t) => t.codigo === 'ICMSST')).toBe(false)
    }
  })

  it('fabricante monofásico: alíquotas concentradas sem o ICMS na base (Tema 69); sem elas, recusa MONOFASICO_SEM_ALIQUOTA', async () => {
    const { res, dto } = await cenario('fab-mono-real')
    expect(res.hoje.regras.find((x) => x.codigo === 'PISCOFINS')?.aliquota).toBe('0.131')
    expect(dto.hoje.preco?.tributosNoPreco.find((t) => t.codigo === 'PISCOFINS')?.base).toBe('1190.45') // 1.451,77 − 261,32
    expect(res.avisos).toContain('fabricante monofásico: PIS/COFINS da venda pelas alíquotas concentradas informadas (Lei 10.147/2000 e afins), sem o ICMS na base (STF Tema 69)')
    await expect(cenario('fab-mono-sem-aliquota')).rejects.toMatchObject({ name: 'ColunasInvalidas', code: 'MONOFASICO_SEM_ALIQUOTA' })
  })

  it('venda isenta do industrial: ICMS 0 e estorno de todo crédito de ICMS (LC 87 art. 21 I), também sob o "Sim" e no ICMS que resta', async () => {
    const { res } = await cenario('fab-isento')
    expect(res.avisos).toContain('venda isenta de ICMS: o crédito de ICMS das compras é estornado (LC 87 art. 21, I)')
    for (const linha of res.hoje.custo.componentes) {
      expect(linha.creditos.some((k) => k.tributo === 'ICMS')).toBe(false)
      expect(linha.memoria.join(' | ')).toContain('estorno')
    }
    expect(colunaMotor(res, 2030).custo.creditosPorTributo.ICMS.toDecimalString()).toBe('0.00')
  })

  it('revenda isenta: ICMS 0 SEM estorno (a emenda só estorna na fabricação) — o ICMS da compra segue creditado', async () => {
    const { res } = await cenario('revenda-isento')
    expect(res.hoje.custo.creditosPorTributo.ICMS.toDecimalString()).toBe('18.00')
    expect(res.avisos.some((a) => a.includes('estornado'))).toBe(false)
  })

  it('fabricação: só a compra ST/monofásica avisa que o regime do item vale só para a compra (o isento não)', async () => {
    const AVISO = 'regime do item comprado (ST ou monofásico) só vale para a compra — a venda segue o regime da venda do caso'
    expect(await avisosDe('calc2-mono-normal')).toContain(AVISO)
    expect(await avisosDe('calc2-isento-normal')).not.toContain(AVISO)
  })

  it('serviço: o regime da venda só pode ser normal — "st" é tratado como normal, com aviso, e o número não muda', async () => {
    const comSt = await cenario('servico-regime-st')
    expect(comSt.res.avisos).toContain('serviço: o regime da venda só pode ser normal (receita de prestação não é ST nem monofásica) — o informado foi tratado como normal')
    const c = CASOS_6H['servico-regime-st']
    const normal = await calcularLinhas(casoRow({ ...c.caso, regime_da_saida: 'normal' }), c.componentes.map(componenteRow))
    expect(comSt.dto.hoje.preco).toEqual(normal.dto.hoje.preco)
    expect(colunaDTO(comSt.dto, '2030').preco).toEqual(colunaDTO(normal.dto, '2030').preco)
  })
})

describe('Tema 1.125 pelo regime da VENDA (o hub sempre o manda): os avisos que o hub casa pelo começo da frase', () => {
  const PREFIXO = 'ICMS-ST: a opção de tirá-lo da base do PIS/COFINS (STJ, Tema 1.125) está ligada, mas não muda nada neste caso'

  it('regime da venda normal com compras ST e a opção ligada: a opção não vale — e o aviso diz que é pelo regime da venda', async () => {
    expect(await avisosDe('tema1125-regime-normal')).toContain(`${PREFIXO} — ela vale só na revenda com o regime da venda ST, no Presumido ou no Real`)
  })

  it('regime da venda ST sem o ICMS-ST informado nas compras: o aviso diz que falta o valor', async () => {
    expect(await avisosDe('tema1125-st-sem-valor')).toContain(`${PREFIXO} — nenhuma compra de mercadoria em ST traz o ICMS-ST informado`)
  })

  it('regime da venda ST com o ICMS-ST informado: ligada tira o ST da base; desligada, o aviso de que a opção existe', async () => {
    const ligada = await cenario('revenda-st-planilha')
    expect(ligada.res.avisos.some((a) => a.startsWith('ICMS-ST:'))).toBe(false)
    expect(ligada.dto.hoje.preco?.tributosNoPreco.find((t) => t.codigo === 'PISCOFINS')?.base).toBe('3117.22') // 3.267,22 − 150
    expect(await avisosDe('tema1125-st-opcao-desligada')).toContain('ICMS-ST: a base do PIS/COFINS da venda inclui o ICMS-ST da compra — o STJ (Tema 1.125) permite tirá-lo; é uma opção do caso')
  })

  it('sem o regime da venda (legado), a frase da 6g byte a byte', async () => {
    const c = CASOS_6H['tema1125-regime-normal']
    const semRegime: Record<string, unknown> = { ...c.caso }
    delete semRegime.regime_da_saida
    // compra normal: o prevalente das compras não é ST, e a opção ligada não tem efeito — o porquê é o da 6g
    const legado = await calcularLinhas(casoRow(semRegime), [componenteRow({ ...c.componentes[0], regime_item: 'normal' }, 0)])
    expect(legado.res.avisos).toContain(`${PREFIXO} — vale para Presumido ou Real que revende mercadoria em ST com o ICMS-ST informado na compra`)
  })
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════════
describe('D-6h-2/D-6h-3 — crédito por tributo: memória e o que nunca credita', () => {
  it('as frações da categoria: ICMS 40%, PIS/COFINS 50% pela base (uma divisão), IBS/CBS 60% do pago', async () => {
    const { res } = await cenario('fracoes-real')
    expect(res.hoje.custo.componentes[0].memoria.join(' | ')).toContain('decisão humana (categoria): credita 40% do ICMS destacado (D-6h-2)')
    expect(res.hoje.custo.componentes[0].memoria.join(' | ')).toContain('PIS 0.0165 × 50% (decisão humana)')
    expect(colunaMotor(res, 2027).custo.componentes[0].memoria.join(' | ')).toContain('crédito IBSCBS 67.00 × 60% = 40.20')
    // o ICMS que resta em 2030 (ADCT 128: 80%) credita pela mesma fração: 144,00 × 40%
    expect(colunaMotor(res, 2030).custo.creditosPorTributo.ICMS.toDecimalString()).toBe('57.60')
  })

  it('o regime que não permite fica na memória: Presumido com PIS/COFINS da categoria; Simples por dentro com o "Sim" da reforma', async () => {
    const presumido = await cenario('presumido-frac-pc')
    expect(presumido.res.hoje.custo.componentes[0].memoria.join(' | ')).toContain('PIS/COFINS 0 — o regime não permite: PRESUMIDO não credita PIS/COFINS, nem por decisão humana (D-6h-3)')
    const dentro = await cenario('simples-dentro-sim-reforma')
    expect(colunaMotor(dentro.res, 2027).custo.componentes[0].memoria.join(' | ')).toContain('o regime não permite, nem por decisão humana (D-6h-3)')
  })

  it('mão de obra nunca credita, com qualquer decisão humana', async () => {
    const { res } = await cenario('mao-de-obra-sim')
    const linha = res.hoje.custo.componentes[1]
    expect(linha.creditos).toEqual([])
    expect(linha.memoria.join(' | ')).toContain('override de crédito ignorado')
    expect(colunaMotor(res, 2027).custo.componentes[1].creditos).toEqual([])
  })

  it('redução da alíquota de IBS/CBS da compra: 60% → o IBS/CBS pago e o crédito saem de base × alíquota × 40%', async () => {
    const { res } = await cenario('reducao-60')
    expect(colunaMotor(res, 2027).custo.componentes[0].memoria.join(' | ')).toContain('(1 − redução 60% da alíquota da compra, LC 214/2025)')
    expect(colunaMotor((await cenario('reducao-zero-aliquota')).res, 2033).custo.creditosPorTributo.IBSCBS.toDecimalString()).toBe('0.00')
  })

  it('a redução não se aplica ao fornecedor do Simples por dentro (não destaca IBS/CBS por fora) — dito na memória', () => {
    const linha: Componente = {
      descricao: 'Compra do Simples por dentro', tipo: 'mercadoria_revenda', valorBruto: m('1000.00'), tributos: {},
      fornecedorRegime: 'SIMPLES_POR_DENTRO', regimeItem: 'normal', comIbsCbs: false, reducaoIbsCbsFrac: r('0.6'),
    }
    const res = custoLiquidoReforma([linha], { regime: 'REAL' }, {
      ano: 2033, aliqIbsCbs: r('0.265'), repasseFornecedorFrac: r('1'), creditoSimplesPorDentroFrac: r('0.1'),
      fracaoIcmsQueSai: r('1'), pisCofinsIpiSaem: true,
    })
    expect(res.componentes[0].memoria.join(' | ')).toContain('redução 60% da alíquota de IBS/CBS da compra não se aplica')
    expect(res.creditosPorTributo.IBSCBS.toDecimalString()).toBe('26.50') // 1.000 × 26,5% × 10%, sem redução
  })

  it('fração fora de 0..1 é recusada (FRACAO_INVALIDA), nunca calculada', () => {
    const linha: Componente = {
      descricao: 'Fração errada', tipo: 'mercadoria_revenda', valorBruto: m('100.00'), tributos: { icms: m('18.00') },
      fornecedorRegime: 'REGULAR', regimeItem: 'normal', comIbsCbs: false, creditoIcmsFrac: r('1.5'),
    }
    expect(() => custoLiquidoHoje([linha], { regime: 'PRESUMIDO' })).toThrow(/FRACAO_INVALIDA/)
  })
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════════
describe('o mapeamento das colunas novas (linha do banco → motor)', () => {
  const base = CASOS_6H['fab-st-substituto']

  it('NULL vira AUSENTE (o comportamento da 6g); preenchido vira Rate/regime; o padrão não é aplicado aqui', () => {
    const vazio = mapearCasoParaMotor(casoRow({ ...base.caso, regime_da_saida: null, mva_st_rate: null, icms_interno_destino_rate: null }))
    expect(vazio.regimeDaSaida).toBeUndefined()
    expect(vazio.mvaSt).toBeUndefined()
    expect(vazio.icmsInternoDestino).toBeUndefined()
    const cheio = mapearCasoParaMotor(casoRow({ ...base.caso, pis_monofasico_rate: '0.0230000000', cofins_monofasico_rate: 0.108 }))
    expect(cheio.regimeDaSaida).toBe('st')
    expect(cheio.mvaSt?.scaled).toBe(r('0.4').scaled)
    expect(cheio.icmsInternoDestino?.scaled).toBe(r('0.18').scaled)
    expect(cheio.pisMonofasico?.scaled).toBe(r('0.023').scaled)
    expect(cheio.cofinsMonofasico?.scaled).toBe(r('0.108').scaled) // numeric pode chegar como number
  })

  it('regime da venda fora do enum falha alto (no caso e no item)', () => {
    expect(() => mapearCasoParaMotor(casoRow({ ...base.caso, regime_da_saida: 'substituido' }))).toThrow(/regime_da_saida "substituido" desconhecido/)
    expect(() => mapearParcelas([parcelaRow({ regime_da_saida: 'x' }, 0)])).toThrow(/item 0 do orçamento: regime_da_saida "x" desconhecido/)
  })

  it('componente: NULL = automático (ausente); 0 é decisão e atravessa como 0', () => {
    const [auto, zero] = mapearComponentes([
      componenteRow({ credito_icms_frac: null, reducao_ibscbs_frac: null }, 0),
      componenteRow({ credito_icms_frac: '0', credito_pis_cofins_frac: '0.5000000000', credito_ibscbs_frac: 1, reducao_ibscbs_frac: '0.6' }, 1),
    ])
    expect(auto.creditoIcmsFrac).toBeUndefined()
    expect(auto.reducaoIbsCbsFrac).toBeUndefined()
    expect(zero.creditoIcmsFrac?.scaled).toBe(BigInt(0))
    expect(zero.creditoPisCofinsFrac?.scaled).toBe(r('0.5').scaled)
    expect(zero.creditoIbsCbsFrac?.scaled).toBe(r('1').scaled)
    expect(zero.reducaoIbsCbsFrac?.scaled).toBe(r('0.6').scaled)
  })

  it('item do orçamento: NULL herda do caso, campo a campo — e o próprio vence', async () => {
    const parcelas = mapearParcelas([parcelaRow({ regime_da_saida: 'st', mva_st_rate: '0.3' }, 0), parcelaRow({}, 1)])
    expect(parcelas[0].regimeDaSaida).toBe('st')
    expect(parcelas[0].mvaSt?.scaled).toBe(r('0.3').scaled)
    expect(parcelas[1].regimeDaSaida).toBeUndefined()
    // no cálculo: o item A herda 'normal' do caso (ICMS cobrado) e o item B, com 'st' próprio, sai sem ICMS
    const { res } = await cenario('misto-regime-item')
    const icms = (i: number) => res.porParcela?.[i].colunas.hoje.preco.tributosNoPreco.find((t) => t.codigo === 'ICMS')?.valor.toDecimalString()
    expect(icms(0)).not.toBe('0.00')
    expect(icms(1)).toBe('0.00')
  })

  it('o hash só ganha cada chave nova quando ela vem preenchida: caso sem elas mantém o hash da 6g', () => {
    const caso = casoRow({ regime_vendedor: 'PRESUMIDO', icms_saida_rate: '0.18' })
    const comps = [componenteRow({ valor_bruto: '100.00', tributos_json: { icms: '18.00' } }, 0)]
    const h = inputHashDoCaso(caso, comps)
    expect(inputHashDoCaso({ ...caso, regime_da_saida: null, mva_st_rate: undefined }, comps)).toBe(h)
    expect(inputHashDoCaso(caso, [{ ...comps[0], credito_icms_frac: null }])).toBe(h)
    expect(inputHashDoCaso({ ...caso, regime_da_saida: 'normal' }, comps)).not.toBe(h) // 'normal' ≠ ausente (legado)
    expect(inputHashDoCaso(caso, [{ ...comps[0], credito_icms_frac: '0' }])).not.toBe(h)
    const comItem = casoRow({ regime_vendedor: 'PRESUMIDO', icms_saida_rate: '0.18' }, [{ natureza: 'revenda', preco_hoje: '100.00' }])
    expect(inputHashDoCaso({ ...comItem, parcelas: comItem.parcelas?.map((p) => ({ ...p, regime_da_saida: 'st' as const })) }, comps))
      .not.toBe(inputHashDoCaso(comItem, comps))
  })
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════════
describe('CALC-10 e a espinha do resultado', () => {
  it('a base viaja no tributo só quando difere do preço econômico (PIS/COFINS sem o ICMS; IBS/CBS sem os velhos)', async () => {
    const { dto } = await cenario('calc7-real')
    const pc = dto.hoje.preco?.tributosNoPreco.find((t) => t.codigo === 'PISCOFINS')
    expect(pc).toEqual({ codigo: 'PISCOFINS', aliquotaPct: '9,25', valor: '10.37', base: '112.14' }) // 136,76 − 24,62
    expect(dto.hoje.preco?.tributosNoPreco.find((t) => t.codigo === 'ICMS')).toEqual({ codigo: 'ICMS', aliquotaPct: '18,00', valor: '24.62' })
    expect(colunaDTO(dto, '2027').preco?.tributosPorFora.find((t) => t.codigo === 'CBS')?.base).toBe('96.22') // 117,34 − 21,12
    expect(colunaDTO(dto, '2033').preco?.tributosPorFora.find((t) => t.codigo === 'CBS')?.base).toBeUndefined() // 2033: o preço
  })

  it('a espinha mostra a base ao lado da alíquota, e o ICMS-ST retido com rótulo próprio e "menos o ICMS próprio"', async () => {
    const real = await cenario('calc7-real')
    const linhas = montarLinhasResultado([real.dto.hoje, ...real.dto.anos])
    const pc = linhas.find((l) => l.key === 'preco-PISCOFINS')
    expect(pc?.celula(real.dto.hoje).sufixo).toBe(`(9,25% de ${fmtBRL('112.14')})`)
    expect(linhas.find((l) => l.key === 'preco-ICMS')?.celula(real.dto.hoje).sufixo).toBe('(18,00%)')

    const st = await cenario('fab-st-substituto')
    const linhasSt = montarLinhasResultado([st.dto.hoje, ...st.dto.anos])
    const linhaSt = linhasSt.find((l) => l.key === 'fora-ICMSST')
    expect(linhaSt?.rotulo).toBe('+ ICMS-ST retido (por fora)')
    expect(linhaSt?.celula(st.dto.hoje)).toEqual({ valor: fmtBRL('213.52'), sufixo: `(18,00% de ${fmtBRL('2091.75')}, menos o ICMS próprio)` })
    expect(linhaSt?.celula(colunaDTO(st.dto, '2033'))).toEqual({ valor: '—' }) // em 2033 o ICMS-ST acabou
    // nada fora do cp1252 (E2): a espinha vai igual para a tela, o PDF e a planilha
    for (const l of linhasSt) {
      for (const c of [st.dto.hoje, ...st.dto.anos]) {
        expect(`${l.rotulo} ${l.celula(c).sufixo ?? ''}`).not.toMatch(/[−→Δ]/)
      }
    }
  })

  it('snapshot gravado antes da 6h (sem base) segue com a célula de sempre', () => {
    const antigo = { lado: 'hoje', preco: { tributosNoPreco: [{ codigo: 'PISCOFINS', aliquotaPct: '9,25', valor: '10.37' }], tributosPorFora: [] } } as unknown as ColunaDTO
    const linha = montarLinhasResultado([antigo]).find((l) => l.key === 'preco-PISCOFINS')
    expect(linha?.celula(antigo).sufixo).toBe('(9,25%)')
  })
})

// ══════════════════════════════════════════════════════════════════════════════════════════════════════
describe('o engine: as duas extensões da 6h (somaNaBase e efetivaExata) e as guardas delas', () => {
  const t = (o: Partial<EspecTributo> & Pick<EspecTributo, 'codigo' | 'aliquota' | 'modo'>): EspecTributo =>
    ({ recuperabilidade: 'NAO_RECUPERAVEL', ruleVersion: 'teste', ...o })

  it('somaNaBase: ICMS 18% sobre (P + IPI 10%) é a efetiva 0,198, exata; só tributo POR FORA entra', () => {
    const { efetivas, somados } = resolverBases([
      t({ codigo: 'ICMS', aliquota: r('0.18'), modo: 'INCLUDED', somaNaBase: ['IPI', 'PISCOFINS'] }),
      t({ codigo: 'IPI', aliquota: r('0.1'), modo: 'OUTSIDE' }),
      t({ codigo: 'PISCOFINS', aliquota: r('0.0365'), modo: 'INCLUDED' }),
    ])
    expect(efetivas[0]).toBe(r('0.198').scaled * BigInt(10) ** BigInt(20))
    expect(somados[0]).toEqual([1]) // o PISCOFINS (no preço) não entra
  })

  it('efetivaExata não combina com base reduzida ou acrescida: INVALID_TAX_BASE', () => {
    expect(() => resolverBases([
      t({ codigo: 'ICMSST', aliquota: r('0.18'), modo: 'OUTSIDE', efetivaExata: BigInt(1), excluiDaBase: ['ICMS'] }),
    ])).toThrow(/INVALID_TAX_BASE/)
  })

  it('o rateio por proxy: item sem custo direto → partes iguais; todos com custo direto → o proxy da 6g', () => {
    const linha = (destino: Componente['naturezaDestino'], valor: string): Componente => ({
      descricao: 'l', tipo: 'insumo', valorBruto: m(valor), tributos: {}, fornecedorRegime: 'REGULAR', regimeItem: 'normal',
      comIbsCbs: false, naturezaDestino: destino,
    })
    const itens = [{ ordem: 1, natureza: 'revenda' as const, descricao: 'A' }, { ordem: 2, natureza: 'servico' as const, descricao: 'B' }]
    expect(pesosDeRateio([linha(['revenda'], '100.00'), linha(undefined, '50.00')], itens).pesos).toEqual([BigInt(1), BigInt(1)])
    expect(pesosDeRateio([linha(['revenda'], '100.00'), linha(['servico'], '300.00')], itens).pesos).toEqual([BigInt(10000), BigInt(30000)])
  })
})
