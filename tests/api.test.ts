import { createServer, type Server } from 'node:http'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { useDb } from '../server/db'
import { localDb } from '../server/local-db'
import { setup } from '../server/setup'
import { handle } from '../server/app'

let server: Server
let base = ''
const ADMIN = { email: 'admin@test.dev', password: 'test-password' }

function client() {
  let cookie = ''
  return async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const res = await fetch(base + '/api' + path, {
      method,
      headers: { 'Content-Type': 'application/json', cookie, ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const set = res.headers.get('set-cookie')
    if (set) cookie = set.split(';')[0]
    return { status: res.status, data: (await res.json()) as any }
  }
}

const api = client()
let pid = 0

beforeAll(async () => {
  process.env.SESSION_SECRET = 'x'.repeat(40)
  const db = await localDb()
  await setup(db, { ADMIN_EMAIL: ADMIN.email, ADMIN_PASSWORD: ADMIN.password, ADMIN_NAME: 'Admin' })
  await setup(db, {}) // re-running must change nothing
  useDb(db)
  server = createServer(handle).listen(0)
  base = `http://localhost:${(server.address() as any).port}`
}, 60_000)

afterAll(() => void server?.close())

const history = async (q = '') => (await api('GET', `/history?project=${pid}${q}`)).data
const data = async () => (await api('GET', `/projects/${pid}/data`)).data

describe('login', () => {
  it('protects every route', async () => {
    for (const p of ['/projects', '/history', '/users', '/projects/1/data', '/reports/1'])
      expect((await client()('GET', p)).status).toBe(401)
  })
  it('refuses a wrong password, accepts the right one', async () => {
    expect((await api('POST', '/auth/login', { ...ADMIN, password: 'nope' })).data.error).toBe('bad_credentials')
    expect((await api('POST', '/auth/login', ADMIN)).data.name).toBe('Admin')
    pid = (await api('GET', '/projects')).data[0].id
  })
  it('refuses changes sent from another site', async () => {
    const r = await api('POST', '/projects', { name: 'Evil' }, { origin: 'https://evil.test' })
    expect(r.status).toBe(403)
  })
  it('blocks repeated failures', async () => {
    const c = client()
    let last
    for (let i = 0; i < 9; i++) last = await c('POST', '/auth/login', { email: 'x@test.dev', password: 'bad' })
    expect(last!.data.error).toBe('too_many_attempts')
  }, 30_000)
})

describe('scrap entries', () => {
  it('matches the Excel: 24 fabrics, 18 entries, 102 ml', async () => {
    const d = await data()
    expect(d.fabrics).toHaveLength(24)
    expect(d.entries).toHaveLength(18)
    expect(d.entries.reduce((s: number, e: any) => s + e.qty, 0)).toBe(102)
    const oldest = d.entries.at(-1)
    expect(oldest).toMatchObject({ date: '2027-01-04', of: '12', fabric: 'T00443', qty: 3 })
  })

  it('creates, edits, deletes, and undoes each step', async () => {
    const { fabrics } = await data()
    const add = await api('POST', `/projects/${pid}/entries`, { date: '2026-12-30', of: '77', fabricId: fabrics[0].id, qty: 2.5 })
    expect(add.data).toMatchObject({ date: '2026-12-30', of: '77', fabric: 'T00352', qty: 2.5 })
    const eid = add.data.id

    await api('PATCH', `/entries/${eid}`, { qty: 9 })
    await api('PATCH', `/entries/${eid}`, { qty: 9 }) // no change, no log line
    let h = await history('&entity=entry')
    expect(h.map((l: any) => l.action)).toEqual(['update', 'create'])
    expect([h[0].before.qty, h[0].after.qty, h[0].userName]).toEqual([2.5, 9, 'Admin'])

    expect((await api('POST', `/history/${h[0].id}/restore`)).status).toBe(200)
    expect((await data()).entries.find((e: any) => e.id === eid).qty).toBe(2.5)
    expect((await api('POST', `/history/${h[0].id}/restore`)).data.error).toBe('already_restored')

    const del = await api('DELETE', `/entries/${eid}`)
    expect((await data()).entries).toHaveLength(18)
    await api('POST', `/history/${del.data.logId}/restore`)
    expect((await data()).entries).toHaveLength(19)

    h = await history('&entity=entry')
    expect(h[0]).toMatchObject({ action: 'restore', restoredFrom: del.data.logId })
    const create = h.find((l: any) => l.action === 'create')
    await api('POST', `/history/${create.id}/restore`)
    expect((await data()).entries).toHaveLength(18)
  })

  it('rejects bad values', async () => {
    const { fabrics } = await data()
    const ok = { date: '2026-12-30', of: '1', fabricId: fabrics[0].id, qty: 1 }
    for (const bad of [{ qty: -1 }, { date: '2026-02-30' }, { of: ' ' }, { qty: 'a' }])
      expect((await api('POST', `/projects/${pid}/entries`, { ...ok, ...bad })).status).toBe(400)
    expect((await api('POST', `/projects/${pid}/entries`, { ...ok, fabricId: 9999 })).data.error).toBe('fabric_unavailable')
  })
})

describe('fabrics and projects', () => {
  it('keeps references unique and protects used fabrics', async () => {
    const { fabrics } = await data()
    const used = fabrics.find((f: any) => f.reference === 'T00340')
    expect((await api('POST', `/projects/${pid}/fabrics`, { reference: 't00340' })).data.error).toBe('duplicate')
    expect((await api('DELETE', `/fabrics/${used.id}`)).data.error).toBe('fabric_in_use')
    await api('PATCH', `/fabrics/${used.id}`, { active: false })
    const e = await api('POST', `/projects/${pid}/entries`, { date: '2026-12-30', of: '1', fabricId: used.id, qty: 1 })
    expect(e.data.error).toBe('fabric_unavailable')
    await api('PATCH', `/fabrics/${used.id}`, { active: true })
  })

  it('will not restore an entry whose fabric was deleted', async () => {
    const f = (await api('POST', `/projects/${pid}/fabrics`, { reference: 'TMP' })).data
    const e = (await api('POST', `/projects/${pid}/entries`, { date: '2026-12-30', of: '1', fabricId: f.id, qty: 1 })).data
    const { logId } = (await api('DELETE', `/entries/${e.id}`)).data
    const gone = (await api('DELETE', `/fabrics/${f.id}`)).data
    expect((await api('POST', `/history/${logId}/restore`)).data.error).toBe('fabric_deleted')
    // undoing the fabric's own deletion brings it back, and then its entry can come back too
    expect((await api('POST', `/history/${gone.logId}/restore`)).status).toBeLessThan(300)
    expect((await data()).fabrics.some((x: any) => x.id === f.id)).toBe(true)
    expect((await api('POST', `/history/${logId}/restore`)).status).toBeLessThan(300)
    await api('DELETE', `/entries/${e.id}`)
    await api('DELETE', `/fabrics/${f.id}`)
  })

  it('creates a project with a copied fabric list, separate from the first', async () => {
    const p = (await api('POST', '/projects', { name: 'Other', copyFabricsFrom: pid })).data
    const d = (await api('GET', `/projects/${p.id}/data`)).data
    expect([d.fabrics.length, d.entries.length]).toEqual([24, 0])
    const foreign = (await data()).fabrics[0].id
    const e = await api('POST', `/projects/${p.id}/entries`, { date: '2026-12-30', of: '1', fabricId: foreign, qty: 1 })
    expect(e.data.error).toBe('fabric_unavailable')
    await api('DELETE', `/projects/${p.id}`)
    expect((await api('GET', `/projects/${p.id}/data`)).status).toBe(404)
  })
})

describe('reports', () => {
  const report = { title: 'Q1', from: '2027-01-01', to: '2027-03-31', blocks: [{ id: 'a', type: 'kpis' }], shared: true, frozen: true }

  it('stays frozen until refreshed, or follows the data when live', async () => {
    const { id } = (await api('POST', `/projects/${pid}/reports`, report)).data
    const get = async () => (await api('GET', `/reports/${id}`)).data
    expect((await get()).snapshot).toHaveLength(18)

    const { fabrics } = await data()
    const e = (await api('POST', `/projects/${pid}/entries`, { date: '2027-02-01', of: '5', fabricId: fabrics[0].id, qty: 1 })).data
    expect((await get()).snapshot).toHaveLength(18)
    await api('PATCH', `/reports/${id}`, { title: 'Q1 bis' })
    expect((await get()).snapshot).toHaveLength(18)
    await api('PATCH', `/reports/${id}`, { refresh: true })
    expect((await get()).snapshot).toHaveLength(19)
    await api('PATCH', `/reports/${id}`, { to: '2027-01-31' })
    expect((await get()).snapshot).toHaveLength(10)
    await api('PATCH', `/reports/${id}`, { frozen: false })
    expect((await get()).snapshot).toBeNull()
    await api('DELETE', `/entries/${e.id}`)

    await api('POST', `/projects/${pid}/exports`, { format: 'pdf', title: 'Q1', from: report.from, to: report.to, reportId: id })
    const h = await history('&entity=export')
    expect(h[0]).toMatchObject({ action: 'pdf', label: 'Q1', userName: 'Admin' })
  })

  it('keeps the weeks before the period in a frozen report, for comparisons', async () => {
    const blocks = [{ id: 'a', type: 'insights', limit: 5 }, { id: 'b', type: 'chart', chart: 'change', title: '', fabrics: [], limit: 10 }]
    const { id } = (await api('POST', `/projects/${pid}/reports`, { ...report, blocks, from: '2027-03-15', to: '2027-03-28' })).data
    const { snapshot } = (await api('GET', `/reports/${id}`)).data
    expect(snapshot.filter((e: any) => e.date >= '2027-03-15')).toHaveLength(5)
    expect(snapshot.some((e: any) => e.date < '2027-03-15')).toBe(true)
    await api('DELETE', `/reports/${id}`)
  })

  it('refuses an inverted period', async () => {
    const r = await api('POST', `/projects/${pid}/reports`, { ...report, from: '2027-04-01' })
    expect(r.data.error).toBe('invalid_range')
  })

  it('hides private reports and templates from other users', async () => {
    const { id } = (await api('POST', `/projects/${pid}/reports`, { ...report, title: 'Secret', shared: false })).data
    await api('POST', '/templates', { name: 'Mine', blocks: report.blocks, shared: false })
    await api('POST', '/templates', { name: 'Ours', blocks: report.blocks, shared: true })
    await api('POST', '/users', { email: 'Two@test.dev', name: 'Two', password: 'another-pass' })

    const two = client()
    expect((await two('POST', '/auth/login', { email: 'two@test.dev', password: 'another-pass' })).status).toBe(200)
    expect((await two('GET', `/reports/${id}`)).status).toBe(404)
    expect((await two('PATCH', `/reports/${id}`, { title: 'x' })).status).toBe(404)
    expect((await two('GET', `/projects/${pid}/reports`)).data.some((r: any) => r.id === id)).toBe(false)
    expect((await two('GET', '/templates')).data.map((t: any) => t.name)).toEqual(['Ours'])
    const seen = (await two('GET', '/history')).data.map((l: any) => l.label)
    expect(seen).not.toContain('Secret')
    expect(seen).not.toContain('Mine')

    // Deactivating an account ends its session at once.
    const users = (await api('GET', '/users')).data
    await api('PATCH', `/users/${users.find((u: any) => u.name === 'Two').id}`, { active: false })
    expect((await two('GET', '/projects')).status).toBe(401)
  })

  it('keeps one account from locking itself out', async () => {
    const me = (await api('GET', '/auth/me')).data
    expect((await api('PATCH', `/users/${me.id}`, { active: false })).data.error).toBe('own_account')
  })
})
