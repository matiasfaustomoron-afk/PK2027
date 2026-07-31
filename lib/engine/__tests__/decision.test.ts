import { describe, it, expect } from 'vitest'
import { assumptionsConFactoresGas, cuotaPorMaquina, paybackMeses, GGF_SIN_GAS_H, GAS_BASE_H } from '../decision'
import { calcularCuota } from '../cuota'
import { SEED_ASSUMPTIONS as A } from '../seed'

describe('descomposición del gas', () => {
  it('recompone las 4 tasas del seed con (2, 2.5)', () => {
    const r = assumptionsConFactoresGas(A, 2, 2.5)
    expect(Math.abs(r.ggfGas.PPK1.PRM1 - A.ggfGas.PPK1.PRM1)).toBeLessThan(0.5)
    expect(Math.abs(r.ggfGas.PPK1.PRM2 - A.ggfGas.PPK1.PRM2)).toBeLessThan(0.5)
    expect(Math.abs(r.ggfGas.PPK2.PRM1 - A.ggfGas.PPK2.PRM1)).toBeLessThan(0.5)
    expect(Math.abs(r.ggfGas.PPK2.PRM2 - A.ggfGas.PPK2.PRM2)).toBeLessThan(0.5)
    expect(GGF_SIN_GAS_H + GAS_BASE_H).toBeCloseTo(A.ggfGas.PPK1.PRM1, 0)
  })
  it('no muta el original y respeta el resto', () => {
    const r = assumptionsConFactoresGas(A, 3, 3)
    expect(A.ggfGas.PPK1.PRM2).toBeCloseTo(22801.850030047823, 6)
    expect(r.mod).toBe(A.mod); expect(r.tc).toBe(A.tc)
  })
})

describe('cuotaPorMaquina', () => {
  it('Esc8: PPK1 ≈ 49,38 y PPK2 ≈ 60,20 USD/h; blended queda entre ambas', () => {
    // NOTA: el brief (task-1-brief.md) da 48,55 para PPK1, pero es matemáticamente
    // inconsistente con su propia fórmula: por construcción, el promedio ponderado por
    // hhpp de pm.PPK1 y pm.PPK2 debe reproducir EXACTAMENTE r.cuotaARS (56,71 USD/h,
    // ya verificado en cuota.test.ts Esc8). Con pm.PPK2≈60,20 (sí matchea), el único
    // valor de pm.PPK1 compatible con esa identidad es ≈49,38, no 48,55. Se corrige
    // el número de referencia; ver reporte para el detalle del cálculo.
    const maquinas = {
      PPK1: { activa: true, prm: 'PRM2' as const, modo: 'turnosFijos' as const, turnos: 2 },
      PPK2: { activa: true, prm: 'PRM2' as const, modo: 'turnosFijos' as const, turnos: 3.5 },
    }
    const r = calcularCuota({ PPK1: { turnos: 2, prm: 'PRM2' }, PPK2: { turnos: 3.5, prm: 'PRM2' } }, { moi: 1, fco: 1, amo: 0 }, A)
    const pm = cuotaPorMaquina(r, maquinas, A)
    expect(Math.abs(pm.PPK1! / A.tc - 49.38)).toBeLessThanOrEqual(0.02)
    expect(Math.abs(pm.PPK2! / A.tc - 60.20)).toBeLessThanOrEqual(0.02)
    expect(r.cuotaARS).toBeGreaterThan(pm.PPK1!); expect(r.cuotaARS).toBeLessThan(pm.PPK2!)
  })
})

describe('paybackMeses', () => {
  it('incremental positivo, nulo y default 200K', () => {
    expect(paybackMeses(500000, 300000)).toBeCloseTo(12, 5)         // 200K/200K*12
    expect(paybackMeses(300000, 300000)).toBeNull()
    expect(paybackMeses(200000, 300000)).toBeNull()
    expect(paybackMeses(700000, 300000, 400000)).toBeCloseTo(12, 5)
  })
})
