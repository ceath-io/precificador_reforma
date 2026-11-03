import type { Metadata } from 'next'
import { Bricolage_Grotesque, Inter } from 'next/font/google'
import { cookies } from 'next/headers'
import { COOKIE_TEMA, ThemeProvider, type Tema } from '@/components/tema/ThemeProvider'
import { PRODUTO_DESCRICAO, PRODUTO_NOME } from '@/lib/marca/organizacao'
import './globals.css'

// Fontes baixadas no BUILD e servidas pela própria aplicação (next/font): nada de CDN em runtime.
const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' })
const bricolage = Bricolage_Grotesque({
  subsets: ['latin'],
  variable: '--font-bricolage',
  display: 'swap',
  weight: ['500', '600', '700'],
})

export const metadata: Metadata = {
  title: { default: `${PRODUTO_NOME} · InovaSala`, template: `%s · ${PRODUTO_NOME}` },
  description: PRODUTO_DESCRICAO,
  robots: { index: false, follow: false },
}

function temaDoCookie(v: string | undefined): Tema {
  return v === 'claro' || v === 'escuro' ? v : 'sistema'
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const tema = temaDoCookie((await cookies()).get(COOKIE_TEMA)?.value)
  return (
    <html
      lang="pt-BR"
      className={`h-full ${inter.variable} ${bricolage.variable}${tema === 'escuro' ? ' dark' : ''}`}
      data-theme={tema === 'sistema' ? undefined : tema === 'escuro' ? 'dark' : 'light'}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col bg-[var(--bg)] text-[var(--fg)] font-sans antialiased">
        <ThemeProvider temaInicial={tema}>{children}</ThemeProvider>
      </body>
    </html>
  )
}
