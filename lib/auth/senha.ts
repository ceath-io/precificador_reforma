// Hash de senha com scrypt (nativo do Node — sem dependência binária para compilar no servidor).
// Formato guardado: scrypt$N$r$p$<salt base64url>$<hash base64url>. Os parâmetros viajam no próprio hash,
// então dá para endurecer o custo no futuro sem invalidar as senhas antigas.
import { randomBytes, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from 'node:crypto'

const N = 16384
const R = 8
const P = 1
const TAMANHO_CHAVE = 64

function scrypt(senha: string, salt: Buffer, tamanho: number, opts: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCb(senha.normalize('NFKC'), salt, tamanho, { ...opts, maxmem: 64 * 1024 * 1024 }, (err, chave) =>
      err ? reject(err) : resolve(chave),
    )
  })
}

export const SENHA_MIN = 10
export const SENHA_MAX = 200

/** Regra de senha única para todas as telas (mensagem pt-BR) — null = válida. */
export function problemaDaSenha(senha: string): string | null {
  if (senha.length < SENHA_MIN) return `A senha precisa ter pelo menos ${SENHA_MIN} caracteres.`
  if (senha.length > SENHA_MAX) return `A senha pode ter no máximo ${SENHA_MAX} caracteres.`
  if (!/[A-Za-zÀ-ÿ]/.test(senha) || !/\d/.test(senha)) return 'Use letras e números na senha.'
  return null
}

export async function hashSenha(senha: string): Promise<string> {
  const salt = randomBytes(16)
  const chave = await scrypt(senha, salt, TAMANHO_CHAVE, { N, r: R, p: P })
  return ['scrypt', N, R, P, salt.toString('base64url'), chave.toString('base64url')].join('$')
}

/** Comparação em tempo constante. Hash malformado = false (nunca lança para quem chama). */
export async function verificarSenha(senha: string, guardado: string): Promise<boolean> {
  const partes = guardado.split('$')
  if (partes.length !== 6 || partes[0] !== 'scrypt') return false
  const [, n, r, p, saltB64, hashB64] = partes
  const esperado = Buffer.from(hashB64, 'base64url')
  if (esperado.length === 0) return false
  try {
    const chave = await scrypt(senha, Buffer.from(saltB64, 'base64url'), esperado.length, {
      N: Number(n), r: Number(r), p: Number(p),
    })
    return chave.length === esperado.length && timingSafeEqual(chave, esperado)
  } catch {
    return false
  }
}

// Hash válido de uma senha que ninguém sabe: usado quando o e-mail não existe, para que o tempo de
// resposta do login não revele quais e-mails têm conta.
let hashFantasma: Promise<string> | null = null
export function hashParaComparacaoFantasma(): Promise<string> {
  hashFantasma ??= hashSenha(randomBytes(32).toString('hex'))
  return hashFantasma
}
