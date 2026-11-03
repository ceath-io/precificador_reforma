'use server'

import { redirect } from 'next/navigation'
import { z } from 'zod'
import { auditar } from '@/lib/auditoria'
import { apagarCookieSessao, getUsuario, lerTokenSessao } from '@/lib/auth'
import { hashSenha, problemaDaSenha, verificarSenha } from '@/lib/auth/senha'
import { revogarSessao, revogarSessoesDoUsuario } from '@/lib/auth/sessao'
import { getDb } from '@/lib/db/server'
import { umaLinha } from '@/lib/db/tipos'

export async function sair(): Promise<void> {
  const token = await lerTokenSessao()
  if (token) {
    try {
      await revogarSessao(getDb(), token)
    } catch (e) {
      console.error('[sair] falha ao revogar a sessão:', (e as Error).message)
    }
  }
  await apagarCookieSessao()
  redirect('/login')
}

export interface EstadoSenha {
  erro?: string
  ok?: boolean
}

const schema = z.object({
  atual: z.string().min(1, 'Informe a senha atual.').max(200),
  nova: z.string().max(200),
  confirmacao: z.string().max(200),
})

export async function trocarSenha(_anterior: EstadoSenha, formData: FormData): Promise<EstadoSenha> {
  const usuario = await getUsuario()
  if (!usuario) redirect('/login')

  const parsed = schema.safeParse({
    atual: formData.get('atual'), nova: formData.get('nova'), confirmacao: formData.get('confirmacao'),
  })
  if (!parsed.success) return { erro: parsed.error.issues[0]?.message ?? 'Dados inválidos.' }
  const { atual, nova, confirmacao } = parsed.data
  const problema = problemaDaSenha(nova)
  if (problema) return { erro: problema }
  if (nova !== confirmacao) return { erro: 'A confirmação não bate com a nova senha.' }
  if (nova === atual) return { erro: 'A nova senha precisa ser diferente da atual.' }

  const db = getDb()
  const linha = await umaLinha<{ senha_hash: string }>(
    db, 'select senha_hash from precificacao.usuarios where id = $1', [usuario.id],
  )
  if (!linha || !(await verificarSenha(atual, linha.senha_hash))) return { erro: 'A senha atual está incorreta.' }

  const hash = await hashSenha(nova)
  await db.transacao(async (tx) => {
    await tx.query(
      'update precificacao.usuarios set senha_hash = $1, deve_trocar_senha = false where id = $2',
      [hash, usuario.id],
    )
    // As OUTRAS sessões caem (quem roubou a senha antiga perde o acesso); a atual continua.
    await revogarSessoesDoUsuario(tx, usuario.id, usuario.sessao_id)
    await auditar(tx, { ator: usuario.id, acao: 'senha_trocada', entidade: 'usuario', entidadeId: usuario.id })
  })
  if (usuario.deve_trocar_senha) redirect('/precificacao')
  return { ok: true }
}
