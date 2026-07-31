import Link from 'next/link'
import { getEscenariosList } from '@/lib/data/escenarios'
import { getSession } from '@/lib/auth/server'
import { crearEscenario } from './actions'
import BotonesEscenario from '@/components/BotonesEscenario'
import { usd2, miles as milesFmt } from '@/lib/format'

export const dynamic = 'force-dynamic'

const usd = (v: number | null) => v == null ? '—' : `${usd2(v)} USD/h`
const miles = (v: number | null) => v == null ? '—' : milesFmt(v)

export default async function EscenariosPage() {
  const [list, session] = await Promise.all([getEscenariosList(), getSession()])
  const esAdmin = session?.role === 'ADMIN'
  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-semibold">Escenarios</h1>
        {esAdmin && <form action={crearEscenario}><button className="rounded bg-amber-500 px-3 py-1.5 text-sm font-medium text-zinc-950 hover:bg-amber-400">+ Nuevo</button></form>}
      </div>
      <table className="w-full text-sm">
        <thead className="text-left text-xs uppercase text-zinc-500">
          <tr><th className="py-2">#</th><th>Escenario</th><th className="text-right">Cuota</th><th className="text-right">Turnos PPK1/PPK2</th><th className="text-right">Margen anual USD</th><th>Avisos</th><th /></tr>
        </thead>
        <tbody className="divide-y divide-zinc-800/60">
          {list.map(e => (
            <tr key={e.id} className="hover:bg-zinc-900/50">
              <td className="py-2 text-zinc-500">{e.orden}</td>
              <td>
                <Link href={`/escenarios/${e.id}`} className="font-medium text-amber-300 hover:underline">{e.nombre}</Link>
                <div className="text-xs text-zinc-500">{e.descripcion}</div>
              </td>
              <td className="text-right tabular-nums">{e.error ? <span className="text-red-400" title={e.error}>error</span> : usd(e.cuotaUSD)}</td>
              <td className="text-right tabular-nums">{e.turnosPPK1} / {e.turnosPPK2}</td>
              <td className="text-right tabular-nums">{miles(e.margenTotalAnualUSD)}</td>
              <td className="text-xs text-amber-400">{e.alertas.length > 0 ? `${e.alertas.length} ⚠` : ''}</td>
              <td className="text-right">{esAdmin && <BotonesEscenario id={e.id} nombre={e.nombre} />}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
