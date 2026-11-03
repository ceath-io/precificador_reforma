// Trilha de auditoria (precificacao.audit_log — append-only no banco). Ações sensíveis passam por aqui:
// login, gestão de usuários, cadastro de empresas, exportação. As ações de caso (salvar/calcular/arquivar)
// gravam pelas próprias funções SQL, na mesma transação do dado.
import type { Db } from '@/lib/db/tipos'

export interface EventoAuditoria {
  ator: string | null
  acao: string
  entidade?: string | null
  entidadeId?: string | null
  antes?: unknown
  depois?: unknown
}

export async function auditar(db: Db, e: EventoAuditoria): Promise<void> {
  await db.query(
    `insert into precificacao.audit_log (actor_profile_id, actor_type, action, entity_type, entity_id, before_json, after_json)
     values ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb)`,
    [
      e.ator, e.ator ? 'user' : 'system', e.acao, e.entidade ?? null, e.entidadeId ?? null,
      e.antes === undefined ? null : JSON.stringify(e.antes),
      e.depois === undefined ? null : JSON.stringify(e.depois),
    ],
  )
}
