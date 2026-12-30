import type { IncomingMessage, ServerResponse } from 'node:http'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { getDb, type Q } from './db.js'
import { ApiError, currentUser, endSession, parse, readBody, send, startSession, type Ctx, type User } from './http.js'
import { assertFabricUnused, getLive, logChange, restore, writeLog } from './audit.js'

// ---- input rules ----

const isoDate = z.iso.date().refine((d) => d >= '2000-01-01' && d <= '2099-12-31')
const text = (max: number) => z.string().trim().min(1).max(max)
const id = z.number().int().positive()
const password = z.string().min(8).max(72)

const entryFields = z.object({
  date: isoDate,
  of: text(40),
  fabricId: id,
  qty: z
    .number()
    .min(0)
    .max(1_000_000)
    .transform((n) => Math.round(n * 1000) / 1000),
})

const refs = z.array(z.string().max(60)).max(500)
const block = z.discriminatedUnion('type', [
  z.object({ id: z.string().max(40), type: z.literal('heading'), text: z.string().max(300), level: z.union([z.literal(1), z.literal(2)]) }),
  z.object({ id: z.string().max(40), type: z.literal('text'), text: z.string().max(10_000) }),
  z.object({ id: z.string().max(40), type: z.literal('kpis') }),
  z.object({ id: z.string().max(40), type: z.literal('insights'), limit: z.number().int().min(0).max(20) }),
  z.object({ id: z.string().max(40), type: z.literal('pagebreak') }),
  z.object({
    id: z.string().max(40),
    type: z.literal('chart'),
    chart: z.enum(['share', 'pareto', 'trend', 'of', 'change', 'multiples', 'cumulative', 'severity', 'ofFabric', 'weekday']),
    title: z.string().max(200),
    fabrics: refs,
    limit: z.number().int().min(0).max(100),
  }),
  z.object({
    id: z.string().max(40),
    type: z.literal('table'),
    source: z.enum(['ranking', 'of', 'weekly', 'entries', 'change', 'ofFabric', 'weekday']),
    title: z.string().max(200),
    columns: z.array(z.string().max(30)).max(20),
    fabrics: refs,
    limit: z.number().int().min(0).max(5000),
  }),
])
const blocks = z.array(block).max(100)

const reportFields = z.object({
  title: text(200),
  from: isoDate,
  to: isoDate,
  blocks,
  shared: z.boolean(),
  frozen: z.boolean(),
})

// ---- shared SQL ----

const ENTRY_COLS = `e.id, to_char(e.date, 'YYYY-MM-DD') as date, e.of_number as "of", e.fabric_id as "fabricId",
  f.reference as fabric, e.qty::float8 as qty`

const REPORT_COLS = `r.id, r.project_id as "projectId", r.title, to_char(r.date_from, 'YYYY-MM-DD') as "from",
  to_char(r.date_to, 'YYYY-MM-DD') as "to", r.shared, r.frozen, r.snapshot_at as "snapshotAt",
  r.owner_id as "ownerId", u.name as "ownerName", r.created_at as "createdAt", r.updated_at as "updatedAt"`

async function liveProject(q: Q, projectId: number) {
  return getLive(q, 'project', projectId)
}

/** The fabric must be in the same project, and usable (unless the row already had it). */
async function checkFabric(q: Q, projectId: number, fabricId: number, already?: number) {
  const [f] = await q.query(
    `select active from fabrics where id = $1 and project_id = $2 and deleted_at is null for share`,
    [fabricId, projectId],
  )
  if (!f || (!f.active && fabricId !== already)) throw new ApiError(409, 'fabric_unavailable')
}

/**
 * Copies the numbers of the period into the report so later edits do not change it.
 * Also keeps the stretch just before (same length, 8 weeks at least), which the comparisons need.
 */
async function takeSnapshot(q: Q, reportId: number) {
  await q.query(
    `update reports r set snapshot_at = now(), snapshot = coalesce((
       select jsonb_agg(jsonb_build_object('id', e.id, 'date', e.date, 'of', e.of_number, 'fabricId', e.fabric_id,
         'fabric', f.reference, 'qty', e.qty) order by e.date, e.id)
       from entries e join fabrics f on f.id = e.fabric_id
       where e.project_id = r.project_id and e.deleted_at is null and e.date <= r.date_to
         and e.date >= r.date_from - (greatest(r.date_to - r.date_from + 1, 56) + 7)
     ), '[]'::jsonb) where r.id = $1`,
    [reportId],
  )
}

async function loadReport(q: Q, reportId: number, user: User) {
  const [r] = await q.query(
    `select ${REPORT_COLS}, r.blocks, r.snapshot from reports r join users u on u.id = r.owner_id
     where r.id = $1 and r.deleted_at is null and (r.shared or r.owner_id = $2)`,
    [reportId, user.id],
  )
  if (!r) throw new ApiError(404, 'not_found')
  return r
}

const ownOrShared = (row: any, user: User) => {
  if (!row.shared && row.owner_id !== user.id) throw new ApiError(404, 'not_found')
}

// ---- routes ----

type Handler = (c: Ctx) => Promise<unknown>
const routes: [method: string, pattern: RegExp, handler: Handler][] = []
const on = (method: string, path: string, handler: Handler) =>
  routes.push([method, new RegExp('^' + path.replace(/:id/g, '(\\d{1,9})') + '$'), handler])

const db = () => getDb()

on('GET', '/auth/me', async ({ user }) => user)

on('PATCH', '/auth/me', async ({ user, body }) => {
  const b = parse(z.object({ name: text(80).optional(), lang: z.enum(['fr', 'en', 'es']).optional() }), body)
  const [u] = await db().query(
    `update users set name = coalesce($1, name), lang = coalesce($2, lang) where id = $3 returning id, email, name, lang`,
    [b.name ?? null, b.lang ?? null, user.id],
  )
  return u
})

on('GET', '/projects', () =>
  db().query(`select id, name from projects where deleted_at is null order by lower(name)`),
)

on('POST', '/projects', async ({ user, body }) => {
  const b = parse(z.object({ name: text(80), copyFabricsFrom: id.nullish() }), body)
  return db().tx(async (q) => {
    const [p] = await q.query(`insert into projects (name, created_by) values ($1, $2) returning id, name`, [
      b.name,
      user.id,
    ])
    if (b.copyFabricsFrom) {
      await liveProject(q, b.copyFabricsFrom)
      await q.query(
        `insert into fabrics (project_id, reference, active)
         select $1::int, reference, active from fabrics where project_id = $2 and deleted_at is null order by id`,
        [p.id, b.copyFabricsFrom],
      )
    }
    await logChange(q, user, 'project', p.id, 'create', null)
    return p
  })
})

on('PATCH', '/projects/:id', async ({ user, params: [pid], body }) => {
  const b = parse(z.object({ name: text(80) }), body)
  return db().tx(async (q) => {
    const before = await liveProject(q, pid)
    const [p] = await q.query(`update projects set name = $1 where id = $2 returning id, name`, [b.name, pid])
    await logChange(q, user, 'project', pid, 'update', before)
    return p
  })
})

on('DELETE', '/projects/:id', async ({ user, params: [pid] }) =>
  db().tx(async (q) => {
    const before = await liveProject(q, pid)
    await q.query(`update projects set deleted_at = now() where id = $1`, [pid])
    await logChange(q, user, 'project', pid, 'delete', before)
  }),
)

on('GET', '/projects/:id/data', async ({ params: [pid] }) => {
  const [p] = await db().query(`select id from projects where id = $1 and deleted_at is null`, [pid])
  if (!p) throw new ApiError(404, 'not_found')
  const [fabrics, entries] = await Promise.all([
    db().query(`select id, reference, active from fabrics where project_id = $1 and deleted_at is null order by id`, [pid]),
    db().query(
      `select ${ENTRY_COLS} from entries e join fabrics f on f.id = e.fabric_id
       where e.project_id = $1 and e.deleted_at is null order by e.date desc, e.id desc`,
      [pid],
    ),
  ])
  return { fabrics, entries }
})

const entryById = async (q: Q, eid: number) =>
  (await q.query(`select ${ENTRY_COLS} from entries e join fabrics f on f.id = e.fabric_id where e.id = $1`, [eid]))[0]

on('POST', '/projects/:id/entries', async ({ user, params: [pid], body }) => {
  const b = parse(entryFields, body)
  return db().tx(async (q) => {
    await liveProject(q, pid)
    await checkFabric(q, pid, b.fabricId)
    const [e] = await q.query(
      `insert into entries (project_id, date, of_number, fabric_id, qty, created_by)
       values ($1, $2::text::date, $3, $4, $5, $6) returning id`,
      [pid, b.date, b.of, b.fabricId, b.qty, user.id],
    )
    await logChange(q, user, 'entry', e.id, 'create', null)
    return entryById(q, e.id)
  })
})

on('PATCH', '/entries/:id', async ({ user, params: [eid], body }) => {
  const b = parse(entryFields.partial(), body)
  return db().tx(async (q) => {
    const before = await getLive(q, 'entry', eid)
    if (b.fabricId) await checkFabric(q, before.project_id, b.fabricId, before.fabric_id)
    await q.query(
      `update entries set date = coalesce($1::text::date, date), of_number = coalesce($2, of_number),
         fabric_id = coalesce($3, fabric_id), qty = coalesce($4, qty) where id = $5`,
      [b.date ?? null, b.of ?? null, b.fabricId ?? null, b.qty ?? null, eid],
    )
    await logChange(q, user, 'entry', eid, 'update', before)
    return entryById(q, eid)
  })
})

/** The log line just written, so the page can offer to undo it. */
const lastLog = async (q: Q, entity: 'entry' | 'fabric', id: number): Promise<number> =>
  (await q.query(`select max(id)::int as id from audit_log where entity = $1 and entity_id = $2`, [entity, id]))[0].id

on('DELETE', '/entries/:id', async ({ user, params: [eid] }) =>
  db().tx(async (q) => {
    const before = await getLive(q, 'entry', eid)
    await q.query(`update entries set deleted_at = now() where id = $1`, [eid])
    await logChange(q, user, 'entry', eid, 'delete', before)
    return { logId: await lastLog(q, 'entry', eid) }
  }),
)

on('POST', '/projects/:id/fabrics', async ({ user, params: [pid], body }) => {
  const b = parse(z.object({ reference: text(60) }), body)
  return db().tx(async (q) => {
    await liveProject(q, pid)
    const [f] = await q.query(
      `insert into fabrics (project_id, reference) values ($1, $2) returning id, reference, active`,
      [pid, b.reference],
    )
    await logChange(q, user, 'fabric', f.id, 'create', null)
    return f
  })
})

on('PATCH', '/fabrics/:id', async ({ user, params: [fid], body }) => {
  const b = parse(z.object({ reference: text(60).optional(), active: z.boolean().optional() }), body)
  return db().tx(async (q) => {
    const before = await getLive(q, 'fabric', fid)
    const [f] = await q.query(
      `update fabrics set reference = coalesce($1, reference), active = coalesce($2, active)
       where id = $3 returning id, reference, active`,
      [b.reference ?? null, b.active ?? null, fid],
    )
    await logChange(q, user, 'fabric', fid, 'update', before)
    return f
  })
})

on('DELETE', '/fabrics/:id', async ({ user, params: [fid] }) =>
  db().tx(async (q) => {
    const before = await getLive(q, 'fabric', fid)
    await assertFabricUnused(q, fid)
    await q.query(`update fabrics set deleted_at = now() where id = $1`, [fid])
    await logChange(q, user, 'fabric', fid, 'delete', before)
    return { logId: await lastLog(q, 'fabric', fid) }
  }),
)

// templates

const TEMPLATE_COLS = `t.id, t.name, t.blocks, t.shared, t.owner_id as "ownerId", u.name as "ownerName"`

on('GET', '/templates', ({ user }) =>
  db().query(
    `select ${TEMPLATE_COLS} from templates t join users u on u.id = t.owner_id
     where t.deleted_at is null and (t.shared or t.owner_id = $1) order by lower(t.name)`,
    [user.id],
  ),
)

on('POST', '/templates', async ({ user, body }) => {
  const b = parse(z.object({ name: text(120), blocks, shared: z.boolean() }), body)
  return db().tx(async (q) => {
    const [t] = await q.query(
      `insert into templates (name, blocks, shared, owner_id) values ($1, $2::text::jsonb, $3, $4) returning id`,
      [b.name, JSON.stringify(b.blocks), b.shared, user.id],
    )
    await logChange(q, user, 'template', t.id, 'create', null)
    return t
  })
})

on('PATCH', '/templates/:id', async ({ user, params: [tid], body }) => {
  const b = parse(z.object({ name: text(120), blocks, shared: z.boolean() }).partial(), body)
  return db().tx(async (q) => {
    const before = await getLive(q, 'template', tid)
    ownOrShared(before, user)
    // Only its author can make a shared template private.
    if (b.shared === false && before.owner_id !== user.id) throw new ApiError(403, 'forbidden')
    await q.query(
      `update templates set name = coalesce($1, name), blocks = coalesce($2::text::jsonb, blocks),
         shared = coalesce($3, shared) where id = $4`,
      [b.name ?? null, b.blocks ? JSON.stringify(b.blocks) : null, b.shared ?? null, tid],
    )
    await logChange(q, user, 'template', tid, 'update', before)
  })
})

on('DELETE', '/templates/:id', async ({ user, params: [tid] }) =>
  db().tx(async (q) => {
    const before = await getLive(q, 'template', tid)
    ownOrShared(before, user)
    await q.query(`update templates set deleted_at = now() where id = $1`, [tid])
    await logChange(q, user, 'template', tid, 'delete', before)
  }),
)

// reports

on('GET', '/projects/:id/reports', ({ user, params: [pid] }) =>
  db().query(
    `select ${REPORT_COLS} from reports r join users u on u.id = r.owner_id
     where r.project_id = $1 and r.deleted_at is null and (r.shared or r.owner_id = $2) order by r.updated_at desc`,
    [pid, user.id],
  ),
)

on('GET', '/reports/:id', ({ user, params: [rid] }) => loadReport(db(), rid, user))

on('POST', '/projects/:id/reports', async ({ user, params: [pid], body }) => {
  const b = parse(reportFields, body)
  if (b.to < b.from) throw new ApiError(400, 'invalid_range')
  return db().tx(async (q) => {
    await liveProject(q, pid)
    const [r] = await q.query(
      `insert into reports (project_id, title, date_from, date_to, blocks, shared, frozen, owner_id)
       values ($1, $2, $3::text::date, $4::text::date, $5::text::jsonb, $6, $7, $8) returning id`,
      [pid, b.title, b.from, b.to, JSON.stringify(b.blocks), b.shared, b.frozen, user.id],
    )
    if (b.frozen) await takeSnapshot(q, r.id)
    await logChange(q, user, 'report', r.id, 'create', null)
    return r
  })
})

on('PATCH', '/reports/:id', async ({ user, params: [rid], body }) => {
  const b = parse(reportFields.partial().extend({ refresh: z.boolean().optional() }), body)
  return db().tx(async (q) => {
    const before = await getLive(q, 'report', rid)
    ownOrShared(before, user)
    if (b.shared === false && before.owner_id !== user.id) throw new ApiError(403, 'forbidden')
    const from = b.from ?? before.date_from
    const to = b.to ?? before.date_to
    const frozen = b.frozen ?? before.frozen
    if (to < from) throw new ApiError(400, 'invalid_range')
    await q.query(
      `update reports set title = coalesce($1, title), date_from = $2::text::date, date_to = $3::text::date,
         blocks = coalesce($4::text::jsonb, blocks), shared = coalesce($5, shared), frozen = $6, updated_at = now()
       where id = $7`,
      [b.title ?? null, from, to, b.blocks ? JSON.stringify(b.blocks) : null, b.shared ?? null, frozen, rid],
    )
    if (!frozen) await q.query(`update reports set snapshot = null, snapshot_at = null where id = $1`, [rid])
    else if (b.refresh || !before.frozen || from !== before.date_from || to !== before.date_to)
      await takeSnapshot(q, rid)
    await logChange(q, user, 'report', rid, 'update', before)
    return loadReport(q, rid, user)
  })
})

on('DELETE', '/reports/:id', async ({ user, params: [rid] }) =>
  db().tx(async (q) => {
    const before = await getLive(q, 'report', rid)
    ownOrShared(before, user)
    await q.query(`update reports set deleted_at = now() where id = $1`, [rid])
    await logChange(q, user, 'report', rid, 'delete', before)
  }),
)

/** Files are built in the browser; this records who generated what, and when. */
on('POST', '/projects/:id/exports', async ({ user, params: [pid], body }) => {
  const b = parse(
    z.object({ format: z.enum(['pdf', 'xlsx']), title: text(200), from: isoDate, to: isoDate, reportId: id.nullish() }),
    body,
  )
  await db().tx(async (q) => {
    await liveProject(q, pid)
    if (b.reportId) ownOrShared(await getLive(q, 'report', b.reportId), user)
    await writeLog(q, user, {
      projectId: pid,
      entity: 'export',
      entityId: b.reportId ?? null,
      action: b.format,
      label: b.title,
      after: { date_from: b.from, date_to: b.to },
    })
  })
})

// history

on('GET', '/history', async ({ user, query }) => {
  const num = (k: string) => (/^\d{1,15}$/.test(query.get(k) ?? '') ? Number(query.get(k)) : null)
  const day = (k: string) => (isoDate.safeParse(query.get(k)).success ? query.get(k) : null)
  const entity = query.get('entity') || null
  const zone = /^[\w+\-/]{1,60}$/.test(query.get('tz') ?? '') ? query.get('tz') : 'UTC'
  return db().query(
    `select l.id::float8 as id, l.at, l.user_name as "userName", l.entity, l.entity_id as "entityId", l.action, l.label,
       l.before - 'blocks' as before, l.after - 'blocks' as after, l.restored_from::float8 as "restoredFrom",
       (l.before -> 'blocks') is distinct from (l.after -> 'blocks') as "contentChanged", p.name as "projectName"
     from audit_log l
     left join projects p on p.id = l.project_id
     left join reports r on l.entity in ('report', 'export') and r.id = l.entity_id
     left join templates t on l.entity = 'template' and t.id = l.entity_id
     where ($1::int is null or l.project_id = $1 or l.project_id is null)
       and ($2::text is null or l.entity = $2)
       and ($3::int is null or l.user_id = $3)
       and ($4::text is null or (l.at at time zone $8)::date >= $4::text::date)
       and ($5::text is null or (l.at at time zone $8)::date <= $5::text::date)
       and ($6::bigint is null or l.id < $6)
       and (r.id is null or r.shared or r.owner_id = $7)
       and (t.id is null or t.shared or t.owner_id = $7)
     order by l.id desc limit 51`,
    [num('project'), entity, num('user'), day('from'), day('to'), num('cursor'), user.id, zone],
  )
})

on('POST', '/history/:id/restore', async ({ user, params: [logId] }) =>
  db().tx((q) => restore(q, user, logId)),
)

// users

on('GET', '/users', () =>
  db().query(`select id, email, name, active, created_at as "createdAt" from users order by lower(name)`),
)

on('POST', '/users', async ({ user, body }) => {
  const b = parse(z.object({ email: z.email().max(200), name: text(80), password }), body)
  const hash = await bcrypt.hash(b.password, 11)
  return db().tx(async (q) => {
    const [u] = await q.query(
      `insert into users (email, name, password_hash, lang) values (lower($1), $2, $3, $4) returning id, email, name, active`,
      [b.email, b.name, hash, user.lang],
    )
    await writeLog(q, user, { projectId: null, entity: 'user', entityId: u.id, action: 'create', label: u.name })
    return u
  })
})

on('PATCH', '/users/:id', async ({ user, params: [uid], body }) => {
  const b = parse(z.object({ active: z.boolean().optional(), password: password.optional() }), body)
  if (uid === user.id) throw new ApiError(409, 'own_account')
  const hash = b.password ? await bcrypt.hash(b.password, 11) : null
  await db().tx(async (q) => {
    const [u] = await q.query(
      `update users set active = coalesce($1, active), password_hash = coalesce($2, password_hash),
         token_version = token_version + 1 where id = $3 returning id, name, active`,
      [b.active ?? null, hash, uid],
    )
    if (!u) throw new ApiError(404, 'not_found')
    const action = hash ? 'password' : u.active ? 'activate' : 'deactivate'
    await writeLog(q, user, { projectId: null, entity: 'user', entityId: uid, action, label: u.name })
  })
})

// ---- login (no session yet) ----

const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 11)

async function login(req: IncomingMessage, res: ServerResponse, body: unknown) {
  const b = parse(z.object({ email: z.string().trim().max(200), password: z.string().max(200) }), body)
  const email = b.email.toLowerCase()
  const ip = String(req.headers['x-real-ip'] ?? req.socket?.remoteAddress ?? '')
  const keys = [`${email}|${ip}`, ip]
  const [pair, address] = await Promise.all(
    keys.map(async (k) => {
      const [r] = await db().query(
        `select count(*)::int as n from login_failures where key = $1 and at > now() - interval '15 minutes'`,
        [k],
      )
      return r.n as number
    }),
  )
  if (pair >= 8 || address >= 40) throw new ApiError(429, 'too_many_attempts')

  const [u] = await db().query(
    `select id, email, name, lang, password_hash, token_version from users where email = $1 and active`,
    [email],
  )
  const ok = await bcrypt.compare(b.password, u?.password_hash ?? DUMMY_HASH)
  if (!u || !ok) {
    await db().query(`insert into login_failures (key) values ($1), ($2)`, keys)
    throw new ApiError(401, 'bad_credentials')
  }
  await db().query(`delete from login_failures where key = $1 or at < now() - interval '1 day'`, [keys[0]])
  await startSession(res, u.id, u.token_version)
  return { id: u.id, email: u.email, name: u.name, lang: u.lang }
}

async function changePassword(res: ServerResponse, user: User, body: unknown) {
  const b = parse(z.object({ current: z.string().max(200), next: password }), body)
  const [u] = await db().query(`select password_hash from users where id = $1`, [user.id])
  if (!(await bcrypt.compare(b.current, u.password_hash))) throw new ApiError(400, 'wrong_password')
  const [n] = await db().query(
    `update users set password_hash = $1, token_version = token_version + 1 where id = $2 returning token_version`,
    [await bcrypt.hash(b.next, 11), user.id],
  )
  await startSession(res, user.id, n.token_version) // signs out the other devices, keeps this one
}

// ---- entry point, shared by Vercel and the local dev server ----

export async function handle(req: IncomingMessage, res: ServerResponse) {
  try {
    const url = new URL(req.url ?? '/', 'http://localhost')
    const rewritten = url.searchParams.get('__path')
    const path = rewritten !== null ? '/' + rewritten : url.pathname.replace(/^\/api/, '')
    const method = req.method ?? 'GET'

    if (method !== 'GET') {
      const origin = req.headers.origin
      if (origin && new URL(origin).host !== (req.headers['x-forwarded-host'] ?? req.headers.host))
        throw new ApiError(403, 'forbidden')
    }

    if (method === 'POST' && path === '/auth/login') return send(res, 200, await login(req, res, await readBody(req)))
    if (method === 'POST' && path === '/auth/logout') {
      endSession(res)
      return send(res, 200, null)
    }

    const user = await currentUser(req)
    if (method === 'POST' && path === '/auth/password')
      return send(res, 200, await changePassword(res, user, await readBody(req)))

    for (const [m, pattern, handler] of routes) {
      const match = m === method && pattern.exec(path)
      if (!match) continue
      const body = method === 'GET' ? undefined : await readBody(req)
      const params = match.slice(1).map(Number)
      return send(res, 200, await handler({ user, params, query: url.searchParams, body }))
    }
    throw new ApiError(404, 'not_found')
  } catch (e: any) {
    if (e instanceof ApiError) return send(res, e.status, { error: e.code })
    if (e?.code === '23505') return send(res, 409, { error: 'duplicate' })
    console.error(e)
    send(res, 500, { error: 'server' })
  }
}
