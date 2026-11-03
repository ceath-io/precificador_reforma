// GET /precificacao/[casoId]/export?formato=pdf|xlsx — o número sai da tela (spec v2 §16.8, fatia 5a).
//
// Molde do `simulador-pj-clt/[id]/export/route.ts`, com SEIS diferenças deliberadas — cada uma é uma
// armadilha ativa do molde, e estão registradas aqui para que a próxima cópia não as reintroduza:
//
//  1. `dynamic = 'force-dynamic'`: as 3 rotas dos simuladores esqueceram, e o Next pode tentar
//     pré-renderizar uma rota que lê cookies.
//  2. O `try/catch` envolve a CARGA, não só a geração. `getCasoDetalhe` LANÇA quando a leitura de
//     `precificacao_parcelas` falha (§15.11 D5, de propósito): com a carga fora do try, todo caso
//     MISTO viraria um 500 mudo.
//  3. A exportação vai para a trilha (audit_log): papel que sai da tela é ação sensível.
//  4. Sem flip de status para 'exportada': o CHECK do status só aceita rascunho|calculado|arquivado.
//  5. O gate é `precificacao:read` no servidor (não há RLS: só o servidor fala com o banco).
//  6. O nome do arquivo TRANSLITERA o acento antes do `replace(/[^\w-]/g,'_')` (o molde produz
//     `M_quina___instala__o`) e carrega os 8 primeiros do `resultado.id`, para que dois snapshots do
//     mesmo caso não colidam no disco do cliente.
//  7. `?formato` é comparado SEM CAIXA, e valor desconhecido é 400 — não um PDF silencioso. O molde
//     faz `=== 'xlsx' ? 'xlsx' : 'pdf'`: `?formato=XLSX` devolvia 200 com um PDF dentro, e quem pediu
//     a planilha recebia outra coisa sem nenhum sinal de que tinha pedido errado. Entregar o produto
//     errado calado é exatamente a família de falha que esta frente já pagou duas vezes (§15.11).
//
// O gate é PERMISSÃO + SNAPSHOT, nunca o status: caso ARQUIVADO exporta (§16.3 — arquivar é terminal,
// e arquivado é justamente o histórico que se imprime). Os desfechos 409/200 vêm inteiros de
// `decidirSnapshot`; esta rota não tem opinião própria sobre hash nem sobre versão de motor.
import { auditar } from '@/lib/auditoria'
import { requirePermission } from '@/lib/auth'
import { getDb } from '@/lib/db/server'
import { ENGINE_VERSION_PRECO_OPERACAO } from '@/lib/fiscal/motor/preco-operacao/colunas'
import { decidirSnapshot } from '../../_lib/export-estado'
import { montarPdfPrecificacao } from '../../_lib/export-pdf'
import { montarWorkbookPrecificacao } from '../../_lib/export-xlsx'
import { getCasoDetalhe } from '../../_lib/queries'

export const dynamic = 'force-dynamic'

const TIPO_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const FORMATOS = ['pdf', 'xlsx'] as const
type Formato = (typeof FORMATOS)[number]

/** 'Máquina - instalação' → 'Maquina_-_instalacao'. Acento sai por transliteração, não por '_'. */
function nomeDeArquivo(nomeCaso: string, referencia: string, formato: string): string {
  const base = (nomeCaso || 'caso')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 60)
  return `precificacao-${base || 'caso'}-${referencia.slice(0, 8)}.${formato}`
}

export async function GET(req: Request, { params }: { params: Promise<{ casoId: string }> }) {
  let profile
  try {
    profile = await requirePermission('precificacao:read')
  } catch {
    return new Response('Sem permissão para exportar.', { status: 403 })
  }

  const { casoId } = await params

  // Ausente ⇒ PDF (é o link "Baixar PDF" da tela, sem query). Presente ⇒ tem de ser um dos dois, sem
  // caixa: `?formato=XLSX` num link colado à mão pedia planilha e recebia PDF, com 200 e sem aviso.
  const pedido = new URL(req.url).searchParams.get('formato')
  const normalizado = pedido == null || pedido === '' ? 'pdf' : pedido.trim().toLowerCase()
  if (!(FORMATOS as readonly string[]).includes(normalizado)) {
    return new Response(`Formato inválido: use ${FORMATOS.join(' ou ')}.`, {
      status: 400,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
    })
  }
  const formato = normalizado as Formato
  const emitidoPor = { nome: profile.nome, email: profile.email }

  try {
    const detalhe = await getCasoDetalhe(casoId)
    if (!detalhe) return new Response('Caso não encontrado.', { status: 404 })

    const decisao = decidirSnapshot({
      temSnapshot: detalhe.ultimoResultado != null,
      desatualizado: detalhe.resultadoDesatualizado,
      engineVersion: detalhe.ultimoResultado?.engineVersion ?? null,
      engineAtual: ENGINE_VERSION_PRECO_OPERACAO,
      casoFoiCalculado: detalhe.caso.input_hash != null,
    })
    if (!decisao.podeExportar || !detalhe.ultimoResultado) {
      return new Response(decisao.mensagemRecusa ?? 'Calcule o caso antes de exportar.', {
        status: decisao.httpStatus,
        headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
      })
    }

    const body =
      formato === 'xlsx'
        ? new Uint8Array(await montarWorkbookPrecificacao(detalhe, emitidoPor))
        : await montarPdfPrecificacao(detalhe, emitidoPor)

    const nome = nomeDeArquivo(detalhe.caso.nome, detalhe.ultimoResultado.id, formato)
    // Trilha: quem levou qual snapshot para fora da tela. Falha na trilha não impede o download
    // (o arquivo já foi gerado), mas fica no log do servidor.
    await auditar(getDb(), {
      ator: profile.id, acao: 'precificacao_exportada', entidade: 'precificacao_caso', entidadeId: detalhe.caso.id,
      depois: { formato, resultado_id: detalhe.ultimoResultado.id, engine_version: detalhe.ultimoResultado.engineVersion },
    }).catch((e: Error) => console.error('[precificacao] export (trilha):', e.message))
    return new Response(body as unknown as BodyInit, {
      headers: {
        'Content-Type': formato === 'xlsx' ? TIPO_XLSX : 'application/pdf',
        'Content-Disposition': `attachment; filename="${nome}"`,
        'Cache-Control': 'no-store',
      },
    })
  } catch (e) {
    console.error('[precificacao] export:', (e as Error).message)
    return new Response('Falha ao gerar o arquivo.', { status: 500 })
  }
}
