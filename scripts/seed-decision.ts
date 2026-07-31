import 'dotenv/config'
import { prisma } from '../lib/db/prisma'
import type { ScenarioConfig } from '../lib/engine'

const DEMANDA = [
  ['43', 400000], ['32', 300000], ['50', 200000], ['55', 200000], ['58', 200000],
  ['60', 50000], ['LAT', 50000], ['FEDEX', 75000],
] as const

function cfgRealista(maquina: 'PPK1' | 'PPK2', prm: 'PRM1' | 'PRM2'): ScenarioConfig {
  return {
    maquinas: {
      PPK1: { activa: maquina === 'PPK1', prm: maquina === 'PPK1' ? prm : 'PRM1', modo: 'porDemanda' },
      PPK2: { activa: maquina === 'PPK2', prm: maquina === 'PPK2' ? prm : 'PRM1', modo: 'porDemanda' },
    },
    estructura: { moi: 1, fco: 1, amo: 0 },
    demanda: DEMANDA.map(([productoId, cantidadAnual]) => ({ productoId, cantidadAnual, maquina })),
    rellenoMaples: false,
  }
}

const NUEVOS: [number, string, string, ScenarioConfig][] = [
  [14, 'Realista 2027 — PPK2 por demanda', 'Budget comercial 2027 íntegro en PPK2 (PRM2), turnos derivados de la demanda, sin relleno de maples.', cfgRealista('PPK2', 'PRM2')],
  [15, 'Realista 2027 — PPK1 sin inversión', 'El mismo budget 2027 producido solo con PPK1 (PRM1), turnos por demanda, sin maples. Par de comparación del 14.', cfgRealista('PPK1', 'PRM1')],
]

async function main() {
  const set = await prisma.assumptionSet.findFirst({ where: { activo: true } })
  if (!set) throw new Error('Sin supuestos activos')
  for (const [orden, nombre, descripcion, config] of NUEVOS) {
    const existente = await prisma.scenario.findFirst({ where: { orden } })
    if (existente) {
      await prisma.scenario.update({ where: { id: existente.id }, data: { nombre, descripcion, config: JSON.parse(JSON.stringify(config)) } })
    } else {
      await prisma.scenario.create({ data: { orden, nombre, descripcion, config: JSON.parse(JSON.stringify(config)), assumptionSetId: set.id } })
    }
  }
  console.log('Seed decisión OK (órdenes 14 y 15)')
}
main().finally(() => prisma.$disconnect())
