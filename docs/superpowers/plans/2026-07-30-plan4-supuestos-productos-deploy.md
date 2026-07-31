# Plan 4: Supuestos + Import Excel + Productos + Deploy-ready — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pantalla Supuestos (ver/editar con versionado + importar Excel), Productos CRUD, y dejar el repo listo para deploy en Vercel.

**Architecture:** Supuestos versionados: editar crea un AssumptionSet nuevo y lo activa (los viejos quedan en historial, reactivables). Import Excel 100% client-side con SheetJS (`xlsx`): lee celdas conocidas del formato del archivo CORREGIDO, arma un objeto Assumptions, muestra diff contra el activo y recién ahí el admin aplica (misma action que el editor manual). Productos: CRUD con guardas (no borrar si está en demanda de algún escenario; esMaple único). Deploy: `postinstall: prisma generate`, error boundary global, `server-only` en capas de servidor.

**Tech Stack:** xlsx (SheetJS), Prisma 7, Next 16 canary. Vitest para lógica pura (parser de Excel y diff).

**Spec:** `docs/superpowers/specs/2026-07-30-pulpak-escenarios-app-design.md` §6 pantallas 5-6 + §9 deploy. DEFERs heredados del Plan 3 (ver ledger) se resuelven acá: error.tsx, server-only, usd3.

## Global Constraints

- Motor y mappers intactos. Toda mutación pasa por `requireAdmin()`.
- El archivo Excel NUNCA sale del navegador: SheetJS parsea client-side y solo viaja el JSON de Assumptions propuesto.
- Editar supuestos JAMÁS pisa el AssumptionSet activo: siempre `create` nueva versión + desactivar la anterior (transacción). Los escenarios siguen apuntando por FK a versiones viejas pero `getContexto()` usa el activo — comportamiento ya existente, no cambiarlo.
- Validación server-side de todo JSON entrante con `assumptionsFromJson` (ya existe) antes de persistir.
- Formatos: números es-AR vía `lib/format.ts` (agregar `usd3`). Textos rioplatense.
- Commits `feat:`/`fix:`/`test:`; no `--no-verify`; NEXT_TELEMETRY_DISABLED=1 inline para build/dev; `.next` stale → borrar.
- NO usar preview_start del harness; dev server solo vía PowerShell detached.

---

### Task 1: Pantalla Supuestos con versionado

**Files:**
- Create: `app/(app)/supuestos/page.tsx`
- Create: `app/(app)/supuestos/actions.ts`
- Create: `components/EditorSupuestos.tsx`
- Create: `lib/data/supuestos.ts`
- Modify: `components/Nav.tsx` (habilitar link Supuestos)

**Interfaces:**
- Consumes: `prisma`, `requireAdmin`, `assumptionsFromJson`, tipo `Assumptions`.
- Produces:
```ts
// lib/data/supuestos.ts
export interface SupuestoVersion { id: string; nombre: string; activo: boolean; createdAt: string; data: Assumptions | null }  // data null si el JSON guardado no valida
export function getVersiones(): Promise<SupuestoVersion[]>            // desc por createdAt; createdAt serializado toISOString
// app/(app)/supuestos/actions.ts
export interface EstadoSupuestos { error?: string; ok?: boolean }
export function guardarSupuestos(prev: EstadoSupuestos | undefined, formData: FormData): Promise<EstadoSupuestos>
//   ADMIN → JSON.parse(formData 'data') → assumptionsFromJson → $transaction([updateMany activo:false, create {nombre, data, activo:true}]) → revalidatePath('/supuestos','/escenarios') → {ok}
//   nombre = formData 'nombre' (default `Editado ${new Date().toISOString().slice(0,16)}`)
export function activarVersion(id: string): Promise<void>             // ADMIN; transacción: todos activo:false, este activo:true; revalidatePath
```

- [ ] **Step 1: `lib/data/supuestos.ts`**

```ts
import { prisma } from '@/lib/db/prisma'
import { assumptionsFromJson } from '@/lib/db/mappers'
import type { Assumptions } from '@/lib/engine'

export interface SupuestoVersion { id: string; nombre: string; activo: boolean; createdAt: string; data: Assumptions | null }

export async function getVersiones(): Promise<SupuestoVersion[]> {
  const rows = await prisma.assumptionSet.findMany({ orderBy: { createdAt: 'desc' } })
  return rows.map(r => {
    let data: Assumptions | null = null
    try { data = assumptionsFromJson(r.data) } catch { data = null }
    return { id: r.id, nombre: r.nombre, activo: r.activo, createdAt: r.createdAt.toISOString(), data }
  })
}
```

- [ ] **Step 2: Actions**

`app/(app)/supuestos/actions.ts`:
```ts
'use server'

import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/db/prisma'
import { requireAdmin } from '@/lib/auth/server'
import { assumptionsFromJson } from '@/lib/db/mappers'

export interface EstadoSupuestos { error?: string; ok?: boolean }

export async function guardarSupuestos(_prev: EstadoSupuestos | undefined, formData: FormData): Promise<EstadoSupuestos> {
  try {
    await requireAdmin()
    const nombre = String(formData.get('nombre') ?? '').trim() || `Editado ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`
    const data = assumptionsFromJson(JSON.parse(String(formData.get('data') ?? '{}')))
    await prisma.$transaction([
      prisma.assumptionSet.updateMany({ where: { activo: true }, data: { activo: false } }),
      prisma.assumptionSet.create({ data: { nombre, data: JSON.parse(JSON.stringify(data)), activo: true } }),
    ])
    revalidatePath('/supuestos'); revalidatePath('/escenarios')
    return { ok: true }
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Error inesperado' }
  }
}

export async function activarVersion(id: string): Promise<void> {
  await requireAdmin()
  await prisma.$transaction([
    prisma.assumptionSet.updateMany({ where: { activo: true }, data: { activo: false } }),
    prisma.assumptionSet.update({ where: { id }, data: { activo: true } }),
  ])
  revalidatePath('/supuestos'); revalidatePath('/escenarios')
}
```

- [ ] **Step 3: Editor client**

`components/EditorSupuestos.tsx` — form plano de campos numéricos sobre una copia local del objeto; serializa JSON hidden como el EditorEscenario:
```tsx
'use client'

import { useActionState, useState } from 'react'
import type { Assumptions } from '@/lib/engine'
import { guardarSupuestos, type EstadoSupuestos } from '@/app/(app)/supuestos/actions'

const CAMPOS: { titulo: string; get: (a: Assumptions) => number; set: (a: Assumptions, v: number) => Assumptions }[] = [
  { titulo: 'MOD $/h', get: a => a.mod, set: (a, v) => ({ ...a, mod: v }) },
  { titulo: 'GGF+GAS PPK1/PRM1 $/h', get: a => a.ggfGas.PPK1.PRM1, set: (a, v) => ({ ...a, ggfGas: { ...a.ggfGas, PPK1: { ...a.ggfGas.PPK1, PRM1: v } } }) },
  { titulo: 'GGF+GAS PPK1/PRM2 $/h', get: a => a.ggfGas.PPK1.PRM2, set: (a, v) => ({ ...a, ggfGas: { ...a.ggfGas, PPK1: { ...a.ggfGas.PPK1, PRM2: v } } }) },
  { titulo: 'GGF+GAS PPK2/PRM1 $/h', get: a => a.ggfGas.PPK2.PRM1, set: (a, v) => ({ ...a, ggfGas: { ...a.ggfGas, PPK2: { ...a.ggfGas.PPK2, PRM1: v } } }) },
  { titulo: 'GGF+GAS PPK2/PRM2 $/h', get: a => a.ggfGas.PPK2.PRM2, set: (a, v) => ({ ...a, ggfGas: { ...a.ggfGas, PPK2: { ...a.ggfGas.PPK2, PRM2: v } } }) },
  { titulo: 'EE PPK1 $/h', get: a => a.ee.PPK1, set: (a, v) => ({ ...a, ee: { ...a.ee, PPK1: v } }) },
  { titulo: 'EE PPK2 $/h', get: a => a.ee.PPK2, set: (a, v) => ({ ...a, ee: { ...a.ee, PPK2: v } }) },
  { titulo: 'MOI $/mes', get: a => a.moiMes, set: (a, v) => ({ ...a, moiMes: v }) },
  { titulo: 'FCO $/mes', get: a => a.fcoMes, set: (a, v) => ({ ...a, fcoMes: v }) },
  { titulo: 'AMO $/mes', get: a => a.amoMes, set: (a, v) => ({ ...a, amoMes: v }) },
  { titulo: 'TC ARS/USD', get: a => a.tc, set: (a, v) => ({ ...a, tc: v }) },
  { titulo: 'HC PPK1 (pers/dotación)', get: a => a.hc.PPK1, set: (a, v) => ({ ...a, hc: { ...a.hc, PPK1: v } }) },
  { titulo: 'HC PPK2 (pers/dotación)', get: a => a.hc.PPK2, set: (a, v) => ({ ...a, hc: { ...a.hc, PPK2: v } }) },
  { titulo: 'Hs/mes por turno', get: a => a.hsMes, set: (a, v) => ({ ...a, hsMes: v }) },
  { titulo: 'Rendimiento (0-1)', get: a => a.rendimiento, set: (a, v) => ({ ...a, rendimiento: v }) },
]

export default function EditorSupuestos({ inicial }: { inicial: Assumptions }) {
  const [a, setA] = useState<Assumptions>(inicial)
  const [estado, dispatch, pendiente] = useActionState<EstadoSupuestos | undefined, FormData>(guardarSupuestos, undefined)
  return (
    <form action={dispatch} className="space-y-3 rounded border border-zinc-800 p-4 text-sm">
      <input type="hidden" name="data" value={JSON.stringify(a)} />
      <input name="nombre" placeholder="Nombre de la versión (opcional)" className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1" />
      <div className="grid gap-2 sm:grid-cols-2">
        {CAMPOS.map(c => (
          <label key={c.titulo} className="flex items-center justify-between gap-2">
            <span className="text-zinc-400">{c.titulo}</span>
            <input type="number" step="any" value={c.get(a)} onChange={e => setA(c.set(a, Number(e.target.value)))}
              className="w-44 rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-right tabular-nums" />
          </label>
        ))}
      </div>
      <p className="text-xs text-zinc-500">Nota: gas PRM2 = 2× PRM1 y gas PPK2 = 2,5× PPK1 son estimaciones (no fórmulas acá — cargá los $/h finales). Guardar crea una versión nueva y la activa; todos los escenarios recalculan con ella.</p>
      {estado?.error && <p className="rounded border border-red-900 bg-red-950/40 p-2 text-red-300">{estado.error}</p>}
      {estado?.ok && !pendiente && <p className="text-xs text-emerald-400">Versión guardada y activada ✓</p>}
      <button disabled={pendiente} className="rounded bg-amber-500 px-4 py-1.5 font-medium text-zinc-950 hover:bg-amber-400 disabled:opacity-50">{pendiente ? 'Guardando…' : 'Guardar como nueva versión'}</button>
    </form>
  )
}
```

- [ ] **Step 4: Página + Nav**

`app/(app)/supuestos/page.tsx`:
```tsx
import { getVersiones } from '@/lib/data/supuestos'
import { getSession } from '@/lib/auth/server'
import { activarVersion } from './actions'
import EditorSupuestos from '@/components/EditorSupuestos'
import ImportarExcel from '@/components/ImportarExcel'

export const dynamic = 'force-dynamic'

export default async function SupuestosPage() {
  const [versiones, session] = await Promise.all([getVersiones(), getSession()])
  const activa = versiones.find(v => v.activo)
  const esAdmin = session?.role === 'ADMIN'
  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">Supuestos</h1>
      <p className="text-sm text-zinc-500">Versión activa: <span className="text-zinc-200">{activa?.nombre ?? '—'}</span> ({activa ? new Date(activa.createdAt).toLocaleString('es-AR') : ''})</p>
      {esAdmin && activa?.data && <EditorSupuestos inicial={activa.data} />}
      {esAdmin && <ImportarExcel actual={activa?.data ?? null} />}
      <section>
        <h2 className="mb-2 text-sm font-semibold uppercase text-zinc-500">Historial</h2>
        <ul className="divide-y divide-zinc-800/60 text-sm">
          {versiones.map(v => (
            <li key={v.id} className="flex items-center gap-3 py-2">
              <span className={v.activo ? 'text-amber-300' : ''}>{v.nombre}</span>
              <span className="text-xs text-zinc-500">{new Date(v.createdAt).toLocaleString('es-AR')}</span>
              {!v.data && <span className="text-xs text-red-400">inválida</span>}
              {v.activo && <span className="rounded bg-amber-950/40 px-2 py-0.5 text-xs text-amber-300">activa</span>}
              {esAdmin && !v.activo && v.data && (
                <form action={activarVersion.bind(null, v.id)}><button className="rounded border border-zinc-700 px-2 py-0.5 text-xs hover:bg-zinc-800">Activar</button></form>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
```

En `components/Nav.tsx` reemplazar el span deshabilitado de Supuestos por `<Link href="/supuestos" className="hover:text-amber-300">Supuestos</Link>`. (`ImportarExcel` se crea en Task 2 — para que esta task compile sola, crear en esta task un stub `components/ImportarExcel.tsx`:)
```tsx
'use client'
import type { Assumptions } from '@/lib/engine'
export default function ImportarExcel(_props: { actual: Assumptions | null }) { return null }
```

- [ ] **Step 5: Verificar y commit**

`npm run test` 47/47 · `npx tsc --noEmit` · build OK · commit `feat(ui): pantalla supuestos con versionado y activación`.

---

### Task 2: Import de Excel con diff

**Files:**
- Create: `lib/excel/parseCorregido.ts`
- Test: `lib/excel/__tests__/parseCorregido.test.ts`
- Replace: `components/ImportarExcel.tsx` (stub → real)
- Modify: `package.json` (dep `xlsx`)

**Interfaces:**
- Consumes: tipo `Assumptions`; SheetJS (`read`, workbook.Sheets, celdas `{v}`).
- Produces:
```ts
// lib/excel/parseCorregido.ts (PURO: recibe un "workbook-like", no toca File/FileReader)
export interface HojaLike { [celda: string]: { v?: unknown } | undefined }
export interface LibroLike { Sheets: Record<string, HojaLike | undefined> }
export function parseCorregido(wb: LibroLike): Assumptions
// Mapa de celdas (formato del archivo "hs-cuota-stx-ppk-1-2 CORREGIDO.xlsx"; el archivo fue
// generado con openpyxl, que descarta los valores cacheados de las fórmulas → solo celdas
// LITERALES son legibles por SheetJS hasta que Excel lo re-guarde. Por eso se lee base-0,
// cuyas tasas están pegadas como valores):
//   base-0: mod=G5 · ggfGas PPK1.PRM1=G6 PPK1.PRM2=H6 PPK2.PRM1=I6 PPK2.PRM2=J6 · ee PPK1=G7 PPK2=I7
//           moiMes=G10 fcoMes=G11 amoMes=G12 · hc PPK1=B16 PPK2=B18 · rendimiento=D16
//           hsMes=C16 SI tiene valor numérico (es fórmula =7.5*22; sin cache → default 165, constante del formato)
//   Escenarios: tc=F1
// Celda faltante o no numérica → Error('Import: <hoja>!<celda> inválida') (salvo el default de hsMes)
export function diffAssumptions(a: Assumptions, b: Assumptions): { campo: string; antes: number; despues: number }[]
// lista solo los campos con |a-b| > 1e-9, con nombres legibles ('MOD $/h', 'GGF+GAS PPK1/PRM1 $/h', ..., mismos títulos que CAMPOS del editor)
```

- [ ] **Step 1: Test que falla**

`lib/excel/__tests__/parseCorregido.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import { parseCorregido, diffAssumptions } from '../parseCorregido'
import { SEED_ASSUMPTIONS } from '@/lib/engine'

function libroSeed() {
  const A = SEED_ASSUMPTIONS
  return {
    Sheets: {
      MODELO: {
        O27: { v: A.mod }, O30: { v: A.ggfGas.PPK1.PRM1 }, P30: { v: A.ggfGas.PPK1.PRM2 },
        R30: { v: A.ggfGas.PPK2.PRM1 }, S30: { v: A.ggfGas.PPK2.PRM2 },
        O31: { v: A.ee.PPK1 }, R31: { v: A.ee.PPK2 },
        K5: { v: A.moiMes }, K6: { v: A.fcoMes }, K9: { v: A.amoMes },
      },
      Escenarios: { F1: { v: A.tc } },
      'base-0': { B16: { v: A.hc.PPK1 }, B18: { v: A.hc.PPK2 }, C16: { v: A.hsMes }, D16: { v: A.rendimiento } },
    },
  }
}

describe('parseCorregido', () => {
  it('reconstruye SEED_ASSUMPTIONS desde las celdas', () => {
    expect(parseCorregido(libroSeed())).toEqual(SEED_ASSUMPTIONS)
  })
  it('celda faltante → error con hoja y celda', () => {
    const wb = libroSeed(); delete (wb.Sheets.MODELO as Record<string, unknown>).K5
    expect(() => parseCorregido(wb)).toThrow('MODELO!K5')
  })
  it('no numérica → error', () => {
    const wb = libroSeed(); (wb.Sheets.Escenarios as Record<string, { v: unknown }>).F1 = { v: 'mil quinientos' }
    expect(() => parseCorregido(wb)).toThrow('Escenarios!F1')
  })
})

describe('diffAssumptions', () => {
  it('sin cambios → vacío; cambio puntual → un item', () => {
    expect(diffAssumptions(SEED_ASSUMPTIONS, SEED_ASSUMPTIONS)).toEqual([])
    const b = JSON.parse(JSON.stringify(SEED_ASSUMPTIONS)); b.tc = 1600
    const d = diffAssumptions(SEED_ASSUMPTIONS, b)
    expect(d).toHaveLength(1)
    expect(d[0]).toMatchObject({ campo: 'TC ARS/USD', antes: 1500, despues: 1600 })
  })
})
```

Run: FAIL módulo inexistente.

- [ ] **Step 2: Implementar**

```bash
npm install xlsx
```

`lib/excel/parseCorregido.ts`:
```ts
import type { Assumptions } from '@/lib/engine'

export interface HojaLike { [celda: string]: { v?: unknown } | undefined }
export interface LibroLike { Sheets: Record<string, HojaLike | undefined> }

function celda(wb: LibroLike, hoja: string, ref: string): number {
  const v = wb.Sheets[hoja]?.[ref]?.v
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`Import: ${hoja}!${ref} inválida`)
  return v
}

export function parseCorregido(wb: LibroLike): Assumptions {
  return {
    mod: celda(wb, 'MODELO', 'O27'),
    ggfGas: {
      PPK1: { PRM1: celda(wb, 'MODELO', 'O30'), PRM2: celda(wb, 'MODELO', 'P30') },
      PPK2: { PRM1: celda(wb, 'MODELO', 'R30'), PRM2: celda(wb, 'MODELO', 'S30') },
    },
    ee: { PPK1: celda(wb, 'MODELO', 'O31'), PPK2: celda(wb, 'MODELO', 'R31') },
    moiMes: celda(wb, 'MODELO', 'K5'), fcoMes: celda(wb, 'MODELO', 'K6'), amoMes: celda(wb, 'MODELO', 'K9'),
    tc: celda(wb, 'Escenarios', 'F1'),
    hc: { PPK1: celda(wb, 'base-0', 'B16'), PPK2: celda(wb, 'base-0', 'B18') },
    hsMes: celda(wb, 'base-0', 'C16'), rendimiento: celda(wb, 'base-0', 'D16'),
  }
}

const CAMPOS: { campo: string; get: (a: Assumptions) => number }[] = [
  { campo: 'MOD $/h', get: a => a.mod },
  { campo: 'GGF+GAS PPK1/PRM1 $/h', get: a => a.ggfGas.PPK1.PRM1 },
  { campo: 'GGF+GAS PPK1/PRM2 $/h', get: a => a.ggfGas.PPK1.PRM2 },
  { campo: 'GGF+GAS PPK2/PRM1 $/h', get: a => a.ggfGas.PPK2.PRM1 },
  { campo: 'GGF+GAS PPK2/PRM2 $/h', get: a => a.ggfGas.PPK2.PRM2 },
  { campo: 'EE PPK1 $/h', get: a => a.ee.PPK1 },
  { campo: 'EE PPK2 $/h', get: a => a.ee.PPK2 },
  { campo: 'MOI $/mes', get: a => a.moiMes },
  { campo: 'FCO $/mes', get: a => a.fcoMes },
  { campo: 'AMO $/mes', get: a => a.amoMes },
  { campo: 'TC ARS/USD', get: a => a.tc },
  { campo: 'HC PPK1 (pers/dotación)', get: a => a.hc.PPK1 },
  { campo: 'HC PPK2 (pers/dotación)', get: a => a.hc.PPK2 },
  { campo: 'Hs/mes por turno', get: a => a.hsMes },
  { campo: 'Rendimiento (0-1)', get: a => a.rendimiento },
]

export function diffAssumptions(a: Assumptions, b: Assumptions): { campo: string; antes: number; despues: number }[] {
  return CAMPOS.flatMap(c => {
    const antes = c.get(a), despues = c.get(b)
    return Math.abs(antes - despues) > 1e-9 ? [{ campo: c.campo, antes, despues }] : []
  })
}
```

Run: `npm run test` → PASS (47 + 5 = 52).

- [ ] **Step 3: Componente real de import**

`components/ImportarExcel.tsx` (reemplaza el stub):
```tsx
'use client'

import { useActionState, useState } from 'react'
import { read } from 'xlsx'
import type { Assumptions } from '@/lib/engine'
import { parseCorregido, diffAssumptions } from '@/lib/excel/parseCorregido'
import { guardarSupuestos, type EstadoSupuestos } from '@/app/(app)/supuestos/actions'

export default function ImportarExcel({ actual }: { actual: Assumptions | null }) {
  const [propuesto, setPropuesto] = useState<Assumptions | null>(null)
  const [nombreArchivo, setNombreArchivo] = useState('')
  const [errorParse, setErrorParse] = useState<string | null>(null)
  const [estado, dispatch, pendiente] = useActionState<EstadoSupuestos | undefined, FormData>(guardarSupuestos, undefined)

  async function onFile(f: File) {
    setErrorParse(null); setPropuesto(null); setNombreArchivo(f.name)
    try {
      const wb = read(await f.arrayBuffer(), { type: 'array' })
      setPropuesto(parseCorregido(wb))
    } catch (e) {
      setErrorParse(e instanceof Error ? e.message : 'No se pudo leer el archivo')
    }
  }

  const diff = propuesto && actual ? diffAssumptions(actual, propuesto) : []
  return (
    <section className="rounded border border-zinc-800 p-4 text-sm">
      <h2 className="mb-2 text-sm font-semibold uppercase text-zinc-500">Importar desde Excel</h2>
      <p className="mb-2 text-xs text-zinc-500">Formato esperado: "hs-cuota-stx-ppk-1-2 CORREGIDO.xlsx" (pestañas MODELO / Escenarios / base-0). El archivo se lee en tu navegador, no se sube a ningún lado.</p>
      <input type="file" accept=".xlsx" onChange={e => e.target.files?.[0] && onFile(e.target.files[0])}
        className="text-xs file:mr-3 file:rounded file:border-0 file:bg-zinc-800 file:px-3 file:py-1.5 file:text-zinc-200" />
      {errorParse && <p className="mt-2 rounded border border-red-900 bg-red-950/40 p-2 text-red-300">{errorParse}</p>}
      {propuesto && (
        <div className="mt-3 space-y-3">
          {diff.length === 0 ? (
            <p className="text-xs text-emerald-400">El archivo coincide con la versión activa — no hay nada para importar.</p>
          ) : (
            <>
              <table className="w-full text-xs">
                <thead className="text-left uppercase text-zinc-500"><tr><th className="py-1">Campo</th><th className="text-right">Activo</th><th className="text-right">Excel</th></tr></thead>
                <tbody className="divide-y divide-zinc-800/60 tabular-nums">
                  {diff.map(d => (
                    <tr key={d.campo}><td className="py-1">{d.campo}</td>
                      <td className="text-right text-zinc-400">{d.antes.toLocaleString('es-AR')}</td>
                      <td className="text-right text-amber-300">{d.despues.toLocaleString('es-AR')}</td></tr>
                  ))}
                </tbody>
              </table>
              <form action={dispatch} className="flex items-center gap-3">
                <input type="hidden" name="data" value={JSON.stringify(propuesto)} />
                <input type="hidden" name="nombre" value={`Import ${nombreArchivo}`} />
                <button disabled={pendiente} className="rounded bg-amber-500 px-3 py-1.5 font-medium text-zinc-950 hover:bg-amber-400 disabled:opacity-50">
                  {pendiente ? 'Aplicando…' : `Aplicar ${diff.length} cambio(s) como nueva versión`}
                </button>
                {estado?.error && <span className="text-red-300">{estado.error}</span>}
                {estado?.ok && <span className="text-emerald-400">Importado ✓</span>}
              </form>
            </>
          )}
        </div>
      )}
    </section>
  )
}
```

- [ ] **Step 4: Verificar y commit**

`npm run test` 52/52 · `tsc` · build OK · commit `feat(ui): import de supuestos desde Excel con diff previo`.

---

### Task 3: Productos CRUD

**Files:**
- Create: `app/(app)/productos/page.tsx`
- Create: `app/(app)/productos/actions.ts`
- Create: `components/FilaProducto.tsx`
- Modify: `components/Nav.tsx` (habilitar link Productos)

**Interfaces:**
- Produces actions (todas ADMIN):
```ts
export interface EstadoProducto { error?: string; ok?: boolean }
export function guardarProducto(prev, formData): Promise<EstadoProducto>
//   campos: id (readonly si existe), nombre, stxPPK1, stxPPK2 (vacío → null), precioARS, fleteUSD, esMaple (checkbox)
//   valida: id no vacío; precioARS >= 0; fleteUSD >= 0; stx > 0 si viene; al menos un stx; esMaple=true → ningún OTRO producto esMaple ('Ya existe un producto maple: <id>')
//   upsert por id; revalidatePath('/productos','/escenarios')
export function borrarProducto(id: string): Promise<EstadoProducto>
//   busca escenarios cuyo config.demanda contenga productoId=id (scan en Node de todos los Scenario.config) → si hay: { error: 'Usado en: <nombres>' }; si no, delete
```

- [ ] **Step 1: Actions**

`app/(app)/productos/actions.ts`:
```ts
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
```

- [ ] **Step 2: Fila editable client + página**

`components/FilaProducto.tsx`:
```tsx
'use client'

import { useActionState, useState } from 'react'
import { guardarProducto, borrarProducto, type EstadoProducto } from '@/app/(app)/productos/actions'

export interface ProductoRow { id: string; nombre: string; stxPPK1: number | null; stxPPK2: number | null; precioARS: number; fleteUSD: number; esMaple: boolean }

export default function FilaProducto({ p, nuevo }: { p: ProductoRow | null; nuevo?: boolean }) {
  const [estado, dispatch, pendiente] = useActionState<EstadoProducto | undefined, FormData>(guardarProducto, undefined)
  const [errBorrar, setErrBorrar] = useState<string | null>(null)
  const cls = 'w-full rounded border border-zinc-700 bg-zinc-900 px-1 py-0.5 text-right tabular-nums'
  return (
    <tr className="align-top">
      <td colSpan={8} className="py-1">
        <form action={dispatch} className="grid grid-cols-8 items-center gap-2 text-xs">
          <input name="id" defaultValue={p?.id ?? ''} readOnly={!nuevo} placeholder="código" className={`${cls} text-left ${!nuevo ? 'opacity-60' : ''}`} />
          <input name="nombre" defaultValue={p?.nombre ?? ''} placeholder="nombre" className={`${cls} text-left`} />
          <input name="stxPPK1" defaultValue={p?.stxPPK1 ?? ''} placeholder="STX PPK1" className={cls} />
          <input name="stxPPK2" defaultValue={p?.stxPPK2 ?? ''} placeholder="STX PPK2" className={cls} />
          <input name="precioARS" defaultValue={p?.precioARS ?? ''} placeholder="precio ARS" className={cls} />
          <input name="fleteUSD" defaultValue={p?.fleteUSD ?? ''} placeholder="flete USD" className={cls} />
          <label className="flex items-center gap-1"><input type="checkbox" name="esMaple" defaultChecked={p?.esMaple} /> maple</label>
          <span className="flex gap-1">
            <button disabled={pendiente} className="rounded bg-zinc-800 px-2 py-1 hover:bg-zinc-700 disabled:opacity-50">{nuevo ? 'Crear' : 'Guardar'}</button>
            {!nuevo && p && (
              <button type="button" onClick={async () => {
                if (!confirm(`¿Borrar producto ${p.id}?`)) return
                const r = await borrarProducto(p.id)
                setErrBorrar(r.error ?? null)
              }} className="rounded border border-red-900 px-2 py-1 text-red-400 hover:bg-red-950">✕</button>
            )}
          </span>
          {(estado?.error || errBorrar) && <span className="col-span-8 text-red-300">{estado?.error ?? errBorrar}</span>}
          {estado?.ok && !pendiente && <span className="col-span-8 text-emerald-400">Guardado ✓</span>}
        </form>
      </td>
    </tr>
  )
}
```

`app/(app)/productos/page.tsx`:
```tsx
import { prisma } from '@/lib/db/prisma'
import { getSession } from '@/lib/auth/server'
import FilaProducto from '@/components/FilaProducto'

export const dynamic = 'force-dynamic'

export default async function ProductosPage() {
  const [rows, session] = await Promise.all([
    prisma.product.findMany({ orderBy: { id: 'asc' } }),
    getSession(),
  ])
  const esAdmin = session?.role === 'ADMIN'
  if (!esAdmin) {
    return (
      <div>
        <h1 className="mb-4 text-xl font-semibold">Productos</h1>
        <table className="w-full text-sm"><thead className="text-left text-xs uppercase text-zinc-500">
          <tr><th className="py-2">Código</th><th>Nombre</th><th className="text-right">STX PPK1</th><th className="text-right">STX PPK2</th><th className="text-right">Precio ARS</th><th className="text-right">Flete USD</th><th>Maple</th></tr></thead>
          <tbody className="divide-y divide-zinc-800/60 tabular-nums">
            {rows.map(p => (
              <tr key={p.id}><td className="py-1.5">{p.id}</td><td>{p.nombre}</td>
                <td className="text-right">{p.stxPPK1 ?? '—'}</td><td className="text-right">{p.stxPPK2 ?? '—'}</td>
                <td className="text-right">{p.precioARS.toLocaleString('es-AR')}</td><td className="text-right">{p.fleteUSD}</td>
                <td>{p.esMaple ? '✓' : ''}</td></tr>
            ))}
          </tbody></table>
      </div>
    )
  }
  return (
    <div>
      <h1 className="mb-4 text-xl font-semibold">Productos</h1>
      <table className="w-full">
        <tbody>
          {rows.map(p => <FilaProducto key={p.id} p={p} />)}
          <FilaProducto p={null} nuevo />
        </tbody>
      </table>
      <p className="mt-3 text-xs text-zinc-500">STX en horas estándar por unidad (ej. 0,0126). Dejá vacío el STX de una máquina que no produce el producto. Un solo producto puede ser "maple" (relleno).</p>
    </div>
  )
}
```

En `components/Nav.tsx` habilitar `<Link href="/productos" ...>Productos</Link>`.

- [ ] **Step 3: Verificar y commit**

`npm run test` 52/52 · `tsc` · build OK · commit `feat(ui): productos CRUD con guardas de borrado y maple único`.

---

### Task 4: Deploy-ready + polish

**Files:**
- Create: `app/error.tsx`
- Create: `README.md` (reemplaza el del scaffold)
- Modify: `package.json` (script `postinstall`)
- Modify: `lib/data/escenarios.ts`, `lib/data/supuestos.ts`, `lib/auth/server.ts` (agregar `import 'server-only'` arriba de todo)
- Modify: `lib/format.ts` (agregar `usd3`), `components/ResultadoPanel.tsx` (usar `usd3` en CT/Precio)

**Interfaces:**
- Produces: `postinstall: "prisma generate"` (Vercel corre install → generate antes del build); `app/error.tsx` client boundary con mensaje es-AR y botón reintentar; `usd3 = (v) => v.toLocaleString('es-AR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })`.

- [ ] **Step 1: package.json + server-only + formato**

```bash
npm install server-only
```
Agregar a scripts: `"postinstall": "prisma generate"`. En `lib/data/escenarios.ts`, `lib/data/supuestos.ts` y `lib/auth/server.ts`: primera línea `import 'server-only'`. En `lib/format.ts` agregar `usd3`; en `ResultadoPanel.tsx` reemplazar `l.ctUSD.toFixed(3)` → `usd3(l.ctUSD)` y `l.precioUSD.toFixed(3)` → `usd3(l.precioUSD)`.

- [ ] **Step 2: error.tsx**

`app/error.tsx`:
```tsx
'use client'

export default function GlobalError({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <main style={{ display: 'grid', placeItems: 'center', minHeight: '60vh' }}>
      <div style={{ textAlign: 'center' }}>
        <h2 style={{ fontSize: 18, fontWeight: 600 }}>Algo salió mal</h2>
        <p style={{ opacity: 0.7, fontSize: 14, margin: '8px 0' }}>{error.message}</p>
        <button onClick={reset} style={{ border: '1px solid #555', borderRadius: 6, padding: '6px 14px' }}>Reintentar</button>
      </div>
    </main>
  )
}
```

- [ ] **Step 3: README con pasos de deploy**

`README.md` (reemplazar): título, qué es (simulador cuota PULPAK), stack, comandos (`npm run dev/test/seed/check:*`), y sección **Deploy en Vercel**: importar el repo GitHub `PK2027` en vercel.com → framework Next.js autodetectado → configurar Environment Variables: `DATABASE_URL` (connection string de Neon), `AUTH_SECRET` (32+ chars aleatorios), `ADMIN_EMAIL`, `ADMIN_PASSWORD` (solo para el seed) → Deploy. Nota: el seed se corre una vez local (`npm run seed`), no en Vercel. Login con ADMIN_EMAIL/ADMIN_PASSWORD.

- [ ] **Step 4: Verificar todo y cerrar**

`npm run test` 52/52 · `npx tsc --noEmit` · `npm run lint` 0/0 · `NEXT_TELEMETRY_DISABLED=1 npm run build` OK · `npm run check:seed` y `check:data` OK.

```bash
git add -A && git commit -m "feat(deploy): postinstall prisma, error boundary, server-only y formato usd3"
git push -u origin feature/supuestos-productos
```

---

## Al terminar

App completa. Queda: merge, push, y que Matías importe el repo en Vercel con las 2 env vars (`DATABASE_URL`, `AUTH_SECRET`) — la app queda online.
