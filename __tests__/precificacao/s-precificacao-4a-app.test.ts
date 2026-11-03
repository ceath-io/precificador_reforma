/**
 * CAMADA DE APP da Sprint 4 — OPERAÇÕES MISTAS (spec v2 §15, fatia 4a). Molde do 3a-app (análise
 * estática por fs + asserts COMPORTAMENTAIS onde há função pura: zod, payload, row→motor).
 *
 * A tese que estes testes protegem (§15.0): uma operação mista NÃO é um caso "de natureza mista" —
 * são N operações PURAS vendidas na mesma nota. Por isso a 4a não mexe no motor profundo: ela fia as
 * PARCELAS (os itens do orçamento, em R$, dado do negócio) do banco até o motor, entrega um catálogo e
 * um anexo do Simples POR NATUREZA, e a `resolverEixo` continua rejeitando natureza mista — virou a
 * guarda de que a decomposição aconteceu. O comportamento vivo da fiação (fake client) segue em
 * precificacao-run.test.ts; os números da decomposição são do motor, não desta camada.
 */
import fs from 'fs'
import path from 'path'
import {
  inputHashDoCaso, mapearCasoParaMotor, mapearComponentes, mapearParcelas, montarPayloadCaso,
  parcelaRowParaDTO, SELECT_CASO, SELECT_PARCELA,
} from '@/app/(app)/precificacao/_lib/precificacao-run'
import { friendlyRpcError, RPC_ERROR_LABEL } from '@/app/(app)/precificacao/_lib/format'
import { casoInputSchema, parcelaInputSchema } from '@/app/(app)/precificacao/_lib/validation'
import { ENQUADRAMENTO_MISTO_OPCOES } from '@/app/(app)/precificacao/_lib/types'
import type { CasoRow, ComponenteRow, ParcelaRow } from '@/app/(app)/precificacao/_lib/types'

const APP = path.join(__dirname, '../..')
const read = (p: string) => fs.readFileSync(path.join(APP, p), 'utf-8')

// Caso MISTO cru mínimo — o dourado do §15.0 em miniatura: uma máquina (revenda) + a instalação
// (serviço) na mesma nota, cada uma com a sua régua. Percentuais como o humano digita.
const RAW_MISTO = {
  empresa_id: '5b2f0d7e-3a41-4a3b-9c31-2f6a1e2d4c55',
  regime_vendedor: 'PRESUMIDO',
  nome: 'Máquina + instalação',
  naturezas: ['revenda', 'servico'],
  comissao: '5', taxa_financeira: '2', rateio_fixas: '8', margem_alvo: '20',
  icms_saida: '18', iss_saida: '5',
  enquadramento_misto: 'bases_separadas_lc116_ressalva',
  parcelas: [
    { ordem: 0, natureza: 'revenda', descricao: 'Máquina modelo X' },
    { ordem: 1, natureza: 'servico', descricao: 'Instalação', lc116_subitem: '14.01' },
  ],
  componentes: [
    { descricao: 'Máquina (compra)', tipo: 'mercadoria_revenda', valor_bruto: '10000,00', natureza_destino: ['revenda'] },
    { descricao: 'Mão de obra da instalação', tipo: 'mao_de_obra', valor_bruto: '2000,00', natureza_destino: ['servico'] },
    { descricao: 'Frete comum', tipo: 'despesa_direta', valor_bruto: '500,00' },
  ],
}

describe('4a — zod: a MISTA passa, mas só provando a decomposição (§15.0/§15.2)', () => {
  it('aceita {revenda, servico} com um item por natureza + enquadramento', () => {
    const out = casoInputSchema.safeParse(RAW_MISTO)
    expect(out.success).toBe(true)
    if (out.success) {
      expect(out.data.naturezas).toEqual(['revenda', 'servico'])
      expect(out.data.parcelas.map((p) => p.natureza)).toEqual(['revenda', 'servico'])
      expect(out.data.enquadramento_misto).toBe('bases_separadas_lc116_ressalva')
      expect(out.data.parcelas[1].lc116_subitem).toBe('14.01')
    }
  })
  it('natureza marcada SEM item do orçamento é recusada (não há o que decompor)', () => {
    const out = casoInputSchema.safeParse({ ...RAW_MISTO, parcelas: [RAW_MISTO.parcelas[0]] })
    expect(out.success).toBe(false)
    if (!out.success) {
      const issue = out.error.issues.find((i) => i.path[0] === 'parcelas')
      expect(issue).toBeDefined()
      expect(issue!.message).toContain('servico')
    }
  })
  it('serviço + mercadoria SEM enquadramento é recusado — o sistema pergunta, não classifica', () => {
    const out = casoInputSchema.safeParse({ ...RAW_MISTO, enquadramento_misto: null })
    expect(out.success).toBe(false)
    if (!out.success) {
      expect(out.error.issues.some((i) => i.path[0] === 'enquadramento_misto')).toBe(true)
    }
  })
  it('{revenda, fabricacao} NÃO exige enquadramento (só serviço × mercadoria tem duas bases possíveis)', () => {
    const out = casoInputSchema.safeParse({
      ...RAW_MISTO,
      naturezas: ['revenda', 'fabricacao'],
      enquadramento_misto: null,
      parcelas: [
        { ordem: 0, natureza: 'revenda', descricao: 'Revendida' },
        { ordem: 1, natureza: 'fabricacao', descricao: 'Fabricada' },
      ],
      componentes: [{ descricao: 'Insumo', tipo: 'insumo', valor_bruto: '1000,00' }],
    })
    expect(out.success).toBe(true)
  })
  it('os 4 enquadramentos do §15.2 são aceitos — e nada fora deles', () => {
    for (const e of ENQUADRAMENTO_MISTO_OPCOES.map((o) => o.valor)) {
      expect(casoInputSchema.safeParse({ ...RAW_MISTO, enquadramento_misto: e }).success).toBe(true)
    }
    expect(casoInputSchema.safeParse({ ...RAW_MISTO, enquadramento_misto: 'tanto_faz' }).success).toBe(false)
  })
  it('keep_price na MISTA: preço POR ITEM obrigatório; o do caso vira derivado (Σ, na RPC)', () => {
    const semPreco = casoInputSchema.safeParse({ ...RAW_MISTO, objetivo: 'keep_price' })
    expect(semPreco.success).toBe(false)
    if (!semPreco.success) {
      const issue = semPreco.error.issues.find((i) => i.path[1] === 0 && i.path[2] === 'preco_hoje')
      expect(issue).toBeDefined()
      expect(issue!.message).toContain('item do orçamento')
      // o preço do CASO não é cobrado no misto — pedir os dois seria mandar conciliar dois números
      expect(semPreco.error.issues.some((i) => i.path[0] === 'preco_hoje')).toBe(false)
    }
    const comPreco = casoInputSchema.safeParse({
      ...RAW_MISTO,
      objetivo: 'keep_price',
      parcelas: [
        { ...RAW_MISTO.parcelas[0], preco_hoje: '23068,05' },
        { ...RAW_MISTO.parcelas[1], preco_hoje: '3549,25' },
      ],
    })
    expect(comPreco.success).toBe(true)
  })
  it('D4 — UMA natureza com DOIS itens (NCM/ST diferentes) é válida e deriva o preço do caso', () => {
    // O cenário que a §15.3 nomeia. Enquanto a zod decidia por "2+ naturezas", este caso era recusado
    // ou salvo com o preço DIGITADO no caso — e o motor, que decide por ITENS, decompunha pela Σ.
    const out = casoInputSchema.safeParse({
      ...RAW_MISTO,
      naturezas: ['revenda'],
      enquadramento_misto: null,
      objetivo: 'keep_price',
      parcelas: [
        { ordem: 0, natureza: 'revenda', descricao: 'Item 18%', preco_hoje: '9000,00', icms_saida: '18' },
        { ordem: 1, natureza: 'revenda', descricao: 'Cesta básica 7%', preco_hoje: '3000,00', icms_saida: '7' },
      ],
      componentes: [{ descricao: 'Mercadoria', tipo: 'mercadoria_revenda', valor_bruto: '10000,00' }],
    })
    expect(out.success).toBe(true)
    if (out.success) {
      expect(out.data.parcelas.map((p) => p.icms_saida)).toEqual(['18', '7'])
      // o preço do CASO não é cobrado: HAVENDO ITENS ele é derivado (Σ), como na RPC
      expect(out.data.preco_hoje).toBeNull()
    }
  })
  it('D3 — sem lucro-alvo no ITEM o erro aponta o ITEM, nunca o campo do caso (que nem é editável)', () => {
    // O beco sem saída: a tela grava no caso a Σ dos itens; com um item sem lucro a Σ vira null, o
    // refine do CASO disparava primeiro ("Informe o lucro unitário-alvo…") e mandava o usuário preencher
    // um campo que, com itens na tela, não existe. Agora o único issue é o do item que falta.
    const out = casoInputSchema.safeParse({
      ...RAW_MISTO,
      objetivo: 'keep_unit_profit',
      parcelas: [{ ...RAW_MISTO.parcelas[0], lucro_alvo: '4613,61' }, RAW_MISTO.parcelas[1]],
    })
    expect(out.success).toBe(false)
    if (!out.success) {
      const doItem = out.error.issues.find((i) => i.path[1] === 1 && i.path[2] === 'lucro_alvo')
      expect(doItem).toBeDefined()
      expect(doItem!.message).toContain('item do orçamento')
      expect(out.error.issues.some((i) => i.path[0] === 'lucro_alvo' && i.path.length === 1)).toBe(false)
    }
    // com o alvo em TODO item, passa — e o do caso segue ausente (a RPC deriva a Σ, como faz com o preço)
    const completo = casoInputSchema.safeParse({
      ...RAW_MISTO,
      objetivo: 'keep_unit_profit',
      parcelas: [
        { ...RAW_MISTO.parcelas[0], lucro_alvo: '4613,61' },
        { ...RAW_MISTO.parcelas[1], lucro_alvo: '709,86' },
      ],
    })
    expect(completo.success).toBe(true)
    if (completo.success) expect(completo.data.lucro_alvo).toBeNull()
  })
  it('D2 — enquadramento FORA do domínio (sem serviço encontrando mercadoria) é recusado', () => {
    // A zod recusa (o humano vê que a escolha ficou órfã); a RPC anula por baixo e o motor ignora com
    // aviso — cada camada no seu papel, nenhuma delas COLAPSANDO um caso que tem uma base só.
    const duasMercadorias = casoInputSchema.safeParse({
      ...RAW_MISTO,
      naturezas: ['revenda', 'fabricacao'],
      enquadramento_misto: 'icms_total',
      parcelas: [
        { ordem: 0, natureza: 'revenda', descricao: 'Revendida' },
        { ordem: 1, natureza: 'fabricacao', descricao: 'Fabricada' },
      ],
      componentes: [{ descricao: 'Insumo', tipo: 'insumo', valor_bruto: '1000,00' }],
    })
    expect(duasMercadorias.success).toBe(false)
    if (!duasMercadorias.success) {
      expect(duasMercadorias.error.issues.some((i) => i.path[0] === 'enquadramento_misto')).toBe(true)
    }
    // e no caso PURO idem: enquadramento sem itens não governa nada
    expect(casoInputSchema.safeParse({
      ...RAW_MISTO,
      naturezas: ['revenda'],
      parcelas: [],
      enquadramento_misto: 'iss_total',
      componentes: [{ descricao: 'Mercadoria', tipo: 'mercadoria_revenda', valor_bruto: '1000,00' }],
    }).success).toBe(false)
  })
  it('D4/§15.6 — o anexo por item só é exigido quando os itens MISTURAM naturezas', () => {
    const simples = {
      ...RAW_MISTO,
      regime_vendedor: 'SIMPLES', simples_anexo: 'I', simples_rbt12: '480000,00',
      simples_modo_reforma: 'por_dentro',
    }
    // duas mercadorias no Simples: o anexo do CASO é a resposta certa para os dois itens
    expect(casoInputSchema.safeParse({
      ...simples,
      naturezas: ['revenda'],
      enquadramento_misto: null,
      parcelas: [
        { ordem: 0, natureza: 'revenda', descricao: 'Item A' },
        { ordem: 1, natureza: 'revenda', descricao: 'Item B' },
      ],
      componentes: [{ descricao: 'Mercadoria', tipo: 'mercadoria_revenda', valor_bruto: '1000,00' }],
    }).success).toBe(true)
    // mercadoria + serviço: aí herdar o anexo do caso poria a instalação no Anexo I do comércio
    const misturado = casoInputSchema.safeParse(simples)
    expect(misturado.success).toBe(false)
    if (!misturado.success) {
      expect(misturado.error.issues.some((i) => i.path[2] === 'simples_anexo')).toBe(true)
    }
  })
  it('ANTI-REGRESSÃO: no caso PURO o keep_price segue exigindo o preço DO CASO', () => {
    const out = casoInputSchema.safeParse({
      ...RAW_MISTO,
      naturezas: ['revenda'],
      parcelas: [],
      enquadramento_misto: null,
      objetivo: 'keep_price',
      componentes: [{ descricao: 'Mercadoria', tipo: 'mercadoria_revenda', valor_bruto: '1000,00' }],
    })
    expect(out.success).toBe(false)
    if (!out.success) expect(out.error.issues.some((i) => i.path[0] === 'preco_hoje')).toBe(true)
  })
  it('ANTI-REGRESSÃO: no caso PURO o keep_unit_profit segue exigindo o lucro-alvo DO CASO', () => {
    const out = casoInputSchema.safeParse({
      ...RAW_MISTO,
      naturezas: ['revenda'],
      parcelas: [],
      enquadramento_misto: null,
      objetivo: 'keep_unit_profit',
      componentes: [{ descricao: 'Mercadoria', tipo: 'mercadoria_revenda', valor_bruto: '1000,00' }],
    })
    expect(out.success).toBe(false)
    if (!out.success) expect(out.error.issues.some((i) => i.path[0] === 'lucro_alvo')).toBe(true)
  })
  it('item de natureza fora do caso e ordem repetida são recusados', () => {
    const fora = casoInputSchema.safeParse({
      ...RAW_MISTO,
      parcelas: [...RAW_MISTO.parcelas, { ordem: 2, natureza: 'fabricacao', descricao: 'Intruso' }],
    })
    expect(fora.success).toBe(false)
    const repetida = casoInputSchema.safeParse({
      ...RAW_MISTO,
      parcelas: [RAW_MISTO.parcelas[0], { ...RAW_MISTO.parcelas[1], ordem: 0 }],
    })
    expect(repetida.success).toBe(false)
    if (!repetida.success) expect(repetida.error.issues.some((i) => i.path[2] === 'ordem')).toBe(true)
  })
  it('natureza repetida em `naturezas` é barrada (não cria item nenhum)', () => {
    const out = casoInputSchema.safeParse({ ...RAW_MISTO, naturezas: ['revenda', 'revenda'] })
    expect(out.success).toBe(false)
    if (!out.success) expect(out.error.issues.some((i) => i.path[0] === 'naturezas')).toBe(true)
  })
  it('alíquota da parcela em branco → NULL na zod (e o NULL segue NULL: quem herda é o motor)', () => {
    const p = parcelaInputSchema.parse({ ordem: 0, natureza: 'revenda', descricao: 'X' })
    expect(p.icms_saida).toBeNull()
    expect(p.iss_saida).toBeNull()
    expect(p.simples_anexo).toBeNull()
    expect(p.origem).toBe('manual')
    expect(parcelaInputSchema.parse({ ordem: 0, natureza: 'revenda', descricao: 'X', icms_saida: '12' }).icms_saida).toBe('12')
    expect(parcelaInputSchema.safeParse({ ordem: 0, natureza: 'revenda', descricao: '' }).success).toBe(false)
  })
  it('caso PURO sem parcelas segue válido e nasce com [] (caminho 1a/2a/3a intocado)', () => {
    const out = casoInputSchema.safeParse({
      ...RAW_MISTO,
      naturezas: ['revenda'],
      parcelas: undefined,
      enquadramento_misto: undefined,
      componentes: [{ descricao: 'Mercadoria', tipo: 'mercadoria_revenda', valor_bruto: '1000,00' }],
    })
    expect(out.success).toBe(true)
    if (out.success) {
      expect(out.data.parcelas).toEqual([])
      expect(out.data.enquadramento_misto).toBeNull()
    }
  })
})

describe('4a — fiação das parcelas (precificacao-run.ts): os 5 pontos', () => {
  const code = read('app/(app)/precificacao/_lib/precificacao-run.ts')

  it('1) SELECT: o caso lê enquadramento_misto e existe um SELECT_PARCELA com as colunas do item', () => {
    expect(SELECT_CASO).toContain('enquadramento_misto')
    for (const col of [
      'ordem', 'natureza', 'descricao', 'preco_hoje', 'lucro_alvo', 'icms_saida_rate', 'iss_saida_rate',
      'ipi_saida_rate', 'is_rate', 'simples_anexo', 'lc116_subitem', 'origem', 'origem_ref_json',
    ]) {
      expect(SELECT_PARCELA).toContain(col)
    }
    // lidas na ORDEM do orçamento (é a identidade do item: chave (caso_id, ordem))
    expect(code).toMatch(/from precificacao\.precificacao_parcelas where caso_id = \$1 order by ordem/)
  })
  it('2) row→motor: parcelas + enquadramento entram no CasoPrecificacao; lista vazia = AUSENTE', () => {
    const casoRow = { ...CASO_MISTO_ROW }
    const caso = mapearCasoParaMotor(casoRow)
    expect(caso.parcelas).toHaveLength(2)
    expect(caso.parcelas![0].natureza).toBe('revenda')
    expect(caso.enquadramentoMisto).toBe('bases_separadas_lc116_ressalva')
    // caso puro: ausente (é o que faz o motor NÃO decompor e a 1a/2a/3a seguirem byte a byte)
    const puro = mapearCasoParaMotor({ ...CASO_MISTO_ROW, parcelas: [], enquadramento_misto: null })
    expect(puro.parcelas).toBeUndefined()
    expect(puro.enquadramentoMisto).toBeUndefined()
  })
  it('3) natureza_destino chega ao motor (o ponto onde o dado morria desde a 1a)', () => {
    const [direto, comum] = mapearComponentes([
      COMPONENTE_ROW,
      { ...COMPONENTE_ROW, id: 'c2', natureza_destino: [] },
    ])
    expect(direto.naturezaDestino).toEqual(['revenda']) // cardinalidade 1 = apropriação DIRETA
    expect(comum.naturezaDestino).toBeUndefined() // vazia = comum a todas (default seguro, nunca uma só)
    expect(code).toMatch(/naturezaDestino: r\.natureza_destino && r\.natureza_destino\.length > 0 \? r\.natureza_destino : undefined/)
  })
  it('4) input_hash: a REPARTIÇÃO e o ENQUADRAMENTO entram na allowlist campo a campo', () => {
    expect(code).toMatch(/enquadramento_misto: caso\.enquadramento_misto \?\? null/)
    expect(code).toMatch(/registro: 'parcela'/)
    // proveniência e observação ficam FORA (mesma decisão do AC-113: não mudam número nenhum)
    const blocoParcela = code.slice(code.indexOf("registro: 'parcela'"), code.indexOf('canonicalInputHash(['))
    expect(blocoParcela).not.toMatch(/origem_ref_json|observacao/)
  })
  it('5) payload: as parcelas viajam DENTRO do p_caso (a assinatura da RPC não muda)', () => {
    const parsed = casoInputSchema.parse({
      ...RAW_MISTO,
      parcelas: [
        { ordem: 0, natureza: 'revenda', descricao: 'Máquina', icms_saida: '12' },
        { ordem: 1, natureza: 'servico', descricao: 'Instalação', lc116_subitem: '14.01', preco_hoje: '3549,25' },
      ],
    })
    const { p_caso } = montarPayloadCaso(parsed, parsed.componentes)
    const parcelas = p_caso.parcelas as Array<Record<string, unknown>>
    expect(p_caso.enquadramento_misto).toBe('bases_separadas_lc116_ressalva')
    expect(parcelas).toHaveLength(2)
    expect(parcelas[0].ordem).toBe(0)
    expect(parcelas[0].natureza).toBe('revenda')
    expect(parcelas[0].icms_saida_rate).toBe('0.1200000000') // alíquota PRÓPRIA do item
    expect(parcelas[0].iss_saida_rate).toBeNull() // em branco na zod; a RPC coalesce p/ 0
    expect(parcelas[1].preco_hoje).toBe('3549.25')
    expect(parcelas[1].lc116_subitem).toBe('14.01')
    expect(parcelas[1].origem).toBe('manual')
    expect(parcelas[1].origem_ref_json).toEqual({})
  })
  it('caso PURO: payload manda parcelas [] e enquadramento null (desfazer a mistura limpa o caso)', () => {
    const parsed = casoInputSchema.parse({
      ...RAW_MISTO,
      naturezas: ['revenda'],
      parcelas: [],
      enquadramento_misto: null,
      componentes: [{ descricao: 'Mercadoria', tipo: 'mercadoria_revenda', valor_bruto: '1000,00' }],
    })
    const { p_caso } = montarPayloadCaso(parsed, parsed.componentes)
    expect(p_caso.parcelas).toEqual([])
    expect(p_caso.enquadramento_misto).toBeNull()
  })
  it('mapearParcelas — AUSÊNCIA ≠ ZERO: NULL vira campo ausente (herda no motor), 0 vira Rate zero', () => {
    // O bug que este teste tranca: com a coluna NOT NULL DEFAULT 0 e o `?? RATE_ZERO` do motor, um item
    // com o campo em branco era precificado a 0% e o dourado do §15.0 devolvia 19.559,90 no lugar de
    // 26.617,30 (−26%). Agora o NULL chega AUSENTE e quem herda (`parcela.X ?? caso.X`) é o motor, onde
    // a herança está documentada; 0 gravado segue sendo isenção EXPLÍCITA deste item.
    const [emBranco] = mapearParcelas([{ ...PARCELA_ROW, preco_hoje: '3549.25' }])
    expect(emBranco.precoHoje!.toDecimalString()).toBe('3549.25')
    expect(emBranco.icmsSaida).toBeUndefined()
    expect(emBranco.issSaida).toBeUndefined()
    expect(emBranco.ipiSaida).toBeUndefined()
    expect(emBranco.isRate).toBeUndefined()
    expect(emBranco.lucroAlvo).toBeUndefined()
    expect(emBranco.simplesAnexo).toBeUndefined() // anexo NULL = anexo do caso (herança do motor)

    const [explicita] = mapearParcelas([
      { ...PARCELA_ROW, icms_saida_rate: 0.12, iss_saida_rate: 0, lucro_alvo: '4613.61' },
    ])
    expect(explicita.icmsSaida!.scaled).toBe(BigInt(12) * BigInt(10) ** BigInt(8))
    expect(explicita.issSaida!.scaled).toBe(BigInt(0)) // isento NESTE item — a máquina não tem ISS
    expect(explicita.lucroAlvo!.toDecimalString()).toBe('4613.61')
  })
  it('o DTO da parcela preserva o NULL até a tela (branco não volta como 0)', () => {
    const emBranco = parcelaRowParaDTO(PARCELA_ROW)
    expect(emBranco.icms_saida_rate).toBeNull()
    expect(emBranco.iss_saida_rate).toBeNull()
    // ...e o 0 explícito volta como '0' (o campo mostra "0", não vazio)
    expect(parcelaRowParaDTO({ ...PARCELA_ROW, iss_saida_rate: 0 }).iss_saida_rate).toBe('0')
  })
  it('input_hash distingue "herda a do caso" de "isento": NULL != 0 na parcela', () => {
    // Sem isto, trocar o item de isento para herdado (ou vice-versa) mudaria o preço sem invalidar o
    // snapshot — o resultado ficaria "atualizado" exibindo um número que não é mais o do caso.
    const comNull = inputHashDoCaso({ ...CASO_MISTO_ROW, parcelas: [PARCELA_ROW] }, [COMPONENTE_ROW])
    const comZero = inputHashDoCaso(
      { ...CASO_MISTO_ROW, parcelas: [{ ...PARCELA_ROW, icms_saida_rate: 0 }] }, [COMPONENTE_ROW],
    )
    expect(comZero).not.toBe(comNull)
  })
})

describe('4a — provedores POR NATUREZA e POR ANEXO (§15.4/§15.6)', () => {
  const code = read('app/(app)/precificacao/_lib/precificacao-run.ts')

  it('cada item roda com a SUA família de catálogo (helper próprio; a via do caso puro não muda)', () => {
    expect(code).toMatch(/function codigoCatalogoDaNatureza\(natureza: Natureza, regime: RegimeVendedor\)/)
    expect(code).toMatch(/regrasDoAnoPorNatureza = \(natureza\) =>/)
    expect(code).toMatch(/const codigoDaNatureza = codigoCatalogoDaNatureza\(natureza, caso\.vendedor\.regime\)/)
    // a família do caso já está em memória: um item da mesma natureza não paga outra ida ao banco
    expect(code).toMatch(/codigoDaNatureza === codigoCatalogo \? sets : await carregarSetsPreco\(db, codigoDaNatureza\)/)
    // natureza sem catálogo carregado = bug da decomposição → falha ALTO, nunca a família errada
    expect(code).toMatch(/caso com itens sem catálogo carregado para a natureza/)
  })
  it('o gate dos provedores novos é TER ITENS — o MESMO predicado que faz o motor decompor', () => {
    // Gates diferentes nas duas camadas é a família de bugs desta fatia: o motor decompõe sempre que há
    // itens (um item só = caso puro com o item explícito), então a run tem de entregar catálogo e anexo
    // POR ITEM no mesmo momento — senão um caso de um item calcularia com o anexo do CASO, calado.
    expect(code).toMatch(/const naturezasDasParcelas = Array\.from\(new Set\(\(caso\.parcelas \?\? \[\]\)\.map\(\(p\) => p\.natureza\)\)\)/)
    expect(code).toMatch(/const comItens = naturezasDasParcelas\.length > 0/)
    expect(code).not.toMatch(/const misto = naturezasDasParcelas\.length > 1/)
    expect(code).toMatch(/return \{ regrasDoAno, aliqIbsCbs, regrasDoAnoPorNatureza, simplesPorAnexo,/)
  })
  it('Simples misto: anexo POR PARCELA sobre a RBT12 ÚNICA do caso (LC 123 art. 18 §4º × §1º-A)', () => {
    expect(code).toMatch(/simplesPorAnexo = \(anexo\) =>/)
    expect(code).toMatch(/aliquotasSimplesPrecificacao\(tabelaSimples, anexo, ctx\.rbt12\)/)
    expect(code).toMatch(/RBT12 ÚNICA/)
  })
  it('a leitura da tela também compõe as parcelas dentro da CasoRow (hash bate com o do salvar)', () => {
    const queries = read('app/(app)/precificacao/_lib/queries.ts')
    expect(queries).toMatch(/from precificacao\.precificacao_parcelas where caso_id = \$1 order by ordem/)
    expect(queries).toMatch(/const caso: CasoRow = \{ \.\.\.casoData, parcelas: parcs\.rows \}/)
  })
  it('D5 — falha ao ler as parcelas LANÇA: o caso nunca abre vazio (nem o console.error da 1a)', () => {
    // Degradar em silêncio aqui é destrutivo: o caso misto abriria SEM itens, e o primeiro "Salvar"
    // faria o delete+insert da RPC APAGAR as parcelas — o caso voltaria ao preço achatado (+17,56%,
    // §15.0) sem uma linha vermelha em lugar nenhum. É o mesmo desfecho do caminho de CÁLCULO.
    const queries = read('app/(app)/precificacao/_lib/queries.ts')
    expect(queries).toMatch(/if \(parcs\.erro\) throw new Error\(`precificacao_parcelas: \$\{parcs\.erro\}`\)/)
    expect(queries).not.toMatch(/if \(parcs\.erro\) console\.error/)
    // e o caminho de cálculo segue lançando pelo mesmo motivo (as duas leituras concordam)
    expect(read('app/(app)/precificacao/_lib/precificacao-run.ts'))
      .toMatch(/throw new Error\(`precificacao_parcelas: \$\{e\.message\}`\)/)
  })
})

describe('4a — CasoEditor: os itens do orçamento na tela', () => {
  const code = read('app/(app)/precificacao/_components/CasoEditor.tsx')

  it('bloco "Itens do orçamento" está SEMPRE disponível (o gate é TER ITEM, não ter 2+ naturezas)', () => {
    // D4: o que decide decompor é haver item — o mesmo predicado do motor, da run, da zod e da RPC.
    // Enquanto a tela decidia por "2+ naturezas", o cenário que a §15.3 nomeia (duas mercadorias com
    // NCM/ST diferentes, cada uma com a sua alíquota) era INALCANÇÁVEL pela tela, embora o banco e o
    // motor já o suportassem. Lista vazia = caso puro, o caminho da 1a/2a/3a byte a byte.
    expect(code).toMatch(/const temItens = parcelas\.length > 0/)
    expect(code).toMatch(/<h2 className=\{h2Cls\}>Itens do orçamento<\/h2>/)
    expect(code).not.toMatch(/\{ehMisto && \(\s*\n?\s*<section/)
    // com uma natureza só o botão é um "+ Adicionar item" (nada de "+ Revenda" para uma opção só)
    expect(code).toMatch(/naturezas\.length === 1 \?[\s\S]*?\+ Adicionar item/)
    expect(code).toMatch(/adicionarParcela\(/)
    expect(code).toMatch(/removerParcela\(/)
    // e o hint diz que item único não precisa detalhar (senão o bloco vira obrigação imaginária)
    expect(code).toMatch(/Uma operação de item único não precisa detalhar/)
  })
  it('cada item tem descrição, natureza, preço (keep_price) e as alíquotas DA SUA natureza', () => {
    expect(code).toContain('prec-parcela-descricao-')
    expect(code).toContain('prec-parcela-natureza-')
    expect(code).toMatch(/\{objetivo === 'keep_price' && \(\s*\n?\s*<div>[\s\S]*?prec-parcela-preco-/)
    // o gate de cada alíquota é a natureza DO ITEM (não a do caso): é isso que põe o ICMS na
    // mercadoria e o ISS no serviço dentro da MESMA nota
    expect(code).toMatch(/const itemServico = p\.natureza === 'servico'/)
    expect(code).toMatch(/const itemMercadoria = p\.natureza === 'revenda' \|\| p\.natureza === 'fabricacao'/)
    expect(code).toMatch(/\{itemMercadoria && \(\s*\n?\s*<div>[\s\S]*?prec-parcela-icms-/)
    expect(code).toMatch(/\{itemServico && \(\s*\n?\s*<div>[\s\S]*?prec-parcela-iss-/)
    expect(code).toContain('prec-parcela-lc116-')
  })
  it('anexo do Simples por item + aviso da RBT12 única (§15.6)', () => {
    expect(code).toMatch(/\{regime === 'SIMPLES' && \(\s*\n?\s*<div>[\s\S]*?prec-parcela-anexo-/)
    expect(code).toMatch(/RBT12 é ÚNICA[\s\S]*?encarece TAMBÉM o DAS da mercadoria/)
  })
  it('seletor de enquadramento: 4 opções, SEM default, com o texto do que cada uma faz', () => {
    expect(code).toMatch(/id="prec-enquadramento"/)
    // D2: o domínio da pergunta são as naturezas DOS ITENS (o mesmo predicado do motor, da zod e da
    // RPC) — sem item de serviço encontrando item de mercadoria não há duas bases a enquadrar.
    expect(code).toMatch(/const naturezasDosItens = new Set\(parcelas\.map\(\(p\) => p\.natureza\)\)/)
    expect(code).toMatch(
      /const exigeEnquadramento =\s*\n?\s*naturezasDosItens\.has\('servico'\) && \(naturezasDosItens\.has\('revenda'\) \|\| naturezasDosItens\.has\('fabricacao'\)\)/,
    )
    expect(code).toMatch(/<option value="">— Escolha —<\/option>/)
    expect(code).toMatch(/ENQUADRAMENTO_MISTO_OPCOES\.map\(\(o\) => \(\s*\n?\s*<option/)
    expect(code).toMatch(/\{o\.explicacao\}/)
    expect(code).toMatch(/enquadramento_misto: exigeEnquadramento \? enquadramento \|\| null : null/)
  })
  it('linha de custo ganha o DESTINO (múltiplo; vazio = comum, rateado) só na mista', () => {
    expect(code).toMatch(/function alternarDestino\(i: number, n: Natureza\)/)
    expect(code).toMatch(/proximo\.length > 0 \? proximo : null/)
    expect(code).toMatch(/\{ehMisto && \(\s*\n?\s*<div className="mt-2">[\s\S]*?Destino do custo[\s\S]*?alternarDestino\(i, n\)/)
  })
  it('desmarcar a natureza limpa o que ficaria órfão (itens e destinos daquela natureza)', () => {
    // Sem isso o caso fica IMPOSSÍVEL de salvar: sobra item/destino de natureza que o caso não tem, e
    // tanto a zod quanto a RPC (NATUREZA_DESTINO_INVALIDA) recusam — com o erro apontando pra um campo
    // que a tela nem mostra mais.
    expect(code).toMatch(/const mantidos = parcelas\.filter\(\(p\) => proximas\.includes\(p\.natureza\)\)/)
    expect(code).toMatch(/const destino = l\.natureza_destino\.filter\(\(x\) => proximas\.includes\(x\)\)/)
    // e ao virar mista cada natureza ganha o seu item (sem item não há o que decompor)
    expect(code).toMatch(/proximas\.length > 1 \? proximas\.filter\(\(nat\) => !mantidos\.some\(\(p\) => p\.natureza === nat\)\) : \[\]/)
  })
  it('§15.10: o ICMS é habilitado pela MERCADORIA, não pela ausência de serviço', () => {
    expect(code).toMatch(/const ehMercadoria = naturezas\.includes\('revenda'\) \|\| naturezas\.includes\('fabricacao'\)/)
    expect(code).toMatch(/icms_saida: ehMercadoria \? icmsSaida\.trim\(\) : '0'/)
    expect(code).not.toMatch(/icms_saida: ehServico \? '0'/)
  })
  it('payload dos itens: em branco viaja NULL (herda no motor); fora da natureza do item viaja "0"', () => {
    // A tela NÃO copia mais a alíquota do caso: copiar apagava, antes do banco, a diferença entre "usa
    // a do caso" (NULL) e "isento neste item" (0) — as 4 camadas documentavam a herança e só o banco a
    // tornava impossível. Onde a isenção É a resposta certa (o tributo não alcança a natureza do item),
    // o '0' segue EXPLÍCITO: herdar ali poria ICMS na instalação (a bitributação do §15.0).
    expect(code).toMatch(/icms_saida: itemMercadoria \? p\.icms_saida\.trim\(\) \|\| null : '0'/)
    expect(code).toMatch(/iss_saida: itemServico \? p\.iss_saida\.trim\(\) \|\| null : '0'/)
    expect(code).toMatch(/ipi_saida: p\.natureza === 'fabricacao' \? p\.ipi_saida\.trim\(\) \|\| null : '0'/)
    expect(code).toMatch(/is_rate: p\.natureza === 'fabricacao' \|\| itemServico \? p\.is_rate\.trim\(\) \|\| null : '0'/)
    expect(code).not.toMatch(/p\.icms_saida\.trim\(\) \|\| icmsSaida\.trim\(\)/)
    expect(code).toMatch(/placeholder="usa a do caso"/)
    // o hint diz as DUAS metades da convenção — ninguém digita 0 querendo dizer "em branco"
    expect(code).toMatch(/em branco = usa a do caso[\s\S]*?0 = isento/)
    // os itens viajam como estão na lista (apagar todos manda [] e o caso volta a ser 1a/2a/3a)
    expect(code).toMatch(/parcelas: parcelas\.map\(\(p, i\) => \{/)
    expect(code).toMatch(/ordem: i,/) // a ordem é a POSIÇÃO na lista (chave (caso_id, ordem))
  })
  it('avisa o que a v1 NÃO trata (§15.9: retenções na fonte) — aviso explícito, nunca silêncio', () => {
    expect(code).toMatch(/Retenções na fonte[\s\S]*?não são\s*\n?\s*tratadas/)
  })
})

describe('4a — NovoCasoForm: a mista já nasce com um item por natureza', () => {
  const code = read('app/(app)/precificacao/_components/NovoCasoForm.tsx')

  it('a natureza do radio é a PRINCIPAL e as extras entram por checkbox', () => {
    expect(code).toMatch(/const \[naturezasExtras, setNaturezasExtras\] = useState<NaturezaCriavel\[\]>\(\[\]\)/)
    expect(code).toMatch(/const naturezasDoCaso: NaturezaCriavel\[\] = \[natureza, \.\.\.naturezasExtras\]/)
    expect(code).toMatch(/function alternarExtra\(n: NaturezaCriavel\)/)
    // trocar a principal a tira das extras — natureza repetida não cria item e a zod recusa
    expect(code).toMatch(/setNaturezasExtras\(\(prev\) => prev\.filter\(\(x\) => x !== n\)\)/)
    expect(code).not.toMatch(/Operações mistas chegam na Sprint 4/)
  })
  it('cria UM item do orçamento por natureza marcada (e nenhum no caso puro)', () => {
    expect(code).toMatch(/parcelas: ehMisto/)
    expect(code).toMatch(/naturezasDoCaso\.map\(\(n, i\) => \(\{/)
    expect(code).toMatch(/ordem: i,\s*\n?\s*natureza: n,\s*\n?\s*descricao: DESCRICAO_ITEM\[n\],/)
    expect(code).toMatch(/\s: \[\],/)
  })
  it('no SIMPLES o item já nasce com o SEU anexo (a zod o exige no misto — §15.6)', () => {
    // Sem isto a criação de uma mista no Simples seria recusada pela própria zod: o anexo do item é
    // obrigatório, e o caso nasce respondendo — principal com o anexo escolhido, extras com o coerente.
    expect(code).toMatch(/const ANEXO_POR_NATUREZA: Record<NaturezaCriavel, SimplesAnexo>/)
    expect(code).toMatch(/regime === 'SIMPLES' \? \(n === natureza \? anexo : ANEXO_POR_NATUREZA\[n\]\) : null/)
  })
  it('pergunta o enquadramento na criação quando serviço se mistura a mercadoria (§15.2)', () => {
    expect(code).toMatch(/const exigeEnquadramento =\s*\n?\s*naturezasDoCaso\.includes\('servico'\) &&/)
    expect(code).toMatch(/if \(exigeEnquadramento && !enquadramento\)/)
    expect(code).toMatch(/id="prec-enquadramento"/)
    expect(code).toMatch(/enquadramento_misto: exigeEnquadramento \? enquadramento : null/)
  })
})

describe('4a — zod: o que a mista PRECISA responder por item (§15.1/§15.6)', () => {
  it('keep_unit_profit exige o lucro-alvo DE CADA item (simétrico ao preço)', () => {
    // `casoDaParcela` troca o lucro-alvo do caso pelo da parcela: sem o valor por item o cálculo morria
    // em OBJETIVO_SEM_PARAMETRO — um erro de motor no lugar de um campo a preencher. O alvo de lucro é
    // dado do orçamento tanto quanto o preço (§15.1), então a resposta é o campo, não o fallback.
    const semLucro = casoInputSchema.safeParse({ ...RAW_MISTO, objetivo: 'keep_unit_profit', lucro_alvo: '5000,00' })
    expect(semLucro.success).toBe(false)
    if (!semLucro.success) {
      const issues = semLucro.error.issues.filter((i) => i.path[0] === 'parcelas' && i.path[2] === 'lucro_alvo')
      expect(issues).toHaveLength(2) // TODA parcela, não só a primeira
      expect(issues[0].message).toContain('lucro-alvo deste item')
    }
    const comLucro = casoInputSchema.safeParse({
      ...RAW_MISTO,
      objetivo: 'keep_unit_profit',
      lucro_alvo: '5000,00',
      parcelas: [
        { ...RAW_MISTO.parcelas[0], lucro_alvo: '4613,61' },
        { ...RAW_MISTO.parcelas[1], lucro_alvo: '386,39' },
      ],
    })
    expect(comLucro.success).toBe(true)
    if (comLucro.success) expect(comLucro.data.parcelas[0].lucro_alvo).toBe('4613,61')
  })
  it('o lucro-alvo por item NÃO é cobrado nos outros objetivos', () => {
    expect(casoInputSchema.safeParse({ ...RAW_MISTO, objetivo: 'keep_margin_percent' }).success).toBe(true)
  })
  it('SIMPLES misto: o anexo é POR ITEM (LC 123 art. 18 §4º) — herdar o do caso é sempre errado em um deles', () => {
    const simples = {
      ...RAW_MISTO,
      regime_vendedor: 'SIMPLES', simples_anexo: 'I', simples_rbt12: '1000000,00',
      simples_modo_reforma: 'por_fora',
    }
    const semAnexo = casoInputSchema.safeParse(simples)
    expect(semAnexo.success).toBe(false)
    if (!semAnexo.success) {
      const issues = semAnexo.error.issues.filter((i) => i.path[0] === 'parcelas' && i.path[2] === 'simples_anexo')
      expect(issues).toHaveLength(2)
      expect(issues[0].message).toContain('anexo DESTE item')
    }
    const comAnexo = casoInputSchema.safeParse({
      ...simples,
      parcelas: [
        { ...RAW_MISTO.parcelas[0], simples_anexo: 'I' },
        { ...RAW_MISTO.parcelas[1], simples_anexo: 'III' }, // a instalação NÃO é Anexo I
      ],
    })
    expect(comAnexo.success).toBe(true)
  })
  it('ANTI-REGRESSÃO: fora do SIMPLES e no caso PURO o anexo por item não é cobrado', () => {
    expect(casoInputSchema.safeParse(RAW_MISTO).success).toBe(true) // PRESUMIDO misto
    const simplesPuro = casoInputSchema.safeParse({
      ...RAW_MISTO,
      naturezas: ['revenda'], parcelas: [], enquadramento_misto: null,
      regime_vendedor: 'SIMPLES', simples_anexo: 'I', simples_rbt12: '1000000,00',
      simples_modo_reforma: 'por_fora',
      componentes: [{ descricao: 'Mercadoria', tipo: 'mercadoria_revenda', valor_bruto: '1000,00' }],
    })
    expect(simplesPuro.success).toBe(true)
  })
  it('D2 — {revenda, fabricacao} salva e calcula SEM enquadramento (não há duas bases a separar)', () => {
    // O enquadramento responde "esta operação tem MESMO duas bases?", pergunta que só existe quando
    // serviço encontra mercadoria (§15.2). Duas mercadorias já têm uma base só: ICMS nas duas.
    const out = casoInputSchema.safeParse({
      ...RAW_MISTO,
      naturezas: ['revenda', 'fabricacao'],
      enquadramento_misto: null,
      parcelas: [
        { ordem: 0, natureza: 'revenda', descricao: 'Revendida', icms_saida: '12' },
        { ordem: 1, natureza: 'fabricacao', descricao: 'Fabricada', icms_saida: '18' },
      ],
      componentes: [{ descricao: 'Insumo', tipo: 'insumo', valor_bruto: '1000,00' }],
    })
    expect(out.success).toBe(true)
    if (out.success) {
      expect(out.data.enquadramento_misto).toBeNull()
      // as alíquotas próprias sobrevivem: duas mercadorias com NCM/ST distintos são dois itens (§15.3)
      const { p_caso } = montarPayloadCaso(out.data, out.data.componentes)
      const parcelas = p_caso.parcelas as Array<Record<string, unknown>>
      expect(parcelas.map((x) => x.icms_saida_rate)).toEqual(['0.1200000000', '0.1800000000'])
    }
  })
})

describe('4a — a quebra por item ATRAVESSA a fronteira server→client (§15.7)', () => {
  const run = read('app/(app)/precificacao/_lib/precificacao-run.ts')
  const editor = read('app/(app)/precificacao/_components/CasoEditor.tsx')

  it('colunasParaDTO transpõe `porParcela` do motor para DENTRO de cada coluna', () => {
    // O motor devolve as parcelas em LINHAS (cada uma com HOJE + todos os anos) e a tela lê em COLUNAS.
    // A transposição casa pelo ANO, nunca pela posição: coluna de ano em erro não desalinha as demais.
    expect(run).toMatch(/function porParcelaDaColuna\(res: ResultadoColunas, ano: number \| undefined\)/)
    expect(run).toMatch(/p\.colunas\.anos\.find\(\(a\) => a\.ano === ano\)/)
    expect(run).toMatch(/porParcela \? \{ \.\.\.c, porParcela \} : c/)
    // dentro da coluna = dentro de colunas_json = sobrevive ao reload pelo mesmo canal do consolidado
    expect(run).toMatch(/é o único canal que a action persiste/)
  })
  it('a tela mostra o consolidado em destaque e uma linha por item, com memória por item', () => {
    expect(editor).toMatch(/Quebra por item do orçamento/)
    expect(editor).toMatch(/TOTAL da operação/)
    expect(editor).toMatch(/\(c\.porParcela \?\? \[\]\)\.map\(\(p\) => \(/)
    expect(editor).toMatch(/Por item do orçamento/) // memória de cada item, ao lado da consolidada
    expect(editor).toMatch(/<PassosDaColuna c=\{p\.coluna\} \/>/)
  })
  it('caso PURO: nada de quebra (o bloco inteiro some quando nenhuma coluna traz itens)', () => {
    expect(editor).toMatch(/colunas\.some\(\(c\) => !c\.erro && \(c\.porParcela\?\.length \?\? 0\) > 0\)/)
    expect(run).toMatch(/if \(c\.erro\) return c/) // coluna indisponível não ganha quebra
  })
})

describe('4a — CasoEditor: lucro-alvo por item e os totais derivados (§15.3/D3)', () => {
  const code = read('app/(app)/precificacao/_components/CasoEditor.tsx')

  it('campo de lucro-alvo POR ITEM, simétrico ao de preço', () => {
    expect(code).toMatch(/\{objetivo === 'keep_unit_profit' && \(\s*\n?\s*<div>[\s\S]*?prec-parcela-lucro-/)
  })
  it('havendo ITENS, o preço e o lucro DO CASO somem da tela e viram a Σ dos itens (leitura)', () => {
    // §15.3: "não há dois números a conciliar" — o que o usuário digita é o item; o do caso é derivado.
    // O gate é TER ITENS, o MESMO da RPC (que agora deriva os dois da Σ das parcelas): com natureza
    // única e dois itens precificados, a tela mostrava o campo do caso e mandava o número DIGITADO
    // enquanto o motor decompunha pela Σ — dois totais para a mesma nota.
    expect(code).toMatch(/\{objetivo === 'keep_price' && !temItens && \(/)
    expect(code).toMatch(/\{objetivo === 'keep_price' && temItens && \(/)
    expect(code).toMatch(/\{objetivo === 'keep_unit_profit' && !temItens && \(/)
    expect(code).toMatch(/\{objetivo === 'keep_unit_profit' && temItens && \(/)
    expect(code).toMatch(/id="prec-preco-hoje-total"/)
    expect(code).toMatch(/id="prec-lucro-alvo-total"/)
    expect(code).toMatch(/preco_hoje: temItens \? totalPrecoItens : precoHoje\.trim\(\) \|\| null/)
    expect(code).toMatch(/lucro_alvo: temItens \? totalLucroItens : lucroAlvo\.trim\(\) \|\| null/)
  })
  it('a Σ dos itens é em CENTAVOS inteiros (BigInt), nunca float — e é null se faltar item', () => {
    expect(code).toMatch(/function somaValoresBrl\(valores: string\[\]\): string \| null/)
    expect(code).toMatch(/BigInt\(int\) \* BigInt\(100\) \+ BigInt\(dec\.padEnd\(2, '0'\)\)/)
    expect(code).not.toMatch(/parseFloat|Number\(bruto\)/)
  })
  it('anexo do item: sem "anexo do caso" no misto — a tela sugere, a zod exige', () => {
    expect(code).toMatch(/const ANEXO_SUGERIDO: Record<Natureza, SimplesAnexo>/)
    expect(code).toMatch(/simples_anexo: ehSimples \? ANEXO_SUGERIDO\[natureza\] : ''/)
    expect(code).not.toMatch(/<option value="">Anexo do caso<\/option>/)
    // e a sugestão acompanha as duas trocas que mudam a resposta certa: o regime e a natureza do item
    expect(code).toMatch(/function aoTrocarRegime\(novo: RegimeVendedor\)/)
    expect(code).toMatch(/p\.simples_anexo \? p : \{ \.\.\.p, simples_anexo: ANEXO_SUGERIDO\[p\.natureza\] \}/)
    expect(code).toMatch(/regime === 'SIMPLES' \? \{ simples_anexo: ANEXO_SUGERIDO\[natureza\] \} : \{\}/)
  })
})

describe('4a — friendlyRpcError cobre os 5 códigos novos da 0328 (nunca o código cru)', () => {
  it('PARCELA_INVALIDA · PARCELA_SEM_PRECO · PARCELA_SEM_LUCRO · NATUREZA_SEM_PARCELA · ENQUADRAMENTO_OBRIGATORIO', () => {
    // A lista tem de acompanhar a RPC: código novo sem label aqui vira código cru na cara do usuário.
    for (const code of [
      'PARCELA_INVALIDA', 'PARCELA_SEM_PRECO', 'PARCELA_SEM_LUCRO', 'NATUREZA_SEM_PARCELA', 'ENQUADRAMENTO_OBRIGATORIO',
    ]) {
      const msg = friendlyRpcError(code)
      expect(RPC_ERROR_LABEL[code]).toBeDefined()
      expect(msg).toBe(RPC_ERROR_LABEL[code])
      expect(msg).not.toContain(code) // nada de código cru vazando na tela
    }
    // PARCELA_INVALIDA vem com o campo do item que falhou — dizer QUAL evita caçar item a item
    expect(friendlyRpcError('PARCELA_INVALIDA', 'descricao')).toContain('descrição do item')
    // ...inclusive o 'numero' da blindagem do 22P02 (texto no lugar de preço/lucro/percentual)
    expect(friendlyRpcError('PARCELA_INVALIDA', 'numero')).toContain('valor numérico')
    expect(friendlyRpcError('CODIGO_QUE_NAO_EXISTE')).toContain('CODIGO_QUE_NAO_EXISTE')
  })
})

describe('4a — estilo', () => {
  // Port: "cantos retos" (sistema de origem) → tokens de estado do design system InovaSala (sem paleta crua).
  it('design system: zero paleta crua do Tailwind nos arquivos tocados pela 4a', () => {
    for (const f of [
      'app/(app)/precificacao/_components/CasoEditor.tsx',
      'app/(app)/precificacao/_components/NovoCasoForm.tsx',
      'app/(app)/precificacao/_lib/types.ts',
      'app/(app)/precificacao/_lib/validation.ts',
      'app/(app)/precificacao/_lib/precificacao-run.ts',
      'app/(app)/precificacao/_lib/queries.ts',
    ]) {
      expect(read(f)).not.toMatch(/\b(?:bg|text|border)-(?:amber|red|emerald|green|zinc)-\d/)
    }
  })
})

// ── Fixtures de linhas do banco (mínimas — o comportamento amplo vive em precificacao-run.test.ts) ──
// Alíquotas NULL = em branco no item = herda a do caso (D1). O 0 EXPLÍCITO é isenção e só aparece
// onde o usuário (ou a tela, pela natureza do item) o pôs — os testes separam os dois estados.
const PARCELA_ROW: ParcelaRow = {
  id: 'p1', caso_id: 'caso-1', ordem: 0, natureza: 'revenda', descricao: 'Máquina modelo X',
  preco_hoje: null, lucro_alvo: null,
  icms_saida_rate: null, iss_saida_rate: null, ipi_saida_rate: null, is_rate: null,
  simples_anexo: null, lc116_subitem: null, origem: 'manual', origem_ref_json: {}, observacao: null,
  created_at: '2026-09-09T00:00:00Z', updated_at: '2026-09-09T00:00:00Z',
}

const COMPONENTE_ROW: ComponenteRow = {
  id: 'c1', caso_id: 'caso-1', ordem: 0, descricao: 'Máquina (compra)', tipo: 'mercadoria_revenda',
  natureza_destino: ['revenda'], origem: 'manual', operacao_fiscal_id: null,
  fornecedor_regime: 'REGULAR', regime_item: 'normal', quantidade: null, valor_bruto: 10000,
  aliquota_rate: null, tributos_json: {}, com_ibscbs: false, origem_ref_json: {},
  creditavel_hoje_override: null, creditavel_reforma_override: null, override_by: null, override_at: null,
  observacao: null, created_at: '2026-09-09T00:00:00Z', updated_at: '2026-09-09T00:00:00Z',
}

const CASO_MISTO_ROW: CasoRow = {
  id: 'caso-1', empresa_id: 'emp-1', regime_vendedor: 'PRESUMIDO',
  simples_anexo: null, simples_rbt12: null, simples_modo_reforma: null,
  nome: 'Máquina + instalação', descricao: null, unidade: 'un',
  naturezas: ['revenda', 'servico'], ncm: null, nbs: null, cclasstrib: null, cst_ibscbs: null,
  municipio_ibge: null,
  comissao_rate: 0.05, taxa_financeira_rate: 0.02, rateio_fixas_rate: 0.08, margem_alvo_rate: 0.2,
  objetivo: 'keep_margin_percent', preco_hoje: null,
  cliente_tipo: 'b2b', cliente_regime: 'REGULAR', cliente_credita_pis_cofins: false, cliente_uf: null,
  icms_saida_rate: 0.18, ipi_saida_rate: 0, is_rate: 0, iss_saida_rate: 0.05,
  credito_comprador_frac: 1, repasse_fornecedor_frac: 1,
  anos_ref: [2027, 2033],
  enquadramento_misto: 'bases_separadas_lc116_ressalva',
  parcelas: [PARCELA_ROW, { ...PARCELA_ROW, id: 'p2', ordem: 1, natureza: 'servico', descricao: 'Instalação' }],
  status: 'rascunho', input_hash: null, engine_version: null,
  created_by: null, created_at: '2026-09-09T00:00:00Z', updated_at: '2026-09-09T00:00:00Z',
}
