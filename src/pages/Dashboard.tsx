import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useApp } from '../app'
import type { Entry, Range } from '../lib/types'
import { change, inRange, rankBy, sum, summarize } from '../lib/stats'
import { periodRange, weekRange, yearRange } from '../lib/dates'
import { comparable, insights } from '../lib/insights'
import { buildTable } from '../lib/tables'
import { ticks } from '../components/charts'
import { ChartPanel, DataTable, Heading, InsightList, Nothing } from '../components/common'
import { PeriodHeader } from '../components/period'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader } from '@/components/ui/card'

export function Dashboard() {
  const { t, data, period, setPeriod, fmt } = useApp()
  const range = periodRange(period)
  const entries = inRange(data.entries, range)
  // One week is a single point, so the curve keeps showing its whole year with that week marked.
  const trendRange = period.mode === 'iso' ? yearRange(period.year) : range
  const selected = period.mode === 'iso' && period.week ? weekRange(period.year, period.week).from : undefined
  const compared = sum(inRange(data.entries, comparable(data.entries, range).before)) > 0
  const latest = buildTable({ source: 'entries', columns: [], fabrics: [], limit: 0 }, entries, range, t)
  latest.rows = latest.rows.slice(-6).reverse()
  latest.total = undefined

  return (
    <>
      <PeriodHeader title={t('dashboard')} value={period} onChange={setPeriod} />
      {entries.length ? (
        <>
          <Kpis all={data.entries} range={range} />
          <Strip entries={entries} />
          <Card>
            <CardHeader>
              <Heading>{t('insights')}</Heading>
              <CardAction><Button variant="outline" size="sm" asChild><Link to="/analysis">{t('seeAnalysis')}</Link></Button></CardAction>
            </CardHeader>
            <CardContent><InsightList items={insights(data.entries, range, t, fmt).slice(0, 4)} /></CardContent>
          </Card>
          <div className="grid gap-6 *:last:nth-[odd]:col-span-full xl:grid-cols-2">
            <ChartPanel chart="share" all={data.entries} range={range} />
            <ChartPanel chart="trend" all={data.entries} range={trendRange} selected={selected} />
            <ChartPanel chart="multiples" all={data.entries} range={trendRange} />
            <ChartPanel chart="cumulative" all={data.entries} range={trendRange} />
            <ChartPanel chart="ofFabric" all={data.entries} range={range} />
            <ChartPanel chart="severity" all={data.entries} range={range} />
            {compared && <ChartPanel chart="change" all={data.entries} range={range} />}
            <ChartPanel chart="weekday" all={data.entries} range={range} />
          </div>
          <Card>
            <CardHeader>
              <Heading>{t('latest')}</Heading>
              <CardAction><Button variant="outline" size="sm" asChild><Link to="/entries">{t('seeAll')}</Link></Button></CardAction>
            </CardHeader>
            <CardContent><DataTable data={latest} /></CardContent>
          </Card>
          <p className="text-sm text-muted-foreground">{t('shareNote')}</p>
        </>
      ) : (
        <Card><Nothing text={t('noScrap')}><Button asChild><Link to="/entries">{t('addEntries')}</Link></Button></Nothing></Card>
      )}
    </>
  )
}

/** The total to scale: each part is one fabric, the ruler below counts metres. */
function Strip({ entries }: { entries: Entry[] }) {
  const { t, fmt } = useApp()
  const [open, setOpen] = useState<number | null>(null)
  const rows = rankBy(entries, 'fabric')
  const total = sum(entries)
  if (!total) return null
  const marks = ticks(total, 5).filter((v) => v < total * 0.93)
  const shown = open === null ? null : rows[open]
  return (
    <Card>
      <CardHeader>
        <Heading>{t('stripTitle', { x: fmt.num(total) })}</Heading>
        <CardDescription aria-live="polite" className="min-h-5 tabular-nums">{shown && `${shown.key}: ${fmt.num(shown.qty)} m, ${fmt.pct(shown.share)}`}</CardDescription>
      </CardHeader>
      <CardContent className="gap-1">
        <div className="flex h-14 gap-0.5" onMouseLeave={() => setOpen(null)}>
          {rows.map((r, i) => (
            <button
              key={r.key} type="button" style={{ flex: `${r.qty} 1 0` }} aria-label={`${r.key}: ${fmt.num(r.qty)} m, ${fmt.pct(r.share)}`}
              className={cn(
                '@container-[size] flex min-w-[3px] cursor-default items-center overflow-hidden text-left text-xs whitespace-nowrap outline-none first:rounded-l-md last:rounded-r-md hover:opacity-85 focus-visible:z-10 focus-visible:ring-3 focus-visible:ring-ring',
                i ? 'bg-chart-1 text-white' : 'bg-chart-2 text-foreground',
              )}
              onMouseEnter={() => setOpen(i)} onFocus={() => setOpen(i)} onBlur={() => setOpen(null)} onClick={() => setOpen(i)}
            >
              <span className="hidden px-2 @min-[70px]:block"><b className="block text-sm font-medium">{r.key}</b>{fmt.num(r.qty)} m</span>
            </button>
          ))}
        </div>
        <div className="relative h-6 border-t text-xs text-muted-foreground tabular-nums" aria-hidden="true">
          {marks.map((v, i) => (
            <span key={v} className={cn('absolute top-0 border-l pt-1.5 whitespace-nowrap', i === 0 && 'pl-1')} style={{ left: `${(v / total) * 100}%` }}><span className={cn('block', i > 0 && '-translate-x-1/2')}>{fmt.num(v)}</span></span>
          ))}
          <span className="absolute top-0 right-0 border-r pt-1.5 pr-1">{fmt.num(total)} m</span>
        </div>
      </CardContent>
    </Card>
  )
}

export function Kpis({ all, range, compare = true }: { all: Entry[]; range: Range; compare?: boolean }) {
  const { t, fmt } = useApp()
  const s = summarize(inRange(all, range))
  const delta = change(s.total, sum(inRange(all, comparable(all, range).before)))
  const cards: { label: string; value: string; note?: string }[] = [
    { label: t('totalNok'), value: `${fmt.num(s.total)} m`, note: compare ? (delta === null ? t('noPrevious') : t('vsPrevious', { x: fmt.signedPct(delta) })) : undefined },
    { label: t('fabricsWithScrap'), value: fmt.num(s.fabrics) },
    { label: t('topFabric'), value: s.top?.key ?? '-' },
    { label: t('topShare'), value: s.top ? fmt.pct(s.top.share) : '-' },
  ]
  return (
    <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">
      {cards.map((c) => (
        <Card key={c.label} size="sm" className="gap-2">
          <CardHeader><CardDescription>{c.label}</CardDescription><p className="text-2xl font-semibold wrap-anywhere tabular-nums">{c.value}</p></CardHeader>
          {c.note && <CardFooter className="mt-auto text-xs text-muted-foreground">{c.note}</CardFooter>}
        </Card>
      ))}
    </div>
  )
}
