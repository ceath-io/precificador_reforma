/**
 * CAMADA DE APP da Sprint 3 — SERVIÇO (spec v2 §14.4/§14.5/§14.6, fatia 3a). Molde do 2a-app (análise
 * estática por fs) + asserts COMPORTAMENTAIS puros onde há função sem I/O (zod, payload, catálogo):
 * propagação de iss_saida_rate (SELECT_CASO, allowlist do input_hash AC-307, payload da RPC, row→motor),
 * seleção do catálogo em 3 VIAS com servico PRIMEIRO (o fallback silencioso p/ comércio era a armadilha),
 * zod destravando servico PURO (mistas seguem rejeitadas — espelho do eixo tri-estado, AC-206), CasoEditor
 * com ISS condicionado ao serviço + servico_tomado ativo + picker sugerindo insumo, NovoCasoForm com a 3ª
 * natureza (Anexo III), engine 3a e a REMOÇÃO da seção antiga (AC-306). O comportamento vivo da fiação
 * segue em precificacao-run.test.ts.
 */
import fs from 'fs'
import path from 'path'
import { ENGINE_VERSION_PRECO_OPERACAO } from '@/lib/fiscal/motor/preco-operacao/colunas'
import { RegraTributoInvalida } from '@/lib/fiscal/motor/preco-catalogo'
import type { RegimeVendedor } from '@/lib/fiscal/motor/preco-operacao/tipos'
import {
  codigoCatalogoServico, PRECO_TRIBUTOS_CODE_SERVICO_PRESUMIDO, PRECO_TRIBUTOS_CODE_SERVICO_REAL,
  PRECO_TRIBUTOS_CODE_SERVICO_SIMPLES,
} from '@/lib/fiscal/fontes/preco-catalogo'
import { montarPayloadCaso, SELECT_CASO } from '@/app/(app)/precificacao/_lib/precificacao-run'
import { casoInputSchema } from '@/app/(app)/precificacao/_lib/validation'

const APP = path.join(__dirname, '../..')
const read = (p: string) => fs.readFileSync(path.join(APP, p), 'utf-8')
const exists = (p: string) => fs.existsSync(path.join(APP, p))

// Caso de serviço cru mínimo (percentuais como o humano digita — molde RAW da 2a; AC-301 em miniatura:
// mão de obra + insumo com ICMS destacado + serviço tomado).
const RAW_SERVICO = {
  empresa_id: '5b2f0d7e-3a41-4a3b-9c31-2f6a1e2d4c55',
  regime_vendedor: 'PRESUMIDO',
  nome: 'Instalação elétrica',
  naturezas: ['servico'],
  comissao: '5', taxa_financeira: '2', rateio_fixas: '8', margem_alvo: '20',
  iss_saida: '5',
  componentes: [
    { descricao: 'Mão de obra', tipo: 'mao_de_obra', valor_bruto: '300,00' },
    { descricao: 'Material aplicado', tipo: 'insumo', valor_bruto: '200,00', tributos: { icms: '36,00' } },
    { descricao: 'Projeto terceirizado', tipo: 'servico_tomado', valor_bruto: '100,00' },
  ],
}

describe('3a — zod destrava o serviço PURO (espelho do eixo tri-estado, AC-206)', () => {
  it('aceita naturezas=[servico] com mao_de_obra + insumo + servico_tomado e o percentual novo', () => {
    const out = casoInputSchema.safeParse(RAW_SERVICO)
    expect(out.success).toBe(true)
    if (out.success) {
      expect(out.data.naturezas).toEqual(['servico'])
      expect(out.data.iss_saida).toBe('5')
      expect(out.data.componentes.map((c) => c.tipo)).toEqual(['mao_de_obra', 'insumo', 'servico_tomado'])
    }
  })
  it("iss_saida ausente → default '0' (casos comércio/indústria seguem válidos sem tocar em nada)", () => {
    const out = casoInputSchema.safeParse({
      ...RAW_SERVICO,
      naturezas: ['revenda'],
      iss_saida: undefined,
      componentes: [{ descricao: 'Mercadoria', tipo: 'mercadoria_revenda', valor_bruto: '1000,00' }],
    })
    expect(out.success).toBe(true)
    if (out.success) expect(out.data.iss_saida).toBe('0')
  })
  it('S4: mistas com serviço destravadas — e o ENQUADRAMENTO passa a ser obrigatório nelas', () => {
    // A 4a quebrou este guard DE PROPÓSITO. O que ela põe no lugar da proibição é a pergunta do §15.2:
    // misturar serviço com mercadoria não implica repartir (só o serviço da LC 116 COM ressalva tem
    // duas bases), então sem enquadramento o caso NÃO passa — o sistema pergunta, nunca classifica.
    for (const naturezas of [['revenda', 'servico'], ['fabricacao', 'servico'], ['revenda', 'fabricacao', 'servico']]) {
      const parcelas = naturezas.map((n, i) => ({ ordem: i, natureza: n, descricao: `Item ${n}` }))
      const semEnquadramento = casoInputSchema.safeParse({ ...RAW_SERVICO, naturezas, parcelas })
      expect(semEnquadramento.success).toBe(false)
      if (!semEnquadramento.success) {
        const issue = semEnquadramento.error.issues.find((i) => i.path[0] === 'enquadramento_misto')
        expect(issue).toBeDefined()
        expect(issue!.message).toContain('enquadramento')
      }
      const completo = casoInputSchema.safeParse({
        ...RAW_SERVICO, naturezas, parcelas, enquadramento_misto: 'bases_separadas_lc116_ressalva',
      })
      expect(completo.success).toBe(true)
      if (completo.success) expect(completo.data.parcelas).toHaveLength(naturezas.length)
    }
  })
  it('natureza_destino da linha continua ⊆ naturezas do caso (agora com servico)', () => {
    const ok = casoInputSchema.safeParse({
      ...RAW_SERVICO,
      componentes: [{ ...RAW_SERVICO.componentes[0], natureza_destino: ['servico'] }],
    })
    expect(ok.success).toBe(true)
    const fora = casoInputSchema.safeParse({
      ...RAW_SERVICO,
      componentes: [{ ...RAW_SERVICO.componentes[0], natureza_destino: ['revenda'] }],
    })
    expect(fora.success).toBe(false)
  })
})

describe('3a — propagação de iss_saida_rate na fiação (precificacao-run.ts)', () => {
  const code = read('app/(app)/precificacao/_lib/precificacao-run.ts')

  it('SELECT_CASO lê a coluna da 0326', () => {
    expect(SELECT_CASO).toContain('iss_saida_rate')
  })
  it('allowlist do input_hash TEM o campo via fracaoHash (AC-307 — mudar o ISS invalida)', () => {
    expect(code).toMatch(/iss_saida_rate: fracaoHash\(caso\.iss_saida_rate\)/)
  })
  it('row→motor injeta issSaida (molde rateDeNumeric do icms/ipi_saida_rate)', () => {
    expect(code).toMatch(/issSaida: rateDeNumeric\(row\.iss_saida_rate\)/)
  })
  it('payload emite a chave de coluna a partir do percentual humano (comportamental)', () => {
    const parsed = casoInputSchema.parse(RAW_SERVICO)
    const { p_caso } = montarPayloadCaso(parsed, parsed.componentes)
    expect(p_caso.iss_saida_rate).toBe('0.0500000000')
  })
})

describe('3a — seleção do catálogo SERVICO por natureza (3 VIAS)', () => {
  it('codigoCatalogoServico mapeia os 3 regimes pros códigos do seed 0327 (sem default genérico)', () => {
    expect(codigoCatalogoServico('SIMPLES')).toBe(PRECO_TRIBUTOS_CODE_SERVICO_SIMPLES)
    expect(codigoCatalogoServico('PRESUMIDO')).toBe(PRECO_TRIBUTOS_CODE_SERVICO_PRESUMIDO)
    expect(codigoCatalogoServico('REAL')).toBe(PRECO_TRIBUTOS_CODE_SERVICO_REAL)
    expect(PRECO_TRIBUTOS_CODE_SERVICO_PRESUMIDO).toBe('PRECIFICACAO-TRIBUTOS-SERVICO-PRESUMIDO')
    // regime fora do enum (texto do banco) → erro de domínio, nunca um código inventado
    expect(() => codigoCatalogoServico('Presumido' as RegimeVendedor)).toThrow(RegraTributoInvalida)
  })
  it('o run decide em 3 vias com servico PRIMEIRO (o fallback silencioso p/ comércio era a armadilha)', () => {
    const code = read('app/(app)/precificacao/_lib/precificacao-run.ts')
    expect(code).toMatch(/caso\.naturezas\.includes\('servico'\)\s*\n?\s*\? codigoCatalogoServico\(caso\.vendedor\.regime\)\s*\n?\s*: caso\.naturezas\.includes\('fabricacao'\)\s*\n?\s*\? codigoCatalogoIndustria\(caso\.vendedor\.regime\)\s*\n?\s*: codigoCatalogoComercio\(caso\.vendedor\.regime\)/)
  })
})

describe('3a — CasoEditor (serviço destravado, ISS condicional, servico_tomado ativo)', () => {
  const code = read('app/(app)/precificacao/_components/CasoEditor.tsx')

  it('as 3 naturezas estão na lista renderizada como checkbox (D1; mistas ficam pra zod)', () => {
    // A invariante "o checkbox não é bloqueado por natureza" (disabled depende SÓ de `ro`) tem guard
    // ÚNICO em s-precificacao-2a-app.test.ts — aqui provamos só que a 3ª natureza entrou na lista.
    expect(code).toMatch(/const NATUREZAS: Natureza\[\] = \['revenda', 'fabricacao', 'servico'\]/)
    expect(code).toMatch(/\{NATUREZAS\.map\(\(n\) => \(/)
  })
  it("'servico_tomado' entrou nos TIPOS_ATIVOS e a lista de futuros foi REMOVIDA (sem código morto)", () => {
    expect(code).toMatch(/TIPOS_ATIVOS: TipoComponente\[\] = \[\s*\n?\s*'mercadoria_revenda', 'insumo', 'servico_tomado',/)
    expect(code).not.toMatch(/TIPOS_FUTUROS/)
  })
  it('input novo ISS de saída com id prec-, renderizado SÓ com natureza servico', () => {
    expect(code).toMatch(/id="prec-iss-saida"/)
    // Correção da revisão: o gate virou a const `ehServico` — a MESMA condição governa a UI e o
    // payload (campo escondido que continua viajando polui o input_hash e pode virar linha de preço).
    expect(code).toMatch(/const ehServico = naturezas\.includes\('servico'\)/)
    expect(code).toMatch(/\{ehServico && \(\s*\n?\s*<div>[\s\S]*?prec-iss-saida[\s\S]*?<\/div>/)
    expect(code).toMatch(/rampa 2029-32 automática/)
  })
  it("montarRaw emite iss_saida SÓ no caso serviço (fora dele '0' — coluna NOT NULL da 0326)", () => {
    // A expectativa "SEMPRE" da 3a quebrou DE PROPÓSITO: o ISS de um caso que deixou de ser serviço
    // não pode continuar no payload (input_hash + risco de linha de preço).
    expect(code).toMatch(/iss_saida: ehServico \? issSaida\.trim\(\) : '0'/)
  })
  it('ICMS de saída SOME no caso serviço PURO — e o valor NÃO viaja no payload', () => {
    // Defeito real da revisão: o bloco do ICMS era incondicional. Num caso serviço o usuário via e
    // preenchia um campo que, acima do sublimite do Simples, volta como linha INCLUDED e infla o preço.
    // S4/§15.10 quebrou o gate DE PROPÓSITO: `!ehServico` também zerava o ICMS da MERCADORIA num caso
    // {revenda, servico}. O gate certo é ter mercadoria — no serviço PURO ehMercadoria é falso e o
    // comportamento da 3a é idêntico (some da tela e viaja '0').
    expect(code).toMatch(/\{ehMercadoria && \(\s*\n?\s*<div>[\s\S]*?id="prec-icms-saida"[\s\S]*?<\/div>/)
    expect(code).toMatch(/icms_saida: ehMercadoria \? icmsSaida\.trim\(\) : '0'/)
    expect(code).toMatch(/const ehMercadoria = naturezas\.includes\('revenda'\) \|\| naturezas\.includes\('fabricacao'\)/)
  })
  it('IS aparece TAMBÉM no caso serviço (o seed 0327 semeia a linha IS nos 3 sets de SERVIÇO)', () => {
    // Sem este campo no caso serviço a linha do catálogo morria filtrada em zero, sem o usuário poder
    // ativá-la. O IPI segue exclusivo da fabricação (serviço não destaca IPI, §14.2).
    expect(code).toMatch(/\{\(ehFabricacao \|\| ehServico\) && \(\s*\n?\s*<div>[\s\S]*?id="prec-is"[\s\S]*?<\/div>/)
    expect(code).toMatch(/is_rate: ehFabricacao \|\| ehServico \? isRate\.trim\(\) : '0'/)
    expect(code).toMatch(/Imposto Seletivo[^<]*serviços específicos/)
  })
  it('ISS no SIMPLES avisa que está dentro do DAS — COM a ressalva do sublimite', () => {
    // Sem a ressalva a dica seria falsa igual à do ICMS: acima do sublimite o ISS sai do DAS e volta ao preço.
    expect(code).toMatch(/No Simples o ISS está dentro do DAS[^<]*sublimite/)
  })
  it("picker: caso serviço TAMBÉM sugere tipo 'insumo' (material aplicado na prestação)", () => {
    expect(code).toMatch(/naturezas\.includes\('fabricacao'\) \|\| naturezas\.includes\('servico'\)\s*\n?\s*\? \{ tipoSugerido: 'insumo' as const \}/)
  })
})

describe('3a — NovoCasoForm (3ª natureza na criação)', () => {
  const code = read('app/(app)/precificacao/_components/NovoCasoForm.tsx')

  it("radio ganhou 'Serviço (prestação)' — e o default segue revenda", () => {
    expect(code).toMatch(/Serviço \(prestação\)/)
    expect(code).toMatch(/useState<NaturezaCriavel>\('revenda'\)/)
    expect(code).toMatch(/'revenda' \| 'fabricacao' \| 'servico'/)
  })
  it('serviço sugere Anexo III com a nota do Fator R (< 28% → Anexo V)', () => {
    expect(code).toMatch(/setAnexo\(n === 'servico' \? 'III' : n === 'fabricacao' \? 'II' : 'I'\)/)
    expect(code).toMatch(/Fator R &lt; 28% → Anexo V/)
  })
  it("caso serviço nasce com linha inicial 'mao_de_obra' (placeholder Mão de obra)", () => {
    expect(code).toMatch(/natureza === 'servico' \? 'Mão de obra \(edite\)'/)
    expect(code).toMatch(/natureza === 'servico' \? 'mao_de_obra'/)
  })
})

describe('3a — AC-306: a seção antiga de precificação FOI REMOVIDA', () => {
  it('PrecificacaoSection.tsx e precificacao-actions.ts NÃO existem mais', () => {
    expect(exists('app/(app)/planejamento-tributario/_components/PrecificacaoSection.tsx')).toBe(false)
    expect(exists('app/(app)/planejamento-tributario/precificacao-actions.ts')).toBe(false)
  })
  // Port: o módulo independente não tem o Planejamento Tributário — a "seção antiga" não pode voltar
  // porque a rota inteira não existe. O aviso-link da página de análise não tem equivalente aqui.
  it('o módulo independente não traz a rota do Planejamento Tributário', () => {
    expect(exists('app/(app)/planejamento-tributario')).toBe(false)
  })
})

describe('3a — engine e estilo', () => {
  it("ENGINE_VERSION segue bumpado (6i: 'preco-operacao-6i' — 1a/2a/3a/4a/5b/6g/6h antigos ficam distinguíveis)", () => {
    // Mesmo motivo da 3a, uma fatia adiante: o input_hash da S4 mudou para todo caso (enquadramento no
    // registro do caso), então o snapshot de um serviço PURO calculado na 3a tem de continuar
    // reconhecível como 3a. O guard acompanha o bump; o que ele protege é a distinguibilidade.
    // 5b (§17.8) estende isso ao caso em que o hash NÃO muda: 2027+ passou a sair da premissa do escritório e
    // 2029+ deixou de sair, então '4a' antes e depois da 5b são resultados diferentes com o mesmo
    // rótulo. O bump é o que impede esse empate no registro.
    // 6d: o DP-S3 pôs `pis_cofins_regime` no registro do caso — hash novo para todos, motor novo.
    // 6f/6g (CEATH): o número muda com a mesma entrada (bases legais; crédito do Real, ISS e ICMS-ST).
    // 6h (CEATH): emenda da revisão adversarial — regime da venda, crédito por tributo e o total da nota = soma.
    // 6i (CEATH): o total da nota fixo e o crédito do Simples por dentro pelo DAS (o número muda com a mesma entrada).
    expect(ENGINE_VERSION_PRECO_OPERACAO).toBe('preco-operacao-6i')
  })
  // Port: "cantos retos" (sistema de origem) → tokens de estado do design system InovaSala (sem paleta crua).
  it('design system: zero paleta crua do Tailwind nos arquivos tocados pela 3a', () => {
    for (const f of [
      'app/(app)/precificacao/_components/CasoEditor.tsx',
      'app/(app)/precificacao/_components/NovoCasoForm.tsx',
      'app/(app)/precificacao/_lib/validation.ts',
      'app/(app)/precificacao/_lib/precificacao-run.ts',
      'app/(app)/precificacao/_lib/types.ts',
      'lib/fiscal/fontes/preco-catalogo.ts',
    ]) {
      expect(read(f)).not.toMatch(/\b(?:bg|text|border)-(?:amber|red|emerald|green|zinc)-\d/)
    }
  })
})
