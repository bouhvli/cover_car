import type { ReactElement } from 'react'
import type { Block, Entry, Range } from './types'
import type { Fmt, T } from './i18n'
import { buildTable, cellText, type TableData } from './tables'
import { inRange, rankBy, summarize, trend } from './stats'
import { insights } from './insights'
import { CHART_TITLE, drawChart, emptyText, legendOf, type ChartOptions } from '../components/charts'

/** What the PDF can hold: the blocks of a report, or a ready-made table. `fill` gives a cell its background and text colour. */
export type PdfBlock = Block | { type: 'data'; title: string; table: TableData; fill?: (row: number, col: number) => [string, string] | undefined }

export interface ExportInput {
  title: string
  /** File name, when it differs from the title. */
  file?: string
  project: string
  range: Range
  entries: Entry[]
  userName: string
  t: T
  fmt: Fmt
}

const fileName = (s: string, ext: string) =>
  (s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 80) || 'report') + '.' + ext

function download(data: BlobPart, type: string, name: string) {
  const url = URL.createObjectURL(new Blob([data], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** Turns a chart into a sharp PNG with a font every computer has. */
async function chartImage(opts: ChartOptions, x: ExportInput, width: number, title?: string) {
  const el = drawChart(opts, x.entries, x.range, x.t, { width, fmt: x.fmt, font: 'Arial, Helvetica, sans-serif', title }) as ReactElement | null
  if (!el) return null
  const { renderToStaticMarkup } = await import('react-dom/server')
  const svg = renderToStaticMarkup(el)
  const height = Number(/ height="([\d.]+)"/.exec(svg)![1])
  const img = new Image()
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
  await img.decode()
  const scale = 3
  const canvas = document.createElement('canvas')
  canvas.width = width * scale
  canvas.height = height * scale
  const g = canvas.getContext('2d')!
  g.fillStyle = '#fff'
  g.fillRect(0, 0, canvas.width, canvas.height)
  g.drawImage(img, 0, 0, canvas.width, canvas.height)
  return { url: canvas.toDataURL('image/png'), width, height }
}

const kpiList = ({ entries, range, t, fmt }: ExportInput) => {
  const s = summarize(inRange(entries, range))
  return [
    [t('totalNok'), `${fmt.num(s.total)} m`],
    [t('fabricsWithScrap'), fmt.num(s.fabrics)],
    [t('topFabric'), s.top?.key ?? '-'],
    [t('topShare'), s.top ? fmt.pct(s.top.share) : '-'],
  ]
}

const INK = '#252628'
const MUTED = '#5d6066'

export async function exportPdf(blocks: PdfBlock[], x: ExportInput) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const { t, fmt } = x
  const [M, W, BOTTOM] = [16, 210 - 32, 297 - 20]
  // The built-in PDF fonts cover French, English and Spanish, but not every symbol a user may type.
  const safe = (s: string) => s.replace(/[^\n\x20-\x7e\u00a0-\u00ff€‚„…‰‹Œ‘’“”•–—™›œŸ]/g, '?')
  let y = 18
  const need = (h: number) => {
    if (y + h > BOTTOM) {
      doc.addPage()
      y = 18
    }
  }
  const write = (s: string, size: number, bold = false, color = INK) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(size).setTextColor(color)
    const lh = size * 0.47
    for (const line of doc.splitTextToSize(safe(s), W) as string[]) {
      need(lh)
      doc.text(line, M, y + size * 0.35)
      y += lh
    }
  }

  write(x.title, 20, true)
  y += 1
  write(`${x.project}, ${fmt.date(x.range.from)} - ${fmt.date(x.range.to)}`, 11, false, MUTED)
  y += 3
  doc.setDrawColor(INK).setLineWidth(0.4).line(M, y, M + W, y)
  y += 7

  for (const [i, b] of blocks.entries()) {
    if (b.type === 'pagebreak') {
      if (i < blocks.length - 1) {
        doc.addPage()
        y = 18
      }
    } else if (b.type === 'heading') {
      if (!b.text.trim()) continue
      // Keeps a heading on the same page as what follows it.
      const next = blocks[i + 1]
      const img = next?.type === 'chart' ? await chartImage(next, x, 680) : null
      need(img ? Math.min(32 + (W * img.height) / img.width, BOTTOM - 18) : next?.type === 'table' || next?.type === 'data' ? 58 : 30)
      write(b.text, b.level === 1 ? 15 : 12, true)
      y += 3
    } else if (b.type === 'text') {
      if (!b.text.trim()) continue
      write(b.text, 10.5)
      y += 5
    } else if (b.type === 'kpis') {
      need(20)
      const items = kpiList(x)
      items.forEach(([label, value], n) => {
        const left = M + (n * W) / items.length
        doc.setFont('helvetica', 'normal').setFontSize(8.5).setTextColor(MUTED).text(safe(label), left, y + 3)
        doc.setFont('helvetica', 'bold').setFontSize(15).setTextColor(INK).text(safe(value), left, y + 10.5)
      })
      y += 19
    } else if (b.type === 'insights') {
      const items = insights(x.entries, x.range, t, fmt)
      for (const m of b.limit ? items.slice(0, b.limit) : items) {
        const indent = 28
        doc.setFont('helvetica', 'bold').setFontSize(10)
        const head = doc.splitTextToSize(safe(m.text), W - indent) as string[]
        doc.setFont('helvetica', 'normal')
        const body = doc.splitTextToSize(safe(m.action), W - indent) as string[]
        need((head.length + body.length) * 4.6 + 5)
        doc.setFontSize(8.5).setFont('helvetica', 'bold').setTextColor(m.level === 'act' ? '#b3261e' : INK).text(safe(t(`l_${m.level}`)), M, y + 3.5)
        doc.setFontSize(10).setTextColor(INK).text(head, M + indent, y + 3.5, { lineHeightFactor: 1.3 })
        y += head.length * 4.6
        doc.setFont('helvetica', 'normal').setTextColor(MUTED).text(body, M + indent, y + 3.5, { lineHeightFactor: 1.3 })
        y += body.length * 4.6 + 2
        doc.setDrawColor('#dcdcd8').setLineWidth(0.1).line(M, y, M + W, y)
        y += 2.5
      }
      if (!items.length) write(t('noInsights'), 10, false, MUTED)
      y += 4
    } else if (b.type === 'chart') {
      const title = b.title || t(CHART_TITLE[b.chart])
      const img = await chartImage(b, x, 680, title)
      let [w, h] = img ? [W, (W * img.height) / img.width] : [0, 6]
      const max = BOTTOM - 18 - 16
      if (h > max) [w, h] = [(w * max) / h, max]
      need(h + 16)
      write(title, 11, true)
      y += 2
      const legend = img ? legendOf(b, x.entries, x.range) : []
      let lx = M
      for (const item of legend) {
        if (item.line) doc.setDrawColor(item.color).setLineWidth(0.6).line(lx, y + 1.8, lx + 4, y + 1.8)
        else doc.setFillColor(item.color).rect(lx, y + 0.4, 4, 2.6, 'F')
        doc.setFont('helvetica', 'normal').setFontSize(8.5).setTextColor(MUTED).text(safe(t(item.label)), lx + 6, y + 3)
        lx += 12 + doc.getTextWidth(safe(t(item.label)))
      }
      if (legend.length) y += 6
      if (img) doc.addImage(img.url, 'PNG', M, y, w, h, undefined, 'FAST')
      else write(t(emptyText(b.chart)), 10, false, MUTED)
      y += h + 6
    } else {
      const table = b.type === 'data' ? b.table : buildTable(b, x.entries, x.range, t)
      const fill = b.type === 'data' ? b.fill : undefined
      need(b.type === 'data' ? Math.min(20 + table.rows.length * 7.2, BOTTOM - 18) : 42) // whole on one page when it fits
      write(b.title || (b.type === 'data' ? '' : t(TABLE_TITLE[b.source])), 11, true)
      y += 1
      if (!table.rows.length) {
        write(t('noScrap'), 10, false, MUTED)
        y += 5
        continue
      }
      const text = (r: (string | number)[]) => r.map((v, c) => safe(cellText(v, table.columns[c].type, fmt)))
      const right = Object.fromEntries(
        table.columns.map((c, n) => [n, { halign: c.type === 'num' || c.type === 'pct' ? ('right' as const) : ('left' as const) }]),
      )
      autoTable(doc, {
        startY: y,
        margin: { left: M, right: M, top: 18, bottom: 20 },
        head: [table.columns.map((c) => safe(c.label))],
        body: table.rows.map(text),
        foot: table.total ? [text(table.total)] : undefined,
        showFoot: 'lastPage',
        theme: 'plain',
        styles: { font: 'helvetica', fontSize: 9, cellPadding: 1.7, textColor: INK, lineColor: '#dcdcd8', lineWidth: { bottom: 0.1 } },
        headStyles: { fontStyle: 'bold', fillColor: '#444649', textColor: '#ffffff' },
        footStyles: { fontStyle: 'bold' },
        columnStyles: right,
        didParseCell: (d) => {
          if (d.section !== 'body') d.cell.styles.halign = right[d.column.index]?.halign
          const colours = d.section === 'body' && fill?.(d.row.index, d.column.index)
          if (colours) [d.cell.styles.fillColor, d.cell.styles.textColor] = colours
        },
      })
      y = (doc as any).lastAutoTable.finalY + 8
    }
  }

  const pages = doc.getNumberOfPages()
  const by = t('generatedBy', { x: x.userName, d: fmt.dateTime(new Date().toISOString()) })
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p)
    doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(MUTED)
    doc.text(safe(by), M, 297 - 10)
    doc.text(t('page', { x: p, y: pages }), M + W, 297 - 10, { align: 'right' })
  }
  download(doc.output('arraybuffer'), 'application/pdf', fileName(x.file ?? x.title, 'pdf'))
}

export const TABLE_TITLE = { ranking: 'tRanking', of: 'tOf', weekly: 'tWeekly', entries: 'tEntries', change: 'tChange', ofFabric: 'tOfFabric', weekday: 'tWeekday' } as const

/** Three sheets for the chosen dates: dashboard, analysis, data. Totals are live formulas on the data sheet. */
export async function exportXlsx(x: ExportInput) {
  const mod: any = await import('exceljs')
  const ExcelJS: typeof import('exceljs') = mod.default ?? mod
  const { t, fmt } = x
  const wb = new ExcelJS.Workbook()
  wb.calcProperties.fullCalcOnLoad = true // the library drops stored results that are zero
  const entries = inRange(x.entries, x.range).sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)
  const ranked = rankBy(entries, 'fabric')
  const s = summarize(entries)
  const day = (d: string) => new Date(d + 'T00:00:00Z')
  const names = [t('dashboard'), t('analysis'), t('data')]
  const [dash, ana, data] = names.map((n) => wb.addWorksheet(n, { views: [{ showGridLines: false }] }))

  const heading = (ws: typeof dash, title: string) => {
    ws.getCell('A1').value = title
    ws.getCell('A1').font = { bold: true, size: 16 }
    ws.getCell('A2').value = `${x.project}, ${fmt.date(x.range.from)} - ${fmt.date(x.range.to)}`
    ws.getCell('A2').font = { color: { argb: 'FF5D6066' } }
  }
  const header = (ws: typeof dash, row: number, col: number, labels: string[]) =>
    labels.forEach((l, i) => {
      const c = ws.getCell(row, col + i)
      c.value = l
      c.font = { bold: true, color: { argb: 'FFFFFFFF' } }
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF444649' } }
      c.alignment = { wrapText: true, vertical: 'middle' }
    })

  // data
  const last = Math.max(5, 4 + entries.length)
  const ref = (col: string) => `'${names[2].replace(/'/g, "''")}'!$${col}$5:$${col}$${last}`
  heading(data, names[2])
  header(data, 4, 1, [t('date'), t('of'), t('fabric'), t('qtyNok')])
  entries.forEach((e, i) => {
    const r = data.getRow(5 + i)
    r.values = [day(e.date), e.of, e.fabric, e.qty]
    r.getCell(1).numFmt = 'dd/mm/yyyy'
  })
  data.columns = [14, 16, 16, 18].map((width) => ({ width }))
  data.views = [{ state: 'frozen', ySplit: 4, showGridLines: false }]
  data.autoFilter = { from: 'A4', to: { row: last, column: 4 } }

  // dashboard
  heading(dash, x.title)
  const kpis: [string, any, string?][] = [
    [t('totalNok') + ' (m)', { formula: `SUM(${ref('D')})`, result: s.total }],
    [t('fabricsWithScrap'), s.fabrics],
    [t('topFabric'), s.top?.key ?? '-'],
    [t('topShare'), s.top?.share ?? '-', '0.0%'],
    [t('ofCount'), s.ofs],
    [t('entriesCount'), { formula: `COUNT(${ref('D')})`, result: s.entries }],
  ]
  kpis.forEach(([label, value, numFmt], i) => {
    dash.getCell(4 + i, 1).value = label
    const c = dash.getCell(4 + i, 2)
    c.value = value
    c.font = { bold: true }
    c.alignment = { horizontal: 'right' }
    if (numFmt) c.numFmt = numFmt
  })
  dash.columns = [{ width: 30 }, { width: 16 }]
  dash.getCell('A11').value = t('shareNote')
  dash.getCell('A11').font = { italic: true, color: { argb: 'FF5D6066' } }

  const place = async (ws: typeof dash, chart: ChartOptions['chart'], row: number, col: number) => {
    const img = await chartImage({ chart, fabrics: [], limit: chart === 'trend' ? 0 : 15 }, x, 640)
    if (!img) return row
    ws.getCell(row, col).value = t(CHART_TITLE[chart])
    ws.getCell(row, col).font = { bold: true, size: 12 }
    ws.addImage(wb.addImage({ base64: img.url, extension: 'png' }), { tl: { col: col - 1, row }, ext: { width: img.width, height: img.height } })
    return row + Math.ceil(img.height / 20) + 3
  }
  let row = 13
  const messages = insights(x.entries, x.range, t, fmt)
  if (messages.length) {
    dash.getCell(row, 1).value = t('insights')
    dash.getCell(row, 1).font = { bold: true, size: 12 }
    for (const m of messages) {
      row++
      dash.getCell(row, 1).value = t(`l_${m.level}`)
      dash.getCell(row, 1).font = { bold: true, color: { argb: m.level === 'act' ? 'FFB3261E' : 'FF252628' } }
      dash.getCell(row, 2).value = m.text + ' ' + m.action
    }
    row += 2
  }
  await place(dash, 'multiples', await place(dash, 'trend', await place(dash, 'share', row, 1), 1), 1)

  // analysis
  heading(ana, names[1])
  header(ana, 4, 1, [t('rank'), t('fabric'), t('qtyNok'), t('share'), t('cumulative'), t('entries')])
  const end = 4 + ranked.length
  ranked.forEach((r, i) => {
    const n = 5 + i
    ana.getRow(n).values = [
      r.rank,
      r.key,
      { formula: `SUMIFS(${ref('D')},${ref('C')},B${n})`, result: r.qty },
      { formula: `C${n}/SUM($C$5:$C$${end})`, result: r.share },
      { formula: `SUM($D$5:D${n})`, result: r.cumulative },
      { formula: `COUNTIFS(${ref('C')},B${n})`, result: r.entries },
    ] as any
    ana.getCell(n, 4).numFmt = ana.getCell(n, 5).numFmt = '0.0%'
  })
  header(ana, 4, 8, [t('week'), t('weekStart'), t('qtyNok')])
  trend(entries, x.range, 'week').forEach((p, i) => {
    const n = 5 + i
    ana.getCell(n, 8).value = p.label
    ana.getCell(n, 9).value = day(p.from)
    ana.getCell(n, 9).numFmt = 'dd/mm/yyyy'
    ana.getCell(n, 10).value = { formula: `SUMIFS(${ref('D')},${ref('A')},">="&I${n},${ref('A')},"<"&I${n}+7)`, result: p.qty }
  })
  header(ana, 4, 12, [t('of'), t('qtyNok'), t('share')])
  rankBy(entries, 'of').forEach((r, i) => {
    ana.getCell(5 + i, 12).value = r.key
    ana.getCell(5 + i, 13).value = r.qty
    ana.getCell(5 + i, 14).value = r.share
    ana.getCell(5 + i, 14).numFmt = '0.0%'
  })
  ana.columns = [8, 14, 14, 10, 12, 10, 4, 10, 14, 14, 4, 14, 14, 10].map((width) => ({ width }))
  await place(ana, 'severity', await place(ana, 'ofFabric', await place(ana, 'pareto', 4, 16), 16), 16)

  download(await wb.xlsx.writeBuffer(), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', fileName(x.title, 'xlsx'))
}
