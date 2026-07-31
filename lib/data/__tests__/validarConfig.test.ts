import { describe, it, expect } from 'vitest'
import { validarConfig } from '../validarConfig'
import type { ScenarioConfig } from '@/lib/engine'

const CAT = [
  { id: '43', stx: { PPK1: 0.0126, PPK2: 0.01008 } },
  { id: 'SOLO1', stx: { PPK1: 0.01 } },
]
const base: ScenarioConfig = {
  maquinas: {
    PPK1: { activa: true, prm: 'PRM1', modo: 'turnosFijos', turnos: 2 },
    PPK2: { activa: false, prm: 'PRM1', modo: 'turnosFijos', turnos: 0 },
  },
  estructura: { moi: 1, fco: 1, amo: 0 },
  demanda: [], rellenoMaples: false,
}
const clon = (): ScenarioConfig => JSON.parse(JSON.stringify(base))

describe('validarConfig', () => {
  it('config válida → sin errores', () => {
    expect(validarConfig(base, CAT)).toEqual([])
  })
  it('turnosFijos sin turnos', () => {
    const c = clon(); delete c.maquinas.PPK1.turnos
    expect(validarConfig(c, CAT).some(e => e.includes('turnos'))).toBe(true)
  })
  it('turnos negativos', () => {
    const c = clon(); c.maquinas.PPK1.turnos = -1
    expect(validarConfig(c, CAT).some(e => e.includes('turnos'))).toBe(true)
  })
  it('estructura negativa', () => {
    const c = clon(); c.estructura.fco = -0.1
    expect(validarConfig(c, CAT).some(e => e.includes('negativos'))).toBe(true)
  })
  it('demanda: producto inexistente, sin STX, máquina inactiva, cantidad inválida', () => {
    const c = clon()
    c.demanda = [
      { productoId: 'NOEXISTE', cantidadAnual: 1000, maquina: 'PPK1' },
      { productoId: 'SOLO1', cantidadAnual: 1000, maquina: 'PPK2' },
      { productoId: '43', cantidadAnual: 0, maquina: 'PPK1' },
    ]
    const errs = validarConfig(c, CAT)
    expect(errs.some(e => e.includes('inexistente'))).toBe(true)
    expect(errs.some(e => e.includes('sin STX') || e.includes('inactiva'))).toBe(true)
    expect(errs.some(e => e.includes('cantidad'))).toBe(true)
  })
})
