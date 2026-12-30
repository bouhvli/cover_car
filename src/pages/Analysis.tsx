import { useRef, useState } from 'react'
import { useApp } from '../app'
import type { Entry, Range } from '../lib/types'
import { api } from '../lib/api'
import { change, inRange, rankBy, sum, weeklyMatrix } from '../lib/stats'
import { periodRange } from '../lib/dates'
import { comparable, decisions, insights, priority, vitalFew } from '../lib/insights'
import { SHADES, shade } from '../components/charts'
import { ChartPanel, Downloads, Icon, InsightList, PieceSwitch } from '../components/ui'
import { PeriodPicker } from '../components/period'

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
      <div className="head">
        <h1>{t('analysis')}</h1>
        <Downloads busy={busy} disabled={!entries.length} onPick={download} />
      </div>
      <PeriodPicker value={period} onChange={setPeriod} />
      {!ranked.length ? (
        <p className="panel empty">{t('noScrap')}</p>
      ) : (
        <>
          <section className="panel">
            <div className="panel-head"><h2>{t('insights')}</h2></div>
            <InsightList items={insights(data.entries, range, t, fmt)} />
            <details className="how">
              <summary>{t('howMade')}</summary>
              <p className="muted small">{t('howMadeText')}</p>
            </details>
          </section>
          <Ranking all={data.entries} range={range} />
          <WhatIf key={range.from + range.to} entries={entries} onResult={(s) => { simulated.current = s }} />
          <ChartPanel chart="pareto" all={data.entries} range={range}>
            {vital && <p style={{ marginTop: 10 }}>{t('paretoNote', { n: vital.rank, m: ranked.length, x: fmt.pct(vital.cumulative) })}</p>}
          </ChartPanel>
          <div className="two">
            <ChartPanel chart="ofFabric" all={data.entries} range={range} />
            <ChartPanel chart="severity" all={data.entries} range={range} />
            <ChartPanel chart="trend" all={data.entries} range={range} />
            <ChartPanel chart="of" all={data.entries} range={range} />
            {compared && <ChartPanel chart="change" all={data.entries} range={range} />}
          </div>
          <WeeklyHistory entries={entries} range={range} />
          <p className="muted small">{t('shareNote')}</p>
        </>
      )}
    </>
  )
}

function Ranking({ all, range }: { all: Entry[]; range: Range }) {
  const { t, fmt } = useApp()
  const rows = rankBy(inRange(all, range), 'fabric')
  const before = new Map(rankBy(inRange(all, comparable(all, range).before), 'fabric').map((r) => [r.key, r.qty]))
  const todo = decisions(all, range)
  return (
    <section className="panel">
      <div className="panel-head"><h2>{t('ranking')}</h2></div>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th scope="col" className="num">{t('rank')}</th><th scope="col">{t('fabric')}</th><th scope="col">{t('decision')}</th><th scope="col" className="num">{t('qtyNok')}</th>
              <th scope="col" className="num">{t('share')}</th><th scope="col" className="num">{t('cumulative')}</th><th scope="col" className="num">{t('entries')}</th>
              <th scope="col" className="num">{t('previous')}</th><th scope="col" className="num">{t('evolution')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const prev = before.get(r.key) ?? 0
              const delta = change(r.qty, prev)
              return (
                <tr key={r.key}>
                  <td className="num">{r.rank}</td><td><strong>{r.key}</strong></td>
                  <td style={{ whiteSpace: 'nowrap' }}><span className={'tag ' + (todo.get(r.key) === 'first' ? 'on' : todo.get(r.key) === 'none' ? 'off' : '')}>{t(`d_${todo.get(r.key) ?? 'none'}`)}</span></td>
                  <td className="num">{fmt.num(r.qty)}</td>
                  <td className="num">{fmt.pct(r.share)}</td><td className="num">{fmt.pct(r.cumulative)}</td><td className="num">{r.entries}</td>
                  <td className="num">{prev ? fmt.num(prev) : '-'}</td><td className="num">{delta === null ? '-' : fmt.signedPct(delta)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}

/** Shows what cutting the scrap of chosen fabrics would save. Starts on the ones to fix first. */
function WhatIf({ entries, onResult }: { entries: Entry[]; onResult: (text: string) => void }) {
  const { t, fmt } = useApp()
  const ranked = rankBy(entries, 'fabric')
  const [chosen, setChosen] = useState(() => priority(ranked).map((r) => r.key))
  const [cut, setCut] = useState(50)
  const total = sum(entries)
  const saved = Math.round(ranked.filter((r) => chosen.includes(r.key)).reduce((s, r) => s + r.qty, 0) * cut) / 100
  const result = t('whatIfSaved', { x: fmt.num(saved) })
  const rest = t('whatIfRest', { p: fmt.pct(saved / total), r: fmt.num(Math.round((total - saved) * 1000) / 1000), y: fmt.num(total) })
  onResult(`${t('whatIfCut')} ${fmt.pct(cut / 100)} (${chosen.join(', ') || '-'}).\n${result}. ${rest}`)
  return (
    <section className="panel whatif">
      <h2>{t('whatIf')}</h2>
      <div className="whatif-body">
        <div className="field">
          <span aria-hidden="true">{t('whatIfCut')}</span>
          <PieceSwitch label={t('whatIfCut')} value={cut} onChange={setCut} options={[10, 25, 50, 75, 100].map((v) => ({ value: v, text: fmt.pct(v / 100), width: v === 100 ? 64 : 58 }))} />
        </div>
        <fieldset>
          <legend>{t('whatIfOn')}</legend>
          <div className="chips">
            {ranked.map((r) => {
              const on = chosen.includes(r.key)
              return (
                <label key={r.key} className={on ? 'on' : undefined}>
                  <input type="checkbox" checked={on} onChange={() => setChosen(on ? chosen.filter((k) => k !== r.key) : [...chosen, r.key])} />
                  <Icon name={on ? 'check' : 'plus'} />{r.key}
                </label>
              )
            })}
          </div>
        </fieldset>
        <output aria-live="polite">
          <strong>{result}</strong>
          <span>{rest}</span>
        </output>
      </div>
    </section>
  )
}

/** Like the "Weekly History" sheet: darker means more metres that week. */
function WeeklyHistory({ entries, range }: { entries: Entry[]; range: Range }) {
  const { t, fmt } = useApp()
  const m = weeklyMatrix(entries, range)
  return (
    <section className="panel">
      <div className="panel-head"><h2>{t('weeklyMatrix')}</h2></div>
      <div className="scroll" tabIndex={0} role="region" aria-label={t('weeklyMatrix')}>
        <table className="matrix">
          <thead>
            <tr>
              <th scope="col">{t('fabric')}</th>
              {m.weeks.map((w) => <th key={w.from} scope="col" title={fmt.date(w.from)} style={{ textAlign: 'center' }}>{w.label}</th>)}
              <th scope="col" className="num">{t('total')}</th>
            </tr>
          </thead>
          <tbody>
            {m.rows.map((r) => (
              <tr key={r.fabric}>
                <td>{r.fabric}</td>
                {r.cells.map((v, i) => {
                  const level = v ? shade(v, m.max) : -1
                  return <td key={i} className="cell" style={v ? { background: SHADES[level], color: level > 3 ? '#fff' : '#252628' } : { color: '#5d6066' }}>{v ? fmt.num(v) : '-'}</td>
                })}
                <td className="num"><strong>{fmt.num(r.total)}</strong></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
