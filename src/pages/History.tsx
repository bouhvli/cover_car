import { useCallback, useEffect, useState } from 'react'
import { useApp } from '../app'
import type { LogLine } from '../lib/types'
import { api, codeOf } from '../lib/api'
import { errorText, hasKey, type Fmt, type Key, type T } from '../lib/i18n'
import { Choose, DateInput, Filters, FormDialog, FormField, Loading, Nothing, PageHeader, Segmented, STACKED } from '../components/common'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { FieldError } from '@/components/ui/field'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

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
      <PageHeader
        title={t('history')}
        onClear={!!(filter.entity || filter.user || filter.from || filter.to) && (() => set({ entity: '', user: '', from: '', to: '' }))}
        filters={
          <Filters role="search">
            <Segmented
              label={t('project')} value={filter.scope} onChange={(scope) => set({ scope })} className="col-span-full max-md:w-full"
              options={[{ value: 'project', label: t('thisProject') }, { value: 'all', label: t('allProjects') }]}
            />
            <FormField label={t('what')} className="md:w-32!">
              <Choose
                value={filter.entity} onChange={(entity) => set({ entity })}
                options={[{ value: '', label: t('all') }, ...['entry', 'fabric', 'report', 'export', 'template', 'project', 'user'].map((k) => ({ value: k, label: word('e_', k) }))]}
              />
            </FormField>
            <FormField label={t('who')} className="md:w-32!">
              <Choose value={filter.user} onChange={(user) => set({ user })} options={[{ value: '', label: t('all') }, ...users.map((u) => ({ value: String(u.id), label: u.name }))]} />
            </FormField>
            <FormField label={t('from')} className="md:w-36!"><DateInput optional value={filter.from} onCommit={(from) => set({ from })} /></FormField>
            <FormField label={t('to')} className="md:w-36!"><DateInput optional value={filter.to} onCommit={(to) => set({ to })} /></FormField>
          </Filters>
        }
      />
      {error && <FieldError>{errorText(t, error)}</FieldError>}
      <Card>
        {!lines ? !error && <Loading text={t('loading')} /> : !lines.length ? <Nothing text={t('noHistory')} /> : (
          <CardContent>
            <Table className={STACKED}>
              <TableHeader>
                <TableRow>{(['when', 'who', 'action', 'what', 'details'] as const).map((k) => <TableHead key={k} scope="col">{t(k)}</TableHead>)}<TableHead><span className="sr-only">{t('restore')}</span></TableHead></TableRow>
              </TableHeader>
              <TableBody>
                {lines.map((l) => (
                  <TableRow key={l.id}>
                    <TableCell className="tabular-nums">{fmt.dateTime(l.at)}</TableCell>
                    <TableCell>{l.userName}</TableCell>
                    <TableCell>{word('a_', l.action)}</TableCell>
                    <TableCell className="whitespace-normal">{word('e_', l.entity)} <strong className="font-medium">{l.label}</strong>{filter.scope === 'all' && l.projectName && l.entity !== 'project' && <span className="text-muted-foreground"> ({l.projectName})</span>}</TableCell>
                    <TableCell className="whitespace-normal"><Details line={l} /></TableCell>
                    <TableCell className="md:text-right">{canRestore(l) && <Button variant="outline" size="sm" onClick={() => setAsking(l)}>{t(l.action === 'create' ? 'undoCreate' : 'restore')}</Button>}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {more && <Button variant="outline" className="self-center" onClick={() => load(lines.at(-1)!.id)}>{t('showMore')}</Button>}
          </CardContent>
        )}
      </Card>
      {asking && (
        <FormDialog
          title={t(asking.action === 'create' ? 'undoCreateAsk' : 'restoreAsk')} submit={t(asking.action === 'create' ? 'delete' : 'restore')} danger={asking.action === 'create'} onClose={() => setAsking(undefined)}
          onSubmit={async () => {
            await api('POST', `/history/${asking.id}/restore`)
            toast({ text: t('restored') })
            await Promise.all([load(), reload().catch(() => {}), reloadProjects()])
          }}
        >
          <p>{fmt.dateTime(asking.at)}, {asking.userName}: {word('a_', asking.action)}, {word('e_', asking.entity)} <strong>{asking.label}</strong></p>
          <Details line={asking} />
          <p className="text-muted-foreground">{t(asking.action === 'create' ? 'undoCreateHelp' : 'restoreHelp')}</p>
        </FormDialog>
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
        <li key={i}><span className="text-muted-foreground">{o.label}:</span> {o.old !== undefined && <><del>{o.old}</del> <span aria-hidden="true">→</span> </>}{o.value}</li>
      ))}
    </ul>
  )
}
