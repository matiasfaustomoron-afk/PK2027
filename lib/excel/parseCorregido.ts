import type { Assumptions } from '@/lib/engine'

export interface HojaLike { [celda: string]: { v?: unknown } | undefined }
export interface LibroLike { Sheets: Record<string, HojaLike | undefined> }

function celda(wb: LibroLike, hoja: string, ref: string): number {
  const v = wb.Sheets[hoja]?.[ref]?.v
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`Import: ${hoja}!${ref} inválida`)
  return v
}

// El archivo "CORREGIDO" se genera con openpyxl, que no recalcula ni cachea el
// resultado de fórmulas (solo persiste valores literales). base-0!C16 (HS/MES) suele
// ser una fórmula (=7.5*22) sin `v` cacheado. No es un error de import: si no hay
// número, usamos 165 (7,5 h × 22 días), el valor histórico del turno estándar.
const HS_MES_DEFAULT = 165

function celdaHsMes(wb: LibroLike): number {
  const v = wb.Sheets['base-0']?.['C16']?.v
  return typeof v === 'number' && Number.isFinite(v) ? v : HS_MES_DEFAULT
}

export function parseCorregido(wb: LibroLike): Assumptions {
  return {
    mod: celda(wb, 'base-0', 'G5'),
    ggfGas: {
      PPK1: { PRM1: celda(wb, 'base-0', 'G6'), PRM2: celda(wb, 'base-0', 'H6') },
      PPK2: { PRM1: celda(wb, 'base-0', 'I6'), PRM2: celda(wb, 'base-0', 'J6') },
    },
    ee: { PPK1: celda(wb, 'base-0', 'G7'), PPK2: celda(wb, 'base-0', 'I7') },
    moiMes: celda(wb, 'base-0', 'G10'), fcoMes: celda(wb, 'base-0', 'G11'), amoMes: celda(wb, 'base-0', 'G12'),
    tc: celda(wb, 'Escenarios', 'F1'),
    hc: { PPK1: celda(wb, 'base-0', 'B16'), PPK2: celda(wb, 'base-0', 'B18') },
    hsMes: celdaHsMes(wb), rendimiento: celda(wb, 'base-0', 'D16'),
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
    // 1e-6: absorbe ruido double↔XML del Excel (~4e-9 observado); todo cambio real es ≫ 1e-6
    return Math.abs(antes - despues) > 1e-6 ? [{ campo: c.campo, antes, despues }] : []
  })
}
