/**
 * CAMADA DE APP da Sprint 2 — INDÚSTRIA (spec v2 §13.4/§13.6, fatia 2a). Molde do 1a-app (análise
 * estática por fs) + asserts COMPORTAMENTAIS puros onde há função sem I/O (zod, payload, catálogo):
 * propagação de ipi_saida_rate/is_rate (SELECT_CASO, allowlist do input_hash, payload da RPC),
 * seleção do catálogo INDUSTRIA por natureza no run, zod destravando fabricacao PURA (servico e
 * mistas seguem rejeitadas — espelho do motor, AC-206), CasoEditor com IPI/IS condicionados à
 * fabricação + insumo ativo + picker sugerindo insumo (AC-207), NovoCasoForm com a escolha da
 * natureza, e engine 2a. O comportamento vivo da fiação segue em precificacao-run.test.ts.
 */
import fs from 'fs'
import path from 'path'
import { ENGINE_VERSION_PRECO_OPERACAO } from '@/lib/fiscal/motor/preco-operacao/colunas'
import { RegraTributoInvalida } from '@/lib/fiscal/motor/preco-catalogo'
import type { RegimeVendedor } from '@/lib/fiscal/motor/preco-operacao/tipos'
import {
  codigoCatalogoIndustria, PRECO_TRIBUTOS_CODE_INDUSTRIA_PRESUMIDO, PRECO_TRIBUTOS_CODE_INDUSTRIA_REAL,
  PRECO_TRIBUTOS_CODE_INDUSTRIA_SIMPLES,
} from '@/lib/fiscal/fontes/preco-catalogo'
import { montarPayloadCaso, SELECT_CASO } from '@/app/(app)/precificacao/_lib/precificacao-run'
import { casoInputSchema } from '@/app/(app)/precificacao/_lib/validation'

const APP = path.join(__dirname, '../..')
const read = (p: string) => fs.readFileSync(path.join(APP, p), 'utf-8')

// Caso industrial cru mínimo (percentuais como o humano digita — molde RAW da 1a/run test).
const RAW_FABRICACAO = {
  empresa_id: '5b2f0d7e-3a41-4a3b-9c31-2f6a1e2d4c55',
  regime_vendedor: 'PRESUMIDO',
  nome: 'Peça fabricada',
  naturezas: ['fabricacao'],
  comissao: '5', taxa_financeira: '2', rateio_fixas: '8', margem_alvo: '20',
  icms_saida: '18', ipi_saida: '10', is_rate: '8',
  componentes: [{
    descricao: 'Insumo NF', tipo: 'insumo', valor_bruto: '1000,00',
    tributos: { icms: '180,00', ipi: '100,00' },
  }],
}

describe('2a — zod destrava a fabricação PURA (espelho do motor, AC-206)', () => {
  it('aceita naturezas=[fabricacao] com componente insumo e os 2 percentuais novos', () => {
    const out = casoInputSchema.safeParse(RAW_FABRICACAO)
    expect(out.success).toBe(true)
    if (out.success) {
      expect(out.data.naturezas).toEqual(['fabricacao'])
      expect(out.data.ipi_saida).toBe('10')
      expect(out.data.is_rate).toBe('8')
      expect(out.data.componentes[0].tipo).toBe('insumo')
    }
  })
  it("ipi_saida/is_rate ausentes → default '0' (caso comércio da 1a segue válido sem tocar em nada)", () => {
    const out = casoInputSchema.safeParse({
      ...RAW_FABRICACAO,
      naturezas: ['revenda'],
      ipi_saida: undefined, is_rate: undefined,
      componentes: [{ descricao: 'Mercadoria', tipo: 'mercadoria_revenda', valor_bruto: '1000,00' }],
    })
    expect(out.success).toBe(true)
    if (out.success) {
      expect(out.data.ipi_saida).toBe('0')
      expect(out.data.is_rate).toBe('0')
    }
  })
  it('S4: mistas DESTRAVADAS — a exigência migrou de "naturezas" para os ITENS do orçamento', () => {
    // A 4a quebrou este guard DE PROPÓSITO: mista deixou de ser proibida. O que substitui a proibição
    // NÃO é permissividade — é a prova da decomposição: sem um item por natureza a zod recusa, agora
    // apontando `parcelas` (o eixo do motor segue puro; quem reparte é o decompositor).
    for (const naturezas of [['revenda', 'fabricacao'], ['fabricacao', 'servico'], ['revenda', 'servico']]) {
      const semItens = casoInputSchema.safeParse({ ...RAW_FABRICACAO, naturezas })
      expect(semItens.success).toBe(false)
      if (!semItens.success) {
        const issue = semItens.error.issues.find((i) => i.path[0] === 'parcelas')
        expect(issue).toBeDefined()
        expect(issue!.message).toContain('item do orçamento')
      }
      const comItens = casoInputSchema.safeParse({
        ...RAW_FABRICACAO,
        naturezas,
        parcelas: naturezas.map((n, i) => ({ ordem: i, natureza: n, descricao: `Item ${n}` })),
        // serviço + mercadoria exige o enquadramento (§15.2); {revenda, fabricacao} não
        enquadramento_misto: naturezas.includes('servico') ? 'bases_separadas_lc116_ressalva' : null,
      })
      expect(comItens.success).toBe(true)
    }
  })
  it('natureza_destino da linha continua ⊆ naturezas do caso (agora com fabricacao)', () => {
    const ok = casoInputSchema.safeParse({
      ...RAW_FABRICACAO,
      componentes: [{ ...RAW_FABRICACAO.componentes[0], natureza_destino: ['fabricacao'] }],
    })
    expect(ok.success).toBe(true)
    const fora = casoInputSchema.safeParse({
      ...RAW_FABRICACAO,
      componentes: [{ ...RAW_FABRICACAO.componentes[0], natureza_destino: ['revenda'] }],
    })
    expect(fora.success).toBe(false)
  })
})

describe('2a — propagação de ipi_saida_rate/is_rate na fiação (precificacao-run.ts)', () => {
  const code = read('app/(app)/precificacao/_lib/precificacao-run.ts')

  it('SELECT_CASO lê as 2 colunas da 0324', () => {
    expect(SELECT_CASO).toContain('ipi_saida_rate')
    expect(SELECT_CASO).toContain('is_rate')
  })
  it('allowlist do input_hash TEM os 2 campos via fracaoHash (AC-208 — mudar IPI/IS invalida)', () => {
    expect(code).toMatch(/ipi_saida_rate: fracaoHash\(caso\.ipi_saida_rate\)/)
    expect(code).toMatch(/is_rate: fracaoHash\(caso\.is_rate\)/)
  })
  it('row→motor injeta ipiSaida/isRate (molde rateDeNumeric do icms_saida_rate)', () => {
    expect(code).toMatch(/ipiSaida: rateDeNumeric\(row\.ipi_saida_rate\)/)
    expect(code).toMatch(/isRate: rateDeNumeric\(row\.is_rate\)/)
  })
  it('payload emite as 2 chaves de coluna a partir dos percentuais humanos (comportamental)', () => {
    const parsed = casoInputSchema.parse(RAW_FABRICACAO)
    const { p_caso } = montarPayloadCaso(parsed, parsed.componentes)
    expect(p_caso.ipi_saida_rate).toBe('0.1000000000')
    expect(p_caso.is_rate).toBe('0.0800000000')
  })
})

describe('2a — seleção do catálogo INDUSTRIA por natureza', () => {
  it('codigoCatalogoIndustria mapeia os 3 regimes pros códigos do seed 0325 (sem default genérico)', () => {
    expect(codigoCatalogoIndustria('SIMPLES')).toBe(PRECO_TRIBUTOS_CODE_INDUSTRIA_SIMPLES)
    expect(codigoCatalogoIndustria('PRESUMIDO')).toBe(PRECO_TRIBUTOS_CODE_INDUSTRIA_PRESUMIDO)
    expect(codigoCatalogoIndustria('REAL')).toBe(PRECO_TRIBUTOS_CODE_INDUSTRIA_REAL)
    expect(PRECO_TRIBUTOS_CODE_INDUSTRIA_PRESUMIDO).toBe('PRECIFICACAO-TRIBUTOS-INDUSTRIA-PRESUMIDO')
    // regime fora do enum (texto do banco) → erro de domínio, nunca um código inventado
    expect(() => codigoCatalogoIndustria('Presumido' as RegimeVendedor)).toThrow(RegraTributoInvalida)
  })
  it('o run decide a família pela natureza do caso (S3: 3 VIAS — servico PRIMEIRO, depois fabricacao, senão comércio)', () => {
    // S3 quebrou o guard de 2 vias DE PROPÓSITO: a seleção virou 3 vias e servico é testado ANTES —
    // o fallback silencioso p/ comércio era a armadilha (serviço calculado como revenda, mudo).
    const code = read('app/(app)/precificacao/_lib/precificacao-run.ts')
    expect(code).toMatch(/caso\.naturezas\.includes\('servico'\)\s*\n?\s*\? codigoCatalogoServico\(caso\.vendedor\.regime\)\s*\n?\s*: caso\.naturezas\.includes\('fabricacao'\)\s*\n?\s*\? codigoCatalogoIndustria\(caso\.vendedor\.regime\)\s*\n?\s*: codigoCatalogoComercio\(caso\.vendedor\.regime\)/)
  })
})

describe('2a — CasoEditor (fabricação destravada, IPI/IS condicionais, insumo ativo, AC-207)', () => {
  const code = read('app/(app)/precificacao/_components/CasoEditor.tsx')

  it('checkbox de natureza: o `disabled` depende SÓ de `ro` (nenhuma natureza é travada pela UI)', () => {
    // Guard ÚNICO desta invariante (3a-app aponta pra cá e só confere a lista de naturezas).
    // Asserção POSITIVA sobre o código real: a dupla negativa anterior (`not.toMatch` de duas coisas)
    // passava até se o bloco inteiro sumisse ou mudasse de forma — não provava nada.
    expect(code).toMatch(
      /\{NATUREZAS\.map\(\(n\) => \([\s\S]*?type="checkbox"\s*\n\s*checked=\{naturezas\.includes\(n\)\}\s*\n\s*disabled=\{ro\}\s*\n\s*onChange=\{\(\) => toggleNatureza\(n\)\}/,
    )
  })
  it("'insumo' segue no grupo ativo (S3: TIPOS_FUTUROS esvaziou e foi REMOVIDA — sem código morto)", () => {
    expect(code).toMatch(/TIPOS_ATIVOS: TipoComponente\[\] = \[\s*\n?\s*'mercadoria_revenda', 'insumo',/)
    expect(code).not.toMatch(/TIPOS_FUTUROS/)
  })
  it('IPI só com fabricacao; IS com fabricacao OU servico (o par deixou de dividir um fragmento)', () => {
    // S3 SEPAROU o par DE PROPÓSITO: o Seletivo alcança serviços específicos (§14.3, seed 0327 semeia
    // a linha IS nos 3 sets de SERVIÇO), o IPI não (serviço não destaca IPI, §14.2). O caso INDÚSTRIA
    // enxerga exatamente os mesmos 2 campos de antes.
    expect(code).toMatch(/const ehFabricacao = naturezas\.includes\('fabricacao'\)/)
    expect(code).toMatch(/\{ehFabricacao && \(\s*\n?\s*<div>[\s\S]*?id="prec-ipi-saida"[\s\S]*?<\/div>/)
    expect(code).toMatch(/\{\(ehFabricacao \|\| ehServico\) && \(\s*\n?\s*<div>[\s\S]*?id="prec-is"[\s\S]*?<\/div>/)
  })
  it("montarRaw gateia ipi_saida/is_rate pela natureza que os habilita (fora dela, '0')", () => {
    // A expectativa "SEMPRE" quebrou DE PROPÓSITO: campo escondido que continua no payload polui o
    // input_hash e pode virar linha de preço. No caso fabricação o valor emitido é o mesmo de antes.
    expect(code).toMatch(/ipi_saida: ehFabricacao \? ipiSaida\.trim\(\) : '0'/)
    expect(code).toMatch(/is_rate: ehFabricacao \|\| ehServico \? isRate\.trim\(\) : '0'/)
  })
  it("picker (AC-207): caso fabricação sugere tipo 'insumo' via parâmetro do adapter (não spread)", () => {
    // S3 ampliou a condição (fabricacao OU servico — material aplicado na prestação também é insumo)
    expect(code).toMatch(/naturezas\.includes\('fabricacao'\) \|\| naturezas\.includes\('servico'\)\s*\n?\s*\? \{ tipoSugerido: 'insumo' as const \}\s*\n?\s*: undefined/)
    expect(code).toMatch(/operacaoNfeParaComponente\(op, opts\)/)
  })
})

describe('2a — NovoCasoForm (escolha da natureza na criação)', () => {
  const code = read('app/(app)/precificacao/_components/NovoCasoForm.tsx')

  it("radio Comércio (revenda) default × Indústria (fabricação)", () => {
    expect(code).toMatch(/Comércio \(revenda\)/)
    expect(code).toMatch(/Indústria \(fabricação\)/)
    expect(code).toMatch(/useState<NaturezaCriavel>\('revenda'\)/)
  })
  it('payload nasce com a natureza escolhida e a 1ª linha do tipo coerente (S3: mão de obra × insumo × mercadoria)', () => {
    // S3 quebrou o guard de 2 vias DE PROPÓSITO: o ternário do tipo virou 3 vias (servico → mao_de_obra).
    // S4 quebrou o `naturezas: [natureza]` DE PROPÓSITO: a criação passa a aceitar a MISTA — a natureza
    // do radio é a PRINCIPAL (segue mandando no tipo da 1ª linha de custo e no anexo sugerido) e as
    // extras entram depois dela, na ordem que vira a ordem dos itens do orçamento.
    expect(code).toMatch(/const naturezasDoCaso: NaturezaCriavel\[\] = \[natureza, \.\.\.naturezasExtras\]/)
    expect(code).toMatch(/naturezas: naturezasDoCaso/)
    expect(code).toMatch(/natureza === 'servico' \? 'mao_de_obra'\s*\n?\s*: natureza === 'fabricacao' \? 'insumo'\s*\n?\s*: 'mercadoria_revenda'/)
  })
  it('SIMPLES: escolher a natureza re-sugere o anexo (S3: I comércio, II indústria, III serviço)', () => {
    expect(code).toMatch(/setAnexo\(n === 'servico' \? 'III' : n === 'fabricacao' \? 'II' : 'I'\)/)
  })
})

describe('2a — adapter aceita tipoSugerido (assinatura; comportamento no s-precificacao-1b-adapter)', () => {
  it('opts.tipoSugerido tipado por Extract<> e aplicado no retorno', () => {
    const code = read('app/(app)/precificacao/_lib/nfe-adapter.ts')
    expect(code).toMatch(/opts\?: \{ tipoSugerido\?: TipoItemNfe \}/)
    expect(code).toMatch(/TipoItemNfe = Extract<TipoComponente, 'mercadoria_revenda' \| 'insumo'>/)
    expect(code).toMatch(/tipo: opts\?\.tipoSugerido \?\? 'mercadoria_revenda'/)
  })
})

describe('2a — engine e estilo', () => {
  it("ENGINE_VERSION seguiu em frente (6i bumpou p/ 'preco-operacao-6i' — o guard 2a quebrou de propósito)", () => {
    // A S4 pôs `enquadramento_misto` no registro do caso do input_hash: o hash mudou para TODO caso,
    // inclusive os de indústria PURA da 2a. O bump é o que mantém os snapshots velhos distinguíveis
    // dos novos — por isso o guard acompanha o valor novo em vez de congelar o antigo.
    // 5b (§17.8): bump 4a→5b por motivo DIFERENTE — aqui o input_hash NÃO mudou, mudou o SIGNIFICADO
    // do número de 2027+ (premissa do escritório no lugar da alíquota que a Calculadora arbitrava, e 2029+
    // bloqueado). Um snapshot de indústria pura calculado sob 4a tem de continuar reconhecível como 4a.
    // 6d (§22.4): aqui o gatilho voltou a ser o ANTIGO — o `pis_cofins_regime` entrou no input_hash,
    // então o hash mudou para todo caso, inclusive os de indústria pura desta fatia.
    // 6f/6g (CEATH): o número muda com a mesma entrada (bases legais; crédito do Real, ISS e ICMS-ST).
    // 6h (CEATH): emenda da revisão adversarial — regime da venda, crédito por tributo e o total da nota = soma.
    // 6i (CEATH): o total da nota fixo e o crédito do Simples por dentro pelo DAS (o número muda com a mesma entrada).
    expect(ENGINE_VERSION_PRECO_OPERACAO).toBe('preco-operacao-6i')
  })
  // Port: a regra "cantos retos" era do design system de origem. A equivalente no design system InovaSala é
  // usar SÓ os tokens de estado (alerta/selo/--warn-*/--err-*), nunca a paleta crua do Tailwind — é o
  // que mantém claro/escuro coerentes.
  it('design system: zero paleta crua do Tailwind (amber/red/emerald/green/zinc) nos arquivos tocados pela 2a', () => {
    for (const f of [
      'app/(app)/precificacao/_components/CasoEditor.tsx',
      'app/(app)/precificacao/_components/NovoCasoForm.tsx',
      'app/(app)/precificacao/_lib/validation.ts',
      'app/(app)/precificacao/_lib/precificacao-run.ts',
      'app/(app)/precificacao/_lib/nfe-adapter.ts',
      'app/(app)/precificacao/_lib/types.ts',
      'lib/fiscal/fontes/preco-catalogo.ts',
    ]) {
      expect(read(f)).not.toMatch(/\b(?:bg|text|border)-(?:amber|red|emerald|green|zinc)-\d/)
    }
  })
})
