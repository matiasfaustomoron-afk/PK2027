import { describe, it, expect } from 'vitest'
import { parseCorregido, diffAssumptions } from '../parseCorregido'
import { SEED_ASSUMPTIONS } from '@/lib/engine'

function libroSeed() {
  const A = SEED_ASSUMPTIONS
  return {
    Sheets: {
      'base-0': {
        G5: { v: A.mod },
        G6: { v: A.ggfGas.PPK1.PRM1 }, H6: { v: A.ggfGas.PPK1.PRM2 },
        I6: { v: A.ggfGas.PPK2.PRM1 }, J6: { v: A.ggfGas.PPK2.PRM2 },
        G7: { v: A.ee.PPK1 }, I7: { v: A.ee.PPK2 },
        G10: { v: A.moiMes }, G11: { v: A.fcoMes }, G12: { v: A.amoMes },
        B16: { v: A.hc.PPK1 }, B18: { v: A.hc.PPK2 },
        C16: { v: A.hsMes }, D16: { v: A.rendimiento },
      },
      Escenarios: { F1: { v: A.tc } },
    },
  }
}

describe('parseCorregido', () => {
  it('reconstruye SEED_ASSUMPTIONS desde las celdas', () => {
    expect(parseCorregido(libroSeed())).toEqual(SEED_ASSUMPTIONS)
  })
  it('celda faltante → error con hoja y celda', () => {
    const wb = libroSeed(); delete (wb.Sheets['base-0'] as Record<string, unknown>).G5
    expect(() => parseCorregido(wb)).toThrow('base-0!G5')
  })
  it('no numérica → error', () => {
    const wb = libroSeed(); (wb.Sheets.Escenarios as Record<string, { v: unknown }>).F1 = { v: 'mil quinientos' }
    expect(() => parseCorregido(wb)).toThrow('Escenarios!F1')
  })
  it('hsMes sin cache de fórmula (base-0!C16 ausente) → usa default 165, sin error', () => {
    const wb = libroSeed(); delete (wb.Sheets['base-0'] as Record<string, unknown>).C16
    const a = parseCorregido(wb)
    expect(a.hsMes).toBe(165)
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
