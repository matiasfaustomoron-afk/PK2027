import { describe, it, expect } from 'vitest'
import { calcularEscenario } from '../escenario'
import { SEED_ASSUMPTIONS as A, SEED_PRODUCTOS as P } from '../seed'
import type { ScenarioConfig } from '../types'
const base: ScenarioConfig = {
  maquinas: {
    PPK1: { activa: true, prm: 'PRM1', modo: 'porDemanda' },
    PPK2: { activa: false, prm: 'PRM1', modo: 'porDemanda' },
  },
  estructura: { moi: 1, fco: 1, amo: 0 },
  demanda: [{ productoId: '43', cantidadAnual: 400000, maquina: 'PPK1' }],
  rellenoMaples: true,
}
describe('calcularEscenario', () => {
  it('demanda 0.59 turnos → 1 turno PPK1, cuota coherente y relleno maples', () => {
    const r = calcularEscenario(base, A, P)
    expect(r.ocupacion.PPK1!.turnos).toBe(1)
    expect(r.ocupacion.PPK1!.ocupacionPct).toBeDefined()
    expect(Number.isNaN(r.ocupacion.PPK1!.ocupacionPct)).toBe(false)
    // cuota a 1 turno PPK1/PRM1, estructura 100/100/0:
    // hhpp = 709.5; var = 709.5*(22168.85+18098.76+8497.78)=34.59M; fijo=90.61M; cuota=176,510 ≈
    expect(Math.abs(r.cuota.cuotaARS - (709.5 * (A.mod + A.ggfGas.PPK1.PRM1 + A.ee.PPK1) + A.moiMes + A.fcoMes) / 709.5)).toBeLessThanOrEqual(0.01)
    const relleno = r.lineas.find(l => l.esRelleno)!
    expect(relleno.productoId).toBe('MAPLE')
    expect(relleno.horasMes).toBeCloseTo(289.5, 3)
    expect(r.alertas).toContain('Maples con margen negativo')  // a esta cuota el maple pierde plata
  })
  it('margen por línea: precioUSD - ct - flete', () => {
    const r = calcularEscenario(base, A, P)
    const l43 = r.lineas.find(l => l.productoId === '43')!
    const cuotaUSD = r.cuota.cuotaUSD
    expect(l43.ctUSD).toBeCloseTo(0.0126 * cuotaUSD, 6)
    expect(l43.precioUSD).toBeCloseTo(2396.3218598102035 / 1500, 6)
    expect(l43.margenAnualUSD).toBeCloseTo((l43.precioUSD - l43.ctUSD - 0.04) * 400000, 3)
    expect(l43.margenMensualUSD).toBeCloseTo(l43.margenAnualUSD / 12, 6)
    expect(r.margenTotalAnualUSD).toBeCloseTo(r.lineas.reduce((s, l) => s + l.margenAnualUSD, 0), 3)
  })
  it('demanda en máquina inactiva → alerta y línea excluida (el resto sigue calculando)', () => {
    const cfg = { ...base, demanda: [
      { productoId: '43', cantidadAnual: 400000, maquina: 'PPK1' as const },
      { productoId: '32', cantidadAnual: 100000, maquina: 'PPK2' as const },
    ] }
    const r = calcularEscenario(cfg, A, P)
    expect(r.alertas.some(x => x.includes('inactiva'))).toBe(true)
    expect(r.lineas.some(l => l.productoId === '32')).toBe(false)
    expect(r.ocupacion.PPK1!.turnos).toBe(1)
  })
  it('turnosFijos replica escenario 1 del Excel', () => {
    const cfg: ScenarioConfig = {
      maquinas: {
        PPK1: { activa: true, prm: 'PRM1', modo: 'turnosFijos', turnos: 2 },
        PPK2: { activa: false, prm: 'PRM1', modo: 'turnosFijos', turnos: 0 },
      },
      estructura: { moi: 1, fco: 1, amo: 0 }, demanda: [], rellenoMaples: true,
    }
    const r = calcularEscenario(cfg, A, P)
    expect(Math.abs(r.cuota.cuotaUSD - 75.08)).toBeLessThanOrEqual(0.01)
  })
  it('turnosFijos con demanda que excede la capacidad → alerta', () => {
    // 43: 1.000.000/año en PPK1 → 1000000/12*0.0126 = 1050 hs/mes > cap 1 turno = 709.5 hs
    const cfg: ScenarioConfig = {
      maquinas: {
        PPK1: { activa: true, prm: 'PRM1', modo: 'turnosFijos', turnos: 1 },
        PPK2: { activa: false, prm: 'PRM1', modo: 'turnosFijos', turnos: 0 },
      },
      estructura: { moi: 1, fco: 1, amo: 0 },
      demanda: [{ productoId: '43', cantidadAnual: 1000000, maquina: 'PPK1' }],
      rellenoMaples: true,
    }
    const r = calcularEscenario(cfg, A, P)
    expect(r.alertas.some(x => x.includes('excede capacidad'))).toBe(true)
  })
})
