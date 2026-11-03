// Identidade da INSTALAÇÃO (uma organização por instalação). O sistema é InovaSala; o relatório PDF sai
// com a marca da organização que o usa (hoje, a Contabilidade Ramos — ver lib/relatorio/marca.ts).
export const ORGANIZACAO_NOME = process.env.ORGANIZACAO_NOME?.trim() || 'Contabilidade Ramos'

export const PRODUTO_NOME = 'Precificação'
export const PRODUTO_DESCRICAO = 'Precificação tributária por operação — hoje e na Reforma (IBS/CBS).'
