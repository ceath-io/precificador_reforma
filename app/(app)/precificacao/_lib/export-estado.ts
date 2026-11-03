// ──────────────────────────────────────────────────────────────────────────────────────────────────
// O ESTADO DO SNAPSHOT (spec v2 §16.3, fatia 5a) — a fonte única de "quando há número, quando há
// tarja, quando o sistema recusa".
//
// Módulo PURO, consumido por TRÊS lugares que precisam concordar: a rota de export (que devolve 409 ou
// 200), a lista `/precificacao` (que mostra número ou traço) e a tela do caso (que mostra ou esconde os
// links). Espalhar esse `if` pelos três é a receita do §15.11 — cada camada certa contra o que ELA
// acreditava, e o produto errado na costura.
//
// A distinção que importa, e que dois desenhos concorrentes erraram em direções opostas:
//
//  · HASH DIVERGENTE (o caso foi editado depois do cálculo) → RECUSA. Não é preciosismo: as premissas
//    do documento (empresa, alíquotas de saída, matriz comercial, itens do orçamento) vêm das linhas
//    VIVAS e o número vem do SNAPSHOT. Com o hash divergente o papel misturaria duas verdades — margem
//    -alvo nova ao lado de preço antigo — e uma nota de rodapé não conserta isso: ela perde para o
//    número em 18pt.
//
//  · MOTOR ANTIGO (snapshot coerente, só velho) → EXPORTA COM TARJA. Recusar aqui seria pior do que o
//    problema: arquivar é TERMINAL (a RPC devolve CASO_ARQUIVADO e recusa recalcular), então um 409 por
//    motor tornaria todo caso arquivado sob motor antigo permanentemente não-exportável — e arquivado é
//    justamente o histórico que se imprime. Some-se que os 2 casos de produção estão em
//    `preco-operacao-1a` com o hash BATENDO: um gate por motor faria a sprint inteira terminar sem
//    nenhum número saindo da tela.
//
// Corolário para a lista: número esmaecido é lido como número. Onde não há número honesto vai TRAÇO com
// o motivo em texto, nunca cinza claro.
// ──────────────────────────────────────────────────────────────────────────────────────────────────

export type EstadoSnapshot = 'em_dia' | 'motor_antigo' | 'desatualizado' | 'sem_snapshot' | 'nao_carregado'

export interface DecisaoSnapshot {
  estado: EstadoSnapshot
  /** a rota de export devolve o arquivo? */
  podeExportar: boolean
  /** 200 quando exporta; 409 quando recusa (o mesmo desfecho dos 3 simuladores da casa) */
  httpStatus: 200 | 409
  /** corpo do 409 — texto puro, como no molde */
  mensagemRecusa: string | null
  /** tarja impressa na página 1 e repetida no rodapé; null quando o documento sai limpo */
  tarja: string | null
  /** rótulo do chip na lista e na tela; null quando não há o que sinalizar */
  chip: string | null
  /** a lista mostra os valores? (false ⇒ traço + chip) */
  mostraNumero: boolean
}

export interface EntradaDecisaoSnapshot {
  /** existe `ultimoResultado`? */
  temSnapshot: boolean
  /** o input ATUAL do caso difere do `input_hash` do snapshot (`CasoDetalhe.resultadoDesatualizado`) */
  desatualizado: boolean
  /** `ResultadoDTO.engineVersion` — NULL conta como antigo */
  engineVersion: string | null
  /** `ENGINE_VERSION_PRECO_OPERACAO` do motor em uso */
  engineAtual: string
  /**
   * `precificacao_casos.input_hash != null` — o caso JÁ FOI calculado alguma vez, segundo a própria
   * linha do caso. Opcional; quando informado, separa dois "sem snapshot" que não são a mesma coisa:
   * o rascunho que nunca rodou (traço honesto) e o caso calculado cujo snapshot NÃO FOI LIDO — que
   * acontece de verdade, porque a leitura de `precificacao_resultados` em `getCasoDetalhe` apenas
   * loga o erro e segue, e porque a lista pagina os resultados. Tratar os dois como "rascunho" faria
   * a tela AFIRMAR que um caso nunca foi calculado quando ele foi: mentira pequena, e evitável.
   */
  casoFoiCalculado?: boolean
}

export function decidirSnapshot(e: EntradaDecisaoSnapshot): DecisaoSnapshot {
  if (!e.temSnapshot && e.casoFoiCalculado === true) {
    return {
      estado: 'nao_carregado',
      podeExportar: false,
      httpStatus: 409,
      mensagemRecusa: 'Não foi possível ler o cálculo deste caso. Recalcule antes de exportar.',
      tarja: null,
      chip: 'Não carregado',
      mostraNumero: false,
    }
  }
  if (!e.temSnapshot) {
    return {
      estado: 'sem_snapshot',
      podeExportar: false,
      httpStatus: 409,
      mensagemRecusa: 'Calcule o caso antes de exportar.',
      tarja: null,
      chip: 'Rascunho',
      mostraNumero: false,
    }
  }
  if (e.desatualizado) {
    // POR QUE o hash não bate são DUAS causas, e dizer a errada é mentir para o usuário:
    //  (a) o caso mudou depois do cálculo — edição de verdade; ou
    //  (b) o SISTEMA mudou: `inputHashDoCaso` ganhou campos a cada sprint (IPI de saída e IS na 2a,
    //      ISS na 3a, itens do orçamento na 4a), e o próprio comentário de lá avisa que "o hash muda
    //      p/ TODOS os casos". Ou seja, todo caso calculado por um motor anterior nasce "desatualizado"
    //      sem ninguém ter tocado nele.
    // O motor antigo é o sinal que separa as duas: se o snapshot veio de outra versão, a causa provável
    // é (b). Dizer "você editou" a quem não editou faz o usuário procurar uma mudança que não existe —
    // foi exatamente o que aconteceu no primeiro uso em produção.
    const motorMudou = e.engineVersion !== e.engineAtual
    return {
      estado: 'desatualizado',
      podeExportar: false,
      httpStatus: 409,
      mensagemRecusa: motorMudou
        ? 'Este cálculo é de uma versão anterior do sistema, que não considerava todos os campos de hoje. Recalcule antes de exportar.'
        : 'O caso foi editado depois deste cálculo. Recalcule antes de exportar.',
      tarja: null,
      chip: 'Recalcular',
      mostraNumero: false,
    }
  }
  if (e.engineVersion !== e.engineAtual) {
    const de = e.engineVersion ?? 'versão desconhecida'
    return {
      estado: 'motor_antigo',
      podeExportar: true,
      httpStatus: 200,
      mensagemRecusa: null,
      tarja:
        `Este resultado foi gerado pelo motor ${de}; o sistema hoje usa ${e.engineAtual}. ` +
        'Os valores continuam sendo os do cálculo original — recalcule o caso antes de usar este documento.',
      chip: `motor ${de.replace(/^preco-operacao-/, '')}`,
      mostraNumero: true,
    }
  }
  return {
    estado: 'em_dia',
    podeExportar: true,
    httpStatus: 200,
    mensagemRecusa: null,
    tarja: null,
    chip: null,
    mostraNumero: true,
  }
}

/**
 * Recusa dos EXPORTADORES — a rede de segurança atrás do 409 da rota.
 *
 * Mora aqui, junto de `decidirSnapshot`, porque é a mesma decisão vista do outro lado: a rota recusa
 * ANTES de montar o documento, e isto garante que um erro de fiação não vire um PDF de zeros nem uma
 * planilha que mistura premissa VIVA com número de anteontem. Os dois exportadores lançam com a MESMA
 * mensagem; este módulo é puro, então nenhum deles precisa arrastar 'server-only' para importá-la.
 */
export class SnapshotIndisponivelError extends Error {
  constructor(mensagem: string) {
    super(mensagem)
    this.name = 'SnapshotIndisponivelError'
  }
}
