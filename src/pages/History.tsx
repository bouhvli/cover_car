import { useCallback, useEffect, useState } from 'react'
import { useApp } from '../app'
import type { LogLine } from '../lib/types'
import { api, codeOf } from '../lib/api'
import { errorText, hasKey, type Fmt, type Key, type T } from '../lib/i18n'
import { DateInput, Dialog, Field, PieceSwitch } from '../components/ui'

const PAGE = 50
const FIELDS: [column: string, label: Key][] = [
  ['date', 'date'],
  ['of_number', 'of'],
  ['_fabric', 'fabric'],
  ['qty', 'qtyNok'],
  ['reference', 'reference'],
  ['name', 'name'],
  ['title', 'title'],
  ['active', 'active'],
  ['date_from', 'from'],
  ['date_to', 'to'],
  ['shared', 'shared'],
  ['frozen', 'freeze'],
]

const show = (v: unknown, t: T, fmt: Fmt) =>
  typeof v === 'boolean' ? t(v ? 'yes' : 'no') : typeof v === 'number' ? fmt.num(v) : /^\d{4}-\d\d-\d\d$/.test(String(v)) ? fmt.date(String(v)) : String(v ?? '-')

const canRestore = (l: LogLine) =>
  ['entry', 'fabric', 'project', 'template', 'report'].includes(l.entity) &&
  ['create', 'update', 'delete', 'restore'].includes(l.action) &&
  !(l.entity === 'report' && l.action === 'update')

export function History() {
  const { t, fmt, project, reload, reloadProjects, toast } = useApp()
  const [lines, setLines] = useState<LogLine[]>()
  const [more, setMore] = useState(false)
  const [error, setError] = useState('')
  const [users, setUsers] = useState<{ id: number; name: string }[]>([])
  const [filter, setFilter] = useState({ scope: 'project', entity: '', user: '', from: '', to: '' })
  const [asking, setAsking] = useState<LogLine>()

  const load = useCallback(async (cursor?: number) => {
    const q = new URLSearchParams({ tz: Intl.DateTimeFormat().resolvedOptions().timeZone })
    if (filter.scope === 'project' && project.id) q.set('project', String(project.id))
    for (const k of ['entity', 'user', 'from', 'to'] as const) if (filter[k]) q.set(k, filter[k])
    if (cursor) q.set('cursor', String(cursor))
    try {
      const got = await api<LogLine[]>('GET', '/history?' + q)
      setMore(got.length > PAGE)
      const page = got.slice(0, PAGE)
      setLines((old) => (cursor ? [...(old ?? []), ...page] : page))
      setError('')
    } catch (e) {
      setError(codeOf(e))
    }
  }, [filter, project.id])
  useEffect(() => void load(), [load])
  useEffect(() => { api('GET', '/users').then(setUsers, () => {}) }, [])

  const set = (patch: Partial<typeof filter>) => setFilter({ ...filter, ...patch })
  const word = (prefix: 'a_' | 'e_', k: string) => (hasKey(prefix + k) ? t((prefix + k) as Key) : k)

  return (
    <>
      <div className="head"><h1>{t('history')}</h1></div>
      <div className="filterbar" role="search">
        <PieceSwitch
          label={t('project')} height={50} pad={0.75} value={filter.scope} onChange={(scope) => set({ scope })}
          options={[{ value: 'project', text: t('thisProject'), width: 118 }, { value: 'all', text: t('allProjects'), width: 156 }]}
        />
        <Field label={t('what')} className={filter.entity && 'on'}>
          <select value={filter.entity} onChange={(e) => set({ entity: e.target.value })}>
            <option value="">{t('all')}</option>
            {['entry', 'fabric', 'report', 'export', 'template', 'project', 'user'].map((k) => <option key={k} value={k}>{word('e_', k)}</option>)}
          </select>
        </Field>
        <Field label={t('who')} className={filter.user && 'on'}>
          <select value={filter.user} onChange={(e) => set({ user: e.target.value })}>
            <option value="">{t('all')}</option>
            {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </Field>
        <Field label={t('from')} className={filter.from && 'on'}><DateInput optional value={filter.from} onCommit={(from) => set({ from })} /></Field>
        <Field label={t('to')} className={filter.to && 'on'}><DateInput optional value={filter.to} onCommit={(to) => set({ to })} /></Field>
      </div>
      {(filter.entity || filter.user || filter.from || filter.to) && (
        <div className="found"><button className="link" onClick={() => set({ entity: '', user: '', from: '', to: '' })}>{t('clearFilters')}</button></div>
      )}
      {error && <p className="error" role="alert">{errorText(t, error)}</p>}
      <section className="panel">
        {!lines ? !error && <p className="empty" role="status">{t('loading')}</p> : !lines.length ? <p className="empty">{t('noHistory')}</p> : (
          <div className="scroll"><table className="cards">
            <thead>
              <tr><th scope="col">{t('when')}</th><th scope="col">{t('who')}</th><th scope="col">{t('action')}</th><th scope="col">{t('what')}</th><th scope="col">{t('details')}</th><th><span className="sr">{t('restore')}</span></th></tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.id}>
                  <td style={{ whiteSpace: 'nowrap' }}>{fmt.dateTime(l.at)}</td>
                  <td>{l.userName}</td>
                  <td>{word('a_', l.action)}</td>
                  <td>{word('e_', l.entity)} <strong>{l.label}</strong>{filter.scope === 'all' && l.projectName && l.entity !== 'project' && <span className="muted"> ({l.projectName})</span>}</td>
                  <td className="small"><Details line={l} /></td>
                  <td className="num">{canRestore(l) && <button className="btn" onClick={() => setAsking(l)}>{t(l.action === 'create' ? 'undoCreate' : 'restore')}</button>}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
        {more && lines && <div className="empty"><button className="btn" onClick={() => load(lines.at(-1)!.id)}>{t('showMore')}</button></div>}
      </section>
      {asking && (
        <Dialog
          title={t(asking.action === 'create' ? 'undoCreateAsk' : 'restoreAsk')} submit={t(asking.action === 'create' ? 'delete' : 'restore')} danger={asking.action === 'create'} onClose={() => setAsking(undefined)}
          onSubmit={async () => {
            await api('POST', `/history/${asking.id}/restore`)
            toast({ text: t('restored') })
            await Promise.all([load(), reload().catch(() => {}), reloadProjects()])
          }}
        >
          <p>{fmt.dateTime(asking.at)}, {asking.userName}: {word('a_', asking.action)}, {word('e_', asking.entity)} <strong>{asking.label}</strong></p>
          <Details line={asking} />
          <p className="muted small">{t(asking.action === 'create' ? 'undoCreateHelp' : 'restoreHelp')}</p>
        </Dialog>
      )}
    </>
  )
}

function Details({ line: l }: { line: LogLine }) {
  const { t, fmt } = useApp()
  const { before, after } = l
  const deleted = !!after?.deleted_at && !before?.deleted_at
  const revived = !!before?.deleted_at && !after?.deleted_at
  const out: { label: string; old?: string; value: string }[] = []
  for (const [col, key] of FIELDS) {
    const row = after ?? before
    if (!row || !(col in row)) continue
    if (!before || deleted || revived || l.entity === 'export') {
      if (['entry', 'export'].includes(l.entity) || (l.entity === 'report' && col.startsWith('date'))) out.push({ label: t(key), value: show(row[col], t, fmt) })
    } else if (JSON.stringify(before[col]) !== JSON.stringify(after?.[col])) {
      out.push({ label: t(key), old: show(before[col], t, fmt), value: show(after?.[col], t, fmt) })
    }
  }
  if (l.action === 'restore' && (deleted || revived)) out.unshift({ label: t('action'), value: t(deleted ? 'a_delete' : 'restored') })
  if (l.action === 'update' && before?.snapshot_at && after?.snapshot_at && before.snapshot_at !== after.snapshot_at) out.push({ label: t('e_report'), value: t('refreshed') })
  if (l.action === 'update' && l.contentChanged) out.push({ label: t('tableContent'), value: t('a_update') })
  if (!out.length) return null
  return (
    <ul>
      {out.map((o, i) => (
        <li key={i}><span className="muted">{o.label}:</span> {o.old !== undefined && <><del>{o.old}</del> <span aria-hidden="true">→</span> </>}{o.value}</li>
      ))}
    </ul>
  )
}
