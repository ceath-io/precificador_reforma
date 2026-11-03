// Leitura do TEXTO desenhado num PDF do jsPDF (sem compressão de conteúdo), para os testes do relatório.
//
// No sistema de origem o papel usava a helvetica embutida (WinAnsi) e o texto aparecia cru como `(texto) Tj`.
// Com as fontes da MARCA (TrueType, codificação Identity-H) o jsPDF grava o texto como IDs de glifo em
// hexadecimal — `<0041002b…> Tj` — e publica, para cada fonte, um mapa ToUnicode. Este leitor faz o que
// um leitor de PDF faz: acompanha o `Tf` corrente e decodifica cada `Tj` pelo ToUnicode daquela fonte.
// Devolve as strings NA ORDEM em que foram desenhadas (uma por `Tj`), como o helper antigo.

type Mapa = Map<number, string>

function objetos(cru: string): Map<number, string> {
  const out = new Map<number, string>()
  const re = /(\d+) 0 obj\s*([\s\S]*?)endobj/g
  let m: RegExpExecArray | null
  while ((m = re.exec(cru)) !== null) out.set(Number(m[1]), m[2])
  return out
}

function hexParaTexto(hex: string): string {
  let s = ''
  for (let i = 0; i + 4 <= hex.length; i += 4) s += String.fromCharCode(parseInt(hex.slice(i, i + 4), 16))
  return s
}

function lerToUnicode(stream: string): Mapa {
  const mapa: Mapa = new Map()
  for (const bloco of stream.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
    for (const [, de, para] of bloco[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g)) {
      mapa.set(parseInt(de, 16), hexParaTexto(para))
    }
  }
  for (const bloco of stream.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    for (const [, ini, fim, dest] of bloco[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g)) {
      const a = parseInt(ini, 16)
      const b = parseInt(fim, 16)
      const base = parseInt(dest, 16)
      for (let c = a; c <= b; c++) mapa.set(c, String.fromCharCode(base + (c - a)))
    }
  }
  return mapa
}

/** Nome do recurso de fonte (/F15) → mapa ToUnicode (null = fonte padrão WinAnsi, texto literal). */
function fontesDoPdf(cru: string): Map<string, Mapa | null> {
  const objs = objetos(cru)
  const out = new Map<string, Mapa | null>()
  const dict = /\/Font\s*<<([\s\S]*?)>>/.exec(cru)
  if (!dict) return out
  for (const [, nome, num] of dict[1].matchAll(/\/(F\d+)\s+(\d+) 0 R/g)) {
    const fonte = objs.get(Number(num)) ?? ''
    const tu = /\/ToUnicode (\d+) 0 R/.exec(fonte)
    out.set(nome, tu ? lerToUnicode(objs.get(Number(tu[1])) ?? '') : null)
  }
  return out
}

/** As strings DESENHADAS, na ordem do arquivo (uma por operador `Tj`), já decodificadas para Unicode. */
export function textosDoPdf(bytes: Uint8Array): string[] {
  const cru = Buffer.from(bytes).toString('latin1')
  const fontes = fontesDoPdf(cru)
  const out: string[] = []
  let atual: Mapa | null = null
  const re = /\/(F\d+)\s+[\d.]+\s+Tf|<([0-9a-fA-F]*)>\s*Tj|\(((?:\\[\s\S]|[^\\()])*)\)\s*Tj/g
  let m: RegExpExecArray | null
  while ((m = re.exec(cru)) !== null) {
    if (m[1]) {
      atual = fontes.get(m[1]) ?? null
    } else if (m[2] !== undefined) {
      let s = ''
      for (let i = 0; i + 4 <= m[2].length; i += 4) {
        const cid = parseInt(m[2].slice(i, i + 4), 16)
        // glifo sem ToUnicode = o "quadradinho" que o leitor também não saberia ler: vira U+FFFD
        s += atual?.get(cid) ?? '�'
      }
      out.push(s)
    } else if (m[3] !== undefined) {
      out.push(m[3].replace(/\\([\\()])/g, '$1'))
    }
  }
  return out
}

/** Fontes efetivamente usadas pelo texto (BaseFont), para provar que o papel saiu na tipografia da marca. */
export function fontesUsadas(bytes: Uint8Array): string[] {
  const cru = Buffer.from(bytes).toString('latin1')
  const objs = objetos(cru)
  const dict = /\/Font\s*<<([\s\S]*?)>>/.exec(cru)
  const porNome = new Map<string, string>()
  for (const [, nome, num] of dict?.[1].matchAll(/\/(F\d+)\s+(\d+) 0 R/g) ?? []) {
    const base = /\/BaseFont \/([\w-]+)/.exec(objs.get(Number(num)) ?? '')
    if (base) porNome.set(nome, base[1])
  }
  const usados = new Set<string>()
  for (const [, nome] of cru.matchAll(/\/(F\d+)\s+[\d.]+\s+Tf/g)) usados.add(porNome.get(nome) ?? nome)
  return [...usados].sort()
}
