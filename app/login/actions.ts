'use server'

import { redirect } from 'next/navigation'
import { z } from 'zod'
import { definirCookieSessao, metaDoRequest } from '@/lib/auth'
import { destinoSeguro } from '@/lib/auth/destino'
import { autenticar, MSG_LOGIN } from '@/lib/auth/login'
import { getDb } from '@/lib/db/server'

export interface EstadoLogin {
  erro?: string
  email?: string
}

const schema = z.object({
  email: z.string().trim().min(3, 'Informe o e-mail.').max(200).email('E-mail inválido.'),
  senha: z.string().min(1, 'Informe a senha.').max(200),
  volta: z.string().max(500).optional(),
})

export async function entrar(_anterior: EstadoLogin, formData: FormData): Promise<EstadoLogin> {
  const parsed = schema.safeParse({
    email: formData.get('email'),
    senha: formData.get('senha'),
    volta: formData.get('volta') ?? undefined,
  })
  const email = String(formData.get('email') ?? '')
  if (!parsed.success) return { erro: parsed.error.issues[0]?.message ?? 'Dados inválidos.', email }

  let resultado
  try {
    resultado = await autenticar(getDb(), parsed.data.email, parsed.data.senha, await metaDoRequest())
  } catch (e) {
    console.error('[login] falha inesperada:', (e as Error).message)
    return { erro: 'Não foi possível entrar agora. Tente de novo em instantes.', email }
  }
  if (!resultado.ok) return { erro: MSG_LOGIN[resultado.motivo], email }

  await definirCookieSessao(resultado.token, resultado.expiraEm)
  redirect(resultado.deveTrocarSenha ? '/conta/senha' : destinoSeguro(parsed.data.volta))
}
