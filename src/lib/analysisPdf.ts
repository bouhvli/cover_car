import type { ChartKind, Entry, Range } from './types'
import type { Fmt, T } from './i18n'
import type { PdfBlock } from './export'
import { change, inRange, rankBy, sum, weeklyMatrix } from './stats'
import { comparable, decisions, vitalFew } from './insights'
import { DEFAULT_LIMIT, SHADES, shade } from '../components/charts'

const MAX_WEEKS = 14 // columns that stay readable on an A4 page

/** The Analysis page, in the same order as on screen. */
export function analysisPages(all: Entry[], range: Range, t: T, fmt: Fmt, simulated: string): PdfBlock[] {
  const entries = inRange(all, range)
  const ranked = rankBy(entries, 'fabric')
  const before = new Map(rankBy(inRange(all, comparable(all, range).before), 'fabric').map((r) => [r.key, r.qty]))
  const todo = decisions(all, range)
  const vital = vitalFew(ranked).at(-1)
  const chart = (kind: ChartKind): PdfBlock => ({ id: kind, type: 'chart', chart: kind, title: '', fabrics: [], limit: DEFAULT_LIMIT[kind] })
  const note = (id: string, text: string): PdfBlock => ({ id, type: 'text', text })

  const m = weeklyMatrix(entries, range)
  const weeks: PdfBlock[] = []
  const size = Math.ceil(m.weeks.length / Math.ceil(m.weeks.length / MAX_WEEKS)) // even parts, so no week ends up alone
  for (let from = 0; from < m.weeks.length; from += size) {
    const shown = m.weeks.slice(from, from + size)
    const last = from + size >= m.weeks.length
    weeks.push({
      type: 'data',
      title: t('weeklyMatrix') + (m.weeks.length > size ? `, ${shown[0].label} - ${shown.at(-1)!.label}` : ''),
      table: {
        columns: [{ key: 'fabric', label: t('fabric'), type: 'text' }, ...shown.map((w) => ({ key: w.from, label: w.label, type: 'num' as const })), ...(last ? [{ key: 'total', label: t('total'), type: 'num' as const }] : [])],
        rows: m.rows.map((r) => [r.fabric, ...r.cells.slice(from, from + size).map((v) => v || '-'), ...(last ? [r.total] : [])]),
      },
      fill: (row, col) => {
        const v = col > 0 && col <= shown.length ? m.rows[row].cells[from + col - 1] : 0
        return v ? [SHADES[shade(v, m.max)], shade(v, m.max) > 3 ? '#ffffff' : '#252628'] : undefined
      },
    })
  }

  return [
    { id: 'h1', type: 'heading', level: 2, text: t('insights') },
    { id: 'insights', type: 'insights', limit: 0 },
    {
      type: 'data',
      title: t('ranking'),
      table: {
        columns: [
          { key: 'rank', label: t('rank'), type: 'num' }, { key: 'fabric', label: t('fabric'), type: 'text' }, { key: 'decision', label: t('decision'), type: 'text' },
          { key: 'qty', label: t('qtyNok'), type: 'num' }, { key: 'share', label: t('share'), type: 'pct' }, { key: 'cumulative', label: t('cumulative'), type: 'pct' },
          { key: 'entries', label: t('entries'), type: 'num' }, { key: 'previous', label: t('previous'), type: 'num' }, { key: 'evolution', label: t('evolution'), type: 'num' },
        ],
        rows: ranked.map((r) => {
          const prev = before.get(r.key) ?? 0
          const delta = change(r.qty, prev)
          return [r.rank, r.key, t(`d_${todo.get(r.key) ?? 'none'}`), r.qty, r.share, r.cumulative, r.entries, prev || '-', delta === null ? '-' : fmt.signedPct(delta)]
        }),
      },
    },
    { id: 'h2', type: 'heading', level: 2, text: t('whatIf') },
    note('simulated', simulated),
    chart('pareto'),
    ...(vital ? [note('pareto', t('paretoNote', { n: vital.rank, m: ranked.length, x: fmt.pct(vital.cumulative) }))] : []),
    ...(['ofFabric', 'severity', 'trend', 'of'] as const).map(chart),
    ...(sum(inRange(all, comparable(all, range).before)) > 0 ? [chart('change')] : []),
    ...weeks,
    note('share', t('shareNote')),
  ]
}
