import type { Assumptions, LineaDemanda, Maquina, Producto, ScenarioConfig } from './types'
import { calcularCuota, type CuotaResult, type TurnosPorMaquina } from './cuota'
import { calcularOcupacion, type OcupacionMaquina } from './demanda'

export interface MargenLinea {
  productoId: string; nombre: string; maquina: Maquina; cantidadAnual: number
  horasMes: number; ctUSD: number; precioUSD: number; fleteUSD: number
  margenUnitUSD: number; margenAnualUSD: number; margenMensualUSD: number; esRelleno: boolean
}
export interface ResultadoEscenario {
  cuota: CuotaResult
  ocupacion: Partial<Record<Maquina, OcupacionMaquina>>
  lineas: MargenLinea[]
  margenTotalAnualUSD: number
  margenTotalMensualUSD: number
  alertas: string[]
}

const MAQUINAS: Maquina[] = ['PPK1', 'PPK2']

export function calcularEscenario(cfg: ScenarioConfig, a: Assumptions, productos: Producto[]): ResultadoEscenario {
  const alertas: string[] = []
  const demandaValida: LineaDemanda[] = []
  for (const l of cfg.demanda) {
    if (!cfg.maquinas[l.maquina].activa) {
      alertas.push(`${l.productoId}: demanda asignada a máquina inactiva (${l.maquina})`)
      continue
    }
    demandaValida.push(l)
  }
  const ocupacion: Partial<Record<Maquina, OcupacionMaquina>> = {}
  const turnosPorMaquina: TurnosPorMaquina = {}
  for (const m of MAQUINAS) {
    const mc = cfg.maquinas[m]
    if (!mc.activa) continue
    const o = calcularOcupacion(demandaValida, m, productos, a, cfg.rellenoMaples)
    if (mc.modo === 'turnosFijos') {
      const turnos = mc.turnos ?? 0
      const cap = turnos * a.hc[m] * a.hsMes * a.rendimiento
      const gap = cap - o.horasDemanda
      if (gap < -1e-9) alertas.push(`${m}: demanda (${o.horasDemanda.toFixed(0)} hs) excede capacidad de ${turnos} turnos (${cap.toFixed(0)} hs)`)
      const maple = productos.find(p => p.esMaple)
      const stxMaple = maple?.stx[m]
      ocupacion[m] = {
        ...o, turnos, horasCapacidad: cap, horasGap: Math.max(gap, 0),
        ocupacionPct: cap === 0 ? 0 : o.horasDemanda / cap,
        maplesRelleno: cfg.rellenoMaples && gap > 1e-9 && maple && stxMaple != null
          ? { horas: gap, unidadesMes: gap / stxMaple } : null,
      }
    } else {
      ocupacion[m] = o
    }
    const turnos = ocupacion[m]!.turnos
    if (turnos > 0) turnosPorMaquina[m] = { turnos, prm: mc.prm }
  }
  const cuota = calcularCuota(turnosPorMaquina, cfg.estructura, a)
  const porId = new Map(productos.map(p => [p.id, p]))
  const lineas: MargenLinea[] = []
  for (const l of demandaValida) {
    const p = porId.get(l.productoId)!
    const stx = p.stx[l.maquina]!
    const ctUSD = stx * cuota.cuotaUSD
    const precioUSD = p.precioARS / a.tc
    const margenUnitUSD = precioUSD - ctUSD - p.fleteUSD
    const margenAnualUSD = margenUnitUSD * l.cantidadAnual
    lineas.push({
      productoId: p.id, nombre: p.nombre, maquina: l.maquina, cantidadAnual: l.cantidadAnual,
      horasMes: (l.cantidadAnual / 12) * stx, ctUSD, precioUSD, fleteUSD: p.fleteUSD,
      margenUnitUSD, margenAnualUSD, margenMensualUSD: margenAnualUSD / 12, esRelleno: false,
    })
  }
  const maple = productos.find(p => p.esMaple)
  for (const m of MAQUINAS) {
    const rel = ocupacion[m]?.maplesRelleno
    if (!rel || !maple) continue
    const stx = maple.stx[m]!
    const ctUSD = stx * cuota.cuotaUSD
    const precioUSD = maple.precioARS / a.tc
    const margenUnitUSD = precioUSD - ctUSD - maple.fleteUSD
    const margenAnualUSD = margenUnitUSD * rel.unidadesMes * 12
    lineas.push({
      productoId: maple.id, nombre: `${maple.nombre} (relleno ${m})`, maquina: m,
      cantidadAnual: rel.unidadesMes * 12, horasMes: rel.horas, ctUSD, precioUSD,
      fleteUSD: maple.fleteUSD, margenUnitUSD, margenAnualUSD, margenMensualUSD: margenAnualUSD / 12,
      esRelleno: true,
    })
  }
  if (lineas.some(l => l.esRelleno && l.margenAnualUSD < 0)) alertas.push('Maples con margen negativo')
  const margenTotalAnualUSD = lineas.reduce((s, l) => s + l.margenAnualUSD, 0)
  return {
    cuota, ocupacion, lineas,
    margenTotalAnualUSD,
    margenTotalMensualUSD: margenTotalAnualUSD / 12,
    alertas,
  }
}
