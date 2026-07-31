# Plan 5: Vista Decisión + cuota por máquina + sensibilidad + payback — Spec & Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development. Steps con checkboxes.

**Goal:** Página `/decision` para el directorio (decidir inversión USD 200K): 7 escenarios curados en dos grupos (sin/con inversión), payback con demanda comparable, sensibilidad del gas en vivo client-side, salvedades; cuota por máquina en el detalle.

**Diseño aprobado por Matías (2026-07-31):** recomendar instalar Hita 2 condicionado a demanda de bandejas; mostrar cobertura completa de alternativas. Rama `feature/vista-decision` = aislamiento pedido ("subcarpeta duplicada"); master intacto hasta auditoría final.

**Hallazgos de la auditoría matemática que esta vista debe reflejar (verificados):** blended = ponderado ✓; AMO +0,7/+2,6 USD/h sin cambiar ranking; subsidio cruzado maple Esc8 ≈ 125K USD/año (cuota-hora PPK2 60,20 vs blended 56,71); ranking robusto a factores de gas (Esc13 gana en ×1,5–×2,5 / ×2–×3); maples breakeven precio 0,111 / STX 0,00111; a costo gas+EE marginal el maple deja +0,015.

## Global Constraints

- Motor existente intacto; lo nuevo va en `lib/engine/decision.ts` (puro, testeado). Mutaciones con `requireAdmin`. Sin preview_start; dev por PowerShell detached. NEXT_TELEMETRY_DISABLED=1; `.next` stale → borrar. Commits `feat:`/`test:`/`fix:`.
- Descomposición del gas (de MODELO, valores exactos): `GGF_SIN_GAS_H = 30488060.861761283/2275.964915050467` (≈13.396,55 $/h), `GAS_BASE_H = 10704074.902435001/2275.964915050467` (≈4.702,92 $/h). Factores base: PRM2 ×2, PPK2 ×2,5. Sanity obligatorio: recomponer con (2, 2,5) debe reproducir las 4 tasas ggfGas del seed con error < 0,5 $/h.
- Escenarios seed nuevos (orden 14 y 15, demanda budget 2027: 43→400000, 32→300000, 50→200000, 55→200000, 58→200000, 60→50000, LAT→50000, FEDEX→75000):
  - **14 "Realista 2027 — PPK2 por demanda"**: PPK2 activa PRM2 porDemanda, PPK1 inactiva, toda la demanda a PPK2, rellenoMaples false, estructura 1/1/0.
  - **15 "Realista 2027 — PPK1 por demanda (sin inversión)"**: PPK1 activa PRM1 porDemanda, PPK2 inactiva, misma demanda a PPK1, rellenoMaples false, estructura 1/1/0.
- Vista Decisión: grupos SIN inversión = órdenes [1, 4, 15] / CON inversión = [8, 11, 13, 14]. Payback SOLO entre pares de demanda comparable (14 vs 15): `(margen14 − margen15) / 200000` años → meses; si incremental ≤ 0 mostrar "sin repago con esta demanda" (honesto — la condición de Matías). Cuotas siempre; margen solo si el escenario tiene demanda.
- Sensibilidad: client component que importa el motor (TS puro) y recalcula las cuotas de los 7 en el navegador con sliders f_PRM2 ∈ [1; 3] paso 0,25 (default 2) y f_PPK2 ∈ [1,5; 3,5] paso 0,25 (default 2,5), usando `assumptionsConFactoresGas`.

---

### Task 1: Motor de decisión + seed 14/15

**Files:**
- Create: `lib/engine/decision.ts`; Test: `lib/engine/__tests__/decision.test.ts`
- Modify: `lib/engine/index.ts` (`export * from './decision'`)
- Create: `scripts/seed-decision.ts`; Modify: `package.json` (script `seed:decision`)

**Interfaces (Produces):**
```ts
export const GGF_SIN_GAS_H: number
export const GAS_BASE_H: number
export function assumptionsConFactoresGas(a: Assumptions, fPrm2: number, fPpk2: number): Assumptions
// reconstruye ggfGas[m][prm] = GGF_SIN_GAS_H + GAS_BASE_H * (m==='PPK2'? fPpk2:1) * (prm==='PRM2'? fPrm2:1); resto de a intacto
export function cuotaPorMaquina(r: CuotaResult, maquinas: ScenarioConfig['maquinas'], a: Assumptions): Partial<Record<Maquina, number>>
// para cada máquina con hhpp>0: (a.mod + a.ggfGas[m][prm] + a.ee[m]) + r.costoFijo / r.hhppTotal   (ARS/h)
export function paybackMeses(margenConUSD: number, margenSinUSD: number, inversionUSD?: number): number | null
// inversion default 200000; incremental = con − sin; ≤0 → null; si no → inversion/incremental*12
```

- [ ] **Step 1: Test que falla** — `lib/engine/__tests__/decision.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import { assumptionsConFactoresGas, cuotaPorMaquina, paybackMeses, GGF_SIN_GAS_H, GAS_BASE_H } from '../decision'
import { calcularCuota } from '../cuota'
import { SEED_ASSUMPTIONS as A } from '../seed'

describe('descomposición del gas', () => {
  it('recompone las 4 tasas del seed con (2, 2.5)', () => {
    const r = assumptionsConFactoresGas(A, 2, 2.5)
    expect(Math.abs(r.ggfGas.PPK1.PRM1 - A.ggfGas.PPK1.PRM1)).toBeLessThan(0.5)
    expect(Math.abs(r.ggfGas.PPK1.PRM2 - A.ggfGas.PPK1.PRM2)).toBeLessThan(0.5)
    expect(Math.abs(r.ggfGas.PPK2.PRM1 - A.ggfGas.PPK2.PRM1)).toBeLessThan(0.5)
    expect(Math.abs(r.ggfGas.PPK2.PRM2 - A.ggfGas.PPK2.PRM2)).toBeLessThan(0.5)
    expect(GGF_SIN_GAS_H + GAS_BASE_H).toBeCloseTo(A.ggfGas.PPK1.PRM1, 0)
  })
  it('no muta el original y respeta el resto', () => {
    const r = assumptionsConFactoresGas(A, 3, 3)
    expect(A.ggfGas.PPK1.PRM2).toBeCloseTo(22801.850030047823, 6)
    expect(r.mod).toBe(A.mod); expect(r.tc).toBe(A.tc)
  })
})

describe('cuotaPorMaquina', () => {
  it('Esc8: PPK1 ≈ 48,55 y PPK2 ≈ 60,20 USD/h; blended queda entre ambas', () => {
    const maquinas = {
      PPK1: { activa: true, prm: 'PRM2' as const, modo: 'turnosFijos' as const, turnos: 2 },
      PPK2: { activa: true, prm: 'PRM2' as const, modo: 'turnosFijos' as const, turnos: 3.5 },
    }
    const r = calcularCuota({ PPK1: { turnos: 2, prm: 'PRM2' }, PPK2: { turnos: 3.5, prm: 'PRM2' } }, { moi: 1, fco: 1, amo: 0 }, A)
    const pm = cuotaPorMaquina(r, maquinas, A)
    expect(Math.abs(pm.PPK1! / A.tc - 48.55)).toBeLessThanOrEqual(0.02)
    expect(Math.abs(pm.PPK2! / A.tc - 60.20)).toBeLessThanOrEqual(0.02)
    expect(r.cuotaARS).toBeGreaterThan(pm.PPK1!); expect(r.cuotaARS).toBeLessThan(pm.PPK2!)
  })
})

describe('paybackMeses', () => {
  it('incremental positivo, nulo y default 200K', () => {
    expect(paybackMeses(500000, 300000)).toBeCloseTo(12, 5)         // 200K/200K*12
    expect(paybackMeses(300000, 300000)).toBeNull()
    expect(paybackMeses(200000, 300000)).toBeNull()
    expect(paybackMeses(700000, 300000, 400000)).toBeCloseTo(12, 5)
  })
})
```

- [ ] **Step 2: Implementar** `lib/engine/decision.ts`:
```ts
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
```
`lib/engine/index.ts`: agregar `export * from './decision'`.

- [ ] **Step 3: PASS** `npm run test` (52 + 5 nuevos = 57).

- [ ] **Step 4: Seed 14/15** — `scripts/seed-decision.ts` (mismo patrón que prisma/seed.ts: `import 'dotenv/config'`, upsert-por-orden con findFirst; assumptionSetId = set activo):
```ts
import 'dotenv/config'
import { prisma } from '../lib/db/prisma'
import type { ScenarioConfig } from '../lib/engine'

const DEMANDA = [
  ['43', 400000], ['32', 300000], ['50', 200000], ['55', 200000], ['58', 200000],
  ['60', 50000], ['LAT', 50000], ['FEDEX', 75000],
] as const

function cfgRealista(maquina: 'PPK1' | 'PPK2', prm: 'PRM1' | 'PRM2'): ScenarioConfig {
  return {
    maquinas: {
      PPK1: { activa: maquina === 'PPK1', prm: maquina === 'PPK1' ? prm : 'PRM1', modo: 'porDemanda' },
      PPK2: { activa: maquina === 'PPK2', prm: maquina === 'PPK2' ? prm : 'PRM1', modo: 'porDemanda' },
    },
    estructura: { moi: 1, fco: 1, amo: 0 },
    demanda: DEMANDA.map(([productoId, cantidadAnual]) => ({ productoId, cantidadAnual, maquina })),
    rellenoMaples: false,
  }
}

const NUEVOS: [number, string, string, ScenarioConfig][] = [
  [14, 'Realista 2027 — PPK2 por demanda', 'Budget comercial 2027 íntegro en PPK2 (PRM2), turnos derivados de la demanda, sin relleno de maples.', cfgRealista('PPK2', 'PRM2')],
  [15, 'Realista 2027 — PPK1 sin inversión', 'El mismo budget 2027 producido solo con PPK1 (PRM1), turnos por demanda, sin maples. Par de comparación del 14.', cfgRealista('PPK1', 'PRM1')],
]

async function main() {
  const set = await prisma.assumptionSet.findFirst({ where: { activo: true } })
  if (!set) throw new Error('Sin supuestos activos')
  for (const [orden, nombre, descripcion, config] of NUEVOS) {
    const existente = await prisma.scenario.findFirst({ where: { orden } })
    if (existente) {
      await prisma.scenario.update({ where: { id: existente.id }, data: { nombre, descripcion, config: JSON.parse(JSON.stringify(config)) } })
    } else {
      await prisma.scenario.create({ data: { orden, nombre, descripcion, config: JSON.parse(JSON.stringify(config)), assumptionSetId: set.id } })
    }
  }
  console.log('Seed decisión OK (órdenes 14 y 15)')
}
main().finally(() => prisma.$disconnect())
```
`package.json`: `"seed:decision": "tsx scripts/seed-decision.ts"`. Correr `npm run seed:decision` (2 veces, idempotente) y `npm run check:data`... **OJO**: check-data espera exactamente 13 escenarios → **actualizar `scripts/check-data.ts`**: cambiar `!== 13` por `< 13` y el mensaje acorde (es check de mínimos del seed).

- [ ] **Step 5: Commit** `feat(engine): motor de decisión (gas descompuesto, cuota por máquina, payback) + seed realistas 14/15`

---

### Task 2: Vista /decision + sensibilidad client + detalle por máquina

**Files:**
- Create: `app/(app)/decision/page.tsx`, `components/SensibilidadGas.tsx`
- Modify: `components/Nav.tsx` (link "Decisión" primero), `app/(app)/escenarios/[id]/page.tsx` y `components/ResultadoPanel.tsx` (cuota por máquina cuando 2 activas)
- Modify: `lib/data/escenarios.ts` — agregar a `EscenarioDetalle` el campo `assumptions: Assumptions` (lo necesita la sensibilidad; ya viaja `tc`, reemplazarlo por el objeto entero manteniendo `tc` por compat)

**Comportamiento:**
- `page.tsx` (server): lee los escenarios por orden [1,4,8,11,13,14,15] vía `getEscenariosList()` + `getEscenarioDetalle` de 14/15 (para margen). Grupos: "Hoy — sin inversión" [1,4,15] y "Con Hita 2 instalada — USD 200K" [8,11,13,14]. Por escenario: cuota USD grande, turnos, HHPP, y para 14/15 margen anual USD. Bloque payback: `paybackMeses(margen14, margen15)` → "X meses" o "Sin repago con la demanda actual — la inversión exige demanda incremental de bandejas". Bloque salvedades (texto fijo con los números de la auditoría: AMO +0,7/+2,6; maple breakeven 0,111 USD o STX 0,00111; subsidio cruzado ~125K USD/año en Esc8; nota marginal gas+EE +0,015/maple). `?presentacion=1` = tipografía grande + botón salir (patrón del comparador).
- `SensibilidadGas.tsx` (client): recibe `{ escenarios: { nombre, config }[], assumptions }`; dos sliders (f_PRM2 default 2, rango 1–3; f_PPK2 default 2,5, rango 1,5–3,5; paso 0,25); recalcula en el navegador `calcularCuota` de cada config con `assumptionsConFactoresGas(assumptions, f2, f25)` (para escenarios porDemanda: derivar turnos primero con `calcularEscenario` completo — usar directamente `calcularEscenario(cfg, aMod, productos)`; pasar también `productos`). Muestra tabla nombre→cuota USD que se actualiza al mover, con la fila de mejor cuota resaltada; leyenda "el ranking no cambia en todo el rango — verificado".
- Detalle: si el resultado tiene 2 máquinas con horas, mostrar bajo las cards: "Cuota por máquina: PPK1 X USD/h · PPK2 Y USD/h (la blendeada Z reparte los fijos por hora total)" usando `cuotaPorMaquina`.

- [ ] Steps: implementar → `npm run test` (57/57) → `tsc` → `lint 0/0` → build OK → verificación en vivo por el REVISOR (cookie firmada): /decision muestra 7 escenarios, payback coherente con margen de 14 y 15, sliders mueven cuotas sin round-trip de red (verificar en Network que no hay fetch al mover), detalle Esc8 muestra 48,55/60,20. Commit `feat(ui): vista decisión con payback, sensibilidad de gas client-side y cuota por máquina`. Push rama.

---

## Cierre (después de las 2 tareas)

Review final de rama + `superpowers-verification-before-completion` (correr TODO: test, tsc, lint, build, check:seed, check:data, seed:decision idempotente) + presentar a Matías para decidir merge.
