import type { Block, Entry, Range, TableSource } from './types'
import type { Fmt, Key, T } from './i18n'
import { byWeekday, inRange, pairs, rankBy, sum, trend } from './stats'
import { comparable, shifts } from './insights'

export type CellType = 'text' | 'num' | 'pct' | 'date'
export interface Column {
  key: string
  label: string
  type: CellType
}
export interface TableData {
  columns: Column[]
  rows: (string | number)[][]
  total?: (string | number)[]
}

const COLUMNS: Record<TableSource, [key: string, label: Key, type: CellType][]> = {
  ranking: [
    ['rank', 'rank', 'num'],
    ['fabric', 'fabric', 'text'],
    ['qty', 'qtyNok', 'num'],
    ['share', 'share', 'pct'],
    ['cumulative', 'cumulative', 'pct'],
    ['entries', 'entries', 'num'],
    ['average', 'perEntry', 'num'],
  ],
  change: [
    ['fabric', 'fabric', 'text'],
    ['qty', 'qtyNok', 'num'],
    ['previous', 'previous', 'num'],
    ['diff', 'difference', 'num'],
  ],
  ofFabric: [
    ['of', 'of', 'text'],
    ['fabric', 'fabric', 'text'],
    ['qty', 'qtyNok', 'num'],
    ['entries', 'entries', 'num'],
  ],
  weekday: [
    ['weekday', 'weekday', 'text'],
    ['qty', 'qtyNok', 'num'],
    ['share', 'share', 'pct'],
  ],
  of: [
    ['rank', 'rank', 'num'],
    ['of', 'of', 'text'],
    ['qty', 'qtyNok', 'num'],
    ['share', 'share', 'pct'],
    ['cumulative', 'cumulative', 'pct'],
    ['entries', 'entries', 'num'],
  ],
  weekly: [
    ['week', 'week', 'text'],
    ['start', 'weekStart', 'date'],
    ['qty', 'qtyNok', 'num'],
  ],
  entries: [
    ['date', 'date', 'date'],
    ['of', 'of', 'text'],
    ['fabric', 'fabric', 'text'],
    ['qty', 'qtyNok', 'num'],
  ],
}

export const columnsOf = (source: TableSource, t: T): Column[] =>
  COLUMNS[source].map(([key, label, type]) => ({ key, label: t(label), type }))

export const DAYS: Key[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']

export const pickFabrics = (entries: Entry[], fabrics: string[]) =>
  fabrics.length ? entries.filter((e) => fabrics.includes(e.fabric)) : entries

/** One definition of each table, used on screen, in the PDF and in the Excel file. */
export function buildTable(
  opts: Pick<Extract<Block, { type: 'table' }>, 'source' | 'columns' | 'fabrics' | 'limit'>,
  all: Entry[],
  range: Range,
  t: T,
): TableData {
  const entries = pickFabrics(inRange(all, range), opts.fabrics)
  let records: Record<string, string | number>[]
  if (opts.source === 'entries')
    records = [...entries]
      .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)
      .map(({ date, of, fabric, qty }) => ({ date, of, fabric, qty }))
  else if (opts.source === 'weekly')
    records = trend(entries, range, 'week').map((p) => ({ week: p.label, start: p.from, qty: p.qty }))
  else if (opts.source === 'change') {
    const c = comparable(all, range)
    records = shifts(pickFabrics(all, opts.fabrics), c.now, c.before).map(({ key, ...r }) => ({ fabric: key, ...r }))
  } else if (opts.source === 'ofFabric') records = pairs(entries).map((p) => ({ ...p }))
  else if (opts.source === 'weekday') {
    const all = sum(entries)
    records = all ? byWeekday(entries).map((qty, i) => ({ weekday: t(DAYS[i]), qty, share: qty / all })) : []
  } else
    records = rankBy(entries, opts.source === 'of' ? 'of' : 'fabric').map((r) => ({ ...r, average: Math.round((r.qty / r.entries) * 100) / 100, [opts.source === 'of' ? 'of' : 'fabric']: r.key }))

  const previous = records.reduce((s, r) => s + (Number(r.previous) || 0), 0)
  const complete = !opts.limit || records.length <= opts.limit
  if (!complete) records = records.slice(0, opts.limit)

  const available = columnsOf(opts.source, t)
  const columns = opts.columns.length ? available.filter((c) => opts.columns.includes(c.key)) : available

  // A total under a shortened list would not match the rows above it.
  const totals: Record<string, string | number> = {
    qty: sum(entries), share: 1, entries: entries.length,
    previous: Math.round(previous * 1000) / 1000, diff: Math.round((sum(entries) - previous) * 1000) / 1000,
  }
  const total =
    complete && records.length > 1 && columns.some((c) => c.key === 'qty')
      ? columns.map((c, i) => (c.key in totals ? totals[c.key] : i === 0 ? t('total') : ''))
      : undefined

  return { columns, rows: records.map((r) => columns.map((c) => r[c.key])), total }
}

export function cellText(value: string | number, type: CellType, fmt: Fmt): string {
  if (value === '') return ''
  if (type === 'pct' && typeof value === 'number') return fmt.pct(value)
  if (type === 'num' && typeof value === 'number') return fmt.num(value)
  if (type === 'date' && /^\d{4}-/.test(String(value))) return fmt.date(String(value))
  return String(value)
}
