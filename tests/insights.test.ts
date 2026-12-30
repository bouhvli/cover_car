import { describe, expect, it } from 'vitest'
import { yearRange } from '../src/lib/dates'
import { comparable, decisions, insights, recentWindows, shifts, vitalFew } from '../src/lib/insights'
import { byWeekday, pairs, rankBy } from '../src/lib/stats'
import { buildTable } from '../src/lib/tables'
import { formatter, translator } from '../src/lib/i18n'
import type { Entry, Lang, Range } from '../src/lib/types'

const make = (rows: [string, string, string, number][]): Entry[] =>
  rows.map(([date, of, fabric, qty], i) => ({ id: i + 1, date, of, fabric, fabricId: 1, qty }))

const book = make([
  ['2027-01-04', '12', 'T00443', 3], ['2027-01-12', '13', 'T00340', 2], ['2027-01-14', '13', 'T00339', 2],
  ['2027-01-17', '13', 'T00340', 2], ['2027-01-17', '13', 'T00442', 2], ['2027-01-22', '13', 'T00440', 2],
  ['2027-01-15', '14', 'T00340', 15], ['2027-01-17', '13', 'T00345', 14], ['2027-01-22', '15', 'T00353', 9],
  ['2027-01-30', '12', 'T00443', 3], ['2027-02-12', '13', 'T00340', 2], ['2027-02-14', '13', 'T00339', 2],
  ['2027-02-17', '13', 'T00340', 2], ['2027-03-17', '13', 'T00442', 2], ['2027-03-22', '13', 'T00440', 2],
  ['2027-03-15', '14', 'T00340', 15], ['2027-03-17', '13', 'T00345', 14], ['2027-03-22', '15', 'T00353', 9],
])
const y2027: Range = { ...yearRange(2027), asOf: '2026-12-30' }
const run = (e: Entry[], r: Range, lang: Lang = 'en') => insights(e, r, translator(lang), formatter(lang))
const get = (e: Entry[], r: Range, id: string) => run(e, r).find((i) => i.id === id)

describe('messages on the workbook data', () => {
  it('names the few fabrics to start with, and what halving them saves', () => {
    const i = get(book, y2027, 'vital')!
    expect(i.level).toBe('act')
    expect(i.text).toBe('T00340, T00345 and T00353 make 82.4% of the scrap (3 of 7 fabrics).')
    expect(i.action).toContain('42 m, or 41.2%')
  })
  it('sees scrap speeding up: 42 m against 9 m', () => {
    const i = get(book, y2027, 'recent')!
    expect(i.level).toBe('watch')
    expect(i.text).toContain('42 m in the 4 weeks to 22/03/2027, against 9 m')
    expect(i.action).toContain('T00345 rose the most (0 m, then 14 m)')
  })
  it('finds the worst week and its largest entry', () => {
    const i = get(book, y2027, 'spike')!
    expect(i.text).toBe('Week W02 reached 37 m, 4.4 times the average (8.5 m a week). Other peaks: W11.')
    expect(i.action).toContain('15 m, OF 14, T00340, on 15/01/2027')
  })
  it('sees one OF spread over several fabrics', () => expect(get(book, y2027, 'of')!.text).toBe('OF 13 holds 47.1% of the scrap, across 5 different fabrics.'))
  it('finds the heavy rows', () => expect(get(book, y2027, 'heavy')!.text).toBe('4 of 18 entries make 56.9% of the scrap (14 m or more each).'))
  it('warns about doubtful records', () => {
    expect(get(book, y2027, 'future')!.text).toContain('18 of 18')
    expect(get(book, y2027, 'repeat')!.text).toContain('10 of 18')
  })
  it('does not invent a comparison when there is no earlier data', () => expect(get(book, y2027, 'previous')).toBeUndefined())
  it('puts the most urgent first', () => {
    const order = run(book, y2027).map((i) => ['act', 'check', 'watch', 'good'].indexOf(i.level))
    expect(order).toEqual([...order].sort())
  })
  it('leaves no unfilled placeholder in any language', () => {
    for (const lang of ['fr', 'en', 'es'] as const)
      for (const i of run(book, y2027, lang)) expect(i.text + i.action).not.toMatch(/[{}|]|undefined|NaN/)
  })
  it('gives one decision per fabric', () => {
    const d = decisions(book, y2027)
    expect([d.get('T00340'), d.get('T00345'), d.get('T00443')]).toEqual(['first', 'first', 'none'])
    expect(d.get('T00442')).toBe('watch')
  })
  it('names the same fabrics in the message and in the decisions when the scrap is spread out', () => {
    const even = make([14, 9, 8, 7, 6].map((qty, i) => ['2027-01-0' + (i + 4), '12', 'T' + i, qty]))
    const first = [...decisions(even, y2027)].filter(([, v]) => v === 'first').map(([k]) => k)
    expect(first).toEqual(['T0'])
    expect(run(even, y2027, 'en')[0].id).toBe('top')
  })
})

describe('comparisons', () => {
  const two = make([
    ['2026-01-05', '1', 'A', 10], ['2026-01-20', '1', 'B', 10], ['2026-11-20', '1', 'A', 500],
    ['2027-01-05', '2', 'A', 30], ['2027-01-25', '3', 'B', 2],
  ])
  const r: Range = { ...yearRange(2027), asOf: '2027-01-31' }
  it('compares a year in progress with the same days of the year before', () => {
    const c = comparable(two, r)
    expect([c.now.to, c.before.from, c.before.to]).toEqual(['2027-01-31', '2025-12-29', '2026-01-25'])
    const i = get(two, r, 'previous')!
    expect(i.level).toBe('act')
    expect(i.text).toContain('up 60%: 32 m, against 20 m')
    expect(shifts(two, c.now, c.before)).toEqual([
      { key: 'A', qty: 30, previous: 10, diff: 20 },
      { key: 'B', qty: 2, previous: 10, diff: -8 },
    ])
  })
  it('reports an improvement as good news', () => {
    const better = make([['2026-01-05', '1', 'A', 40], ['2027-01-05', '1', 'A', 10]])
    expect(get(better, r, 'previous')).toMatchObject({ level: 'good' })
  })
  it('does not judge the last 4 weeks when records started inside them', () => {
    const fresh = make([['2027-01-20', '1', 'A', 5], ['2027-01-28', '2', 'B', 9]])
    expect(recentWindows(fresh, r).known).toBe(false)
    expect(get(fresh, r, 'recent')).toBeUndefined()
  })
  it('says when entries look out of date', () => {
    expect(get(book, { ...yearRange(2027), asOf: '2027-04-30' }, 'stale')!.text).toContain('39 days ago')
  })
})

describe('new breakdowns', () => {
  it('groups by weekday, Monday first', () => {
    const days = byWeekday(book)
    expect(days.reduce((a, b) => a + b)).toBe(102)
    expect(days[0]).toBe(3 + 15 + 11) // 4 January, 15 and 22 March
  })
  it('pairs OFs with fabrics', () => expect(pairs(book)[0]).toEqual({ of: '14', fabric: 'T00340', qty: 30, entries: 2 }))
  it('stops at the fabrics that reach 80%', () => expect(vitalFew(rankBy(book, 'fabric')).map((v) => v.key)).toEqual(['T00340', 'T00345', 'T00353']))
  it('builds their tables', () => {
    const t = translator('en')
    const o = { columns: [], fabrics: [], limit: 0 }
    expect(buildTable({ ...o, source: 'weekday' }, book, y2027, t).rows).toHaveLength(7)
    expect(buildTable({ ...o, source: 'ofFabric' }, book, y2027, t).rows[0]).toEqual(['14', 'T00340', 30, 2])
    expect(buildTable({ ...o, source: 'change' }, book, y2027, t).total).toEqual(['Total', 102, 0, 102])
  })
})

it('says nothing about an empty period', () => expect(run([], y2027)).toEqual([]))
