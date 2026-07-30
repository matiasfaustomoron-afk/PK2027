import { describe, it, expect } from 'vitest'
import { calcularCuota } from '../cuota'
import { SEED_ASSUMPTIONS as A } from '../seed'
// [esc, turnosPPK1, prmPPK1, turnosPPK2, prmPPK2, %moi, %fco, cuotaARS, cuotaUSD]
const CASOS: [number, number, 'PRM1'|'PRM2', number, 'PRM1'|'PRM2', number, number, number, number][] = [
  [1, 2, 'PRM1', 0, 'PRM1', 1, 1, 112618, 75.08],
  [2, 2, 'PRM1', 0, 'PRM1', 0.8, 0.8, 99847, 66.56],
  [3, 1, 'PRM1', 0, 'PRM1', 0.5, 0.5, 112618, 75.08],
  [4, 3, 'PRM1', 0, 'PRM1', 1, 1, 91334, 60.89],
  [5, 0, 'PRM1', 3, 'PRM1', 1, 1, 93418, 62.28],
  [6, 0, 'PRM1', 2, 'PRM1', 0.8, 0.8, 100513, 67.01],
  [7, 3, 'PRM2', 0, 'PRM2', 1, 1, 96037, 64.02],
  [8, 2, 'PRM2', 3.5, 'PRM2', 1, 1, 85063, 56.71],
  [9, 1, 'PRM2', 3, 'PRM2', 1, 1, 93935, 62.62],
  [10, 0, 'PRM2', 3.5, 'PRM2', 1, 1, 100108, 66.74],
  [11, 0, 'PRM2', 3.5, 'PRM2', 0.8, 0.8, 94027, 62.68],
  [12, 0, 'PRM2', 3.5, 'PRM2', 0.6, 0.6, 87946, 58.63],
  [13, 3, 'PRM2', 3.5, 'PRM2', 1, 1, 80675, 53.78],
]
describe('calcularCuota: 13 escenarios del Excel (HC PPK1=5)', () => {
  it.each(CASOS)('escenario %i', (_n, t1, p1, t2, p2, moi, fco, ars, usd) => {
    const r = calcularCuota(
      { ...(t1 > 0 ? { PPK1: { turnos: t1, prm: p1 } } : {}), ...(t2 > 0 ? { PPK2: { turnos: t2, prm: p2 } } : {}) },
      { moi, fco, amo: 0 }, A)
    expect(r.cuotaARS).toBeCloseTo(ars, -1)   // ±1 aprox (toBeCloseTo con precision -1 tolera ±5; ajustar assert manual si hace falta: Math.abs(r.cuotaARS - ars) <= 1)
    expect(Math.abs(r.cuotaARS - ars)).toBeLessThanOrEqual(1)
    expect(Math.abs(r.cuotaUSD - usd)).toBeLessThanOrEqual(0.01)
  })
  it('HHPP=0 lanza error', () => {
    expect(() => calcularCuota({}, { moi: 1, fco: 1, amo: 0 }, A)).toThrow('HHPP=0')
  })
})
