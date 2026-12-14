'use server'

// ──────────────────────────────────────────────────────────────────────────────
// Server Actions da rota /precificacao (spec v2 §7/§8 — fatia 1a, comércio).
// Padrão da casa: requirePermission no topo (NUNCA lança pro cliente) → zod na borda → funções SQL
// via deps (_lib/precificacao-run.ts, banco por parâmetro — nenhuma query escrita aqui: leitura e
// escrita ficam nas deps/funções SQL) → motor puro (calcularColunas) → snapshot
// (registrar_resultado; recomputar = NOVA linha) → revalidatePath. DTO de STRINGS na fronteira — bigint/
// Money/Rate nunca cruzam. A Calculadora oficial é INJETADA nas deps (aliqEfetivaIbsCbsSeparada,
// server-only) — falha TOTAL dela NÃO perde o save: o caso fica salvo e o usuário recalcula depois.
// ──────────────────────────────────────────────────────────────────────────────

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { requirePermission } from '@/lib/auth'
import { getDb } from '@/lib/db/server'
import { ValorInvalido } from '@/lib/fiscal/motor/parse-valor-brl'
import {
  calcularColunas, ENGINE_VERSION_PRECO_OPERACAO,
} from '@/lib/fiscal/motor/preco-operacao/colunas'
import { aliqEfetivaIbsCbsSeparada } from '@/lib/fiscal/fontes/precificacao'
import { friendlyRpcError } from './_lib/format'
import { sugerirIcmsSaida } from './_lib/queries'
import { casoIdSchema, casoInputSchema } from './_lib/validation'
import {
  colunasParaDTO, criarDepsPrecificacao, falhaTotalDaCalculadora, inputHashDoCaso, mapearCasoParaMotor,
  mapearComponentes, valorString, type DepsPrecificacao,
} from './_lib/precificacao-run'
import { ErroUploadXml, processarUploadXmlNfe, type ResultadoUploadXml } from './_lib/nfe-upload-run'
import type { CasoRow, ResultadoDTO } from './_lib/types'

const BASE_PATH = '/precificacao'
const PERM = 'precificacao:edit'

// Diz o que ACONTECEU com o resultado, não só que a API falhou: como o snapshot furado deixou de ser
// gravado, o cálculo anterior continua na tela — e o usuário precisa saber disso, senão lê os números
// antigos achando que são os novos.
const MSG_CALCULADORA_INDISPONIVEL =
  'Caso salvo. A Calculadora oficial da Receita não respondeu aos anos da reforma, '
  + 'então o resultado anterior foi MANTIDO — recalcule mais tarde.'

function revalidar(casoId?: string | null) {
  revalidatePath(BASE_PATH)
  if (casoId) revalidatePath(`${BASE_PATH}/${casoId}`)
}

interface RpcFailure {
  ok: false
  code?: string
  campo?: string
}
function isRpcFailure(v: unknown): v is RpcFailure {
  return !!v && typeof v === 'object' && (v as { ok?: unknown }).ok === false
}
function erroInterno(error: { message?: string } | null): { error: string } {
  console.error('[precificacao] erro interno:', error?.message)
  return { error: 'Não foi possível concluir a operação. Tente novamente.' }
}

interface CalculoInterno {
  resultado?: ResultadoDTO
  avisoCalculadora?: true
  /** true quando a Calculadora falhou em TODOS os anos e o snapshot foi PRESERVADO (nada gravado):
   *  o caso está salvo, e o último resultado bom continua sendo o que a tela mostra. */
  naoGravado?: true
  error?: string
}

// Cauda comum de salvar/recalcular: recarrega o caso PERSISTIDO, roda o motor e registra o snapshot.
// `lucroAlvoBruto` é o valor recém-enviado no salvar; a 0322 também PERSISTE lucro_alvo, então no
// recalcular o valor vem do banco (o input_hash usa apenas o que está no banco, para bater com o
// recomputo de getCasoDetalhe).
async function calcularERegistrar(
  deps: DepsPrecificacao, casoId: string, actor: string, lucroAlvoBruto: string | null,
): Promise<CalculoInterno> {
  const carregado = await deps.carregarCaso(casoId)
  if (!carregado) return { error: 'Caso não encontrado.' }

  const hash = inputHashDoCaso(carregado.caso, carregado.componentes)
  const casoRow: CasoRow = {
    ...carregado.caso,
    lucro_alvo: lucroAlvoBruto != null ? valorString(lucroAlvoBruto) : carregado.caso.lucro_alvo ?? null,
  }
  const casoMotor = mapearCasoParaMotor(casoRow)
  const componentesMotor = mapearComponentes(carregado.componentes)

  const prov = await deps.carregarProvedores(casoMotor, casoRow, componentesMotor)
  const res = await calcularColunas(casoMotor, componentesMotor, prov)
  const dto = colunasParaDTO(res)

  // NÃO GRAVA SNAPSHOT TOTALMENTE FURADO (15-set-2026). `precificacao_resultados` é append-only e a tela
  // lê sempre o ÚLTIMO (`order by calculated_at desc limit 1`). Quando a Calculadora falha em TODOS os anos
  // consultáveis, gravar assim mesmo — que era o comportamento — promovia um snapshot sem nenhuma coluna de
  // reforma a "resultado atual" e ENTERRAVA o último cálculo bom: ele continua no banco, mas nenhuma tela
  // sabe ler outro que não o topo. Como o gate de export ainda por cima recusa hash divergente, o único
  // conselho que sobrava na tela era "Recalcule" — exatamente a ação que destruía a vista boa.
  // O caso em si JÁ ESTÁ SALVO neste ponto (o save é outra transação): o que se preserva aqui é o RESULTADO.
  if (falhaTotalDaCalculadora(dto.anos)) {
    console.error(
      '[precificacao] Calculadora indisponível em TODOS os anos consultáveis — snapshot NÃO gravado:',
      dto.anos.filter((a) => a.erro).map((a) => `${a.ano}:${a.motivo ?? '?'}`).join(' | '),
    )
    return { avisoCalculadora: true, naoGravado: true }
  }

  const registrado = await deps.registrarResultado(
    casoId, hash, ENGINE_VERSION_PRECO_OPERACAO, [dto.hoje, ...dto.anos], dto.avisos, actor,
  )
  if (isRpcFailure(registrado)) return { error: friendlyRpcError(registrado.code, registrado.campo) }

  const resultado: ResultadoDTO = {
    // 5a (§16.8): a RPC já devolvia o id do snapshot recém-gravado — ele agora viaja no DTO e vira o
    // elo do papel exportado com `precificacao_resultados` e com o `audit_log`.
    id: registrado.resultado_id,
    engineVersion: ENGINE_VERSION_PRECO_OPERACAO,
    inputHash: hash,
    calculatedAt: new Date().toISOString(),
    hoje: dto.hoje,
    anos: dto.anos,
    avisos: dto.avisos,
  }

  const comErro = dto.anos.filter((a) => a.erro)
  if (comErro.length > 0) {
    console.warn('[precificacao] anos indisponíveis:', comErro.map((a) => `${a.ano}:${a.motivo ?? '?'}`).join(' | '))
  }
  return { resultado }
}

// ── Salvar (novo ou existente) + calcular + registrar snapshot ────────────────────────────────────
export async function salvarCaso(
  casoId: string | null, raw: unknown,
): Promise<{ ok?: true; casoId?: string; resultado?: ResultadoDTO; error?: string }> {
  let profile
  try {
    profile = await requirePermission(PERM)
  } catch {
    return { error: 'Sem permissão para salvar casos de precificação.' }
  }
  const parsed = casoInputSchema.safeParse(raw)
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' }

  const deps = criarDepsPrecificacao(getDb(), aliqEfetivaIbsCbsSeparada)

  let salvo
  try {
    salvo = await deps.salvarCaso(casoId, parsed.data, parsed.data.componentes, profile.id)
  } catch (e) {
    if (e instanceof ValorInvalido) {
      return { error: 'Verifique os valores informados (use o formato 1234,56 e % como 5 ou 3,65).' }
    }
    return erroInterno(e as Error)
  }
  if (isRpcFailure(salvo)) return { error: friendlyRpcError(salvo.code, salvo.campo) }
  const idSalvo = salvo.caso_id

  // Daqui pra baixo o caso JÁ está salvo — falha de cálculo devolve ok + aviso, nunca perde o save.
  try {
    const calc = await calcularERegistrar(deps, idSalvo, profile.id, parsed.data.lucro_alvo)
    revalidar(idSalvo)
    if (calc.error) return { ok: true, casoId: idSalvo, error: `Caso salvo, mas o cálculo falhou: ${calc.error}` }
    if (calc.avisoCalculadora) {
      return { ok: true, casoId: idSalvo, resultado: calc.resultado, error: MSG_CALCULADORA_INDISPONIVEL }
    }
    return { ok: true, casoId: idSalvo, resultado: calc.resultado }
  } catch (e) {
    console.error('[precificacao] salvarCaso (cálculo):', (e as Error).message)
    revalidar(idSalvo)
    return { ok: true, casoId: idSalvo, error: 'Caso salvo, mas não foi possível calcular agora. Tente recalcular.' }
  }
}

// ── Recalcular (mesma cauda, sem salvar) ──────────────────────────────────────────────────────────
export async function recalcularCaso(
  casoId: string,
): Promise<{ ok?: true; casoId?: string; resultado?: ResultadoDTO; error?: string }> {
  let profile
  try {
    profile = await requirePermission(PERM)
  } catch {
    return { error: 'Sem permissão para recalcular casos de precificação.' }
  }
  const parsed = casoIdSchema.safeParse(casoId)
  if (!parsed.success) return { error: 'Caso inválido.' }

  const deps = criarDepsPrecificacao(getDb(), aliqEfetivaIbsCbsSeparada)
  try {
    const calc = await calcularERegistrar(deps, parsed.data, profile.id, null)
    if (calc.error) return { error: calc.error }
    revalidar(parsed.data)
    if (calc.avisoCalculadora) {
      return {
        ok: true, casoId: parsed.data, resultado: calc.resultado,
        error: 'A Calculadora oficial da Receita não respondeu aos anos da reforma. '
          + 'O resultado anterior foi MANTIDO (nada foi sobrescrito) — tente novamente mais tarde.',
      }
    }
    return { ok: true, casoId: parsed.data, resultado: calc.resultado }
  } catch (e) {
    if ((e as { code?: string }).code === 'OBJETIVO_SEM_PARAMETRO') {
      // Guarda residual: caso keep_unit_profit gravado sem lucro_alvo (não deveria ocorrer — RPC valida)
      return { error: 'Este caso usa "manter o lucro": salve o caso novamente informando o lucro-alvo para recalcular.' }
    }
    console.error('[precificacao] recalcularCaso:', (e as Error).message)
    return { error: 'Não foi possível calcular. Verifique os dados e tente novamente.' }
  }
}

// ── Arquivar (terminal — salvar/recalcular passam a devolver CASO_ARQUIVADO) ──────────────────────
export async function arquivarCaso(casoId: string): Promise<{ ok?: true; error?: string }> {
  let profile
  try {
    profile = await requirePermission(PERM)
  } catch {
    return { error: 'Sem permissão para arquivar casos de precificação.' }
  }
  const parsed = casoIdSchema.safeParse(casoId)
  if (!parsed.success) return { error: 'Caso inválido.' }

  const deps = criarDepsPrecificacao(getDb())
  let r
  try {
    r = await deps.arquivarCaso(parsed.data, profile.id)
  } catch (e) {
    return erroInterno(e as Error)
  }
  if (isRpcFailure(r)) return { error: friendlyRpcError(r.code, r.campo) }
  revalidar(parsed.data)
  return { ok: true }
}

// ── Sugerir ICMS de saída (fonte 'input', §5.1) ───────────────────────────────────────────────────
// SUGESTÃO pré-preenchível a partir da tabela ICMS-ALIQUOTAS-SC (starter — o usuário confirma/edita).
// Gate = :read (é leitura); a consulta em si vive em queries.ts (client RLS) — aqui só o envelope.
const sugerirIcmsSchema = z.object({
  uf_origem: z.string().trim().max(2, 'UF de origem inválida (use a sigla, ex.: SC)').nullish(),
  uf_destino: z.string().trim().max(2, 'UF de destino inválida (use a sigla, ex.: SP)').nullish(),
  cliente_tipo: z.enum(['b2b', 'b2c']),
  ncm: z.string().trim().max(20, 'NCM inválido').nullish(),
})

export async function sugerirIcms(raw: unknown): Promise<{ sugestao?: string | null; error?: string }> {
  try {
    await requirePermission('precificacao:read')
  } catch {
    return { error: 'Sem permissão para consultar a sugestão de ICMS.' }
  }
  const parsed = sugerirIcmsSchema.safeParse(raw)
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' }
  const d = parsed.data
  const sugestao = await sugerirIcmsSaida({
    ufOrigem: d.uf_origem?.toUpperCase() || null,
    ufDestino: d.uf_destino?.toUpperCase() || null,
    clienteTipo: d.cliente_tipo,
    ncm: d.ncm ?? null,
  })
  return { sugestao }
}

// ── Enviar XML de NF-e/NFC-e para o caso (AC-114 — fatia 1b) ──────────────────────────────────────
// Parse LOCAL + ingestão determinística (as operações nascem 'confirmado' e aparecem no picker).
// Todo o fluxo com banco vive em _lib/nfe-upload-run (banco por parâmetro; nenhuma query aqui).
const MAX_XML_BYTES = 5 * 1024 * 1024
const XML_MIMES = new Set(['application/xml', 'text/xml'])

// Decodifica o upload escolhendo UTF-8 ou latin1 pelo BOM / bytes inválidos — réplica de decodeTexto
// do worker (app/workers/planejamento-tributario/index.ts): não importamos de lá para o bundle da
// action não puxar o grafo do worker; a lógica é pequena e estável.
function decodeTextoXml(buf: Buffer): string {
  if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) return buf.toString('utf-8') // BOM
  const utf8 = buf.toString('utf-8')
  return utf8.includes('�') ? buf.toString('latin1') : utf8 // U+FFFD = bytes inválidos → latin1 (BR)
}

export async function enviarXmlNfe(
  casoId: string, formData: FormData,
): Promise<{ ok: true; resumo: ResultadoUploadXml } | { ok: false; erro: string }> {
  let profile
  try {
    profile = await requirePermission(PERM)
  } catch {
    return { ok: false, erro: 'Sem permissão para enviar XMLs de NF-e.' }
  }

  const parsedId = casoIdSchema.safeParse(casoId)
  if (!parsedId.success) return { ok: false, erro: 'Caso inválido.' }

  const file = formData.get('file')
  if (!(file instanceof File) || file.size === 0) return { ok: false, erro: 'Selecione um arquivo XML.' }
  if (file.size > MAX_XML_BYTES) return { ok: false, erro: 'XML acima de 5MB.' }
  // Browsers variam o MIME de .xml (às vezes vazio) — a EXTENSÃO decide; o MIME é só alternativa.
  const ehXml = file.name.trim().toLowerCase().endsWith('.xml') || XML_MIMES.has(file.type)
  if (!ehXml) return { ok: false, erro: 'Envie o arquivo .xml da NF-e (o XML autorizado, não DANFE/PDF).' }

  const xmlTexto = decodeTextoXml(Buffer.from(await file.arrayBuffer()))

  try {
    const resumo = await processarUploadXmlNfe(getDb(), {
      casoId: parsedId.data,
      xmlTexto,
      nomeArquivo: file.name,
      actorId: profile.id,
    })
    revalidar(parsedId.data)
    return { ok: true, resumo }
  } catch (e) {
    if (e instanceof ErroUploadXml) return { ok: false, erro: e.message }
    console.error('[precificacao] enviarXmlNfe:', (e as Error).message)
    return { ok: false, erro: 'Não foi possível processar o XML. Tente novamente.' }
  }
}
