import 'server-only'
import { prisma } from '@/lib/db/prisma'
import { assumptionsFromJson } from '@/lib/db/mappers'
import type { Assumptions } from '@/lib/engine'

export interface SupuestoVersion { id: string; nombre: string; activo: boolean; createdAt: string; data: Assumptions | null }

export async function getVersiones(): Promise<SupuestoVersion[]> {
  const rows = await prisma.assumptionSet.findMany({ orderBy: { createdAt: 'desc' } })
  return rows.map(r => {
    let data: Assumptions | null = null
    try { data = assumptionsFromJson(r.data) } catch { data = null }
    return { id: r.id, nombre: r.nombre, activo: r.activo, createdAt: r.createdAt.toISOString(), data }
  })
}
