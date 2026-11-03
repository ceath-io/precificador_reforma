// Parser NF-e (modelo 55) e NFC-e (modelo 65) → ParserRecord normalizado. Mesma estrutura infNFe
// para os dois modelos (só muda `mod` e o perfil B2B/B2C). Espelha os caminhos de campo de
// lib/nfce/parser/document.ts, mas produz OPERAÇÕES POR ITEM (det[]) + tributos destacados.
//
// REGRAS: ausência ≠ zero (num() → null p/ tag ausente); competência = mês da EMISSÃO (dhEmi);
// direção por tpNF (0=entrada, 1=saída); cancelamento vem por EVENTO (evento.ts), não aqui.
import type {
  ClienteTipo,
  DirecaoOperacao,
  OperacaoParsed,
  ParserRecord,
  TipoDocumentoFiscal,
  TributoOrigem,
} from './types'
import { ParserError } from './types'
import { asArray, cnpj, digits, findFirst, num, obj, parseXml, text } from './xml'

export const PARSER_VERSION_NFE = 'pt-nfe-1'

/** Soma tratando null como 0 na COMPUTAÇÃO (o valor bruto/desconto STORED continua null se ausente). */
function soma(...xs: (number | null)[]): number | null {
  const presentes = xs.filter((x): x is number => x !== null)
  if (presentes.length === 0) return null
  return presentes.reduce((a, b) => a + b, 0)
}

/** Monta um tributo destacado se houver valor OU base; senão null (não inventa tributo vazio). */
function tributo(
  codigo: string,
  natureza: TributoOrigem['natureza'],
  grupo: unknown,
  campos: { base?: string; aliquota?: string; valor: string; cst?: string },
): TributoOrigem | null {
  const valor = num(findFirst(grupo, campos.valor))
  const base = campos.base ? num(findFirst(grupo, campos.base)) : null
  if (valor === null && base === null) return null
  return {
    tributo_codigo: codigo,
    base_calculo: base,
    aliquota: campos.aliquota ? num(findFirst(grupo, campos.aliquota)) : null,
    valor,
    cst_codigo: campos.cst ? text(findFirst(grupo, campos.cst)) : null,
    natureza,
  }
}

export function parseNfeNfce(xml: string, tipoHint?: TipoDocumentoFiscal): ParserRecord {
  const doc = parseXml(xml)
  const infNFe = obj(findFirst(doc, 'infNFe'))
  if (Object.keys(infNFe).length === 0) throw new ParserError('DOCUMENTO_INVALIDO', 'infNFe ausente')

  const accessKey = digits(text(infNFe['@_Id'])) ?? digits(text(findFirst(doc, 'chNFe')))
  if (!accessKey || accessKey.length !== 44) throw new ParserError('CHAVE_AUSENTE', 'chave de acesso inválida')

  const ide = obj(infNFe.ide)
  const mod = text(ide.mod)
  const tipo: TipoDocumentoFiscal = mod === '65' ? 'nfce' : mod === '55' ? 'nfe' : (tipoHint ?? 'nfe')

  const dhEmi = text(ide.dhEmi) ?? text(ide.dEmi)
  if (!dhEmi || Number.isNaN(Date.parse(dhEmi))) throw new ParserError('DATA_INVALIDA', 'dhEmi inválida')
  const localDate = dhEmi.slice(0, 10) // YYYY-MM-DD (data local do emitente)
  const competencia = `${localDate.slice(0, 7)}-01`

  const direcao: DirecaoOperacao = text(ide.tpNF) === '0' ? 'entrada' : 'saida'
  const isCredito = direcao === 'entrada' // ICMS/PIS/COFINS/IPI de entrada = crédito; saída = débito
  const natTrib: TributoOrigem['natureza'] = isCredito ? 'credito' : 'debito'

  const emit = obj(infNFe.emit)
  const dest = obj(infNFe.dest)
  const emitCnpj = cnpj(text(emit.CNPJ)) ?? digits(text(emit.CPF))
  const destCnpj = cnpj(text(dest.CNPJ))
  const destCpf = digits(text(dest.CPF))
  const ufEmit = text(findFirst(emit, 'UF'))
  const ufDest = text(findFirst(dest, 'UF'))

  const cliente_tipo: ClienteTipo =
    tipo === 'nfce' ? 'b2c' : destCnpj ? 'b2b' : destCpf ? 'b2c' : 'desconhecido'

  // ── itens (det[]) → operações ────────────────────────────────────────────────
  const dets = asArray(findFirst(infNFe, 'det'))
  const operacoes: OperacaoParsed[] = dets.map((detNode, i) => {
    const det = obj(detNode)
    const prod = obj(det.prod)
    const imposto = obj(det.imposto)
    const icms = imposto.ICMS
    const pis = imposto.PIS
    const cofins = imposto.COFINS
    const ipi = imposto.IPI

    const valor_bruto = num(prod.vProd)
    const desconto = num(prod.vDesc)
    const frete = num(prod.vFrete)
    const seg = num(prod.vSeg)
    const outras_despesas = num(prod.vOutro)
    // valor líquido do item = bruto - desconto + frete + seguro + outras (contribuição ao vNF).
    const valor_operacao =
      valor_bruto === null ? null : soma(valor_bruto, desconto === null ? 0 : -desconto, frete, seg, outras_despesas)

    const tributos: TributoOrigem[] = [
      icms !== undefined ? tributo('ICMS', natTrib, icms, { base: 'vBC', aliquota: 'pICMS', valor: 'vICMS', cst: 'CST' }) : null,
      // ICMS-ST (substituição tributária) quando destacado no grupo ICMS (ICMS10/70/90/...).
      icms !== undefined ? tributo('ICMSST', natTrib, icms, { base: 'vBCST', aliquota: 'pICMSST', valor: 'vICMSST', cst: 'CST' }) : null,
      pis !== undefined ? tributo('PIS', natTrib, pis, { base: 'vBC', aliquota: 'pPIS', valor: 'vPIS', cst: 'CST' }) : null,
      cofins !== undefined ? tributo('COFINS', natTrib, cofins, { base: 'vBC', aliquota: 'pCOFINS', valor: 'vCOFINS', cst: 'CST' }) : null,
      ipi !== undefined ? tributo('IPI', natTrib, ipi, { base: 'vBC', aliquota: 'pIPI', valor: 'vIPI', cst: 'CST' }) : null,
    ].filter((t): t is TributoOrigem => t !== null)

    const nItem = text(det['@_nItem'])
    return {
      item_seq: nItem ? Number(nItem) : i + 1,
      cfop: text(prod.CFOP),
      ncm: text(prod.NCM),
      nbs: null,
      codigo_servico: null,
      cst_icms: text(findFirst(obj(icms), 'CST')) ?? text(findFirst(obj(icms), 'CSOSN')),
      cst_pis: text(findFirst(obj(pis), 'CST')),
      cst_cofins: text(findFirst(obj(cofins), 'CST')),
      uf_origem: ufEmit,
      uf_destino: ufDest,
      municipio_destino_codigo: text(findFirst(dest, 'cMun')),
      cliente_tipo,
      quantidade: num(prod.qCom),
      valor_bruto,
      desconto,
      frete,
      outras_despesas,
      valor_operacao,
      tributos,
    }
  })

  // ── retenções federais no total (retTrib) → tributos de retenção na 1ª operação ─
  const retTrib = obj(findFirst(infNFe, 'retTrib'))
  if (operacoes.length > 0 && Object.keys(retTrib).length > 0) {
    const rets: (TributoOrigem | null)[] = [
      tributo('PIS', 'retencao', retTrib, { valor: 'vRetPIS' }),
      tributo('COFINS', 'retencao', retTrib, { valor: 'vRetCOFINS' }),
      tributo('CSLL', 'retencao', retTrib, { valor: 'vRetCSLL' }),
      tributo('IRRF', 'retencao', retTrib, { base: 'vBCIRRF', valor: 'vIRRF' }),
      tributo('INSS', 'retencao', retTrib, { base: 'vBCRetPrev', valor: 'vRetPrev' }),
    ]
    for (const r of rets) if (r) operacoes[0].tributos.push(r)
  }

  return {
    tipo_documento: tipo,
    chave_fiscal: accessKey,
    numero: num(ide.nNF),
    serie: num(ide.serie),
    direcao,
    emitente_cnpj: emitCnpj,
    emitente_uf: ufEmit,
    contraparte_cnpj: destCnpj,
    data_operacao: localDate,
    competencia,
    cancelada: false,
    situacao: 'autorizado',
    operacoes,
    parser_version: PARSER_VERSION_NFE,
  }
}
