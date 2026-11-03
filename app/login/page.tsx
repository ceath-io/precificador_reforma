import Image from 'next/image'
import { redirect } from 'next/navigation'
import { getUsuario } from '@/lib/auth'
import { destinoSeguro } from '@/lib/auth/destino'
import { ORGANIZACAO_NOME } from '@/lib/marca/organizacao'
import { FormLogin } from './FormLogin'

export const metadata = { title: 'Entrar' }

export default async function PaginaLogin({ searchParams }: { searchParams: Promise<{ volta?: string }> }) {
  const { volta } = await searchParams
  // Já logado: não mostra o login de novo.
  if (await getUsuario()) redirect(destinoSeguro(volta))

  return (
    <main className="grid min-h-screen lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      {/* Painel da marca — sempre preto, nos dois temas (é a casa da InovaSala). */}
      <section className="relative flex flex-col justify-between overflow-hidden bg-[#050505] px-8 py-8 text-[#f5f5f4] sm:px-12 lg:py-12">
        <Image
          src="/marca/inovasala-branco.png"
          alt="InovaSala by CEATH"
          width={720}
          height={232}
          priority
          className="h-auto w-40 lg:w-52"
        />
        <div className="relative z-10 my-12 max-w-xl lg:my-0">
          <h1 className="font-display text-[2.25rem] font-semibold leading-[1.05] tracking-[-0.03em] sm:text-5xl">
            Preço certo hoje.
            <br />
            <span className="text-[#f97316]">E na Reforma.</span>
          </h1>
          <p className="mt-5 max-w-md text-[0.9375rem] leading-relaxed text-[#a8a29e]">
            Custo líquido com os créditos da compra, preço por regime e a transição do IBS/CBS ano a ano,
            com a memória de cada número.
          </p>
        </div>
        <p className="relative z-10 hidden text-xs text-[#a8a29e] lg:block">
          Ambiente de <span className="text-[#f5f5f4]">{ORGANIZACAO_NOME}</span>
        </p>
        {/* Grade fina: textura de "planilha" no canto, sem competir com o texto. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.07] [background-image:linear-gradient(#f5f5f4_1px,transparent_1px),linear-gradient(90deg,#f5f5f4_1px,transparent_1px)] [background-size:48px_48px] [mask-image:linear-gradient(115deg,transparent_45%,black_100%)]"
        />
      </section>

      <section className="flex items-center justify-center px-6 py-12 sm:px-10">
        <div className="w-full max-w-sm">
          <h2 className="font-display text-2xl font-semibold tracking-[-0.02em]">Entrar</h2>
          <p className="mt-1.5 mb-8 text-sm text-[var(--muted)]">
            Use o e-mail e a senha que o administrador cadastrou para você.
          </p>
          <FormLogin volta={volta} />
          <p className="mt-10 text-xs text-[var(--muted)] lg:hidden">Ambiente de {ORGANIZACAO_NOME}</p>
        </div>
      </section>
    </main>
  )
}
