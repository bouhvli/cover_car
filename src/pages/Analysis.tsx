import { useId, useRef, useState } from 'react'
import { CheckIcon, ChevronDownIcon, PlusIcon } from 'lucide-react'
import { useApp } from '../app'
import type { Entry, Range } from '../lib/types'
import { api } from '../lib/api'
import { change, inRange, rankBy, sum, weeklyMatrix } from '../lib/stats'
import { periodRange } from '../lib/dates'
import { comparable, decisions, insights, priority, vitalFew } from '../lib/insights'
import { onShade, SHADES, shade } from '../components/charts'
import { ChartPanel, Downloads, Heading, InsightList, Nothing, NUM, Segmented } from '../components/common'
import { PeriodHeader } from '../components/period'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { FieldTitle } from '@/components/ui/field'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'

export function Analysis() {
  const { t, fmt, data, project, user, period, setPeriod, toast, fail } = useApp()
  const [busy, setBusy] = useState('')
  const simulated = useRef('') // what the simulator says now, for the PDF
  const range = periodRange(period)
  const entries = inRange(data.entries, range)
  const ranked = rankBy(entries, 'fabric')
  const vital = vitalFew(ranked).at(-1)
  const compared = sum(inRange(data.entries, comparable(data.entries, range).before)) > 0

  const download = async (format: 'xlsx' | 'pdf') => {
    setBusy(format)
    try {
      const { exportPdf, exportXlsx } = await import('../lib/export')
      const file = `${project.name} ${range.from} ${range.to}`
      const input = { title: file, file, project: project.name, range, entries: data.entries, userName: user.name, t, fmt }
      if (format === 'xlsx') await exportXlsx(input)
      else {
        const { analysisPages } = await import('../lib/analysisPdf')
        await exportPdf(analysisPages(data.entries, range, t, fmt, simulated.current), { ...input, title: t('analysis') })
      }
      await api('POST', `/projects/${project.id}/exports`, { format, title: file, from: range.from, to: range.to })
      toast({ text: t('exported') })
    } catch (e) {
      fail(e)
    } finally {
      setBusy('')
    }
  }

  return (
    <>
      <PeriodHeader title={t('analysis')} value={period} onChange={setPeriod}><Downloads busy={busy} disabled={!entries.length} onPick={download} /></PeriodHeader>
      {!ranked.length ? (
        <Card><Nothing text={t('noScrap')} /></Card>
      ) : (
        <>
          <Card>
            <CardHeader><Heading>{t('insights')}</Heading></CardHeader>
            <CardContent>
              <InsightList items={insights(data.entries, range, t, fmt)} />
              <Collapsible>
                <CollapsibleTrigger asChild><Button variant="ghost" size="sm" className="group/how -ml-2.5">{t('howMade')}<ChevronDownIcon className="transition-transform group-data-[state=open]/how:rotate-180" /></Button></CollapsibleTrigger>
                <CollapsibleContent><p className="max-w-[90ch] pt-2 text-muted-foreground">{t('howMadeText')}</p></CollapsibleContent>
              </Collapsible>
            </CardContent>
          </Card>
          <Ranking all={data.entries} range={range} />
          <WhatIf key={range.from + range.to} entries={entries} onResult={(s) => { simulated.current = s }} />
          <ChartPanel chart="pareto" all={data.entries} range={range}>
            {vital && <p>{t('paretoNote', { n: vital.rank, m: ranked.length, x: fmt.pct(vital.cumulative) })}</p>}
          </ChartPanel>
          <div className="grid gap-6 *:last:nth-[odd]:col-span-full xl:grid-cols-2">
            <ChartPanel chart="ofFabric" all={data.entries} range={range} />
            <ChartPanel chart="severity" all={data.entries} range={range} />
            <ChartPanel chart="trend" all={data.entries} range={range} />
            <ChartPanel chart="of" all={data.entries} range={range} />
            {compared && <ChartPanel chart="change" all={data.entries} range={range} />}
          </div>
          <WeeklyHistory entries={entries} range={range} />
          <p className="text-sm text-muted-foreground">{t('shareNote')}</p>
        </>
      )}
    </>
  )
}

const DECISION = { first: 'default', continue: 'secondary', watch: 'outline', none: 'ghost' } as const

function Ranking({ all, range }: { all: Entry[]; range: Range }) {
  const { t, fmt } = useApp()
  const rows = rankBy(inRange(all, range), 'fabric')
  const before = new Map(rankBy(inRange(all, comparable(all, range).before), 'fabric').map((r) => [r.key, r.qty]))
  const todo = decisions(all, range)
  return (
    <Card>
      <CardHeader><Heading>{t('ranking')}</Heading></CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead scope="col" className={NUM}>{t('rank')}</TableHead><TableHead scope="col">{t('fabric')}</TableHead><TableHead scope="col">{t('decision')}</TableHead>
              {(['qtyNok', 'share', 'cumulative', 'entries', 'previous', 'evolution'] as const).map((k) => <TableHead key={k} scope="col" className={NUM}>{t(k)}</TableHead>)}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => {
              const prev = before.get(r.key) ?? 0
              const delta = change(r.qty, prev)
              const what = todo.get(r.key) ?? 'none'
              return (
                <TableRow key={r.key}>
                  <TableCell className={NUM}>{r.rank}</TableCell><TableCell className="font-medium">{r.key}</TableCell>
                  <TableCell><Badge variant={DECISION[what]} className={cn(what === 'none' && 'px-0 text-muted-foreground')}>{t(`d_${what}`)}</Badge></TableCell>
                  <TableCell className={NUM}>{fmt.num(r.qty)}</TableCell>
                  <TableCell className={NUM}>{fmt.pct(r.share)}</TableCell><TableCell className={NUM}>{fmt.pct(r.cumulative)}</TableCell><TableCell className={NUM}>{r.entries}</TableCell>
                  <TableCell className={NUM}>{prev ? fmt.num(prev) : '-'}</TableCell><TableCell className={NUM}>{delta === null ? '-' : fmt.signedPct(delta)}</TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}

/** Shows what cutting the scrap of chosen fabrics would save. Starts on the ones to fix first. */
function WhatIf({ entries, onResult }: { entries: Entry[]; onResult: (text: string) => void }) {
  const { t, fmt } = useApp()
  const ranked = rankBy(entries, 'fabric')
  const [chosen, setChosen] = useState(() => priority(ranked).map((r) => r.key))
  const [cut, setCut] = useState(50)
  const on = useId()
  const total = sum(entries)
  const saved = Math.round(ranked.filter((r) => chosen.includes(r.key)).reduce((s, r) => s + r.qty, 0) * cut) / 100
  const result = t('whatIfSaved', { x: fmt.num(saved) })
  const rest = t('whatIfRest', { p: fmt.pct(saved / total), r: fmt.num(Math.round((total - saved) * 1000) / 1000), y: fmt.num(total) })
  onResult(`${t('whatIfCut')} ${fmt.pct(cut / 100)} (${chosen.join(', ') || '-'}).\n${result}. ${rest}`)
  return (
    <Card>
      <CardHeader><Heading>{t('whatIf')}</Heading></CardHeader>
      <CardContent className="gap-6 lg:grid lg:grid-cols-[auto_minmax(0,1fr)_minmax(12rem,24%)] lg:items-start">
        <div className="grid justify-items-start gap-2">
          <FieldTitle aria-hidden="true">{t('whatIfCut')}</FieldTitle>
          <Segmented label={t('whatIfCut')} value={cut} onChange={setCut} options={[10, 25, 50, 75, 100].map((v) => ({ value: v, label: fmt.pct(v / 100) }))} />
        </div>
        <div className="grid gap-2">
          <FieldTitle id={on}>{t('whatIfOn')}</FieldTitle>
          <ToggleGroup type="multiple" variant="outline" size="sm" aria-labelledby={on} className="flex-wrap" value={chosen} onValueChange={setChosen}>
            {ranked.map((r) => (
              <ToggleGroupItem key={r.key} value={r.key} className="data-[state=on]:border-foreground data-[state=on]:bg-foreground data-[state=on]:text-card">
                {chosen.includes(r.key) ? <CheckIcon /> : <PlusIcon />}{r.key}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        <output aria-live="polite" className="text-balance">
          <strong className="block text-2xl font-semibold">{result}</strong>
          <span className="text-muted-foreground">{rest}</span>
        </output>
      </CardContent>
    </Card>
  )
}

/** Like the "Weekly History" sheet: darker means more metres that week. */
function WeeklyHistory({ entries, range }: { entries: Entry[]; range: Range }) {
  const { t, fmt } = useApp()
  const m = weeklyMatrix(entries, range)
  return (
    <Card>
      <CardHeader><Heading>{t('weeklyMatrix')}</Heading></CardHeader>
      <CardContent>
        <div tabIndex={0} role="region" aria-label={t('weeklyMatrix')} className="overflow-x-auto rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50 *:data-[slot=table-container]:overflow-visible">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead scope="col" className="sticky left-0 z-10 bg-card">{t('fabric')}</TableHead>
                {m.weeks.map((w) => <TableHead key={w.from} scope="col" title={fmt.date(w.from)} className="text-center">{w.label}</TableHead>)}
                <TableHead scope="col" className={NUM}>{t('total')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {m.rows.map((r) => (
                <TableRow key={r.fabric}>
                  <TableCell className="sticky left-0 z-10 bg-card font-medium">{r.fabric}</TableCell>
                  {r.cells.map((v, i) => {
                    const level = v ? shade(v, m.max) : -1
                    return <TableCell key={i} className="min-w-10 border-2 border-card text-center text-muted-foreground tabular-nums" style={v ? { background: SHADES[level], color: onShade(level) } : undefined}>{v ? fmt.num(v) : '-'}</TableCell>
                  })}
                  <TableCell className={cn(NUM, 'font-medium')}>{fmt.num(r.total)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  )
}
