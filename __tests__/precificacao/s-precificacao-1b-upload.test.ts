/**
 * Fatia 1b — "Enviar XML" da /precificacao (_lib/nfe-upload-run.ts) contra um POSTGRES DE VERDADE (PGlite
 * com todas as migrations). O parser REAL (parseNfeNfce) roda sobre um XML inline de nfeProc e a ingestão
 * é a função SQL precificacao.ingerir_nfe_compra (migration 0003) — isto sela parser → ParserRecord →
 * função SQL → picker → adapter.
 *
 * Port do sistema de origem: lá era um fake de client do Supabase (storage + 3 RPCs + análise auto-criada). No
 * módulo independente a NF pertence à EMPRESA (sem análise/versão) e o XML fica no próprio banco; o que
 * se preserva é a regra: titularidade antes de qualquer efeito, ótica da empresa (débito → crédito),
 * dedup por chave+item, XXE bloqueado.
 */
import { createHash } from 'node:crypto'
import { ErroUploadXml, processarUploadXmlNfe } from '@/app/(app)/precificacao/_lib/nfe-upload-run'
import { operacaoNfeParaComponente } from '@/app/(app)/precificacao/_lib/nfe-adapter'
import { parseNfeNfce } from '@/lib/fiscal/parsers/nfe'
import type { Db, DbTransacional } from '@/lib/db/tipos'
import { criarDbTeste, criarEmpresa, criarUsuario, type DbTeste } from '../helpers/db'

// listarEntradasNfeDaEmpresa lê pelo banco do servidor (getDb): nos testes, o banco é o PGlite atual.
let dbAtual: DbTeste
jest.mock('@/lib/db/server', () => ({ getDb: () => dbAtual }))
import { listarEntradasNfeDaEmpresa } from '@/app/(app)/precificacao/_lib/queries'

const CNPJ_EMPRESA = '12345678000195'
const CNPJ_FORNECEDOR = '98765432000198'
// Chave de 44 dígitos VÁLIDA EM FORMATO (cUF+AAMM+CNPJ+mod+serie+nNF+tpEmis+cNF+DV) — o parser
// confere só o comprimento, não o DV.
const chaveCom = (nNF: string) => '42' + '2608' + CNPJ_FORNECEDOR + '55' + '001' + nNF + '1' + '00001234' + '0'
const CHAVE = chaveCom('000012345')

const ITEM_ICMS_IPI = `
      <det nItem="1">
        <prod><cProd>P1</cProd><xProd>Mercadoria A</xProd><NCM>39269090</NCM><CFOP>1102</CFOP>
          <qCom>10.0000</qCom><vProd>1000.00</vProd></prod>
        <imposto><ICMS><ICMS00><orig>0</orig><CST>00</CST><vBC>1000.00</vBC><pICMS>17.00</pICMS><vICMS>170.00</vICMS></ICMS00></ICMS></imposto>
      </det>
      <det nItem="2">
        <prod><cProd>P2</cProd><xProd>Mercadoria B</xProd><NCM>84713012</NCM><CFOP>1102</CFOP>
          <qCom>2.0000</qCom><vProd>500.00</vProd></prod>
        <imposto>
          <ICMS><ICMS00><orig>0</orig><CST>00</CST><vBC>500.00</vBC><pICMS>17.00</pICMS><vICMS>85.00</vICMS></ICMS00></ICMS>
          <IPI><cEnq>999</cEnq><IPITrib><CST>50</CST><vBC>500.00</vBC><pIPI>10.00</pIPI><vIPI>50.00</vIPI></IPITrib></IPI>
        </imposto>
      </det>`

// Item com ICMS-ST destacado + PIS/COFINS: o crédito do adquirente vale p/ ICMS/PIS/COFINS/IPI, NUNCA ST.
const ITEM_ST_PIS_COFINS = `
      <det nItem="1">
        <prod><cProd>P9</cProd><xProd>Bebida</xProd><NCM>22021000</NCM><CFOP>1403</CFOP>
          <qCom>1.0000</qCom><vProd>100.00</vProd></prod>
        <imposto>
          <ICMS><ICMS10><orig>0</orig><CST>10</CST><vBC>100.00</vBC><pICMS>17.00</pICMS><vICMS>17.00</vICMS>
            <vBCST>150.00</vBCST><pICMSST>17.00</pICMSST><vICMSST>8.50</vICMSST></ICMS10></ICMS>
          <PIS><PISAliq><CST>01</CST><vBC>100.00</vBC><pPIS>1.65</pPIS><vPIS>1.65</vPIS></PISAliq></PIS>
          <COFINS><COFINSAliq><CST>01</CST><vBC>100.00</vBC><pCOFINS>7.60</pCOFINS><vCOFINS>7.60</vCOFINS></COFINSAliq></COFINS>
        </imposto>
      </det>`

function xmlNfe(opts: { emit?: string; dest?: string; tpNF?: string; chave?: string; itens?: string } = {}): string {
  const emit = opts.emit ?? CNPJ_FORNECEDOR
  const dest = opts.dest ?? CNPJ_EMPRESA
  const tpNF = opts.tpNF ?? '1'
  return `<?xml version="1.0" encoding="UTF-8"?>
<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00">
  <NFe>
    <infNFe Id="NFe${opts.chave ?? CHAVE}" versao="4.00">
      <ide>
        <cUF>42</cUF><cNF>00001234</cNF><mod>55</mod><serie>1</serie><nNF>12345</nNF>
        <dhEmi>2026-08-15T10:30:00-03:00</dhEmi><tpNF>${tpNF}</tpNF>
      </ide>
      <emit><CNPJ>${emit}</CNPJ><xNome>Fornecedor Ltda</xNome><enderEmit><UF>SC</UF></enderEmit></emit>
      <dest><CNPJ>${dest}</CNPJ><xNome>Empresa do Caso</xNome><enderDest><cMun>4204202</cMun><UF>SC</UF></enderDest></dest>
      ${opts.itens ?? ITEM_ICMS_IPI}
      <total><ICMSTot><vBC>1500.00</vBC><vICMS>255.00</vICMS><vProd>1500.00</vProd><vNF>1500.00</vNF></ICMSTot></total>
    </infNFe>
  </NFe>
</nfeProc>`
}

interface Cenario {
  db: DbTeste
  empresa: string
  usuario: string
  casoId: string
}

/** Banco novo com 1 empresa (CNPJ dado), 1 usuário e 1 caso dela — via a função SQL de verdade. */
async function cenario(opts: { cnpj?: string; status?: 'rascunho' | 'arquivado' } = {}): Promise<Cenario> {
  const db = await criarDbTeste()
  dbAtual = db
  const empresa = await criarEmpresa(db, { cnpj: opts.cnpj ?? CNPJ_EMPRESA })
  const usuario = await criarUsuario(db)
  const { rows } = await db.query<{ r: { ok: boolean; caso_id: string } }>(
    `select precificacao.salvar_caso(null, $1::jsonb, $2::jsonb, $3) as r`,
    [
      JSON.stringify({ empresa_id: empresa, nome: 'Produto', regime_vendedor: 'PRESUMIDO', naturezas: ['revenda'] }),
      JSON.stringify([{ descricao: 'Mercadoria', tipo: 'mercadoria_revenda', valor_bruto: '1.00' }]),
      usuario,
    ],
  )
  expect(rows[0].r.ok).toBe(true)
  const casoId = rows[0].r.caso_id
  if (opts.status === 'arquivado') await db.query('select precificacao.arquivar_caso($1, $2)', [casoId, usuario])
  return { db, empresa, usuario, casoId }
}

async function contar(db: Db, tabela: 'notas_fiscais' | 'operacoes_fiscais' | 'operacao_tributos_origem'): Promise<number> {
  const { rows } = await db.query<{ n: string }>(`select count(*)::text as n from precificacao.${tabela}`)
  return Number(rows[0].n)
}

const args = (c: Cenario, xmlTexto: string) => ({ casoId: c.casoId, xmlTexto, nomeArquivo: 'nota.xml', actorId: c.usuario })

let atual: Cenario | null = null
afterEach(async () => {
  if (atual) await atual.db.fechar()
  atual = null
})
async function novo(opts?: Parameters<typeof cenario>[0]) {
  atual = await cenario(opts)
  return atual
}

describe('processarUploadXmlNfe — caminho feliz (empresa destinatária = compra)', () => {
  it('a chave da fixture tem formato de chave de acesso (44 dígitos)', () => {
    expect(CHAVE).toHaveLength(44)
    expect(CHAVE).toMatch(/^\d{44}$/)
  })

  it('guarda o XML 1×, ingere as operações como ENTRADA e o débito destacado vira CRÉDITO; resumo do retorno da função SQL', async () => {
    const c = await novo()
    const xml = xmlNfe()
    const out = await processarUploadXmlNfe(c.db, args(c, xml))

    expect(out).toEqual({
      ok: true,
      chave_fiscal: CHAVE,
      direcao: 'entrada', // dest=empresa → a função SQL re-deriva p/ compra
      operacoes: 2,
      tributos: 3,
      reenvio: false,
    })

    // o XML ORIGINAL fica guardado (auditável), com o sha256 do conteúdo e o ator
    const nota = await c.db.query<{ sha256: string; chave_fiscal: string; empresa_id: string; enviado_por: string; xml_conteudo: string }>(
      'select sha256, chave_fiscal, empresa_id, enviado_por, xml_conteudo from precificacao.notas_fiscais',
    )
    expect(nota.rows).toHaveLength(1)
    expect(nota.rows[0]).toMatchObject({
      sha256: createHash('sha256').update(Buffer.from(xml, 'utf-8')).digest('hex'),
      chave_fiscal: CHAVE, empresa_id: c.empresa, enviado_por: c.usuario, xml_conteudo: xml,
    })

    // as operações: ENTRADA da empresa, na ordem dos itens, com o CNPJ do fornecedor como emitente
    const ops = await c.db.query<{ direcao: string; item_seq: number; cfop: string; emitente_cnpj: string; valor_operacao: string }>(
      'select direcao, item_seq, cfop, emitente_cnpj, valor_operacao from precificacao.operacoes_fiscais order by item_seq',
    )
    expect(ops.rows).toEqual([
      { direcao: 'entrada', item_seq: 1, cfop: '1102', emitente_cnpj: CNPJ_FORNECEDOR, valor_operacao: '1000.00' },
      { direcao: 'entrada', item_seq: 2, cfop: '1102', emitente_cnpj: CNPJ_FORNECEDOR, valor_operacao: '500.00' },
    ])
    // ótica da empresa: o parser leu 'debito' (tpNF=1 do fornecedor); na compra vira 'credito'
    const tribs = await c.db.query<{ tributo_codigo: string; natureza: string; valor: string }>(
      `select t.tributo_codigo, t.natureza, t.valor from precificacao.operacao_tributos_origem t
         join precificacao.operacoes_fiscais o on o.id = t.operacao_id order by o.item_seq, t.tributo_codigo`,
    )
    expect(tribs.rows).toEqual([
      { tributo_codigo: 'ICMS', natureza: 'credito', valor: '170.00' },
      { tributo_codigo: 'ICMS', natureza: 'credito', valor: '85.00' },
      { tributo_codigo: 'IPI', natureza: 'credito', valor: '50.00' },
    ])
    // e a trilha registrou a ingestão com o ator
    const audit = await c.db.query<{ actor_profile_id: string }>(
      "select actor_profile_id from precificacao.audit_log where action = 'nfe_compra_ingerida'",
    )
    expect(audit.rows).toEqual([{ actor_profile_id: c.usuario }])
  })

  it('o record que chega à função SQL é o do parser REAL (direção do fornecedor: saída por tpNF=1)', () => {
    const rec = parseNfeNfce(xmlNfe())
    expect(rec.tipo_documento).toBe('nfe')
    expect(rec.chave_fiscal).toBe(CHAVE)
    expect(rec.direcao).toBe('saida')
    expect(rec.emitente_cnpj).toBe(CNPJ_FORNECEDOR)
    expect(rec.contraparte_cnpj).toBe(CNPJ_EMPRESA)
    expect(rec.competencia).toBe('2026-08-01')
    expect(rec.operacoes[1].tributos).toEqual([
      expect.objectContaining({ tributo_codigo: 'ICMS', valor: 85 }),
      expect.objectContaining({ tributo_codigo: 'IPI', valor: 50 }),
    ])
  })

  it('ICMS/PIS/COFINS viram crédito; ICMS-ST NÃO (não é crédito simples) — e o adapter marca o item como ST', async () => {
    const c = await novo()
    await processarUploadXmlNfe(c.db, args(c, xmlNfe({ itens: ITEM_ST_PIS_COFINS })))
    const tribs = await c.db.query<{ tributo_codigo: string; natureza: string }>(
      'select tributo_codigo, natureza from precificacao.operacao_tributos_origem order by tributo_codigo',
    )
    expect(tribs.rows).toEqual([
      { tributo_codigo: 'COFINS', natureza: 'credito' },
      { tributo_codigo: 'ICMS', natureza: 'credito' },
      { tributo_codigo: 'ICMSST', natureza: 'debito' },
      { tributo_codigo: 'PIS', natureza: 'credito' },
    ])
    // picker → adapter: a linha de custo sugerida soma o ST ao valor e marca regime_item 'st'
    const { operacoes } = await listarEntradasNfeDaEmpresa(c.empresa)
    expect(operacoes).toHaveLength(1)
    const comp = operacaoNfeParaComponente(operacoes[0])
    expect(comp.regime_item).toBe('st')
    expect(comp.valor_bruto).toBe('108.50') // 100,00 da operação + 8,50 de ICMS-ST destacado
    expect(comp.tributos).toMatchObject({ icms: '17.00', icms_st: '8.50', pis: '1.65', cofins: '7.60' })
  })

  it('emitente = empresa com tpNF=0 (entrada própria) também é aceita, sem flip', async () => {
    const c = await novo()
    const out = await processarUploadXmlNfe(c.db, args(c, xmlNfe({ emit: CNPJ_EMPRESA, dest: CNPJ_FORNECEDOR, tpNF: '0' })))
    expect(out.ok).toBe(true)
    expect(out.direcao).toBe('entrada') // já era entrada na ótica do emitente (= a empresa)
    const tribs = await c.db.query<{ natureza: string }>('select distinct natureza from precificacao.operacao_tributos_origem')
    expect(tribs.rows).toEqual([{ natureza: 'credito' }]) // o parser já leu crédito (entrada)
  })

  it('CNPJ ALFANUMÉRICO (RFB, jul/2026) da empresa casa com o destinatário da NF', async () => {
    const c = await novo({ cnpj: '12ABC34501DE35' })
    const out = await processarUploadXmlNfe(c.db, args(c, xmlNfe({ dest: '12.ABC.345/01DE-35' })))
    expect(out).toMatchObject({ ok: true, direcao: 'entrada', operacoes: 2 })
    // e as letras sobrevivem até o banco (o parser de origem apagava letras — a titularidade falharia)
    const ops = await c.db.query<{ contraparte_cnpj: string }>('select distinct contraparte_cnpj from precificacao.operacoes_fiscais')
    expect(ops.rows).toEqual([{ contraparte_cnpj: '12ABC34501DE35' }])
  })

  it('o cadastro só guarda CNPJ normalizado (o banco recusa máscara) — a comparação é sempre entre normalizados', async () => {
    const c = await novo()
    await expect(
      c.db.query("insert into precificacao.empresas (razao_social, cnpj) values ('X', '12.345.678/0001-95')"),
    ).rejects.toThrow(/empresas_cnpj_formato_ck/)
  })

  it('reenviar o MESMO XML não duplica nada: reenvio=true, 1 nota, as mesmas 2 operações', async () => {
    const c = await novo()
    await processarUploadXmlNfe(c.db, args(c, xmlNfe()))
    const deNovo = await processarUploadXmlNfe(c.db, args(c, xmlNfe()))
    expect(deNovo).toMatchObject({ ok: true, reenvio: true, operacoes: 2 })
    expect(await contar(c.db, 'notas_fiscais')).toBe(1)
    expect(await contar(c.db, 'operacoes_fiscais')).toBe(2)
    expect(await contar(c.db, 'operacao_tributos_origem')).toBe(3)
  })

  it('a mesma NF+item vinda de OUTRO arquivo (sha diferente) também não duplica a operação (dedup por chave+item)', async () => {
    const c = await novo()
    await processarUploadXmlNfe(c.db, args(c, xmlNfe()))
    const out = await processarUploadXmlNfe(c.db, args(c, xmlNfe().replace('<?xml version="1.0" encoding="UTF-8"?>', '<?xml version="1.0"?>')))
    expect(out.reenvio).toBe(false) // arquivo diferente…
    expect(await contar(c.db, 'notas_fiscais')).toBe(2)
    expect(await contar(c.db, 'operacoes_fiscais')).toBe(2) // …mas a operação é a mesma
  })
})

describe('processarUploadXmlNfe — titularidade (AC-114)', () => {
  it('NF emitida PELA empresa com tpNF=1 → NF_DE_VENDA, e NADA é gravado', async () => {
    const c = await novo()
    const p = processarUploadXmlNfe(c.db, args(c, xmlNfe({ emit: CNPJ_EMPRESA, dest: CNPJ_FORNECEDOR, tpNF: '1' })))
    await expect(p).rejects.toBeInstanceOf(ErroUploadXml)
    await expect(p).rejects.toMatchObject({ code: 'NF_DE_VENDA', message: expect.stringContaining('VENDA') })
    expect(await contar(c.db, 'notas_fiscais')).toBe(0)
    expect(await contar(c.db, 'operacoes_fiscais')).toBe(0)
  })

  it('CNPJs alheios (nem emitente nem destinatária) → NF_NAO_E_DA_EMPRESA mencionando os CNPJs; nada gravado', async () => {
    const c = await novo()
    const p = processarUploadXmlNfe(c.db, args(c, xmlNfe({ emit: '11111111000191', dest: '22222222000191' })))
    await expect(p).rejects.toMatchObject({ code: 'NF_NAO_E_DA_EMPRESA', message: expect.stringContaining('11111111000191') })
    await expect(p).rejects.toMatchObject({ message: expect.stringContaining(CNPJ_EMPRESA) })
    expect(await contar(c.db, 'notas_fiscais')).toBe(0)
    expect(await contar(c.db, 'operacoes_fiscais')).toBe(0)
  })

  it('a função SQL repete a checagem de titularidade (defesa em profundidade): chamada direta com NF alheia é recusada', async () => {
    const c = await novo()
    const rec = parseNfeNfce(xmlNfe({ emit: '11111111000191', dest: '22222222000191' }))
    const { rows: [nota] } = await c.db.query<{ id: string }>(
      `insert into precificacao.notas_fiscais (empresa_id, tipo_documento, nome_original, tamanho_bytes, sha256, xml_conteudo)
       values ($1, 'nfe', 'x.xml', 1, $2, '<x/>') returning id`, [c.empresa, 'a'.repeat(64)],
    )
    const { rows } = await c.db.query<{ r: { ok: boolean; code: string } }>(
      'select precificacao.ingerir_nfe_compra($1, $2, $3::jsonb, $4) as r', [c.empresa, nota.id, JSON.stringify(rec), c.usuario],
    )
    expect(rows[0].r).toEqual({ ok: false, code: 'NF_NAO_E_DA_EMPRESA' })
    expect(await contar(c.db, 'operacoes_fiscais')).toBe(0)
  })

  it('caso inexistente ou arquivado → CASO_NAO_ENCONTRADO antes de qualquer efeito', async () => {
    const c = await novo({ status: 'arquivado' })
    await expect(processarUploadXmlNfe(c.db, args(c, xmlNfe()))).rejects.toMatchObject({ code: 'CASO_NAO_ENCONTRADO' })
    await expect(
      processarUploadXmlNfe(c.db, { ...args(c, xmlNfe()), casoId: '00000000-0000-0000-0000-000000000000' }),
    ).rejects.toMatchObject({ code: 'CASO_NAO_ENCONTRADO' })
    expect(await contar(c.db, 'notas_fiscais')).toBe(0)
  })
})

describe('processarUploadXmlNfe — XML hostil, não-NF-e e falha no meio', () => {
  it('DOCTYPE → XXE bloqueado pelo parser, traduzido em mensagem de segurança; nada gravado', async () => {
    const c = await novo()
    const hostil = '<?xml version="1.0"?><!DOCTYPE nfe [<!ENTITY x SYSTEM "file:///etc/passwd">]><nfeProc>&x;</nfeProc>'
    await expect(processarUploadXmlNfe(c.db, args(c, hostil))).rejects.toMatchObject({
      code: 'XXE_BLOQUEADO',
      message: expect.stringMatching(/segurança|DOCTYPE/),
    })
    expect(await contar(c.db, 'notas_fiscais')).toBe(0)
  })

  it("arquivo não-XML ('<html>') → ErroUploadXml com mensagem pt-BR de documento inválido", async () => {
    const c = await novo()
    const p = processarUploadXmlNfe(c.db, args(c, '<html>'))
    await expect(p).rejects.toBeInstanceOf(ErroUploadXml)
    await expect(p).rejects.toMatchObject({ message: expect.stringMatching(/inválido|não é uma NF-e/i) })
  })

  // Port: substitui o VERSAO_IMUTAVEL do sistema de origem (não há versões aqui). O que se prova é a TRANSAÇÃO: o XML é
  // gravado antes da ingestão, e uma falha na ingestão não pode deixar nota órfã no banco.
  it('falha na ingestão desfaz TUDO (o XML guardado no mesmo passo não fica órfão)', async () => {
    const c = await novo()
    const quebraNaIngestao = (base: Db): Db => ({
      exec: (s) => base.exec(s),
      query: (texto, params) =>
        /ingerir_nfe_compra/.test(texto) ? Promise.reject(new Error('conexão caiu')) : base.query(texto, params),
    })
    const db: DbTransacional = {
      ...quebraNaIngestao(c.db),
      transacao: (fn) => c.db.transacao((tx) => fn(quebraNaIngestao(tx))),
    }
    await expect(processarUploadXmlNfe(db, args(c, xmlNfe()))).rejects.toThrow(/conexão caiu/)
    expect(await contar(c.db, 'notas_fiscais')).toBe(0)
    expect(await contar(c.db, 'operacoes_fiscais')).toBe(0)
  })
})

describe('listarEntradasNfeDaEmpresa — o picker (query real)', () => {
  it('lista as ENTRADAS da empresa com os tributos; canceladas na origem somem; outra empresa não vê', async () => {
    const c = await novo()
    await processarUploadXmlNfe(c.db, args(c, xmlNfe()))
    const lista = await listarEntradasNfeDaEmpresa(c.empresa)
    expect(lista.truncado).toBe(false)
    expect(lista.operacoes.map((o) => o.item_seq)).toEqual([1, 2])
    expect(lista.operacoes[1].operacao_tributos_origem).toEqual([
      { tributo_codigo: 'ICMS', natureza: 'credito', valor: '85.00' },
      { tributo_codigo: 'IPI', natureza: 'credito', valor: '50.00' },
    ])
    expect(lista.operacoes[0].numero).toBe(12345)

    // outra empresa (mesmo banco) não enxerga as compras desta
    const outra = await criarEmpresa(c.db, { cnpj: '33444555000181' })
    await expect(listarEntradasNfeDaEmpresa(outra)).resolves.toEqual({ operacoes: [], truncado: false })

    // cancelamento NA ORIGEM (evento): a função SQL marca as operações da chave; o picker não as lista
    const rec = { ...parseNfeNfce(xmlNfe()), cancelada: true }
    const { rows: [nota] } = await c.db.query<{ id: string }>('select id from precificacao.notas_fiscais limit 1')
    const { rows } = await c.db.query<{ r: { ok: boolean; cancelada: boolean; operacoes_afetadas: number } }>(
      'select precificacao.ingerir_nfe_compra($1, $2, $3::jsonb, $4) as r', [c.empresa, nota.id, JSON.stringify(rec), c.usuario],
    )
    expect(rows[0].r).toMatchObject({ ok: true, cancelada: true, operacoes_afetadas: 2 })
    await expect(listarEntradasNfeDaEmpresa(c.empresa)).resolves.toEqual({ operacoes: [], truncado: false })
  })
})
