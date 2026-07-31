import Link from 'next/link'
import { getEscenariosParaDecision, type EscenarioDecisionItem } from '@/lib/data/escenarios'
import SensibilidadGas, { type EscenarioSensibilidad } from '@/components/SensibilidadGas'
import { usd2, miles } from '@/lib/format'

export const dynamic = 'force-dynamic'

const ORDENES_SIN_INVERSION = [1, 4, 15]
const ORDENES_CON_INVERSION = [8, 11, 13, 14]

const SENSIBILIDAD_PAYBACK: { factor: string; incrementalUSD: number; payback: string; actual: boolean }[] = [
  { factor: '×1,0', incrementalUSD: 120746, payback: '20 meses', actual: false },
  { factor: '×1,5', incrementalUSD: 80845, payback: '30 meses', actual: false },
  { factor: '×2,0', incrementalUSD: 40944, payback: '59 meses', actual: false },
  { factor: '×2,5', incrementalUSD: 1043, payback: '192 años (efectivamente sin repago)', actual: true },
  { factor: '×3,0', incrementalUSD: -38858, payback: 'sin repago', actual: false },
]

function signoUsd(v: number): string {
  return v >= 0 ? `+USD ${miles(v)}` : `-USD ${miles(Math.abs(v))}`
}

const usdH = (v: number | null) => (v == null ? '—' : `${usd2(v)} USD/h`)

export default async function DecisionPage({ searchParams }: { searchParams: Promise<{ presentacion?: string }> }) {
  const { presentacion } = await searchParams
  const modo = presentacion === '1'
  const { assumptions, productos, items } = await getEscenariosParaDecision([...ORDENES_SIN_INVERSION, ...ORDENES_CON_INVERSION])
  const porOrden = new Map(items.map(e => [e.orden, e]))
  const sinInversion = ORDENES_SIN_INVERSION.map(o => porOrden.get(o)).filter((e): e is EscenarioDecisionItem => e != null)
  const conInversion = ORDENES_CON_INVERSION.map(o => porOrden.get(o)).filter((e): e is EscenarioDecisionItem => e != null)
  const paraSensibilidad: EscenarioSensibilidad[] = items
    .filter((e): e is EscenarioDecisionItem & { config: NonNullable<EscenarioDecisionItem['config']> } => e.config != null)
    .map(e => ({ id: e.id, nombre: e.nombre, config: e.config }))

  return (
    <div className={modo ? 'space-y-8 text-lg' : 'space-y-8'}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className={`font-semibold ${modo ? 'text-3xl' : 'text-xl'}`}>Inversión pendiente USD 200.000 — instalar PULPAK II (Hita 2)</h1>
        <div className="flex gap-2 text-xs">
          {!modo && <Link href="/decision?presentacion=1" className="rounded bg-amber-500 px-3 py-1.5 font-medium text-zinc-950 hover:bg-amber-400">Modo presentación</Link>}
          {modo && <Link href="/decision" className="rounded border border-zinc-700 px-3 py-1.5 hover:bg-zinc-800">Salir de presentación</Link>}
        </div>
      </div>

      <section className="rounded border border-amber-700 bg-amber-950/20 p-5">
        <p className={modo ? 'text-xl font-medium text-amber-100' : 'text-base font-medium text-amber-100'}>
          La decisión depende de un solo número: cuánto gas consume PPK2 por hora. Con el supuesto actual (×2,5 vs PPK1) la
          inversión no se repaga con la demanda 2027. Si el consumo real fuera ×1 a ×1,5, se repaga en 20-30 meses.
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase text-amber-200/70">
              <tr>
                <th className="py-1">Factor de gas PPK2</th>
                <th className="text-right">Incremental anual</th>
                <th className="text-right">Payback (budget 2027)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-amber-900/40 tabular-nums">
              {SENSIBILIDAD_PAYBACK.map(f => (
                <tr key={f.factor} className={f.actual ? 'font-semibold text-amber-300' : ''}>
                  <td className="py-1">{f.factor}{f.actual ? ' (supuesto actual)' : ''}</td>
                  <td className={`text-right ${f.incrementalUSD < 0 ? 'text-red-400' : ''}`}>{signoUsd(f.incrementalUSD)}</td>
                  <td className="text-right">{f.payback}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded border border-zinc-800 p-4 text-sm text-zinc-300">
        <p>
          PPK1 a 3 turnos rinde 25.542 h/año; el budget 2027 pide 17.028 h. La máquina vieja cubre hasta ~1,6× la demanda
          actual — hasta ese punto PPK1 rinde más margen que PPK2 (a gas ×2,5). Recién pasado ese techo PPK2 pasa a ser la
          única opción. La inversión es una decisión de CAPACIDAD futura, no de ahorro de costo.
        </p>
      </section>

      <section className="space-y-6">
        <GrupoEscenarios titulo="Hoy — sin inversión" items={sinInversion} />
        <GrupoEscenarios titulo="Con Hita 2 instalada — USD 200.000" items={conInversion} />
      </section>

      <SensibilidadGas escenarios={paraSensibilidad} assumptions={assumptions} productos={productos} />

      <section className="rounded border border-zinc-800 bg-zinc-900/30 p-4 text-xs text-zinc-400">
        <h2 className="mb-2 text-sm font-semibold uppercase text-zinc-500">Salvedades</h2>
        <ul className="list-disc space-y-1 pl-4">
          <li>AMO excluido de la estructura: si se incluye suma entre +0,7 y +2,6 USD/h, pero no cambia el ranking de escenarios.</li>
          <li>Los maples destruyen valor al precio actual (breakeven 0,111 USD, o STX 0,00111); a costo marginal de gas+EE dejan +0,015 USD por unidad.</li>
          <li>En los escenarios con las dos máquinas activas, la cuota blendeada subsidia a PPK2 (~USD 125.000/año en el Esc. 8).</li>
          <li>Los factores de gas son estimaciones a mano — no hay medición directa por máquina.</li>
        </ul>
      </section>
    </div>
  )
}

function GrupoEscenarios({ titulo, items }: { titulo: string; items: EscenarioDecisionItem[] }) {
  return (
    <div>
      <h2 className="mb-2 text-sm font-semibold uppercase text-zinc-500">{titulo}</h2>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase text-zinc-500">
            <tr>
              <th className="py-2">Escenario</th>
              <th className="text-right">Cuota</th>
              <th className="text-right">Turnos PPK1/PPK2</th>
              <th className="text-right">Margen anual USD</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/60">
            {items.map(e => {
              const tieneDemanda = (e.config?.demanda.length ?? 0) > 0
              return (
                <tr key={e.id} className="hover:bg-zinc-900/50">
                  <td className="py-2">
                    <Link href={`/escenarios/${e.id}`} className="font-medium text-amber-300 hover:underline">{e.nombre}</Link>
                    <div className="text-xs text-zinc-500">{e.descripcion}</div>
                  </td>
                  <td className="text-right tabular-nums">{e.error ? <span className="text-red-400" title={e.error}>error</span> : usdH(e.cuotaUSD)}</td>
                  <td className="text-right tabular-nums">{e.turnosPPK1} / {e.turnosPPK2}</td>
                  <td className="text-right tabular-nums">{tieneDemanda && e.margenTotalAnualUSD != null ? miles(e.margenTotalAnualUSD) : '—'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
