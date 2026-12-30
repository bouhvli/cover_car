import { describe, expect, it } from 'vitest'
import { isoWeek, parseDate, periodRange, previousRange, weekRange, weeksInYear, yearRange } from '../src/lib/dates'
import { change, inRange, rankBy, summarize, trend, weeklyMatrix } from '../src/lib/stats'
import { buildTable } from '../src/lib/tables'
import { translator } from '../src/lib/i18n'
import type { Entry } from '../src/lib/types'
import { parseQty } from '../src/lib/quantity'

const rows: [string, string, string, number][] = [
  ['2027-01-04', '12', 'T00443', 3], ['2027-01-12', '13', 'T00340', 2], ['2027-01-14', '13', 'T00339', 2],
  ['2027-01-17', '13', 'T00340', 2], ['2027-01-17', '13', 'T00442', 2], ['2027-01-22', '13', 'T00440', 2],
  ['2027-01-15', '14', 'T00340', 15], ['2027-01-17', '13', 'T00345', 14], ['2027-01-22', '15', 'T00353', 9],
  ['2027-01-30', '12', 'T00443', 3], ['2027-02-12', '13', 'T00340', 2], ['2027-02-14', '13', 'T00339', 2],
  ['2027-02-17', '13', 'T00340', 2], ['2027-03-17', '13', 'T00442', 2], ['2027-03-22', '13', 'T00440', 2],
  ['2027-03-15', '14', 'T00340', 15], ['2027-03-17', '13', 'T00345', 14], ['2027-03-22', '15', 'T00353', 9],
]
const entries: Entry[] = rows.map(([date, of, fabric, qty], i) => ({ id: i + 1, date, of, fabric, fabricId: 1, qty }))
const year = yearRange(2027)
const t = translator('en')

describe('ISO calendar', () => {
  it('matches the workbook period for 2027', () => expect(year).toEqual({ from: '2027-01-04', to: '2028-01-02' }))
  it('handles year ends and 53-week years', () => {
    expect(isoWeek('2026-12-30')).toEqual({ year: 2026, week: 53 })
    expect(isoWeek('2027-01-03')).toEqual({ year: 2026, week: 53 })
    expect(isoWeek('2027-01-04')).toEqual({ year: 2027, week: 1 })
    expect([weeksInYear(2026), weeksInYear(2027)]).toEqual([53, 52])
    expect(weekRange(2026, 53)).toEqual({ from: '2026-12-28', to: '2027-01-03' })
  })
  it('reads dates day first and refuses impossible ones', () => {
    for (const s of ['4/1/2027', '04/01/2027', '04-01-27', '04012027', '040127', '2027-01-04']) expect(parseDate(s)).toBe('2027-01-04')
    expect(parseDate('4/1')).toMatch(/^20\d\d-01-04$/)
    for (const s of ['', '31/02/2027', '1/13/2027', 'abc', '4']) expect(parseDate(s)).toBeNull()
  })
  it('finds the previous period', () => {
    expect(previousRange(year)).toEqual(yearRange(2026))
    expect(previousRange(periodRange({ mode: 'iso', year: 2027, week: 1 }))).toEqual(weekRange(2026, 53))
  })
})

describe('figures from the workbook', () => {
  it('reproduces the dashboard: 102 ml, 7 fabrics, T00340 at 37.25%', () => {
    const s = summarize(inRange(entries, year))
    expect([s.total, s.fabrics, s.top?.key, s.top?.qty]).toEqual([102, 7, 'T00340', 38])
    expect(s.top!.share).toBeCloseTo(0.37254901960784315, 12)
  })
  it('reproduces the ranking', () => {
    const r = rankBy(entries, 'fabric')
    expect(r.slice(0, 4).map((x) => [x.key, x.qty])).toEqual([['T00340', 38], ['T00345', 28], ['T00353', 18], ['T00443', 6]])
    expect(r.at(-1)!.cumulative).toBeCloseTo(1, 12)
  })
  it('reproduces the weekly trend W01 to W07', () => {
    expect(trend(entries, year).slice(0, 7).map((p) => p.qty)).toEqual([3, 37, 11, 3, 0, 4, 2])
  })
  it('stops the trend at the last entry instead of drawing future zeros', () => {
    expect(trend(entries, year).at(-1)!.to >= '2027-03-22').toBe(true)
  })
  it('totals match in the weekly matrix', () => {
    const m = weeklyMatrix(entries, year)
    expect(m.rows.every((r) => r.cells.reduce((a, b) => a + b, 0) === r.total)).toBe(true)
  })
})

describe('tables', () => {
  it('keeps chosen columns and adds a total', () => {
    const tb = buildTable({ source: 'ranking', columns: ['fabric', 'qty'], fabrics: [], limit: 0 }, entries, year, t)
    expect(tb.rows[0]).toEqual(['T00340', 38])
    expect(tb.total).toEqual(['Total', 102])
  })
  it('drops the total when the list is cut', () => {
    const tb = buildTable({ source: 'ranking', columns: [], fabrics: [], limit: 3 }, entries, year, t)
    expect([tb.rows.length, tb.total]).toEqual([3, undefined])
  })
  it('filters by fabric', () => {
    const tb = buildTable({ source: 'entries', columns: [], fabrics: ['T00353'], limit: 0 }, entries, year, t)
    expect(tb.rows).toHaveLength(2)
  })
})

it('reads quantities in each language', () => {
  expect([parseQty('2,5', 'fr'), parseQty('2.5', 'fr'), parseQty('2,5', 'en'), parseQty('1 234,5', 'fr')]).toEqual([2.5, 2.5, 2.5, 1234.5])
  expect([parseQty('1,234', 'en'), parseQty('1,234.5', 'en')]).toEqual([1234, 1234.5])
  expect([parseQty('-1', 'fr'), parseQty('abc', 'fr'), parseQty('', 'fr')]).toEqual([null, null, null])
})

it('handles empty periods', () => {
  expect(summarize([])).toMatchObject({ total: 0, fabrics: 0, top: null })
  expect(rankBy([], 'of')).toEqual([])
  expect(change(5, 0)).toBeNull()
})
