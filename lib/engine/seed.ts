import type { Assumptions, Producto } from './types'
export const SEED_ASSUMPTIONS: Assumptions = {
  mod: 22168.85376610361,
  ggfGas: {
    PPK1: { PRM1: 18098.756923624587, PRM2: 22801.850030047823 },
    PPK2: { PRM1: 25153.396583259444, PRM2: 36911.12934931754 },
  },
  ee: { PPK1: 8497.775570957403, PPK2: 10622.219463696754 },
  moiMes: 49982672.537320584, fcoMes: 40623860.56962259, amoMes: 5565419.871403611,
  tc: 1500, hc: { PPK1: 5, PPK2: 6 }, hsMes: 165, rendimiento: 0.86,
}
export const SEED_PRODUCTOS: Producto[] = [
  { id: '43', nombre: '43 (2C)', stx: { PPK1: 0.0126, PPK2: 0.01008 }, precioARS: 2396.3218598102035, fleteUSD: 0.04 },
  { id: '32', nombre: '32 (1C)', stx: { PPK1: 0.0063, PPK2: 0.00504 }, precioARS: 1460.799575875476, fleteUSD: 0.04 },
  { id: '50', nombre: '50', stx: { PPK1: 0.0126, PPK2: 0.01008 }, precioARS: 2997.4505992690647, fleteUSD: 0.04 },
  { id: '55', nombre: '55', stx: { PPK1: 0.0126, PPK2: 0.01008 }, precioARS: 2749.5098784, fleteUSD: 0.04 },
  { id: '58', nombre: '58', stx: { PPK1: 0.0126, PPK2: 0.01008 }, precioARS: 6577.553768114981, fleteUSD: 0.04 },
  { id: '60', nombre: '60', stx: { PPK1: 0.0126, PPK2: 0.01008 }, precioARS: 2918, fleteUSD: 0.04 },
  { id: 'LAT', nombre: 'LAT', stx: { PPK1: 0.0063, PPK2: 0.00504 }, precioARS: 1131, fleteUSD: 0.04 },
  { id: 'FEDEX', nombre: 'FEDEX', stx: { PPK1: 0.0063, PPK2: 0.00504 }, precioARS: 1610.2018115164801, fleteUSD: 0.24 },
  { id: 'MAPLE', nombre: 'Maple', stx: { PPK1: 0.00252, PPK2: 0.0015 }, precioARS: 139.15, fleteUSD: 0.03, esMaple: true },
]
