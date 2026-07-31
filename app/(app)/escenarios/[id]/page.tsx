import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getEscenarioDetalle } from '@/lib/data/escenarios'
import { getSession } from '@/lib/auth/server'
import ResultadoPanel from '@/components/ResultadoPanel'
import EditorEscenario from '@/components/EditorEscenario'

export const dynamic = 'force-dynamic'

export default async function DetallePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [det, session] = await Promise.all([getEscenarioDetalle(id), getSession()])
  if (!det) notFound()
  const esAdmin = session?.role === 'ADMIN'
  return (
    <div className="space-y-6">
      <div>
        <Link href="/escenarios" className="text-xs text-zinc-500 hover:text-zinc-300">← Escenarios</Link>
        <h1 className="text-xl font-semibold">{det.nombre}</h1>
        <p className="text-sm text-zinc-500">{det.descripcion}</p>
      </div>
      <ResultadoPanel r={det.resultado} error={det.error} config={det.config} assumptions={det.assumptions} />
      {esAdmin && <EditorEscenario id={det.id} nombre={det.nombre} descripcion={det.descripcion} config={det.config} productos={det.productos} />}
    </div>
  )
}
