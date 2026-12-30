import type { Q } from './db.js'
import { ApiError, type User } from './http.js'

/**
 * Every tracked table is soft-deleted, so any logged change can be reversed by
 * writing the "before" values back. Only the columns listed here are restored.
 */
export const TRACKED = {
  entry: { table: 'entries', cols: ['date', 'of_number', 'fabric_id', 'qty', 'deleted_at'] },
  fabric: { table: 'fabrics', cols: ['reference', 'active', 'deleted_at'] },
  project: { table: 'projects', cols: ['name', 'deleted_at'] },
  template: { table: 'templates', cols: ['name', 'blocks', 'shared', 'deleted_at'] },
  report: { table: 'reports', cols: ['deleted_at'] },
} as const

export type Entity = keyof typeof TRACKED
type Row = Record<string, any>

export async function getRow(q: Q, entity: Entity, id: number): Promise<Row | null> {
  const [r] = await q.query(
    `select to_jsonb(t.*) - 'snapshot' as row from ${TRACKED[entity].table} t where id = $1 for update`,
    [id],
  )
  if (!r) return null
  if (entity === 'entry') {
    const [f] = await q.query(`select reference from fabrics where id = $1`, [r.row.fabric_id])
    r.row._fabric = f?.reference
  }
  return r.row
}

/** Row that exists and is not deleted, or a 404. */
export async function getLive(q: Q, entity: Entity, id: number): Promise<Row> {
  const row = await getRow(q, entity, id)
  if (!row || row.deleted_at) throw new ApiError(404, 'not_found')
  return row
}

function labelOf(entity: Entity, row: Row | null): string {
  if (!row) return ''
  if (entity === 'entry') return `OF ${row.of_number} / ${row._fabric}`
  return row.reference ?? row.name ?? row.title ?? ''
}

export interface LogLine {
  projectId: number | null
  entity: string
  entityId: number | null
  action: string
  label: string
  before?: Row | null
  after?: Row | null
  restoredFrom?: number
}

export async function writeLog(q: Q, user: User, l: LogLine) {
  await q.query(
    `insert into audit_log (user_id, user_name, project_id, entity, entity_id, action, label, before, after, restored_from)
     values ($1, $2, $3, $4, $5, $6, $7, $8::text::jsonb, $9::text::jsonb, $10)`,
    [
      user.id,
      user.name,
      l.projectId,
      l.entity,
      l.entityId,
      l.action,
      l.label,
      l.before ? JSON.stringify(l.before) : null,
      l.after ? JSON.stringify(l.after) : null,
      l.restoredFrom ?? null,
    ],
  )
}

const projectOf = (entity: Entity, row: Row | null): number | null =>
  entity === 'project' ? (row?.id ?? null) : (row?.project_id ?? null)

/** Logs a change made on `id`. Skips the log when nothing actually changed. */
export async function logChange(
  q: Q,
  user: User,
  entity: Entity,
  id: number,
  action: 'create' | 'update' | 'delete' | 'restore',
  before: Row | null,
  restoredFrom?: number,
) {
  const after = await getRow(q, entity, id)
  const watch = [...TRACKED[entity].cols, 'title', 'date_from', 'date_to', 'blocks', 'shared', 'frozen', 'snapshot_at']
  if (before && watch.every((c) => JSON.stringify(before[c]) === JSON.stringify(after?.[c]))) return
  await writeLog(q, user, {
    projectId: projectOf(entity, after),
    entity,
    entityId: id,
    action,
    label: labelOf(entity, action === 'delete' ? before : after),
    before,
    after,
    restoredFrom,
  })
}

/** Puts a row back to how it was before the given log line. */
export async function restore(q: Q, user: User, logId: number) {
  const [line] = await q.query(
    `select id, entity, entity_id, action, before from audit_log where id = $1 and entity_id is not null`,
    [logId],
  )
  if (!line || !(line.entity in TRACKED) || !['create', 'update', 'delete', 'restore'].includes(line.action))
    throw new ApiError(404, 'not_found')

  const entity = line.entity as Entity
  const id = line.entity_id as number
  if (entity === 'report' && line.action === 'update') throw new ApiError(409, 'not_restorable')

  const { table, cols } = TRACKED[entity]
  const current = await getRow(q, entity, id)
  if (!current) throw new ApiError(404, 'not_found')
  if ((entity === 'report' || entity === 'template') && !current.shared && current.owner_id !== user.id)
    throw new ApiError(403, 'forbidden')

  const target: Row = line.before ?? { ...current, deleted_at: current.deleted_at ?? new Date().toISOString() }

  if (cols.every((c) => JSON.stringify(current[c] ?? null) === JSON.stringify(target[c] ?? null)))
    throw new ApiError(409, 'already_restored')

  // The row must still make sense in today's data.
  if (!target.deleted_at) {
    if (entity !== 'project' && target.project_id) {
      const [p] = await q.query(`select id from projects where id = $1 and deleted_at is null`, [target.project_id])
      if (!p) throw new ApiError(409, 'project_deleted')
    }
    if (entity === 'entry') {
      const [f] = await q.query(`select id from fabrics where id = $1 and deleted_at is null for update`, [
        target.fabric_id,
      ])
      if (!f) throw new ApiError(409, 'fabric_deleted')
    }
  } else if (entity === 'fabric') {
    await assertFabricUnused(q, id)
  }

  await q.query(
    `update ${table} t set ${cols.map((c) => `${c} = r.${c}`).join(', ')}
     from jsonb_populate_record(null::${table}, $1::text::jsonb) r where t.id = $2`,
    [JSON.stringify(target), id],
  )
  await logChange(q, user, entity, id, 'restore', current, logId)
}

export async function assertFabricUnused(q: Q, id: number) {
  const [used] = await q.query(`select 1 as x from entries where fabric_id = $1 and deleted_at is null limit 1`, [id])
  if (used) throw new ApiError(409, 'fabric_in_use')
}
