import { cloneElement, useEffect, useId, useLayoutEffect, useRef, useState, type ComponentProps, type KeyboardEvent, type ReactElement, type ReactNode } from 'react'
import { CalendarIcon, CircleCheckIcon, CircleHelpIcon, DownloadIcon, SearchIcon, TriangleAlertIcon, type LucideIcon } from 'lucide-react'
import { enGB } from 'react-day-picker/locale/en-GB'
import { es } from 'react-day-picker/locale/es'
import { fr } from 'react-day-picker/locale/fr'
import { useApp } from '../app'
import { CHART_QUESTION, CHART_TITLE, DEFAULT_LIMIT, drawChart, emptyText, legendOf, type LegendItem, type Tip } from './charts'
import type { ChartKind, Entry, Lang, Range, TableSource } from '../lib/types'
import type { Insight, Level } from '../lib/insights'
import { buildTable, cellText, type TableData } from '../lib/tables'
import { errorText, LANGS, type Key } from '../lib/i18n'
import { codeOf } from '../lib/api'
import { parseDate } from '../lib/dates'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ButtonGroup } from '@/components/ui/button-group'
import { Calendar } from '@/components/ui/calendar'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Empty, EmptyContent, EmptyDescription, EmptyHeader } from '@/components/ui/empty'
import { Field, FieldContent, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '@/components/ui/input-group'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Spinner } from '@/components/ui/spinner'
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'

export const NUM = 'text-right tabular-nums'

/** On a phone, each row of the table becomes a block, so nothing is hidden on the side. */
export const STACKED =
  'max-md:[&_thead]:hidden max-md:[&_tbody]:block max-md:[&_tr]:block max-md:[&_tr]:py-3 max-md:[&_td]:block max-md:[&_td]:px-0 max-md:[&_td]:py-0.5 max-md:[&_td]:text-left max-md:[&_td]:whitespace-normal max-md:[&_td:empty]:hidden'

/** The logo: a fabric roll with its last piece cut off. The roll takes the text colour; the scrap is always mustard. */
export const Mark = () => (
  <svg aria-hidden="true" viewBox="12 44 234 152" className="h-7 w-auto shrink-0 group-data-[collapsible=icon]:h-auto group-data-[collapsible=icon]:w-8">
    <path fill="currentColor" fillRule="evenodd" d="M88 44A76 76 0 0 1 156.9 152H184L140 196H88A76 76 0 0 1 88 44ZM88 90A30 30 0 1 0 88 150A30 30 0 1 0 88 90Z" />
    <path className="fill-primary" d="M218 152H246V196H174Z" />
  </svg>
)

/** The top of a page: the title, with the page's actions (`children`) on its right, then an explanation, then the filters on their own line, at the right. */
export function PageHeader({ title, sub, filters, note, noteOnPhone = true, onClear, children }: {
  title: string; sub?: ReactNode; filters?: ReactNode; note?: string; noteOnPhone?: boolean; onClear?: false | (() => void); children?: ReactNode
}) {
  const { t } = useApp()
  // Fields here sit on the grey page, where the usual edge is under 3:1.
  const row = 'flex justify-end gap-4 [--input:var(--muted-foreground)]'
  return (
    <>
      <div className={cn(row, 'flex-wrap', sub ? 'items-end' : 'items-center')}>
        {/* A fixed base width, so that the text under the title never moves what is beside it. */}
        <div className={cn('min-w-0 flex-1 basis-36', sub && 'md:basis-48')}>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">{title}</h1>
          {sub}
        </div>
        {children}
      </div>
      {note && <p className={cn('-mt-3 text-sm text-muted-foreground', !noteOnPhone && 'max-md:hidden')}>{note}</p>}
      {/* "Clear filters" appears on the left of the filters, or under them when there is no room: it never moves the field someone is typing in. */}
      {filters && (
        <div className={cn(row, 'flex-wrap-reverse items-end gap-y-2')}>
          {onClear && <Button variant="ghost" onClick={onClear}>{t('clearFilters')}</Button>}
          {filters}
        </div>
      )}
    </>
  )
}

/** Card title that screen readers can also reach as a heading. */
export const Heading = (props: ComponentProps<typeof CardTitle>) => <CardTitle role="heading" aria-level={2} {...props} />

export const Loading = ({ text }: { text: string }) => (
  <Empty role="status"><EmptyHeader><Spinner role={undefined} aria-label={undefined} aria-hidden="true" /><EmptyDescription>{text}</EmptyDescription></EmptyHeader></Empty>
)

/** What to show when there is nothing, with an optional way out. */
export const Nothing = ({ text, children, ...rest }: { text: string; children?: ReactNode } & ComponentProps<'div'>) => (
  <Empty {...rest}><EmptyHeader><EmptyDescription>{text}</EmptyDescription></EmptyHeader>{children && <EmptyContent>{children}</EmptyContent>}</Empty>
)

/** The filters of a page, for PageHeader: side by side, each with its label above. They wrap when there is no room. */
export const Filters = ({ className, ...props }: ComponentProps<'div'>) => (
  <div className={cn('grid grid-cols-2 items-end gap-3 max-md:w-full max-[359px]:grid-cols-1 md:flex md:flex-wrap md:justify-end md:*:data-[slot=field]:w-40', className)} {...props} />
)

export interface Option<V> {
  value: V
  label: string
  /** Full name, when the label is a short form. */
  name?: string
  lang?: string
}

/** One choice among a few, all visible. */
export function Segmented<V extends string | number>({ options, value, onChange, label, className }: { options: Option<V>[]; value: V; onChange: (v: V) => void; label: string; className?: string }) {
  return (
    <ToggleGroup
      type="single" variant="outline" spacing={0} aria-label={label} value={String(value)} className={className}
      onValueChange={(k) => { const o = options.find((x) => String(x.value) === k); if (o) onChange(o.value) }} // empty when the current one is pressed again
    >
      {options.map((o) => (
        <ToggleGroupItem
          key={o.value} value={String(o.value)} lang={o.lang} title={o.name} aria-label={o.name}
          className="flex-auto px-3! data-[state=on]:border-foreground data-[state=on]:bg-foreground data-[state=on]:text-card"
        >
          {o.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

const LANG_OPTIONS: Option<Lang>[] = LANGS.map((l) => ({ value: l.code, label: l.code.toUpperCase(), name: l.label, lang: l.code }))
export const LanguageSwitch = ({ lang, onChange, label }: { lang: Lang; onChange: (l: Lang) => void; label: string }) => (
  <Segmented options={LANG_OPTIONS} value={lang} onChange={onChange} label={label} />
)

/** One choice in a list. */
export function Choose<V extends string | number>({ options, value, onChange, className, ...rest }: {
  options: Option<V>[]
  value: V
  onChange: (v: V) => void
  className?: string
  id?: string
  'aria-label'?: string
}) {
  const key = (v: V) => 'v' + v // an empty value is not allowed in the list
  return (
    <Select value={key(value)} onValueChange={(k) => { const o = options.find((x) => key(x.value) === k); if (o) onChange(o.value) }}>
      <SelectTrigger className={cn('w-full', className)} {...rest}><SelectValue /></SelectTrigger>
      <SelectContent position="popper" className="max-h-80">
        {options.map((o) => <SelectItem key={o.value} value={key(o.value)}>{o.label}</SelectItem>)}
      </SelectContent>
    </Select>
  )
}

/** The two files a page can be saved as. */
export function Downloads({ busy, disabled, onPick }: { busy: string; disabled?: boolean; onPick: (f: 'xlsx' | 'pdf') => void }) {
  const { t } = useApp()
  return (
    <ButtonGroup aria-label={t('download')}>
      {(['xlsx', 'pdf'] as const).map((f) => (
        <Button key={f} type="button" variant="outline" title={t(f === 'pdf' ? 'exportPdf' : 'exportExcel')} disabled={disabled || !!busy} onClick={() => onPick(f)}>
          {busy === f ? <Spinner aria-hidden="true" /> : <DownloadIcon />}{busy === f ? t('exporting') : f === 'pdf' ? 'PDF' : 'Excel'}
        </Button>
      ))}
    </ButtonGroup>
  )
}

export function IconButton({ icon: Icon, label, ...rest }: { icon: LucideIcon; label: string } & Omit<ComponentProps<typeof Button>, 'children'>) {
  return (
    <Button type="button" variant="ghost" size="icon" aria-label={label} title={label} {...rest}>
      <Icon />
    </Button>
  )
}

export function SearchInput({ value, onChange, ...rest }: { value: string; onChange: (v: string) => void; id?: string }) {
  return (
    <InputGroup>
      <InputGroupAddon><SearchIcon /></InputGroupAddon>
      <InputGroupInput type="search" value={value} onChange={(e) => onChange(e.target.value)} {...rest} />
    </InputGroup>
  )
}

/** A label above one control. The control receives its id and its error. */
export function FormField({ label, error, children, className }: { label: string; error?: string; children: ReactElement<{ id?: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string }>; className?: string }) {
  const id = useId()
  return (
    <Field className={cn('gap-2', className)} data-invalid={!!error || undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {cloneElement(children, { id, ...(error ? { 'aria-invalid': true, 'aria-describedby': id + '-error' } : {}) })}
      {error && <FieldError id={id + '-error'}>{error}</FieldError>}
    </Field>
  )
}

export function Check({ label, help, checked, disabled, onChange }: { label: string; help?: string; checked: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  const id = useId()
  return (
    <Field orientation="horizontal" data-disabled={disabled || undefined}>
      <Checkbox id={id} checked={checked} disabled={disabled} aria-describedby={help && id + '-help'} onCheckedChange={(v) => onChange(v === true)} />
      {help ? (
        <FieldContent><FieldLabel htmlFor={id}>{label}</FieldLabel><FieldDescription id={id + '-help'}>{help}</FieldDescription></FieldContent>
      ) : (
        <FieldLabel htmlFor={id} className="font-normal">{label}</FieldLabel>
      )}
    </Field>
  )
}

const CALENDAR = { fr, en: enGB, es }

/**
 * Date field that always reads and shows dd/mm/yyyy, whatever the language of the browser.
 * The button opens the calendar.
 */
export function DateInput({ value, onCommit, onInvalid, optional, onKeyDown, className, ...rest }: {
  value: string
  onCommit: (iso: string) => void
  onInvalid?: () => void
  optional?: boolean
  onKeyDown?: (e: KeyboardEvent<HTMLInputElement>) => void
  className?: string
  id?: string
  'aria-label'?: string
  'aria-invalid'?: boolean
  'data-col'?: string
}) {
  const { t, fmt, lang, toast } = useApp()
  const shown = value ? fmt.date(value) : ''
  const [text, setText] = useState(shown)
  const [open, setOpen] = useState(false)
  const skip = useRef(false)
  useEffect(() => setText(shown), [shown])
  const [y, m, d] = value.split('-').map(Number)
  const day = value ? new Date(y, m - 1, d) : undefined
  const year = (day ?? new Date()).getFullYear()
  return (
    <InputGroup className={className}>
      <InputGroupInput
        {...rest} type="text" inputMode="numeric" autoComplete="off" maxLength={10} placeholder={t('datePlaceholder')} value={text} className="tabular-nums"
        data-typing={text !== shown || undefined}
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
      <InputGroupAddon align="inline-end">
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <InputGroupButton size="icon-xs" tabIndex={-1} aria-label={t('openCalendar')} title={t('openCalendar')}><CalendarIcon /></InputGroupButton>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-auto p-0" aria-label={t('openCalendar')}>
            <Calendar
              mode="single" autoFocus locale={CALENDAR[lang]} selected={day} defaultMonth={day}
              captionLayout="dropdown" startMonth={new Date(year - 10, 0)} endMonth={new Date(year + 10, 11)}
              onSelect={(next) => {
                setOpen(false)
                if (!next) return // the chosen day was pressed again
                const iso = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`
                if (iso !== value) onCommit(iso)
              }}
            />
          </PopoverContent>
        </Popover>
      </InputGroupAddon>
    </InputGroup>
  )
}

/** Where the focus was before a dialog opened, to give it back. Dialogs here open from state, without a trigger of their own. */
export function useReturnFocus() {
  const [before] = useState(() => document.activeElement as HTMLElement | null)
  return (e: Event) => {
    e.preventDefault()
    before?.focus({ preventScroll: true })
    // That place may be gone or disabled by now: use the dialog still open, or the page.
    if (document.activeElement === document.body)
      (document.querySelector<HTMLElement>('[role=dialog] :is(input, select, textarea, button):not(:disabled)') ?? document.getElementById('main'))?.focus({ preventScroll: true })
  }
}

/** Modal form. `onSubmit` may throw an API error: it is shown inside and the dialog stays open. */
export function FormDialog({ title, submit, danger, onClose, onSubmit, children }: {
  title: string
  submit: string
  danger?: boolean
  onClose: () => void
  onSubmit: () => Promise<unknown> | unknown
  children?: ReactNode
}) {
  const { t } = useApp()
  const giveBack = useReturnFocus()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      {/* A click outside does not close it: what was typed would be lost. */}
      <DialogContent aria-describedby={undefined} className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg" onInteractOutside={(e) => e.preventDefault()} onCloseAutoFocus={giveBack}
        onEscapeKeyDown={(e) => { if ((e.target as HTMLElement).dataset.typing) e.preventDefault() }} // undoes the typing in a date field only
      >
        <form
          className="grid gap-5"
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
          <DialogHeader><DialogTitle className="text-lg leading-snug">{title}</DialogTitle></DialogHeader>
          {children}
          {error && <FieldError>{error}</FieldError>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>{t('cancel')}</Button>
            <Button type="submit" variant={danger ? 'destructive' : 'default'} disabled={busy}>{submit}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function DataTable({ data }: { data: TableData }) {
  const { fmt } = useApp()
  const cls = (i: number) => (['num', 'pct'].includes(data.columns[i].type) ? NUM : undefined)
  return (
    <Table>
      <TableHeader>
        <TableRow>{data.columns.map((c, i) => <TableHead key={c.key} scope="col" className={cls(i)}>{c.label}</TableHead>)}</TableRow>
      </TableHeader>
      <TableBody>
        {data.rows.map((r, n) => (
          <TableRow key={n}>{r.map((v, i) => <TableCell key={i} className={cls(i)}>{cellText(v, data.columns[i].type, fmt)}</TableCell>)}</TableRow>
        ))}
      </TableBody>
      {data.total && (
        <TableFooter>
          <TableRow>{data.total.map((v, i) => <TableCell key={i} className={cls(i)}>{cellText(v, data.columns[i].type, fmt)}</TableCell>)}</TableRow>
        </TableFooter>
      )}
    </Table>
  )
}

/** Measures the available width and shows the tooltip. With `asTable`, the same data as a table. */
export function ChartFrame({ legend, table, empty = 'noScrap', children }: { empty?: Key; table?: TableData; legend?: ReactNode; children: (width: number, tip: Tip) => ReactNode }) {
  const { t } = useApp()
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [tip, setTip] = useState<Parameters<Tip>[0]>(null)
  useLayoutEffect(() => {
    const el = box.current!
    const ro = new ResizeObserver(() => setWidth(Math.floor(el.clientWidth)))
    ro.observe(el)
    setWidth(Math.floor(el.clientWidth))
    return () => ro.disconnect()
  }, [])
  const drawing = width > 0 && !table ? children(width, setTip) : null
  return (
    <figure>
      {drawing && legend}
      <div className="relative [&>svg]:block [&>svg]:max-w-full" ref={box}>
        {table ? <DataTable data={table} /> : drawing ?? (width > 0 && <Nothing text={t(empty)} />)}
        {tip && drawing && (
          <div
            className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[calc(100%+10px)] rounded-lg bg-foreground px-2.5 py-1.5 text-xs text-card whitespace-nowrap shadow-xl"
            style={{ left: Math.min(Math.max(tip.x, 70), width - 70), top: Math.max(tip.y, 34) }}
          >
            <div className="font-medium">{tip.title}</div>
            {tip.lines.map((l) => <div key={l} className="tabular-nums opacity-80">{l}</div>)}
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
    <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {items.map((x) => (
        <span key={x.label} className="flex items-center gap-1.5">
          <i className={cn('w-3 rounded-[2px]', x.line ? 'h-0.5' : 'h-3')} style={{ background: x.color }} />{t(x.label)}
        </span>
      ))}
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
  const [asTable, setAsTable] = useState(false)
  const opts = { chart, fabrics: [], limit: DEFAULT_LIMIT[chart] }
  return (
    <Card role="region" aria-label={t(CHART_TITLE[chart])} className="min-w-0">
      <CardHeader>
        <Heading>{t(CHART_TITLE[chart])}</Heading>
        <CardDescription>{t(CHART_QUESTION[chart])}</CardDescription>
        <CardAction><Button type="button" variant="outline" size="sm" onClick={() => setAsTable(!asTable)}>{t(asTable ? 'asChart' : 'asTable')}</Button></CardAction>
      </CardHeader>
      <CardContent>
        <ChartFrame empty={emptyText(chart)} legend={<Legend items={legendOf(opts, all, range)} />} table={asTable ? buildTable({ ...TABLE_OF[chart], fabrics: [], limit: 0 }, all, range, t) : undefined}>
          {(width, tip) => drawChart(opts, all, range, t, { width, tip, fmt, selected })}
        </ChartFrame>
        {children}
      </CardContent>
    </Card>
  )
}

const LEVEL: Record<Level, { icon: LucideIcon; variant: ComponentProps<typeof Badge>['variant']; colour?: string }> = {
  act: { icon: TriangleAlertIcon, variant: 'destructive' },
  watch: { icon: SearchIcon, variant: 'outline', colour: 'border-primary bg-accent text-warning' },
  check: { icon: CircleHelpIcon, variant: 'secondary' },
  good: { icon: CircleCheckIcon, variant: 'outline', colour: 'text-success' },
}

/** Messages with their next step. The level is written out, never shown by colour alone. */
export function InsightList({ items }: { items: Insight[] }) {
  const { t } = useApp()
  if (!items.length) return <p className="text-sm text-muted-foreground">{t('noInsights')}</p>
  return (
    <ul className="divide-y text-sm">
      {items.map((i) => {
        const { icon: Icon, variant, colour } = LEVEL[i.level]
        return (
          <li key={i.id} className="grid gap-x-4 gap-y-1.5 py-3 first:pt-0 last:pb-0 sm:grid-cols-[6.5rem_minmax(0,1fr)]">
            <Badge variant={variant} className={colour}><Icon />{t(`l_${i.level}`)}</Badge>
            <div className="max-w-[90ch]"><p className="font-medium">{i.text}</p><p className="text-muted-foreground">{i.action}</p></div>
          </li>
        )
      })}
    </ul>
  )
}
