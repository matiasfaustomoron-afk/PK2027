import 'dotenv/config'
import bcrypt from 'bcryptjs'
import { prisma } from '../lib/db/prisma'
import { SEED_ASSUMPTIONS, SEED_PRODUCTOS } from '../lib/engine'
import type { Prm, ScenarioConfig } from '../lib/engine'

// [nombre, descripcion, turnosPPK1, prm, turnosPPK2, %moi/fco]  (pestañas 1-13 del Excel)
const ESCENARIOS: [string, string, number, Prm, number, number][] = [
  ['Esc 1 - Actual', 'Actual. 2 dotaciones. Estructura pesada.', 2, 'PRM1', 0, 1],
  ['Esc 2 - Reducido', 'Reducido. 2 dotaciones. Estructura al 80%.', 2, 'PRM1', 0, 0.8],
  ['Esc 3 - Mínimo', 'Mínimo. 1 dotación. Estructura al 50%.', 1, 'PRM1', 0, 0.5],
  ['Esc 4 - Ampliado', 'Ampliado con los mismos recursos: 3 dotaciones.', 3, 'PRM1', 0, 1],
  ['Esc 5 - Gas a PPK2', 'Usando todo el gas para PPK2. 3 dotaciones. Estructura actual.', 0, 'PRM1', 3, 1],
  ['Esc 6 - Gas a PPK2 80%', 'Usando todo el gas para PPK2. 2 dotaciones. Estructura al 80%.', 0, 'PRM1', 2, 0.8],
  ['Esc 7 - Ampliado c/inversión', 'Ampliado con los mismos recursos: 3 dotaciones.', 3, 'PRM2', 0, 1],
  ['Esc 8 - Ambas máquinas', 'Ampliado: 3,5 dotaciones PPK2, 2 dotaciones PPK1. Misma estructura.', 2, 'PRM2', 3.5, 1],
  ['Esc 9 - PPK2 3 + PPK1 1', 'PPK2 3 dotaciones. PPK1 1 dotación. Misma estructura.', 1, 'PRM2', 3, 1],
  ['Esc 10 - Solo PPK2 full', 'Solo PPK2 a full: 3,5 dotaciones. Misma estructura.', 0, 'PRM2', 3.5, 1],
  ['Esc 11 - Solo PPK2 80%', 'Solo PPK2 a full: 3,5 dotaciones. Estructura al 80%.', 0, 'PRM2', 3.5, 0.8],
  ['Esc 12 - MAPLE 60%', 'MAPLE. Solo PPK2 a full: 3,5 dotaciones. Estructura al 60%.', 0, 'PRM2', 3.5, 0.6],
  ['Esc 13 - MÁXIMA', 'MÁXIMA. PPK2 a full, PPK1 a full. Misma estructura.', 3, 'PRM2', 3.5, 1],
]

function configLegacy(t1: number, prm: Prm, t2: number, pct: number): ScenarioConfig {
  return {
    maquinas: {
      PPK1: { activa: t1 > 0, prm, modo: 'turnosFijos', turnos: t1 },
      PPK2: { activa: t2 > 0, prm, modo: 'turnosFijos', turnos: t2 },
    },
    estructura: { moi: pct, fco: pct, amo: 0 },
    demanda: [],
    rellenoMaples: false,
  }
}

async function main() {
  const adminEmail = process.env.ADMIN_EMAIL
  const adminPassword = process.env.ADMIN_PASSWORD
  if (!adminEmail || !adminPassword) throw new Error('Faltan ADMIN_EMAIL / ADMIN_PASSWORD en .env')

  const nombreSet = 'Excel 2026-07 verificado'
  let set = await prisma.assumptionSet.findFirst({ where: { nombre: nombreSet } })
  if (!set) {
    set = await prisma.assumptionSet.create({
      data: { nombre: nombreSet, data: JSON.parse(JSON.stringify(SEED_ASSUMPTIONS)), activo: true },
    })
  }

  for (const p of SEED_PRODUCTOS) {
    await prisma.product.upsert({
      where: { id: p.id },
      update: {},
      create: {
        id: p.id, nombre: p.nombre,
        stxPPK1: p.stx.PPK1 ?? null, stxPPK2: p.stx.PPK2 ?? null,
        precioARS: p.precioARS, fleteUSD: p.fleteUSD, esMaple: p.esMaple ?? false,
      },
    })
  }

  for (let i = 0; i < ESCENARIOS.length; i++) {
    const [nombre, descripcion, t1, prm, t2, pct] = ESCENARIOS[i]
    const existente = await prisma.scenario.findFirst({ where: { orden: i + 1 } })
    if (!existente) {
      await prisma.scenario.create({
        data: {
          nombre, descripcion, orden: i + 1,
          config: JSON.parse(JSON.stringify(configLegacy(t1, prm, t2, pct))),
          assumptionSetId: set.id,
        },
      })
    }
  }

  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: { email: adminEmail, passwordHash: await bcrypt.hash(adminPassword, 10), role: 'ADMIN' },
  })

  console.log('Seed OK')
}

main().finally(() => prisma.$disconnect())
