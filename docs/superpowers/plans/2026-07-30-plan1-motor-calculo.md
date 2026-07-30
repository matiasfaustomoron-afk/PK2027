# Plan 1: Motor de cálculo PULPAK — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Librería TypeScript pura `lib/engine` que calcula cuota industrial, turnos, relleno de maples y márgenes, validada contra los 13 escenarios del Excel.

**Architecture:** Proyecto Next.js (App Router, TS) creado como scaffold; el motor vive en `lib/engine/` sin IO ni dependencias de React/DB, testeado con Vitest. Planes 2–4 (DB/auth/seed, UI, deploy) se escriben al completar este.

**Tech Stack:** Next.js 15 + TypeScript, Vitest. (Prisma/Auth.js/shadcn llegan en Plan 2–3.)

**Spec:** `docs/superpowers/specs/2026-07-30-pulpak-escenarios-app-design.md` — los números de §4 y §5 son ley.

## Global Constraints

- UI en español rioplatense; código y tests en inglés técnico con nombres de dominio en español (`cuota`, `turnos`).
- Motor puro: `lib/engine/**` no importa nada de Next/React/Prisma.
- Redondeo de turnos: hacia arriba a pasos de 0,5. AMO default 0%.
- Tolerancia de tests numéricos: ±1 $ en cuota ARS, ±0,01 en USD.
- Commits frecuentes, mensajes `feat:`/`test:`/`chore:`.

---

### Task 1: Scaffold del proyecto + Vitest

**Files:**
- Create: proyecto Next.js en la raíz del repo (`package.json`, `tsconfig.json`, `app/`)
- Create: `vitest.config.ts`
- Test: `lib/engine/__tests__/smoke.test.ts`

**Interfaces:**
- Produces: repo compilable con `npm run test` (Vitest) y `npm run dev`.

- [ ] **Step 1: Scaffold Next.js dentro del repo existente**

```bash
cd /c/Users/Usuario/pulpak-escenarios
npx create-next-app@latest . --ts --app --tailwind --eslint --no-src-dir --import-alias "@/*" --use-npm --yes
npm install -D vitest
```

(El repo ya tiene `docs/` y `.git`; create-next-app respeta contenido no conflictivo. Si pregunta por carpeta no vacía, aceptar continuar.)

- [ ] **Step 2: Configurar Vitest**

`vitest.config.ts`:
```ts
import { defineConfig } from 'vitest/config'
export default defineConfig({ test: { include: ['lib/**/__tests__/**/*.test.ts'] } })
```

Agregar a `package.json` scripts: `"test": "vitest run", "test:watch": "vitest"`.

- [ ] **Step 3: Smoke test que falla**

`lib/engine/__tests__/smoke.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
describe('smoke', () => { it('runs', () => { expect(1 + 1).toBe(2) }) })
```

Run: `npm run test` → Expected: PASS (1 test). Si Vitest no está configurado, falla antes — arreglar config.

- [ ] **Step 4: Commit**

```bash
git add -A && git commit -m "chore: scaffold next.js + vitest"
```

---

### Task 2: Tipos y parámetros seed

**Files:**
- Create: `lib/engine/types.ts`
- Create: `lib/engine/seed.ts`
- Test: `lib/engine/__tests__/seed.test.ts`

**Interfaces:**
- Produces:
```ts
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
export const SEED_ASSUMPTIONS: Assumptions
export const SEED_PRODUCTOS: Producto[]   // ids: '43','32','50','55','58','60','LAT','FEDEX','MAPLE'
```

- [ ] **Step 1: Test que falla — seed exacto**

`lib/engine/__tests__/seed.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import { SEED_ASSUMPTIONS as A, SEED_PRODUCTOS } from '../seed'
describe('seed', () => {
  it('tasas exactas del Excel', () => {
    expect(A.mod).toBeCloseTo(22168.85376610361, 6)
    expect(A.ggfGas.PPK1.PRM1).toBeCloseTo(18098.756923624587, 6)
    expect(A.ggfGas.PPK1.PRM2).toBeCloseTo(22801.850030047823, 6)
    expect(A.ggfGas.PPK2.PRM1).toBeCloseTo(25153.396583259444, 6)
    expect(A.ggfGas.PPK2.PRM2).toBeCloseTo(36911.12934931754, 6)
    expect(A.ee.PPK1).toBeCloseTo(8497.775570957403, 6)
    expect(A.ee.PPK2).toBeCloseTo(10622.219463696754, 6)
    expect(A.moiMes).toBeCloseTo(49982672.537320584, 3)
    expect(A.fcoMes).toBeCloseTo(40623860.56962259, 3)
    expect(A.amoMes).toBeCloseTo(5565419.871403611, 3)
    expect(A.tc).toBe(1500); expect(A.hc.PPK1).toBe(5); expect(A.hc.PPK2).toBe(6)
    expect(A.hsMes).toBe(165); expect(A.rendimiento).toBe(0.86)
  })
  it('productos: STX y precios', () => {
    const p = Object.fromEntries(SEED_PRODUCTOS.map(x => [x.id, x]))
    expect(p['43'].stx).toEqual({ PPK1: 0.0126, PPK2: 0.01008 })
    expect(p['32'].stx).toEqual({ PPK1: 0.0063, PPK2: 0.00504 })
    expect(p['MAPLE'].stx).toEqual({ PPK1: 0.00252, PPK2: 0.0015 })
    expect(p['MAPLE'].esMaple).toBe(true)
    expect(p['58'].precioARS).toBeCloseTo(6577.553768114981, 6)
    expect(p['FEDEX'].fleteUSD).toBe(0.24)
  })
})
```

Run: `npm run test` → Expected: FAIL "Cannot find module '../seed'".

- [ ] **Step 2: Implementar `types.ts` (interfaces del bloque Produces) y `seed.ts`**

`lib/engine/seed.ts` (valores de spec §4, verbatim):
```ts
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
```

- [ ] **Step 3: Run** `npm run test` → Expected: PASS.

- [ ] **Step 4: Commit** `git add -A && git commit -m "feat(engine): tipos y parámetros seed del Excel verificado"`

---

### Task 3: Cuota con turnos fijos — validación 13 escenarios

**Files:**
- Create: `lib/engine/cuota.ts`
- Test: `lib/engine/__tests__/cuota.test.ts`

**Interfaces:**
- Consumes: `Assumptions`, `Maquina`, `Prm` de `./types`; `SEED_ASSUMPTIONS` de `./seed`.
- Produces:
```ts
export interface TurnosPorMaquina { PPK1?: { turnos: number; prm: Prm }; PPK2?: { turnos: number; prm: Prm } }
export interface CuotaResult {
  hhpp: Record<Maquina, number>; hhppTotal: number
  costoVariable: number; costoFijo: number
  cuotaARS: number; cuotaUSD: number
}
export function calcularCuota(t: TurnosPorMaquina, estructura: { moi: number; fco: number; amo: number }, a: Assumptions): CuotaResult
// hhpp(m) = turnos * a.hc[m] * a.hsMes * a.rendimiento
// variable(m) = hhpp * (a.mod + a.ggfGas[m][prm] + a.ee[m]); fijo = moiMes*moi + fcoMes*fco + amoMes*amo
// cuotaARS = (Σvariable + fijo) / hhppTotal ; cuotaUSD = cuotaARS / a.tc ; hhppTotal 0 → cuotaARS = NaN prohibido: lanzar Error('HHPP=0')
```

- [ ] **Step 1: Test que falla — los 13 escenarios**

`lib/engine/__tests__/cuota.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import { calcularCuota } from '../cuota'
import { SEED_ASSUMPTIONS as A } from '../seed'
// [esc, turnosPPK1, prmPPK1, turnosPPK2, prmPPK2, %moi, %fco, cuotaARS, cuotaUSD]
const CASOS: [number, number, 'PRM1'|'PRM2', number, 'PRM1'|'PRM2', number, number, number, number][] = [
  [1, 2, 'PRM1', 0, 'PRM1', 1, 1, 112618, 75.08],
  [2, 2, 'PRM1', 0, 'PRM1', 0.8, 0.8, 99847, 66.56],
  [3, 1, 'PRM1', 0, 'PRM1', 0.5, 0.5, 112618, 75.08],
  [4, 3, 'PRM1', 0, 'PRM1', 1, 1, 91334, 60.89],
  [5, 0, 'PRM1', 3, 'PRM1', 1, 1, 93418, 62.28],
  [6, 0, 'PRM1', 2, 'PRM1', 0.8, 0.8, 100513, 67.01],
  [7, 3, 'PRM2', 0, 'PRM2', 1, 1, 96037, 64.02],
  [8, 2, 'PRM2', 3.5, 'PRM2', 1, 1, 85063, 56.71],
  [9, 1, 'PRM2', 3, 'PRM2', 1, 1, 93935, 62.62],
  [10, 0, 'PRM2', 3.5, 'PRM2', 1, 1, 100108, 66.74],
  [11, 0, 'PRM2', 3.5, 'PRM2', 0.8, 0.8, 94027, 62.68],
  [12, 0, 'PRM2', 3.5, 'PRM2', 0.6, 0.6, 87946, 58.63],
  [13, 3, 'PRM2', 3.5, 'PRM2', 1, 1, 80675, 53.78],
]
describe('calcularCuota: 13 escenarios del Excel (HC PPK1=5)', () => {
  it.each(CASOS)('escenario %i', (_n, t1, p1, t2, p2, moi, fco, ars, usd) => {
    const r = calcularCuota(
      { ...(t1 > 0 ? { PPK1: { turnos: t1, prm: p1 } } : {}), ...(t2 > 0 ? { PPK2: { turnos: t2, prm: p2 } } : {}) },
      { moi, fco, amo: 0 }, A)
    expect(r.cuotaARS).toBeCloseTo(ars, -1)   // ±1 aprox (toBeCloseTo con precision -1 tolera ±5; ajustar assert manual si hace falta: Math.abs(r.cuotaARS - ars) <= 1)
    expect(Math.abs(r.cuotaARS - ars)).toBeLessThanOrEqual(1)
    expect(Math.abs(r.cuotaUSD - usd)).toBeLessThanOrEqual(0.01)
  })
  it('HHPP=0 lanza error', () => {
    expect(() => calcularCuota({}, { moi: 1, fco: 1, amo: 0 }, A)).toThrow('HHPP=0')
  })
})
```

Run: `npm run test` → Expected: FAIL "Cannot find module '../cuota'".

- [ ] **Step 2: Implementar `lib/engine/cuota.ts`**

```ts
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
```

- [ ] **Step 3: Run** `npm run test` → Expected: PASS (13 casos + error). Si algún caso desvía >1 $, revisar HC/turnos del caso contra spec §5 antes de tocar la fórmula.

- [ ] **Step 4: Commit** `git add -A && git commit -m "feat(engine): calcularCuota validada contra los 13 escenarios"`

---

### Task 4: Turnos por demanda + relleno de maples

**Files:**
- Create: `lib/engine/demanda.ts`
- Test: `lib/engine/__tests__/demanda.test.ts`

**Interfaces:**
- Consumes: tipos de `./types`; `SEED_ASSUMPTIONS`, `SEED_PRODUCTOS` de `./seed`.
- Produces:
```ts
export function redondearTurnos(turnosExactos: number): number  // hacia arriba a pasos de 0.5; 0 → 0
export interface OcupacionMaquina {
  horasDemanda: number; turnosExactos: number; turnos: number
  horasCapacidad: number; horasGap: number
  maplesRelleno: { unidadesMes: number; horas: number } | null
}
export function calcularOcupacion(
  demanda: LineaDemanda[], maquina: Maquina, productos: Producto[], a: Assumptions,
  rellenoMaples: boolean,
): OcupacionMaquina
// horasDemanda = Σ (cantidadAnual/12) * stx[maquina] de líneas asignadas a la máquina
// línea con producto sin stx en esa máquina → Error(`producto ${id} sin STX en ${maquina}`)
// turnosExactos = horasDemanda / (hc*hsMes*rendimiento); turnos = redondearTurnos(...)
// horasGap = turnos*hc*hsMes*rendimiento - horasDemanda
// maplesRelleno (si rellenoMaples y gap>0): usa el producto esMaple, unidadesMes = horas/stxMaple[maquina]
```

- [ ] **Step 1: Test que falla**

`lib/engine/__tests__/demanda.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import { redondearTurnos, calcularOcupacion } from '../demanda'
import { SEED_ASSUMPTIONS as A, SEED_PRODUCTOS as P } from '../seed'
describe('redondearTurnos', () => {
  it.each([[1.3, 1.5], [1.5, 1.5], [1.51, 2], [3.2, 3.5], [0.1, 0.5], [0, 0], [2.0, 2.0]])(
    '%f → %f', (x, esp) => expect(redondearTurnos(x)).toBe(esp))
})
describe('calcularOcupacion PPK1', () => {
  // 43: 400.000/año en PPK1 → 400000/12*0.0126 = 420 hs/mes; cap 1 turno = 5*165*0.86 = 709.5
  const demanda = [{ productoId: '43', cantidadAnual: 400000, maquina: 'PPK1' as const }]
  it('redondea a 0.5 y llena gap con maples', () => {
    const o = calcularOcupacion(demanda, 'PPK1', P, A, true)
    expect(o.horasDemanda).toBeCloseTo(420, 6)
    expect(o.turnosExactos).toBeCloseTo(420 / 709.5, 6)   // ≈0.592
    expect(o.turnos).toBe(1)                              // 0.592 → 1.0 (paso 0.5: 0.592→1? NO: 0.592→1.0 es paso 0.5*2; ceil(0.592/0.5)*0.5 = 1.0) ✔
    expect(o.horasCapacidad).toBeCloseTo(709.5, 6)
    expect(o.horasGap).toBeCloseTo(289.5, 6)
    expect(o.maplesRelleno!.unidadesMes).toBeCloseTo(289.5 / 0.00252, 3)
  })
  it('sin relleno: gap queda pero maples null', () => {
    const o = calcularOcupacion(demanda, 'PPK1', P, A, false)
    expect(o.maplesRelleno).toBeNull(); expect(o.horasGap).toBeCloseTo(289.5, 6)
  })
  it('producto sin STX en la máquina lanza error', () => {
    const p2 = P.map(x => x.id === '43' ? { ...x, stx: { PPK2: 0.01008 } } : x)
    expect(() => calcularOcupacion(demanda, 'PPK1', p2, A, true)).toThrow('sin STX en PPK1')
  })
})
```

Run: `npm run test` → Expected: FAIL "Cannot find module '../demanda'".

- [ ] **Step 2: Implementar `lib/engine/demanda.ts`**

```ts
import type { Assumptions, LineaDemanda, Maquina, Producto } from './types'
export function redondearTurnos(turnosExactos: number): number {
  if (turnosExactos <= 0) return 0
  return Math.ceil(turnosExactos / 0.5 - 1e-9) * 0.5   // epsilon: 1.5 exacto no sube a 2
}
export interface OcupacionMaquina {
  horasDemanda: number; turnosExactos: number; turnos: number
  horasCapacidad: number; horasGap: number
  maplesRelleno: { unidadesMes: number; horas: number } | null
}
export function calcularOcupacion(
  demanda: LineaDemanda[], maquina: Maquina, productos: Producto[], a: Assumptions,
  rellenoMaples: boolean,
): OcupacionMaquina {
  const porId = new Map(productos.map(p => [p.id, p]))
  let horasDemanda = 0
  for (const l of demanda.filter(d => d.maquina === maquina)) {
    const p = porId.get(l.productoId)
    if (!p) throw new Error(`producto ${l.productoId} inexistente`)
    const stx = p.stx[maquina]
    if (stx == null) throw new Error(`producto ${l.productoId} sin STX en ${maquina}`)
    horasDemanda += (l.cantidadAnual / 12) * stx
  }
  const capTurno = a.hc[maquina] * a.hsMes * a.rendimiento
  const turnosExactos = horasDemanda / capTurno
  const turnos = redondearTurnos(turnosExactos)
  const horasCapacidad = turnos * capTurno
  const horasGap = horasCapacidad - horasDemanda
  let maplesRelleno: OcupacionMaquina['maplesRelleno'] = null
  if (rellenoMaples && horasGap > 1e-9) {
    const maple = productos.find(p => p.esMaple)
    const stxMaple = maple?.stx[maquina]
    if (maple && stxMaple != null) maplesRelleno = { horas: horasGap, unidadesMes: horasGap / stxMaple }
  }
  return { horasDemanda, turnosExactos, turnos, horasCapacidad, horasGap, maplesRelleno }
}
```

- [ ] **Step 3: Run** `npm run test` → Expected: PASS.

- [ ] **Step 4: Commit** `git add -A && git commit -m "feat(engine): ocupación por demanda, redondeo 0.5 y relleno de maples"`

---

### Task 5: Escenario completo — cuota + márgenes

**Files:**
- Create: `lib/engine/escenario.ts`
- Create: `lib/engine/index.ts`
- Test: `lib/engine/__tests__/escenario.test.ts`

**Interfaces:**
- Consumes: `calcularCuota`/`TurnosPorMaquina`/`CuotaResult` de `./cuota`; `calcularOcupacion`/`OcupacionMaquina` de `./demanda`; tipos y seeds.
- Produces:
```ts
export interface MargenLinea {
  productoId: string; nombre: string; maquina: Maquina; cantidadAnual: number
  horasMes: number; ctUSD: number; precioUSD: number; fleteUSD: number
  margenUnitUSD: number; margenAnualUSD: number; esRelleno: boolean
}
export interface ResultadoEscenario {
  cuota: CuotaResult
  ocupacion: Partial<Record<Maquina, OcupacionMaquina>>
  lineas: MargenLinea[]
  margenTotalAnualUSD: number
  alertas: string[]          // p.ej. 'Maples con margen negativo', 'PPK1: demanda asignada a máquina inactiva'
}
export function calcularEscenario(cfg: ScenarioConfig, a: Assumptions, productos: Producto[]): ResultadoEscenario
// modo turnosFijos: usa cfg.maquinas[m].turnos (relleno = capacidad - demanda de ese modo también)
// modo porDemanda: turnos de calcularOcupacion. Máquina inactiva con demanda → alerta y línea excluida.
// ctUSD = stx * cuotaUSD; precioUSD = precioARS / a.tc; margenUnit = precioUSD - ctUSD - fleteUSD
// líneas de relleno: producto esMaple, cantidadAnual = unidadesMes*12, esRelleno = true
```

- [ ] **Step 1: Test que falla**

`lib/engine/__tests__/escenario.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import { calcularEscenario } from '../escenario'
import { SEED_ASSUMPTIONS as A, SEED_PRODUCTOS as P } from '../seed'
import type { ScenarioConfig } from '../types'
const base: ScenarioConfig = {
  maquinas: {
    PPK1: { activa: true, prm: 'PRM1', modo: 'porDemanda' },
    PPK2: { activa: false, prm: 'PRM1', modo: 'porDemanda' },
  },
  estructura: { moi: 1, fco: 1, amo: 0 },
  demanda: [{ productoId: '43', cantidadAnual: 400000, maquina: 'PPK1' }],
  rellenoMaples: true,
}
describe('calcularEscenario', () => {
  it('demanda 0.59 turnos → 1 turno PPK1, cuota coherente y relleno maples', () => {
    const r = calcularEscenario(base, A, P)
    expect(r.ocupacion.PPK1!.turnos).toBe(1)
    // cuota a 1 turno PPK1/PRM1, estructura 100/100/0:
    // hhpp = 709.5; var = 709.5*(22168.85+18098.76+8497.78)=34.59M; fijo=90.61M; cuota=176,510 ≈
    expect(Math.abs(r.cuota.cuotaARS - (709.5 * (A.mod + A.ggfGas.PPK1.PRM1 + A.ee.PPK1) + A.moiMes + A.fcoMes) / 709.5)).toBeLessThanOrEqual(0.01)
    const relleno = r.lineas.find(l => l.esRelleno)!
    expect(relleno.productoId).toBe('MAPLE')
    expect(relleno.horasMes).toBeCloseTo(289.5, 3)
    expect(r.alertas).toContain('Maples con margen negativo')  // a esta cuota el maple pierde plata
  })
  it('margen por línea: precioUSD - ct - flete', () => {
    const r = calcularEscenario(base, A, P)
    const l43 = r.lineas.find(l => l.productoId === '43')!
    const cuotaUSD = r.cuota.cuotaUSD
    expect(l43.ctUSD).toBeCloseTo(0.0126 * cuotaUSD, 6)
    expect(l43.precioUSD).toBeCloseTo(2396.3218598102035 / 1500, 6)
    expect(l43.margenAnualUSD).toBeCloseTo((l43.precioUSD - l43.ctUSD - 0.04) * 400000, 3)
    expect(r.margenTotalAnualUSD).toBeCloseTo(r.lineas.reduce((s, l) => s + l.margenAnualUSD, 0), 3)
  })
  it('demanda en máquina inactiva → alerta y línea excluida (el resto sigue calculando)', () => {
    const cfg = { ...base, demanda: [
      { productoId: '43', cantidadAnual: 400000, maquina: 'PPK1' as const },
      { productoId: '32', cantidadAnual: 100000, maquina: 'PPK2' as const },
    ] }
    const r = calcularEscenario(cfg, A, P)
    expect(r.alertas.some(x => x.includes('inactiva'))).toBe(true)
    expect(r.lineas.some(l => l.productoId === '32')).toBe(false)
    expect(r.ocupacion.PPK1!.turnos).toBe(1)
  })
  it('turnosFijos replica escenario 1 del Excel', () => {
    const cfg: ScenarioConfig = {
      maquinas: {
        PPK1: { activa: true, prm: 'PRM1', modo: 'turnosFijos', turnos: 2 },
        PPK2: { activa: false, prm: 'PRM1', modo: 'turnosFijos', turnos: 0 },
      },
      estructura: { moi: 1, fco: 1, amo: 0 }, demanda: [], rellenoMaples: true,
    }
    const r = calcularEscenario(cfg, A, P)
    expect(Math.abs(r.cuota.cuotaUSD - 75.08)).toBeLessThanOrEqual(0.01)
  })
})
```

Run: `npm run test` → Expected: FAIL "Cannot find module '../escenario'".

- [ ] **Step 2: Implementar `lib/engine/escenario.ts`**

```ts
import type { Assumptions, LineaDemanda, Maquina, Producto, ScenarioConfig } from './types'
import { calcularCuota, type CuotaResult, type TurnosPorMaquina } from './cuota'
import { calcularOcupacion, redondearTurnos, type OcupacionMaquina } from './demanda'

export interface MargenLinea {
  productoId: string; nombre: string; maquina: Maquina; cantidadAnual: number
  horasMes: number; ctUSD: number; precioUSD: number; fleteUSD: number
  margenUnitUSD: number; margenAnualUSD: number; esRelleno: boolean
}
export interface ResultadoEscenario {
  cuota: CuotaResult
  ocupacion: Partial<Record<Maquina, OcupacionMaquina>>
  lineas: MargenLinea[]
  margenTotalAnualUSD: number
  alertas: string[]
}

const MAQUINAS: Maquina[] = ['PPK1', 'PPK2']

export function calcularEscenario(cfg: ScenarioConfig, a: Assumptions, productos: Producto[]): ResultadoEscenario {
  const alertas: string[] = []
  const demandaValida: LineaDemanda[] = []
  for (const l of cfg.demanda) {
    if (!cfg.maquinas[l.maquina].activa) {
      alertas.push(`${l.productoId}: demanda asignada a máquina inactiva (${l.maquina})`)
      continue
    }
    demandaValida.push(l)
  }
  const ocupacion: Partial<Record<Maquina, OcupacionMaquina>> = {}
  const turnosPorMaquina: TurnosPorMaquina = {}
  for (const m of MAQUINAS) {
    const mc = cfg.maquinas[m]
    if (!mc.activa) continue
    const o = calcularOcupacion(demandaValida, m, productos, a, cfg.rellenoMaples)
    if (mc.modo === 'turnosFijos') {
      const turnos = mc.turnos ?? 0
      const cap = turnos * a.hc[m] * a.hsMes * a.rendimiento
      const gap = cap - o.horasDemanda
      if (gap < -1e-9) alertas.push(`${m}: demanda (${o.horasDemanda.toFixed(0)} hs) excede capacidad de ${turnos} turnos (${cap.toFixed(0)} hs)`)
      const maple = productos.find(p => p.esMaple)
      const stxMaple = maple?.stx[m]
      ocupacion[m] = {
        ...o, turnos, horasCapacidad: cap, horasGap: Math.max(gap, 0),
        maplesRelleno: cfg.rellenoMaples && gap > 1e-9 && maple && stxMaple != null
          ? { horas: gap, unidadesMes: gap / stxMaple } : null,
      }
    } else {
      ocupacion[m] = o
    }
    const turnos = ocupacion[m]!.turnos
    if (turnos > 0) turnosPorMaquina[m] = { turnos, prm: mc.prm }
  }
  const cuota = calcularCuota(turnosPorMaquina, cfg.estructura, a)
  const porId = new Map(productos.map(p => [p.id, p]))
  const lineas: MargenLinea[] = []
  for (const l of demandaValida) {
    const p = porId.get(l.productoId)!
    const stx = p.stx[l.maquina]!
    const ctUSD = stx * cuota.cuotaUSD
    const precioUSD = p.precioARS / a.tc
    const margenUnitUSD = precioUSD - ctUSD - p.fleteUSD
    lineas.push({
      productoId: p.id, nombre: p.nombre, maquina: l.maquina, cantidadAnual: l.cantidadAnual,
      horasMes: (l.cantidadAnual / 12) * stx, ctUSD, precioUSD, fleteUSD: p.fleteUSD,
      margenUnitUSD, margenAnualUSD: margenUnitUSD * l.cantidadAnual, esRelleno: false,
    })
  }
  const maple = productos.find(p => p.esMaple)
  for (const m of MAQUINAS) {
    const rel = ocupacion[m]?.maplesRelleno
    if (!rel || !maple) continue
    const stx = maple.stx[m]!
    const ctUSD = stx * cuota.cuotaUSD
    const precioUSD = maple.precioARS / a.tc
    const margenUnitUSD = precioUSD - ctUSD - maple.fleteUSD
    lineas.push({
      productoId: maple.id, nombre: `${maple.nombre} (relleno ${m})`, maquina: m,
      cantidadAnual: rel.unidadesMes * 12, horasMes: rel.horas, ctUSD, precioUSD,
      fleteUSD: maple.fleteUSD, margenUnitUSD, margenAnualUSD: margenUnitUSD * rel.unidadesMes * 12,
      esRelleno: true,
    })
  }
  if (lineas.some(l => l.esRelleno && l.margenAnualUSD < 0)) alertas.push('Maples con margen negativo')
  return {
    cuota, ocupacion, lineas,
    margenTotalAnualUSD: lineas.reduce((s, l) => s + l.margenAnualUSD, 0),
    alertas,
  }
}
```

`lib/engine/index.ts`:
```ts
export * from './types'
export * from './seed'
export * from './cuota'
export * from './demanda'
export * from './escenario'
```

- [ ] **Step 3: Run** `npm run test` → Expected: PASS (todos los suites).

- [ ] **Step 4: Commit** `git add -A && git commit -m "feat(engine): calcularEscenario completo con márgenes y alertas"`

---

## Al terminar

Motor completo y validado. Siguiente: **Plan 2 — DB (Prisma+Neon), Auth.js y seed de los 13 escenarios** (se escribe con la writing-plans skill al cerrar este plan).
