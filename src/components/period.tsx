import { useState, type ReactNode } from 'react'
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import { useApp } from '../app'
import type { Range } from '../lib/types'
import { inRange, sum } from '../lib/stats'
import { isoWeek, periodRange, today, weekLabel, weekRange, weeksInYear, type Period } from '../lib/dates'
import { Choose, DateInput, Filters, FormField, PageHeader, Segmented } from './common'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { ButtonGroup } from '@/components/ui/button-group'
import { Card, CardContent } from '@/components/ui/card'
import { Field, FieldLabel } from '@/components/ui/field'

/** Page title with the period filters on its right, then the scrap of each week as small columns, to see where to click. `children` are the page's actions. */
export function PeriodHeader({ title, value, onChange, children }: { title: string; value: Period; onChange: (p: Period) => void; children?: ReactNode }) {
  const { t, fmt, data } = useApp()
  const [over, setOver] = useState<number | null>(null)
  const range = periodRange(value)
  const years = new Set([isoWeek(today()).year, ...data.entries.map((e) => isoWeek(e.date).year)])
  if (value.mode === 'iso') years.add(value.year)
  const short = (r: Range) => `${fmt.date(r.from).slice(0, 5)} - ${fmt.date(r.to).slice(0, 5)}`

  const mode = (
    <Segmented
      label={t('period')} value={value.mode} className="col-span-full max-md:w-full"
      options={[{ value: 'iso', label: t('byWeek') }, { value: 'custom', label: t('customDates') }]}
      onChange={(m) => onChange(m === 'iso' ? { mode: 'iso', year: isoWeek(range.from).year, week: null } : { mode: 'custom', ...range })}
    />
  )
  const header = (label: string, metres: number, filters: ReactNode) => (
    <PageHeader
      title={title}
      sub={
        <output className="mt-1 flex flex-wrap gap-x-2 text-sm whitespace-nowrap tabular-nums">
          <span className="text-muted-foreground">{label}</span>
          <b className="font-semibold">{fmt.num(metres)} m NOK</b>
        </output>
      }
    >
      {children}
      <Filters role="group" aria-label={t('period')}>{mode}{filters}</Filters>
    </PageHeader>
  )
  if (value.mode === 'custom')
    return <>{header(
      `${fmt.date(range.from)} - ${fmt.date(range.to)}`, sum(inRange(data.entries, range)),
      <DateRange from={value.from} to={value.to} onChange={(r) => onChange({ mode: 'custom', ...r })} />,
    )}</> // same shape as below, so the focus stays on the switch

  const { year, week } = value
  const count = weeksInYear(year)
  const weeks = Array.from({ length: count }, (_, i) => weekRange(year, i + 1))
  const metres = weeks.map((r) => sum(inRange(data.entries, r)))
  const most = Math.max(...metres)
  const pick = (w: number | null) => onChange({ mode: 'iso', year, week: w })
  const step = (by: number) => pick(((week ?? 0) + by + count + 1) % (count + 1) || null) // goes through "all weeks" at both ends
  return (
    <>
      {header(
        over ? `${weekLabel(over)}, ${short(weeks[over - 1])}` : `${fmt.date(range.from)} - ${fmt.date(range.to)}`,
        over ? metres[over - 1] : sum(inRange(data.entries, range)),
        <>
          <FormField label={t('isoYear')} className="col-span-full md:w-24!">
            <Choose value={year} options={[...years].sort((a, b) => b - a).map((y) => ({ value: y, label: String(y) }))} onChange={(y) => onChange({ mode: 'iso', year: y, week: null })} />
          </FormField>
          <Field className="col-span-full gap-2 md:w-64!">
            <FieldLabel htmlFor="period-week">{t('week')}</FieldLabel>
            <ButtonGroup className="w-full">
              <Button type="button" variant="outline" size="icon" aria-label={t('previousWeek')} title={t('previousWeek')} onClick={() => step(-1)}><ChevronLeftIcon /></Button>
              <Choose
                id="period-week" className="min-w-0 flex-1" value={week ?? 0} onChange={(w) => pick(w || null)}
                options={[{ value: 0, label: t('allWeeks') }, ...weeks.map((r, i) => ({ value: i + 1, label: `${weekLabel(i + 1)} (${short(r)})` }))]}
              />
              <Button type="button" variant="outline" size="icon" aria-label={t('nextWeek')} title={t('nextWeek')} onClick={() => step(1)}><ChevronRightIcon /></Button>
            </ButtonGroup>
          </Field>
        </>,
      )}
      {/* A second way to use the week list, for the mouse only. */}
      <Card size="sm" className="max-md:hidden" aria-hidden="true">
        <CardContent><div className="flex" onMouseLeave={() => setOver(null)}>
          {metres.map((m, i) => {
            const on = week === i + 1
            return (
              <div key={i} className="group min-w-0 flex-1 cursor-pointer" onMouseEnter={() => setOver(i + 1)} onClick={() => pick(on ? null : i + 1)}>
                <div className={cn('flex h-9 items-end rounded-t-sm border-b px-[15%] group-hover:bg-muted', on && 'bg-accent')}>
                  <div className={cn('w-full rounded-t-[2px]', on ? 'bg-chart-2' : 'bg-chart-1')} style={{ height: m ? `max(3px, ${(m / most) * 88}%)` : 0 }} />
                </div>
                <div className="relative h-5">
                  {(on || (i % 4 === 0 && (!week || Math.abs(week - i - 1) > 2))) && (
                    <span className={cn('absolute top-1 left-1/2 -translate-x-1/2 text-xs text-muted-foreground', on && 'font-medium text-foreground')}>{weekLabel(i + 1)}</span>
                  )}
                </div>
              </div>
            )
          })}
        </div></CardContent>
      </Card>
    </>
  )
}

/** Two date fields. Picking a start after the end moves the end with it, and the reverse. */
export function DateRange({ from, to, onChange }: { from: string; to: string; onChange: (r: { from: string; to: string }) => void }) {
  const { t } = useApp()
  return (
    <>
      <FormField label={t('from')}><DateInput value={from} onCommit={(v) => onChange({ from: v, to: v > to ? v : to })} /></FormField>
      <FormField label={t('to')}><DateInput value={to} onCommit={(v) => onChange({ from: v < from ? v : from, to: v })} /></FormField>
    </>
  )
}
