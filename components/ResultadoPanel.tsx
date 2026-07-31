import type { ResultadoEscenario } from '@/lib/engine'

const usd2 = (v: number) => v.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const miles = (v: number) => Math.round(v).toLocaleString('es-AR')

export default function ResultadoPanel({ r, error }: { r: ResultadoEscenario | null; error: string | null }) {
  if (!r) return <div className="rounded border border-red-900 bg-red-950/40 p-4 text-sm text-red-300">No se pudo calcular: {error ?? 'error desconocido'}</div>
  const margenMax = Math.max(1, ...r.lineas.map(l => Math.abs(l.margenAnualUSD)))
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card titulo="Cuota USD/h" valor={usd2(r.cuota.cuotaUSD)} destacado />
        <Card titulo="Cuota $/h" valor={miles(r.cuota.cuotaARS)} />
        <Card titulo="HHPP/mes" valor={miles(r.cuota.hhppTotal)} />
        <Card titulo="Margen anual USD" valor={miles(r.margenTotalAnualUSD)} negativo={r.margenTotalAnualUSD < 0} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {(['PPK1', 'PPK2'] as const).map(m => {
          const o = r.ocupacion[m]
          if (!o || o.turnos === 0) return <div key={m} className="rounded border border-zinc-800 p-3 text-sm text-zinc-500">{m}: apagada</div>
          return (
            <div key={m} className="rounded border border-zinc-800 p-3 text-sm">
              <div className="mb-1 flex justify-between"><span className="font-medium">{m}</span><span>{o.turnos} turnos · ocupación {(o.ocupacionPct * 100).toFixed(0)}%</span></div>
              <div className="h-2 overflow-hidden rounded bg-zinc-800"><div className="h-full bg-amber-500" style={{ width: `${Math.min(100, o.ocupacionPct * 100)}%` }} /></div>
              <div className="mt-1 text-xs text-zinc-500">demanda {miles(o.horasDemanda)} hs · capacidad {miles(o.horasCapacidad)} hs{o.maplesRelleno ? ` · relleno maples ${miles(o.maplesRelleno.horas)} hs` : ''}</div>
            </div>
          )
        })}
      </div>
      {r.alertas.length > 0 && (
        <ul className="rounded border border-amber-900 bg-amber-950/30 p-3 text-sm text-amber-300">
          {r.alertas.map((a, i) => <li key={i}>⚠ {a}</li>)}
        </ul>
      )}
      {r.lineas.length > 0 && (
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase text-zinc-500">
            <tr><th className="py-1">Producto</th><th>Máq.</th><th className="text-right">Cant/año</th><th className="text-right">Hs/mes</th><th className="text-right">CT USD</th><th className="text-right">Precio USD</th><th className="text-right">Margen anual</th><th className="w-1/4" /></tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/60">
            {r.lineas.map((l, i) => (
              <tr key={i} className={l.esRelleno ? 'text-zinc-400' : ''}>
                <td className="py-1">{l.nombre}{l.esRelleno ? '' : ''}</td>
                <td>{l.maquina}</td>
                <td className="text-right tabular-nums">{miles(l.cantidadAnual)}</td>
                <td className="text-right tabular-nums">{miles(l.horasMes)}</td>
                <td className="text-right tabular-nums">{l.ctUSD.toFixed(3)}</td>
                <td className="text-right tabular-nums">{l.precioUSD.toFixed(3)}</td>
                <td className={`text-right tabular-nums ${l.margenAnualUSD < 0 ? 'text-red-400' : ''}`}>{miles(l.margenAnualUSD)}</td>
                <td className="pl-2">
                  <div className="h-1.5 overflow-hidden rounded bg-zinc-800">
                    <div className={l.margenAnualUSD < 0 ? 'h-full bg-red-500' : 'h-full bg-emerald-500'} style={{ width: `${Math.min(100, Math.abs(l.margenAnualUSD) / margenMax * 100)}%` }} />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

function Card({ titulo, valor, destacado, negativo }: { titulo: string; valor: string; destacado?: boolean; negativo?: boolean }) {
  return (
    <div className={`rounded border p-3 ${destacado ? 'border-amber-700 bg-amber-950/20' : 'border-zinc-800'}`}>
      <div className="text-xs uppercase text-zinc-500">{titulo}</div>
      <div className={`text-lg font-semibold tabular-nums ${negativo ? 'text-red-400' : ''}`}>{valor}</div>
    </div>
  )
}
