import { neon, Pool } from '@neondatabase/serverless'

export interface Q {
  query<T = any>(text: string, params?: unknown[]): Promise<T[]>
}

export interface Db extends Q {
  /** Runs several statements without parameters (schema only). */
  exec(text: string): Promise<void>
  tx<T>(fn: (q: Q) => Promise<T>): Promise<T>
}

/** Neon: single reads go over HTTP, transactions over a short-lived WebSocket. */
export function neonDb(url: string): Db {
  const sql = neon(url)

  async function withClient<T>(fn: (q: Q) => Promise<T>): Promise<T> {
    const pool = new Pool({ connectionString: url, max: 1 })
    try {
      const client = await pool.connect()
      try {
        return await fn({
          query: async (text, params) => (await client.query(text, params as any[])).rows as any[],
        })
      } finally {
        client.release()
      }
    } finally {
      await pool.end()
    }
  }

  return {
    query: async (text, params = []) => (await sql.query(text, params as any[])) as any[],
    exec: (text) => withClient(async (q) => void (await q.query(text))),
    tx: (fn) =>
      withClient(async (q) => {
        await q.query('BEGIN')
        try {
          const result = await fn(q)
          await q.query('COMMIT')
          return result
        } catch (e) {
          await q.query('ROLLBACK').catch(() => {})
          throw e
        }
      }),
  }
}

const holder = globalThis as unknown as { __scrapDb?: Db }

/** Used by the local dev server and the tests to plug in the embedded database. */
export function useDb(db: Db) {
  holder.__scrapDb = db
}

export function getDb(): Db {
  if (!holder.__scrapDb) {
    const url = process.env.DATABASE_URL
    if (!url) throw new Error('DATABASE_URL is not set')
    holder.__scrapDb = neonDb(url)
  }
  return holder.__scrapDb
}
