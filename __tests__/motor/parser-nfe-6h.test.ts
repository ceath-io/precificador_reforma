/**
 * EMENDA 6h — a leitura da NF-e de compra (COMP-3, COMP-4, COMP-5 da revisão adversarial de 02/12/2026).
 *
 * O parser da origem é copiado verbatim pelo hub, e é do registro dele que o hub monta a linha de custo. Três
 * lacunas faziam a compra chegar errada ao motor:
 *   COMP-3 — CST 60 (e CSOSN 500): o ICMS-ST retido antes vem em vBCSTRet/vICMSSTRet, não em vBCST/vICMSST, e
 *            ficava fora do registro — a revenda substituída entrava como normal e sem ICMS-ST.
 *   COMP-4 — PISNT/COFINSNT (CST 04 a 09) não têm vBC nem vPIS: o grupo era descartado e a linha chegava "em
 *            branco" (= não informado), e o Lucro Real creditava 9,25% onde a nota diz zero.
 *   COMP-5 — CSOSN 101/201: o crédito de ICMS que o fornecedor do Simples permite (pCredSN, vCredICMSSN) se
 *            perdia, porque esses grupos não têm vBC nem vICMS.
 * A prova da revisão (completude-parser-nfe.test.ts) afirmava a falta; aqui o registro novo é afirmado campo a
 * campo. Os itens de sempre (ICMS00, ICMS10, PISAliq) seguem idênticos.
 */
import { parseNfeNfce, PARSER_VERSION_NFE } from '@/lib/fiscal/parsers/nfe'
import type { TributoOrigem } from '@/lib/fiscal/parsers/types'

const CNPJ_EMPRESA = '12345678000195'
const CNPJ_FORNECEDOR = '98765432000198'
const CHAVE = '42' + '2608' + CNPJ_FORNECEDOR + '55' + '001' + '000012345' + '1' + '00001234' + '0'

function det(n: number, imposto: string, vProd = '1000.00'): string {
  return `
  <det nItem="${n}">
    <prod><cProd>P${n}</cProd><xProd>Item ${n}</xProd><NCM>40111000</NCM><CFOP>5405</CFOP>
      <qCom>1.0000</qCom><vProd>${vProd}</vProd></prod>
    <imposto>${imposto}</imposto>
  </det>`
}

function nfe(itens: string, tpNF = '1'): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00"><NFe>
  <infNFe Id="NFe${CHAVE}" versao="4.00">
    <ide><cUF>42</cUF><mod>55</mod><serie>1</serie><nNF>12345</nNF><dhEmi>2026-08-15T10:30:00-03:00</dhEmi><tpNF>${tpNF}</tpNF></ide>
    <emit><CNPJ>${CNPJ_FORNECEDOR}</CNPJ><enderEmit><UF>SC</UF></enderEmit></emit>
    <dest><CNPJ>${CNPJ_EMPRESA}</CNPJ><enderDest><cMun>4204202</cMun><UF>SC</UF></enderDest></dest>
    ${itens}
  </infNFe></NFe></nfeProc>`
}

const ITENS = [
  // 1 — revenda substituída: CST 60, ST retido antes; PIS/COFINS monofásicos (CST 04, sem valor)
  det(1, `<ICMS><ICMS60><orig>0</orig><CST>60</CST><vBCSTRet>1400.00</vBCSTRet><pST>17.00</pST><vICMSSubstituto>120.00</vICMSSubstituto><vICMSSTRet>118.00</vICMSSTRet></ICMS60></ICMS>
    <PIS><PISNT><CST>04</CST></PISNT></PIS>
    <COFINS><COFINSNT><CST>04</CST></COFINSNT></COFINS>`),
  // 2 — alíquota zero com o grupo de alíquota (CST 01, vPIS 0): já saía com valor 0 e segue igual
  det(2, `<ICMS><ICMS00><orig>0</orig><CST>00</CST><vBC>500.00</vBC><pICMS>7.00</pICMS><vICMS>35.00</vICMS></ICMS00></ICMS>
    <PIS><PISAliq><CST>01</CST><vBC>500.00</vBC><pPIS>0.00</pPIS><vPIS>0.00</vPIS></PISAliq></PIS>
    <COFINS><COFINSAliq><CST>01</CST><vBC>500.00</vBC><pCOFINS>0.00</pCOFINS><vCOFINS>0.00</vCOFINS></COFINSAliq></COFINS>`, '500.00'),
  // 3 — fornecedor do Simples, CSOSN 101: o crédito permitido (LC 123 art. 23 §1º); PIS/COFINS "outras" zerados
  det(3, `<ICMS><ICMSSN101><orig>0</orig><CSOSN>101</CSOSN><pCredSN>2.56</pCredSN><vCredICMSSN>20.48</vCredICMSSN></ICMSSN101></ICMS>
    <PIS><PISOutr><CST>99</CST><vBC>0.00</vBC><pPIS>0.00</pPIS><vPIS>0.00</vPIS></PISOutr></PIS>
    <COFINS><COFINSOutr><CST>99</CST><vBC>0.00</vBC><pCOFINS>0.00</pCOFINS><vCOFINS>0.00</vCOFINS></COFINSOutr></COFINS>`, '800.00'),
  // 4 — fornecedor do Simples, CSOSN 201: crédito permitido E ICMS-ST destacado nesta nota; suspensão (09) e isenção (07)
  det(4, `<ICMS><ICMSSN201><orig>0</orig><CSOSN>201</CSOSN><modBCST>4</modBCST><pMVAST>40.00</pMVAST><vBCST>840.00</vBCST><pICMSST>18.00</pICMSST><vICMSST>91.20</vICMSST><pCredSN>1.25</pCredSN><vCredICMSSN>7.50</vCredICMSSN></ICMSSN201></ICMS>
    <PIS><PISNT><CST>09</CST></PISNT></PIS>
    <COFINS><COFINSNT><CST>07</CST></COFINSNT></COFINS>`, '600.00'),
  // 5 — revenda substituída comprada de optante do Simples: CSOSN 500, ST retido antes; alíquota zero (06)
  det(5, `<ICMS><ICMSSN500><orig>0</orig><CSOSN>500</CSOSN><vBCSTRet>300.00</vBCSTRet><pST>18.00</pST><vICMSSTRet>54.00</vICMSSTRet></ICMSSN500></ICMS>
    <PIS><PISNT><CST>06</CST></PISNT></PIS>
    <COFINS><COFINSNT><CST>06</CST></COFINSNT></COFINS>`, '250.00'),
  // 6 — o de sempre: ICMS10 com ST destacado e PIS/COFINS com valor; grupo "outras" só com CST não vira tributo
  det(6, `<ICMS><ICMS10><orig>0</orig><CST>10</CST><vBC>100.00</vBC><pICMS>17.00</pICMS><vICMS>17.00</vICMS><vBCST>150.00</vBCST><pICMSST>17.00</pICMSST><vICMSST>8.50</vICMSST></ICMS10></ICMS>
    <PIS><PISAliq><CST>01</CST><vBC>100.00</vBC><pPIS>1.65</pPIS><vPIS>1.65</vPIS></PISAliq></PIS>
    <COFINS><COFINSOutr><CST>99</CST></COFINSOutr></COFINS>`, '100.00'),
].join('')

const tributos = (op: { tributos: TributoOrigem[] }) =>
  op.tributos.map((t) => [t.tributo_codigo, t.valor, t.base_calculo, t.aliquota, t.cst_codigo, t.natureza])

describe('6h — leitura da NF-e de compra (COMP-3, COMP-4, COMP-5)', () => {
  const rec = parseNfeNfce(nfe(ITENS))

  it('a versão do parser mudou: o registro de antes não tem os tributos novos', () => {
    expect(PARSER_VERSION_NFE).toBe('pt-nfe-2')
    expect(rec.parser_version).toBe('pt-nfe-2')
  })

  it('COMP-3: CST 60 → ICMSSTRET com vBCSTRet, pST e vICMSSTRet; PISNT/COFINSNT CST 04 → valor 0 com o CST', () => {
    const op = rec.operacoes[0]
    expect(op.cst_icms).toBe('60')
    expect(tributos(op)).toEqual([
      ['ICMSSTRET', 118, 1400, 17, '60', 'debito'],
      ['PIS', 0, null, null, '04', 'debito'],
      ['COFINS', 0, null, null, '04', 'debito'],
    ])
    // o ST retido já está dentro do vProd: o valor da operação não muda
    expect(op.valor_operacao).toBe(1000)
  })

  it('alíquota zero no grupo de alíquota (vPIS 0) segue como sempre: valor 0, base e CST', () => {
    expect(tributos(rec.operacoes[1])).toEqual([
      ['ICMS', 35, 500, 7, '00', 'debito'],
      ['PIS', 0, 500, 0, '01', 'debito'],
      ['COFINS', 0, 500, 0, '01', 'debito'],
    ])
  })

  it('COMP-5: CSOSN 101 → ICMSSN com pCredSN e vCredICMSSN (sem base); PISOutr/COFINSOutr zerados com o CST', () => {
    const op = rec.operacoes[2]
    expect(op.cst_icms).toBe('101')
    expect(tributos(op)).toEqual([
      ['ICMSSN', 20.48, null, 2.56, '101', 'debito'],
      ['PIS', 0, 0, 0, '99', 'debito'],
      ['COFINS', 0, 0, 0, '99', 'debito'],
    ])
  })

  it('CSOSN 201: o ST destacado nesta nota (ICMSST) e o crédito permitido (ICMSSN); suspensão e isenção → valor 0', () => {
    expect(tributos(rec.operacoes[3])).toEqual([
      ['ICMSST', 91.2, 840, 18, null, 'debito'],
      ['ICMSSN', 7.5, null, 1.25, '201', 'debito'],
      ['PIS', 0, null, null, '09', 'debito'],
      ['COFINS', 0, null, null, '07', 'debito'],
    ])
  })

  it('COMP-3 no Simples: CSOSN 500 → ICMSSTRET; alíquota zero (CST 06) → valor 0', () => {
    const op = rec.operacoes[4]
    expect(op.cst_icms).toBe('500')
    expect(tributos(op)).toEqual([
      ['ICMSSTRET', 54, 300, 18, '500', 'debito'],
      ['PIS', 0, null, null, '06', 'debito'],
      ['COFINS', 0, null, null, '06', 'debito'],
    ])
  })

  it('o de sempre segue idêntico: ICMS10 dá ICMS + ICMSST; grupo "outras" só com o CST não inventa tributo', () => {
    expect(tributos(rec.operacoes[5])).toEqual([
      ['ICMS', 17, 100, 17, '10', 'debito'],
      ['ICMSST', 8.5, 150, 17, '10', 'debito'],
      ['PIS', 1.65, 100, 1.65, '01', 'debito'],
    ])
  })

  it('na nota de entrada (tpNF 0) a natureza é crédito, como para os tributos de sempre', () => {
    const entrada = parseNfeNfce(nfe(ITENS, '0'))
    expect(entrada.operacoes[0].tributos.map((t) => t.natureza)).toEqual(['credito', 'credito', 'credito'])
    expect(entrada.operacoes[2].tributos[0]).toMatchObject({ tributo_codigo: 'ICMSSN', natureza: 'credito', valor: 20.48 })
  })
})
