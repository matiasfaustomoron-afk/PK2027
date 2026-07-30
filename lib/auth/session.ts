import { SignJWT, jwtVerify } from 'jose'

export interface SessionPayload { userId: string; email: string; role: 'ADMIN' | 'VIEWER' }
export const SESSION_COOKIE = 'pk_session'

export async function firmarSesion(p: SessionPayload, secret: string, dias = 30): Promise<string> {
  return new SignJWT({ ...p })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${dias}d`)
    .sign(new TextEncoder().encode(secret))
}

export async function verificarSesion(token: string, secret: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(secret))
    const { userId, email, role } = payload as Record<string, unknown>
    if (typeof userId !== 'string' || typeof email !== 'string' || (role !== 'ADMIN' && role !== 'VIEWER')) return null
    return { userId, email, role }
  } catch {
    return null
  }
}
