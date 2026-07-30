export type Maquina = 'PPK1' | 'PPK2'
export type Prm = 'PRM1' | 'PRM2'
export interface Assumptions {
  mod: number
  ggfGas: Record<Maquina, Record<Prm, number>>
  ee: Record<Maquina, number>
  moiMes: number; fcoMes: number; amoMes: number
  tc: number
  hc: Record<Maquina, number>
  hsMes: number; rendimiento: number
}
export interface Producto {
  id: string; nombre: string
  stx: Partial<Record<Maquina, number>>
  precioARS: number; fleteUSD: number; esMaple?: boolean
}
export interface MaquinaConfig {
  activa: boolean; prm: Prm
  modo: 'turnosFijos' | 'porDemanda'
  turnos?: number            // requerido si turnosFijos
}
export interface LineaDemanda { productoId: string; cantidadAnual: number; maquina: Maquina }
export interface ScenarioConfig {
  maquinas: Record<Maquina, MaquinaConfig>
  estructura: { moi: number; fco: number; amo: number }   // fracciones 0-1
  demanda: LineaDemanda[]
  rellenoMaples: boolean
}
