'use server'

import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/db/prisma'
import { requireAdmin } from '@/lib/auth/server'
import { assumptionsFromJson } from '@/lib/db/mappers'

export interface EstadoSupuestos { error?: string; ok?: boolean }

export async function guardarSupuestos(_prev: EstadoSupuestos | undefined, formData: FormData): Promise<EstadoSupuestos> {
  try {
    await requireAdmin()
    const nombre = String(formData.get('nombre') ?? '').trim() || `Editado ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`
    const data = assumptionsFromJson(JSON.parse(String(formData.get('data') ?? '{}')))
    await prisma.$transaction([
      prisma.assumptionSet.updateMany({ where: { activo: true }, data: { activo: false } }),
      prisma.assumptionSet.create({ data: { nombre, data: JSON.parse(JSON.stringify(data)), activo: true } }),
    ])
    revalidatePath('/supuestos'); revalidatePath('/escenarios')
    return { ok: true }
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Error inesperado' }
  }
}

export async function activarVersion(id: string): Promise<void> {
  await requireAdmin()
  await prisma.$transaction([
    prisma.assumptionSet.updateMany({ where: { activo: true }, data: { activo: false } }),
    prisma.assumptionSet.update({ where: { id }, data: { activo: true } }),
  ])
  revalidatePath('/supuestos'); revalidatePath('/escenarios')
}
