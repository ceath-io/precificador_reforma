/**
 * Análise estática da CAMADA DE APP da rota /precificacao (spec v2, fatia 1a — comércio manual):
 * actions ('use server', sem SQL escrito, gate precificacao:edit, Calculadora injetada), fiação das 3
 * funções SQL na run (banco por parâmetro, sem 'server-only', sem alíquota de produção hard-coded),
 * queries (server-only, cadastro de empresas do módulo), zod (condicionais do SIMPLES/objetivo) e format
 * (friendlyRpcError com TODOS os códigos; chips do design system). O comportamento vivo da run é
 * coberto por precificacao-run.test.ts (contra o PGlite).
 */
import fs from 'fs'
import path from 'path'

const APP = path.join(__dirname, '../..')
const read = (p: string) => fs.readFileSync(path.join(APP, p), 'utf-8')
const exists = (p: string) => fs.existsSync(path.join(APP, p))

describe('1a — server actions (/precificacao/actions.ts)', () => {
  const code = read('app/(app)/precificacao/actions.ts')

  it("é server action ('use server' na 1ª linha) e NUNCA escreve SQL (leitura/escrita ficam nas deps)", () => {
    expect(code).toMatch(/^'use server'/)
    expect(code).not.toMatch(/\.query\(|\bselect\s+[\w*]|\binsert\s+into\b|\bupdate\s+precificacao\./i)
  })
  it('exporta as 3 ações da fatia 1a', () => {
    expect(code).toMatch(/export async function salvarCaso/)
    expect(code).toMatch(/export async function recalcularCaso/)
    expect(code).toMatch(/export async function arquivarCaso/)
  })
  // Port: no sistema de origem o enviarXmlNfe usava a permissão em literal só para preservar a contagem de 3; aqui as 4
  // ações de escrita (salvar, recalcular, arquivar, enviar XML) usam a mesma const.
  it('todas as escritas gateiam por precificacao:edit — 4× requirePermission(PERM)', () => {
    const perms = code.match(/requirePermission\(PERM\)/g) ?? []
    expect(perms.length).toBe(4)
    expect(code).toMatch(/PERM\s*=\s*'precificacao:edit'/)
  })
  it('base do módulo e revalidação', () => {
    expect(code).toMatch(/BASE_PATH\s*=\s*'\/precificacao'/)
    expect(code).toMatch(/revalidatePath\(BASE_PATH\)/)
  })
  it('injeta a Calculadora oficial nas deps (aliqEfetivaIbsCbsSeparada, server-only fica AQUI)', () => {
    expect(code).toMatch(/from '@\/lib\/fiscal\/fontes\/precificacao'/)
    const injecoes = code.match(/criarDepsPrecificacao\(getDb\(\),\s*aliqEfetivaIbsCbsSeparada\)/g) ?? []
    expect(injecoes.length).toBe(2) // salvar + recalcular (arquivar não calcula)
  })
  it('usa o orquestrador do motor + engine version (snapshot NFR-002)', () => {
    expect(code).toMatch(/calcularColunas\(/)
    expect(code).toMatch(/ENGINE_VERSION_PRECO_OPERACAO/)
  })
  it('falha TOTAL da Calculadora NÃO perde o save (salva e avisa p/ recalcular)', () => {
    expect(code).toMatch(/falhaTotalDaCalculadora/)
    expect(code).toMatch(/Caso salvo\./)
    expect(code).toMatch(/recalcule mais tarde/)
  })

  // 15-set-2026: a falha total deixou de GRAVAR o snapshot. Antes, o resultado furado era persistido e
  // virava o "atual" — a tela só sabe ler o último —, enterrando o cálculo bom anterior, que continuava
  // no banco (append-only) e inalcançável. E o conselho da tela era "Recalcule", a ação que destruía a
  // vista boa. O teste prende a ORDEM: o gate vem ANTES do registrarResultado.
  it('falha TOTAL não GRAVA snapshot — o último resultado bom é preservado', () => {
    const iGate = code.indexOf('falhaTotalDaCalculadora(dto.anos)')
    const iGrava = code.indexOf('deps.registrarResultado(')
    expect(iGate).toBeGreaterThan(-1)
    expect(iGrava).toBeGreaterThan(-1)
    expect(iGate).toBeLessThan(iGrava)
    expect(code).toMatch(/naoGravado: true/)
    // e o aviso diz o que aconteceu com o resultado, não só que a API caiu
    expect(code).toMatch(/resultado anterior foi MANTIDO/)
  })
})

describe('1a — fiação das RPCs e provedores (_lib/precificacao-run.ts)', () => {
  const code = read('app/(app)/precificacao/_lib/precificacao-run.ts')

  it("NÃO importa 'server-only' e recebe o banco por PARÂMETRO (testável com PGlite)", () => {
    expect(code).not.toMatch(/import ['"]server-only['"]/)
    expect(code).toMatch(/export function criarDepsPrecificacao\(\s*\n?\s*db: Db/)
  })
  it('chama as 3 funções SQL precificacao.* com o ator como último parâmetro', () => {
    expect(code).toMatch(/select precificacao\.salvar_caso\(\$1::uuid, \$2::jsonb, \$3::jsonb, \$4::uuid\)[\s\S]*?\[casoId, JSON\.stringify\(p_caso\), JSON\.stringify\(p_componentes\), actor\]/)
    expect(code).toMatch(/select precificacao\.registrar_resultado\([\s\S]*?JSON\.stringify\(avisos\), actor\]/)
    expect(code).toMatch(/select precificacao\.arquivar_caso\(\$1::uuid, \$2::uuid\)[\s\S]*?\[casoId, actor\]/)
  })
  it('estrutura por data = catálogo de COMÉRCIO por regime (REQ-010) + resolvedor por vigência', () => {
    expect(code).toMatch(/codigoCatalogoComercio\(/)
    expect(code).toMatch(/carregarSetsPreco\(/)
    expect(code).toMatch(/resolverRegrasTributo\(/)
  })
  it('PIS/COFINS de hoje = fonte ÚNICA (parameter_set do regime); Simples da repartição da faixa', () => {
    expect(code).toMatch(/carregarTabelaPresumido\(db\)/)
    expect(code).toMatch(/carregarTabelaReal\(db\)/)
    expect(code).toMatch(/carregarTabelaSimples\(db\)/)
    expect(code).toMatch(/aliquotasSimplesPrecificacao\(/)
  })
  it('NENHUMA alíquota de produção hard-coded (nem em comentário)', () => {
    expect(code).not.toMatch(/0[.,]0365|0[.,]0925|3,65|9,25|0[.,]265/)
  })
  it('defaults da Calculadora são de CLASSIFICAÇÃO (cClassTrib/CST/município), injeção obrigatória', () => {
    expect(code).toMatch(/'000001'/)
    expect(code).toMatch(/'000'/)
    expect(code).toMatch(/'4204202'/)
    expect(code).toMatch(/Calculadora IBS\/CBS não injetada/)
  })
})

describe('1a — leitura (queries.ts server-only)', () => {
  const code = read('app/(app)/precificacao/_lib/queries.ts')

  it("é 'server-only' e lê pelo banco do servidor (getDb)", () => {
    expect(code).toMatch(/^import 'server-only'/)
    expect(code).toMatch(/from '@\/lib\/db\/server'/)
  })
  it('exporta as leituras da fatia 1a', () => {
    expect(code).toMatch(/export async function listarCasos/)
    expect(code).toMatch(/export async function getCasoDetalhe/)
    expect(code).toMatch(/export async function listarEmpresasParaPrecificacao/)
    expect(code).toMatch(/export function regimeInicialDaEmpresa/)
    expect(code).toMatch(/export async function sugerirIcmsSaida/)
  })
  // Port: o cadastro é do próprio módulo (precificacao.empresas). "Em carteira" virou a coluna `ativa`
  // (no sistema de origem era texto livre de situação, filtrado em JS). Os aliases mantêm os nomes que tela/PDF/XLSX leem.
  it('empresa: select ESTENDIDO (regime/UF/município/IBGE/IE) e só ATIVAS para caso novo', () => {
    expect(code).toMatch(/regime_tributario, uf as estado, municipio, ' \+\s*'municipio_ibge, inscricao_estadual, ativa'/)
    expect(code).toMatch(/razao_social as nome_empresa/)
    expect(code).toMatch(/from precificacao\.empresas where ativa order by lower\(razao_social\)/)
  })
  it('lista com limite/ordem e detalhe com último resultado (calculated_at desc, limit 1)', () => {
    // o filtro opcional por empresa (página da empresa) fica entre o from e o order by
    expect(code).toMatch(/from precificacao\.precificacao_casos\s+(?:where [^\n]+\s+)?order by updated_at desc\s+limit 500/)
    expect(code).toMatch(/where caso_id = \$1 order by calculated_at desc limit 1/)
  })
  it('sugestão de ICMS: catálogo ICMS-ALIQUOTAS-SC + aliquotaEsperadaIcms (direção saída; só sugestão)', () => {
    expect(code).toMatch(/ICMS_PARAMETER_SET_CODE/)
    expect(code).toMatch(/montarTabelaIcms\(/)
    expect(code).toMatch(/aliquotaEsperadaIcms\(/)
    expect(code).toMatch(/direcao:\s*'saida'/)
  })
  // Port: o cadastro do módulo já guarda o enum do motor (CHECK na migration 0001); o match continua EXATO
  // — qualquer outro valor vira null e a tela obriga a escolha.
  it('mapeia o regime cadastral → RegimeVendedor com match exato (fora do enum = null)', () => {
    expect(code).toMatch(/regimeTributario === 'SIMPLES' \|\| regimeTributario === 'PRESUMIDO' \|\| regimeTributario === 'REAL'/)
    expect(code).toMatch(/: null/)
  })
})

describe('1a — validação (validation.ts, zod)', () => {
  const code = read('app/(app)/precificacao/_lib/validation.ts')

  it('exporta os schemas e tipos inferidos', () => {
    expect(code).toMatch(/export const casoInputSchema/)
    expect(code).toMatch(/export const componenteInputSchema/)
    expect(code).toMatch(/export const casoIdSchema/)
    expect(code).toMatch(/export type CasoInput = z\.infer<typeof casoInputSchema>/)
    expect(code).toMatch(/export type ComponenteInput = z\.infer<typeof componenteInputSchema>/)
  })
  it('naturezas: PURA (1) exige uma das 3; MISTA (2-3) é destravada; repetida é barrada', () => {
    // S4 destravou as mistas — o guard "mistas rejeitadas" quebrou DE PROPÓSITO. A regra nova é
    // tri-partida: pura segue exigindo uma das 3 (a mensagem amigável antes do erro do motor),
    // mista passa (a decomposição é provada pelas PARCELAS, refinadas mais abaixo) e natureza
    // repetida cai — ela não cria item nenhum e só confundiria a decomposição.
    expect(code).toMatch(/const naturezasUnicas = Array\.from\(new Set\(v\.naturezas\)\)/)
    expect(code).toMatch(/const pura = naturezasUnicas\.length === 1 \? naturezasUnicas\[0\] : undefined/)
    expect(code).toMatch(/const misto = naturezasUnicas\.length > 1/)
    expect(code).toMatch(/!misto && pura !== 'revenda' && pura !== 'fabricacao' && pura !== 'servico'/)
    expect(code).toMatch(/naturezasUnicas\.length !== v\.naturezas\.length/)
  })
  it('condicionais do SIMPLES (anexo/RBT12/modo obrigatórios)', () => {
    expect(code).toMatch(/regime_vendedor === 'SIMPLES'/)
    expect(code).toMatch(/path: \['simples_anexo'\]/)
    expect(code).toMatch(/path: \['simples_rbt12'\]/)
    expect(code).toMatch(/path: \['simples_modo_reforma'\]/)
  })
  it('objetivo condiciona preco_hoje (keep_price) e lucro_alvo (keep_unit_profit)', () => {
    expect(code).toMatch(/objetivo === 'keep_price' && !v\.preco_hoje/)
    expect(code).toMatch(/objetivo === 'keep_unit_profit' && !v\.lucro_alvo/)
  })
  it('componentes: mínimo 1; tributo_nao_reformado exige alíquota; demais exigem valor > 0', () => {
    expect(code).toMatch(/z\.array\(componenteInputSchema\)\.min\(1/)
    expect(code).toMatch(/tipo === 'tributo_nao_reformado'/)
    expect(code).toMatch(/path: \['aliquota_rate'\]/)
    expect(code).toMatch(/path: \['valor_bruto'\]/)
  })
})

describe('1a — format.ts (labels, chips, erros das RPCs)', () => {
  const code = read('app/(app)/precificacao/_lib/format.ts')

  it('friendlyRpcError cobre TODOS os códigos das 3 RPCs da 0322', () => {
    for (const c of [
      'CASO_INVALIDO', 'COMPONENTES_INVALIDOS', 'CAMPO_OBRIGATORIO', 'REGIME_INVALIDO',
      'NATUREZA_OBRIGATORIA', 'NATUREZA_DESTINO_INVALIDA', 'CASO_NAO_ENCONTRADO', 'CASO_ARQUIVADO',
      'COLUNAS_INVALIDAS', 'AVISOS_INVALIDOS',
    ]) {
      expect(code).toContain(`${c}:`)
    }
    expect(code).toMatch(/export function friendlyRpcError\(code: string \| undefined \| null, campo\?: string \| null\)/)
    expect(code).toMatch(/CAMPO_OBRIGATORIO' && campo/)
  })
  it('labels dos enums da fatia 1a', () => {
    for (const l of [
      'REGIME_LABEL', 'NATUREZA_LABEL', 'TIPO_COMPONENTE_LABEL', 'FORNECEDOR_REGIME_LABEL',
      'REGIME_ITEM_LABEL', 'OBJETIVO_LABEL', 'CLIENTE_TIPO_LABEL', 'STATUS_CASO_LABEL',
    ]) {
      expect(code).toMatch(new RegExp(`export const ${l}`))
    }
    expect(code).toMatch(/export function fmtBRL/)
    expect(code).toMatch(/export function fmtPct/)
  })
  // Port: "cantos retos" (sistema de origem) → o chip é o `selo` do design system InovaSala, sem paleta crua.
  it('chips usam o selo do design system (sem paleta crua do Tailwind)', () => {
    expect(code).toMatch(/cls: 'selo selo-ok'/)
    expect(code).not.toMatch(/\b(?:bg|text|border)-(?:amber|red|emerald|green|zinc)-\d/)
  })
})

describe('1a — UI existe (/precificacao)', () => {
  it('layout com gate de rota (:read → redirect)', () => {
    const code = read('app/(app)/precificacao/layout.tsx')
    expect(code).toMatch(/requirePermission\('precificacao:read'\)/)
    expect(code).toMatch(/redirect\('\/login'\)/)
  })
  it('lista usa listarCasos + can() e é force-dynamic', () => {
    const code = read('app/(app)/precificacao/page.tsx')
    expect(code).toMatch(/export const dynamic = 'force-dynamic'/)
    expect(code).toMatch(/listarCasos\(/)
    expect(code).toMatch(/can\('precificacao:edit'\)/)
  })
  it('novo/ redireciona sem permissão e renderiza o form', () => {
    const code = read('app/(app)/precificacao/novo/page.tsx')
    expect(code).toMatch(/can\('precificacao:edit'\)/)
    expect(code).toMatch(/redirect\('\/precificacao'\)/)
    expect(code).toMatch(/NovoCasoForm/)
  })
  it('[casoId] usa getCasoDetalhe + notFound e renderiza o CasoEditor', () => {
    const code = read('app/(app)/precificacao/[casoId]/page.tsx')
    expect(code).toMatch(/getCasoDetalhe\(/)
    expect(code).toMatch(/notFound\(\)/)
    expect(code).toMatch(/CasoEditor/)
  })
  it('CasoEditor é client, chama as actions e usa ids prec-', () => {
    const code = read('app/(app)/precificacao/_components/CasoEditor.tsx')
    expect(code).toMatch(/^'use client'/)
    expect(code).toMatch(/salvarCaso|recalcularCaso/)
    expect(code).toMatch(/id="prec-/)
  })
  it('ICMS de saída (com "Sugerir" e a dica do Simples) segue na tela do COMÉRCIO', () => {
    // Anti-regressão da 1a: a S3 escondeu o bloco no caso SERVIÇO (o prestador não é contribuinte de
    // ICMS). S4/§15.10 quebrou este guard DE PROPÓSITO: o gate `!ehServico` zerava o ICMS da MERCADORIA
    // num caso {revenda, servico}. Quem habilita o ICMS é ter mercadoria — e todo caso comércio/
    // indústria (puro ou misto) continua vendo o campo, que é o que esta anti-regressão protege.
    const code = read('app/(app)/precificacao/_components/CasoEditor.tsx')
    expect(code).toMatch(/const ehServico = naturezas\.includes\('servico'\)/)
    expect(code).toMatch(/const ehMercadoria = naturezas\.includes\('revenda'\) \|\| naturezas\.includes\('fabricacao'\)/)
    expect(code).toMatch(/\{ehMercadoria && \(\s*\n?\s*<div>[\s\S]*?id="prec-icms-saida"[\s\S]*?onClick=\{onSugerirIcms\}/)
    expect(code).toMatch(/No Simples o ICMS está dentro do DAS — este campo é ignorado\./)
    expect(code).toMatch(/icms_saida: ehMercadoria \? icmsSaida\.trim\(\) : '0'/)
  })
  it('o cabeçalho do sistema tem o item /precificacao', () => {
    const code = read('components/shell/Cabecalho.tsx')
    expect(code).toMatch(/href: '\/precificacao'/)
  })
  // Port: "cantos retos" (sistema de origem) → tokens de estado do design system InovaSala (sem paleta crua).
  it('design system: zero paleta crua do Tailwind na rota', () => {
    for (const f of [
      'app/(app)/precificacao/page.tsx', 'app/(app)/precificacao/novo/page.tsx',
      'app/(app)/precificacao/[casoId]/page.tsx', 'app/(app)/precificacao/_components/CasoEditor.tsx',
      'app/(app)/precificacao/_components/NovoCasoForm.tsx', 'app/(app)/precificacao/_components/Modal.tsx',
    ]) {
      expect(read(f)).not.toMatch(/\b(?:bg|text|border)-(?:amber|red|emerald|green|zinc)-\d/)
    }
  })
  it('action sugerirIcms: gate :read, zod, delega à query (sem SQL nas actions)', () => {
    const code = read('app/(app)/precificacao/actions.ts')
    expect(code).toMatch(/export async function sugerirIcms/)
    expect(code).toMatch(/requirePermission\('precificacao:read'\)/)
    expect(code).toMatch(/sugerirIcmsSaida\(/)
    expect(code).not.toMatch(/\.query\(/)
  })
})

describe('1a — types.ts (DTOs de strings; sem server-only)', () => {
  it('existe, não é server-only e exporta as famílias Row/DTO', () => {
    expect(exists('app/(app)/precificacao/_lib/types.ts')).toBe(true)
    const code = read('app/(app)/precificacao/_lib/types.ts')
    expect(code).not.toMatch(/import ['"]server-only['"]/)
    for (const t of [
      'CasoRow', 'ComponenteRow', 'ResultadoRow', 'EmpresaPrecificacaoPick', 'CasoDTO', 'ComponenteDTO',
      'ColunaDTO', 'ResultadoDTO', 'CasoDetalhe', 'CasoListItem', 'StatusCaso', 'SimplesAnexo',
    ]) {
      expect(code).toMatch(new RegExp(`export (interface|type) ${t}`))
    }
  })
})
