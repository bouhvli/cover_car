import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useApp } from '../app'
import type { Entry, Range } from '../lib/types'
import { change, inRange, rankBy, sum, summarize } from '../lib/stats'
import { periodRange, weekRange, yearRange } from '../lib/dates'
import { comparable, insights } from '../lib/insights'
import { buildTable } from '../lib/tables'
import { ticks } from '../components/charts'
import { ChartPanel, DataTable, InsightList } from '../components/ui'
import { PeriodPicker } from '../components/period'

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
      <div className="head"><h1>{t('dashboard')}</h1></div>
      <PeriodPicker value={period} onChange={setPeriod} />
      {entries.length ? (
        <>
          <Strip entries={entries} />
          <Kpis all={data.entries} range={range} />
          <section className="panel">
            <div className="panel-head"><h2>{t('insights')}</h2><Link className="small" to="/analysis">{t('seeAnalysis')}</Link></div>
            <InsightList items={insights(data.entries, range, t, fmt).slice(0, 4)} />
          </section>
          <div className="two">
            <ChartPanel chart="share" all={data.entries} range={range} />
            <ChartPanel chart="trend" all={data.entries} range={trendRange} selected={selected} />
            <ChartPanel chart="multiples" all={data.entries} range={trendRange} />
            <ChartPanel chart="cumulative" all={data.entries} range={trendRange} />
            <ChartPanel chart="ofFabric" all={data.entries} range={range} />
            <ChartPanel chart="severity" all={data.entries} range={range} />
            {compared && <ChartPanel chart="change" all={data.entries} range={range} />}
            <ChartPanel chart="weekday" all={data.entries} range={range} />
          </div>
          <section className="panel">
            <div className="panel-head"><h2>{t('latest')}</h2><Link className="small" to="/entries">{t('seeAll')}</Link></div>
            <DataTable data={latest} />
          </section>
          <p className="muted small">{t('shareNote')}</p>
        </>
      ) : (
        <div className="panel empty"><p>{t('noScrap')}</p><Link className="btn primary" to="/entries">{t('addEntries')}</Link></div>
      )}
    </>
  )
}

/** The total, unrolled to scale: each piece is one fabric, the tape below counts metres. */
function Strip({ entries }: { entries: Entry[] }) {
  const { t, fmt } = useApp()
  const [open, setOpen] = useState<number | null>(null)
  const rows = rankBy(entries, 'fabric')
  const total = sum(entries)
  if (!total) return null
  const marks = ticks(total, 5).filter((v) => v < total * 0.93)
  const shown = open === null ? null : rows[open]
  return (
    <section>
      <div className="strip-head">
        <strong>{t('stripTitle', { x: fmt.num(total) })}</strong>
        <span className="muted" aria-live="polite">{shown && `${shown.key}: ${fmt.num(shown.qty)} m, ${fmt.pct(shown.share)}`}</span>
      </div>
      <div className="strip" onMouseLeave={() => setOpen(null)}>
        {rows.map((r, i) => (
          <button
            key={r.key} type="button" style={{ flex: `${r.qty} 1 0` }} aria-label={`${r.key}: ${fmt.num(r.qty)} m, ${fmt.pct(r.share)}`}
            onMouseEnter={() => setOpen(i)} onFocus={() => setOpen(i)} onBlur={() => setOpen(null)} onClick={() => setOpen(i)}
          >
            <span><b>{r.key}</b>{fmt.num(r.qty)} m</span>
          </button>
        ))}
      </div>
      <div className="tape" aria-hidden="true">
        {marks.map((v) => <i key={v} style={{ left: `${(v / total) * 100}%` }} />)}
        {marks.map((v) => <span key={v} style={{ left: `${(v / total) * 100}%` }}>{fmt.num(v)}</span>)}
        <i style={{ right: 0 }} />
        <span style={{ right: 0, transform: 'none' }}>{fmt.num(total)} m</span>
      </div>
    </section>
  )
}

export function Kpis({ all, range, compare = true }: { all: Entry[]; range: Range; compare?: boolean }) {
  const { t, fmt } = useApp()
  const s = summarize(inRange(all, range))
  const delta = change(s.total, sum(inRange(all, comparable(all, range).before)))
  return (
    <dl className="kpis">
      <div>
        <dt>{t('totalNok')}</dt>
        <dd>{fmt.num(s.total)} m{compare && <small>{delta === null ? t('noPrevious') : t('vsPrevious', { x: fmt.signedPct(delta) })}</small>}</dd>
      </div>
      <div><dt>{t('fabricsWithScrap')}</dt><dd>{fmt.num(s.fabrics)}</dd></div>
      <div><dt>{t('topFabric')}</dt><dd>{s.top?.key ?? '-'}</dd></div>
      <div><dt>{t('topShare')}</dt><dd>{s.top ? fmt.pct(s.top.share) : '-'}</dd></div>
    </dl>
  )
}
