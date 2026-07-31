# Plan 3: UI núcleo — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pantallas núcleo: lista de Escenarios con resultados en vivo, Detalle editable con recálculo, Comparador con modo presentación, layout con navegación y logout.

**Architecture:** Server Components leen DB vía una capa `lib/data/` que junta AssumptionSet activo + productos + escenarios, los mapea (mappers Plan 2) y corre el motor (`calcularEscenario`) por request. Mutaciones vía Server Actions con guard de rol ADMIN y validación de demanda (los DEFERs del Plan 2). Formularios como Client Components mínimos. Estilo: Tailwind puro (sin shadcn — Next 16 canary + Tailwind 4; menor riesgo de deps), tema oscuro sobrio, gráficos como barras CSS (sin Recharts por la misma razón — cumple "gráficos" de la spec §6 con menos riesgo).

**Tech Stack:** Next.js 16 canary (App Router, Server Actions), Tailwind 4, Prisma 7, motor lib/engine, Vitest para lógica pura.

**Spec:** `docs/superpowers/specs/2026-07-30-pulpak-escenarios-app-design.md` §6 pantallas 2-4 (+ layout). Supuestos/Productos/import = Plan 4.

## Global Constraints

- Motor (`lib/engine/**`) y mappers NO se modifican.
- Toda mutación: Server Action que primero verifica sesión ADMIN (VIEWER = solo lectura; los botones de edición no se renderizean para VIEWER y la action igualmente re-verifica).
- Validación al GUARDAR escenario (DEFERs Plan 2): si `modo='turnosFijos'` → `turnos` numérico ≥ 0 requerido; `estructura.moi/fco/amo` ≥ 0; cada línea de demanda: `productoId` existe en DB y el producto tiene STX en la máquina elegida; si máquina inactiva tiene demanda → rechazar con mensaje. Errores devueltos como `{ error: string }`, nunca throw sin catch.
- `calcularEscenario` puede tirar (`HHPP=0`, `sin STX`): toda llamada desde UI va envuelta y muestra el mensaje como aviso, nunca crashea la página (spec §7).
- Textos de UI en español rioplatense. Números: cuota USD con 2 decimales, ARS y márgenes con separador de miles sin decimales, horas con 0 decimales, porcentajes 0-1 mostrados como %.
- Commits `feat:`/`fix:`/`test:`; no `--no-verify`.

---

### Task 1: Capa de datos + sesión de servidor

**Files:**
- Create: `lib/auth/server.ts`
- Create: `lib/data/escenarios.ts`
- Create: `scripts/check-data.ts`
- Modify: `package.json` (script `check:data`)

**Interfaces:**
- Consumes: `prisma`, mappers, motor, `verificarSesion`/`SESSION_COOKIE`.
- Produces:
```ts
// lib/auth/server.ts
export function getSession(): Promise<SessionPayload | null>          // lee cookie con next/headers + verificarSesion(env AUTH_SECRET)
export function requireAdmin(): Promise<SessionPayload>               // sin sesión o rol != ADMIN → throw Error('No autorizado')
// lib/data/escenarios.ts
export interface EscenarioListItem {
  id: string; nombre: string; descripcion: string; orden: number
  cuotaUSD: number | null; cuotaARS: number | null
  turnosPPK1: number; turnosPPK2: number
  hhppTotal: number | null; margenTotalAnualUSD: number | null
  alertas: string[]; error: string | null                             // error del motor (HHPP=0 etc.) en vez de throw
}
export interface EscenarioDetalle extends EscenarioListItem {
  config: ScenarioConfig
  resultado: ResultadoEscenario | null                                // null si error
  productos: Producto[]                                               // catálogo para el editor
  tc: number
}
export function getEscenariosList(): Promise<EscenarioListItem[]>     // orden asc
export function getEscenarioDetalle(id: string): Promise<EscenarioDetalle | null>
export function getContexto(): Promise<{ assumptions: Assumptions; productos: Producto[]; assumptionSetId: string }>  // set activo; sin set activo → Error('Sin supuestos activos')
```

- [ ] **Step 1: Implementar `lib/auth/server.ts`**

```ts
import { cookies } from 'next/headers'
import { verificarSesion, SESSION_COOKIE, type SessionPayload } from './session'

export async function getSession(): Promise<SessionPayload | null> {
  const jar = await cookies()
  const token = jar.get(SESSION_COOKIE)?.value
  if (!token) return null
  return verificarSesion(token, process.env.AUTH_SECRET!)
}

export async function requireAdmin(): Promise<SessionPayload> {
  const s = await getSession()
  if (!s || s.role !== 'ADMIN') throw new Error('No autorizado')
  return s
}
```

- [ ] **Step 2: Implementar `lib/data/escenarios.ts`**

```ts
import { prisma } from '@/lib/db/prisma'
import { assumptionsFromJson, productRowToEngine, scenarioConfigFromJson } from '@/lib/db/mappers'
import { calcularEscenario, type Assumptions, type Producto, type ResultadoEscenario, type ScenarioConfig } from '@/lib/engine'

export interface EscenarioListItem {
  id: string; nombre: string; descripcion: string; orden: number
  cuotaUSD: number | null; cuotaARS: number | null
  turnosPPK1: number; turnosPPK2: number
  hhppTotal: number | null; margenTotalAnualUSD: number | null
  alertas: string[]; error: string | null
}

export interface EscenarioDetalle extends EscenarioListItem {
  config: ScenarioConfig
  resultado: ResultadoEscenario | null
  productos: Producto[]
  tc: number
}

export async function getContexto(): Promise<{ assumptions: Assumptions; productos: Producto[]; assumptionSetId: string }> {
  const set = await prisma.assumptionSet.findFirst({ where: { activo: true }, orderBy: { createdAt: 'desc' } })
  if (!set) throw new Error('Sin supuestos activos')
  const rows = await prisma.product.findMany({ orderBy: { id: 'asc' } })
  return { assumptions: assumptionsFromJson(set.data), productos: rows.map(productRowToEngine), assumptionSetId: set.id }
}

function calcularSeguro(config: ScenarioConfig, a: Assumptions, productos: Producto[]):
  { resultado: ResultadoEscenario | null; error: string | null } {
  try {
    return { resultado: calcularEscenario(config, a, productos), error: null }
  } catch (e) {
    return { resultado: null, error: e instanceof Error ? e.message : String(e) }
  }
}

function aItem(row: { id: string; nombre: string; descripcion: string; orden: number; config: unknown },
  a: Assumptions, productos: Producto[]): EscenarioListItem & { config: ScenarioConfig | null; resultado: ResultadoEscenario | null } {
  let config: ScenarioConfig | null = null
  let resultado: ResultadoEscenario | null = null
  let error: string | null = null
  try {
    config = scenarioConfigFromJson(row.config)
    const r = calcularSeguro(config, a, productos)
    resultado = r.resultado; error = r.error
  } catch (e) {
    error = e instanceof Error ? e.message : String(e)
  }
  return {
    id: row.id, nombre: row.nombre, descripcion: row.descripcion, orden: row.orden,
    cuotaUSD: resultado?.cuota.cuotaUSD ?? null, cuotaARS: resultado?.cuota.cuotaARS ?? null,
    turnosPPK1: config?.maquinas.PPK1.activa ? resultado?.ocupacion.PPK1?.turnos ?? config.maquinas.PPK1.turnos ?? 0 : 0,
    turnosPPK2: config?.maquinas.PPK2.activa ? resultado?.ocupacion.PPK2?.turnos ?? config.maquinas.PPK2.turnos ?? 0 : 0,
    hhppTotal: resultado?.cuota.hhppTotal ?? null,
    margenTotalAnualUSD: resultado ? resultado.margenTotalAnualUSD : null,
    alertas: resultado?.alertas ?? [], error,
    config, resultado,
  }
}

export async function getEscenariosList(): Promise<EscenarioListItem[]> {
  const { assumptions, productos } = await getContexto()
  const rows = await prisma.scenario.findMany({ orderBy: { orden: 'asc' } })
  return rows.map(r => {
    const { config: _c, resultado: _r, ...item } = aItem(r, assumptions, productos)
    return item
  })
}

export async function getEscenarioDetalle(id: string): Promise<EscenarioDetalle | null> {
  const { assumptions, productos } = await getContexto()
  const row = await prisma.scenario.findUnique({ where: { id } })
  if (!row) return null
  const item = aItem(row, assumptions, productos)
  if (!item.config) return null
  return { ...item, config: item.config, resultado: item.resultado, productos, tc: assumptions.tc }
}
```

- [ ] **Step 3: Check contra DB real**

`scripts/check-data.ts`:
```ts
import 'dotenv/config'
import { prisma } from '../lib/db/prisma'
import { getEscenariosList, getEscenarioDetalle } from '../lib/data/escenarios'

async function main() {
  const list = await getEscenariosList()
  if (list.length !== 13) throw new Error(`lista: ${list.length} != 13`)
  const conError = list.filter(e => e.error)
  if (conError.length) throw new Error(`escenarios con error: ${conError.map(e => e.nombre).join(', ')}`)
  const esc1 = list.find(e => e.orden === 1)!
  if (Math.abs((esc1.cuotaUSD ?? 0) - 75.08) > 0.01) throw new Error(`Esc1 cuota ${esc1.cuotaUSD}`)
  const det = await getEscenarioDetalle(esc1.id)
  if (!det || !det.resultado || det.productos.length !== 9) throw new Error('detalle incompleto')
  console.log('CHECK DATA OK: 13 escenarios calculados, Esc1 =', esc1.cuotaUSD?.toFixed(2), 'USD/h')
}

main().finally(() => prisma.$disconnect())
```

`package.json` scripts: `"check:data": "tsx scripts/check-data.ts"`.

Run: `npm run check:data` → Expected: `CHECK DATA OK: 13 escenarios calculados, Esc1 = 75.08 USD/h`.

- [ ] **Step 4: Suite + commit**

Run: `npm run test` → 42/42. `npx tsc --noEmit` limpio.

```bash
git add -A && git commit -m "feat(data): capa de datos con cálculo seguro + sesión de servidor"
```

---

### Task 2: Layout, navegación y home

**Files:**
- Create: `app/(app)/layout.tsx`
- Create: `app/(app)/page.tsx`
- Modify: `app/layout.tsx` (metadata + fondo)
- Delete: `app/page.tsx` (la home del scaffold)
- Create: `components/Nav.tsx`

**Interfaces:**
- Consumes: `getSession` (Task 1), `logout` action (Plan 2).
- Produces: route group `(app)` — todo lo protegido vive adentro; home `/` redirige a `/escenarios`. Nav con links Escenarios / Comparador (Supuestos y Productos aparecen deshabilitados con "Plan 4"), email del usuario, badge de rol y botón Salir.

- [ ] **Step 1: Root layout**

`app/layout.tsx` — reemplazar el del scaffold:
```tsx
import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'PULPAK Escenarios',
  description: 'Simulador de cuota industrial y márgenes PPK1/PPK2',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body className="min-h-screen bg-zinc-950 text-zinc-100 antialiased">{children}</body>
    </html>
  )
}
```

- [ ] **Step 2: Nav + layout del grupo**

`components/Nav.tsx`:
```tsx
import Link from 'next/link'
import { logout } from '@/lib/auth/actions'
import type { SessionPayload } from '@/lib/auth/session'

export default function Nav({ session }: { session: SessionPayload }) {
  return (
    <header className="border-b border-zinc-800 bg-zinc-900/60">
      <div className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3">
        <span className="font-semibold tracking-wide text-amber-400">PULPAK</span>
        <nav className="flex gap-4 text-sm">
          <Link href="/escenarios" className="hover:text-amber-300">Escenarios</Link>
          <Link href="/comparador" className="hover:text-amber-300">Comparador</Link>
          <span className="cursor-not-allowed text-zinc-600" title="Llega en el Plan 4">Supuestos</span>
          <span className="cursor-not-allowed text-zinc-600" title="Llega en el Plan 4">Productos</span>
        </nav>
        <div className="ml-auto flex items-center gap-3 text-xs text-zinc-400">
          <span>{session.email}</span>
          <span className="rounded bg-zinc-800 px-2 py-0.5">{session.role === 'ADMIN' ? 'Admin' : 'Lectura'}</span>
          <form action={logout}><button className="rounded border border-zinc-700 px-2 py-1 hover:bg-zinc-800">Salir</button></form>
        </div>
      </div>
    </header>
  )
}
```

`app/(app)/layout.tsx`:
```tsx
import { redirect } from 'next/navigation'
import Nav from '@/components/Nav'
import { getSession } from '@/lib/auth/server'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession()
  if (!session) redirect('/login')
  return (
    <>
      <Nav session={session} />
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </>
  )
}
```

`app/(app)/page.tsx`:
```tsx
import { redirect } from 'next/navigation'

export default function Home() {
  redirect('/escenarios')
}
```

Borrar `app/page.tsx` del scaffold (conflicto de ruta con `(app)/page.tsx`).

- [ ] **Step 3: Verificar**

Run: `npm run build` → OK sin conflictos de rutas. `npm run dev` en background + curl: `/` sin cookie → redirect a `/login`; matar server.

- [ ] **Step 4: Commit** `git add -A && git commit -m "feat(ui): layout protegido con nav y logout"`

---

### Task 3: Lista de Escenarios + crear/duplicar/borrar

**Files:**
- Create: `app/(app)/escenarios/page.tsx`
- Create: `app/(app)/escenarios/actions.ts`
- Create: `components/BotonesEscenario.tsx`

**Interfaces:**
- Consumes: `getEscenariosList`, `getContexto`, `requireAdmin`, `prisma`.
- Produces server actions:
```ts
export function crearEscenario(): Promise<void>                        // ADMIN; crea "Nuevo escenario" con config default (ambas máquinas inactivas... NO: PPK1 activa turnosFijos 2 PRM1, estructura 1/1/0, demanda [], rellenoMaples false; orden = max+1) y redirect al detalle
export function duplicarEscenario(id: string): Promise<void>           // ADMIN; copia nombre + " (copia)", mismo config, orden max+1, redirect al detalle nuevo
export function borrarEscenario(id: string): Promise<void>             // ADMIN; delete + revalidatePath('/escenarios')
```

- [ ] **Step 1: Actions**

`app/(app)/escenarios/actions.ts`:
```ts
'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/db/prisma'
import { requireAdmin } from '@/lib/auth/server'
import { getContexto } from '@/lib/data/escenarios'

async function ordenSiguiente(): Promise<number> {
  const max = await prisma.scenario.aggregate({ _max: { orden: true } })
  return (max._max.orden ?? 0) + 1
}

export async function crearEscenario(): Promise<void> {
  await requireAdmin()
  const { assumptionSetId } = await getContexto()
  const nuevo = await prisma.scenario.create({
    data: {
      nombre: 'Nuevo escenario', descripcion: '', orden: await ordenSiguiente(),
      assumptionSetId,
      config: {
        maquinas: {
          PPK1: { activa: true, prm: 'PRM1', modo: 'turnosFijos', turnos: 2 },
          PPK2: { activa: false, prm: 'PRM1', modo: 'turnosFijos', turnos: 0 },
        },
        estructura: { moi: 1, fco: 1, amo: 0 },
        demanda: [], rellenoMaples: false,
      },
    },
  })
  redirect(`/escenarios/${nuevo.id}`)
}

export async function duplicarEscenario(id: string): Promise<void> {
  await requireAdmin()
  const orig = await prisma.scenario.findUnique({ where: { id } })
  if (!orig) throw new Error('Escenario inexistente')
  const copia = await prisma.scenario.create({
    data: {
      nombre: `${orig.nombre} (copia)`, descripcion: orig.descripcion,
      orden: await ordenSiguiente(), assumptionSetId: orig.assumptionSetId,
      config: orig.config as object,
    },
  })
  redirect(`/escenarios/${copia.id}`)
}

export async function borrarEscenario(id: string): Promise<void> {
  await requireAdmin()
  await prisma.scenario.delete({ where: { id } })
  revalidatePath('/escenarios')
}
```

- [ ] **Step 2: Página lista**

`components/BotonesEscenario.tsx`:
```tsx
'use client'

import { duplicarEscenario, borrarEscenario } from '@/app/(app)/escenarios/actions'

export default function BotonesEscenario({ id, nombre }: { id: string; nombre: string }) {
  return (
    <span className="flex gap-2 text-xs">
      <button onClick={() => duplicarEscenario(id)} className="rounded border border-zinc-700 px-2 py-0.5 hover:bg-zinc-800">Duplicar</button>
      <button
        onClick={() => { if (confirm(`¿Borrar "${nombre}"? Esta acción no se deshace.`)) borrarEscenario(id) }}
        className="rounded border border-red-900 px-2 py-0.5 text-red-400 hover:bg-red-950">Borrar</button>
    </span>
  )
}
```

`app/(app)/escenarios/page.tsx`:
```tsx
import Link from 'next/link'
import { getEscenariosList } from '@/lib/data/escenarios'
import { getSession } from '@/lib/auth/server'
import { crearEscenario } from './actions'
import BotonesEscenario from '@/components/BotonesEscenario'

export const dynamic = 'force-dynamic'

const usd = (v: number | null) => v == null ? '—' : `${v.toFixed(2)} USD/h`
const miles = (v: number | null) => v == null ? '—' : Math.round(v).toLocaleString('es-AR')

export default async function EscenariosPage() {
  const [list, session] = await Promise.all([getEscenariosList(), getSession()])
  const esAdmin = session?.role === 'ADMIN'
  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-semibold">Escenarios</h1>
        {esAdmin && <form action={crearEscenario}><button className="rounded bg-amber-500 px-3 py-1.5 text-sm font-medium text-zinc-950 hover:bg-amber-400">+ Nuevo</button></form>}
      </div>
      <table className="w-full text-sm">
        <thead className="text-left text-xs uppercase text-zinc-500">
          <tr><th className="py-2">#</th><th>Escenario</th><th className="text-right">Cuota</th><th className="text-right">Turnos PPK1/PPK2</th><th className="text-right">Margen anual USD</th><th>Avisos</th><th /></tr>
        </thead>
        <tbody className="divide-y divide-zinc-800/60">
          {list.map(e => (
            <tr key={e.id} className="hover:bg-zinc-900/50">
              <td className="py-2 text-zinc-500">{e.orden}</td>
              <td>
                <Link href={`/escenarios/${e.id}`} className="font-medium text-amber-300 hover:underline">{e.nombre}</Link>
                <div className="text-xs text-zinc-500">{e.descripcion}</div>
              </td>
              <td className="text-right tabular-nums">{e.error ? <span className="text-red-400" title={e.error}>error</span> : usd(e.cuotaUSD)}</td>
              <td className="text-right tabular-nums">{e.turnosPPK1} / {e.turnosPPK2}</td>
              <td className="text-right tabular-nums">{miles(e.margenTotalAnualUSD)}</td>
              <td className="text-xs text-amber-400">{e.alertas.length > 0 ? `${e.alertas.length} ⚠` : ''}</td>
              <td className="text-right">{esAdmin && <BotonesEscenario id={e.id} nombre={e.nombre} />}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
```

- [ ] **Step 3: Verificar**

`npm run build` OK. Dev en background + curl con login real: POST del form de login no es trivial por curl — verificar en su lugar: `/escenarios` sin cookie → redirect; y `npm run check:data` sigue OK. (La verificación visual completa llega con el reviewer, que puede usar un script node con fetch + cookie firmada por `firmarSesion`.)

- [ ] **Step 4: Commit** `git add -A && git commit -m "feat(ui): lista de escenarios con crear/duplicar/borrar"`

---

### Task 4: Detalle de escenario editable con recálculo

**Files:**
- Create: `app/(app)/escenarios/[id]/page.tsx`
- Create: `app/(app)/escenarios/[id]/actions.ts`
- Create: `components/EditorEscenario.tsx`
- Create: `components/ResultadoPanel.tsx`
- Create: `lib/data/validarConfig.ts`
- Test: `lib/data/__tests__/validarConfig.test.ts`

**Interfaces:**
- Consumes: `getEscenarioDetalle`, `requireAdmin`, `scenarioConfigFromJson`, motor.
- Produces:
```ts
// lib/data/validarConfig.ts (PURO, testeable)
export interface CatalogoProducto { id: string; stx: Partial<Record<'PPK1'|'PPK2', number>> }
export function validarConfig(cfg: ScenarioConfig, productos: CatalogoProducto[]): string[]
// Reglas (devuelve lista de errores, vacía = ok):
//  - por máquina activa con modo turnosFijos: turnos numérico >= 0 ('PPK1: turnos requeridos')
//  - estructura moi/fco/amo >= 0 ('Estructura: los % no pueden ser negativos')
//  - línea i: productoId existe ('Línea 2: producto X inexistente'), producto tiene stx en la máquina ('Línea 2: X sin STX en PPK2'), máquina activa ('Línea 2: PPK2 está inactiva'), cantidadAnual > 0 ('Línea 2: cantidad inválida')
// app/(app)/escenarios/[id]/actions.ts
export function guardarEscenario(id: string, prev: EstadoGuardar | undefined, formData: FormData): Promise<EstadoGuardar>
export interface EstadoGuardar { error?: string; ok?: boolean }
// El form serializa la config como JSON en un input hidden 'config' + nombre/descripcion como campos; la action:
//  requireAdmin → scenarioConfigFromJson(JSON.parse(config)) → validarConfig → si errores: { error: join('; ') } → si ok: update + revalidatePath del detalle y de /escenarios → { ok: true }
```

- [ ] **Step 1: Test que falla (validador puro)**

`lib/data/__tests__/validarConfig.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import { validarConfig } from '../validarConfig'
import type { ScenarioConfig } from '@/lib/engine'

const CAT = [
  { id: '43', stx: { PPK1: 0.0126, PPK2: 0.01008 } },
  { id: 'SOLO1', stx: { PPK1: 0.01 } },
]
const base: ScenarioConfig = {
  maquinas: {
    PPK1: { activa: true, prm: 'PRM1', modo: 'turnosFijos', turnos: 2 },
    PPK2: { activa: false, prm: 'PRM1', modo: 'turnosFijos', turnos: 0 },
  },
  estructura: { moi: 1, fco: 1, amo: 0 },
  demanda: [], rellenoMaples: false,
}
const clon = (): ScenarioConfig => JSON.parse(JSON.stringify(base))

describe('validarConfig', () => {
  it('config válida → sin errores', () => {
    expect(validarConfig(base, CAT)).toEqual([])
  })
  it('turnosFijos sin turnos', () => {
    const c = clon(); delete c.maquinas.PPK1.turnos
    expect(validarConfig(c, CAT).some(e => e.includes('turnos'))).toBe(true)
  })
  it('estructura negativa', () => {
    const c = clon(); c.estructura.fco = -0.1
    expect(validarConfig(c, CAT).some(e => e.includes('negativos'))).toBe(true)
  })
  it('demanda: producto inexistente, sin STX, máquina inactiva, cantidad inválida', () => {
    const c = clon()
    c.demanda = [
      { productoId: 'NOEXISTE', cantidadAnual: 1000, maquina: 'PPK1' },
      { productoId: 'SOLO1', cantidadAnual: 1000, maquina: 'PPK2' },
      { productoId: '43', cantidadAnual: 0, maquina: 'PPK1' },
    ]
    const errs = validarConfig(c, CAT)
    expect(errs.some(e => e.includes('inexistente'))).toBe(true)
    expect(errs.some(e => e.includes('sin STX') || e.includes('inactiva'))).toBe(true)
    expect(errs.some(e => e.includes('cantidad'))).toBe(true)
  })
})
```

Run: `npm run test` → FAIL módulo inexistente.

- [ ] **Step 2: Implementar `lib/data/validarConfig.ts`**

```ts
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
```

Run: `npm run test` → PASS.

- [ ] **Step 3: Action de guardado**

`app/(app)/escenarios/[id]/actions.ts`:
```ts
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
```

- [ ] **Step 4: Panel de resultados (server) y editor (client)**

`components/ResultadoPanel.tsx`:
```tsx
import type { ResultadoEscenario } from '@/lib/engine'

const usd2 = (v: number) => v.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const miles = (v: number) => Math.round(v).toLocaleString('es-AR')

export default function ResultadoPanel({ r, error }: { r: ResultadoEscenario | null; error: string | null }) {
  if (!r) return <div className="rounded border border-red-900 bg-red-950/40 p-4 text-sm text-red-300">No se pudo calcular: {error ?? 'error desconocido'}</div>
  const margenMax = Math.max(1, ...r.lineas.map(l => Math.abs(l.margenAnualUSD)))
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card titulo="Cuota USD/h" valor={usd2(r.cuota.cuotaUSD)} destacado />
        <Card titulo="Cuota $/h" valor={miles(r.cuota.cuotaARS)} />
        <Card titulo="HHPP/mes" valor={miles(r.cuota.hhppTotal)} />
        <Card titulo="Margen anual USD" valor={miles(r.margenTotalAnualUSD)} negativo={r.margenTotalAnualUSD < 0} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {(['PPK1', 'PPK2'] as const).map(m => {
          const o = r.ocupacion[m]
          if (!o || o.turnos === 0) return <div key={m} className="rounded border border-zinc-800 p-3 text-sm text-zinc-500">{m}: apagada</div>
          return (
            <div key={m} className="rounded border border-zinc-800 p-3 text-sm">
              <div className="mb-1 flex justify-between"><span className="font-medium">{m}</span><span>{o.turnos} turnos · ocupación {(o.ocupacionPct * 100).toFixed(0)}%</span></div>
              <div className="h-2 overflow-hidden rounded bg-zinc-800"><div className="h-full bg-amber-500" style={{ width: `${Math.min(100, o.ocupacionPct * 100)}%` }} /></div>
              <div className="mt-1 text-xs text-zinc-500">demanda {miles(o.horasDemanda)} hs · capacidad {miles(o.horasCapacidad)} hs{o.maplesRelleno ? ` · relleno maples ${miles(o.maplesRelleno.horas)} hs` : ''}</div>
            </div>
          )
        })}
      </div>
      {r.alertas.length > 0 && (
        <ul className="rounded border border-amber-900 bg-amber-950/30 p-3 text-sm text-amber-300">
          {r.alertas.map((a, i) => <li key={i}>⚠ {a}</li>)}
        </ul>
      )}
      {r.lineas.length > 0 && (
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase text-zinc-500">
            <tr><th className="py-1">Producto</th><th>Máq.</th><th className="text-right">Cant/año</th><th className="text-right">Hs/mes</th><th className="text-right">CT USD</th><th className="text-right">Precio USD</th><th className="text-right">Margen anual</th><th className="w-1/4" /></tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/60">
            {r.lineas.map((l, i) => (
              <tr key={i} className={l.esRelleno ? 'text-zinc-400' : ''}>
                <td className="py-1">{l.nombre}{l.esRelleno ? '' : ''}</td>
                <td>{l.maquina}</td>
                <td className="text-right tabular-nums">{miles(l.cantidadAnual)}</td>
                <td className="text-right tabular-nums">{miles(l.horasMes)}</td>
                <td className="text-right tabular-nums">{l.ctUSD.toFixed(3)}</td>
                <td className="text-right tabular-nums">{l.precioUSD.toFixed(3)}</td>
                <td className={`text-right tabular-nums ${l.margenAnualUSD < 0 ? 'text-red-400' : ''}`}>{miles(l.margenAnualUSD)}</td>
                <td className="pl-2">
                  <div className="h-1.5 overflow-hidden rounded bg-zinc-800">
                    <div className={l.margenAnualUSD < 0 ? 'h-full bg-red-500' : 'h-full bg-emerald-500'} style={{ width: `${Math.min(100, Math.abs(l.margenAnualUSD) / margenMax * 100)}%` }} />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

function Card({ titulo, valor, destacado, negativo }: { titulo: string; valor: string; destacado?: boolean; negativo?: boolean }) {
  return (
    <div className={`rounded border p-3 ${destacado ? 'border-amber-700 bg-amber-950/20' : 'border-zinc-800'}`}>
      <div className="text-xs uppercase text-zinc-500">{titulo}</div>
      <div className={`text-lg font-semibold tabular-nums ${negativo ? 'text-red-400' : ''}`}>{valor}</div>
    </div>
  )
}
```

`components/EditorEscenario.tsx` (client; estado local de la config + hidden JSON + useActionState):
```tsx
'use client'

import { useActionState, useState } from 'react'
import type { Maquina, Producto, ScenarioConfig } from '@/lib/engine'
import { guardarEscenario, type EstadoGuardar } from '@/app/(app)/escenarios/[id]/actions'

export default function EditorEscenario({ id, nombre, descripcion, config, productos }:
  { id: string; nombre: string; descripcion: string; config: ScenarioConfig; productos: Producto[] }) {
  const [cfg, setCfg] = useState<ScenarioConfig>(config)
  const accion = guardarEscenario.bind(null, id)
  const [estado, dispatch, pendiente] = useActionState<EstadoGuardar | undefined, FormData>(accion, undefined)

  const setMaquina = (m: Maquina, patch: Partial<ScenarioConfig['maquinas'][Maquina]>) =>
    setCfg({ ...cfg, maquinas: { ...cfg.maquinas, [m]: { ...cfg.maquinas[m], ...patch } } })
  const setLinea = (i: number, patch: Partial<ScenarioConfig['demanda'][number]>) =>
    setCfg({ ...cfg, demanda: cfg.demanda.map((l, j) => j === i ? { ...l, ...patch } : l) })

  return (
    <form action={dispatch} className="space-y-4 rounded border border-zinc-800 p-4 text-sm">
      <input type="hidden" name="config" value={JSON.stringify(cfg)} />
      <div className="grid gap-2">
        <input name="nombre" defaultValue={nombre} className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1 font-medium" />
        <input name="descripcion" defaultValue={descripcion} placeholder="Descripción" className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-xs" />
      </div>

      {(['PPK1', 'PPK2'] as Maquina[]).map(m => {
        const mc = cfg.maquinas[m]
        return (
          <fieldset key={m} className="rounded border border-zinc-800 p-3">
            <legend className="px-1 text-xs uppercase text-zinc-500">{m}</legend>
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-1"><input type="checkbox" checked={mc.activa} onChange={e => setMaquina(m, { activa: e.target.checked })} /> Activa</label>
              <label>PRM <select value={mc.prm} onChange={e => setMaquina(m, { prm: e.target.value as 'PRM1' | 'PRM2' })} className="rounded border border-zinc-700 bg-zinc-900 px-1 py-0.5"><option>PRM1</option><option>PRM2</option></select></label>
              <label>Modo <select value={mc.modo} onChange={e => setMaquina(m, { modo: e.target.value as 'turnosFijos' | 'porDemanda' })} className="rounded border border-zinc-700 bg-zinc-900 px-1 py-0.5"><option value="turnosFijos">turnos fijos</option><option value="porDemanda">por demanda</option></select></label>
              {mc.modo === 'turnosFijos' && (
                <label>Turnos <input type="number" step="0.5" min="0" value={mc.turnos ?? 0} onChange={e => setMaquina(m, { turnos: Number(e.target.value) })} className="w-20 rounded border border-zinc-700 bg-zinc-900 px-1 py-0.5" /></label>
              )}
            </div>
          </fieldset>
        )
      })}

      <fieldset className="rounded border border-zinc-800 p-3">
        <legend className="px-1 text-xs uppercase text-zinc-500">Estructura y relleno</legend>
        <div className="flex flex-wrap items-center gap-3">
          {(['moi', 'fco', 'amo'] as const).map(k => (
            <label key={k} className="uppercase">{k} % <input type="number" step="5" min="0" value={Math.round(cfg.estructura[k] * 100)}
              onChange={e => setCfg({ ...cfg, estructura: { ...cfg.estructura, [k]: Number(e.target.value) / 100 } })}
              className="w-20 rounded border border-zinc-700 bg-zinc-900 px-1 py-0.5" /></label>
          ))}
          <label className="flex items-center gap-1"><input type="checkbox" checked={cfg.rellenoMaples} onChange={e => setCfg({ ...cfg, rellenoMaples: e.target.checked })} /> Rellenar con maples</label>
        </div>
      </fieldset>

      <fieldset className="rounded border border-zinc-800 p-3">
        <legend className="px-1 text-xs uppercase text-zinc-500">Demanda</legend>
        <div className="space-y-2">
          {cfg.demanda.map((l, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2">
              <select value={l.productoId} onChange={e => setLinea(i, { productoId: e.target.value })} className="rounded border border-zinc-700 bg-zinc-900 px-1 py-0.5">
                {productos.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
              </select>
              <input type="number" min="1" value={l.cantidadAnual} onChange={e => setLinea(i, { cantidadAnual: Number(e.target.value) })} className="w-32 rounded border border-zinc-700 bg-zinc-900 px-1 py-0.5" />
              <select value={l.maquina} onChange={e => setLinea(i, { maquina: e.target.value as Maquina })} className="rounded border border-zinc-700 bg-zinc-900 px-1 py-0.5">
                <option>PPK1</option><option>PPK2</option>
              </select>
              <button type="button" onClick={() => setCfg({ ...cfg, demanda: cfg.demanda.filter((_, j) => j !== i) })} className="text-red-400 hover:text-red-300">✕</button>
            </div>
          ))}
          <button type="button"
            onClick={() => setCfg({ ...cfg, demanda: [...cfg.demanda, { productoId: productos[0]?.id ?? '', cantidadAnual: 100000, maquina: 'PPK1' }] })}
            className="rounded border border-zinc-700 px-2 py-1 text-xs hover:bg-zinc-800">+ Agregar línea</button>
        </div>
      </fieldset>

      {estado?.error && <p className="rounded border border-red-900 bg-red-950/40 p-2 text-red-300">{estado.error}</p>}
      {estado?.ok && !pendiente && <p className="text-xs text-emerald-400">Guardado ✓</p>}
      <button disabled={pendiente} className="rounded bg-amber-500 px-4 py-1.5 font-medium text-zinc-950 hover:bg-amber-400 disabled:opacity-50">
        {pendiente ? 'Guardando…' : 'Guardar y recalcular'}
      </button>
    </form>
  )
}
```

- [ ] **Step 5: Página detalle**

`app/(app)/escenarios/[id]/page.tsx`:
```tsx
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getEscenarioDetalle } from '@/lib/data/escenarios'
import { getSession } from '@/lib/auth/server'
import ResultadoPanel from '@/components/ResultadoPanel'
import EditorEscenario from '@/components/EditorEscenario'

export const dynamic = 'force-dynamic'

export default async function DetallePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [det, session] = await Promise.all([getEscenarioDetalle(id), getSession()])
  if (!det) notFound()
  const esAdmin = session?.role === 'ADMIN'
  return (
    <div className="space-y-6">
      <div>
        <Link href="/escenarios" className="text-xs text-zinc-500 hover:text-zinc-300">← Escenarios</Link>
        <h1 className="text-xl font-semibold">{det.nombre}</h1>
        <p className="text-sm text-zinc-500">{det.descripcion}</p>
      </div>
      <ResultadoPanel r={det.resultado} error={det.error} />
      {esAdmin && <EditorEscenario id={det.id} nombre={det.nombre} descripcion={det.descripcion} config={det.config} productos={det.productos} />}
    </div>
  )
}
```

- [ ] **Step 6: Verificar y commit**

`npm run test` (46/46 con los 4 del validador), `npx tsc --noEmit`, `npm run build` OK.

```bash
git add -A && git commit -m "feat(ui): detalle de escenario editable con validación y recálculo"
```

---

### Task 5: Comparador con modo presentación

**Files:**
- Create: `app/(app)/comparador/page.tsx`
- Create: `components/SelectorComparar.tsx`

**Interfaces:**
- Consumes: `getEscenariosList` + `getEscenarioDetalle`.
- Produces: `/comparador?ids=a,b,c&presentacion=1`. Sin `ids`: selector con checkboxes (client, navega con router.push). Con `ids`: grilla de columnas comparando cuota USD/ARS, turnos, HHPP, ocupación, margen anual, y filas por producto común. `presentacion=1`: oculta nav-links del selector, tipografía grande (para proyectar) y botón "Salir de presentación".

- [ ] **Step 1: Selector client**

`components/SelectorComparar.tsx`:
```tsx
'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

export default function SelectorComparar({ opciones }: { opciones: { id: string; nombre: string }[] }) {
  const router = useRouter()
  const [sel, setSel] = useState<string[]>([])
  return (
    <div className="space-y-3 text-sm">
      <div className="grid gap-1 sm:grid-cols-2">
        {opciones.map(o => (
          <label key={o.id} className="flex items-center gap-2 rounded border border-zinc-800 px-2 py-1 hover:bg-zinc-900">
            <input type="checkbox" checked={sel.includes(o.id)}
              onChange={e => setSel(e.target.checked ? [...sel, o.id] : sel.filter(x => x !== o.id))} />
            {o.nombre}
          </label>
        ))}
      </div>
      <button disabled={sel.length < 2} onClick={() => router.push(`/comparador?ids=${sel.join(',')}`)}
        className="rounded bg-amber-500 px-3 py-1.5 font-medium text-zinc-950 hover:bg-amber-400 disabled:opacity-40">
        Comparar {sel.length >= 2 ? `(${sel.length})` : ''}
      </button>
    </div>
  )
}
```

- [ ] **Step 2: Página comparador**

`app/(app)/comparador/page.tsx`:
```tsx
import Link from 'next/link'
import { getEscenariosList, getEscenarioDetalle, type EscenarioDetalle } from '@/lib/data/escenarios'
import SelectorComparar from '@/components/SelectorComparar'

export const dynamic = 'force-dynamic'

const usd2 = (v: number) => v.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const miles = (v: number) => Math.round(v).toLocaleString('es-AR')

export default async function ComparadorPage({ searchParams }: { searchParams: Promise<{ ids?: string; presentacion?: string }> }) {
  const { ids, presentacion } = await searchParams
  if (!ids) {
    const list = await getEscenariosList()
    return (
      <div>
        <h1 className="mb-4 text-xl font-semibold">Comparador</h1>
        <SelectorComparar opciones={list.map(e => ({ id: e.id, nombre: e.nombre }))} />
      </div>
    )
  }
  const dets = (await Promise.all(ids.split(',').map(id => getEscenarioDetalle(id)))).filter((d): d is EscenarioDetalle => d !== null)
  const modo = presentacion === '1'
  const celda = modo ? 'py-3 text-lg' : 'py-2'
  return (
    <div className={modo ? 'text-lg' : ''}>
      <div className="mb-4 flex items-center justify-between">
        <h1 className={`font-semibold ${modo ? 'text-3xl' : 'text-xl'}`}>Comparación de escenarios</h1>
        <div className="flex gap-2 text-xs">
          {!modo && <Link href={`/comparador?ids=${ids}&presentacion=1`} className="rounded bg-amber-500 px-3 py-1.5 font-medium text-zinc-950 hover:bg-amber-400">Modo presentación</Link>}
          {modo && <Link href={`/comparador?ids=${ids}`} className="rounded border border-zinc-700 px-3 py-1.5 hover:bg-zinc-800">Salir de presentación</Link>}
          {!modo && <Link href="/comparador" className="rounded border border-zinc-700 px-3 py-1.5 hover:bg-zinc-800">Cambiar selección</Link>}
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="text-left text-xs uppercase text-zinc-500">
              <th className="py-2">Métrica</th>
              {dets.map(d => <th key={d.id} className="py-2 pr-4">{d.nombre}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/60 tabular-nums">
            <Fila etiqueta="Cuota USD/h" valores={dets.map(d => d.cuotaUSD != null ? usd2(d.cuotaUSD) : '—')} destacar celda={celda} />
            <Fila etiqueta="Cuota $/h" valores={dets.map(d => d.cuotaARS != null ? miles(d.cuotaARS) : '—')} celda={celda} />
            <Fila etiqueta="Turnos PPK1 / PPK2" valores={dets.map(d => `${d.turnosPPK1} / ${d.turnosPPK2}`)} celda={celda} />
            <Fila etiqueta="HHPP/mes" valores={dets.map(d => d.hhppTotal != null ? miles(d.hhppTotal) : '—')} celda={celda} />
            <Fila etiqueta="Margen anual USD" valores={dets.map(d => d.margenTotalAnualUSD != null ? miles(d.margenTotalAnualUSD) : '—')} celda={celda} />
            <Fila etiqueta="Avisos" valores={dets.map(d => d.alertas.length ? d.alertas.join(' · ') : '—')} celda={celda} chico />
          </tbody>
        </table>
      </div>
    </div>
  )
}

function Fila({ etiqueta, valores, destacar, celda, chico }: { etiqueta: string; valores: string[]; destacar?: boolean; celda: string; chico?: boolean }) {
  return (
    <tr className={destacar ? 'bg-amber-950/20' : ''}>
      <td className={`${celda} pr-4 text-zinc-400`}>{etiqueta}</td>
      {valores.map((v, i) => <td key={i} className={`${celda} pr-4 ${destacar ? 'font-semibold text-amber-300' : ''} ${chico ? 'text-xs text-amber-400' : ''}`}>{v}</td>)}
    </tr>
  )
}
```

- [ ] **Step 3: Verificar y commit**

`npm run build` OK; dev + curl `/comparador` sin cookie → redirect (protegida).

```bash
git add -A && git commit -m "feat(ui): comparador con modo presentación"
git push -u origin feature/ui-core
```

---

## Al terminar

Pantallas núcleo listas. Siguiente: **Plan 4 — Supuestos (editar/versionar + import Excel), Productos CRUD, deploy Vercel**.
