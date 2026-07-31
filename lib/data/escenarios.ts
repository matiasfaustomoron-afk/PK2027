import 'server-only'
import { prisma } from '@/lib/db/prisma'
import { assumptionsFromJson, productRowToEngine, scenarioConfigFromJson } from '@/lib/db/mappers'
import { calcularEscenario, type Assumptions, type Producto, type ResultadoEscenario, type ScenarioConfig } from '@/lib/engine'

export interface EscenarioListItem {
  id: string; nombre: string; descripcion: string; orden: number
  cuotaUSD: number | null; cuotaARS: number | null
  turnosPPK1: number; turnosPPK2: number
  hhppTotal: number | null; margenTotalAnualUSD: number | null
  alertas: string[]; error: string | null
}

export interface EscenarioDetalle extends EscenarioListItem {
  config: ScenarioConfig
  resultado: ResultadoEscenario | null
  productos: Producto[]
  assumptions: Assumptions
  tc: number
}

export interface EscenarioDecisionItem extends EscenarioListItem {
  config: ScenarioConfig | null
}

export interface EscenariosDecisionData {
  assumptions: Assumptions
  productos: Producto[]
  items: EscenarioDecisionItem[]
}

export async function getContexto(): Promise<{ assumptions: Assumptions; productos: Producto[]; assumptionSetId: string }> {
  const set = await prisma.assumptionSet.findFirst({ where: { activo: true }, orderBy: { createdAt: 'desc' } })
  if (!set) throw new Error('Sin supuestos activos')
  const rows = await prisma.product.findMany({ orderBy: { id: 'asc' } })
  return { assumptions: assumptionsFromJson(set.data), productos: rows.map(productRowToEngine), assumptionSetId: set.id }
}

function calcularSeguro(config: ScenarioConfig, a: Assumptions, productos: Producto[]):
  { resultado: ResultadoEscenario | null; error: string | null } {
  try {
    return { resultado: calcularEscenario(config, a, productos), error: null }
  } catch (e) {
    return { resultado: null, error: e instanceof Error ? e.message : String(e) }
  }
}

function aItem(row: { id: string; nombre: string; descripcion: string; orden: number; config: unknown },
  a: Assumptions, productos: Producto[]): EscenarioListItem & { config: ScenarioConfig | null; resultado: ResultadoEscenario | null } {
  let config: ScenarioConfig | null = null
  let resultado: ResultadoEscenario | null = null
  let error: string | null = null
  try {
    config = scenarioConfigFromJson(row.config)
    const r = calcularSeguro(config, a, productos)
    resultado = r.resultado; error = r.error
  } catch (e) {
    error = e instanceof Error ? e.message : String(e)
  }
  return {
    id: row.id, nombre: row.nombre, descripcion: row.descripcion, orden: row.orden,
    cuotaUSD: resultado?.cuota.cuotaUSD ?? null, cuotaARS: resultado?.cuota.cuotaARS ?? null,
    turnosPPK1: config?.maquinas.PPK1.activa ? resultado?.ocupacion.PPK1?.turnos ?? config.maquinas.PPK1.turnos ?? 0 : 0,
    turnosPPK2: config?.maquinas.PPK2.activa ? resultado?.ocupacion.PPK2?.turnos ?? config.maquinas.PPK2.turnos ?? 0 : 0,
    hhppTotal: resultado?.cuota.hhppTotal ?? null,
    margenTotalAnualUSD: resultado ? resultado.margenTotalAnualUSD : null,
    alertas: resultado?.alertas ?? [], error,
    config, resultado,
  }
}

export async function getEscenariosList(): Promise<EscenarioListItem[]> {
  const { assumptions, productos } = await getContexto()
  const rows = await prisma.scenario.findMany({ orderBy: { orden: 'asc' } })
  return rows.map(r => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- rest-sibling destructuring to drop config/resultado from the list item
    const { config: _c, resultado: _r, ...item } = aItem(r, assumptions, productos)
    return item
  })
}

export async function getEscenarioDetalle(id: string): Promise<EscenarioDetalle | null> {
  const { assumptions, productos } = await getContexto()
  const row = await prisma.scenario.findUnique({ where: { id } })
  if (!row) return null
  const item = aItem(row, assumptions, productos)
  if (!item.config) return null
  return { ...item, config: item.config, resultado: item.resultado, productos, assumptions, tc: assumptions.tc }
}

export async function getEscenariosParaDecision(ordenes: number[]): Promise<EscenariosDecisionData> {
  const { assumptions, productos } = await getContexto()
  const rows = await prisma.scenario.findMany({ where: { orden: { in: ordenes } }, orderBy: { orden: 'asc' } })
  const items: EscenarioDecisionItem[] = rows.map(r => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- rest-sibling destructuring to drop resultado from the item
    const { resultado: _r, ...item } = aItem(r, assumptions, productos)
    return item
  })
  return { assumptions, productos, items }
}
