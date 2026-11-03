/**
 * Análise estática da UI da fatia 1b (picker "Adicionar da NF-e" + "Enviar XML" na tela do caso):
 * CasoEditor carrega o origem_ref_json no ESTADO e o devolve no salvar (AC-113 — a metade cliente do
 * round-trip selado em s-precificacao-1b-roundtrip.test.ts), abre o PickerNfeModal e converte
 * operação→linha pelo adapter puro; PickerNfeModal envia XML pela action e recarrega a lista por
 * props (router.refresh); a query do picker aplica o GATE da casa (só confirmadas contam — Sprint B)
 * e ignora versões arquivadas; a page busca e injeta entradasNfe. Molde: s-precificacao-1a-app.test.ts.
 */
import fs from 'fs'
import path from 'path'

const APP = path.join(__dirname, '../..')
const read = (p: string) => fs.readFileSync(path.join(APP, p), 'utf-8')
const exists = (p: string) => fs.existsSync(path.join(APP, p))

describe('1b — CasoEditor (botões do picker + round-trip do origem_ref_json no cliente)', () => {
  const code = read('app/(app)/precificacao/_components/CasoEditor.tsx')

  it("botões 'Adicionar da NF-e' e 'Enviar XML' existem (escondidos no modo leitura: dentro de podeEditar)", () => {
    expect(code).toMatch(/Adicionar da NF-e/)
    expect(code).toMatch(/Enviar XML/)
  })
  it('importa o adapter puro e converte operação → linha (origem nfe)', () => {
    expect(code).toMatch(/import \{ operacaoNfeParaComponente,.*\} from '\.\.\/_lib\/nfe-adapter'/)
    // S2/AC-207: a chamada ganhou o 2º arg (opts com tipoSugerido p/ caso fabricação) — expectativa ajustada
    expect(code).toMatch(/operacaoNfeParaComponente\(op, opts\)/)
    expect(code).toMatch(/function adicionarDaNfe\(ops: OperacaoNfeRow\[\]\)/)
  })
  it('LinhaComponente carrega origem_ref_json (o estado local não pode DESCARTAR a proveniência)', () => {
    const bloco = /interface LinhaComponente \{([\s\S]*?)\n\}/.exec(code)
    expect(bloco).not.toBeNull()
    expect(bloco![1]).toMatch(/origem_ref_json: Record<string, unknown>/)
  })
  it('linhaDeDTO copia o snapshot e novaLinha usa {} (linha manual não tem proveniência)', () => {
    expect(code).toMatch(/origem_ref_json: c\.origem_ref_json/)
    expect(code).toMatch(/origem_ref_json: \{\}/)
  })
  it('montarRaw EMITE origem_ref_json (AC-113 — sem isto o salvar apaga o snapshot na RPC)', () => {
    expect(code).toMatch(/origem_ref_json: l\.origem_ref_json/)
  })
  it('renderiza o PickerNfeModal com as props do picker', () => {
    expect(code).toMatch(/<PickerNfeModal/)
    expect(code).toMatch(/onAdicionar=\{adicionarDaNfe\}/)
    expect(code).toMatch(/focoUpload=\{pickerAberto === 'upload'\}/)
  })
})

describe('1b — PickerNfeModal (upload + lista de compras confirmadas)', () => {
  const arquivo = 'app/(app)/precificacao/_components/PickerNfeModal.tsx'

  it('existe, é client e usa o Modal local do módulo', () => {
    expect(exists(arquivo)).toBe(true)
    const code = read(arquivo)
    expect(code).toMatch(/^'use client'/)
    expect(code).toMatch(/from '\.\/Modal'/)
  })
  it('upload: input file só .xml e envio pela server action enviarXmlNfe', () => {
    const code = read(arquivo)
    expect(code).toMatch(/type="file"/)
    expect(code).toMatch(/accept="\.xml"/)
    expect(code).toMatch(/enviarXmlNfe\(casoId, fd\)/)
  })
  it('sucesso recarrega a lista por PROPS (router.refresh — a lista não é estado local do modal)', () => {
    const code = read(arquivo)
    expect(code).toMatch(/router\.refresh\(\)/)
  })
  it('operação já vinculada não entra de novo (checkbox desabilitado + badge)', () => {
    const code = read(arquivo)
    expect(code).toMatch(/vinculadas\.has\(op\.id\)/)
    expect(code).toMatch(/no caso/)
  })
  it('estado vazio orienta (enviar XML ou confirmar na análise) e truncado avisa', () => {
    const code = read(arquivo)
    expect(code).toMatch(/Nenhuma compra confirmada da empresa\. Envie um XML acima ou confirme operações na análise\./)
    expect(code).toMatch(/truncado &&/)
  })
})

describe('1b — queries (listarEntradasNfeDaEmpresa com o GATE da casa)', () => {
  const code = read('app/(app)/precificacao/_lib/queries.ts')

  it('exporta a leitura do picker', () => {
    expect(code).toMatch(/export async function listarEntradasNfeDaEmpresa/)
  })
  // Port: no módulo independente a compra pertence à EMPRESA (sem análise/versão) e nasce do XML que o
  // próprio usuário enviou — não há 'descartada' nem status_confirmacao (Tela de Gestão do sistema de origem), nem
  // versão arquivada. O gate que sobra é o fiscal: só ENTRADA, nunca cancelada, sempre da empresa.
  it('gate: só ENTRADAS da empresa, nunca canceladas', () => {
    expect(code).toMatch(/o\.empresa_id = \$1 and o\.direcao = 'entrada' and not o\.cancelada/)
  })
  it('dedup por NF+item é do BANCO (unique empresa_id+dedupe_key), não de um filtro em JS', () => {
    const mig = read('db/migrations/0003_compras_nfe.sql')
    expect(mig).toMatch(/constraint operacoes_fiscais_dedupe_uk unique \(empresa_id, dedupe_key\)/)
    expect(mig).toMatch(/on conflict \(empresa_id, dedupe_key\) do update/)
  })
})

describe('1b — page do caso injeta as entradas', () => {
  const code = read('app/(app)/precificacao/[casoId]/page.tsx')

  it('busca no RSC e passa entradasNfe ao CasoEditor', () => {
    expect(code).toMatch(/listarEntradasNfeDaEmpresa\(detalhe\.caso\.empresa_id\)/)
    expect(code).toMatch(/entradasNfe=\{entradasNfe\}/)
  })
})

describe('1b — anti-regressão de estilo (design system + ids prec-)', () => {
  const TOCADOS = [
    'app/(app)/precificacao/_components/CasoEditor.tsx',
    'app/(app)/precificacao/_components/PickerNfeModal.tsx',
    'app/(app)/precificacao/_components/Modal.tsx',
    'app/(app)/precificacao/_lib/queries.ts',
    'app/(app)/precificacao/[casoId]/page.tsx',
  ]

  // Port: "cantos retos" era a regra do design system de origem; a do InovaSala é usar só tokens de estado.
  it('nenhuma paleta crua do Tailwind (amber/red/emerald/green/zinc) nos arquivos novos/tocados', () => {
    for (const f of TOCADOS) {
      expect(read(f)).not.toMatch(/\b(?:bg|text|border)-(?:amber|red|emerald|green|zinc)-\d/)
    }
  })
  it("todo id= novo do picker começa com 'prec-' (namespace do módulo)", () => {
    const code = read('app/(app)/precificacao/_components/PickerNfeModal.tsx')
    const ids = Array.from(code.matchAll(/\bid="([^"]+)"/g)).map((m) => m[1])
    expect(ids.length).toBeGreaterThan(0)
    for (const id of ids) expect(id).toMatch(/^prec-/)
  })
})
