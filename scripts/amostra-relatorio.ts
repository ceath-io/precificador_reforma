// npm run relatorio:amostra [pasta-de-saída]
//
// Gera PDFs e planilhas de EXEMPLO a partir das fixtures reais do motor (__tests__/fixtures/precificacao),
// sem banco e sem rede — para revisar o visual do relatório depois de mexer na marca (lib/relatorio/marca.ts).
import fs from 'node:fs'
import path from 'node:path'
import { montarPdfPrecificacao } from '../app/(app)/precificacao/_lib/export-pdf'
import { montarWorkbookPrecificacao } from '../app/(app)/precificacao/_lib/export-xlsx'
import type { CasoDetalhe, CasoDTO, ColunaDTO } from '../app/(app)/precificacao/_lib/types'
import { ENGINE_VERSION_PRECO_OPERACAO } from '../lib/fiscal/motor/preco-operacao/colunas'

const SAIDA = path.resolve(process.argv[2] ?? 'amostras')
const FIX = path.join(process.cwd(), '__tests__', 'fixtures', 'precificacao')

function caso(over: Partial<CasoDTO>): CasoDTO {
  return {
    id: '405a2b70-c368-40c9-8897-bb8fd50ad0eb', empresa_id: '5b2f0d7e-3a41-4a3b-9c31-2f6a1e2d4c55',
    regime_vendedor: 'PRESUMIDO', simples_anexo: null, simples_rbt12: null, simples_modo_reforma: null,
    nome: 'Máquina de solda MIG 250', descricao: null, unidade: 'unidade', naturezas: ['revenda'],
    ncm: '8515.39.00', nbs: null, cclasstrib: null, cst_ibscbs: null, municipio_ibge: '4314902',
    comissao_rate: '0.0300000000', taxa_financeira_rate: '0', rateio_fixas_rate: '0',
    margem_alvo_rate: '0.2500000000', objetivo: 'keep_margin_percent', preco_hoje: null, lucro_alvo: null,
    cliente_tipo: 'b2b', cliente_regime: 'REGULAR', cliente_credita_pis_cofins: true, cliente_uf: 'RS',
    icms_saida_rate: '0.1700000000', ipi_saida_rate: '0', is_rate: '0', iss_saida_rate: '0',
    credito_comprador_frac: '1', repasse_fornecedor_frac: '1', anos_ref: [], enquadramento_misto: null,
    pis_cofins_regime: null, parcelas: [], status: 'calculado', input_hash: 'deadbeefcafef00d1234567890abcdef',
    engine_version: ENGINE_VERSION_PRECO_OPERACAO, created_at: '2026-11-03T12:00:00.000Z',
    updated_at: '2026-11-03T13:15:00.000Z', ...over,
  }
}

function detalhe(arquivo: string, over: Partial<CasoDTO>): CasoDetalhe {
  const colunas = JSON.parse(fs.readFileSync(path.join(FIX, arquivo), 'utf-8')) as ColunaDTO[]
  const hoje = colunas.find((c) => c.lado === 'hoje')!
  return {
    caso: caso(over),
    componentes: [],
    empresa: {
      id: '5b2f0d7e-3a41-4a3b-9c31-2f6a1e2d4c55', nome_empresa: 'Comércio de Máquinas Exemplo Ltda',
      nome_fantasia: null, cnpj: '11222333000181', regime_tributario: over.regime_vendedor ?? 'PRESUMIDO',
      estado: 'RS', municipio: 'Porto Alegre', municipio_ibge: '4314902', inscricao_estadual: null, ativa: true,
    },
    ultimoResultado: {
      id: 'a1d49dd5-a021-46ab-bf50-ee6f3c3d5f9e', engineVersion: ENGINE_VERSION_PRECO_OPERACAO,
      inputHash: 'deadbeefcafef00d1234567890abcdef', calculatedAt: '2026-11-03T13:15:00.000Z',
      hoje, anos: colunas.filter((c) => c.lado === 'reforma'), avisos: [],
    },
    resultadoDesatualizado: false,
  }
}

async function main() {
  fs.mkdirSync(SAIDA, { recursive: true })
  const emissor = { nome: 'Usuária de Exemplo', email: 'exemplo@escritorio.com.br' }
  const casos: Array<[string, CasoDetalhe]> = [
    ['presumido-revenda', detalhe('colunas-presumido-revenda.json', {})],
    ['simples-revenda', detalhe('colunas-simples-revenda.json', {
      regime_vendedor: 'SIMPLES', simples_anexo: 'I', simples_rbt12: '1200000.00', simples_modo_reforma: 'por_dentro',
    })],
  ]
  for (const [nome, d] of casos) {
    fs.writeFileSync(path.join(SAIDA, `${nome}.pdf`), await montarPdfPrecificacao(d, emissor))
    fs.writeFileSync(path.join(SAIDA, `${nome}.xlsx`), Buffer.from(await montarWorkbookPrecificacao(d, emissor)))
    console.log(`✔ ${path.join(SAIDA, nome)}.pdf / .xlsx`)
  }
}

main().catch((e) => {
  console.error('✖', (e as Error).stack ?? e)
  process.exit(1)
})
