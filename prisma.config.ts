import 'dotenv/config'
import { defineConfig } from 'prisma/config'

export default defineConfig({
  schema: 'prisma/schema.prisma',
  datasource: {
    // `prisma generate` (postinstall) no necesita conectarse. Con env() la config aborta
    // si DATABASE_URL no está, y eso rompía el build en Vercel, donde no hay .env.
    // Los comandos que sí necesitan la base (migrate, studio, db pull) fallan igual al
    // intentar conectar, con un error claro.
    url: process.env.DATABASE_URL ?? '',
  },
})
