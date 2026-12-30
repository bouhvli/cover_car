import { useEffect, useRef, useState } from 'react'
import { useBlocker, useNavigate, useParams } from 'react-router-dom'
import { useApp } from '../app'
import type { Block, ChartKind, Entry, Range, Report, TableSource } from '../lib/types'
import { api, codeOf } from '../lib/api'
import { errorText, type Key } from '../lib/i18n'
import { buildTable, columnsOf } from '../lib/tables'
import { insights } from '../lib/insights'
import { CHART_QUESTION, CHART_TITLE, DEFAULT_LIMIT, drawChart, emptyText, HAS_LIMIT, legendOf } from '../components/charts'
import { ChartFrame, DataTable, Dialog, Downloads, Field, Icon, IconButton, InsightList, Legend } from '../components/ui'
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

  if (error) return <div className="empty"><p>{errorText(t, error)}</p><button className="btn" onClick={() => navigate('/reports')}>{t('reports')}</button></div>
  if (!report || !draft || other) return <p className="empty" role="status">{t('loading')}</p>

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
      <div className="head">
        <button className="btn quiet" onClick={() => navigate('/reports')}>{t('reports')}</button>
        <div className="row">
          <span className="muted small" role="status">{dirty ? t('unsaved') : ''}</span>
          <Downloads busy={busy} onPick={download} />
          <button className="btn primary" disabled={!dirty || !!busy} onClick={() => save()}>{t(busy === 'save' ? 'saving' : 'save')}</button>
        </div>
      </div>

      <div className="editor">
        <article className="paper">
          <div>
            <input className="paper-title" aria-label={t('title')} maxLength={200} value={draft.title} onChange={(e) => set({ title: e.target.value })} />
            <p className="muted">{project.name}, {fmt.date(range.from)} - {fmt.date(range.to)}</p>
          </div>
          {!draft.blocks.length && <p className="empty">{t('emptyReport')}</p>}
          {draft.blocks.map((b, i) => (
            <section className="block" key={b.id} aria-label={t(NAMES[b.type])} ref={(el) => {
              if (el && added.current === b.id) {
                added.current = ''
                el.scrollIntoView({ block: 'center' })
                el.querySelector<HTMLElement>('input, textarea')?.focus({ preventScroll: true })
              }
            }}>
              <div className="block-bar">
                <span>{t(NAMES[b.type])}</span>
                <IconButton icon="up" label={t('moveUp')} disabled={i === 0} onClick={() => move(i, -1)} />
                <IconButton icon="down" label={t('moveDown')} disabled={i === draft.blocks.length - 1} onClick={() => move(i, 1)} />
                <IconButton icon="close" label={t('removeBlock')} onClick={() => set({ blocks: draft.blocks.filter((_, n) => n !== i) })} />
              </div>
              <BlockView block={b} entries={entries} range={range} onChange={(next) => setBlock(i, next)} />
            </section>
          ))}
        </article>

        <aside className="tools">
          <section className="panel stack">
            <h2>{t('addBlock')}</h2>
            <div className="adders">
              {(Object.keys(NAMES) as Block['type'][]).map((type) => (
                <button key={type} className="btn" onClick={() => (type === 'chart' ? setPicking(true) : append(make[type]()))}>
                  <Icon name="plus" />{t(NAMES[type])}
                </button>
              ))}
            </div>
            <button className="btn" disabled={!draft.blocks.length} onClick={() => setNaming(true)}>{t('saveAsTemplate')}</button>
          </section>
          <section className="panel stack">
            <h2>{t('period')}</h2>
            <DateRange {...range} onChange={(r) => set(r)} />
            <div>
              <label className="check"><input type="checkbox" checked={draft.frozen} onChange={(e) => set({ frozen: e.target.checked })} />{t('freeze')}</label>
              <p className="muted small">{sameData ? t('frozenAt', { x: fmt.dateTime(report.snapshotAt!) }) : t(draft.frozen ? 'freezeHelp' : 'live')}</p>
            </div>
            {sameData && <button className="btn" disabled={!!busy} onClick={() => save({ refresh: true })}>{t('refresh')}</button>}
            <label className="check">
              <input type="checkbox" checked={draft.shared} disabled={report.ownerId !== user.id} onChange={(e) => set({ shared: e.target.checked })} />{t('shareWith')}
            </label>
          </section>
        </aside>
      </div>

      {picking && <ChartPicker entries={entries} range={range} onClose={() => setPicking(false)} onPick={(chart) => { setPicking(false); append({ id: newId(), type: 'chart', chart, title: '', fabrics: [], limit: DEFAULT_LIMIT[chart] }) }} />}
      {naming && <SaveTemplate blocks={draft.blocks} onClose={() => setNaming(false)} />}
      {blocker.state === 'blocked' && (
        <Dialog title={t('leaveUnsaved')} submit={t('leave')} danger onClose={() => blocker.state === 'blocked' && blocker.reset()} onSubmit={() => blocker.proceed()} />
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
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    if (!d.open) d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog ref={ref} className="picker-dialog" aria-labelledby="picker-title" onCancel={(e) => { e.preventDefault(); onClose() }}>
      <div className="panel-head"><h2 id="picker-title">{t('chooseChart')}</h2><IconButton icon="close" label={t('close')} onClick={onClose} /></div>
      <div className="gallery">
        {(Object.keys(CHART_TITLE) as ChartKind[]).map((c) => (
          <button key={c} type="button" onClick={() => onPick(c)}>
            <strong>{t(CHART_TITLE[c])}</strong>
            <span>{t(CHART_QUESTION[c])}</span>
            <span className="thumb" aria-hidden="true">{drawChart({ chart: c, fabrics: [], limit: Math.min(6, DEFAULT_LIMIT[c]) }, entries, range, t, { width: 460, fmt }) ?? <em>{t(emptyText(c))}</em>}</span>
          </button>
        ))}
      </div>
    </dialog>
  )
}

function SaveTemplate({ blocks, onClose }: { blocks: Block[]; onClose: () => void }) {
  const { t, toast } = useApp()
  const [name, setName] = useState('')
  const [shared, setShared] = useState(true)
  return (
    <Dialog
      title={t('saveAsTemplate')} submit={t('save')} onClose={onClose}
      onSubmit={async () => {
        await api('POST', '/templates', { name: name.trim(), blocks, shared })
        toast({ text: t('templateSaved') })
      }}
    >
      <Field label={t('name')}><input required autoFocus maxLength={120} pattern=".*\S.*" value={name} onChange={(e) => setName(e.target.value)} /></Field>
      <label className="check"><input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} />{t('shareWith')}</label>
    </Dialog>
  )
}

function BlockView({ block: b, entries, range, onChange }: { block: Block; entries: Entry[]; range: Range; onChange: (b: Block) => void }) {
  const { t, fmt } = useApp()
  switch (b.type) {
    case 'heading':
      return (
        <div className="row" style={{ flexWrap: 'nowrap' }}>
          <input className={'ghost h' + b.level} value={b.text} maxLength={300} placeholder={t('headingPlaceholder')} aria-label={t('bHeading')} onChange={(e) => onChange({ ...b, text: e.target.value })} />
          <select style={{ width: 'auto' }} aria-label={t('size')} value={b.level} onChange={(e) => onChange({ ...b, level: e.target.value === '1' ? 1 : 2 })}>
            <option value={1}>{t('large')}</option>
            <option value={2}>{t('small')}</option>
          </select>
        </div>
      )
    case 'text':
      return <textarea className="ghost" rows={3} value={b.text} maxLength={10000} placeholder={t('textPlaceholder')} aria-label={t('bText')} onChange={(e) => onChange({ ...b, text: e.target.value })} />
    case 'kpis':
      return <Kpis all={entries} range={range} compare={false} />
    case 'insights': {
      const items = insights(entries, range, t, fmt)
      return (
        <>
          <details>
            <summary className="small" style={{ cursor: 'pointer', padding: '4px 0' }}>{t('options')}</summary>
            <div className="opts">
              <Field label={t('maxMessages')}><input type="number" min={0} max={20} value={b.limit} onChange={(e) => onChange({ ...b, limit: Math.min(20, Math.max(0, Math.floor(+e.target.value) || 0)) })} /></Field>
            </div>
          </details>
          <InsightList items={b.limit ? items.slice(0, b.limit) : items} />
        </>
      )
    }
    case 'pagebreak':
      return <div className="break">{t('bPagebreak')}</div>
    case 'chart':
      return (
        <>
          <Options block={b} onChange={onChange} entries={entries} />
          <h3 style={{ marginBottom: 8 }}>{b.title || t(CHART_TITLE[b.chart])}</h3>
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
          <h3>{b.title || t(TABLES[b.source])}</h3>
          {table.rows.length ? <DataTable data={shown} /> : <p className="empty">{t('noScrap')}</p>}
          {table.rows.length > 50 && <p className="muted small">50 / {table.rows.length}</p>}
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
    <details>
      <summary className="small" style={{ cursor: 'pointer', padding: '4px 0' }}>{t('options')}</summary>
      <div className="opts">
        <div className="pair">
          {b.type === 'chart' ? (
            <Field label={t('chartType')}>
              <select value={b.chart} onChange={(e) => onChange({ ...b, chart: e.target.value as ChartKind })}>
                {(Object.keys(CHART_TITLE) as ChartKind[]).map((k) => <option key={k} value={k}>{t(CHART_TITLE[k])}</option>)}
              </select>
            </Field>
          ) : (
            <Field label={t('tableContent')}>
              <select value={b.source} onChange={(e) => onChange({ ...b, source: e.target.value as TableSource, columns: [] })}>
                {(Object.keys(TABLES) as TableSource[]).map((k) => <option key={k} value={k}>{t(TABLES[k])}</option>)}
              </select>
            </Field>
          )}
          {(b.type === 'table' || HAS_LIMIT(b.chart)) && (
            <Field label={t('maxRows')}>
              <input type="number" min={0} max={b.type === 'chart' ? 100 : 5000} value={b.limit} onChange={(e) => onChange({ ...b, limit: Math.min(b.type === 'chart' ? 100 : 5000, Math.max(0, Math.floor(+e.target.value) || 0)) })} />
            </Field>
          )}
        </div>
        <Field label={t('title')}><input maxLength={200} value={b.title} onChange={(e) => onChange({ ...b, title: e.target.value })} /></Field>
        {b.type === 'table' && (
          <fieldset>
            <legend>{t('columns')}</legend>
            <div className="set">
              {columns.map((c) => {
                const on = b.columns.length ? b.columns : columns.map((x) => x.key)
                const checked = on.includes(c.key)
                return (
                  <label key={c.key} className="check">
                    <input type="checkbox" checked={checked} disabled={checked && on.length === 1} onChange={() => onChange({ ...b, columns: toggle(on, c.key) })} />{c.label}
                  </label>
                )
              })}
            </div>
          </fieldset>
        )}
        <fieldset>
          <legend>{t('onlyFabrics')}</legend>
          <div className="set">
            {fabrics.map((f) => (
              <label key={f} className="check"><input type="checkbox" checked={b.fabrics.includes(f)} onChange={() => onChange({ ...b, fabrics: toggle(b.fabrics, f) })} />{f}</label>
            ))}
          </div>
        </fieldset>
      </div>
    </details>
  )
}
