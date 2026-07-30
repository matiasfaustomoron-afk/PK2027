import { describe, it, expect } from 'vitest'
import { productRowToEngine, assumptionsFromJson, scenarioConfigFromJson } from '../mappers'
import { SEED_ASSUMPTIONS, SEED_PRODUCTOS } from '@/lib/engine'

describe('productRowToEngine', () => {
  it('mapea fila completa y omite stx null', () => {
    const p = productRowToEngine({ id: 'MAPLE', nombre: 'Maple', stxPPK1: 0.00252, stxPPK2: 0.0015, precioARS: 139.15, fleteUSD: 0.03, esMaple: true })
    expect(p).toEqual({ id: 'MAPLE', nombre: 'Maple', stx: { PPK1: 0.00252, PPK2: 0.0015 }, precioARS: 139.15, fleteUSD: 0.03, esMaple: true })
    const solo1 = productRowToEngine({ id: 'X', nombre: 'X', stxPPK1: 0.01, stxPPK2: null, precioARS: 100, fleteUSD: 0, esMaple: false })
    expect(solo1.stx).toEqual({ PPK1: 0.01 })
    expect('PPK2' in solo1.stx).toBe(false)
  })
})

describe('assumptionsFromJson', () => {
  it('roundtrip del seed del motor', () => {
    const a = assumptionsFromJson(JSON.parse(JSON.stringify(SEED_ASSUMPTIONS)))
    expect(a).toEqual(SEED_ASSUMPTIONS)
  })
  it('rechaza campo faltante', () => {
    const roto = JSON.parse(JSON.stringify(SEED_ASSUMPTIONS)); delete roto.tc
    expect(() => assumptionsFromJson(roto)).toThrow('AssumptionSet inválido')
  })
  it('rechaza no-numérico', () => {
    const roto = JSON.parse(JSON.stringify(SEED_ASSUMPTIONS)); roto.mod = 'hola'
    expect(() => assumptionsFromJson(roto)).toThrow('AssumptionSet inválido')
  })
})

describe('scenarioConfigFromJson', () => {
  const valido = {
    maquinas: {
      PPK1: { activa: true, prm: 'PRM1', modo: 'turnosFijos', turnos: 2 },
      PPK2: { activa: false, prm: 'PRM1', modo: 'turnosFijos', turnos: 0 },
    },
    estructura: { moi: 1, fco: 1, amo: 0 },
    demanda: [{ productoId: '43', cantidadAnual: 400000, maquina: 'PPK1' }],
    rellenoMaples: false,
  }
  it('acepta config válida', () => {
    expect(scenarioConfigFromJson(JSON.parse(JSON.stringify(valido)))).toEqual(valido)
  })
  it('rechaza prm inválido y demanda malformada', () => {
    const r1 = JSON.parse(JSON.stringify(valido)); r1.maquinas.PPK1.prm = 'PRM3'
    expect(() => scenarioConfigFromJson(r1)).toThrow('Scenario config inválido')
    const r2 = JSON.parse(JSON.stringify(valido)); r2.demanda = [{ productoId: 5 }]
    expect(() => scenarioConfigFromJson(r2)).toThrow('Scenario config inválido')
  })
})
