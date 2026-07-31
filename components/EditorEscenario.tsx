'use client'

import { useActionState, useState } from 'react'
import type { Maquina, Producto, ScenarioConfig } from '@/lib/engine'
import { guardarEscenario, type EstadoGuardar } from '@/app/(app)/escenarios/[id]/actions'

export default function EditorEscenario({ id, nombre, descripcion, config, productos }:
  { id: string; nombre: string; descripcion: string; config: ScenarioConfig; productos: Producto[] }) {
  const [cfg, setCfg] = useState<ScenarioConfig>(config)
  const accion = guardarEscenario.bind(null, id)
  const [estado, dispatch, pendiente] = useActionState<EstadoGuardar | undefined, FormData>(accion, undefined)

  const setMaquina = (m: Maquina, patch: Partial<ScenarioConfig['maquinas'][Maquina]>) =>
    setCfg({ ...cfg, maquinas: { ...cfg.maquinas, [m]: { ...cfg.maquinas[m], ...patch } } })
  const setLinea = (i: number, patch: Partial<ScenarioConfig['demanda'][number]>) =>
    setCfg({ ...cfg, demanda: cfg.demanda.map((l, j) => j === i ? { ...l, ...patch } : l) })

  return (
    <form action={dispatch} className="space-y-4 rounded border border-zinc-800 p-4 text-sm">
      <input type="hidden" name="config" value={JSON.stringify(cfg)} />
      <div className="grid gap-2">
        <input name="nombre" defaultValue={nombre} className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1 font-medium" />
        <input name="descripcion" defaultValue={descripcion} placeholder="Descripción" className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-xs" />
      </div>

      {(['PPK1', 'PPK2'] as Maquina[]).map(m => {
        const mc = cfg.maquinas[m]
        return (
          <fieldset key={m} className="rounded border border-zinc-800 p-3">
            <legend className="px-1 text-xs uppercase text-zinc-500">{m}</legend>
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-1"><input type="checkbox" checked={mc.activa} onChange={e => setMaquina(m, { activa: e.target.checked })} /> Activa</label>
              <label>PRM <select value={mc.prm} onChange={e => setMaquina(m, { prm: e.target.value as 'PRM1' | 'PRM2' })} className="rounded border border-zinc-700 bg-zinc-900 px-1 py-0.5"><option>PRM1</option><option>PRM2</option></select></label>
              <label>Modo <select value={mc.modo} onChange={e => setMaquina(m, { modo: e.target.value as 'turnosFijos' | 'porDemanda' })} className="rounded border border-zinc-700 bg-zinc-900 px-1 py-0.5"><option value="turnosFijos">turnos fijos</option><option value="porDemanda">por demanda</option></select></label>
              {mc.modo === 'turnosFijos' && (
                <label>Turnos <input type="number" step="0.5" min="0" value={mc.turnos ?? 0} onChange={e => setMaquina(m, { turnos: Number(e.target.value) })} className="w-20 rounded border border-zinc-700 bg-zinc-900 px-1 py-0.5" /></label>
              )}
            </div>
          </fieldset>
        )
      })}

      <fieldset className="rounded border border-zinc-800 p-3">
        <legend className="px-1 text-xs uppercase text-zinc-500">Estructura y relleno</legend>
        <div className="flex flex-wrap items-center gap-3">
          {(['moi', 'fco', 'amo'] as const).map(k => (
            <label key={k} className="uppercase">{k} % <input type="number" step="5" min="0" value={Math.round(cfg.estructura[k] * 100)}
              onChange={e => setCfg({ ...cfg, estructura: { ...cfg.estructura, [k]: Number(e.target.value) / 100 } })}
              className="w-20 rounded border border-zinc-700 bg-zinc-900 px-1 py-0.5" /></label>
          ))}
          <label className="flex items-center gap-1"><input type="checkbox" checked={cfg.rellenoMaples} onChange={e => setCfg({ ...cfg, rellenoMaples: e.target.checked })} /> Rellenar con maples</label>
        </div>
      </fieldset>

      <fieldset className="rounded border border-zinc-800 p-3">
        <legend className="px-1 text-xs uppercase text-zinc-500">Demanda</legend>
        <div className="space-y-2">
          {cfg.demanda.map((l, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2">
              <select value={l.productoId} onChange={e => setLinea(i, { productoId: e.target.value })} className="rounded border border-zinc-700 bg-zinc-900 px-1 py-0.5">
                {productos.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
              </select>
              <input type="number" min="1" value={l.cantidadAnual} onChange={e => setLinea(i, { cantidadAnual: Number(e.target.value) })} className="w-32 rounded border border-zinc-700 bg-zinc-900 px-1 py-0.5" />
              <select value={l.maquina} onChange={e => setLinea(i, { maquina: e.target.value as Maquina })} className="rounded border border-zinc-700 bg-zinc-900 px-1 py-0.5">
                <option>PPK1</option><option>PPK2</option>
              </select>
              <button type="button" onClick={() => setCfg({ ...cfg, demanda: cfg.demanda.filter((_, j) => j !== i) })} className="text-red-400 hover:text-red-300">✕</button>
            </div>
          ))}
          <button type="button"
            onClick={() => setCfg({ ...cfg, demanda: [...cfg.demanda, { productoId: productos[0]?.id ?? '', cantidadAnual: 100000, maquina: 'PPK1' }] })}
            className="rounded border border-zinc-700 px-2 py-1 text-xs hover:bg-zinc-800">+ Agregar línea</button>
        </div>
      </fieldset>

      {estado?.error && <p className="rounded border border-red-900 bg-red-950/40 p-2 text-red-300">{estado.error}</p>}
      {estado?.ok && !pendiente && <p className="text-xs text-emerald-400">Guardado ✓</p>}
      <button disabled={pendiente} className="rounded bg-amber-500 px-4 py-1.5 font-medium text-zinc-950 hover:bg-amber-400 disabled:opacity-50">
        {pendiente ? 'Guardando…' : 'Guardar y recalcular'}
      </button>
    </form>
  )
}
