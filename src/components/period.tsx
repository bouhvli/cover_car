import { useState, type CSSProperties } from 'react'
import { useApp } from '../app'
import type { Range } from '../lib/types'
import { inRange, sum } from '../lib/stats'
import { isoWeek, periodRange, today, weekLabel, weekRange, weeksInYear, type Period } from '../lib/dates'
import { DateInput, Field, Icon, PieceSwitch } from './ui'

/** The period on one strip of fabric. The ruler shows the scrap of each week, to see where to click. */
export function PeriodPicker({ value, onChange }: { value: Period; onChange: (p: Period) => void }) {
  const { t, fmt, data } = useApp()
  const [over, setOver] = useState<number | null>(null)
  const range = periodRange(value)
  const years = new Set([isoWeek(today()).year, ...data.entries.map((e) => isoWeek(e.date).year)])
  if (value.mode === 'iso') years.add(value.year)
  const short = (r: Range) => `${fmt.date(r.from).slice(0, 5)} - ${fmt.date(r.to).slice(0, 5)}`

  const mode = (
    <PieceSwitch
      label={t('period')} height={50} pad={0.75} value={value.mode}
      options={[{ value: 'iso', text: t('byWeek'), width: 118 }, { value: 'custom', text: t('customDates'), width: 124 }]}
      onChange={(m) => onChange(m === 'iso' ? { mode: 'iso', year: isoWeek(range.from).year, week: null } : { mode: 'custom', ...range })}
    />
  )
  if (value.mode === 'custom')
    return (
      <div className="filterbar" role="group" aria-label={t('period')}>
        {mode}
        <DateRange from={value.from} to={value.to} onChange={(r) => onChange({ mode: 'custom', ...r })} />
        <output className="wide"><small>{t('totalNok')}</small><b>{fmt.num(sum(inRange(data.entries, range)))} m</b></output>
      </div>
    )

  const { year, week } = value
  const count = weeksInYear(year)
  const weeks = Array.from({ length: count }, (_, i) => weekRange(year, i + 1))
  const metres = weeks.map((r) => sum(inRange(data.entries, r)))
  const most = Math.max(...metres)
  const pick = (w: number | null) => onChange({ mode: 'iso', year, week: w })
  const step = (by: number) => pick(((week ?? 0) + by + count + 1) % (count + 1) || null) // goes through "all weeks" at both ends
  return (
    <div className="filterbar iso" role="group" aria-label={t('period')}>
      {mode}
      <Field label={t('isoYear')} className="year">
        <select value={year} onChange={(e) => onChange({ mode: 'iso', year: +e.target.value, week: null })}>
          {[...years].sort((a, b) => b - a).map((y) => <option key={y}>{y}</option>)}
        </select>
      </Field>
      <div className="step">
        <button type="button" aria-label={t('previousWeek')} title={t('previousWeek')} onClick={() => step(-1)}><Icon name="left" /></button>
        <Field label={t('week')} className={week ? 'on' : ''}>
          <select className="weeks" value={week ?? ''} onChange={(e) => pick(+e.target.value || null)}>
            <option value="">{t('allWeeks')}</option>
            {weeks.map((r, i) => <option key={i} value={i + 1}>{weekLabel(i + 1)} ({short(r)})</option>)}
          </select>
        </Field>
        <button type="button" aria-label={t('nextWeek')} title={t('nextWeek')} onClick={() => step(1)}><Icon name="right" /></button>
      </div>
      <output>
        <small>{over ? `${weekLabel(over)}, ${short(weeks[over - 1])}` : `${fmt.date(range.from)} - ${fmt.date(range.to)}`}</small>
        <b>{fmt.num(over ? metres[over - 1] : sum(inRange(data.entries, range)))} m NOK</b>
      </output>
      {/* A second way to use the list above, for the mouse only. */}
      <div className="ruler" aria-hidden="true" style={{ '--n': count } as CSSProperties} onMouseLeave={() => setOver(null)}>
        {metres.map((m, i) => (
          <span key={i} className={week === i + 1 ? 'on' : undefined} onMouseEnter={() => setOver(i + 1)} onClick={() => pick(week === i + 1 ? null : i + 1)}>
            <i style={{ height: m ? `max(3px, ${(m / most) * 88}%)` : 0 }} />
            {(week === i + 1 || (i % 4 === 0 && (!week || Math.abs(week - i - 1) > 2))) && <small>{weekLabel(i + 1)}</small>}
          </span>
        ))}
      </div>
    </div>
  )
}

/** Two date fields. Picking a start after the end moves the end with it, and the reverse. */
export function DateRange({ from, to, onChange }: { from: string; to: string; onChange: (r: { from: string; to: string }) => void }) {
  const { t } = useApp()
  return (
    <>
      <Field label={t('from')}>
        <DateInput value={from} onCommit={(v) => onChange({ from: v, to: v > to ? v : to })} />
      </Field>
      <Field label={t('to')}>
        <DateInput value={to} onCommit={(v) => onChange({ from: v < from ? v : from, to: v })} />
      </Field>
    </>
  )
}
