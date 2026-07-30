'use client'

import { useActionState } from 'react'
import { login } from '@/lib/auth/actions'

export default function LoginPage() {
  const [state, action, pending] = useActionState(login, undefined)
  return (
    <main style={{ display: 'grid', placeItems: 'center', minHeight: '100vh' }}>
      <form action={action} style={{ display: 'grid', gap: 12, width: 320 }}>
        <h1>PULPAK Escenarios</h1>
        <input name="email" type="email" placeholder="Email" required autoComplete="username" />
        <input name="password" type="password" placeholder="Contraseña" required autoComplete="current-password" />
        {state?.error && <p style={{ color: 'crimson' }}>{state.error}</p>}
        <button disabled={pending}>{pending ? 'Entrando…' : 'Entrar'}</button>
      </form>
    </main>
  )
}
