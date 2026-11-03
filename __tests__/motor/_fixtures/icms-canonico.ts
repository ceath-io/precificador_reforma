// Tabela canônica do ICMS de Santa Catarina (catálogo S0). Alíquotas núcleo do RICMS/SC (art. 26) +
// interestaduais (Res. Senado). STARTER — as listas por NCM (supérfluos/cesta) são confirmadas/expandidas
// pelo Mauro; o seal definitivo é uma EFD-ICMS/IPI real. Usada em teste; runtime = parameter_set no catálogo.
import type { TabelaIcms } from '@/lib/fiscal/motor/regimes/icms'

export const TABELA_ICMS_SC: TabelaIcms = {
  fonte:
    'RICMS/SC Dec.2.870/2001 art.26 (17% geral, 25% supérfluos Anexo 1 Seção I) + Res.Senado 22/89 e 13/2012 (interestaduais); ' +
    'cesta ISENTA = Lei 19.397/2025 (NCMs literais, só VAREJO a consumidor final, até 31/12/2026); ' +
    'cesta REDUZIDA (7%) = Anexo 2 art.11-A, concedida por DESCRIÇÃO — NCMs são mapeamento [CONFIRMAR]. ' +
    'STARTER: muda por pacote tributário anual; Mauro confirma antes de selar.',
  internas: {
    geral: '0.17',
    entreContribuintes: '0.12',
    superfluos: '0.25',
    energiaComunicacao: '0.17',
  },
  interestaduais: {
    com12: '0.12',
    demais: '0.07',
    importado: '0.04',
    ufs12: ['RS', 'PR', 'SP', 'RJ', 'MG'], // destinos Sul/Sudeste exceto ES
  },
  fcp: '0.00', // SC não tem FCP
  basePorDentro: true,
  reducaoCestaBasicaCargaEfetiva: '0.07',
  // NCMs por prefixo (o motor casará por prefixo). Supérfluos e isenta = alta confiança; reduzida = mapeamento
  // a confirmar (o benefício é por descrição). Arroz/feijão/farinhas aparecem em ISENTA (varejo) E REDUZIDA
  // (demais operações) — o motor S1 decide pela etapa da operação, não só pelo NCM.
  classificacaoNcm: {
    superfluos: ['2203', '2204', '2205', '2206', '2208', '2402', '2403', '3303', '3304', '3305', '3307', '8801', '43', '93'],
    cestaReduzida: ['0203', '0206', '0207', '0401', '0713', '0903', '1006', '1101', '110220', '110620', '11029000', '1902', '1905', '04090000', '19012010', '19012020', '19012090'],
    cestaIsenta: ['10062010', '10062020', '10063011', '10063021', '07133319', '07133399', '11010010', '11022000', '11029000', '11062000'],
  },
}
