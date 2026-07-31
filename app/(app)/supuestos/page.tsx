import { getVersiones } from '@/lib/data/supuestos'
import { getSession } from '@/lib/auth/server'
import { activarVersion } from './actions'
import EditorSupuestos from '@/components/EditorSupuestos'
import ImportarExcel from '@/components/ImportarExcel'

export const dynamic = 'force-dynamic'

export default async function SupuestosPage() {
  const [versiones, session] = await Promise.all([getVersiones(), getSession()])
  const activa = versiones.find(v => v.activo)
  const esAdmin = session?.role === 'ADMIN'
  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">Supuestos</h1>
      <p className="text-sm text-zinc-500">Versión activa: <span className="text-zinc-200">{activa?.nombre ?? '—'}</span> ({activa ? new Date(activa.createdAt).toLocaleString('es-AR') : ''})</p>
      {esAdmin && activa?.data && <EditorSupuestos inicial={activa.data} />}
      {esAdmin && <ImportarExcel actual={activa?.data ?? null} />}
      <section>
        <h2 className="mb-2 text-sm font-semibold uppercase text-zinc-500">Historial</h2>
        <ul className="divide-y divide-zinc-800/60 text-sm">
          {versiones.map(v => (
            <li key={v.id} className="flex items-center gap-3 py-2">
              <span className={v.activo ? 'text-amber-300' : ''}>{v.nombre}</span>
              <span className="text-xs text-zinc-500">{new Date(v.createdAt).toLocaleString('es-AR')}</span>
              {!v.data && <span className="text-xs text-red-400">inválida</span>}
              {v.activo && <span className="rounded bg-amber-950/40 px-2 py-0.5 text-xs text-amber-300">activa</span>}
              {esAdmin && !v.activo && v.data && (
                <form action={activarVersion.bind(null, v.id)}><button className="rounded border border-zinc-700 px-2 py-0.5 text-xs hover:bg-zinc-800">Activar</button></form>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
