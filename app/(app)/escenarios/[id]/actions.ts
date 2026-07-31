'use server'

import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/db/prisma'
import { requireAdmin } from '@/lib/auth/server'
import { scenarioConfigFromJson } from '@/lib/db/mappers'
import { getContexto } from '@/lib/data/escenarios'
import { validarConfig } from '@/lib/data/validarConfig'

export interface EstadoGuardar { error?: string; ok?: boolean }

export async function guardarEscenario(id: string, _prev: EstadoGuardar | undefined, formData: FormData): Promise<EstadoGuardar> {
  try {
    await requireAdmin()
    const nombre = String(formData.get('nombre') ?? '').trim()
    const descripcion = String(formData.get('descripcion') ?? '').trim()
    if (!nombre) return { error: 'El nombre no puede estar vacío' }
    const config = scenarioConfigFromJson(JSON.parse(String(formData.get('config') ?? '{}')))
    const { productos } = await getContexto()
    const errores = validarConfig(config, productos)
    if (errores.length) return { error: errores.join(' · ') }
    await prisma.scenario.update({ where: { id }, data: { nombre, descripcion, config: JSON.parse(JSON.stringify(config)) } })
    revalidatePath(`/escenarios/${id}`)
    revalidatePath('/escenarios')
    return { ok: true }
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Error inesperado' }
  }
}
