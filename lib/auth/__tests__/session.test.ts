import { describe, it, expect } from 'vitest'
import { firmarSesion, verificarSesion } from '../session'
import { hashPassword, verifyPassword } from '../password'

const SECRET = 'test-secret-de-32-caracteres-minimo!!'

describe('sesión', () => {
  it('roundtrip firma → verifica', async () => {
    const token = await firmarSesion({ userId: 'u1', email: 'a@b.c', role: 'ADMIN' }, SECRET)
    const p = await verificarSesion(token, SECRET)
    expect(p).toMatchObject({ userId: 'u1', email: 'a@b.c', role: 'ADMIN' })
  })
  it('secret incorrecto → null', async () => {
    const token = await firmarSesion({ userId: 'u1', email: 'a@b.c', role: 'VIEWER' }, SECRET)
    expect(await verificarSesion(token, 'otro-secret-igual-de-largo-pero-mal!!')).toBeNull()
  })
  it('token basura → null', async () => {
    expect(await verificarSesion('no.es.jwt', SECRET)).toBeNull()
  })
})

describe('password', () => {
  it('hash y verificación', async () => {
    const h = await hashPassword('secreta123')
    expect(await verifyPassword('secreta123', h)).toBe(true)
    expect(await verifyPassword('otra', h)).toBe(false)
  })
})
