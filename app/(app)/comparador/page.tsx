import Link from 'next/link'
import { getEscenariosList, getEscenarioDetalle, type EscenarioDetalle } from '@/lib/data/escenarios'
import SelectorComparar from '@/components/SelectorComparar'

export const dynamic = 'force-dynamic'

const usd2 = (v: number) => v.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const miles = (v: number) => Math.round(v).toLocaleString('es-AR')

export default async function ComparadorPage({ searchParams }: { searchParams: Promise<{ ids?: string; presentacion?: string }> }) {
  const { ids, presentacion } = await searchParams
  if (!ids) {
    const list = await getEscenariosList()
    return (
      <div>
        <h1 className="mb-4 text-xl font-semibold">Comparador</h1>
        <SelectorComparar opciones={list.map(e => ({ id: e.id, nombre: e.nombre }))} />
      </div>
    )
  }
  const dets = (await Promise.all(ids.split(',').map(id => getEscenarioDetalle(id)))).filter((d): d is EscenarioDetalle => d !== null)
  const modo = presentacion === '1'
  const celda = modo ? 'py-3 text-lg' : 'py-2'
  return (
    <div className={modo ? 'text-lg' : ''}>
      <div className="mb-4 flex items-center justify-between">
        <h1 className={`font-semibold ${modo ? 'text-3xl' : 'text-xl'}`}>Comparación de escenarios</h1>
        <div className="flex gap-2 text-xs">
          {!modo && <Link href={`/comparador?ids=${ids}&presentacion=1`} className="rounded bg-amber-500 px-3 py-1.5 font-medium text-zinc-950 hover:bg-amber-400">Modo presentación</Link>}
          {modo && <Link href={`/comparador?ids=${ids}`} className="rounded border border-zinc-700 px-3 py-1.5 hover:bg-zinc-800">Salir de presentación</Link>}
          {!modo && <Link href="/comparador" className="rounded border border-zinc-700 px-3 py-1.5 hover:bg-zinc-800">Cambiar selección</Link>}
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="text-left text-xs uppercase text-zinc-500">
              <th className="py-2">Métrica</th>
              {dets.map(d => <th key={d.id} className="py-2 pr-4">{d.nombre}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/60 tabular-nums">
            <Fila etiqueta="Cuota USD/h" valores={dets.map(d => d.cuotaUSD != null ? usd2(d.cuotaUSD) : '—')} destacar celda={celda} />
            <Fila etiqueta="Cuota $/h" valores={dets.map(d => d.cuotaARS != null ? miles(d.cuotaARS) : '—')} celda={celda} />
            <Fila etiqueta="Turnos PPK1 / PPK2" valores={dets.map(d => `${d.turnosPPK1} / ${d.turnosPPK2}`)} celda={celda} />
            <Fila etiqueta="HHPP/mes" valores={dets.map(d => d.hhppTotal != null ? miles(d.hhppTotal) : '—')} celda={celda} />
            <Fila etiqueta="Margen anual USD" valores={dets.map(d => d.margenTotalAnualUSD != null ? miles(d.margenTotalAnualUSD) : '—')} celda={celda} />
            <Fila etiqueta="Avisos" valores={dets.map(d => d.alertas.length ? d.alertas.join(' · ') : '—')} celda={celda} chico />
          </tbody>
        </table>
      </div>
    </div>
  )
}

function Fila({ etiqueta, valores, destacar, celda, chico }: { etiqueta: string; valores: string[]; destacar?: boolean; celda: string; chico?: boolean }) {
  return (
    <tr className={destacar ? 'bg-amber-950/20' : ''}>
      <td className={`${celda} pr-4 text-zinc-400`}>{etiqueta}</td>
      {valores.map((v, i) => <td key={i} className={`${celda} pr-4 ${destacar ? 'font-semibold text-amber-300' : ''} ${chico ? 'text-xs text-amber-400' : ''}`}>{v}</td>)}
    </tr>
  )
}
