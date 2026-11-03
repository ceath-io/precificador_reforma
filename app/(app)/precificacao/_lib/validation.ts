// Validação de entrada (zod) — usada nas server actions ANTES de tocar o motor/banco.
// Molde: planejamento-tributario/_lib/validation.ts. A zod é a PRIMEIRA linha (forma/enum/obrigatórios);
// a RPC 0322 é a última (CHECKs + regras de negócio). Convenções da fronteira (actions.ts do módulo):
//   • dinheiro chega como STRING ('1000.50' ou '1000,50' — sem separador de milhar);
//   • percentuais chegam como STRING pt-BR do jeito que o humano digita ('5', '3,65', '100') e são
//     convertidos NO SERVIDOR com parseValorBrl → percentParaRate (precificacao-run.ts) — a zod só barra
//     vazio/lixo grosseiro, o parse fino rejeita com mensagem amigável na action.
// S4 (operações mistas): as naturezas deixam de ser só PURAS. Uma mista não é "um caso de natureza
// mista" — são N operações puras vendidas na mesma nota (§15.0), e é a lista de PARCELAS (os itens do
// orçamento, em R$) que prova a decomposição. O gatilho de tudo o que é "por item" é HAVER ITENS, nunca
// a contagem de naturezas (§15.3 — duas mercadorias de NCM/ST diferentes são dois itens de UMA
// natureza): preço e lucro-alvo POR ITEM conforme o objetivo (§15.1 — a repartição da receita é DADO,
// jamais derivada do custo) e ao menos um item por natureza declarada. Os dois campos que dependem da
// MISTURA de fato — o enquadramento (§15.2, só quando serviço encontra mercadoria) e o anexo do Simples
// por item (§15.6) — são cobrados pelas naturezas DOS ITENS, o mesmo predicado do motor e da RPC.
// A regra que costura tudo: AUSÊNCIA ≠ ZERO. Campo em branco na parcela viaja NULL até a coluna e o
// motor herda do caso; nenhuma camada troca null por 0 no caminho.
import { z } from 'zod'

const MONEY_RE = /^\d{1,15}([.,]\d{1,2})?$/

/** Valor monetário obrigatório (sem separador de milhar; vírgula ou ponto como decimal). */
const valorMonetario = z.string().trim().regex(MONEY_RE, 'Valor monetário inválido (use ex.: 1000.50)')

/** Valor monetário opcional: ''/null/undefined → null; quando presente, valida o formato. */
const valorMonetarioOpcional = z
  .string()
  .trim()
  .nullish()
  .transform((s) => (s ? s : null))
  .refine((s) => s === null || MONEY_RE.test(s), 'Valor monetário inválido (use ex.: 1000.50)')

/** Texto opcional: ''/null/undefined → null. */
const textoOpcional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((s) => (s ? s : null))

/** Percentual como o humano digita ('5', '3,65', '100'); '' → default. Conversão fina no servidor. */
const percentualStr = (def: string) =>
  z
    .string()
    .trim()
    .max(20)
    .refine((s) => s === '' || /^\d{1,3}([.,]\d+)?$/.test(s), 'Percentual inválido (use ex.: 5 ou 3,65)')
    .refine((s) => s === '' || parseFloat(s.replace(',', '.')) <= 100, 'Percentual deve ser ≤ 100')
    .transform((s) => (s === '' ? def : s))
    .default(def)

/** Percentual OPCIONAL (parcela): ''/null → null — e o NULL segue NULL até a coluna (nullable, sem
 *  default, na 0328), onde o motor faz `parcela.X ?? caso.X`. AUSÊNCIA ≠ ZERO: null = "usa a do caso",
 *  '0' = isento NESTE item. Nenhuma camada pode trocar o null por 0 no caminho — foi o que fazia um
 *  item com o campo em branco ser precificado a 0% (§15.0: 19.559,90 no lugar de 26.617,30). */
const percentualStrOpcional = z
  .string()
  .trim()
  .max(20)
  .nullish()
  .transform((s) => (s == null || s === '' ? null : s))
  .refine((s) => s === null || /^\d{1,3}([.,]\d+)?$/.test(s), 'Percentual inválido (use ex.: 5 ou 3,65)')
  .refine((s) => s === null || parseFloat(s.replace(',', '.')) <= 100, 'Percentual deve ser ≤ 100')

const naturezaEnum = z.enum(['revenda', 'fabricacao', 'servico'])
const anexoEnum = z.enum(['I', 'II', 'III', 'IV', 'V'])
/**
 * §22 (DP-S3): os dois valores INFORMADOS. A ausência (`null`) é o terceiro estado e não entra no enum —
 * ela significa "ninguém respondeu", e é o que mantém o aviso do §21 na tela.
 */
const pisCofinsRegimeEnum = z.enum(['cumulativo', 'nao_cumulativo'])

const enquadramentoMistoEnum = z.enum([
  'bases_separadas_lc116_ressalva', 'contratos_autonomos', 'icms_total', 'iss_total',
])

// ── Parcela = ITEM do orçamento (§15.3) ──────────────────────────────────────────────────────────
// NÃO é "uma parcela por natureza": duas mercadorias com NCM/ST diferentes são DUAS parcelas, cada uma
// com a sua alíquota. A identidade é a `ordem` (chave (caso_id, ordem) na tabela) — sem teto de 3.
export const parcelaInputSchema = z.object({
  id: z.string().uuid().optional(), // informativo: a RPC substitui o conjunto inteiro (molde componente)
  ordem: z.number().int().min(0, 'Ordem inválida').max(998),
  natureza: naturezaEnum,
  descricao: z.string().trim().min(1, 'Informe a descrição do item do orçamento').max(200),
  // keep_price: preço econômico DO ITEM, transcrito da proposta (nunca percentual, nunca rateio do custo)
  preco_hoje: valorMonetarioOpcional,
  // keep_unit_profit: lucro-alvo DO ITEM — simétrico ao preço e pela MESMA razão (§15.1): o alvo de
  // lucro é dado do orçamento, item a item. Obrigatório em toda parcela nesse objetivo (refine abaixo).
  lucro_alvo: valorMonetarioOpcional,
  // alíquotas de saída DA PARCELA (percentuais pt-BR); em branco = herda a do caso
  icms_saida: percentualStrOpcional,
  iss_saida: percentualStrOpcional,
  ipi_saida: percentualStrOpcional,
  is_rate: percentualStrOpcional,
  simples_anexo: anexoEnum.nullish().transform((v) => v ?? null),
  lc116_subitem: textoOpcional(20),
  // 4b: 'orcamento'/'contabil' são as fontes que o Mauro nomeou; a 4a grava só 'manual'
  origem: z.enum(['manual', 'orcamento', 'contabil']).default('manual'),
  origem_ref_json: z.record(z.unknown()).nullish().transform((v) => v ?? {}),
  observacao: textoOpcional(1000),
})

export type ParcelaInput = z.infer<typeof parcelaInputSchema>

// ── Componente de custo (§3.2, D2 — linha MARCADA pelo usuário) ───────────────────────────────────
export const componenteInputSchema = z
  .object({
    id: z.string().uuid().optional(), // informativo: a RPC substitui o conjunto inteiro
    descricao: z.string().trim().min(1, 'Informe a descrição da linha de custo').max(200),
    tipo: z.enum([
      'mercadoria_revenda', 'insumo', 'mao_de_obra', 'servico_tomado',
      'despesa_direta', 'rateio_indireto', 'tributo_nao_reformado',
    ]),
    // ausente/vazia = todas as naturezas do caso (default da RPC)
    natureza_destino: z
      .array(naturezaEnum)
      .max(3)
      .nullish()
      .transform((v) => (v && v.length > 0 ? v : null)),
    origem: z.enum(['nfe', 'manual']).default('manual'),
    operacao_fiscal_id: z
      .string()
      .uuid()
      .nullish()
      .transform((v) => v ?? null),
    // snapshot de proveniência da NF — passthrough OPACO até a RPC (AC-113): descartá-lo aqui fazia o
    // re-salvar gravar '{}' e apagar a referência da NF; ausente → {} (= sem snapshot, contrato da 0322)
    origem_ref_json: z.record(z.unknown()).nullish().transform((v) => v ?? {}),
    fornecedor_regime: z.enum(['REGULAR', 'SIMPLES_POR_DENTRO', 'SIMPLES_POR_FORA']).default('REGULAR'),
    regime_item: z.enum(['normal', 'st', 'monofasico', 'isento']).default('normal'),
    quantidade: textoOpcional(40), // informativa (valor_bruto já é o total da linha)
    valor_bruto: valorMonetario,
    // tributos DESTACADOS na compra (digitados na 1a; da NF-e na 1b). Ausente ≠ zero.
    tributos: z
      .object({
        icms: valorMonetarioOpcional,
        icms_st: valorMonetarioOpcional,
        pis: valorMonetarioOpcional,
        cofins: valorMonetarioOpcional,
        ipi: valorMonetarioOpcional,
      })
      .default({}),
    // só tributo_nao_reformado: % sobre o preço (BR-103) — string pt-BR ('2,28')
    aliquota_rate: textoOpcional(20),
    com_ibscbs: z.boolean().default(false), // só despesa_direta (§4.2)
    creditavel_hoje_override: z
      .boolean()
      .nullish()
      .transform((v) => v ?? null),
    creditavel_reforma_override: z
      .boolean()
      .nullish()
      .transform((v) => v ?? null),
    observacao: textoOpcional(1000),
  })
  .superRefine((c, ctx) => {
    if (c.tipo === 'tributo_nao_reformado') {
      // BR-103: a carga vem da alíquota; o valor da linha é 0
      if (!c.aliquota_rate) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['aliquota_rate'],
          message: 'Informe a alíquota (%) do tributo não reformado.',
        })
      }
    } else {
      const n = parseFloat(c.valor_bruto.replace(',', '.'))
      if (!(n > 0)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['valor_bruto'],
          message: 'Informe o valor da linha (maior que zero).',
        })
      }
    }
  })

export type ComponenteInput = z.infer<typeof componenteInputSchema>

// ── Caso de precificação (§3.1) ───────────────────────────────────────────────────────────────────
export const casoInputSchema = z
  .object({
    empresa_id: z.string().uuid('Selecione uma empresa'),
    regime_vendedor: z.enum(['SIMPLES', 'PRESUMIDO', 'REAL']),
    // só SIMPLES (refine abaixo)
    simples_anexo: z
      .enum(['I', 'II', 'III', 'IV', 'V'])
      .nullish()
      .transform((v) => v ?? null),
    simples_rbt12: valorMonetarioOpcional,
    simples_modo_reforma: z
      .enum(['por_dentro', 'por_fora'])
      .nullish()
      .transform((v) => v ?? null),
    nome: z.string().trim().min(1, 'Informe o nome do produto').max(200),
    descricao: textoOpcional(1000),
    unidade: textoOpcional(40),
    naturezas: z.array(naturezaEnum).min(1, 'Marque ao menos uma natureza').max(3),
    // insumos da Calculadora (defaults aplicados na run: '000001' / '000' / '4204202')
    ncm: textoOpcional(20),
    nbs: textoOpcional(20),
    cclasstrib: textoOpcional(20),
    cst_ibscbs: textoOpcional(10),
    municipio_ibge: textoOpcional(10),
    // matriz comercial (percentuais pt-BR: '5' = 5%)
    comissao: percentualStr('0'),
    taxa_financeira: percentualStr('0'),
    rateio_fixas: percentualStr('0'),
    margem_alvo: percentualStr('0'),
    objetivo: z.enum(['keep_margin_percent', 'keep_price', 'keep_unit_profit']).default('keep_margin_percent'),
    preco_hoje: valorMonetarioOpcional,
    lucro_alvo: valorMonetarioOpcional,
    cliente_tipo: z.enum(['b2b', 'b2c']).default('b2b'),
    cliente_regime: z.enum(['REGULAR', 'SIMPLES']).default('REGULAR'),
    cliente_credita_pis_cofins: z.boolean().default(false),
    cliente_uf: z
      .string()
      .trim()
      .toUpperCase()
      .nullish()
      .transform((s) => (s ? s : null))
      .refine((s) => s === null || /^[A-Z]{2}$/.test(s), 'UF inválida (ex.: SC)'),
    // ICMS da saída HOJE (percentual pt-BR; pré-sugerido por sugerirIcmsSaida; ignorado no SIMPLES)
    icms_saida: percentualStr('0'),
    // S2 (§13.3): IPI da saída POR FORA (HOJE/2026) — indústria; 0 = não incide (comércio manda o default)
    ipi_saida: percentualStr('0'),
    // S2 (§13.3): Imposto Seletivo 2027+ — 0 = não sujeito (a alíquota absorveu a flag `sujeito_is`)
    is_rate: percentualStr('0'),
    // S3 (§14.3): ISS da saída INCLUDED (percentual pt-BR; alíquota municipal 2-5%) — serviço; a rampa
    // 2029-32 é do catálogo (nunca aplicada no input); comércio/indústria mandam o default '0'
    iss_saida: percentualStr('0'),
    // fração de IBS/CBS creditável com Simples por dentro (percentual: '100' = cheia; CGSN pendente)
    credito_comprador: percentualStr('100'),
    // DP-2: fração da desoneração repassada no preço ('100' = repasse integral)
    repasse_fornecedor: percentualStr('100'),
    anos_ref: z
      .array(z.number().int().min(2026, 'Ano fora da transição').max(2033, 'Ano fora da transição'))
      .min(1)
      .max(8)
      .default([2027, 2033]),
    componentes: z.array(componenteInputSchema).min(1, 'Adicione ao menos um componente de custo').max(200),
    // S4 (§15.3): os ITENS DO ORÇAMENTO. Vazio = caso PURO (1a/2a/3a). Sem teto de 3 ("teremos de tudo").
    parcelas: z.array(parcelaInputSchema).max(50, 'Máximo de 50 itens no orçamento').default([]),
    // S4 (§15.2): sem default — o sistema PERGUNTA (obrigatório no refine quando serviço se mistura a
    // revenda/fabricação); os valores icms_total/iss_total colapsam o caso numa natureza pura.
    enquadramento_misto: enquadramentoMistoEnum.nullish().transform((v) => v ?? null),
    // §22 (DP-S3): SEM default — ausência é "não informado", que é diferente de 'nao_cumulativo'. O
    // motor calcula igual nos dois, mas só na ausência o aviso continua cobrando a resposta.
    pis_cofins_regime: pisCofinsRegimeEnum.nullish().transform((v) => v ?? null),
  })
  .superRefine((v, ctx) => {
    // S4 — o caso pode ser PURO (1 natureza: o caminho da 1a/2a/3a, intocado) ou MISTO (2-3). A
    // natureza repetida continua barrada: ela não cria item nenhum, só confunde a decomposição.
    const naturezasUnicas = Array.from(new Set(v.naturezas))
    const pura = naturezasUnicas.length === 1 ? naturezasUnicas[0] : undefined
    const misto = naturezasUnicas.length > 1
    // O que decide DECOMPOR é haver ITENS DE ORÇAMENTO — nunca a contagem de naturezas (§15.3). É o mesmo
    // predicado do motor (`temItensDeOrcamento`), da run e da RPC; quando esta camada decidia por
    // "2+ naturezas", duas mercadorias de NCM/ST diferentes eram salvas com o preço DIGITADO no caso
    // enquanto o motor as decompunha pela Σ — dois totais para a mesma nota.
    const temItens = v.parcelas.length > 0
    if (naturezasUnicas.length !== v.naturezas.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['naturezas'],
        message: 'Há natureza repetida na operação — marque cada uma uma única vez.',
      })
    }
    if (!misto && pura !== 'revenda' && pura !== 'fabricacao' && pura !== 'servico') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['naturezas'],
        message: 'Marque a natureza da operação: "revenda" (comércio), "fabricação" (indústria) ou "serviço" (prestação).',
      })
    }
    if (v.regime_vendedor === 'SIMPLES') {
      if (!v.simples_anexo) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['simples_anexo'], message: 'Informe o anexo do Simples.' })
      }
      if (!v.simples_rbt12) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['simples_rbt12'], message: 'Informe a RBT12 do Simples.' })
      }
      if (!v.simples_modo_reforma) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['simples_modo_reforma'],
          message: 'Escolha o modo do Simples na reforma (por dentro ou por fora).',
        })
      }
    }
    // HAVENDO ITENS, o preço e o lucro-alvo do CASO são DERIVADOS (Σ dos itens, na RPC) — quem tem de
    // vir preenchido é o de cada item, no refine das parcelas abaixo. Cobrar os dois seria pedir para
    // conciliar. O gate é TER ITENS, o mesmo da RPC e do motor: com natureza única e N itens (duas
    // mercadorias de NCM diferente, §15.3) o caso também deriva.
    // Sem este `!temItens` no lucro, um item sem alvo disparava PRIMEIRO o erro do CASO ("Informe o
    // lucro unitário-alvo…") — apontando um campo que, com itens na tela, nem é editável: beco sem
    // saída. Agora o único issue é o do ITEM, que diz qual item preencher.
    if (v.objetivo === 'keep_price' && !v.preco_hoje && !temItens) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['preco_hoje'],
        message: 'Informe o preço de hoje para o objetivo "manter o preço".',
      })
    }
    if (v.objetivo === 'keep_unit_profit' && !v.lucro_alvo && !temItens) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['lucro_alvo'],
        message: 'Informe o lucro unitário-alvo para o objetivo "manter o lucro".',
      })
    }
    // natureza-destino ⊆ naturezas do caso (§3.2) — feedback antes da RPC (NATUREZA_DESTINO_INVALIDA)
    const naturezasDoCaso = new Set(v.naturezas)
    v.componentes.forEach((c, i) => {
      if (c.natureza_destino && !c.natureza_destino.every((n) => naturezasDoCaso.has(n))) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['componentes', i, 'natureza_destino'],
          message: 'A natureza-destino da linha precisa estar entre as naturezas do caso.',
        })
      }
    })

    // ── S4 — os itens do orçamento (espelha PARCELA_INVALIDA/PARCELA_SEM_PRECO/NATUREZA_SEM_PARCELA
    //    e ENQUADRAMENTO_OBRIGATORIO da RPC, com a mensagem amigável ANTES do erro do banco) ──────
    const ordensVistas = new Set<number>()
    v.parcelas.forEach((p, i) => {
      if (!naturezasDoCaso.has(p.natureza)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['parcelas', i, 'natureza'],
          message: 'A natureza do item precisa estar entre as naturezas da operação.',
        })
      }
      if (ordensVistas.has(p.ordem)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['parcelas', i, 'ordem'],
          message: 'Há dois itens do orçamento com a mesma ordem.',
        })
      }
      ordensVistas.add(p.ordem)
      // §15.1: com "manter o preço" a repartição da RECEITA é DADO — o contador transcreve o valor de
      // cada item da proposta. Sem isso ela viraria função do custo, que é exatamente o que o Mauro
      // proíbe ("são itens separados lançados no orçamento… ocorre de verdade"). A regra vale para
      // QUALQUER item (é o PARCELA_SEM_PRECO da RPC, que não olha se o caso é misto).
      if (v.objetivo === 'keep_price' && !p.preco_hoje) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['parcelas', i, 'preco_hoje'],
          message: 'Informe o preço deste item do orçamento (o objetivo é "manter o preço").',
        })
      }
      // SIMÉTRICO ao preço, e pelo mesmo motivo: o lucro-alvo é dado do orçamento, não derivação. Sem
      // o valor POR ITEM, `casoDaParcela` trocaria o alvo do caso pelo da parcela sem ter um, e o
      // cálculo morria em OBJETIVO_SEM_PARAMETRO — erro de motor no lugar de um campo a preencher.
      if (v.objetivo === 'keep_unit_profit' && !p.lucro_alvo) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['parcelas', i, 'lucro_alvo'],
          message: 'Informe o lucro-alvo deste item do orçamento (o objetivo é "manter o lucro").',
        })
      }
    })

    // Cobertura natureza × item — cobrado assim que HÁ ITENS (espelha o NATUREZA_SEM_PARCELA da RPC) e
    // também no misto SEM item nenhum: aí não há o que decompor, e o caso de natureza mista morreria no
    // `resolverEixo` do motor (que só aceita eixo puro). Melhor barrar aqui, com o nome da natureza.
    const naturezasComItem = new Set(v.parcelas.map((p) => p.natureza))
    if (misto || temItens) {
      for (const n of naturezasUnicas) {
        if (!naturezasComItem.has(n)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['parcelas'],
            message: `A operação tem a natureza "${n}" marcada, mas nenhum item do orçamento com ela — adicione o item ou desmarque a natureza.`,
          })
        }
      }
    }

    // §15.2: mista NÃO implica repartir. Separar bases só é lícito com serviço da lista da LC 116 COM
    // ressalva; fora disso a operação tem UMA base (ICMS ou ISS sobre o total). O sistema não
    // classifica — pergunta, e registra a resposta (é a defesa em fiscalização). O DOMÍNIO da pergunta é
    // serviço encontrando mercadoria ENTRE OS ITENS — o mesmo predicado do motor, da RPC e da tela.
    const temServico = naturezasComItem.has('servico')
    const temMercadoria = naturezasComItem.has('revenda') || naturezasComItem.has('fabricacao')
    if (temServico && temMercadoria) {
      if (!v.enquadramento_misto) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['enquadramento_misto'],
          message: 'Escolha o enquadramento da operação mista: bases separadas (LC 116 com ressalva), contratos autônomos, ICMS sobre o total ou ISS sobre o total.',
        })
      }
    } else if (v.enquadramento_misto) {
      // FORA do domínio o enquadramento não governa nada — e 'icms_total'/'iss_total' colapsariam o caso
      // numa natureza só. A zod RECUSA (o humano vê que a escolha ficou órfã); a RPC anula por baixo e o
      // motor ignora com aviso, para o dado antigo seguir calculável. Cada camada no seu papel.
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['enquadramento_misto'],
        message: 'O enquadramento só vale quando a nota tem item de serviço E item de mercadoria — remova a escolha ou ajuste os itens.',
      })
    }

    // §15.6 — SIMPLES com receitas de naturezas DIFERENTES: o anexo é POR RECEITA (segregação por
    // atividade, LC 123 art. 18 §4º). Herdar o anexo do CASO aqui é sempre errado em ao menos um item:
    // num comércio Anexo I que vende serviço na mesma nota, a instalação seria tributada no Anexo I.
    // Como a herança silenciosa não tem desfecho certo (diferente da alíquota, onde "usa a do caso" é
    // uma resposta legítima), o sistema PERGUNTA — mesma disciplina do enquadramento do §15.2. Itens de
    // uma natureza SÓ não perguntam nada: aí o anexo do caso é a resposta certa para todos.
    if (v.regime_vendedor === 'SIMPLES' && naturezasComItem.size > 1) {
      v.parcelas.forEach((p, i) => {
        if (!p.simples_anexo) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['parcelas', i, 'simples_anexo'],
            message: 'No Simples com operação mista, informe o anexo DESTE item (a segregação por atividade é por receita — LC 123 art. 18 §4º).',
          })
        }
      })
    }
  })

export type CasoInput = z.infer<typeof casoInputSchema>

/** Id de caso vindo do client (recalcular/arquivar). */
export const casoIdSchema = z.string().uuid('Caso inválido')
