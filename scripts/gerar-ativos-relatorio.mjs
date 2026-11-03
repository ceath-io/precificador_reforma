// node scripts/gerar-ativos-relatorio.mjs
//
// Gera lib/relatorio/ativos.generated.ts a partir de assets/relatorio/** (fontes TTF já recortadas para o
// latim/cp1252 e logos PNG da marca do relatório). O PDF é montado no servidor com jsPDF, que recebe as
// fontes e imagens em base64; embutir num módulo TS (e não ler do disco em runtime) faz o arquivo viajar
// com o bundle do Next — inclusive no `output: 'standalone'`, onde arquivo solto não é copiado.
//
// Rode de novo sempre que trocar uma fonte ou logo em assets/relatorio.
import fs from 'node:fs'
import path from 'node:path'

const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..')
const ORIGEM = path.join(RAIZ, 'assets', 'relatorio')
const DESTINO = path.join(RAIZ, 'lib', 'relatorio', 'ativos.generated.ts')

const b64 = (arquivo) => fs.readFileSync(arquivo).toString('base64')

const fontes = fs.readdirSync(path.join(ORIGEM, 'fontes')).filter((f) => f.endsWith('.ttf')).sort()
const logos = fs.readdirSync(path.join(ORIGEM, 'marca')).filter((f) => f.endsWith('.png')).sort()

const linhas = [
  '// ARQUIVO GERADO por scripts/gerar-ativos-relatorio.mjs a partir de assets/relatorio/** — NÃO EDITE À MÃO.',
  '// Fontes: Forum, Lora e Montserrat (SIL Open Font License 1.1 — ver assets/relatorio/fontes/OFL-*.txt),',
  '// recortadas para o latim/cp1252. Logos: manual de marca da organização do relatório.',
  '',
  'export const FONTES_TTF_BASE64: Readonly<Record<string, string>> = {',
  ...fontes.map((f) => `  '${f}': '${b64(path.join(ORIGEM, 'fontes', f))}',`),
  '}',
  '',
  'export const LOGOS_PNG_BASE64: Readonly<Record<string, string>> = {',
  ...logos.map((f) => `  '${f.replace(/\.png$/, '')}': '${b64(path.join(ORIGEM, 'marca', f))}',`),
  '}',
  '',
]
fs.mkdirSync(path.dirname(DESTINO), { recursive: true })
fs.writeFileSync(DESTINO, linhas.join('\n'))
console.log(`✔ ${path.relative(RAIZ, DESTINO)} — ${fontes.length} fontes, ${logos.length} logos, ${(fs.statSync(DESTINO).size / 1024).toFixed(0)} KB`)
