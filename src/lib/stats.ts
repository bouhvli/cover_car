import type { Entry, Range } from './types'
import { addDays, daysBetween, isoWeek, monday, today, weekLabel } from './dates'

const round = (n: number) => Math.round(n * 1000) / 1000
export const sum = (entries: Entry[]) => round(entries.reduce((s, e) => s + e.qty, 0))
export const inRange = (entries: Entry[], r: Range) => entries.filter((e) => e.date >= r.from && e.date <= r.to)

export interface Ranked {
  rank: number
  key: string
  qty: number
  /** Share of the total NOK, 0 to 1. */
  share: number
  /** Running total of the shares, 0 to 1. */
  cumulative: number
  entries: number
}

/** Highest NOK first; equal quantities are ordered by name. Items at zero are left out. */
export function rankBy(entries: Entry[], key: 'fabric' | 'of'): Ranked[] {
  const groups = new Map<string, { qty: number; n: number }>()
  for (const e of entries) {
    const g = groups.get(e[key]) ?? { qty: 0, n: 0 }
    g.qty += e.qty
    g.n++
    groups.set(e[key], g)
  }
  const total = sum(entries)
  let running = 0
  return [...groups]
    .map(([k, g]) => ({ key: k, qty: round(g.qty), entries: g.n }))
    .filter((g) => g.qty > 0)
    .sort((a, b) => b.qty - a.qty || a.key.localeCompare(b.key, undefined, { numeric: true }))
    .map((g, i) => {
      running += g.qty
      return { ...g, rank: i + 1, share: g.qty / total, cumulative: running / total }
    })
}

export interface Summary {
  total: number
  fabrics: number
  ofs: number
  entries: number
  top: Ranked | null
}
export function summarize(entries: Entry[]): Summary {
  const ranked = rankBy(entries, 'fabric')
  return {
    total: sum(entries),
    fabrics: ranked.length,
    ofs: new Set(entries.map((e) => e.of)).size,
    entries: entries.length,
    top: ranked[0] ?? null,
  }
}

export interface Point {
  label: string
  from: string
  to: string
  qty: number
}

/** Last day worth looking at: the later of today and the last entry, inside the period. */
export function cutoff(all: Entry[], r: Range): string {
  const last = inRange(all, r).reduce((m, e) => (e.date > m ? e.date : m), '')
  const now = r.asOf ?? today()
  const cut = last > now ? last : now
  return cut < r.from || cut > r.to ? r.to : cut
}

/**
 * NOK over time, with empty steps kept at zero. Days up to a month, ISO weeks up to about a year, then months.
 * The end is cut at the later of today and the last entry, so weeks that have not happened yet don't read as zero scrap.
 */
export function trend(all: Entry[], r: Range, step?: 'day' | 'week' | 'month'): Point[] {
  const entries = inRange(all, r)
  const end = cutoff(all, r)
  const days = daysBetween(r.from, r.to) + 1
  const by = step ?? (days <= 31 ? 'day' : days <= 380 ? 'week' : 'month')

  const points: Point[] = []
  let cursor = by === 'week' ? monday(r.from) : by === 'month' ? r.from.slice(0, 8) + '01' : r.from
  while (cursor <= end) {
    const next =
      by === 'day' ? addDays(cursor, 1) : by === 'week' ? addDays(cursor, 7) : addDays(cursor, 32).slice(0, 8) + '01'
    const label =
      by === 'day' ? cursor.slice(8) + '/' + cursor.slice(5, 7) : by === 'week' ? weekLabel(isoWeek(cursor).week) : cursor.slice(5, 7) + '/' + cursor.slice(0, 4)
    points.push({ label, from: cursor, to: addDays(next, -1), qty: 0 })
    cursor = next
  }
  for (const e of entries) {
    const p = points.find((p) => e.date >= p.from && e.date <= p.to)
    if (p) p.qty = round(p.qty + e.qty)
  }
  return points
}

/** NOK from Monday to Sunday. */
export function byWeekday(entries: Entry[]): number[] {
  const days = Array(7).fill(0) as number[]
  for (const e of entries) {
    const i = daysBetween(monday(e.date), e.date)
    days[i] = round(days[i] + e.qty)
  }
  return days
}

/** NOK for each pair of OF and fabric, highest first. */
export function pairs(entries: Entry[]) {
  const map = new Map<string, { of: string; fabric: string; qty: number; entries: number }>()
  for (const e of entries) {
    const key = JSON.stringify([e.of, e.fabric])
    const p = map.get(key) ?? { of: e.of, fabric: e.fabric, qty: 0, entries: 0 }
    p.qty = round(p.qty + e.qty)
    p.entries++
    map.set(key, p)
  }
  return [...map.values()].filter((p) => p.qty > 0).sort((a, b) => b.qty - a.qty || a.of.localeCompare(b.of, undefined, { numeric: true }))
}

export interface Matrix {
  weeks: Point[]
  rows: { fabric: string; total: number; cells: number[] }[]
  max: number
}
/** Fabric by ISO week, like the "Weekly History" sheet. */
export function weeklyMatrix(entries: Entry[], r: Range): Matrix {
  const weeks = trend(entries, r, 'week')
  const list = inRange(entries, r)
  const rows = rankBy(list, 'fabric').map(({ key, qty }) => {
    const cells = weeks.map(() => 0)
    for (const e of list) {
      if (e.fabric !== key) continue
      const i = weeks.findIndex((w) => e.date >= w.from && e.date <= w.to)
      if (i >= 0) cells[i] = round(cells[i] + e.qty)
    }
    return { fabric: key, total: qty, cells }
  })
  return { weeks, rows, max: Math.max(0, ...rows.flatMap((x) => x.cells)) }
}

/** Relative change, or null when there is nothing to compare with. */
export const change = (now: number, before: number) => (before > 0 ? (now - before) / before : null)
