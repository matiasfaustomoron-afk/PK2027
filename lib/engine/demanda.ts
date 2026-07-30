import type { Assumptions, LineaDemanda, Maquina, Producto } from './types'
export function redondearTurnos(turnosExactos: number): number {
  if (turnosExactos <= 0) return 0
  return Math.ceil(turnosExactos / 0.5 - 1e-9) * 0.5   // epsilon: 1.5 exacto no sube a 2
}
export interface OcupacionMaquina {
  horasDemanda: number; turnosExactos: number; turnos: number
  horasCapacidad: number; horasGap: number; ocupacionPct: number
  maplesRelleno: { unidadesMes: number; horas: number } | null
}
export function calcularOcupacion(
  demanda: LineaDemanda[], maquina: Maquina, productos: Producto[], a: Assumptions,
  rellenoMaples: boolean,
): OcupacionMaquina {
  const porId = new Map(productos.map(p => [p.id, p]))
  let horasDemanda = 0
  for (const l of demanda.filter(d => d.maquina === maquina)) {
    const p = porId.get(l.productoId)
    if (!p) throw new Error(`producto ${l.productoId} inexistente`)
    const stx = p.stx[maquina]
    if (stx == null) throw new Error(`producto ${l.productoId} sin STX en ${maquina}`)
    horasDemanda += (l.cantidadAnual / 12) * stx
  }
  const capTurno = a.hc[maquina] * a.hsMes * a.rendimiento
  const turnosExactos = horasDemanda / capTurno
  const turnos = redondearTurnos(turnosExactos)
  const horasCapacidad = turnos * capTurno
  const horasGap = horasCapacidad - horasDemanda
  const ocupacionPct = horasCapacidad === 0 ? 0 : horasDemanda / horasCapacidad
  let maplesRelleno: OcupacionMaquina['maplesRelleno'] = null
  if (rellenoMaples && horasGap > 1e-9) {
    const maple = productos.find(p => p.esMaple)
    const stxMaple = maple?.stx[maquina]
    if (maple && stxMaple != null) maplesRelleno = { horas: horasGap, unidadesMes: horasGap / stxMaple }
  }
  return { horasDemanda, turnosExactos, turnos, horasCapacidad, horasGap, ocupacionPct, maplesRelleno }
}
