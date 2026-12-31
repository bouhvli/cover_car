import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowDownIcon, ArrowLeftIcon, ArrowUpIcon, ChevronDownIcon, PlusIcon, XIcon } from 'lucide-react'
import { useBlocker, useNavigate, useParams } from 'react-router-dom'
import { useApp } from '../app'
import type { Block, ChartKind, Entry, Range, Report, TableSource } from '../lib/types'
import { api, codeOf } from '../lib/api'
import { errorText, type Key } from '../lib/i18n'
import { buildTable, columnsOf } from '../lib/tables'
import { insights } from '../lib/insights'
import { CHART_QUESTION, CHART_TITLE, DEFAULT_LIMIT, drawChart, emptyText, HAS_LIMIT, legendOf } from '../components/charts'
import { ChartFrame, Check, Choose, DataTable, Downloads, FormDialog, FormField, Heading, IconButton, InsightList, Legend, Loading, Nothing, useReturnFocus } from '../components/common'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { FieldLegend, FieldSeparator, FieldSet } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { DateRange } from '../components/period'
import { Kpis } from './Dashboard'
import { newId } from './Reports'

const NAMES: Record<Block['type'], Key> = { heading: 'bHeading', text: 'bText', kpis: 'bKpis', insights: 'bInsights', chart: 'bChart', table: 'bTable', pagebreak: 'bPagebreak' }
const TABLES: Record<TableSource, Key> = { ranking: 'tRanking', of: 'tOf', weekly: 'tWeekly', entries: 'tEntries', change: 'tChange', ofFabric: 'tOfFabric', weekday: 'tWeekday' }

const make: Record<Block['type'], () => Block> = {
  heading: () => ({ id: newId(), type: 'heading', text: '', level: 1 }),
  text: () => ({ id: newId(), type: 'text', text: '' }),
  kpis: () => ({ id: newId(), type: 'kpis' }),
  insights: () => ({ id: newId(), type: 'insights', limit: 5 }),
  chart: () => ({ id: newId(), type: 'chart', chart: 'share', title: '', fabrics: [], limit: 10 }),
  table: () => ({ id: newId(), type: 'table', source: 'ranking', title: '', columns: [], fabrics: [], limit: 0 }),
  pagebreak: () => ({ id: newId(), type: 'pagebreak' }),
}

/** Text of the report that only looks like a field when it is used. */
const GHOST = '-ml-2.5 border-transparent bg-transparent shadow-none hover:border-input'

type Draft = Pick<Report, 'title' | 'from' | 'to' | 'blocks' | 'shared' | 'frozen'>
const draftOf = ({ title, from, to, blocks, shared, frozen }: Report): Draft => ({ title, from, to, blocks, shared, frozen })

export function ReportEditor() {
  const { t, fmt, user, data, project, projects, selectProject, toast, fail } = useApp()
  const id = Number(useParams().id)
  const navigate = useNavigate()
  const [report, setReport] = useState<Report>()
  const [draft, setDraft] = useState<Draft>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<'' | 'save' | 'pdf' | 'xlsx'>('')
  const [naming, setNaming] = useState(false)
  const [picking, setPicking] = useState(false)
  const added = useRef('')

  const accept = (r: Report) => { setReport(r); setDraft(draftOf(r)) }
  useEffect(() => {
    api<Report>('GET', `/reports/${id}`).then(accept, (e) => setError(codeOf(e)))
  }, [id])
  const other = report && report.projectId !== project.id && projects.some((p) => p.id === report.projectId) ? report.projectId : 0
  useEffect(() => { if (other) selectProject(other) }, [other])

  const dirty = !!report && !!draft && JSON.stringify(draft) !== JSON.stringify(draftOf(report))
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && currentLocation.pathname !== nextLocation.pathname)
  useEffect(() => {
    if (!dirty) return
    const stop = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', stop)
    return () => window.removeEventListener('beforeunload', stop)
  }, [dirty])

  if (error) return <Nothing text={errorText(t, error)}><Button variant="outline" onClick={() => navigate('/reports')}>{t('reports')}</Button></Nothing>
  if (!report || !draft || other) return <Loading text={t('loading')} />

  const sameData = draft.frozen && report.frozen && report.snapshot && draft.from === report.from && draft.to === report.to
  const range: Range = { from: draft.from, to: draft.to, asOf: sameData ? localDay(report.snapshotAt!) : undefined }
  const entries: Entry[] = sameData ? report.snapshot! : data.entries
  const set = (patch: Partial<Draft>) => setDraft((d) => d && { ...d, ...patch })
  const append = (b: Block) => { added.current = b.id; set({ blocks: [...draft.blocks, b] }) }
  const setBlock = (i: number, b: Block) => set({ blocks: draft.blocks.map((x, n) => (n === i ? b : x)) })
  const move = (i: number, by: number) => {
    const blocks = [...draft.blocks]
    ;[blocks[i], blocks[i + by]] = [blocks[i + by], blocks[i]]
    set({ blocks })
  }

  const save = async (extra: { refresh?: true } = {}) => {
    if (!draft.title.trim()) { toast({ text: `${t('title')}: ${t('f_required')}`, bad: true }); return null }
    setBusy('save')
    try {
      const r = await api<Report>('PATCH', `/reports/${id}`, { ...draft, title: draft.title.trim(), ...extra })
      accept(r)
      toast({ text: t(extra.refresh ? 'refreshed' : 'saved') })
      return r
    } catch (e) {
      fail(e)
      return null
    } finally {
      setBusy('')
    }
  }

  const download = async (format: 'pdf' | 'xlsx') => {
    const r = dirty ? await save() : report // the file always matches what is stored
    if (!r) return
    setBusy(format)
    try {
      const { exportPdf, exportXlsx } = await import('../lib/export')
      const input = { title: r.title, project: project.name, range: { from: r.from, to: r.to, asOf: r.snapshotAt ? localDay(r.snapshotAt) : undefined }, entries: r.snapshot ?? data.entries, userName: user.name, t, fmt }
      await (format === 'pdf' ? exportPdf(r.blocks, input) : exportXlsx(input))
      await api('POST', `/projects/${project.id}/exports`, { format, title: r.title, from: r.from, to: r.to, reportId: r.id })
      toast({ text: t('exported') })
    } catch (e) {
      fail(e)
    } finally {
      setBusy('')
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" className="-ml-2.5" onClick={() => navigate('/reports')}><ArrowLeftIcon />{t('reports')}</Button>
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm text-muted-foreground" role="status">{dirty ? t('unsaved') : ''}</span>
          <Downloads busy={busy} onPick={download} />
          <Button disabled={!dirty || !!busy} onClick={() => save()}>{t(busy === 'save' ? 'saving' : 'save')}</Button>
        </div>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <Card role="article" className="min-w-0 md:[--card-spacing:--spacing(8)]">
          <CardContent className="gap-4">
            <div>
              <Input className={cn(GHOST, 'h-11 text-2xl font-semibold tracking-tight md:text-2xl')} aria-label={t('title')} maxLength={200} value={draft.title} onChange={(e) => set({ title: e.target.value })} />
              <p className="text-muted-foreground">{project.name}, {fmt.date(range.from)} - {fmt.date(range.to)}</p>
            </div>
            {!draft.blocks.length && <Nothing text={t('emptyReport')} />}
            {draft.blocks.map((b, i) => (
              <section className="border-t border-dashed border-transparent pt-1 focus-within:border-border hover:border-border" key={b.id} aria-label={t(NAMES[b.type])} ref={(el) => {
                if (el && added.current === b.id) {
                  added.current = ''
                  el.scrollIntoView({ block: 'center' })
                  el.querySelector<HTMLElement>('input, textarea')?.focus({ preventScroll: true })
                }
              }}>
                <div className="flex items-center gap-0.5 text-muted-foreground">
                  <span className="mr-auto text-xs">{t(NAMES[b.type])}</span>
                  <IconButton icon={ArrowUpIcon} size="icon-sm" label={t('moveUp')} disabled={i === 0} onClick={() => move(i, -1)} />
                  <IconButton icon={ArrowDownIcon} size="icon-sm" label={t('moveDown')} disabled={i === draft.blocks.length - 1} onClick={() => move(i, 1)} />
                  <IconButton icon={XIcon} size="icon-sm" label={t('removeBlock')} onClick={() => set({ blocks: draft.blocks.filter((_, n) => n !== i) })} />
                </div>
                <BlockView block={b} entries={entries} range={range} onChange={(next) => setBlock(i, next)} />
              </section>
            ))}
          </CardContent>
        </Card>

        <aside className="grid gap-4 lg:sticky lg:top-4">
          <Card size="sm">
            <CardHeader><Heading>{t('addBlock')}</Heading></CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">
                {(Object.keys(NAMES) as Block['type'][]).map((type) => (
                  <Button key={type} variant="outline" className="justify-start" onClick={() => (type === 'chart' ? setPicking(true) : append(make[type]()))}>
                    <PlusIcon />{t(NAMES[type])}
                  </Button>
                ))}
              </div>
              <Button variant="secondary" disabled={!draft.blocks.length} onClick={() => setNaming(true)}>{t('saveAsTemplate')}</Button>
            </CardContent>
          </Card>
          <Card size="sm">
            <CardHeader><Heading>{t('period')}</Heading></CardHeader>
            <CardContent className="gap-4">
              <DateRange {...range} onChange={(r) => set(r)} />
              <Check label={t('freeze')} help={sameData ? t('frozenAt', { x: fmt.dateTime(report.snapshotAt!) }) : t(draft.frozen ? 'freezeHelp' : 'live')} checked={draft.frozen} onChange={(frozen) => set({ frozen })} />
              {sameData && <Button variant="outline" disabled={!!busy} onClick={() => save({ refresh: true })}>{t('refresh')}</Button>}
              <Check label={t('shareWith')} checked={draft.shared} disabled={report.ownerId !== user.id} onChange={(shared) => set({ shared })} />
            </CardContent>
          </Card>
        </aside>
      </div>

      {picking && <ChartPicker entries={entries} range={range} onClose={() => setPicking(false)} onPick={(chart) => { setPicking(false); append({ id: newId(), type: 'chart', chart, title: '', fabrics: [], limit: DEFAULT_LIMIT[chart] }) }} />}
      {naming && <SaveTemplate blocks={draft.blocks} onClose={() => setNaming(false)} />}
      {blocker.state === 'blocked' && (
        <FormDialog title={t('leaveUnsaved')} submit={t('leave')} danger onClose={() => blocker.state === 'blocked' && blocker.reset()} onSubmit={() => blocker.proceed()} />
      )}
    </>
  )
}

const localDay = (iso: string) => {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Every chart, drawn with the report's own data, with the question it answers. */
function ChartPicker({ entries, range, onPick, onClose }: { entries: Entry[]; range: Range; onPick: (c: ChartKind) => void; onClose: () => void }) {
  const { t, fmt } = useApp()
  const giveBack = useReturnFocus()
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent aria-describedby={undefined} closeLabel={t('close')} className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-5xl" onCloseAutoFocus={giveBack}>
        <DialogHeader><DialogTitle className="text-lg">{t('chooseChart')}</DialogTitle></DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(Object.keys(CHART_TITLE) as ChartKind[]).map((c) => (
            <Button key={c} type="button" variant="outline" className="grid h-auto grid-rows-[auto_auto_1fr] justify-stretch gap-1 p-4 text-left whitespace-normal" onClick={() => onPick(c)}>
              <span>{t(CHART_TITLE[c])}</span>
              <span className="font-normal text-muted-foreground">{t(CHART_QUESTION[c])}</span>
              <span className="mt-2 block h-32 overflow-hidden font-normal text-muted-foreground [&_svg]:size-full!" aria-hidden="true">{drawChart({ chart: c, fabrics: [], limit: Math.min(6, DEFAULT_LIMIT[c]) }, entries, range, t, { width: 460, fmt }) ?? t(emptyText(c))}</span>
            </Button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}

function SaveTemplate({ blocks, onClose }: { blocks: Block[]; onClose: () => void }) {
  const { t, toast } = useApp()
  const [name, setName] = useState('')
  const [shared, setShared] = useState(true)
  return (
    <FormDialog
      title={t('saveAsTemplate')} submit={t('save')} onClose={onClose}
      onSubmit={async () => {
        await api('POST', '/templates', { name: name.trim(), blocks, shared })
        toast({ text: t('templateSaved') })
      }}
    >
      <FormField label={t('name')}><Input required autoFocus maxLength={120} pattern=".*\S.*" value={name} onChange={(e) => setName(e.target.value)} /></FormField>
      <Check label={t('shareWith')} checked={shared} onChange={setShared} />
    </FormDialog>
  )
}

/** Settings of a block, folded until they are needed. */
function Folded({ children }: { children: ReactNode }) {
  const { t } = useApp()
  return (
    <Collapsible className="mb-3">
      <CollapsibleTrigger asChild><Button variant="ghost" size="sm" className="group/fold -ml-2.5">{t('options')}<ChevronDownIcon className="transition-transform group-data-[state=open]/fold:rotate-180" /></Button></CollapsibleTrigger>
      <CollapsibleContent><div className="mt-1 grid gap-4 rounded-lg border bg-muted/50 p-4">{children}</div></CollapsibleContent>
    </Collapsible>
  )
}

function BlockView({ block: b, entries, range, onChange }: { block: Block; entries: Entry[]; range: Range; onChange: (b: Block) => void }) {
  const { t, fmt } = useApp()
  switch (b.type) {
    case 'heading':
      return (
        <div className="flex items-center gap-2">
          <Input className={cn(GHOST, 'font-semibold', b.level === 1 ? 'text-xl md:text-xl' : 'text-base md:text-base')} value={b.text} maxLength={300} placeholder={t('headingPlaceholder')} aria-label={t('bHeading')} onChange={(e) => onChange({ ...b, text: e.target.value })} />
          <Choose<1 | 2> className="w-28 shrink-0" aria-label={t('size')} value={b.level} onChange={(level) => onChange({ ...b, level })} options={[{ value: 1, label: t('large') }, { value: 2, label: t('small') }]} />
        </div>
      )
    case 'text':
      return <Textarea className={cn(GHOST, 'resize-none')} rows={3} value={b.text} maxLength={10000} placeholder={t('textPlaceholder')} aria-label={t('bText')} onChange={(e) => onChange({ ...b, text: e.target.value })} />
    case 'kpis':
      return <Kpis all={entries} range={range} compare={false} />
    case 'insights': {
      const items = insights(entries, range, t, fmt)
      return (
        <>
          <Folded>
            <FormField label={t('maxMessages')}><Input type="number" min={0} max={20} value={b.limit} onChange={(e) => onChange({ ...b, limit: Math.min(20, Math.max(0, Math.floor(+e.target.value) || 0)) })} /></FormField>
          </Folded>
          <InsightList items={b.limit ? items.slice(0, b.limit) : items} />
        </>
      )
    }
    case 'pagebreak':
      return <FieldSeparator className="my-1 [&_[data-slot=field-separator-content]]:bg-card">{t('bPagebreak')}</FieldSeparator>
    case 'chart':
      return (
        <>
          <Options block={b} onChange={onChange} entries={entries} />
          <h3 className="mb-2 font-medium">{b.title || t(CHART_TITLE[b.chart])}</h3>
          <ChartFrame empty={emptyText(b.chart)} legend={<Legend items={legendOf(b, entries, range)} />}>
            {(width, tip) => drawChart(b, entries, range, t, { width, tip, fmt, title: b.title })}
          </ChartFrame>
        </>
      )
    case 'table': {
      const table = buildTable(b, entries, range, t)
      const shown = { ...table, rows: table.rows.slice(0, 50) }
      return (
        <>
          <Options block={b} onChange={onChange} entries={entries} />
          <h3 className="mb-1 font-medium">{b.title || t(TABLES[b.source])}</h3>
          {table.rows.length ? <DataTable data={shown} /> : <Nothing text={t('noScrap')} />}
          {table.rows.length > 50 && <p className="mt-2 text-muted-foreground">50 / {table.rows.length}</p>}
        </>
      )
    }
  }
}

function Options({ block: b, onChange, entries }: { block: Extract<Block, { type: 'chart' | 'table' }>; onChange: (b: Block) => void; entries: Entry[] }) {
  const { t } = useApp()
  const fabrics = [...new Set([...entries.map((e) => e.fabric), ...b.fabrics])].sort()
  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])
  const columns = b.type === 'table' ? columnsOf(b.source, t) : []
  return (
    <Folded>
      <div className="grid gap-4 sm:grid-cols-2">
        {b.type === 'chart' ? (
          <FormField label={t('chartType')}>
            <Choose value={b.chart} onChange={(chart) => onChange({ ...b, chart })} options={(Object.keys(CHART_TITLE) as ChartKind[]).map((k) => ({ value: k, label: t(CHART_TITLE[k]) }))} />
          </FormField>
        ) : (
          <FormField label={t('tableContent')}>
            <Choose value={b.source} onChange={(source) => onChange({ ...b, source, columns: [] })} options={(Object.keys(TABLES) as TableSource[]).map((k) => ({ value: k, label: t(TABLES[k]) }))} />
          </FormField>
        )}
        {(b.type === 'table' || HAS_LIMIT(b.chart)) && (
          <FormField label={t('maxRows')}>
            <Input type="number" min={0} max={b.type === 'chart' ? 100 : 5000} value={b.limit} onChange={(e) => onChange({ ...b, limit: Math.min(b.type === 'chart' ? 100 : 5000, Math.max(0, Math.floor(+e.target.value) || 0)) })} />
          </FormField>
        )}
      </div>
      <FormField label={t('title')}><Input maxLength={200} value={b.title} onChange={(e) => onChange({ ...b, title: e.target.value })} /></FormField>
      {b.type === 'table' && (
        <CheckSet legend={t('columns')}>
          {columns.map((c) => {
            const on = b.columns.length ? b.columns : columns.map((x) => x.key)
            const checked = on.includes(c.key)
            return <Check key={c.key} label={c.label} checked={checked} disabled={checked && on.length === 1} onChange={() => onChange({ ...b, columns: toggle(on, c.key) })} />
          })}
        </CheckSet>
      )}
      <CheckSet legend={t('onlyFabrics')}>
        {fabrics.map((f) => <Check key={f} label={f} checked={b.fabrics.includes(f)} onChange={() => onChange({ ...b, fabrics: toggle(b.fabrics, f) })} />)}
      </CheckSet>
    </Folded>
  )
}

const CheckSet = ({ legend, children }: { legend: string; children: ReactNode }) => (
  <FieldSet className="gap-0">
    <FieldLegend variant="label">{legend}</FieldLegend>
    <div className="grid max-h-44 grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-x-4 gap-y-2.5 overflow-y-auto p-0.5">{children}</div>
  </FieldSet>
)
