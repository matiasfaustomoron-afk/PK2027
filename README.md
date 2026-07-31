# PULPAK — Simulador de cuota

Simulador de escenarios de producción y cuota horaria (USD/h) para la planta PULPAK. Permite cargar productos, supuestos (assumptions) y máquinas (PPK1/PPK2), calcular el motor de costeo por escenario, comparar escenarios entre sí e importar datos desde el Excel de referencia.

## Stack

- [Next.js 16](https://nextjs.org) (App Router) + React 19 + TypeScript
- Tailwind CSS 4
- Prisma 7 (`@prisma/adapter-pg`) sobre PostgreSQL (Neon)
- Autenticación por sesión propia (cookie firmada con `jose`, passwords con `bcryptjs`)
- Vitest para tests

## Comandos

```bash
npm install        # instala dependencias (postinstall corre "prisma generate")
npm run dev         # entorno de desarrollo (http://localhost:3000)
npm run build        # build de producción
npm run start         # levanta el build

npm run test         # corre la suite de tests (vitest run)
npm run test:watch      # tests en modo watch
npm run lint         # eslint

npm run seed         # carga escenarios/productos/supuestos base + usuario admin (usa .env)
npm run check:db       # chequea conexión a la base
npm run check:seed      # verifica que el seed se haya cargado correctamente
npm run check:data      # verifica integridad de los datos
```

Variables de entorno necesarias en `.env` (local) — ver `.env.example` si existe, o las claves usadas en `lib/db/prisma.ts`, `lib/auth/server.ts` y `prisma/seed.ts`:

- `DATABASE_URL` — connection string de PostgreSQL (Neon)
- `AUTH_SECRET` — secreto para firmar las sesiones (32+ caracteres aleatorios)
- `ADMIN_EMAIL` / `ADMIN_PASSWORD` — credenciales del usuario admin que crea el seed

## Deploy en Vercel

1. En [vercel.com](https://vercel.com), importar el repo de GitHub `PK2027`.
2. Vercel detecta automáticamente el framework (Next.js) — no hace falta tocar el build command.
3. Configurar las **Environment Variables** del proyecto en Vercel:
   - `DATABASE_URL` — connection string de la base en [Neon](https://neon.tech)
   - `AUTH_SECRET` — string aleatorio de 32+ caracteres
   - `ADMIN_EMAIL` — email del usuario admin (solo se usa para el seed)
   - `ADMIN_PASSWORD` — password del usuario admin (solo se usa para el seed)
4. Deploy.

Notas:

- El script `postinstall` corre `prisma generate` automáticamente durante el build de Vercel (install → generate → build), no requiere pasos manuales.
- El seed (`npm run seed`) se corre **una sola vez, en local**, apuntando a la base de Neon con `DATABASE_URL` en el `.env` — no se ejecuta en Vercel.
- Una vez deployada, el login se hace con `ADMIN_EMAIL` / `ADMIN_PASSWORD` (los mismos valores usados al correr el seed).
