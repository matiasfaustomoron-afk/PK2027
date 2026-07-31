'use client'

import { useActionState, useState } from 'react'
import type { Assumptions } from '@/lib/engine'
import { guardarSupuestos, type EstadoSupuestos } from '@/app/(app)/supuestos/actions'

const CAMPOS: { titulo: string; get: (a: Assumptions) => number; set: (a: Assumptions, v: number) => Assumptions }[] = [
  { titulo: 'MOD $/h', get: a => a.mod, set: (a, v) => ({ ...a, mod: v }) },
  { titulo: 'GGF+GAS PPK1/PRM1 $/h', get: a => a.ggfGas.PPK1.PRM1, set: (a, v) => ({ ...a, ggfGas: { ...a.ggfGas, PPK1: { ...a.ggfGas.PPK1, PRM1: v } } }) },
  { titulo: 'GGF+GAS PPK1/PRM2 $/h', get: a => a.ggfGas.PPK1.PRM2, set: (a, v) => ({ ...a, ggfGas: { ...a.ggfGas, PPK1: { ...a.ggfGas.PPK1, PRM2: v } } }) },
  { titulo: 'GGF+GAS PPK2/PRM1 $/h', get: a => a.ggfGas.PPK2.PRM1, set: (a, v) => ({ ...a, ggfGas: { ...a.ggfGas, PPK2: { ...a.ggfGas.PPK2, PRM1: v } } }) },
  { titulo: 'GGF+GAS PPK2/PRM2 $/h', get: a => a.ggfGas.PPK2.PRM2, set: (a, v) => ({ ...a, ggfGas: { ...a.ggfGas, PPK2: { ...a.ggfGas.PPK2, PRM2: v } } }) },
  { titulo: 'EE PPK1 $/h', get: a => a.ee.PPK1, set: (a, v) => ({ ...a, ee: { ...a.ee, PPK1: v } }) },
  { titulo: 'EE PPK2 $/h', get: a => a.ee.PPK2, set: (a, v) => ({ ...a, ee: { ...a.ee, PPK2: v } }) },
  { titulo: 'MOI $/mes', get: a => a.moiMes, set: (a, v) => ({ ...a, moiMes: v }) },
  { titulo: 'FCO $/mes', get: a => a.fcoMes, set: (a, v) => ({ ...a, fcoMes: v }) },
  { titulo: 'AMO $/mes', get: a => a.amoMes, set: (a, v) => ({ ...a, amoMes: v }) },
  { titulo: 'TC ARS/USD', get: a => a.tc, set: (a, v) => ({ ...a, tc: v }) },
  { titulo: 'HC PPK1 (pers/dotación)', get: a => a.hc.PPK1, set: (a, v) => ({ ...a, hc: { ...a.hc, PPK1: v } }) },
  { titulo: 'HC PPK2 (pers/dotación)', get: a => a.hc.PPK2, set: (a, v) => ({ ...a, hc: { ...a.hc, PPK2: v } }) },
  { titulo: 'Hs/mes por turno', get: a => a.hsMes, set: (a, v) => ({ ...a, hsMes: v }) },
  { titulo: 'Rendimiento (0-1)', get: a => a.rendimiento, set: (a, v) => ({ ...a, rendimiento: v }) },
]

export default function EditorSupuestos({ inicial }: { inicial: Assumptions }) {
  const [a, setA] = useState<Assumptions>(inicial)
  const [estado, dispatch, pendiente] = useActionState<EstadoSupuestos | undefined, FormData>(guardarSupuestos, undefined)
  return (
    <form action={dispatch} className="space-y-3 rounded border border-zinc-800 p-4 text-sm">
      <input type="hidden" name="data" value={JSON.stringify(a)} />
      <input name="nombre" placeholder="Nombre de la versión (opcional)" className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1" />
      <div className="grid gap-2 sm:grid-cols-2">
        {CAMPOS.map(c => (
          <label key={c.titulo} className="flex items-center justify-between gap-2">
            <span className="text-zinc-400">{c.titulo}</span>
            <input type="number" step="any" value={c.get(a)} onChange={e => setA(c.set(a, Number(e.target.value)))}
              className="w-44 rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-right tabular-nums" />
          </label>
        ))}
      </div>
      <p className="text-xs text-zinc-500">Nota: gas PRM2 = 2× PRM1 y gas PPK2 = 2,5× PPK1 son estimaciones (no fórmulas acá — cargá los $/h finales). Guardar crea una versión nueva y la activa; todos los escenarios recalculan con ella.</p>
      {estado?.error && <p className="rounded border border-red-900 bg-red-950/40 p-2 text-red-300">{estado.error}</p>}
      {estado?.ok && !pendiente && <p className="text-xs text-emerald-400">Versión guardada y activada ✓</p>}
      <button disabled={pendiente} className="rounded bg-amber-500 px-4 py-1.5 font-medium text-zinc-950 hover:bg-amber-400 disabled:opacity-50">{pendiente ? 'Guardando…' : 'Guardar como nueva versión'}</button>
    </form>
  )
}
