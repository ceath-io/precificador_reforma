// Permissões por PAPEL. Fonte única: toda checagem do servidor passa por aqui (requirePermission).
// Esconder botão na tela é conveniência; a barreira é sempre o servidor.
//
// Para mudar quem pode o quê, mude SÓ esta tabela (e o teste __tests__/auth/permissoes.test.ts).

export type Papel = 'admin' | 'usuario'

export type Permissao =
  | 'precificacao:read'   // ver casos, histórico e exportar
  | 'precificacao:edit'   // criar, salvar, recalcular, arquivar casos e enviar XML de NF-e
  | 'empresas:read'       // ver o cadastro de empresas
  | 'empresas:edit'       // cadastrar, editar, inativar e reativar empresas
  | 'usuarios:admin'      // gerenciar usuários (criar, papel, ativar, redefinir senha)

const TABELA: Readonly<Record<Papel, readonly Permissao[]>> = {
  admin: ['precificacao:read', 'precificacao:edit', 'empresas:read', 'empresas:edit', 'usuarios:admin'],
  usuario: ['precificacao:read', 'precificacao:edit', 'empresas:read', 'empresas:edit'],
}

export function papelTem(papel: Papel, permissao: Permissao): boolean {
  return TABELA[papel]?.includes(permissao) ?? false
}

export const ROTULO_PAPEL: Readonly<Record<Papel, string>> = {
  admin: 'Administrador',
  usuario: 'Usuário',
}
