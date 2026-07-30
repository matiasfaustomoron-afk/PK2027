import 'dotenv/config'
import { prisma } from '../lib/db/prisma'

async function main() {
  const tablas = await prisma.$queryRaw<{ table_name: string }[]>`
    SELECT table_name FROM information_schema.tables
    WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
    ORDER BY table_name`
  const nombres = tablas.map(t => t.table_name)
  const esperadas = ['AssumptionSet', 'Product', 'Scenario', 'User']
  const faltan = esperadas.filter(e => !nombres.includes(e))
  if (faltan.length) throw new Error(`Faltan tablas: ${faltan.join(', ')}`)
  console.log('DB OK:', nombres.join(', '))
}

main().finally(() => prisma.$disconnect())
