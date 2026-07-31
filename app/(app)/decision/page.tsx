import Link from 'next/link'
import { getEscenariosParaDecision, type EscenarioDecisionItem } from '@/lib/data/escenarios'
import SensibilidadGas, { type EscenarioSensibilidad } from '@/components/SensibilidadGas'
import { calcularEscenario, assumptionsConFactoresGas, paybackMeses, type ScenarioConfig } from '@/lib/engine'
import { usd2, miles } from '@/lib/format'

export const dynamic = 'force-dynamic'

const ORDENES_SIN_INVERSION = [1, 4, 15]
const ORDENES_CON_INVERSION = [8, 11, 13, 14]
const ORDENES_ESPERADAS = [...ORDENES_SIN_INVERSION, ...ORDENES_CON_INVERSION]

const FACTORES_PPK2 = [1, 1.5, 2, 2.5, 3]
const FACTOR_PPK2_VIGENTE = 2.5

const PAREO_GAS: { combinacion: string; incrementalUSD: number; payback: string }[] = [
  { combinacion: 'PPK2 con PRM2 vs PPK1 con PRM1 (supuesto vigente)', incrementalUSD: 1043, payback: '192 años' },
  { combinacion: 'PPK2 y PPK1 ambos con PRM1 (PPK2 no obliga al esquema nuevo)', incrementalUSD: 100795, payback: '24 meses' },
  { combinacion: 'PPK2 y PPK1 ambos con PRM2 (el esquema nuevo aplica a toda la planta)', incrementalUSD: 50919, payback: '47 meses' },
]

function signoUsd(v: number): string {
  return v >= 0 ? `+USD ${miles(v)}` : `-USD ${miles(Math.abs(v))}`
}

function formatPayback(meses: number | null): string {
  if (meses == null) return 'sin repago'
  if (meses <= 120) return `${Math.round(meses)} meses`
  return `${Math.round(meses / 12)} años`
}

const factorFmt = (v: number) => `×${v.toLocaleString('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`
const ratioFmt = (v: number) => v.toLocaleString('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

const usdH = (v: number | null) => (v == null ? '—' : `${usd2(v)} USD/h`)

function calcularSeguro(cfg: ScenarioConfig, a: Parameters<typeof calcularEscenario>[1], productos: Parameters<typeof calcularEscenario>[2]) {
  try {
    return calcularEscenario(cfg, a, productos)
  } catch {
    return null
  }
}

export default async function DecisionPage({ searchParams }: { searchParams: Promise<{ presentacion?: string }> }) {
  const { presentacion } = await searchParams
  const modo = presentacion === '1'
  const { assumptions, productos, items } = await getEscenariosParaDecision(ORDENES_ESPERADAS)
  const porOrden = new Map(items.map(e => [e.orden, e]))
  const sinInversion = ORDENES_SIN_INVERSION.map(o => porOrden.get(o)).filter((e): e is EscenarioDecisionItem => e != null)
  const conInversion = ORDENES_CON_INVERSION.map(o => porOrden.get(o)).filter((e): e is EscenarioDecisionItem => e != null)
  const paraSensibilidad: EscenarioSensibilidad[] = items
    .filter((e): e is EscenarioDecisionItem & { config: NonNullable<EscenarioDecisionItem['config']> } => e.config != null)
    .map(e => ({ id: e.id, nombre: e.nombre, config: e.config }))
  const ordenesFaltantes = ORDENES_ESPERADAS.filter(o => !porOrden.has(o))

  // FIX 4: tabla de payback esc14 (PPK2/PRM2) vs esc15 (PPK1/PRM1) recalculada server-side por factor de gas PPK2.
  const esc14Config = porOrden.get(14)?.config ?? null
  const esc15Config = porOrden.get(15)?.config ?? null
  const tablaPayback = esc14Config && esc15Config
    ? FACTORES_PPK2.map(f => {
        const aF = assumptionsConFactoresGas(assumptions, 2, f)
        const r14 = calcularSeguro(esc14Config, aF, productos)
        const r15 = calcularSeguro(esc15Config, aF, productos)
        if (!r14 || !r15) return null
        const incrementalUSD = r14.margenTotalAnualUSD - r15.margenTotalAnualUSD
        return { factor: f, incrementalUSD, payback: formatPayback(paybackMeses(r14.margenTotalAnualUSD, r15.margenTotalAnualUSD)), actual: f === FACTOR_PPK2_VIGENTE }
      }).filter((x): x is { factor: number; incrementalUSD: number; payback: string; actual: boolean } => x != null)
    : []

  // FIX 2: demanda real del budget 2027 (PPK1, Esc15) y capacidad de PPK1 a 3 turnos, calculadas del motor en vez de hardcodeadas.
  const r15 = esc15Config ? calcularSeguro(esc15Config, assumptions, productos) : null
  const demandaAnualPPK1 = r15 ? (r15.ocupacion.PPK1?.horasDemanda ?? 0) * 12 : null
  const capacidad3Turnos = 3 * assumptions.hc.PPK1 * assumptions.hsMes * assumptions.rendimiento * 12
  const ratioCapacidad = demandaAnualPPK1 && demandaAnualPPK1 > 0 ? capacidad3Turnos / demandaAnualPPK1 : null

  // FIX 3: rango real del efecto de AMO sobre los escenarios mostrados (cuota con amo=1 menos cuota con amo=0).
  const amoStats = items
    .filter((e): e is EscenarioDecisionItem & { config: NonNullable<EscenarioDecisionItem['config']> } => e.config != null)
    .map(e => {
      const cfg0: ScenarioConfig = { ...e.config, estructura: { ...e.config.estructura, amo: 0 } }
      const cfg1: ScenarioConfig = { ...e.config, estructura: { ...e.config.estructura, amo: 1 } }
      const r0 = calcularSeguro(cfg0, assumptions, productos)
      const r1 = calcularSeguro(cfg1, assumptions, productos)
      if (!r0 || !r1) return null
      return { orden: e.orden, delta: r1.cuota.cuotaUSD - r0.cuota.cuotaUSD, cuota0: r0.cuota.cuotaUSD, cuota1: r1.cuota.cuotaUSD }
    })
    .filter((x): x is { orden: number; delta: number; cuota0: number; cuota1: number } => x != null)
  const amoMin = amoStats.length ? Math.min(...amoStats.map(s => s.delta)) : null
  const amoMax = amoStats.length ? Math.max(...amoStats.map(s => s.delta)) : null
  const mejorSinAmo = amoStats.length ? amoStats.reduce((b, c) => (c.cuota0 < b.cuota0 ? c : b)) : null
  const mejorConAmo = amoStats.length ? amoStats.reduce((b, c) => (c.cuota1 < b.cuota1 ? c : b)) : null
  const amoCambiaMejor = mejorSinAmo && mejorConAmo ? mejorSinAmo.orden !== mejorConAmo.orden : null

  return (
    <div className={modo ? 'space-y-8 text-lg' : 'space-y-8'}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className={`font-semibold ${modo ? 'text-3xl' : 'text-xl'}`}>Inversión pendiente USD 200.000 — instalar PULPAK II (Hita 2)</h1>
        <div className="flex gap-2 text-xs">
          {!modo && <Link href="/decision?presentacion=1" className="rounded bg-amber-500 px-3 py-1.5 font-medium text-zinc-950 hover:bg-amber-400">Modo presentación</Link>}
          {modo && <Link href="/decision" className="rounded border border-zinc-700 px-3 py-1.5 hover:bg-zinc-800">Salir de presentación</Link>}
        </div>
      </div>

      {ordenesFaltantes.length > 0 && (
        <section className="rounded border border-red-700 bg-red-950/30 p-4 text-sm text-red-200">
          Faltan {ordenesFaltantes.length} de los {ORDENES_ESPERADAS.length} escenarios esperados en la base de datos (orden {ordenesFaltantes.join(', ')}).
          Los números de esta página están incompletos hasta que se carguen.
        </section>
      )}

      <section className="rounded border border-amber-700 bg-amber-950/20 p-5">
        <p className={modo ? 'text-xl font-medium text-amber-100' : 'text-base font-medium text-amber-100'}>
          La decisión depende de cuánto gas consume realmente PPK2 y bajo qué esquema se lo factura (dos variables, no una).
          Con el supuesto actual (×2,5 vs PPK1) la inversión no se repaga con la demanda 2027. Si el consumo real fuera ×1 a
          ×1,5, se repaga en 20-30 meses.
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
              {tablaPayback.length === 0 && (
                <tr><td colSpan={3} className="py-1 text-amber-200/70">No disponible (falta el Esc. 14 o el Esc. 15 en la base de datos).</td></tr>
              )}
              {tablaPayback.map(f => (
                <tr key={f.factor} className={f.actual ? 'font-semibold text-amber-300' : ''}>
                  <td className="py-1">{factorFmt(f.factor)}{f.actual ? ' (supuesto actual)' : ''}</td>
                  <td className={`text-right ${f.incrementalUSD < 0 ? 'text-red-400' : ''}`}>{signoUsd(f.incrementalUSD)}</td>
                  <td className="text-right">{f.payback}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded border border-zinc-800 p-4 text-sm text-zinc-300">
        <h2 className="mb-2 text-sm font-semibold uppercase text-zinc-500">Pregunta abierta que define el resultado: ¿qué gas paga PPK2?</h2>
        <p>
          El modelo hoy le cobra a PPK2 dos factores a la vez: el de máquina (×2,5 vs PPK1) y el del esquema PRM2 (×2) —
          cinco veces el gas base por hora — mientras PPK1 paga uno. Según cómo se combinen, el resultado cambia por completo:
        </p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase text-zinc-500">
              <tr>
                <th className="py-1">Combinación</th>
                <th className="text-right">Incremental anual</th>
                <th className="text-right">Payback</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/60 tabular-nums">
              {PAREO_GAS.map(f => (
                <tr key={f.combinacion}>
                  <td className="py-1">{f.combinacion}</td>
                  <td className={`text-right ${f.incrementalUSD < 0 ? 'text-red-400' : ''}`}>{signoUsd(f.incrementalUSD)}</td>
                  <td className="text-right">{f.payback}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-zinc-500">
          Definir cuál corresponde requiere el dato real de consumo y del esquema de gas de la instalación. Es la variable de
          mayor impacto de todo el análisis.
        </p>
      </section>

      <section className="rounded border border-zinc-800 p-4 text-sm text-zinc-300">
        <p>
          PPK1 a 3 turnos rinde {miles(capacidad3Turnos)} h/año; la demanda del budget 2027 en PPK1 es{' '}
          {demandaAnualPPK1 != null ? `${miles(demandaAnualPPK1)} h` : 'no disponible'}. La máquina vieja cubre hasta{' '}
          ~{ratioCapacidad != null ? ratioFmt(ratioCapacidad) : '—'}× la demanda actual — hasta ese punto PPK1 rinde más
          margen que PPK2 (a gas ×2,5). Recién pasado ese techo PPK2 pasa a ser la única opción. La inversión es una
          decisión de CAPACIDAD futura, no de ahorro de costo.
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
          <li>
            AMO excluido de la estructura: si se incluye suma entre {amoMin != null ? `+${usd2(amoMin)}` : '—'} y{' '}
            {amoMax != null ? `+${usd2(amoMax)}` : '—'} USD/h
            {amoCambiaMejor === false && mejorSinAmo
              ? `, pero no altera cuál escenario tiene la mejor cuota (Esc ${mejorSinAmo.orden} en ambos casos).`
              : amoCambiaMejor === true && mejorSinAmo && mejorConAmo
                ? ` y cambia cuál escenario tiene la mejor cuota (de Esc ${mejorSinAmo.orden} a Esc ${mejorConAmo.orden}).`
                : '.'}
          </li>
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
