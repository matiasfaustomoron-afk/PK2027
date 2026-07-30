import { NextResponse, type NextRequest } from 'next/server'
import { verificarSesion, SESSION_COOKIE } from '@/lib/auth/session'

// Next.js 16 renombró `middleware` a `proxy` (mismo runtime, misma semántica de intercepción).
// No importar prisma ni bcrypt acá: sólo verificación optimista de la cookie firmada.
export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl
  if (pathname === '/login' || pathname.startsWith('/_next') || pathname.startsWith('/favicon')) {
    return NextResponse.next()
  }
  const token = req.cookies.get(SESSION_COOKIE)?.value
  const session = token ? await verificarSesion(token, process.env.AUTH_SECRET!) : null
  if (!session) {
    const url = req.nextUrl.clone()
    url.pathname = '/login'
    return NextResponse.redirect(url)
  }
  return NextResponse.next()
}

export const config = { matcher: ['/((?!api/health).*)'] }
