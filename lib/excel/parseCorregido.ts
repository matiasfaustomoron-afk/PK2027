import type { Assumptions } from '@/lib/engine'

export interface HojaLike { [celda: string]: { v?: unknown } | undefined }
export interface LibroLike { Sheets: Record<string, HojaLike | undefined> }

function celda(wb: LibroLike, hoja: string, ref: string): number {
  const v = wb.Sheets[hoja]?.[ref]?.v
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`Import: ${hoja}!${ref} inválida`)
  return v
}

export function parseCorregido(wb: LibroLike): Assumptions {
  return {
    mod: celda(wb, 'MODELO', 'O27'),
    ggfGas: {
      PPK1: { PRM1: celda(wb, 'MODELO', 'O30'), PRM2: celda(wb, 'MODELO', 'P30') },
      PPK2: { PRM1: celda(wb, 'MODELO', 'R30'), PRM2: celda(wb, 'MODELO', 'S30') },
    },
    ee: { PPK1: celda(wb, 'MODELO', 'O31'), PPK2: celda(wb, 'MODELO', 'R31') },
    moiMes: celda(wb, 'MODELO', 'K5'), fcoMes: celda(wb, 'MODELO', 'K6'), amoMes: celda(wb, 'MODELO', 'K9'),
    tc: celda(wb, 'Escenarios', 'F1'),
    hc: { PPK1: celda(wb, 'base-0', 'B16'), PPK2: celda(wb, 'base-0', 'B18') },
    hsMes: celda(wb, 'base-0', 'C16'), rendimiento: celda(wb, 'base-0', 'D16'),
  }
}

const CAMPOS: { campo: string; get: (a: Assumptions) => number }[] = [
  { campo: 'MOD $/h', get: a => a.mod },
  { campo: 'GGF+GAS PPK1/PRM1 $/h', get: a => a.ggfGas.PPK1.PRM1 },
  { campo: 'GGF+GAS PPK1/PRM2 $/h', get: a => a.ggfGas.PPK1.PRM2 },
  { campo: 'GGF+GAS PPK2/PRM1 $/h', get: a => a.ggfGas.PPK2.PRM1 },
  { campo: 'GGF+GAS PPK2/PRM2 $/h', get: a => a.ggfGas.PPK2.PRM2 },
  { campo: 'EE PPK1 $/h', get: a => a.ee.PPK1 },
  { campo: 'EE PPK2 $/h', get: a => a.ee.PPK2 },
  { campo: 'MOI $/mes', get: a => a.moiMes },
  { campo: 'FCO $/mes', get: a => a.fcoMes },
  { campo: 'AMO $/mes', get: a => a.amoMes },
  { campo: 'TC ARS/USD', get: a => a.tc },
  { campo: 'HC PPK1 (pers/dotación)', get: a => a.hc.PPK1 },
  { campo: 'HC PPK2 (pers/dotación)', get: a => a.hc.PPK2 },
  { campo: 'Hs/mes por turno', get: a => a.hsMes },
  { campo: 'Rendimiento (0-1)', get: a => a.rendimiento },
]

export function diffAssumptions(a: Assumptions, b: Assumptions): { campo: string; antes: number; despues: number }[] {
  return CAMPOS.flatMap(c => {
    const antes = c.get(a), despues = c.get(b)
    return Math.abs(antes - despues) > 1e-9 ? [{ campo: c.campo, antes, despues }] : []
  })
}
