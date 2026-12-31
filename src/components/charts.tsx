import type { Entry, Block, Range } from '../lib/types'
import type { Fmt, Key, T } from '../lib/i18n'
import { byWeekday, cutoff, inRange, pairs, rankBy, sum, trend, type Point, type Ranked } from '../lib/stats'
import { comparable, shifts, type Shift } from '../lib/insights'
import { DAYS, pickFabrics } from '../lib/tables'

// Plain SVG with literal colours, so the same drawing works on screen, in the PDF and in Excel.
const C = {
  bar: '#444649',
  top: '#e5b93f',
  line: '#8a5f00',
  grid: '#e7e7e4',
  axis: '#b9bbbf',
  ink: '#252628',
  muted: '#5d6066',
  surface: '#ffffff',
  worse: '#b3261e',
  better: '#257de0',
}
/** Light to dark: more metres. */
export const SHADES = ['#fbeec4', '#f1d27a', '#e5b93f', '#b98c14', '#7a5a00']
/** Text that stays readable on a shade. */
export const onShade = (level: number) => (level > 3 ? '#ffffff' : C.ink)
export const shade = (v: number, max: number) => Math.min(4, Math.ceil((v / max) * 5) - 1)

export type Tip = (tip: { x: number; y: number; title: string; lines: string[] } | null) => void
interface Common {
  width: number
  fmt: Fmt
  tip?: Tip
  font?: string
  label: string
}
const FONT = "'Inter Variable', 'Segoe UI', sans-serif"

const textWidth = (s: string, size = 13) => s.length * size * 0.6

/** Column or bar with a rounded data end and a square base. */
function bar(x: number, y: number, w: number, h: number, dir: 'right' | 'up') {
  const r = Math.min(4, dir === 'right' ? w : h, (dir === 'right' ? h : w) / 2)
  return dir === 'right'
    ? `M${x} ${y}h${w - r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${r - w}z`
    : `M${x} ${y + h}v${r - h}a${r} ${r} 0 0 1 ${r} ${-r}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - r}z`
}

export function ticks(max: number, count = 4): number[] {
  if (max <= 0) return [0, 1]
  const raw = max / count
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)!
  const out: number[] = []
  for (let v = 0; v < max + step * 0.999; v += step) out.push(Number(v.toFixed(6)))
  return out
}

export function Bars({ rows, metric, width, fmt, tip, font = FONT, label }: Common & { rows: Ranked[]; metric: 'share' | 'qty' }) {
  const H = 28
  const left = Math.min(130, Math.max(40, ...rows.map((r) => textWidth(r.key) + 12)))
  const max = Math.max(...rows.map((r) => r[metric]))
  const show = (r: Ranked) => (metric === 'share' ? fmt.pct(r.share) : fmt.num(r.qty))
  const right = Math.max(...rows.map((r) => textWidth(show(r)))) + 12
  const height = rows.length * H + 4
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} fontFamily={font} fontSize={13}>
      {rows.map((r, i) => {
        const w = Math.max(1, (r[metric] / max) * (width - left - right))
        const y = i * H + 6
        return (
          <g
            key={r.key}
            onMouseEnter={() => tip?.({ x: left + w / 2, y, title: r.key, lines: [`${fmt.num(r.qty)} m`, fmt.pct(r.share)] })}
            onMouseLeave={() => tip?.(null)}
          >
            <rect x={0} y={i * H} width={width} height={H} fill="transparent" />
            <text x={left - 8} y={y + 13} textAnchor="end" fill={C.ink}>{r.key}</text>
            <path d={bar(left, y, w, 18, 'right')} fill={i === 0 && r.rank === 1 ? C.top : C.bar} />
            <text x={left + w + 7} y={y + 13} fill={C.ink} fontWeight={600}>{show(r)}</text>
          </g>
        )
      })}
      <path d={`M${left} 0V${height}`} stroke={C.axis} />
    </svg>
  )
}

export function TrendLine({ points, width, fmt, tip, font = FONT, label, selected, average }: Common & { points: Point[]; selected?: string; average?: string }) {
  const height = 250
  const max = Math.max(...points.map((p) => p.qty))
  const ys = ticks(max)
  const top = ys[ys.length - 1]
  const left = textWidth(fmt.num(top), 12) + 14
  const [T0, B] = [average ? 38 : 22, 26]
  const px = (i: number) => (points.length === 1 ? (left + width) / 2 : left + 8 + (i * (width - left - 24)) / (points.length - 1))
  const py = (v: number) => T0 + (1 - v / top) * (height - T0 - B)
  const every = Math.ceil(points.length / Math.max(2, Math.floor((width - left) / 52)))
  const mean = points.reduce((s, p) => s + p.qty, 0) / points.length
  const meanText = `${average} ${fmt.num(Math.round(mean * 10) / 10)}`
  const peak = points.findIndex((p) => p.qty === max)
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${px(i).toFixed(1)} ${py(p.qty).toFixed(1)}`).join('')
  const slot = points.length > 1 ? px(1) - px(0) : width - left
  const sel = points.findIndex((p) => p.from === selected)
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} fontFamily={font} fontSize={12}>
      {ys.map((v) => (
        <g key={v}>
          <path d={`M${left} ${py(v)}H${width}`} stroke={v ? C.grid : C.axis} />
          <text x={left - 8} y={py(v) + 4} textAnchor="end" fill={C.muted}>{fmt.num(v)}</text>
        </g>
      ))}
      {points.map((p, i) => i % every === 0 && (
        <text key={p.from} x={px(i)} y={height - 7} textAnchor="middle" fill={C.muted}>{p.label}</text>
      ))}
      {average && points.length >= 4 && (
        <>
          <path d={`M${left} ${py(mean)}H${width}`} stroke={C.muted} strokeWidth={1.5} strokeDasharray="6 4" />
          <path d={`M${width - textWidth(meanText, 12) - 32} 8h22`} stroke={C.muted} strokeWidth={1.5} strokeDasharray="6 4" />
          <text x={width - 2} y={12} textAnchor="end" fill={C.muted}>{meanText}</text>
        </>
      )}
      <path d={path} fill="none" stroke={C.bar} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      {points.length <= 60 && points.map((p, i) => p.qty > 0 && (
        <circle key={p.from} cx={px(i)} cy={py(p.qty)} r={i === sel ? 6 : 4} fill={i === sel ? C.top : C.bar} stroke={i === sel ? C.ink : C.surface} strokeWidth={2} />
      ))}
      {max > 0 && (
        <text x={px(peak)} y={py(max) - 9} textAnchor={peak === 0 ? 'start' : peak === points.length - 1 ? 'end' : 'middle'} fill={C.ink} fontSize={13} fontWeight={600}>{fmt.num(max)}</text>
      )}
      {tip && points.map((p, i) => (
        <rect
          key={p.from} x={px(i) - slot / 2} y={0} width={slot} height={height} fill="transparent"
          onMouseEnter={() => tip({ x: px(i), y: py(p.qty), title: `${p.label}, ${fmt.date(p.from)}`, lines: [`${fmt.num(p.qty)} m`] })}
          onMouseLeave={() => tip(null)}
        />
      ))}
    </svg>
  )
}

/** Width of an upright bar: thin on a small chart, wider when the chart has the whole page. */
const upright = (slot: number) => Math.min(56, Math.max(24, slot * 0.22), slot * 0.65)

export function Pareto({ rows, width, fmt, tip, font = FONT, label }: Common & { rows: Ranked[] }) {
  const slant = (width - 44) / rows.length < 50
  const height = 280 + (slant ? 26 : 0)
  const [left, T0, B] = [44, 14, slant ? 52 : 26]
  const plot = height - T0 - B
  const slot = (width - left) / rows.length
  const w = upright(slot)
  const cx = (i: number) => left + slot * (i + 0.5)
  const py = (v: number) => T0 + (1 - v) * plot
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} fontFamily={font} fontSize={12}>
      {[0, 0.25, 0.5, 0.75, 1].map((v) => (
        <g key={v}>
          <path d={`M${left} ${py(v)}H${width}`} stroke={v ? C.grid : C.axis} />
          <text x={left - 8} y={py(v) + 4} textAnchor="end" fill={C.muted}>{fmt.pct(v)}</text>
        </g>
      ))}
      {rows.map((r, i) => (
        <g key={r.key}>
          <path d={bar(cx(i) - w / 2, py(r.share), w, Math.max(1, r.share * plot), 'up')} fill={C.bar} />
          <text
            x={cx(i)} y={height - B + 17} fill={C.ink}
            textAnchor={slant ? 'end' : 'middle'} transform={slant ? `rotate(-45 ${cx(i)} ${height - B + 14})` : undefined}
          >{r.key}</text>
        </g>
      ))}
      <path d={`M${left} ${py(0.8)}H${width}`} stroke={C.muted} strokeWidth={1.5} strokeDasharray="6 4" />
      <text x={left + 4} y={py(0.8) - 5} fill={C.muted}>{fmt.pct(0.8)}</text>
      <path d={rows.map((r, i) => `${i ? 'L' : 'M'}${cx(i)} ${py(r.cumulative)}`).join('')} fill="none" stroke={C.line} strokeWidth={2} strokeLinejoin="round" />
      {rows.map((r, i) => <circle key={r.key} cx={cx(i)} cy={py(r.cumulative)} r={4} fill={C.line} stroke={C.surface} strokeWidth={2} />)}
      {tip && rows.map((r, i) => (
        <rect
          key={r.key} x={left + slot * i} y={0} width={slot} height={height} fill="transparent"
          onMouseEnter={() => tip({ x: cx(i), y: py(r.cumulative), title: r.key, lines: [`${fmt.num(r.qty)} m, ${fmt.pct(r.share)}`, `Σ ${fmt.pct(r.cumulative)}`] })}
          onMouseLeave={() => tip(null)}
        />
      ))}
    </svg>
  )
}

const signed = (n: number, fmt: Fmt) => (n > 0 ? '+' : '') + fmt.num(n)
const cap = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s)

/** Increases to the right in red, decreases to the left in blue, always with their sign. */
function Change({ rows, width, fmt, tip, font = FONT, label }: Common & { rows: Shift[] }) {
  const H = 28
  const height = rows.length * H + 4
  const names = Math.min(130, Math.max(...rows.map((r) => textWidth(r.key))) + 12)
  const room = Math.max(...rows.map((r) => textWidth(signed(r.diff, fmt)))) + 12
  const lo = Math.min(0, ...rows.map((r) => r.diff))
  const hi = Math.max(0, ...rows.map((r) => r.diff))
  const x0 = names + (lo < 0 ? room : 0)
  const scale = (width - x0 - (hi > 0 ? room : 4)) / (hi - lo || 1)
  const zero = x0 - lo * scale
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} fontFamily={font} fontSize={13}>
      {rows.map((r, i) => {
        const y = i * H + 6
        const w = Math.max(1, Math.abs(r.diff) * scale)
        const up = r.diff > 0
        return (
          <g key={r.key} onMouseEnter={() => tip?.({ x: zero, y, title: r.key, lines: [`${fmt.num(r.previous)} m → ${fmt.num(r.qty)} m`, `${signed(r.diff, fmt)} m`] })} onMouseLeave={() => tip?.(null)}>
            <rect x={0} y={i * H} width={width} height={H} fill="transparent" />
            <text x={names - 8} y={y + 13} textAnchor="end" fill={C.ink}>{r.key}</text>
            <path d={bar(zero, y, w, 18, 'right')} transform={up ? undefined : `matrix(-1 0 0 1 ${2 * zero} 0)`} fill={up ? C.worse : C.better} />
            <text x={up ? zero + w + 7 : zero - w - 7} y={y + 13} textAnchor={up ? 'start' : 'end'} fill={C.ink} fontWeight={600}>{signed(r.diff, fmt)}</text>
          </g>
        )
      })}
      <path d={`M${zero} 0V${height}`} stroke={C.axis} />
    </svg>
  )
}

/** One small curve per fabric, all on the same scale. */
function Multiples({ items, width, fmt, tip, font = FONT, label }: Common & { items: { key: string; total: number; points: Point[] }[] }) {
  const cols = Math.min(items.length, width >= 560 ? 3 : 2)
  const [gap, H, top] = [18, 108, 24]
  const w = (width - gap * (cols - 1)) / cols
  const height = Math.ceil(items.length / cols) * (H + 14)
  const max = Math.max(...items.flatMap((i) => i.points.map((p) => p.qty)))
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} fontFamily={font} fontSize={12}>
      {items.map((it, n) => {
        const [ox, oy] = [(n % cols) * (w + gap), Math.floor(n / cols) * (H + 14)]
        const base = oy + H - 18
        const x = (i: number) => ox + (it.points.length === 1 ? w / 2 : 4 + (i * (w - 8)) / (it.points.length - 1))
        const y = (v: number) => base - (v / max) * (base - oy - top - 6)
        const line = it.points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.qty).toFixed(1)}`).join('')
        const slot = (w - 8) / Math.max(1, it.points.length - 1)
        const peak = it.points.reduce((m, p, i) => (p.qty > it.points[m].qty ? i : m), 0)
        return (
          <g key={it.key}>
            <text x={ox} y={oy + 13} fill={C.ink} fontSize={13} fontWeight={600}>{it.key}</text>
            <text x={ox + w} y={oy + 13} textAnchor="end" fill={C.muted}>{fmt.num(it.total)} m</text>
            <path d={`M${ox} ${base}H${ox + w}`} stroke={C.axis} />
            <path d={`${line}L${x(it.points.length - 1)} ${base}L${x(0)} ${base}z`} fill={C.bar} fillOpacity={0.1} />
            <path d={line} fill="none" stroke={C.bar} strokeWidth={2} strokeLinejoin="round" />
            <circle cx={x(peak)} cy={y(it.points[peak].qty)} r={4} fill={C.bar} stroke={C.surface} strokeWidth={2} />
            <text x={ox} y={base + 14} fill={C.muted} fontSize={11}>{it.points[0].label}</text>
            {it.points.length > 1 && <text x={ox + w} y={base + 14} textAnchor="end" fill={C.muted} fontSize={11}>{it.points[it.points.length - 1].label}</text>}
            {tip && it.points.map((p, i) => (
              <rect key={p.from} x={x(i) - slot / 2} y={oy} width={slot} height={H} fill="transparent" onMouseEnter={() => tip({ x: x(i), y: y(p.qty), title: `${it.key}, ${p.label}`, lines: [`${fmt.num(p.qty)} m`] })} onMouseLeave={() => tip(null)} />
            ))}
          </g>
        )
      })}
    </svg>
  )
}

/** Running total, with the previous period behind it when there is one. */
function Cumulative({ now, before, width, fmt, tip, font = FONT, label, t }: Common & { now: Point[]; before: Point[]; t: T }) {
  const run = (list: Point[]) => { let s = 0; return list.map((p) => (s = Math.round((s + p.qty) * 1000) / 1000)) }
  const [a, b] = [run(now), run(before)]
  const height = 250
  const ys = ticks(Math.max(...a, ...b))
  const top = ys[ys.length - 1]
  const left = textWidth(fmt.num(top), 12) + 14
  const n = Math.max(now.length, before.length)
  const ref = now.length >= before.length ? now : before
  const px = (i: number) => (n === 1 ? (left + width) / 2 : left + 8 + (i * (width - left - 24)) / (n - 1))
  const py = (v: number) => 22 + (1 - v / top) * (height - 48)
  const path = (list: number[]) => list.map((v, i) => `${i ? 'L' : 'M'}${px(i).toFixed(1)} ${py(v).toFixed(1)}`).join('')
  const every = Math.ceil(n / Math.max(2, Math.floor((width - left) / 52)))
  const slot = n > 1 ? px(1) - px(0) : width - left
  const last = a.length - 1
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} fontFamily={font} fontSize={12}>
      {ys.map((v) => (
        <g key={v}>
          <path d={`M${left} ${py(v)}H${width}`} stroke={v ? C.grid : C.axis} />
          <text x={left - 8} y={py(v) + 4} textAnchor="end" fill={C.muted}>{fmt.num(v)}</text>
        </g>
      ))}
      {ref.map((p, i) => i % every === 0 && <text key={p.from} x={px(i)} y={height - 7} textAnchor="middle" fill={C.muted}>{p.label}</text>)}
      {b.length > 0 && <path d={path(b)} fill="none" stroke={C.line} strokeWidth={2} strokeLinejoin="round" />}
      <path d={path(a)} fill="none" stroke={C.bar} strokeWidth={2} strokeLinejoin="round" />
      <circle cx={px(last)} cy={py(a[last])} r={5} fill={C.bar} stroke={C.surface} strokeWidth={2} />
      <text x={px(last)} y={py(a[last]) - 10} textAnchor={last === n - 1 && n > 1 ? 'end' : 'middle'} fill={C.ink} fontSize={13} fontWeight={600}>{fmt.num(a[last])}</text>
      {tip && ref.map((p, i) => (
        <rect
          key={p.from} x={px(i) - slot / 2} y={0} width={slot} height={height} fill="transparent" onMouseLeave={() => tip(null)}
          onMouseEnter={() => tip({ x: px(i), y: py(a[i] ?? b[i]), title: p.label, lines: [...(i < a.length ? [`${t('thisPeriod')}: ${fmt.num(a[i])} m`] : []), ...(i < b.length ? [`${t('previousPeriod')}: ${fmt.num(b[i])} m`] : [])] })}
        />
      ))}
    </svg>
  )
}

/** How often against how much: tells a recurring defect from a one-off loss. */
function Severity({ rows, width, fmt, tip, font = FONT, label, t }: Common & { rows: Ranked[]; t: T }) {
  const height = 300
  // Fabrics with the same figures share one dot.
  const dots = new Map<string, { n: number; avg: number; names: string[]; qty: number }>()
  for (const r of rows) {
    const avg = Math.round((r.qty / r.entries) * 100) / 100
    const d = dots.get(r.entries + '|' + avg) ?? { n: r.entries, avg, names: [], qty: 0 }
    d.names.push(r.key)
    d.qty += r.qty
    dots.set(r.entries + '|' + avg, d)
  }
  const list = [...dots.values()].sort((a, b) => b.qty - a.qty)
  const ys = ticks(Math.max(...list.map((d) => d.avg)))
  const xs = ticks(Math.max(...list.map((d) => d.n))).filter((v) => Number.isInteger(v))
  const [ty, tx] = [ys[ys.length - 1], xs[xs.length - 1]]
  const [left, right, T0, B] = [textWidth(fmt.num(ty), 12) + 14, 16, 34, 44]
  const px = (v: number) => left + (v / tx) * (width - left - right)
  const py = (v: number) => T0 + (1 - v / ty) * (height - T0 - B)
  const total = rows.reduce((s, r) => s + r.qty, 0)
  const count = rows.reduce((s, r) => s + r.entries, 0)
  const [mx, my] = [count / rows.length, total / count]
  const taken: { x: number; y: number; w: number }[] = []
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} fontFamily={font} fontSize={12}>
      {ys.map((v) => (
        <g key={v}>
          <path d={`M${left} ${py(v)}H${width - right}`} stroke={v ? C.grid : C.axis} />
          <text x={left - 8} y={py(v) + 4} textAnchor="end" fill={C.muted}>{fmt.num(v)}</text>
        </g>
      ))}
      {xs.map((v) => <text key={v} x={px(v)} y={height - 26} textAnchor="middle" fill={C.muted}>{fmt.num(v)}</text>)}
      <text x={0} y={12} fill={C.muted}>{t('axisPerEntry')}</text>
      <text x={width - right} y={height - 7} textAnchor="end" fill={C.muted}>{t('axisEntries')}</text>
      <path d={`M${px(mx)} ${T0}V${height - B}M${left} ${py(my)}H${width - right}`} stroke={C.muted} strokeWidth={1.5} strokeDasharray="6 4" />
      <g fill={C.muted} fontSize={12} fontStyle="italic">
        {px(mx) - left > 96 && <text x={left + 6} y={T0 - 6}>{t('rareHeavy')}</text>}
        <text x={width - right} y={T0 - 6} textAnchor="end">{t('oftenHeavy')}</text>
        <text x={width - right} y={height - B - 7} textAnchor="end">{t('oftenLight')}</text>
      </g>
      {list.map((d) => {
        const name = d.names.length > 2 ? `${d.names[0]} +${d.names.length - 1}` : d.names.join(', ')
        const [x, y, w] = [px(d.n), py(d.avg), textWidth(name)]
        // Right of the dot, else left, else only in the tooltip and the table.
        const spots = [{ x: x + 10, y, w }, { x: x - w - 10, y, w }].filter((s) => s.x >= left && s.x + w <= width)
        const box = spots.find((s) => !taken.some((o) => Math.abs(o.y - s.y) < 16 && s.x < o.x + o.w && o.x < s.x + s.w))
        const free = !!box
        const flip = !!box && box.x < x
        if (box) taken.push(box)
        return (
          <g key={name} onMouseEnter={() => tip?.({ x, y, title: d.names.join(', '), lines: [`${t('axisEntries')}: ${d.n}`, `${t('axisPerEntry')}: ${fmt.num(d.avg)}`] })} onMouseLeave={() => tip?.(null)}>
            <circle cx={x} cy={y} r={14} fill="transparent" />
            <circle cx={x} cy={y} r={6} fill={C.bar} stroke={C.surface} strokeWidth={2} />
            {free && <text x={flip ? x - 10 : x + 10} y={y + 4} textAnchor={flip ? 'end' : 'start'} fill={C.ink} fontSize={13} fontWeight={600} stroke={C.surface} strokeWidth={3} paintOrder="stroke">{name}</text>}
          </g>
        )
      })}
    </svg>
  )
}

/** Fabrics in rows, OFs in columns: a full row points to the fabric, a full column to the OF. */
function OfFabric({ entries, width, fmt, tip, font = FONT, label, t, limit }: Common & { entries: Entry[]; t: T; limit: number }) {
  const all = pairs(entries)
  const fabrics = rankBy(entries, 'fabric').slice(0, limit || 12).map((r) => r.key)
  const left = Math.min(130, Math.max(...fabrics.map((f) => textWidth(f))) + 12)
  const ofs = rankBy(entries, 'of').slice(0, Math.max(1, Math.min(limit || 12, Math.floor((width - left) / 46)))).map((r) => r.key)
  const [H, T0] = [30, 40]
  const cw = (width - left) / ofs.length
  const height = T0 + fabrics.length * H + 2
  const max = Math.max(...all.map((p) => p.qty))
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} fontFamily={font} fontSize={13}>
      <text x={left + 2} y={12} fill={C.muted} fontSize={12}>{t('of')}</text>
      {ofs.map((of, i) => <text key={of} x={left + cw * (i + 0.5)} y={32} textAnchor="middle" fill={C.ink} fontWeight={600}>{cap(of, Math.max(3, Math.floor(cw / 8)))}</text>)}
      {fabrics.map((f, r) => (
        <g key={f}>
          <text x={left - 8} y={T0 + r * H + 20} textAnchor="end" fill={C.ink}>{f}</text>
          {ofs.map((of, c) => {
            const p = all.find((x) => x.of === of && x.fabric === f)
            const level = p ? shade(p.qty, max) : -1
            const [x, y] = [left + c * cw, T0 + r * H]
            return (
              <g key={of} onMouseEnter={() => p && tip?.({ x: x + cw / 2, y, title: `OF ${of}, ${f}`, lines: [`${fmt.num(p.qty)} m`, `${t('entries')}: ${p.entries}`] })} onMouseLeave={() => tip?.(null)}>
                <rect x={x + 1} y={y + 1} width={cw - 2} height={H - 2} rx={2} fill={p ? SHADES[level] : '#f4f4f2'} />
                {p && <text x={x + cw / 2} y={y + 20} textAnchor="middle" fill={onShade(level)}>{fmt.num(p.qty)}</text>}
              </g>
            )
          })}
        </g>
      ))}
    </svg>
  )
}

function Weekday({ days, width, fmt, tip, font = FONT, label, t }: Common & { days: number[]; t: T }) {
  const [height, T0, B] = [210, 22, 26]
  const slot = width / 7
  const w = upright(slot)
  const max = Math.max(...days)
  const total = days.reduce((a, b) => a + b, 0)
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} fontFamily={font} fontSize={13}>
      {days.map((v, i) => {
        const h = (v / max) * (height - T0 - B)
        const [cx, y] = [slot * (i + 0.5), height - B - h]
        return (
          <g key={i} onMouseEnter={() => tip?.({ x: cx, y, title: t(DAYS[i]), lines: [`${fmt.num(v)} m`, fmt.pct(v / total)] })} onMouseLeave={() => tip?.(null)}>
            <rect x={slot * i} y={0} width={slot} height={height} fill="transparent" />
            {v > 0 && <path d={bar(cx - w / 2, y, w, Math.max(1, h), 'up')} fill={C.bar} />}
            <text x={cx} y={y - 7} textAnchor="middle" fill={C.ink} fontWeight={600}>{fmt.num(v)}</text>
            <text x={cx} y={height - 8} textAnchor="middle" fill={C.muted}>{t(DAYS[i])}</text>
          </g>
        )
      })}
      <path d={`M0 ${height - B}H${width}`} stroke={C.axis} />
    </svg>
  )
}

export type ChartOptions = Pick<Extract<Block, { type: 'chart' }>, 'chart' | 'fabrics' | 'limit'>
export const CHART_TITLE: Record<ChartOptions['chart'], Key> = {
  share: 'chartShare', pareto: 'chartPareto', trend: 'chartTrend', change: 'chartChange', multiples: 'chartMultiples',
  cumulative: 'chartCumulative', severity: 'chartSeverity', of: 'chartOf', ofFabric: 'chartOfFabric', weekday: 'chartWeekday',
}
/** The question each chart answers. */
export const CHART_QUESTION: Record<ChartOptions['chart'], Key> = {
  share: 'q_share', pareto: 'q_pareto', trend: 'q_trend', change: 'q_change', multiples: 'q_multiples',
  cumulative: 'q_cumulative', severity: 'q_severity', of: 'q_of', ofFabric: 'q_ofFabric', weekday: 'q_weekday',
}
export const DEFAULT_LIMIT: Record<ChartOptions['chart'], number> = {
  share: 10, pareto: 12, trend: 0, change: 10, multiples: 6, cumulative: 0, severity: 0, of: 10, ofFabric: 10, weekday: 0,
}
export const HAS_LIMIT = (c: ChartOptions['chart']) => !['trend', 'cumulative', 'severity', 'weekday'].includes(c)
/** What to say instead of the chart when it has nothing to draw. */
export const emptyText = (c: ChartOptions['chart']): Key => (c === 'change' ? 'noPrevious' : 'noScrap')

export interface LegendItem { label: Key; line: boolean; color: string }
export function legendOf(opts: ChartOptions, all: Entry[], range: Range): LegendItem[] {
  if (opts.chart === 'pareto') return [{ label: 'shareLegend', line: false, color: C.bar }, { label: 'cumulativeLegend', line: true, color: C.line }]
  if (opts.chart === 'cumulative' && sum(inRange(pickFabrics(all, opts.fabrics), comparable(all, range).before)))
    return [{ label: 'thisPeriod', line: true, color: C.bar }, { label: 'previousPeriod', line: true, color: C.line }]
  return []
}

/** Draws the chart described by `opts`, or returns null when there is nothing to show. */
export function drawChart(
  opts: ChartOptions,
  all: Entry[],
  range: Range,
  t: T,
  common: { width: number; fmt: Fmt; tip?: Tip; font?: string; title?: string; selected?: string },
) {
  const history = pickFabrics(all, opts.fabrics)
  const entries = inRange(history, range)
  const props = { ...common, label: common.title || t(CHART_TITLE[opts.chart]) }
  const cut = <X,>(rows: X[]) => (opts.limit ? rows.slice(0, opts.limit) : rows)
  if (opts.chart === 'change') {
    const c = comparable(all, range)
    if (!sum(inRange(history, c.before))) return null
    const rows = shifts(history, c.now, c.before).filter((r) => r.diff)
    const kept = new Set(cut([...rows].sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff))))
    return kept.size ? <Change {...props} rows={rows.filter((r) => kept.has(r))} /> : null
  }
  if (!sum(entries)) return null
  switch (opts.chart) {
    case 'trend':
      return <TrendLine {...props} points={trend(entries, range)} average={t('average')} />
    case 'multiples': {
      const upTo = { ...range, asOf: cutoff(all, range) } // same end for every fabric
      return <Multiples {...props} items={cut(rankBy(entries, 'fabric')).map((r) => ({ key: r.key, total: r.qty, points: trend(entries.filter((e) => e.fabric === r.key), upTo) }))} />
    }
    case 'cumulative': {
      const now = trend(entries, range)
      const days = now.length > 1 ? (Date.parse(now[1].from) - Date.parse(now[0].from)) / 86_400_000 : 7
      const before = comparable(all, range).before
      const past = sum(inRange(history, before)) ? trend(history, { ...before, asOf: before.to }, days === 1 ? 'day' : days === 7 ? 'week' : 'month') : []
      return <Cumulative {...props} t={t} now={now} before={past} />
    }
    case 'severity':
      return <Severity {...props} t={t} rows={rankBy(entries, 'fabric')} />
    case 'ofFabric':
      return <OfFabric {...props} t={t} entries={entries} limit={opts.limit} />
    case 'weekday':
      return <Weekday {...props} t={t} days={byWeekday(entries)} />
    case 'pareto':
      return <Pareto {...props} rows={cut(rankBy(entries, 'fabric'))} />
    default:
      return <Bars {...props} rows={cut(rankBy(entries, opts.chart === 'of' ? 'of' : 'fabric'))} metric={opts.chart === 'of' ? 'qty' : 'share'} />
  }
}
