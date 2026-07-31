import type { Maquina, ScenarioConfig } from '@/lib/engine'

export interface CatalogoProducto { id: string; stx: Partial<Record<Maquina, number>> }

export function validarConfig(cfg: ScenarioConfig, productos: CatalogoProducto[]): string[] {
  const errores: string[] = []
  const porId = new Map(productos.map(p => [p.id, p]))
  for (const m of ['PPK1', 'PPK2'] as Maquina[]) {
    const mc = cfg.maquinas[m]
    if (mc.activa && mc.modo === 'turnosFijos' && (typeof mc.turnos !== 'number' || !Number.isFinite(mc.turnos) || mc.turnos < 0)) {
      errores.push(`${m}: turnos requeridos (número ≥ 0)`)
    }
  }
  if (cfg.estructura.moi < 0 || cfg.estructura.fco < 0 || cfg.estructura.amo < 0) {
    errores.push('Estructura: los % no pueden ser negativos')
  }
  cfg.demanda.forEach((l, i) => {
    const n = `Línea ${i + 1}`
    const p = porId.get(l.productoId)
    if (!p) { errores.push(`${n}: producto ${l.productoId} inexistente`); return }
    if (!cfg.maquinas[l.maquina].activa) errores.push(`${n}: ${l.maquina} está inactiva`)
    if (p.stx[l.maquina] == null) errores.push(`${n}: ${l.productoId} sin STX en ${l.maquina}`)
    if (!(l.cantidadAnual > 0)) errores.push(`${n}: cantidad inválida`)
  })
  return errores
}
