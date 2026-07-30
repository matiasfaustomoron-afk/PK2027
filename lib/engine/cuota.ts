import type { Assumptions, Maquina, Prm } from './types'
export interface TurnosPorMaquina { PPK1?: { turnos: number; prm: Prm }; PPK2?: { turnos: number; prm: Prm } }
export interface CuotaResult {
  hhpp: Record<Maquina, number>; hhppTotal: number
  costoVariable: number; costoFijo: number
  cuotaARS: number; cuotaUSD: number
}
export function calcularCuota(
  t: TurnosPorMaquina,
  estructura: { moi: number; fco: number; amo: number },
  a: Assumptions,
): CuotaResult {
  const hhpp: Record<Maquina, number> = { PPK1: 0, PPK2: 0 }
  let costoVariable = 0
  for (const m of ['PPK1', 'PPK2'] as Maquina[]) {
    const cfg = t[m]
    if (!cfg || cfg.turnos <= 0) continue
    hhpp[m] = cfg.turnos * a.hc[m] * a.hsMes * a.rendimiento
    costoVariable += hhpp[m] * (a.mod + a.ggfGas[m][cfg.prm] + a.ee[m])
  }
  const hhppTotal = hhpp.PPK1 + hhpp.PPK2
  if (hhppTotal === 0) throw new Error('HHPP=0')
  const costoFijo = a.moiMes * estructura.moi + a.fcoMes * estructura.fco + a.amoMes * estructura.amo
  const cuotaARS = (costoVariable + costoFijo) / hhppTotal
  return { hhpp, hhppTotal, costoVariable, costoFijo, cuotaARS, cuotaUSD: cuotaARS / a.tc }
}
