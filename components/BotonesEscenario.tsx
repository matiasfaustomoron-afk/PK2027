'use client'

import { duplicarEscenario, borrarEscenario } from '@/app/(app)/escenarios/actions'

export default function BotonesEscenario({ id, nombre }: { id: string; nombre: string }) {
  return (
    <span className="flex gap-2 text-xs">
      <button onClick={() => duplicarEscenario(id)} className="rounded border border-zinc-700 px-2 py-0.5 hover:bg-zinc-800">Duplicar</button>
      <button
        onClick={() => { if (confirm(`¿Borrar "${nombre}"? Esta acción no se deshace.`)) borrarEscenario(id) }}
        className="rounded border border-red-900 px-2 py-0.5 text-red-400 hover:bg-red-950">Borrar</button>
    </span>
  )
}
