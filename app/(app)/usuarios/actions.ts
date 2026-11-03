'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { requirePermission } from '@/lib/auth'
import { getDb } from '@/lib/db/server'
import { alterarUsuario, criarUsuario, ErroUsuario, redefinirSenha } from '@/lib/usuarios/repositorio'

export interface EstadoNovoUsuario {
  erro?: string
  criado?: { email: string; senha: string }
}

const novoSchema = z.object({
  nome: z.string().trim().min(2, 'Informe o nome.').max(120),
  email: z.string().trim().toLowerCase().email('E-mail inválido.').max(200),
  papel: z.enum(['admin', 'usuario']),
})

export async function novoUsuario(_anterior: EstadoNovoUsuario, formData: FormData): Promise<EstadoNovoUsuario> {
  let ator
  try {
    ator = await requirePermission('usuarios:admin')
  } catch {
    return { erro: 'Só administradores gerenciam usuários.' }
  }
  const parsed = novoSchema.safeParse({ nome: formData.get('nome'), email: formData.get('email'), papel: formData.get('papel') })
  if (!parsed.success) return { erro: parsed.error.issues[0]?.message ?? 'Dados inválidos.' }
  try {
    const { senhaProvisoria } = await criarUsuario(getDb(), parsed.data, ator.id)
    revalidatePath('/usuarios')
    return { criado: { email: parsed.data.email, senha: senhaProvisoria } }
  } catch (e) {
    if (e instanceof ErroUsuario) return { erro: e.message }
    console.error('[usuarios] criar:', (e as Error).message)
    return { erro: 'Não foi possível criar o usuário agora.' }
  }
}

const idSchema = z.string().uuid()

export async function mudarUsuario(
  id: string, mudanca: { papel?: 'admin' | 'usuario'; ativo?: boolean },
): Promise<{ erro?: string }> {
  let ator
  try {
    ator = await requirePermission('usuarios:admin')
  } catch {
    return { erro: 'Só administradores gerenciam usuários.' }
  }
  const m = z.object({ papel: z.enum(['admin', 'usuario']).optional(), ativo: z.boolean().optional() }).safeParse(mudanca)
  if (!idSchema.safeParse(id).success || !m.success) return { erro: 'Dados inválidos.' }
  try {
    await alterarUsuario(getDb(), id, m.data, ator.id)
  } catch (e) {
    if (e instanceof ErroUsuario) return { erro: e.message }
    console.error('[usuarios] alterar:', (e as Error).message)
    return { erro: 'Não foi possível alterar o usuário agora.' }
  }
  revalidatePath('/usuarios')
  return {}
}

export async function novaSenhaProvisoria(id: string): Promise<{ erro?: string; senha?: string }> {
  let ator
  try {
    ator = await requirePermission('usuarios:admin')
  } catch {
    return { erro: 'Só administradores gerenciam usuários.' }
  }
  if (!idSchema.safeParse(id).success) return { erro: 'Usuário inválido.' }
  try {
    const senha = await redefinirSenha(getDb(), id, ator.id)
    revalidatePath('/usuarios')
    return { senha }
  } catch (e) {
    if (e instanceof ErroUsuario) return { erro: e.message }
    console.error('[usuarios] redefinir senha:', (e as Error).message)
    return { erro: 'Não foi possível redefinir a senha agora.' }
  }
}
