'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { requirePermission } from '@/lib/auth'
import { getDb } from '@/lib/db/server'
import {
  atualizarEmpresa, criarEmpresa, definirEmpresaAtiva, ErroEmpresa,
} from '@/lib/empresas/repositorio'
import { empresaDoFormData, empresaSchema } from '@/lib/empresas/validacao'

export interface EstadoFormEmpresa {
  erro?: string
  campos?: Partial<Record<string, string>>
  valores?: Record<string, string>
  salvo?: boolean
}

const idSchema = z.string().uuid()

export async function salvarEmpresa(
  id: string | null, _anterior: EstadoFormEmpresa, formData: FormData,
): Promise<EstadoFormEmpresa> {
  let usuario
  try {
    usuario = await requirePermission('empresas:edit')
  } catch {
    return { erro: 'Sem permissão para cadastrar ou editar empresas.' }
  }
  const valores = empresaDoFormData(formData)
  if (id !== null && !idSchema.safeParse(id).success) return { erro: 'Empresa inválida.', valores }

  const parsed = empresaSchema.safeParse(valores)
  if (!parsed.success) {
    const campos: Record<string, string> = {}
    for (const issue of parsed.error.issues) {
      const k = String(issue.path[0] ?? '')
      if (k && !campos[k]) campos[k] = issue.message
    }
    return { erro: 'Revise os campos destacados.', campos, valores }
  }

  let novoId: string
  try {
    const db = getDb()
    const salva = id === null
      ? await criarEmpresa(db, parsed.data, usuario.id)
      : await atualizarEmpresa(db, id, parsed.data, usuario.id)
    novoId = salva.id
  } catch (e) {
    if (e instanceof ErroEmpresa) {
      return e.code === 'CNPJ_DUPLICADO'
        ? { erro: e.message, campos: { cnpj: e.message }, valores }
        : { erro: e.message, valores }
    }
    console.error('[empresas] salvar:', (e as Error).message)
    return { erro: 'Não foi possível salvar agora. Tente de novo.', valores }
  }

  revalidatePath('/empresas')
  revalidatePath('/precificacao')
  if (id === null) redirect(`/empresas/${novoId}?criada=1`)
  revalidatePath(`/empresas/${id}`)
  return { salvo: true }
}

export async function alternarEmpresaAtiva(id: string, ativa: boolean): Promise<{ erro?: string }> {
  let usuario
  try {
    usuario = await requirePermission('empresas:edit')
  } catch {
    return { erro: 'Sem permissão para alterar a situação da empresa.' }
  }
  if (!idSchema.safeParse(id).success) return { erro: 'Empresa inválida.' }
  try {
    await definirEmpresaAtiva(getDb(), id, ativa, usuario.id)
  } catch (e) {
    if (e instanceof ErroEmpresa) return { erro: e.message }
    console.error('[empresas] alternar ativa:', (e as Error).message)
    return { erro: 'Não foi possível alterar a situação agora.' }
  }
  revalidatePath('/empresas')
  revalidatePath(`/empresas/${id}`)
  revalidatePath('/precificacao')
  return {}
}
