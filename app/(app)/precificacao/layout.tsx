import { type ReactNode } from 'react'
import { redirect } from 'next/navigation'
import { requirePermission } from '@/lib/auth'

export const metadata = { title: 'Casos' }

export default async function PrecificacaoLayout({ children }: { children: ReactNode }) {
  // Gate de rota no servidor. As actions e a rota de export repetem a checagem (a UI não é barreira).
  try {
    await requirePermission('precificacao:read')
  } catch {
    redirect('/login')
  }
  return <div className="space-y-6">{children}</div>
}
