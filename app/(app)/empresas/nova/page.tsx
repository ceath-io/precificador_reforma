import { redirect } from 'next/navigation'
import { VoltarLink } from '@/components/VoltarLink'
import { requirePermission } from '@/lib/auth'
import { EMPRESA_VAZIA, FormEmpresa } from '../_components/FormEmpresa'

export const metadata = { title: 'Nova empresa' }

export default async function PaginaNovaEmpresa() {
  try {
    await requirePermission('empresas:edit')
  } catch {
    redirect('/empresas')
  }
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <VoltarLink href="/empresas" label="Empresas" />
      <h1 className="titulo-pagina">Nova empresa</h1>
      <div className="cartao p-6 sm:p-8">
        <FormEmpresa empresaId={null} iniciais={EMPRESA_VAZIA} podeEditar />
      </div>
    </div>
  )
}
