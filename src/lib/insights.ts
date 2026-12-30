import type { Entry, Range } from './types'
import type { Fmt, T } from './i18n'
import { addDays, daysBetween, previousRange, today } from './dates'
import { change, cutoff, inRange, rankBy, sum, trend, type Ranked } from './stats'

/** act: decide now. watch: look into it. check: the data may be wrong. good: improving. */
export type Level = 'act' | 'watch' | 'check' | 'good'
export interface Insight {
  id: string
  level: Level
  /** What the numbers say. */
  text: string
  /** What to do about it. */
  action: string
}

// The rules behind the messages, shown to the user in "How these messages are made".
export const RULES = {
  vital: 0.8, // the fabrics that add up to 80 % of the scrap
  change: 0.1, // period against previous period
  recent: 0.2, // last 4 weeks against the 4 before
  spike: 2, // a week at twice the average
  of: 0.3, // one OF holding 30 % of the scrap
  window: 28,
}

/** The period so far, and the same number of days of the previous one, so a year in progress is not compared with a full year. */
export function comparable(all: Entry[], r: Range): { now: Range; before: Range } {
  const end = cutoff(all, r)
  const prev = previousRange(r)
  const to = addDays(prev.from, daysBetween(r.from, end))
  return { now: { ...r, to: end }, before: { from: prev.from, to: to < prev.to ? to : prev.to } }
}

/** Last 4 weeks of the period, and the 4 before. `known` is false when the records do not go back far enough to compare. */
export function recentWindows(all: Entry[], r: Range) {
  const end = cutoff(all, r)
  const last: Range = { from: addDays(end, 1 - RULES.window), to: end }
  const before: Range = { from: addDays(end, 1 - 2 * RULES.window), to: addDays(end, -RULES.window) }
  return { last, before, known: all.some((e) => e.date <= before.to) }
}

/** The shortest list of fabrics that reaches 80 % of the scrap. */
export const vitalFew = (rows: Ranked[]) => rows.filter((r) => r.cumulative - r.share < RULES.vital - 1e-9)

/** The fabrics to fix first: those few when the scrap is concentrated, only the top one when it is spread out. */
export function priority(rows: Ranked[]): Ranked[] {
  const vital = vitalFew(rows)
  return rows.length >= 3 && vital.length / rows.length <= 0.6 ? vital : rows.slice(0, 1)
}

export type Decision = 'first' | 'continue' | 'watch' | 'none'

/** One decision per fabric, from its weight in the scrap and its last 4 weeks. */
export function decisions(all: Entry[], r: Range): Map<string, Decision> {
  const ranked = rankBy(inRange(all, r), 'fabric')
  const top = new Set(priority(ranked).map((x) => x.key))
  const w = recentWindows(all, r)
  const qty = (range: Range) => new Map(rankBy(inRange(all, range), 'fabric').map((x) => [x.key, x.qty]))
  const [last, before] = [qty(w.last), qty(w.before)]
  return new Map(
    ranked.map(({ key }) => {
      const [a, b] = [last.get(key) ?? 0, before.get(key) ?? 0]
      const rising = w.known && a > b * (1 + RULES.recent)
      const falling = w.known && a < b * (1 - RULES.recent)
      return [key, top.has(key) ? (falling ? 'continue' : 'first') : rising ? 'watch' : 'none']
    }),
  )
}

export interface Shift {
  key: string
  qty: number
  previous: number
  diff: number
}
/** Fabrics with their change between two ranges, biggest increase first. */
export function shifts(all: Entry[], now: Range, before: Range): Shift[] {
  const b = new Map(rankBy(inRange(all, before), 'fabric').map((x) => [x.key, x.qty]))
  const a = new Map(rankBy(inRange(all, now), 'fabric').map((x) => [x.key, x.qty]))
  return [...new Set([...a.keys(), ...b.keys()])]
    .map((key) => {
      const [qty, previous] = [a.get(key) ?? 0, b.get(key) ?? 0]
      return { key, qty, previous, diff: Math.round((qty - previous) * 1000) / 1000 }
    })
    .sort((x, y) => y.diff - x.diff || x.key.localeCompare(y.key))
}

// Doubts about the records come before the finer readings that depend on them.
const ORDER: Level[] = ['act', 'check', 'watch', 'good']

/** Messages for the period, most urgent first. Each one states a fact from the records, then a next step. */
export function insights(all: Entry[], range: Range, t: T, fmt: Fmt): Insight[] {
  const entries = inRange(all, range)
  const total = sum(entries)
  const out: Insight[] = []
  if (!total) return out
  const add = (id: string, level: Level, text: string, action: string) => out.push({ id, level, text, action })
  const names = (list: string[], max = 4) => (list.length > max ? `${list.slice(0, max).join(', ')} (+${list.length - max})` : fmt.list(list))
  const now = range.asOf ?? today()

  // Where the scrap is
  const ranked = rankBy(entries, 'fabric')
  const vital = priority(ranked)
  if (vital.length > 1) {
    const weight = vital[vital.length - 1].cumulative
    add(
      'vital', 'act',
      t('iVital', { list: names(vital.map((v) => v.key)), p: fmt.pct(weight), n: vital.length, m: ranked.length }),
      t('iVitalDo', { n: vital.length, x: fmt.num((weight * total) / 2), p: fmt.pct(weight / 2) }),
    )
  } else
    add('top', 'act', t('iTop', { f: ranked[0].key, p: fmt.pct(ranked[0].share), x: fmt.num(ranked[0].qty) }), t('iTopDo', { x: fmt.num(ranked[0].qty / 2), p: fmt.pct(ranked[0].share / 2) }))

  // Against the previous period
  const c = comparable(all, range)
  const [qNow, qBefore] = [sum(inRange(all, c.now)), sum(inRange(all, c.before))]
  const delta = change(qNow, qBefore)
  if (delta !== null && Math.abs(delta) >= RULES.change) {
    const list = shifts(all, c.now, c.before)
    const main = delta > 0 ? list[0] : list[list.length - 1]
    const vars = { p: fmt.pct(Math.abs(delta)), a: fmt.num(qNow), b: fmt.num(qBefore), from: fmt.date(c.before.from), to: fmt.date(c.before.to), f: main.key, x: fmt.num(Math.abs(main.diff)) }
    if (delta > 0) add('previous', 'act', t('iUp', vars), t('iUpDo', vars))
    else add('previous', 'good', t('iDown', vars), t('iDownDo', vars))
  }

  // Last 4 weeks
  const w = recentWindows(all, range)
  const [qLast, qPrior] = [sum(inRange(all, w.last)), sum(inRange(all, w.before))]
  const longEnough = daysBetween(range.from, range.to) + 1 > RULES.window
  if (longEnough && w.known && Math.abs(qLast - qPrior) >= 1) {
    const list = shifts(all, w.last, w.before)
    if (qLast > qPrior * (1 + RULES.recent)) {
      const main = list[0]
      add('recent', 'watch', t('iFaster', { a: fmt.num(qLast), b: fmt.num(qPrior), d: fmt.date(w.last.to) }), t('iFasterDo', { f: main.key, a: fmt.num(main.qty), b: fmt.num(main.previous) }))
    } else if (qLast < qPrior * (1 - RULES.recent)) {
      const main = list[list.length - 1]
      add('recent', 'good', t('iSlower', { a: fmt.num(qLast), b: fmt.num(qPrior), d: fmt.date(w.last.to) }), t('iSlowerDo', { f: main.key, a: fmt.num(main.qty), b: fmt.num(main.previous) }))
    }
  }

  // One bad week
  const weeks = trend(entries, range, 'week')
  if (weeks.length >= 4) {
    const avg = total / weeks.length
    const peaks = weeks.filter((p) => p.qty >= RULES.spike * avg).sort((a, b) => b.qty - a.qty)
    if (peaks.length) {
      const worst = inRange(entries, peaks[0]).sort((a, b) => b.qty - a.qty)[0]
      const others = peaks.slice(1).map((p) => p.label)
      add(
        'spike', 'watch',
        t('iSpike', { w: peaks[0].label, x: fmt.num(peaks[0].qty), k: fmt.num(Math.round((peaks[0].qty / avg) * 10) / 10), avg: fmt.num(Math.round(avg * 10) / 10) }) +
          (others.length ? ' ' + t('iSpikeMore', { list: names(others) }) : ''),
        t('iSpikeDo', { of: worst.of, f: worst.fabric, x: fmt.num(worst.qty), d: fmt.date(worst.date) }),
      )
    }
  }

  // One OF
  const ofs = rankBy(entries, 'of')
  if (ofs.length >= 2 && ofs[0].share >= RULES.of) {
    const touched = [...new Set(entries.filter((e) => e.of === ofs[0].key && e.qty > 0).map((e) => e.fabric))]
    const vars = { of: ofs[0].key, p: fmt.pct(ofs[0].share), n: touched.length, list: names(touched) }
    if (touched.length >= 3) add('of', 'watch', t('iOfMany', vars), t('iOfManyDo'))
    else add('of', 'watch', t('iOfFew', vars), t('iOfFewDo', vars))
  }

  // A few heavy rows
  const heavy = [...entries].sort((a, b) => b.qty - a.qty)
  let k = 0
  for (let s = 0; s < total / 2; k++) s += heavy[k].qty
  while (k < heavy.length && heavy[k].qty === heavy[k - 1].qty) k++
  if (entries.length >= 8 && k / entries.length <= 0.25) {
    const x = fmt.num(heavy[k - 1].qty)
    add('heavy', 'watch', t('iHeavy', { n: k, m: entries.length, p: fmt.pct(sum(heavy.slice(0, k)) / total), x }), t('iHeavyDo', { x }))
  }

  // Can the records be trusted?
  const future = entries.filter((e) => e.date > now).length
  if (future) add('future', 'check', t('iFuture', { n: future, m: entries.length }), t('iFutureDo'))
  const same = new Map<string, Entry[]>()
  for (const e of entries) {
    const key = JSON.stringify([e.of, e.fabric, e.qty])
    same.set(key, [...(same.get(key) ?? []), e])
  }
  const repeats = [...same.values()].reduce((n, g) => n + g.length - 1, 0)
  const sameDay = [...same.values()].reduce((n, g) => n + g.length - new Set(g.map((e) => e.date)).size, 0)
  if (sameDay) add('repeat', 'check', t('iSameDay', { n: sameDay }), t('iRepeatDo'))
  else if (repeats >= 3 && repeats / entries.length >= 0.25) add('repeat', 'check', t('iRepeat', { n: repeats, m: entries.length }), t('iRepeatDo'))
  const newest = entries.reduce((m, e) => (e.date > m ? e.date : m), '')
  if (range.from <= now && range.to >= now && daysBetween(newest, now) >= 14)
    add('stale', 'check', t('iStale', { d: fmt.date(newest), n: daysBetween(newest, now) }), t('iStaleDo'))

  // Quiet fabrics
  if (longEnough && w.known) {
    const active = new Set(inRange(all, w.last).filter((e) => e.qty > 0).map((e) => e.fabric))
    const quiet = ranked.filter((r) => r.share >= 0.05 && !active.has(r.key)).map((r) => r.key)
    if (quiet.length && active.size) add('quiet', 'good', t('iQuiet', { list: names(quiet), d: fmt.date(w.last.from) }), t('iQuietDo'))
  }

  return out.sort((a, b) => ORDER.indexOf(a.level) - ORDER.indexOf(b.level))
}
