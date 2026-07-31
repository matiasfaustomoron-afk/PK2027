import Link from 'next/link'
import { logout } from '@/lib/auth/actions'
import type { SessionPayload } from '@/lib/auth/session'

export default function Nav({ session }: { session: SessionPayload }) {
  return (
    <header className="border-b border-zinc-800 bg-zinc-900/60">
      <div className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3">
        <span className="font-semibold tracking-wide text-amber-400">PULPAK</span>
        <nav className="flex gap-4 text-sm">
          <Link href="/decision" className="hover:text-amber-300">Decisión</Link>
          <Link href="/escenarios" className="hover:text-amber-300">Escenarios</Link>
          <Link href="/comparador" className="hover:text-amber-300">Comparador</Link>
          <Link href="/supuestos" className="hover:text-amber-300">Supuestos</Link>
          <Link href="/productos" className="hover:text-amber-300">Productos</Link>
        </nav>
        <div className="ml-auto flex items-center gap-3 text-xs text-zinc-400">
          <span>{session.email}</span>
          <span className="rounded bg-zinc-800 px-2 py-0.5">{session.role === 'ADMIN' ? 'Admin' : 'Lectura'}</span>
          <form action={logout}><button className="rounded border border-zinc-700 px-2 py-1 hover:bg-zinc-800">Salir</button></form>
        </div>
      </div>
    </header>
  )
}
