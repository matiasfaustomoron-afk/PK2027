import { describe, it, expect } from 'vitest'
import { parseCorregido, diffAssumptions } from '../parseCorregido'
import { SEED_ASSUMPTIONS } from '@/lib/engine'

function libroSeed() {
  const A = SEED_ASSUMPTIONS
  return {
    Sheets: {
      MODELO: {
        O27: { v: A.mod }, O30: { v: A.ggfGas.PPK1.PRM1 }, P30: { v: A.ggfGas.PPK1.PRM2 },
        R30: { v: A.ggfGas.PPK2.PRM1 }, S30: { v: A.ggfGas.PPK2.PRM2 },
        O31: { v: A.ee.PPK1 }, R31: { v: A.ee.PPK2 },
        K5: { v: A.moiMes }, K6: { v: A.fcoMes }, K9: { v: A.amoMes },
      },
      Escenarios: { F1: { v: A.tc } },
      'base-0': { B16: { v: A.hc.PPK1 }, B18: { v: A.hc.PPK2 }, C16: { v: A.hsMes }, D16: { v: A.rendimiento } },
    },
  }
}

describe('parseCorregido', () => {
  it('reconstruye SEED_ASSUMPTIONS desde las celdas', () => {
    expect(parseCorregido(libroSeed())).toEqual(SEED_ASSUMPTIONS)
  })
  it('celda faltante → error con hoja y celda', () => {
    const wb = libroSeed(); delete (wb.Sheets.MODELO as Record<string, unknown>).K5
    expect(() => parseCorregido(wb)).toThrow('MODELO!K5')
  })
  it('no numérica → error', () => {
    const wb = libroSeed(); (wb.Sheets.Escenarios as Record<string, { v: unknown }>).F1 = { v: 'mil quinientos' }
    expect(() => parseCorregido(wb)).toThrow('Escenarios!F1')
  })
})

describe('diffAssumptions', () => {
  it('sin cambios → vacío; cambio puntual → un item', () => {
    expect(diffAssumptions(SEED_ASSUMPTIONS, SEED_ASSUMPTIONS)).toEqual([])
    const b = JSON.parse(JSON.stringify(SEED_ASSUMPTIONS)); b.tc = 1600
    const d = diffAssumptions(SEED_ASSUMPTIONS, b)
    expect(d).toHaveLength(1)
    expect(d[0]).toMatchObject({ campo: 'TC ARS/USD', antes: 1500, despues: 1600 })
  })
})
