import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { useApp } from '../app'
import { CHART_QUESTION, CHART_TITLE, DEFAULT_LIMIT, drawChart, emptyText, legendOf, type LegendItem, type Tip } from './charts'
import type { ChartKind, Entry, Lang, Range, TableSource } from '../lib/types'
import type { Insight, Level } from '../lib/insights'
import { buildTable, cellText, type TableData } from '../lib/tables'
import { errorText, LANGS, type Key } from '../lib/i18n'
import { codeOf } from '../lib/api'
import { parseDate } from '../lib/dates'

const PATHS = {
  alert: 'M12 3l10 18H2zM12 10v5M12 18h.01',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5.5M12 7.5h.01',
  search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5L21 21',
  question: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.7M12 16.5h.01',
  check: 'M4 12.5l5.5 5.5L20 7',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  dashboard: 'M3 12h7V3H3zM14 21h7v-9h-7zM14 8h7V3h-7zM3 21h7v-5H3z',
  data: 'M3 5h18v14H3zM3 10h18M3 14.5h18M10 5v14',
  analysis: 'M4 20V10M10 20V4M16 20v-7M21 20H3',
  reports: 'M6 3h8l5 5v13H6zM14 3v5h5M9 13h7M9 17h7',
  fabrics: 'M4 7c0-2 16-2 16 0v10c0 2-16 2-16 0zM4 7c0 2 16 2 16 0M8 8.5v10M16 8.5v10',
  history: 'M12 7v5l3 2M3.5 9A9 9 0 1 1 3 12.5M3 4v5h5',
  settings: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 4.5v5M8 14.5v5',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6',
  up: 'M12 19V5M6 11l6-6 6 6',
  down: 'M12 5v14M6 13l6 6 6-6',
  close: 'M6 6l12 12M18 6L6 18',
  out: 'M10 4H4v16h6M15 8l4 4-4 4M19 12H9',
  file: 'M12 4v11M7 11l5 5 5-5M4 20h16',
  plus: 'M12 5v14M5 12h14',
  edit: 'M4 20l1-4.5L16.5 4 20 7.5 8.5 19zM14 6.5l3.5 3.5',
  left: 'M14.5 6l-6 6 6 6',
  right: 'M9.5 6l6 6-6 6',
  switch: 'M8 9.5l4-4 4 4M8 14.5l4 4 4-4',
}
export type IconName = keyof typeof PATHS

export const Icon = ({ name }: { name: IconName }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={name === 'more' ? 3.5 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={PATHS[name]} />
  </svg>
)

export const Mark = () => (
  <svg width="28" height="28" viewBox="0 0 32 32" aria-hidden="true">
    <path d="M2 9h28v14H2z" fill="#e5b93f" />
    <path d="M7 9v6M12 9v9M17 9v6M22 9v9M27 9v6" stroke="#252628" strokeWidth="1.8" />
  </svg>
)

/** Outlines of pieces cut side by side, as in the lay plan of the login. Joints lean one way, then the other; the last piece is rounded like a headrest. */
function cutPieces(widths: number[], h: number, pad: number) {
  const total = widths.reduce((a, b) => a + b, 0)
  const [top, bottom] = [pad, h - pad]
  let x = 0
  return widths.map((w, i) => {
    const last = i === widths.length - 1
    const lean = i % 2 ? 2.3 : -2.3
    const [tl, bl] = i ? [x + 2.5 + lean, x + 2.5 - lean] : [pad, pad]
    x += w
    const [tr, br] = last ? [total - pad, total - pad] : [x - 2.5 - lean, x - 2.5 + lean]
    const r = last ? Math.min(20, w * 0.44) : 4
    const at = (from: number, to: number) => to + ((from - to) * r) / (bottom - top) // on the slanted side, r above the bottom
    return `M${tl} ${top}H${tr}L${at(tr, br)} ${bottom - r}C${br} ${bottom - r * 0.45} ${br - r * 0.55} ${bottom} ${br - r} ${bottom}H${bl + r}C${bl + r * 0.55} ${bottom} ${bl} ${bottom - r * 0.45} ${at(tl, bl)} ${bottom - r}Z`
  })
}

export interface Piece<V> {
  value: V
  text: string
  /** Full name, when the text is a short form. */
  name?: string
  lang?: string
  width: number
}

/** One choice among a few, drawn as pieces cut from the fabric. The chosen one is solid. Radio buttons underneath. */
export function PieceSwitch<V extends string | number>({ options, value, onChange, label, height = 44, pad = 3 }: {
  options: Piece<V>[]
  value: V
  onChange: (v: V) => void
  label: string
  height?: number
  pad?: number
}) {
  const id = useId()
  const widths = options.map((o) => o.width)
  const total = widths.reduce((a, b) => a + b, 0)
  const shapes = cutPieces(widths, height, pad)
  return (
    <div className="langs" role="radiogroup" aria-label={label} style={{ '--w': `${total}px`, height, gridTemplateColumns: widths.map((w) => `minmax(0, ${w}fr)`).join(' ') } as CSSProperties}>
      <svg viewBox={`0 0 ${total} ${height}`} width="100%" height="100%" preserveAspectRatio="none" aria-hidden="true">
        <pattern id={id} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <path className="hatch" d="M0 0V5" />
        </pattern>
        <path className="cloth" fill={`url(#${id})`} d={`M0 0H${total}V${height}H0Z`} />
        {options.map((o, i) => <path key={o.value} className={o.value === value ? 'piece on' : 'piece'} d={shapes[i]} />)}
      </svg>
      {options.map((o) => (
        <label key={o.value} title={o.name} className={o.value === value ? 'on' : undefined}>
          <input type="radio" name={id} value={o.value} lang={o.lang} aria-label={o.name ?? o.text} checked={o.value === value} onChange={() => onChange(o.value)} />
          <span aria-hidden="true">{o.text}</span>
        </label>
      ))}
    </div>
  )
}

const LANG_PIECES: Piece<Lang>[] = LANGS.map((l, i) => ({ value: l.code, text: l.code.toUpperCase(), name: l.label, lang: l.code, width: [52, 46, 52][i] }))
export const LanguageSwitch = ({ lang, onChange, label }: { lang: Lang; onChange: (l: Lang) => void; label: string }) => (
  <PieceSwitch options={LANG_PIECES} value={lang} onChange={onChange} label={label} />
)

/** The two files a page can be saved as. */
export function Downloads({ busy, disabled, onPick }: { busy: string; disabled?: boolean; onPick: (f: 'xlsx' | 'pdf') => void }) {
  const { t } = useApp()
  return (
    <div className="downloads" role="group" aria-label={t('download')}>
      {(['xlsx', 'pdf'] as const).map((f) => (
        <button key={f} type="button" className="btn" title={t(f === 'pdf' ? 'exportPdf' : 'exportExcel')} disabled={disabled || !!busy} onClick={() => onPick(f)}>
          <Icon name="file" />{busy === f ? t('exporting') : f === 'pdf' ? 'PDF' : 'Excel'}
        </button>
      ))}
    </div>
  )
}

export function IconButton({ icon, label, ...rest }: { icon: IconName; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" className="btn quiet icon" aria-label={label} title={label} {...rest}>
      <Icon name={icon} />
    </button>
  )
}

export function Field({ label, error, children, className = '' }: { label: string; error?: string; children: ReactNode; className?: string }) {
  return (
    <label className={'field ' + className}>
      <span>{label}</span>
      {children}
      {error && <span className="error" role="alert">{error}</span>}
    </label>
  )
}

/**
 * Date field that always reads and shows dd/mm/yyyy. The browser's own date field follows the
 * browser language, which would show 4 January as 01/04 to some users. The button opens the calendar.
 */
export function DateInput({ value, onCommit, onInvalid, optional, onKeyDown, ...rest }: {
  value: string
  onCommit: (iso: string) => void
  onInvalid?: () => void
  optional?: boolean
  onKeyDown?: (e: KeyboardEvent<HTMLInputElement>) => void
  'aria-label'?: string
  'aria-invalid'?: boolean
  'data-col'?: string
}) {
  const { t, fmt, toast } = useApp()
  const shown = value ? fmt.date(value) : ''
  const [text, setText] = useState(shown)
  const skip = useRef(false)
  const picker = useRef<HTMLInputElement>(null)
  useEffect(() => setText(shown), [shown])
  return (
    <span className="date">
      <input
        {...rest} type="text" inputMode="numeric" autoComplete="off" maxLength={10} placeholder={t('datePlaceholder')} value={text}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && text !== shown) {
            e.preventDefault()
            skip.current = true
            setText(shown)
            e.currentTarget.blur()
          } else onKeyDown?.(e)
        }}
        onBlur={() => {
          if (skip.current) return void (skip.current = false)
          if (!text.trim() && optional) return value ? onCommit('') : undefined
          const iso = parseDate(text)
          if (!iso) {
            setText(shown)
            return onInvalid ? onInvalid() : toast({ text: t('f_date'), bad: true })
          }
          setText(fmt.date(iso))
          if (iso !== value) onCommit(iso)
        }}
      />
      <button type="button" tabIndex={-1} aria-label={t('openCalendar')} title={t('openCalendar')} onClick={() => picker.current?.showPicker()}><Icon name="calendar" /></button>
      <input ref={picker} className="picker" type="date" tabIndex={-1} aria-hidden="true" value={value} onChange={(e) => { if (e.target.value && e.target.value !== value) onCommit(e.target.value) }} />
    </span>
  )
}

/** Modal form. `onSubmit` may throw an API error: it is shown inside and the dialog stays open. */
export function Dialog({ title, submit, danger, onClose, onSubmit, children }: {
  title: string
  submit: string
  danger?: boolean
  onClose: () => void
  onSubmit: () => Promise<unknown> | unknown
  children?: ReactNode
}) {
  const { t } = useApp()
  const ref = useRef<HTMLDialogElement>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const d = ref.current!
    if (!d.open) d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog ref={ref} aria-labelledby="dialog-title" onCancel={(e) => { e.preventDefault(); onClose() }}>
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          setBusy(true)
          setError('')
          try {
            await onSubmit()
            onClose()
          } catch (err) {
            setError(errorText(t, codeOf(err)))
            setBusy(false)
          }
        }}
      >
        <h2 id="dialog-title">{title}</h2>
        {children}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="actions">
          <button type="button" className="btn" onClick={onClose}>{t('cancel')}</button>
          <button className={'btn ' + (danger ? 'danger' : 'primary')} disabled={busy}>{submit}</button>
        </div>
      </form>
    </dialog>
  )
}

export function DataTable({ data }: { data: TableData }) {
  const { fmt } = useApp()
  const cls = (i: number) => (['num', 'pct'].includes(data.columns[i].type) ? 'num' : undefined)
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>{data.columns.map((c, i) => <th key={c.key} scope="col" className={cls(i)}>{c.label}</th>)}</tr>
        </thead>
        <tbody>
          {data.rows.map((r, n) => (
            <tr key={n}>{r.map((v, i) => <td key={i} className={cls(i)}>{cellText(v, data.columns[i].type, fmt)}</td>)}</tr>
          ))}
        </tbody>
        {data.total && (
          <tfoot>
            <tr>{data.total.map((v, i) => <td key={i} className={cls(i)}>{cellText(v, data.columns[i].type, fmt)}</td>)}</tr>
          </tfoot>
        )}
      </table>
    </div>
  )
}

/** Measures the available width, shows the tooltip, and offers the same data as a table. */
export function ChartFrame({ title, note, table, legend, empty = 'noScrap', children }: {
  title?: string
  note?: string
  empty?: Key
  table?: TableData
  legend?: ReactNode
  children: (width: number, tip: Tip) => ReactNode
}) {
  const { t } = useApp()
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [tip, setTip] = useState<Parameters<Tip>[0]>(null)
  const [asTable, setAsTable] = useState(false)
  useLayoutEffect(() => {
    const el = box.current!
    const ro = new ResizeObserver(() => setWidth(Math.floor(el.clientWidth)))
    ro.observe(el)
    setWidth(Math.floor(el.clientWidth))
    return () => ro.disconnect()
  }, [])
  const drawing = width > 0 && !asTable ? children(width, setTip) : null
  return (
    <figure>
      {(title || table) && (
        <div className="panel-head">
          <h2>{title}</h2>
          {table && (
            <button type="button" className="link small" onClick={() => { setTip(null); setAsTable(!asTable) }}>
              {t(asTable ? 'asChart' : 'asTable')}
            </button>
          )}
        </div>
      )}
      {note && <p className="muted small note">{note}</p>}
      {!asTable && drawing && legend}
      <div className="chart" ref={box}>
        {asTable && table ? <DataTable data={table} /> : drawing ?? (width > 0 && <p className="empty">{t(empty)}</p>)}
        {tip && drawing && (
          <div className="tip" style={{ left: Math.min(Math.max(tip.x, 70), width - 70), top: Math.max(tip.y, 34) }}>
            <b>{tip.title}</b>
            {tip.lines.map((l) => <div key={l}>{l}</div>)}
          </div>
        )}
      </div>
    </figure>
  )
}

export function Legend({ items }: { items: LegendItem[] }) {
  const { t } = useApp()
  if (!items.length) return null
  return (
    <div className="legend">
      {items.map((x) => <span key={x.label}><i className={x.line ? 'l' : ''} style={{ background: x.color }} />{t(x.label)}</span>)}
    </div>
  )
}

const TABLE_OF: Record<ChartKind, { source: TableSource; columns: string[] }> = {
  share: { source: 'ranking', columns: ['fabric', 'qty', 'share'] },
  pareto: { source: 'ranking', columns: ['fabric', 'share', 'cumulative'] },
  trend: { source: 'weekly', columns: [] },
  cumulative: { source: 'weekly', columns: [] },
  multiples: { source: 'ranking', columns: ['fabric', 'qty', 'entries'] },
  severity: { source: 'ranking', columns: ['fabric', 'entries', 'average', 'qty'] },
  change: { source: 'change', columns: [] },
  of: { source: 'of', columns: ['of', 'qty', 'share', 'entries'] },
  ofFabric: { source: 'ofFabric', columns: [] },
  weekday: { source: 'weekday', columns: [] },
}

/** A chart with its title, the question it answers, its tooltip and its table. */
export function ChartPanel({ chart, all, range, selected, children }: { chart: ChartKind; all: Entry[]; range: Range; selected?: string; children?: ReactNode }) {
  const { t, fmt } = useApp()
  const opts = { chart, fabrics: [], limit: DEFAULT_LIMIT[chart] }
  return (
    <section className="panel">
      <ChartFrame
        title={t(CHART_TITLE[chart])} note={t(CHART_QUESTION[chart])} empty={emptyText(chart)} legend={<Legend items={legendOf(opts, all, range)} />}
        table={buildTable({ ...TABLE_OF[chart], fabrics: [], limit: 0 }, all, range, t)}
      >
        {(width, tip) => drawChart(opts, all, range, t, { width, tip, fmt, selected })}
      </ChartFrame>
      {children}
    </section>
  )
}

const LEVEL_ICON: Record<Level, IconName> = { act: 'alert', watch: 'search', check: 'question', good: 'check' }

/** Messages with their next step. The level is written out, never shown by colour alone. */
export function InsightList({ items }: { items: Insight[] }) {
  const { t } = useApp()
  if (!items.length) return <p className="muted">{t('noInsights')}</p>
  return (
    <ul className="insights">
      {items.map((i) => (
        <li key={i.id}>
          <span className={'level ' + i.level}><Icon name={LEVEL_ICON[i.level]} />{t(`l_${i.level}`)}</span>
          <div><strong>{i.text}</strong><p>{i.action}</p></div>
        </li>
      ))}
    </ul>
  )
}
