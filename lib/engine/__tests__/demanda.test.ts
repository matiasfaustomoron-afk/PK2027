import { describe, it, expect } from 'vitest'
import { redondearTurnos, calcularOcupacion } from '../demanda'
import { SEED_ASSUMPTIONS as A, SEED_PRODUCTOS as P } from '../seed'
describe('redondearTurnos', () => {
  it.each([[1.3, 1.5], [1.5, 1.5], [1.51, 2], [3.2, 3.5], [0.1, 0.5], [0, 0], [2.0, 2.0]])(
    '%f → %f', (x, esp) => expect(redondearTurnos(x)).toBe(esp))
})
describe('calcularOcupacion PPK1', () => {
  // 43: 400.000/año en PPK1 → 400000/12*0.0126 = 420 hs/mes; cap 1 turno = 5*165*0.86 = 709.5
  const demanda = [{ productoId: '43', cantidadAnual: 400000, maquina: 'PPK1' as const }]
  it('redondea a 0.5 y llena gap con maples', () => {
    const o = calcularOcupacion(demanda, 'PPK1', P, A, true)
    expect(o.horasDemanda).toBeCloseTo(420, 6)
    expect(o.turnosExactos).toBeCloseTo(420 / 709.5, 6)   // ≈0.592
    expect(o.turnos).toBe(1)                              // 0.592 redondeado al alza al paso 0.5
    expect(o.horasCapacidad).toBeCloseTo(709.5, 6)
    expect(o.horasGap).toBeCloseTo(289.5, 6)
    expect(o.ocupacionPct).toBeCloseTo(420 / 709.5, 6)
    expect(o.maplesRelleno!.unidadesMes).toBeCloseTo(289.5 / 0.00252, 3)
  })
  it('sin relleno: gap queda pero maples null', () => {
    const o = calcularOcupacion(demanda, 'PPK1', P, A, false)
    expect(o.maplesRelleno).toBeNull(); expect(o.horasGap).toBeCloseTo(289.5, 6)
  })
  it('producto sin STX en la máquina lanza error', () => {
    const p2 = P.map(x => x.id === '43' ? { ...x, stx: { PPK2: 0.01008 } } : x)
    expect(() => calcularOcupacion(demanda, 'PPK1', p2, A, true)).toThrow('sin STX en PPK1')
  })
})
