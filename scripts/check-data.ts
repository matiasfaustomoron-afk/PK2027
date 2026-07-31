import 'dotenv/config'
import { prisma } from '../lib/db/prisma'
import { getEscenariosList, getEscenarioDetalle } from '../lib/data/escenarios'

async function main() {
  const list = await getEscenariosList()
  if (list.length < 13) throw new Error(`lista: ${list.length} < 13 (mínimo del seed)`)
  const conError = list.filter(e => e.error)
  if (conError.length) throw new Error(`escenarios con error: ${conError.map(e => e.nombre).join(', ')}`)
  const esc1 = list.find(e => e.orden === 1)!
  if (Math.abs((esc1.cuotaUSD ?? 0) - 75.08) > 0.01) throw new Error(`Esc1 cuota ${esc1.cuotaUSD}`)

  // Órdenes 14/15: par de la decisión Hita 2 (PPK2 por demanda vs PPK1 por demanda), vista /decision.
  const paresDecision: [orden: number, cuotaEsperada: number][] = [[14, 93.77], [15, 75.08]]
  for (const [orden, cuotaEsperada] of paresDecision) {
    const esc = list.find(e => e.orden === orden)
    if (!esc) throw new Error(`falta escenario orden ${orden} (par de la decisión Hita 2 en /decision)`)
    if (Math.abs((esc.cuotaUSD ?? 0) - cuotaEsperada) > 0.01) throw new Error(`Esc${orden} cuota ${esc.cuotaUSD} != ${cuotaEsperada}`)
  }

  const det = await getEscenarioDetalle(esc1.id)
  if (!det || !det.resultado || det.productos.length !== 9) throw new Error('detalle incompleto')
  console.log(`CHECK DATA OK: ${list.length} escenarios calculados, Esc1 = ${esc1.cuotaUSD?.toFixed(2)} USD/h, par 14/15 de /decision verificado`)
}

main().finally(() => prisma.$disconnect())
