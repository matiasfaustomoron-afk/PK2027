'use client'

import { useMemo, useState } from 'react'
import { assumptionsConFactoresGas, calcularEscenario } from '@/lib/engine'
import type { Assumptions, Producto, ScenarioConfig } from '@/lib/engine'
import { usd2 } from '@/lib/format'

const factor2 = (v: number) => v.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export interface EscenarioSensibilidad { id: string; nombre: string; config: ScenarioConfig }

export default function SensibilidadGas({ escenarios, assumptions, productos }: {
  escenarios: EscenarioSensibilidad[]
  assumptions: Assumptions
  productos: Producto[]
}) {
  const [fPrm2, setFPrm2] = useState(2)
  const [fPpk2, setFPpk2] = useState(2.5)

  const filas = useMemo(() => {
    const aF = assumptionsConFactoresGas(assumptions, fPrm2, fPpk2)
    return escenarios.map(e => {
      try {
        const r = calcularEscenario(e.config, aF, productos)
        return { id: e.id, nombre: e.nombre, cuotaUSD: r.cuota.cuotaUSD, error: null as string | null }
      } catch (err) {
        return { id: e.id, nombre: e.nombre, cuotaUSD: null as number | null, error: err instanceof Error ? err.message : String(err) }
      }
    })
  }, [escenarios, assumptions, productos, fPrm2, fPpk2])

  const mejorCuota = filas.reduce<number | null>(
    (min, f) => (f.cuotaUSD != null && (min === null || f.cuotaUSD < min) ? f.cuotaUSD : min),
    null,
  )

  return (
    <section className="rounded border border-zinc-800 p-4">
      <h2 className="mb-1 text-sm font-semibold uppercase text-zinc-500">Sensibilidad al factor de gas</h2>
      <p className="mb-3 text-xs text-zinc-500">Recalcula las cuotas de {escenarios.length === 1 ? 'este escenario' : `los ${escenarios.length} escenarios`} en tu navegador, sin volver a pedirle nada al servidor.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm">
          <div className="mb-1 flex items-center justify-between text-zinc-400">
            <span>Factor PRM2 (ambas máquinas)</span>
            <span className="tabular-nums font-medium text-amber-300">×{factor2(fPrm2)}</span>
          </div>
          <input
            type="range" min={1} max={3} step={0.25} value={fPrm2}
            onChange={e => setFPrm2(Number(e.target.value))}
            className="w-full accent-amber-500"
            aria-label="Factor de gas PRM2"
          />
        </label>
        <label className="text-sm">
          <div className="mb-1 flex items-center justify-between text-zinc-400">
            <span>Factor extra de gas de PPK2</span>
            <span className="tabular-nums font-medium text-amber-300">×{factor2(fPpk2)}</span>
          </div>
          <input
            type="range" min={1} max={3.5} step={0.25} value={fPpk2}
            onChange={e => setFPpk2(Number(e.target.value))}
            className="w-full accent-amber-500"
            aria-label="Factor de gas PPK2"
          />
        </label>
      </div>
      <table className="mt-4 w-full text-sm">
        <thead className="text-left text-xs uppercase text-zinc-500">
          <tr><th className="py-1">Escenario</th><th className="text-right">Cuota USD/h</th></tr>
        </thead>
        <tbody className="divide-y divide-zinc-800/60">
          {filas.map(f => {
            const esMejor = f.cuotaUSD != null && f.cuotaUSD === mejorCuota
            return (
              <tr key={f.id} className={esMejor ? 'bg-amber-950/30' : ''}>
                <td className="py-1">{f.nombre}</td>
                <td className={`text-right tabular-nums ${esMejor ? 'font-semibold text-amber-300' : ''}`}>
                  {f.cuotaUSD != null ? usd2(f.cuotaUSD) : <span className="text-red-400" title={f.error ?? undefined}>error</span>}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-zinc-500">
        Esc 13 tiene la mejor cuota en casi todo el rango; con gas muy caro (PRM2 ≥ ×2,5 y PPK2 = ×3,5) pasa a liderar
        Esc 4 (PPK1 a 3 turnos, sin inversión).
      </p>
    </section>
  )
}
