// Identidade visual do RELATÓRIO PDF — Manual da Marca da Contabilidade Ramos (2026).
//
//   Paleta (pág. 6 do manual): #15305F marinho · #0E44A9 azul institucional · #242424 grafite ·
//                              #666768 cinza · #000000 · #FFFFFF
//   Tipografia (pág. 9): FORUM (títulos de destaque), LORA (títulos e texto de leitura),
//                        MONTSERRAT (texto de apoio, dados, tabelas)
//   Logo (pág. 7): versões em cor sólida sobre branco e branca sobre as cores da marca; nunca distorcida,
//                  recolorida fora da paleta ou sobre fundo sem contraste (pág. 8).
//
// O SISTEMA é InovaSala (a tela); o PAPEL que vai para o cliente final sai com a marca da organização.
// Trocar de organização = trocar esta paleta, os logos em assets/relatorio/marca e rodar
// scripts/gerar-ativos-relatorio.mjs. Nada de cor ou fonte do relatório mora fora deste arquivo.
import type { jsPDF } from 'jspdf'
import { ORGANIZACAO_NOME } from '@/lib/marca/organizacao'
import { FONTES_TTF_BASE64, LOGOS_PNG_BASE64 } from './ativos.generated'

export type Rgb = [number, number, number]

export const COR = {
  marinho: [21, 48, 95] as Rgb, //       #15305F — faixa, cabeçalho de tabela, texto de destaque
  azul: [14, 68, 169] as Rgb, //         #0E44A9 — fios, números de capa, acento
  grafite: [36, 36, 36] as Rgb, //       #242424 — texto corrido
  cinza: [102, 103, 104] as Rgb, //      #666768 — texto de apoio, rodapé
  branco: [255, 255, 255] as Rgb,
  // Derivadas da paleta (tints do marinho/azul sobre branco) — só fundo, nunca texto:
  fundoSuave: [240, 243, 249] as Rgb, // linha zebrada, caixa da frase
  fundoDestaque: [226, 233, 246] as Rgb, // linha de total
  fio: [208, 216, 230] as Rgb, //        bordas finas de tabela
  // Semântica de ALERTA (fora da paleta da marca de propósito: aviso tem de parecer aviso).
  alertaFundo: [255, 246, 229] as Rgb,
  alertaTexto: [138, 75, 6] as Rgb,
} as const

/** Famílias registradas no jsPDF. 'bold' de cada família aponta para o peso SemiBold/Bold da marca. */
export const FONTE = {
  titulo: 'Forum', //     só em texto FIXO do sistema (a Forum não tem ª º ² ½ …)
  secao: 'Lora',
  corpo: 'Montserrat',
} as const

const REGISTRO: ReadonlyArray<readonly [arquivo: string, familia: string, estilo: string]> = [
  ['Forum-Regular.ttf', 'Forum', 'normal'],
  ['Lora-Regular.ttf', 'Lora', 'normal'],
  ['Lora-SemiBold.ttf', 'Lora', 'bold'],
  ['Lora-Italic.ttf', 'Lora', 'italic'],
  ['Montserrat-Regular.ttf', 'Montserrat', 'normal'],
  ['Montserrat-SemiBold.ttf', 'Montserrat', 'bold'],
]

/** Registra as fontes da marca no documento. Falta de arquivo = erro alto (nunca cai na Helvetica calado). */
export function registrarFontes(doc: jsPDF): void {
  for (const [arquivo, familia, estilo] of REGISTRO) {
    const b64 = FONTES_TTF_BASE64[arquivo]
    if (!b64) throw new Error(`Fonte do relatório ausente: ${arquivo} (rode scripts/gerar-ativos-relatorio.mjs)`)
    doc.addFileToVFS(arquivo, b64)
    doc.addFont(arquivo, familia, estilo)
  }
}

export type VersaoLogo = 'logo-ramos-navy' | 'logo-ramos-branco' | 'logo-ramos-grafite'

/** PNG do logo (data URL) + proporção, para desenhar sem distorcer (manual, pág. 8). */
export function logo(versao: VersaoLogo): { dataUrl: string; proporcao: number } {
  const b64 = LOGOS_PNG_BASE64[versao]
  if (!b64) throw new Error(`Logo do relatório ausente: ${versao}`)
  // 600 × 164 px (todas as versões saem do mesmo recorte — ver assets/relatorio/marca)
  return { dataUrl: `data:image/png;base64,${b64}`, proporcao: 600 / 164 }
}

export const ORGANIZACAO_RELATORIO = ORGANIZACAO_NOME
