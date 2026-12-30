import { existsSync } from 'node:fs'
import { neonDb } from '../server/db.js'
import { setup } from '../server/setup.js'

if (existsSync('.env')) process.loadEnvFile('.env')

const url = process.env.DATABASE_URL
if (!url) {
  console.error('DATABASE_URL is empty. Copy .env.example to .env and paste your Neon connection string.')
  process.exit(1)
}

const result = await setup(neonDb(url), process.env)
console.log('Tables are ready.')
if (result.seeded) console.log('AUDI 310 imported: 24 fabrics, 18 entries.')
if (result.admin) {
  console.log(`First account: ${result.admin.email}`)
  if (result.admin.generated) console.log(`Password (shown only once): ${result.admin.password}`)
} else {
  console.log('Users already exist, no account created.')
}
