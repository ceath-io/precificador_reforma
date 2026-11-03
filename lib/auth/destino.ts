/**
 * Para onde voltar depois do login. Só caminhos INTERNOS ('/x'): '//host', 'https://…' e '/\host' viram
 * a página inicial — senão o parâmetro `volta` seria um redirecionamento aberto para phishing.
 */
export function destinoSeguro(volta: unknown, padrao = '/precificacao'): string {
  if (typeof volta !== 'string') return padrao
  const v = volta.trim()
  if (!v.startsWith('/') || v.startsWith('//') || v.startsWith('/\\') || v.length > 500) return padrao
  if (v === '/login' || v.startsWith('/login?') || v.startsWith('/login/')) return padrao
  return v
}
