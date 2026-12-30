import type { Range } from './types'

// Dates are plain YYYY-MM-DD strings; arithmetic is done in UTC so no time zone can shift a day.
const DAY = 86_400_000
const ms = (d: string) => Date.parse(d + 'T00:00:00Z')
const iso = (n: number) => new Date(n).toISOString().slice(0, 10)

export const addDays = (d: string, n: number) => iso(ms(d) + n * DAY)
export const daysBetween = (a: string, b: string) => Math.round((ms(b) - ms(a)) / DAY)

export function today(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Monday of the week containing d. */
export const monday = (d: string) => addDays(d, -((new Date(ms(d)).getUTCDay() + 6) % 7))

/** Monday of ISO week 1: the week that contains January 4th. */
export const isoYearStart = (year: number) => monday(`${year}-01-04`)

export function isoWeek(d: string): { year: number; week: number } {
  const year = Number(addDays(monday(d), 3).slice(0, 4)) // the Thursday decides the year
  return { year, week: daysBetween(isoYearStart(year), monday(d)) / 7 + 1 }
}

export const weeksInYear = (year: number) => daysBetween(isoYearStart(year), isoYearStart(year + 1)) / 7

export function weekRange(year: number, week: number): Range {
  const from = addDays(isoYearStart(year), (week - 1) * 7)
  return { from, to: addDays(from, 6) }
}
export const yearRange = (year: number): Range => ({
  from: isoYearStart(year),
  to: addDays(isoYearStart(year + 1), -1),
})

export const weekLabel = (week: number) => 'W' + String(week).padStart(2, '0')

/** The period of the same length just before this one. A full ISO year compares with the full previous one. */
export function previousRange(r: Range): Range {
  const { year } = isoWeek(r.from)
  const full = yearRange(year)
  if (full.from === r.from && full.to === r.to) return yearRange(year - 1)
  const len = daysBetween(r.from, r.to) + 1
  return { from: addDays(r.from, -len), to: addDays(r.from, -1) }
}

export type Period =
  | { mode: 'iso'; year: number; week: number | null } // null = all weeks
  | { mode: 'custom'; from: string; to: string }

export const periodRange = (p: Period): Range =>
  p.mode === 'custom' ? { from: p.from, to: p.to } : p.week ? weekRange(p.year, p.week) : yearRange(p.year)

/** Reads 4/1/2027, 04-01-27, 04012027 or 4/1 (this year), always day first. Returns null when it is not a real date. */
export function parseDate(text: string): string | null {
  const s = text.trim()
  const m = /^(\d{1,2})[/.\- ](\d{1,2})(?:[/.\- ](\d{4}|\d{2}))?$/.exec(s) ?? /^(\d{2})(\d{2})(\d{4}|\d{2})$/.exec(s)
  if (!m) return isDate(s) ? s : null
  const year = !m[3] ? today().slice(0, 4) : m[3].length === 2 ? '20' + m[3] : m[3]
  const d = `${year}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
  return isDate(d) && iso(ms(d)) === d ? d : null
}

export const isDate = (s: string) => /^20\d\d-\d\d-\d\d$/.test(s) && !Number.isNaN(ms(s))
