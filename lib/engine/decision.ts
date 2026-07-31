import type { Assumptions, Maquina, ScenarioConfig } from './types'
import type { CuotaResult } from './cuota'

export const GGF_SIN_GAS_H = 30488060.861761283 / 2275.964915050467
export const GAS_BASE_H = 10704074.902435001 / 2275.964915050467

export function assumptionsConFactoresGas(a: Assumptions, fPrm2: number, fPpk2: number): Assumptions {
  const tasa = (m: Maquina, prm: 'PRM1' | 'PRM2') =>
    GGF_SIN_GAS_H + GAS_BASE_H * (m === 'PPK2' ? fPpk2 : 1) * (prm === 'PRM2' ? fPrm2 : 1)
  return {
    ...a,
    ggfGas: {
      PPK1: { PRM1: tasa('PPK1', 'PRM1'), PRM2: tasa('PPK1', 'PRM2') },
      PPK2: { PRM1: tasa('PPK2', 'PRM1'), PRM2: tasa('PPK2', 'PRM2') },
    },
  }
}

export function cuotaPorMaquina(r: CuotaResult, maquinas: ScenarioConfig['maquinas'], a: Assumptions): Partial<Record<Maquina, number>> {
  const out: Partial<Record<Maquina, number>> = {}
  for (const m of ['PPK1', 'PPK2'] as Maquina[]) {
    if (r.hhpp[m] <= 0) continue
    out[m] = a.mod + a.ggfGas[m][maquinas[m].prm] + a.ee[m] + r.costoFijo / r.hhppTotal
  }
  return out
}

export function paybackMeses(margenConUSD: number, margenSinUSD: number, inversionUSD = 200000): number | null {
  const incremental = margenConUSD - margenSinUSD
  if (incremental <= 0) return null
  return (inversionUSD / incremental) * 12
}
