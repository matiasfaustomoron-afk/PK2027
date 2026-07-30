import { describe, it, expect } from 'vitest'
import { SEED_ASSUMPTIONS as A, SEED_PRODUCTOS } from '../seed'
describe('seed', () => {
  it('tasas exactas del Excel', () => {
    expect(A.mod).toBeCloseTo(22168.85376610361, 6)
    expect(A.ggfGas.PPK1.PRM1).toBeCloseTo(18098.756923624587, 6)
    expect(A.ggfGas.PPK1.PRM2).toBeCloseTo(22801.850030047823, 6)
    expect(A.ggfGas.PPK2.PRM1).toBeCloseTo(25153.396583259444, 6)
    expect(A.ggfGas.PPK2.PRM2).toBeCloseTo(36911.12934931754, 6)
    expect(A.ee.PPK1).toBeCloseTo(8497.775570957403, 6)
    expect(A.ee.PPK2).toBeCloseTo(10622.219463696754, 6)
    expect(A.moiMes).toBeCloseTo(49982672.537320584, 3)
    expect(A.fcoMes).toBeCloseTo(40623860.56962259, 3)
    expect(A.amoMes).toBeCloseTo(5565419.871403611, 3)
    expect(A.tc).toBe(1500); expect(A.hc.PPK1).toBe(5); expect(A.hc.PPK2).toBe(6)
    expect(A.hsMes).toBe(165); expect(A.rendimiento).toBe(0.86)
  })
  it('productos: STX y precios', () => {
    const p = Object.fromEntries(SEED_PRODUCTOS.map(x => [x.id, x]))
    expect(p['43'].stx).toEqual({ PPK1: 0.0126, PPK2: 0.01008 })
    expect(p['32'].stx).toEqual({ PPK1: 0.0063, PPK2: 0.00504 })
    expect(p['MAPLE'].stx).toEqual({ PPK1: 0.00252, PPK2: 0.0015 })
    expect(p['MAPLE'].esMaple).toBe(true)
    expect(p['58'].precioARS).toBeCloseTo(6577.553768114981, 6)
    expect(p['FEDEX'].fleteUSD).toBe(0.24)
  })
})
