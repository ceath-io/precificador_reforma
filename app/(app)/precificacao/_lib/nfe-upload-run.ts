// Fiação do "Enviar XML" da /precificacao (spec v2 AC-114 — fatia 1b, NF-e como fonte de custo).
// SEM 'server-only' e com o banco por PARÂMETRO para ser testável (PGlite). O XML é parseado LOCALMENTE
// (parseNfeNfce, anti-XXE) e ingerido pela função SQL determinística precificacao.ingerir_nfe_compra
// (migration 0003) — as operações aparecem no picker de compras da empresa; sem worker, sem fila.
// A ÓTICA DA EMPRESA (destinatária de nfe/nfce → compra; débito vira crédito) é da função SQL; aqui
// validamos a TITULARIDADE ANTES de persistir qualquer coisa — um XML alheio não grava nada.
//
// No sistema de origem o XML ia para o Storage e as operações para uma ANÁLISE do Planejamento Tributário
// (criada automaticamente). Aqui a nota pertence à empresa e o XML fica no próprio banco
// (precificacao.notas_fiscais), deduplicado por sha256.
import { createHash } from 'node:crypto'
import type { DbTransacional } from '@/lib/db/tipos'
import { umaLinha } from '@/lib/db/tipos'
import { normalizeCnpj } from '@/lib/empresa/doc'
import { parseNfeNfce } from '@/lib/fiscal/parsers/nfe'
import { ParserError, type ParserRecord } from '@/lib/fiscal/parsers/types'

export type CodigoErroUpload =
  // negócio do upload
  | 'CASO_NAO_ENCONTRADO' | 'EMPRESA_NAO_ENCONTRADA' | 'EMPRESA_SEM_CNPJ'
  | 'NF_DE_VENDA' | 'NF_NAO_E_DA_EMPRESA' | 'INGESTAO_FALHOU'
  // repasse dos codes do parser (preservados p/ diagnóstico; a mensagem já vem traduzida)
  | ParserError['code']

/** Erro de negócio do upload: `message` é pt-BR e VAI para o usuário (a action repassa como veio). */
export class ErroUploadXml extends Error {
  constructor(public readonly code: CodigoErroUpload, message: string) {
    super(message)
    this.name = 'ErroUploadXml'
  }
}

// Tradução dos erros TIPADOS do parser em mensagem de usuário (o code segue no ErroUploadXml).
const MSG_PARSER: Record<ParserError['code'], string> = {
  XXE_BLOQUEADO: 'XML rejeitado por segurança: DOCTYPE/entidades externas não são aceitos.',
  XML_INVALIDO: 'XML inválido — o arquivo não pôde ser lido como XML de NF-e.',
  DOCUMENTO_INVALIDO: 'Este arquivo não é uma NF-e/NFC-e — envie o XML autorizado da nota.',
  TIPO_INESPERADO: 'Este XML não é de NF-e/NFC-e — envie o XML da nota de compra.',
  CHAVE_AUSENTE: 'NF-e sem chave de acesso válida (44 dígitos) — envie o XML autorizado.',
  DATA_INVALIDA: 'NF-e com data de emissão inválida — envie o XML autorizado.',
}

export interface ResultadoUploadXml {
  ok: true
  chave_fiscal: string | null
  direcao: 'entrada' | 'saida'
  operacoes: number
  tributos: number
  /** true = este mesmo arquivo (sha256) já tinha sido enviado para a empresa; a ingestão foi refeita. */
  reenvio: boolean
}

export interface ArgsUploadXml {
  casoId: string
  xmlTexto: string
  nomeArquivo: string
  actorId: string
}

interface IngerirOk {
  ok: true
  operacoes?: number
  tributos?: number
  direcao?: 'entrada' | 'saida'
  cancelada?: boolean
  operacoes_afetadas?: number
}
interface IngerirFalha {
  ok: false
  code?: string
}

/**
 * Recebe o TEXTO do XML já decodificado (a action decide UTF-8/latin1), parseia localmente, valida a
 * titularidade, guarda o XML e ingere — tudo numa transação. Erros de negócio lançam ErroUploadXml
 * (mensagem pt-BR); falhas inesperadas lançam Error cru (a action loga e devolve mensagem genérica).
 */
export async function processarUploadXmlNfe(db: DbTransacional, args: ArgsUploadXml): Promise<ResultadoUploadXml> {
  // ── 1. Caso → empresa (o upload é ancorado num caso; caso arquivado não recebe mais fontes) ────
  const caso = await umaLinha<{ id: string; empresa_id: string; status: string }>(
    db, 'select id, empresa_id, status from precificacao.precificacao_casos where id = $1', [args.casoId],
  )
  if (!caso || caso.status === 'arquivado') {
    throw new ErroUploadXml('CASO_NAO_ENCONTRADO', 'Caso de precificação não encontrado (ou arquivado).')
  }
  const empresa = await umaLinha<{ id: string; cnpj: string | null }>(
    db, 'select id, cnpj from precificacao.empresas where id = $1', [caso.empresa_id],
  )
  if (!empresa) {
    throw new ErroUploadXml('EMPRESA_NAO_ENCONTRADA', 'A empresa deste caso não foi encontrada no cadastro.')
  }
  const cnpjEmpresa = normalizeCnpj(empresa.cnpj)
  if (cnpjEmpresa === '') {
    throw new ErroUploadXml(
      'EMPRESA_SEM_CNPJ',
      'A empresa deste caso está sem CNPJ no cadastro — não é possível conferir a titularidade da NF.',
    )
  }

  // ── 2. Parse LOCAL (anti-XXE) — erro tipado do parser vira mensagem de usuário ─────────────────
  let record: ParserRecord
  try {
    record = parseNfeNfce(args.xmlTexto)
  } catch (e) {
    if (e instanceof ParserError) throw new ErroUploadXml(e.code, MSG_PARSER[e.code])
    throw e
  }

  // ── 3. Titularidade (AC-114) — a NF precisa ser da empresa do caso (CNPJ normalizado, alfanumérico ok) ─
  const cnpjDest = normalizeCnpj(record.contraparte_cnpj)
  const cnpjEmit = normalizeCnpj(record.emitente_cnpj)
  const destEhEmpresa = cnpjDest !== '' && cnpjDest === cnpjEmpresa
  const emitEhEmpresa = cnpjEmit !== '' && cnpjEmit === cnpjEmpresa
  if (!destEhEmpresa && !(emitEhEmpresa && record.direcao === 'entrada')) {
    if (emitEhEmpresa) {
      throw new ErroUploadXml(
        'NF_DE_VENDA',
        'Esta NF é de VENDA da empresa — o custo vem das COMPRAS. Envie o XML em que a empresa é a destinatária.',
      )
    }
    throw new ErroUploadXml(
      'NF_NAO_E_DA_EMPRESA',
      `Esta NF não é da empresa do caso (CNPJ ${cnpjEmpresa}): emitente ${cnpjEmit || 'sem CNPJ'}, ` +
        `destinatário ${cnpjDest || 'sem CNPJ'}.`,
    )
  }

  // ── 4. Guarda o XML (auditável, dedup por sha256) e ingere — numa transação só ────────────────
  const buffer = Buffer.from(args.xmlTexto, 'utf-8')
  const sha256 = createHash('sha256').update(buffer).digest('hex')

  return db.transacao(async (tx) => {
    const existente = await umaLinha<{ id: string }>(
      tx, 'select id from precificacao.notas_fiscais where empresa_id = $1 and sha256 = $2', [empresa.id, sha256],
    )
    const notaId = existente?.id ?? (await umaLinha<{ id: string }>(
      tx,
      `insert into precificacao.notas_fiscais
         (empresa_id, tipo_documento, chave_fiscal, nome_original, tamanho_bytes, sha256, xml_conteudo, parser_version, enviado_por)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       returning id`,
      [empresa.id, record.tipo_documento, record.chave_fiscal, args.nomeArquivo.slice(0, 255), buffer.length,
        sha256, args.xmlTexto, record.parser_version, args.actorId],
    ))!.id

    const r = await umaLinha<{ r: IngerirOk | IngerirFalha }>(
      tx,
      'select precificacao.ingerir_nfe_compra($1::uuid, $2::uuid, $3::jsonb, $4::uuid) as r',
      [empresa.id, notaId, JSON.stringify(record), args.actorId],
    )
    const res = r!.r
    if (!res.ok) {
      // A titularidade já foi checada acima; a função SQL repete a checagem (defesa em profundidade).
      if (res.code === 'NF_DE_VENDA') throw new ErroUploadXml('NF_DE_VENDA', 'Esta NF é de VENDA da empresa — envie uma NF de compra.')
      if (res.code === 'NF_NAO_E_DA_EMPRESA') throw new ErroUploadXml('NF_NAO_E_DA_EMPRESA', 'Esta NF não é da empresa do caso.')
      console.error('[precificacao 1b] ingerir_nfe_compra recusou:', res.code)
      throw new ErroUploadXml('INGESTAO_FALHOU', 'Não foi possível ler as operações da NF. Tente novamente.')
    }
    return {
      ok: true as const,
      chave_fiscal: record.chave_fiscal,
      direcao: res.direcao ?? 'entrada',
      operacoes: res.operacoes ?? 0,
      tributos: res.tributos ?? 0,
      reenvio: !!existente,
    }
  })
}
