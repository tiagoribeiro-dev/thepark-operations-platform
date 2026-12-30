// middleware.ts
import { getToken } from "next-auth/jwt"
import { NextRequest, NextResponse } from "next/server"
import { bookingsSoGestores, crmSoGestores, eGestor, normalizarRole, podeVer, quadradoDaPagina } from "@/lib/permissoes"
import { DONO, eSonda } from "@/lib/seguranca"

// Quem já foi registado nesta hora a procurar falhas: um só programa faz centenas de pedidos seguidos
const sondas = new Map<string, number>()

export async function middleware(req: NextRequest) {
  // 0. Quem procura falhas (/.env, /wp-login.php...) leva "não existe" e fica na página Segurança, uma vez por hora
  if (eSonda(req.nextUrl.pathname)) {
    const ip = req.headers.get('x-forwarded-for') ?? ''
    if (Date.now() - (sondas.get(ip) ?? 0) < 60 * 60 * 1000) return new NextResponse(null, { status: 404 })
    if (sondas.size > 1000) sondas.clear()
    sondas.set(ip, Date.now())
    const headers = new Headers(req.headers)
    headers.set('x-sonda', req.nextUrl.pathname)
    return NextResponse.rewrite(new URL('/api/seguranca/sonda', req.url), { request: { headers } })
  }

  // 1. Obter o token
  const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET })
  
  // 2. Caminho
  const { pathname } = req.nextUrl

  const isLoginPage = pathname === '/'
  // Rotas públicas (checkin, a página onde o cliente aceita a pré-reserva e a de mudar a reserva do site)
  // /api/entrar: os nomes para o ecrã de entrada
  // /impressora: a janela que imprime no balcão; não tem sessão, tem a sua própria chave (ver api/impressora)
  // /api/integracoes: chamadas do site WordPress, protegidas por chave secreta (não por sessão)
  const isPublicPath = pathname.startsWith('/checkin') || pathname.startsWith('/api/checkin') ||
    pathname.startsWith('/api/integracoes/') || pathname.startsWith('/pre-reserva/') ||
    pathname.startsWith('/reserva/') || pathname.startsWith('/api/reserva/') || // o cliente do site muda a reserva (link assinado)
    pathname.startsWith('/inquerito/') || pathname.startsWith('/api/inquerito') || // inquérito de satisfação (token no link do email)
    pathname.startsWith('/deixar-de-receber/') || pathname === '/api/deixar-de-receber' || // link nos emails das campanhas
    pathname === '/api/entrar' || pathname === '/impressora'

  // --- REGRAS ---

  // A: Proteger páginas privadas
  if (!isLoginPage && !isPublicPath && !token) {
    const url = new URL('/', req.url)
    url.searchParams.set('callbackUrl', pathname)
    return NextResponse.redirect(url)
  }

  // B: Login loop
  if (isLoginPage && token) {
    return NextResponse.redirect(new URL('/portal', req.url))
  }
  
  // C: Páginas protegidas por quadrado (Gerir Horários, Funcionários, Painel de Admin, Base de Dados,
  //    Gestão de Horas, Criar Horários): só entra o admin ou um Host/Manager a quem o admin deu esse quadrado
  const quadrado = quadradoDaPagina(pathname)
  if (quadrado && !podeVer(token?.role, token?.permissions, quadrado)) {
      return NextResponse.redirect(new URL('/portal?error=NaoAutorizado', req.url))
  }

  // D: No CRM os funcionários só têm o Início e as Leads; nas Bookings não têm os Produtos
  if (crmSoGestores(pathname) && !eGestor(token?.role)) return NextResponse.redirect(new URL('/crm', req.url))

  if (bookingsSoGestores(pathname) && !eGestor(token?.role)) return NextResponse.redirect(new URL('/bookings', req.url))

  // A página Segurança é só da conta que trata do Office
  if (/^\/seguranca(\/|$)/.test(pathname) && token?.id !== DONO) return NextResponse.redirect(new URL('/portal?error=NaoAutorizado', req.url))

  // A Gestão Financeira é só dos admins
  if (/^\/financeira(\/|$)/.test(pathname) && normalizarRole(token?.role) !== 'admin') return NextResponse.redirect(new URL('/portal?error=NaoAutorizado', req.url))

  const resposta = NextResponse.next()
  // E: O browser não guarda as páginas de dentro: depois de sair, "voltar atrás" vem sempre cá pedir outra vez
  if (!isLoginPage && !isPublicPath) resposta.headers.set('Cache-Control', 'private, no-store')
  return resposta
}

// Configuração
export const config = { 
  matcher: [
    // api/impressora é pedida de poucos em poucos segundos e tem a sua própria chave
    // api/integracoes e api/inquerito são públicas (ver isPublicPath) e têm a sua própria chave
    // Imagens da pasta public (ex. o logótipo no ecrã de login) não precisam de sessão
    '/((?!api/auth|api/impressora|api/integracoes/|api/inquerito|_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|gif|svg|webp|ico)$).*)',
  ] 
}