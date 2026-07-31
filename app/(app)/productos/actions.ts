'use server'

import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/db/prisma'
import { requireAdmin } from '@/lib/auth/server'

export interface EstadoProducto { error?: string; ok?: boolean }

function num(fd: FormData, k: string): number | null {
  const raw = String(fd.get(k) ?? '').trim()
  if (raw === '') return null
  const v = Number(raw)
  if (!Number.isFinite(v)) throw new Error(`${k} inválido`)
  return v
}

export async function guardarProducto(_prev: EstadoProducto | undefined, formData: FormData): Promise<EstadoProducto> {
  try {
    await requireAdmin()
    const id = String(formData.get('id') ?? '').trim()
    const nombre = String(formData.get('nombre') ?? '').trim()
    if (!id || !nombre) return { error: 'id y nombre son obligatorios' }
    const stxPPK1 = num(formData, 'stxPPK1'); const stxPPK2 = num(formData, 'stxPPK2')
    const precioARS = num(formData, 'precioARS') ?? -1; const fleteUSD = num(formData, 'fleteUSD') ?? -1
    const esMaple = formData.get('esMaple') === 'on'
    if (precioARS < 0 || fleteUSD < 0) return { error: 'precio y flete deben ser ≥ 0' }
    if (stxPPK1 == null && stxPPK2 == null) return { error: 'cargá al menos un STX' }
    if ((stxPPK1 != null && stxPPK1 <= 0) || (stxPPK2 != null && stxPPK2 <= 0)) return { error: 'STX debe ser > 0' }
    if (esMaple) {
      const otro = await prisma.product.findFirst({ where: { esMaple: true, NOT: { id } } })
      if (otro) return { error: `Ya existe un producto maple: ${otro.id}` }
    }
    await prisma.product.upsert({
      where: { id },
      update: { nombre, stxPPK1, stxPPK2, precioARS, fleteUSD, esMaple },
      create: { id, nombre, stxPPK1, stxPPK2, precioARS, fleteUSD, esMaple },
    })
    revalidatePath('/productos'); revalidatePath('/escenarios')
    return { ok: true }
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Error inesperado' }
  }
}

export async function borrarProducto(id: string): Promise<EstadoProducto> {
  try {
    await requireAdmin()
    const escenarios = await prisma.scenario.findMany({ select: { nombre: true, config: true } })
    const usuarios = escenarios.filter(e => {
      const demanda = (e.config as { demanda?: { productoId?: string }[] })?.demanda ?? []
      return demanda.some(l => l.productoId === id)
    })
    if (usuarios.length) return { error: `Usado en: ${usuarios.map(u => u.nombre).join(', ')}` }
    await prisma.product.delete({ where: { id } })
    revalidatePath('/productos'); revalidatePath('/escenarios')
    return { ok: true }
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Error inesperado' }
  }
}
