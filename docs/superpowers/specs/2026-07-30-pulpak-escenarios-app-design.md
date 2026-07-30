# PULPAK Escenarios — App web de simulación de cuota industrial

**Fecha:** 2026-07-30 · **Estado:** aprobado por Matías (opción B)
**Fuente de verdad de los números:** `C:\Users\Usuario\OneDrive\Desktop\PULPAK Escenarios 2027\hs-cuota-stx-ppk-1-2 CORREGIDO.xlsx` (verificado celda por celda en sesión 2026-07-30).

## 1. Objetivo

Herramienta web (simulador editable + vista de presentación para gerencia) que calcula la cuota industrial ($/hora estándar) y márgenes de cualquier escenario de operación de las máquinas PPK1 (PULPAK 1, vieja) y PPK2 (PULPAK 2 = "Hita 2", nueva, pendiente de inversión USD 200K). Reemplaza y generaliza los 13 escenarios del Excel.

## 2. Stack

- Next.js (App Router) + TypeScript, deploy en Vercel.
- Postgres en Neon (free tier) + Prisma.
- Auth con sesión propia: credenciales email+password (hash bcryptjs) y cookie HttpOnly firmada con `jose`; roles `admin` y `viewer`; seed: Matías admin. (Cambio sobre el diseño original "Auth.js": Next 16 canary + next-auth beta es combinación frágil; misma UX y seguridad equivalente para tool interno.)
- Tailwind + shadcn/ui; gráficos Recharts; import de Excel con SheetJS **client-side** (el archivo no se sube al servidor).
- Idioma de la UI: español rioplatense. Moneda: ARS y USD (TC editable).

## 3. Modelo de datos (Prisma)

- **User**: email, passwordHash, role (`admin`|`viewer`).
- **AssumptionSet** (versionado, uno activo): JSON con todos los parámetros + nombre/fecha/autor. Editar crea versión nueva; los escenarios referencian una versión (default: la activa).
- **Product**: nombre, stxPPK1, stxPPK2 (horas estándar/unidad; null si la máquina no lo produce), precioARS (o precioUSD), fleteUSD, esMaple (bool).
- **Scenario**: nombre, descripción, assumptionSetId, config JSON:
  - `maquinas`: por máquina → activa sí/no, `prm` (`PRM1`|`PRM2`), y **modo**:
    - `turnosFijos`: número (pasos de 0,5) — replica los 13 legacy;
    - `porDemanda`: turnos derivados de la demanda (regla §5).
  - `estructura`: % MOI, % FCO, % AMO (default 100/100/0 — AMO excluido por decisión de Matías, cuota "caja").
  - `demanda`: lista `{productId, cantidadAnual, maquina}` (la máquina la elige el usuario por línea).
  - `rellenoMaples`: on/off (default on).

## 4. Parámetros seed (del Excel verificado — hardcodear exactos)

Tasas variables $/HHPP: MOD 22168.85376610361 (ambas máquinas).
GGF+GAS: PPK1/PRM1 18098.756923624587 · PPK1/PRM2 22801.850030047823 · PPK2/PRM1 25153.396583259444 · PPK2/PRM2 36911.12934931754.
EE: PPK1 8497.775570957403 · PPK2 10622.219463696754.
Fijos $/mes: MOI 49982672.537320584 · FCO 40623860.56962259 · AMO 5565419.871403611.
TC: 1500 ARS/USD. HC por dotación: **PPK1 = 5, PPK2 = 6**. HsMes = 165 (7,5×22). Rendimiento = 0,86.
Contexto (mostrar como nota en Supuestos): gas PRM2 = 2× PRM1 y gas PPK2 = 2,5× PPK1 son **estimaciones deliberadas** de Matías; EE PPK2 = 1,25×; PRM = "promedio mes"; PPK2 no puede operar sin la inversión (Esc con PPK2 son post-inversión).

Productos seed (STX PPK1 / PPK2 / precio ARS / flete USD): 43 (2C): 0.0126/0.01008/2396.3218598102035/0.04 · 32 (1C): 0.0063/0.00504/1460.799575875476/0.04 · 50: 0.0126/0.01008/2997.4505992690647/0.04 · 55: 0.0126/0.01008/2749.5098784/0.04 · 58: 0.0126/0.01008/6577.553768114981/0.04 · 60: 0.0126/0.01008/2918/0.04 · LAT: 0.0063/0.00504/1131/0.04 · FEDEX: 0.0063/0.00504/1610.2018115164801/0.24 · MAPLE (esMaple): 0.00252/0.0015/139.15/0.03.

Escenarios seed: los 13 del Excel (turnosFijos + estructura según pestañas 1–13; descripciones de Escenarios!B).

## 5. Motor de cálculo (`lib/engine.ts`, puro, sin IO, con tests)

Todo mensual; demanda anual ÷ 12.

1. **Horas demanda por máquina** = Σ cantidadMensual × STX(máquina asignada).
2. **Turnos** (modo porDemanda): `ceil(horas / (HC × 165 × 0,86) / 0,5) × 0,5` — redondeo hacia arriba a pasos de 0,5. Modo turnosFijos: usa el valor dado.
3. **Relleno maples** (si on): gapHoras = turnos × HC × 165 × 0,86 − horasDemanda → unidades de maple = gapHoras / STXmaple(esa máquina), **en la misma máquina**.
4. **HHPP** por máquina = turnos × HC × 165 × 0,86. HHPPtotal = Σ.
5. **Cuota $/h** = [Σₘ HHPPₘ × (MOD + GGF+GAS(m,prm) + EE(m)) + MOI×%MOI + FCO×%FCO + AMO×%AMO] / HHPPtotal. CuotaUSD = cuota/TC.
6. **Por producto**: CT = STX × cuotaUSD; margen = (precioUSD − CT − flete) × cantidad. PrecioUSD = precioARS/TC.
7. **Salidas**: cuota $ y USD, turnos y HHPP por máquina, ocupación %, maples de relleno (hs y unidades), margen por línea y total (mensual y anual), alerta si margen de maples < 0.

**Validación obligatoria (tests):** con turnosFijos y HC 5/6, los 13 escenarios deben dar (USD/h): 1→75.08 · 2→66.56 · 3→75.08 · 4→60.89 · 5→62.28 · 6→67.01 · 7→64.02 · 8→56.71 · 9→62.62 · 10→66.74 · 11→62.68 · 12→58.63 · 13→53.78 ($/h: 112618/99847/112618/91334/93418/100513/96037/85063/93935/100108/94027/87946/80675, tolerancia ±1).

## 6. Pantallas

1. **Login**.
2. **Escenarios**: tabla (nombre, cuota USD, turnos, margen anual), crear/duplicar/borrar (admin).
3. **Detalle** (`/escenarios/[id]`): specs completos — cuota $ y USD, turnos y ocupación por máquina, STX aplicados, maples de relleno, tabla de márgenes por producto, gráficos (barras margen, ocupación). Edición inline (admin) con recálculo en vivo.
4. **Comparador**: selección múltiple lado a lado; **modo presentación** (oculta controles, tipografía grande) para directorio.
5. **Supuestos**: ver/editar AssumptionSet activo (crea versión), historial, **importar Excel** (SheetJS lee las celdas conocidas de MODELO/Escenarios del formato del archivo CORREGIDO y propone diff antes de aplicar).
6. **Productos**: CRUD (admin).

## 7. Errores y bordes

- Demanda asignada a máquina inactiva → error visible en la línea.
- Producto sin STX en la máquina elegida → bloquea la línea.
- HHPP = 0 → cuota indefinida, mostrar aviso (no NaN).
- Import Excel: si una celda esperada no matchea, se rechaza el import con detalle (nunca aplicar parcial).
- Viewer: solo lectura de todo.

## 8. Fuera de alcance (v1)

Optimización automática de mezcla, multi-planta, costos de flete por destino, evaluación financiera de la inversión (VAN/TIR) — puede venir en v2.

## 9. Deploy

Repo git `pulpak-escenarios` → GitHub → Vercel (env: DATABASE_URL Neon, AUTH_SECRET). Seed por script Prisma.
