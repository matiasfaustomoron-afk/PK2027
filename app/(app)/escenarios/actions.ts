'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/db/prisma'
import { requireAdmin } from '@/lib/auth/server'
import { getContexto } from '@/lib/data/escenarios'

async function ordenSiguiente(): Promise<number> {
  const max = await prisma.scenario.aggregate({ _max: { orden: true } })
  return (max._max.orden ?? 0) + 1
}

export async function crearEscenario(): Promise<void> {
  await requireAdmin()
  const { assumptionSetId } = await getContexto()
  const nuevo = await prisma.scenario.create({
    data: {
      nombre: 'Nuevo escenario', descripcion: '', orden: await ordenSiguiente(),
      assumptionSetId,
      config: {
        maquinas: {
          PPK1: { activa: true, prm: 'PRM1', modo: 'turnosFijos', turnos: 2 },
          PPK2: { activa: false, prm: 'PRM1', modo: 'turnosFijos', turnos: 0 },
        },
        estructura: { moi: 1, fco: 1, amo: 0 },
        demanda: [], rellenoMaples: false,
      },
    },
  })
  redirect(`/escenarios/${nuevo.id}`)
}

export async function duplicarEscenario(id: string): Promise<void> {
  await requireAdmin()
  const orig = await prisma.scenario.findUnique({ where: { id } })
  if (!orig) throw new Error('Escenario inexistente')
  const copia = await prisma.scenario.create({
    data: {
      nombre: `${orig.nombre} (copia)`, descripcion: orig.descripcion,
      orden: await ordenSiguiente(), assumptionSetId: orig.assumptionSetId,
      config: orig.config as object,
    },
  })
  redirect(`/escenarios/${copia.id}`)
}

export async function borrarEscenario(id: string): Promise<void> {
  await requireAdmin()
  await prisma.scenario.delete({ where: { id } })
  revalidatePath('/escenarios')
}
