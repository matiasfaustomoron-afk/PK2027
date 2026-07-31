import 'server-only'
import { cookies } from 'next/headers'
import { verificarSesion, SESSION_COOKIE, type SessionPayload } from './session'

export async function getSession(): Promise<SessionPayload | null> {
  const jar = await cookies()
  const token = jar.get(SESSION_COOKIE)?.value
  if (!token) return null
  return verificarSesion(token, process.env.AUTH_SECRET!)
}

export async function requireAdmin(): Promise<SessionPayload> {
  const s = await getSession()
  if (!s || s.role !== 'ADMIN') throw new Error('No autorizado')
  return s
}
