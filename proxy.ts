import { NextResponse, type NextRequest } from 'next/server'

// Porteiro OTIMISTA (Next 16 "proxy", antigo middleware): sem cookie de sessão, nem chega a renderizar
// a página — vai para o login. A checagem de verdade (sessão válida, usuário ativo, permissão) é do
// servidor: layout da área logada + toda server action/rota (lib/auth requirePermission).
const COOKIE_SESSAO = 'sessao'
const PUBLICAS = ['/login']

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl
  const publica = PUBLICAS.some((p) => pathname === p || pathname.startsWith(`${p}/`))

  if (!publica && !request.cookies.get(COOKIE_SESSAO)?.value) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    url.search = pathname === '/' ? '' : `?volta=${encodeURIComponent(pathname + search)}`
    return NextResponse.redirect(url)
  }

  // O caminho atual vai num header para o layout do servidor (layouts do Next não recebem o pathname):
  // é com ele que a área logada obriga a troca de senha antes de qualquer outra tela.
  const headers = new Headers(request.headers)
  headers.set('x-caminho', pathname)
  return NextResponse.next({ request: { headers } })
}

export const config = {
  // Tudo, menos arquivos estáticos do Next e da pasta public.
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icon.png|marca/).*)'],
}
