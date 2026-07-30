# Plan 2: DB (Prisma+Neon) + Seed + Auth — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Persistencia en Neon Postgres con Prisma, seed de supuestos/productos/13 escenarios/usuario admin, y login con sesión de cookie firmada + roles.

**Architecture:** Prisma sobre la DATABASE_URL de `.env` (Neon). Mappers puros convierten filas DB → tipos del motor (`lib/engine`). Auth propia: bcryptjs para hashes, `jose` para cookie HttpOnly firmada con AUTH_SECRET, middleware que protege todo salvo /login. La UI llega en Plan 3.

**Tech Stack:** prisma + @prisma/client, bcryptjs, jose, tsx (seed), Vitest.

**Spec:** `docs/superpowers/specs/2026-07-30-pulpak-escenarios-app-design.md` §3 (modelo de datos, con auth propia según nota) — el motor de `lib/engine` ya está mergeado y NO se modifica en este plan.

## Global Constraints

- `.env` NUNCA se commitea (ya está en .gitignore). Credenciales solo vía `process.env`.
- Motor intacto: ningún archivo de `lib/engine/**` se toca.
- Los 13 escenarios seed usan `modo: 'turnosFijos'` y `rellenoMaples: false` (si fuera true, escenarios sin demanda se llenarían 100% de maples a pérdida — decisión de review final Plan 1).
- Mappers y helpers de auth son funciones puras testeables; el acceso a Prisma queda en la capa que los llama.
- Product usa código natural como PK (`id` = '43', 'MAPLE', …), mismos ids que `SEED_PRODUCTOS` del motor.
- Comandos con DB real (migrate/seed) corren contra Neon — son idempotentes o de un solo uso; el seed usa upsert para poder re-correrse.
- Commits `feat:`/`test:`/`chore:`; no `--no-verify`.

---

### Task 1: Prisma + schema + migración + singleton

**Files:**
- Create: `prisma/schema.prisma`
- Create: `lib/db/prisma.ts`
- Create: `scripts/check-db.ts`
- Modify: `package.json` (deps y script `check:db`)

**Interfaces:**
- Produces: modelos Prisma `User`, `AssumptionSet`, `Product`, `Scenario` (nombres de campos EXACTOS de abajo); `prisma` singleton exportado de `lib/db/prisma.ts`. Tareas 2-4 consumen ambos.

- [ ] **Step 1: Instalar dependencias**

```bash
npm install prisma @prisma/client bcryptjs jose
npm install -D tsx @types/bcryptjs
```

- [ ] **Step 2: Schema**

`prisma/schema.prisma`:
```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

enum Role {
  ADMIN
  VIEWER
}

model User {
  id           String   @id @default(cuid())
  email        String   @unique
  passwordHash String
  role         Role     @default(VIEWER)
  createdAt    DateTime @default(now())
}

model AssumptionSet {
  id        String     @id @default(cuid())
  nombre    String
  data      Json
  activo    Boolean    @default(false)
  createdAt DateTime   @default(now())
  scenarios Scenario[]
}

model Product {
  id        String  @id
  nombre    String
  stxPPK1   Float?
  stxPPK2   Float?
  precioARS Float
  fleteUSD  Float
  esMaple   Boolean @default(false)
}

model Scenario {
  id              String        @id @default(cuid())
  nombre          String
  descripcion     String        @default("")
  orden           Int           @default(0)
  config          Json
  assumptionSet   AssumptionSet @relation(fields: [assumptionSetId], references: [id])
  assumptionSetId String
  createdAt       DateTime      @default(now())
  updatedAt       DateTime      @updatedAt
}
```

- [ ] **Step 3: Migrar contra Neon y generar cliente**

```bash
npx prisma migrate dev --name init
npx prisma generate
```

Expected: migración aplicada sin errores (crea las 4 tablas + enum en Neon).

- [ ] **Step 4: Singleton + check**

`lib/db/prisma.ts`:
```ts
import { PrismaClient } from '@prisma/client'

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient }

export const prisma = globalForPrisma.prisma ?? new PrismaClient()

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma
```

`scripts/check-db.ts`:
```ts
import { prisma } from '../lib/db/prisma'

async function main() {
  const tablas = await prisma.$queryRaw<{ table_name: string }[]>`
    SELECT table_name FROM information_schema.tables
    WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
    ORDER BY table_name`
  const nombres = tablas.map(t => t.table_name)
  const esperadas = ['AssumptionSet', 'Product', 'Scenario', 'User']
  const faltan = esperadas.filter(e => !nombres.includes(e))
  if (faltan.length) throw new Error(`Faltan tablas: ${faltan.join(', ')}`)
  console.log('DB OK:', nombres.join(', '))
}

main().finally(() => prisma.$disconnect())
```

Agregar a `package.json` scripts: `"check:db": "tsx scripts/check-db.ts"`.

Run: `npm run check:db` → Expected: `DB OK: AssumptionSet, Product, Scenario, User, _prisma_migrations` (el orden puede variar; `_prisma_migrations` extra es normal).

- [ ] **Step 5: Suite intacta y commit**

Run: `npm run test` → 32/32 PASS (nada del motor cambió).

```bash
git add -A && git commit -m "feat(db): schema Prisma + migración inicial en Neon + singleton"
```

---

### Task 2: Mappers puros DB → motor

**Files:**
- Create: `lib/db/mappers.ts`
- Test: `lib/db/__tests__/mappers.test.ts`

**Interfaces:**
- Consumes: tipos `Assumptions`, `Producto`, `ScenarioConfig` de `@/lib/engine`; shapes de filas Prisma de Task 1 (tipadas estructuralmente acá para no depender del cliente generado en tests).
- Produces:
```ts
export interface ProductRow { id: string; nombre: string; stxPPK1: number | null; stxPPK2: number | null; precioARS: number; fleteUSD: number; esMaple: boolean }
export function productRowToEngine(row: ProductRow): Producto
export function assumptionsFromJson(data: unknown): Assumptions   // valida shape completo; campo faltante o no numérico → Error('AssumptionSet inválido: <campo>')
export function scenarioConfigFromJson(config: unknown): ScenarioConfig // valida maquinas/estructura/demanda/rellenoMaples; inválido → Error('Scenario config inválido: <detalle>')
```

- [ ] **Step 1: Test que falla**

`lib/db/__tests__/mappers.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import { productRowToEngine, assumptionsFromJson, scenarioConfigFromJson } from '../mappers'
import { SEED_ASSUMPTIONS, SEED_PRODUCTOS } from '@/lib/engine'

describe('productRowToEngine', () => {
  it('mapea fila completa y omite stx null', () => {
    const p = productRowToEngine({ id: 'MAPLE', nombre: 'Maple', stxPPK1: 0.00252, stxPPK2: 0.0015, precioARS: 139.15, fleteUSD: 0.03, esMaple: true })
    expect(p).toEqual({ id: 'MAPLE', nombre: 'Maple', stx: { PPK1: 0.00252, PPK2: 0.0015 }, precioARS: 139.15, fleteUSD: 0.03, esMaple: true })
    const solo1 = productRowToEngine({ id: 'X', nombre: 'X', stxPPK1: 0.01, stxPPK2: null, precioARS: 100, fleteUSD: 0, esMaple: false })
    expect(solo1.stx).toEqual({ PPK1: 0.01 })
    expect('PPK2' in solo1.stx).toBe(false)
  })
})

describe('assumptionsFromJson', () => {
  it('roundtrip del seed del motor', () => {
    const a = assumptionsFromJson(JSON.parse(JSON.stringify(SEED_ASSUMPTIONS)))
    expect(a).toEqual(SEED_ASSUMPTIONS)
  })
  it('rechaza campo faltante', () => {
    const roto = JSON.parse(JSON.stringify(SEED_ASSUMPTIONS)); delete roto.tc
    expect(() => assumptionsFromJson(roto)).toThrow('AssumptionSet inválido')
  })
  it('rechaza no-numérico', () => {
    const roto = JSON.parse(JSON.stringify(SEED_ASSUMPTIONS)); roto.mod = 'hola'
    expect(() => assumptionsFromJson(roto)).toThrow('AssumptionSet inválido')
  })
})

describe('scenarioConfigFromJson', () => {
  const valido = {
    maquinas: {
      PPK1: { activa: true, prm: 'PRM1', modo: 'turnosFijos', turnos: 2 },
      PPK2: { activa: false, prm: 'PRM1', modo: 'turnosFijos', turnos: 0 },
    },
    estructura: { moi: 1, fco: 1, amo: 0 },
    demanda: [{ productoId: '43', cantidadAnual: 400000, maquina: 'PPK1' }],
    rellenoMaples: false,
  }
  it('acepta config válida', () => {
    expect(scenarioConfigFromJson(JSON.parse(JSON.stringify(valido)))).toEqual(valido)
  })
  it('rechaza prm inválido y demanda malformada', () => {
    const r1 = JSON.parse(JSON.stringify(valido)); r1.maquinas.PPK1.prm = 'PRM3'
    expect(() => scenarioConfigFromJson(r1)).toThrow('Scenario config inválido')
    const r2 = JSON.parse(JSON.stringify(valido)); r2.demanda = [{ productoId: 5 }]
    expect(() => scenarioConfigFromJson(r2)).toThrow('Scenario config inválido')
  })
})
```

Run: `npm run test` → Expected: FAIL "Cannot find module '../mappers'". (Si `@/lib/engine` no resuelve en Vitest, agregar en `vitest.config.mts`: `resolve: { alias: { '@': fileURLToPath(new URL('.', import.meta.url)) } }` con `import { fileURLToPath } from 'node:url'`.)

- [ ] **Step 2: Implementar `lib/db/mappers.ts`**

```ts
import type { Assumptions, Maquina, Prm, Producto, ScenarioConfig, LineaDemanda, MaquinaConfig } from '@/lib/engine'

export interface ProductRow {
  id: string; nombre: string
  stxPPK1: number | null; stxPPK2: number | null
  precioARS: number; fleteUSD: number; esMaple: boolean
}

export function productRowToEngine(row: ProductRow): Producto {
  const stx: Producto['stx'] = {}
  if (row.stxPPK1 != null) stx.PPK1 = row.stxPPK1
  if (row.stxPPK2 != null) stx.PPK2 = row.stxPPK2
  const p: Producto = { id: row.id, nombre: row.nombre, stx, precioARS: row.precioARS, fleteUSD: row.fleteUSD }
  if (row.esMaple) p.esMaple = true
  return p
}

function num(obj: Record<string, unknown>, campo: string, contexto: string): number {
  const v = obj[campo]
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`${contexto}: ${campo}`)
  return v
}

const MAQUINAS: Maquina[] = ['PPK1', 'PPK2']
const PRMS: Prm[] = ['PRM1', 'PRM2']

export function assumptionsFromJson(data: unknown): Assumptions {
  const ERR = 'AssumptionSet inválido'
  if (typeof data !== 'object' || data === null) throw new Error(`${ERR}: raíz`)
  const d = data as Record<string, unknown>
  const ggfGas = d.ggfGas as Record<string, Record<string, unknown>> | undefined
  const ee = d.ee as Record<string, unknown> | undefined
  const hc = d.hc as Record<string, unknown> | undefined
  if (!ggfGas || !ee || !hc) throw new Error(`${ERR}: ggfGas/ee/hc`)
  const out: Assumptions = {
    mod: num(d, 'mod', ERR),
    ggfGas: {
      PPK1: { PRM1: num(ggfGas.PPK1 ?? {}, 'PRM1', `${ERR}: ggfGas.PPK1`), PRM2: num(ggfGas.PPK1 ?? {}, 'PRM2', `${ERR}: ggfGas.PPK1`) },
      PPK2: { PRM1: num(ggfGas.PPK2 ?? {}, 'PRM1', `${ERR}: ggfGas.PPK2`), PRM2: num(ggfGas.PPK2 ?? {}, 'PRM2', `${ERR}: ggfGas.PPK2`) },
    },
    ee: { PPK1: num(ee, 'PPK1', `${ERR}: ee`), PPK2: num(ee, 'PPK2', `${ERR}: ee`) },
    moiMes: num(d, 'moiMes', ERR), fcoMes: num(d, 'fcoMes', ERR), amoMes: num(d, 'amoMes', ERR),
    tc: num(d, 'tc', ERR),
    hc: { PPK1: num(hc, 'PPK1', `${ERR}: hc`), PPK2: num(hc, 'PPK2', `${ERR}: hc`) },
    hsMes: num(d, 'hsMes', ERR), rendimiento: num(d, 'rendimiento', ERR),
  }
  return out
}

export function scenarioConfigFromJson(config: unknown): ScenarioConfig {
  const ERR = 'Scenario config inválido'
  if (typeof config !== 'object' || config === null) throw new Error(`${ERR}: raíz`)
  const c = config as Record<string, unknown>
  const maquinasRaw = c.maquinas as Record<string, Record<string, unknown>> | undefined
  if (!maquinasRaw) throw new Error(`${ERR}: maquinas`)
  const maquinas = {} as Record<Maquina, MaquinaConfig>
  for (const m of MAQUINAS) {
    const raw = maquinasRaw[m]
    if (!raw) throw new Error(`${ERR}: maquinas.${m}`)
    if (typeof raw.activa !== 'boolean') throw new Error(`${ERR}: maquinas.${m}.activa`)
    if (!PRMS.includes(raw.prm as Prm)) throw new Error(`${ERR}: maquinas.${m}.prm`)
    if (raw.modo !== 'turnosFijos' && raw.modo !== 'porDemanda') throw new Error(`${ERR}: maquinas.${m}.modo`)
    const mc: MaquinaConfig = { activa: raw.activa, prm: raw.prm as Prm, modo: raw.modo }
    if (raw.turnos !== undefined) {
      if (typeof raw.turnos !== 'number' || !Number.isFinite(raw.turnos)) throw new Error(`${ERR}: maquinas.${m}.turnos`)
      mc.turnos = raw.turnos
    }
    maquinas[m] = mc
  }
  const e = c.estructura as Record<string, unknown> | undefined
  if (!e) throw new Error(`${ERR}: estructura`)
  const estructura = { moi: num(e, 'moi', `${ERR}: estructura`), fco: num(e, 'fco', `${ERR}: estructura`), amo: num(e, 'amo', `${ERR}: estructura`) }
  if (!Array.isArray(c.demanda)) throw new Error(`${ERR}: demanda`)
  const demanda: LineaDemanda[] = c.demanda.map((l, i) => {
    const raw = l as Record<string, unknown>
    if (typeof raw.productoId !== 'string') throw new Error(`${ERR}: demanda[${i}].productoId`)
    if (typeof raw.cantidadAnual !== 'number' || !Number.isFinite(raw.cantidadAnual)) throw new Error(`${ERR}: demanda[${i}].cantidadAnual`)
    if (!MAQUINAS.includes(raw.maquina as Maquina)) throw new Error(`${ERR}: demanda[${i}].maquina`)
    return { productoId: raw.productoId, cantidadAnual: raw.cantidadAnual, maquina: raw.maquina as Maquina }
  })
  if (typeof c.rellenoMaples !== 'boolean') throw new Error(`${ERR}: rellenoMaples`)
  return { maquinas, estructura, demanda, rellenoMaples: c.rellenoMaples }
}
```

- [ ] **Step 3: Run** `npm run test` → Expected: PASS (32 + 7 nuevos).

- [ ] **Step 4: Commit** `git add -A && git commit -m "feat(db): mappers puros DB→motor con validación"`

---

### Task 3: Seed idempotente + verificación end-to-end

**Files:**
- Create: `prisma/seed.ts`
- Create: `scripts/check-seed.ts`
- Modify: `package.json` (scripts `seed` y `check:seed`)

**Interfaces:**
- Consumes: `prisma` (Task 1), `SEED_ASSUMPTIONS`/`SEED_PRODUCTOS` del motor, `assumptionsFromJson`/`scenarioConfigFromJson`/`productRowToEngine` (Task 2), `calcularEscenario` del motor, `bcryptjs`, env `ADMIN_EMAIL`/`ADMIN_PASSWORD`.
- Produces: DB poblada: 1 AssumptionSet activo "Excel 2026-07 verificado", 9 productos, 13 escenarios (orden 1-13), 1 admin. Re-correr el seed no duplica nada (upserts).

- [ ] **Step 1: Seed**

`prisma/seed.ts`:
```ts
import bcrypt from 'bcryptjs'
import { prisma } from '../lib/db/prisma'
import { SEED_ASSUMPTIONS, SEED_PRODUCTOS } from '../lib/engine'
import type { Prm, ScenarioConfig } from '../lib/engine'

// [nombre, descripcion, turnosPPK1, prm, turnosPPK2, %moi/fco]  (pestañas 1-13 del Excel)
const ESCENARIOS: [string, string, number, Prm, number, number][] = [
  ['Esc 1 - Actual', 'Actual. 2 dotaciones. Estructura pesada.', 2, 'PRM1', 0, 1],
  ['Esc 2 - Reducido', 'Reducido. 2 dotaciones. Estructura al 80%.', 2, 'PRM1', 0, 0.8],
  ['Esc 3 - Mínimo', 'Mínimo. 1 dotación. Estructura al 50%.', 1, 'PRM1', 0, 0.5],
  ['Esc 4 - Ampliado', 'Ampliado con los mismos recursos: 3 dotaciones.', 3, 'PRM1', 0, 1],
  ['Esc 5 - Gas a PPK2', 'Usando todo el gas para PPK2. 3 dotaciones. Estructura actual.', 0, 'PRM1', 3, 1],
  ['Esc 6 - Gas a PPK2 80%', 'Usando todo el gas para PPK2. 2 dotaciones. Estructura al 80%.', 0, 'PRM1', 2, 0.8],
  ['Esc 7 - Ampliado c/inversión', 'Ampliado con los mismos recursos: 3 dotaciones.', 3, 'PRM2', 0, 1],
  ['Esc 8 - Ambas máquinas', 'Ampliado: 3,5 dotaciones PPK2, 2 dotaciones PPK1. Misma estructura.', 2, 'PRM2', 3.5, 1],
  ['Esc 9 - PPK2 3 + PPK1 1', 'PPK2 3 dotaciones. PPK1 1 dotación. Misma estructura.', 1, 'PRM2', 3, 1],
  ['Esc 10 - Solo PPK2 full', 'Solo PPK2 a full: 3,5 dotaciones. Misma estructura.', 0, 'PRM2', 3.5, 1],
  ['Esc 11 - Solo PPK2 80%', 'Solo PPK2 a full: 3,5 dotaciones. Estructura al 80%.', 0, 'PRM2', 3.5, 0.8],
  ['Esc 12 - MAPLE 60%', 'MAPLE. Solo PPK2 a full: 3,5 dotaciones. Estructura al 60%.', 0, 'PRM2', 3.5, 0.6],
  ['Esc 13 - MÁXIMA', 'MÁXIMA. PPK2 a full, PPK1 a full. Misma estructura.', 3, 'PRM2', 3.5, 1],
]

function configLegacy(t1: number, prm: Prm, t2: number, pct: number): ScenarioConfig {
  return {
    maquinas: {
      PPK1: { activa: t1 > 0, prm, modo: 'turnosFijos', turnos: t1 },
      PPK2: { activa: t2 > 0, prm, modo: 'turnosFijos', turnos: t2 },
    },
    estructura: { moi: pct, fco: pct, amo: 0 },
    demanda: [],
    rellenoMaples: false,
  }
}

async function main() {
  const adminEmail = process.env.ADMIN_EMAIL
  const adminPassword = process.env.ADMIN_PASSWORD
  if (!adminEmail || !adminPassword) throw new Error('Faltan ADMIN_EMAIL / ADMIN_PASSWORD en .env')

  const nombreSet = 'Excel 2026-07 verificado'
  let set = await prisma.assumptionSet.findFirst({ where: { nombre: nombreSet } })
  if (!set) {
    set = await prisma.assumptionSet.create({
      data: { nombre: nombreSet, data: JSON.parse(JSON.stringify(SEED_ASSUMPTIONS)), activo: true },
    })
  }

  for (const p of SEED_PRODUCTOS) {
    await prisma.product.upsert({
      where: { id: p.id },
      update: {},
      create: {
        id: p.id, nombre: p.nombre,
        stxPPK1: p.stx.PPK1 ?? null, stxPPK2: p.stx.PPK2 ?? null,
        precioARS: p.precioARS, fleteUSD: p.fleteUSD, esMaple: p.esMaple ?? false,
      },
    })
  }

  for (let i = 0; i < ESCENARIOS.length; i++) {
    const [nombre, descripcion, t1, prm, t2, pct] = ESCENARIOS[i]
    const existente = await prisma.scenario.findFirst({ where: { orden: i + 1 } })
    if (!existente) {
      await prisma.scenario.create({
        data: {
          nombre, descripcion, orden: i + 1,
          config: JSON.parse(JSON.stringify(configLegacy(t1, prm, t2, pct))),
          assumptionSetId: set.id,
        },
      })
    }
  }

  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: { email: adminEmail, passwordHash: await bcrypt.hash(adminPassword, 10), role: 'ADMIN' },
  })

  console.log('Seed OK')
}

main().finally(() => prisma.$disconnect())
```

Agregar scripts a `package.json`: `"seed": "tsx prisma/seed.ts"`, `"check:seed": "tsx scripts/check-seed.ts"`. (Nota: tsx carga `.env` vía `--env-file`? No — usar `import 'dotenv/config'`? Prisma CLI carga .env solo; para tsx: agregar PRIMERA línea `import 'dotenv/config'` en `prisma/seed.ts`, `scripts/check-seed.ts` y `scripts/check-db.ts`, e instalar `npm i dotenv` si no vino con Prisma.)

- [ ] **Step 2: Correr seed**

Run: `npm run seed` → Expected: `Seed OK`. Correrlo DOS veces → segunda vez también `Seed OK` sin duplicados.

- [ ] **Step 3: Verificación end-to-end (DB → mappers → motor)**

`scripts/check-seed.ts`:
```ts
import 'dotenv/config'
import { prisma } from '../lib/db/prisma'
import { assumptionsFromJson, productRowToEngine, scenarioConfigFromJson } from '../lib/db/mappers'
import { calcularEscenario } from '../lib/engine'

async function main() {
  const productos = await prisma.product.findMany()
  const escenarios = await prisma.scenario.findMany({ orderBy: { orden: 'asc' } })
  const set = await prisma.assumptionSet.findFirst({ where: { activo: true } })
  const admins = await prisma.user.count({ where: { role: 'ADMIN' } })
  if (productos.length !== 9) throw new Error(`productos: ${productos.length} != 9`)
  if (escenarios.length !== 13) throw new Error(`escenarios: ${escenarios.length} != 13`)
  if (!set) throw new Error('sin AssumptionSet activo')
  if (admins < 1) throw new Error('sin admin')

  const a = assumptionsFromJson(set.data)
  const prods = productos.map(productRowToEngine)
  const esperados = [75.08, 66.56, 75.08, 60.89, 62.28, 67.01, 64.02, 56.71, 62.62, 66.74, 62.68, 58.63, 53.78]
  for (let i = 0; i < 13; i++) {
    const cfg = scenarioConfigFromJson(escenarios[i].config)
    const r = calcularEscenario(cfg, a, prods)
    const delta = Math.abs(r.cuota.cuotaUSD - esperados[i])
    if (delta > 0.01) throw new Error(`Esc ${i + 1}: cuota ${r.cuota.cuotaUSD.toFixed(2)} != ${esperados[i]}`)
  }
  console.log('CHECK SEED OK: 9 productos, 13 escenarios, cuotas USD idénticas al Excel, admin presente')
}

main().finally(() => prisma.$disconnect())
```

Run: `npm run check:seed` → Expected: `CHECK SEED OK: ...`. Este check es la validación de integración del plan: si las 13 cuotas salen bien desde la DB, la cadena schema→seed→mappers→motor está entera.

- [ ] **Step 4: Suite + commit**

Run: `npm run test` → todos PASS.

```bash
git add -A && git commit -m "feat(db): seed idempotente (supuestos, 9 productos, 13 escenarios, admin) + check e2e"
```

---

### Task 4: Auth — sesión de cookie firmada + login + middleware

**Files:**
- Create: `lib/auth/password.ts`
- Create: `lib/auth/session.ts`
- Create: `lib/auth/actions.ts`
- Create: `app/login/page.tsx`
- Create: `middleware.ts`
- Test: `lib/auth/__tests__/session.test.ts`

**Interfaces:**
- Consumes: `prisma` (Task 1), `bcryptjs`, `jose`, env `AUTH_SECRET`.
- Produces:
```ts
// lib/auth/password.ts
export function hashPassword(plain: string): Promise<string>
export function verifyPassword(plain: string, hash: string): Promise<boolean>
// lib/auth/session.ts  (puro: recibe el secret, no lee env)
export interface SessionPayload { userId: string; email: string; role: 'ADMIN' | 'VIEWER' }
export function firmarSesion(p: SessionPayload, secret: string, dias?: number): Promise<string>   // JWT HS256, exp default 30 días
export function verificarSesion(token: string, secret: string): Promise<SessionPayload | null>    // inválido/expirado → null
export const SESSION_COOKIE = 'pk_session'
// lib/auth/actions.ts (server actions): login(formData) → setea cookie y redirect('/'); logout() → borra cookie y redirect('/login')
```

- [ ] **Step 1: Test que falla (sesión pura)**

`lib/auth/__tests__/session.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import { firmarSesion, verificarSesion } from '../session'
import { hashPassword, verifyPassword } from '../password'

const SECRET = 'test-secret-de-32-caracteres-minimo!!'

describe('sesión', () => {
  it('roundtrip firma → verifica', async () => {
    const token = await firmarSesion({ userId: 'u1', email: 'a@b.c', role: 'ADMIN' }, SECRET)
    const p = await verificarSesion(token, SECRET)
    expect(p).toMatchObject({ userId: 'u1', email: 'a@b.c', role: 'ADMIN' })
  })
  it('secret incorrecto → null', async () => {
    const token = await firmarSesion({ userId: 'u1', email: 'a@b.c', role: 'VIEWER' }, SECRET)
    expect(await verificarSesion(token, 'otro-secret-igual-de-largo-pero-mal!!')).toBeNull()
  })
  it('token basura → null', async () => {
    expect(await verificarSesion('no.es.jwt', SECRET)).toBeNull()
  })
})

describe('password', () => {
  it('hash y verificación', async () => {
    const h = await hashPassword('secreta123')
    expect(await verifyPassword('secreta123', h)).toBe(true)
    expect(await verifyPassword('otra', h)).toBe(false)
  })
})
```

Run: `npm run test` → Expected: FAIL módulos inexistentes.

- [ ] **Step 2: Implementar**

`lib/auth/password.ts`:
```ts
import bcrypt from 'bcryptjs'

export function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 10)
}

export function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash)
}
```

`lib/auth/session.ts`:
```ts
import { SignJWT, jwtVerify } from 'jose'

export interface SessionPayload { userId: string; email: string; role: 'ADMIN' | 'VIEWER' }
export const SESSION_COOKIE = 'pk_session'

export async function firmarSesion(p: SessionPayload, secret: string, dias = 30): Promise<string> {
  return new SignJWT({ ...p })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${dias}d`)
    .sign(new TextEncoder().encode(secret))
}

export async function verificarSesion(token: string, secret: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(secret))
    const { userId, email, role } = payload as Record<string, unknown>
    if (typeof userId !== 'string' || typeof email !== 'string' || (role !== 'ADMIN' && role !== 'VIEWER')) return null
    return { userId, email, role }
  } catch {
    return null
  }
}
```

`lib/auth/actions.ts`:
```ts
'use server'

import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/db/prisma'
import { verifyPassword } from './password'
import { firmarSesion, SESSION_COOKIE } from './session'

export async function login(_prev: { error?: string } | undefined, formData: FormData): Promise<{ error?: string }> {
  const email = String(formData.get('email') ?? '').trim().toLowerCase()
  const password = String(formData.get('password') ?? '')
  const user = await prisma.user.findUnique({ where: { email } })
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    return { error: 'Email o contraseña incorrectos' }
  }
  const token = await firmarSesion({ userId: user.id, email: user.email, role: user.role }, process.env.AUTH_SECRET!)
  const jar = await cookies()
  jar.set(SESSION_COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 30 })
  redirect('/')
}

export async function logout(): Promise<void> {
  const jar = await cookies()
  jar.delete(SESSION_COOKIE)
  redirect('/login')
}
```

`app/login/page.tsx`:
```tsx
'use client'

import { useActionState } from 'react'
import { login } from '@/lib/auth/actions'

export default function LoginPage() {
  const [state, action, pending] = useActionState(login, undefined)
  return (
    <main style={{ display: 'grid', placeItems: 'center', minHeight: '100vh' }}>
      <form action={action} style={{ display: 'grid', gap: 12, width: 320 }}>
        <h1>PULPAK Escenarios</h1>
        <input name="email" type="email" placeholder="Email" required autoComplete="username" />
        <input name="password" type="password" placeholder="Contraseña" required autoComplete="current-password" />
        {state?.error && <p style={{ color: 'crimson' }}>{state.error}</p>}
        <button disabled={pending}>{pending ? 'Entrando…' : 'Entrar'}</button>
      </form>
    </main>
  )
}
```

`middleware.ts` (raíz del repo):
```ts
import { NextResponse, type NextRequest } from 'next/server'
import { verificarSesion, SESSION_COOKIE } from '@/lib/auth/session'

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl
  if (pathname === '/login' || pathname.startsWith('/_next') || pathname.startsWith('/favicon')) {
    return NextResponse.next()
  }
  const token = req.cookies.get(SESSION_COOKIE)?.value
  const session = token ? await verificarSesion(token, process.env.AUTH_SECRET!) : null
  if (!session) {
    const url = req.nextUrl.clone()
    url.pathname = '/login'
    return NextResponse.redirect(url)
  }
  return NextResponse.next()
}

export const config = { matcher: ['/((?!api/health).*)'] }
```

(Si Next 16 canary usa otra convención de middleware — consultar `node_modules/next/dist/docs/` según AGENTS.md — adaptar manteniendo la semántica: todo protegido salvo /login y estáticos.)

- [ ] **Step 3: Verificar**

Run: `npm run test` → todos PASS (nuevos de sesión/password incluidos).
Run: `npm run build` → Expected: build OK (telemetría ya deshabilitada vía .claude/settings.json en sesiones de agente).

- [ ] **Step 4: Commit y push**

```bash
git add -A && git commit -m "feat(auth): sesión cookie firmada (jose) + login + middleware"
git push
```

---

## Al terminar

DB poblada y verificada end-to-end (cuotas desde DB = Excel), login funcionando. Siguiente: **Plan 3 — pantallas** (Escenarios, Detalle, Comparador, Supuestos con import Excel, Productos).
