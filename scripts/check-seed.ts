import 'dotenv/config'
import { prisma } from '../lib/db/prisma'
import { assumptionsFromJson, productRowToEngine, scenarioConfigFromJson } from '../lib/db/mappers'
import { calcularEscenario } from '../lib/engine'

async function main() {
  const productos = await prisma.product.findMany()
  const escenarios = await prisma.scenario.findMany({ orderBy: { orden: 'asc' } })
  const set = await prisma.assumptionSet.findFirst({ where: { activo: true } })
  const admins = await prisma.user.count({ where: { role: 'ADMIN' } })
  if (productos.length !== 9) throw new Error(`productos: ${productos.length} != 9`)
  if (escenarios.length < 13) throw new Error(`escenarios: ${escenarios.length} < 13`)
  if (!set) throw new Error('sin AssumptionSet activo')
  if (admins < 1) throw new Error('sin admin')

  const a = assumptionsFromJson(set.data)
  const prods = productos.map(productRowToEngine)
  const esperados = [75.08, 66.56, 75.08, 60.89, 62.28, 67.01, 64.02, 56.71, 62.62, 66.74, 62.68, 58.63, 53.78]
  for (let i = 0; i < 13; i++) {
    const cfg = scenarioConfigFromJson(escenarios[i].config)
    const r = calcularEscenario(cfg, a, prods)
    const delta = Math.abs(r.cuota.cuotaUSD - esperados[i])
    if (delta > 0.01) throw new Error(`Esc ${i + 1}: cuota ${r.cuota.cuotaUSD.toFixed(2)} != ${esperados[i]}`)
  }

  // Órdenes 14/15: par de la decisión Hita 2 (PPK2 por demanda vs PPK1 por demanda), vista /decision.
  const paresDecision: [orden: number, cuotaEsperada: number][] = [[14, 93.77], [15, 75.08]]
  for (const [orden, cuotaEsperada] of paresDecision) {
    const row = escenarios.find(e => e.orden === orden)
    if (!row) throw new Error(`falta escenario orden ${orden} (par de la decisión Hita 2 en /decision)`)
    const cfg = scenarioConfigFromJson(row.config)
    const r = calcularEscenario(cfg, a, prods)
    const delta = Math.abs(r.cuota.cuotaUSD - cuotaEsperada)
    if (delta > 0.01) throw new Error(`Esc ${orden}: cuota ${r.cuota.cuotaUSD.toFixed(2)} != ${cuotaEsperada}`)
  }

  console.log(`CHECK SEED OK: 9 productos, ${escenarios.length} escenarios (incluye el par 14/15 de /decision), cuotas USD idénticas al Excel, admin presente`)
}

main().finally(() => prisma.$disconnect())
