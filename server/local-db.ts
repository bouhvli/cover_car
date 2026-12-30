import { PGlite } from '@electric-sql/pglite'
import type { Db } from './db.js'

/** Embedded Postgres for local work and tests. Never imported by the deployed function. */
export async function localDb(dir?: string): Promise<Db> {
  const pg = await PGlite.create(dir)
  return {
    query: async (text, params = []) => (await pg.query(text, params as any[])).rows as any[],
    exec: async (text) => void (await pg.exec(text)),
    tx: (fn) =>
      pg.transaction((t) =>
        fn({ query: async (text, params = []) => (await t.query(text, params as any[])).rows as any[] }),
      ) as Promise<any>,
  }
}
