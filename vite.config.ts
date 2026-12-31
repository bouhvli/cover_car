import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

/** Serves /api during development with the same code Vercel runs. */
function apiDev(): Plugin {
  return {
    name: 'api-dev',
    apply: 'serve',
    async configureServer(server) {
      if (process.env.VITEST) return
      if (existsSync('.env')) process.loadEnvFile('.env')
      if (process.env.LOCAL_DB) delete process.env.DATABASE_URL // npm run dev:local

      if (!process.env.SESSION_SECRET) {
        mkdirSync('.data', { recursive: true })
        if (!existsSync('.data/secret')) writeFileSync('.data/secret', randomBytes(32).toString('hex'))
        process.env.SESSION_SECRET = readFileSync('.data/secret', 'utf8')
      }

      if (!process.env.DATABASE_URL) {
        mkdirSync('.data', { recursive: true })
        const { useDb } = await server.ssrLoadModule('/server/db.ts')
        const { localDb } = await server.ssrLoadModule('/server/local-db.ts')
        const { setup } = await server.ssrLoadModule('/server/setup.ts')
        const db = await localDb('.data/pg')
        const { admin } = await setup(db, process.env)
        useDb(db)
        server.config.logger.info('\n  No DATABASE_URL: using the local database in .data/pg')
        if (admin)
          server.config.logger.info(
            `  First account: ${admin.email}${admin.generated ? `  password (shown only once): ${admin.password}` : ''}\n`,
          )
      }

      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/')) return next()
        try {
          const { handle } = await server.ssrLoadModule('/server/app.ts')
          await handle(req, res)
        } catch (e) {
          next(e)
        }
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), apiDev()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: { chunkSizeWarningLimit: 1200 },
  test: { include: ['tests/**/*.test.ts'] },
} as any)
