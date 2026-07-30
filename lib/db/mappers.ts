import type { Assumptions, Maquina, Prm, Producto, ScenarioConfig, LineaDemanda, MaquinaConfig } from '@/lib/engine'

export interface ProductRow {
  id: string; nombre: string
  stxPPK1: number | null; stxPPK2: number | null
  precioARS: number; fleteUSD: number; esMaple: boolean
}

export function productRowToEngine(row: ProductRow): Producto {
  const stx: Producto['stx'] = {}
  if (row.stxPPK1 != null) stx.PPK1 = row.stxPPK1
  if (row.stxPPK2 != null) stx.PPK2 = row.stxPPK2
  const p: Producto = { id: row.id, nombre: row.nombre, stx, precioARS: row.precioARS, fleteUSD: row.fleteUSD }
  if (row.esMaple) p.esMaple = true
  return p
}

function num(obj: Record<string, unknown>, campo: string, contexto: string): number {
  const v = obj[campo]
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`${contexto}: ${campo}`)
  return v
}

const MAQUINAS: Maquina[] = ['PPK1', 'PPK2']
const PRMS: Prm[] = ['PRM1', 'PRM2']

export function assumptionsFromJson(data: unknown): Assumptions {
  const ERR = 'AssumptionSet inválido'
  if (typeof data !== 'object' || data === null) throw new Error(`${ERR}: raíz`)
  const d = data as Record<string, unknown>
  const ggfGas = d.ggfGas as Record<string, Record<string, unknown>> | undefined
  const ee = d.ee as Record<string, unknown> | undefined
  const hc = d.hc as Record<string, unknown> | undefined
  if (!ggfGas || !ee || !hc) throw new Error(`${ERR}: ggfGas/ee/hc`)
  const out: Assumptions = {
    mod: num(d, 'mod', ERR),
    ggfGas: {
      PPK1: { PRM1: num(ggfGas.PPK1 ?? {}, 'PRM1', `${ERR}: ggfGas.PPK1`), PRM2: num(ggfGas.PPK1 ?? {}, 'PRM2', `${ERR}: ggfGas.PPK1`) },
      PPK2: { PRM1: num(ggfGas.PPK2 ?? {}, 'PRM1', `${ERR}: ggfGas.PPK2`), PRM2: num(ggfGas.PPK2 ?? {}, 'PRM2', `${ERR}: ggfGas.PPK2`) },
    },
    ee: { PPK1: num(ee, 'PPK1', `${ERR}: ee`), PPK2: num(ee, 'PPK2', `${ERR}: ee`) },
    moiMes: num(d, 'moiMes', ERR), fcoMes: num(d, 'fcoMes', ERR), amoMes: num(d, 'amoMes', ERR),
    tc: num(d, 'tc', ERR),
    hc: { PPK1: num(hc, 'PPK1', `${ERR}: hc`), PPK2: num(hc, 'PPK2', `${ERR}: hc`) },
    hsMes: num(d, 'hsMes', ERR), rendimiento: num(d, 'rendimiento', ERR),
  }
  return out
}

export function scenarioConfigFromJson(config: unknown): ScenarioConfig {
  const ERR = 'Scenario config inválido'
  if (typeof config !== 'object' || config === null) throw new Error(`${ERR}: raíz`)
  const c = config as Record<string, unknown>
  const maquinasRaw = c.maquinas as Record<string, Record<string, unknown>> | undefined
  if (!maquinasRaw) throw new Error(`${ERR}: maquinas`)
  const maquinas = {} as Record<Maquina, MaquinaConfig>
  for (const m of MAQUINAS) {
    const raw = maquinasRaw[m]
    if (!raw) throw new Error(`${ERR}: maquinas.${m}`)
    if (typeof raw.activa !== 'boolean') throw new Error(`${ERR}: maquinas.${m}.activa`)
    if (!PRMS.includes(raw.prm as Prm)) throw new Error(`${ERR}: maquinas.${m}.prm`)
    if (raw.modo !== 'turnosFijos' && raw.modo !== 'porDemanda') throw new Error(`${ERR}: maquinas.${m}.modo`)
    const mc: MaquinaConfig = { activa: raw.activa, prm: raw.prm as Prm, modo: raw.modo }
    if (raw.turnos !== undefined) {
      if (typeof raw.turnos !== 'number' || !Number.isFinite(raw.turnos)) throw new Error(`${ERR}: maquinas.${m}.turnos`)
      mc.turnos = raw.turnos
    }
    maquinas[m] = mc
  }
  const e = c.estructura as Record<string, unknown> | undefined
  if (!e) throw new Error(`${ERR}: estructura`)
  const estructura = { moi: num(e, 'moi', `${ERR}: estructura`), fco: num(e, 'fco', `${ERR}: estructura`), amo: num(e, 'amo', `${ERR}: estructura`) }
  if (!Array.isArray(c.demanda)) throw new Error(`${ERR}: demanda`)
  const demanda: LineaDemanda[] = c.demanda.map((l, i) => {
    const raw = l as Record<string, unknown>
    if (typeof raw.productoId !== 'string') throw new Error(`${ERR}: demanda[${i}].productoId`)
    if (typeof raw.cantidadAnual !== 'number' || !Number.isFinite(raw.cantidadAnual)) throw new Error(`${ERR}: demanda[${i}].cantidadAnual`)
    if (!MAQUINAS.includes(raw.maquina as Maquina)) throw new Error(`${ERR}: demanda[${i}].maquina`)
    return { productoId: raw.productoId, cantidadAnual: raw.cantidadAnual, maquina: raw.maquina as Maquina }
  })
  if (typeof c.rellenoMaples !== 'boolean') throw new Error(`${ERR}: rellenoMaples`)
  return { maquinas, estructura, demanda, rellenoMaples: c.rellenoMaples }
}
