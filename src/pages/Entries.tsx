import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, Trash2Icon } from 'lucide-react'
import { useApp } from '../app'
import type { Entry } from '../lib/types'
import { api, codeOf } from '../lib/api'
import { errorText } from '../lib/i18n'
import { today } from '../lib/dates'
import { parseQty } from '../lib/quantity'
import { sum } from '../lib/stats'
import { Choose, DateInput, Filters, FormField, IconButton, Nothing, NUM, PageHeader, SearchInput } from '../components/common'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter } from '@/components/ui/card'
import { FieldError } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

type Col = 'date' | 'of' | 'fabric' | 'qty'
const COLS: Col[] = ['date', 'of', 'fabric', 'qty']
const PAGE = 100

// On a phone each entry becomes a two-line row, with the name of each value above it: date and fabric, then OF and quantity.
const GRID =
  'max-md:[&_thead]:hidden max-md:[&_tbody]:block max-md:[&_td]:block max-md:[&_td]:p-0.5 max-md:[&_td]:before:block max-md:[&_td]:before:pl-2.5 max-md:[&_td]:before:text-xs max-md:[&_td]:before:text-muted-foreground max-md:[&_td]:before:content-[attr(data-label)]'
const ROW = 'max-md:grid max-md:grid-cols-[1fr_1fr_2.75rem] max-md:py-2'
/** A field that only looks like one when it is used. */
const QUIET = 'border-transparent bg-transparent shadow-none hover:border-input'

export function Entries() {
  const { t, fmt, data, setData, reload, toast, fail } = useApp()
  const [search, setSearch] = useState('')
  const [fabric, setFabric] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [sort, setSort] = useState<{ col: Col; asc: boolean }>({ col: 'date', asc: false })
  const [limit, setLimit] = useState(PAGE)
  const filtered = !!(search || fabric || from || to)

  // The order is only recomputed when rows, filters or sorting change, so a row never jumps away while being edited.
  const latest = useRef(data.entries)
  latest.current = data.entries
  const known = data.entries.map((e) => e.id).join()
  const order = useMemo(() => {
    const q = search.trim().toLowerCase()
    const sign = sort.asc ? 1 : -1
    return latest.current
      .filter((e) => (!q || e.of.toLowerCase().includes(q) || e.fabric.toLowerCase().includes(q)) && (!fabric || e.fabric === fabric) && (!from || e.date >= from) && (!to || e.date <= to))
      .sort((a, b) => {
        const by = sort.col === 'qty' ? a.qty - b.qty : a[sort.col].localeCompare(b[sort.col], undefined, { numeric: true })
        return (by || a.id - b.id) * sign
      })
      .map((e) => e.id)
  }, [known, search, fabric, from, to, sort])
  const byId = new Map(data.entries.map((e) => [e.id, e]))
  const rows = order.map((id) => byId.get(id)).filter((e): e is Entry => !!e)

  const save = async (id: number, patch: object) => {
    const next = await api<Entry>('PATCH', `/entries/${id}`, patch)
    setData((d) => ({ ...d, entries: d.entries.map((e) => (e.id === id ? next : e)) }))
  }
  const remove = async (e: Entry) => {
    try {
      const { logId } = await api('DELETE', `/entries/${e.id}`)
      setData((d) => ({ ...d, entries: d.entries.filter((x) => x.id !== e.id) }))
      toast({
        text: t('entryDeleted'),
        action: { label: t('undo'), run: () => void api('POST', `/history/${logId}/restore`).then(reload).catch(fail) },
      })
    } catch (err) {
      fail(err)
    }
  }
  const clear = () => { setSearch(''); setFabric(''); setFrom(''); setTo('') }
  const HEAD = { date: 'date', of: 'of', fabric: 'fabric', qty: 'qtyNok' } as const

  return (
    <>
      <PageHeader
        title={t('data')} note={t('editHint')} noteOnPhone={false}
        onClear={!!filtered && clear}
        filters={
          <Filters role="search">
            <FormField label={t('search')} className="col-span-full md:w-60!"><SearchInput value={search} onChange={setSearch} /></FormField>
            <FormField label={t('fabric')} className="col-span-full md:w-36!">
              <Choose value={fabric} onChange={setFabric} options={[{ value: '', label: t('all') }, ...data.fabrics.map((f) => ({ value: f.reference, label: f.reference }))]} />
            </FormField>
            <FormField label={t('from')}><DateInput optional value={from} onCommit={setFrom} /></FormField>
            <FormField label={t('to')}><DateInput optional value={to} onCommit={setTo} /></FormField>
          </Filters>
        }
      />
      <Card className="gap-0 py-0">
        <CardContent className="px-2 md:px-4">
          <Table className={GRID}>
            <TableHeader>
              <TableRow>
                {COLS.map((c) => (
                  <TableHead key={c} scope="col" className={c === 'qty' ? NUM : undefined} aria-sort={sort.col === c ? (sort.asc ? 'ascending' : 'descending') : undefined}>
                    <Button variant="ghost" size="sm" className={c === 'qty' ? undefined : '-ml-0.5'} onClick={() => setSort({ col: c, asc: sort.col === c ? !sort.asc : c !== 'date' && c !== 'qty' })}>
                      {t(HEAD[c])}{sort.col === c && (sort.asc ? <ArrowUpIcon /> : <ArrowDownIcon />)}
                    </Button>
                  </TableHead>
                ))}
                <TableHead><span className="sr-only">{t('action')}</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <NewRow
                onAdded={(e) => {
                  setData((d) => ({ ...d, entries: [e, ...d.entries] }))
                  const q = search.trim().toLowerCase()
                  const hidden = (q && !e.of.toLowerCase().includes(q) && !e.fabric.toLowerCase().includes(q)) || (fabric && e.fabric !== fabric) || (from && e.date < from) || (to && e.date > to)
                  toast(hidden ? { text: t('addedHidden'), action: { label: t('clearFilters'), run: clear } } : { text: t('entryAdded') })
                }}
              />
              {rows.slice(0, limit).map((e) => (
                <TableRow key={e.id} className={ROW}>
                  <Cell col="date" entry={e} save={save} />
                  <Cell col="of" entry={e} save={save} />
                  <Cell col="fabric" entry={e} save={save} />
                  <Cell col="qty" entry={e} save={save} />
                  <TableCell className="p-1 text-right max-md:col-start-3 max-md:row-span-2 max-md:row-start-1 max-md:self-center max-md:before:hidden!"><IconButton icon={Trash2Icon} label={t('deleteRow', { x: e.of })} onClick={() => remove(e)} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
        {!rows.length && <Nothing text={t(filtered ? 'noMatch' : 'noEntries')}>{filtered && <Button variant="outline" onClick={clear}>{t('clearFilters')}</Button>}</Nothing>}
        <CardFooter className="justify-between gap-3 border-t py-3! md:px-6">
          <span role="status" className="font-medium tabular-nums">{t('rowsShown', { n: rows.length, x: fmt.num(sum(rows)) })}</span>
          {rows.length > limit && <Button variant="outline" onClick={() => setLimit(limit + PAGE)}>{t('showMore')}</Button>}
        </CardFooter>
      </Card>
    </>
  )
}

/** One editable cell. Saves when leaving it; on refusal, the previous value comes back. */
function Cell({ col, entry, save }: { col: Col; entry: Entry; save: (id: number, patch: object) => Promise<void> }) {
  const { t, lang, data, fail, toast } = useApp()
  // The same text is shown at rest and while editing, so focusing a cell never changes it.
  const saved = col === 'qty' ? (lang === 'en' ? String(entry.qty) : String(entry.qty).replace('.', ',')) : col === 'fabric' ? String(entry.fabricId) : entry[col]
  const [draft, setDraft] = useState(saved)
  const [refused, setRefused] = useState(0)
  const cancelled = useRef(false)
  const entering = useRef(false)
  useEffect(() => setDraft(saved), [saved])

  const label = `${t(({ date: 'date', of: 'of', fabric: 'fabric', qty: 'qtyNok' } as const)[col])}, OF ${entry.of}`

  const commit = async (value: string) => {
    if (cancelled.current) { cancelled.current = false; return setDraft(saved) }
    if (value.trim() === saved) return setDraft(saved)
    let patch: object
    if (col === 'date') patch = { date: value }
    else if (col === 'qty') {
      const qty = parseQty(value, lang)
      if (qty === null) { setDraft(saved); return toast({ text: t('f_qty'), bad: true }) }
      if (qty === entry.qty) return setDraft(saved)
      patch = { qty }
    } else if (col === 'of') {
      if (!value.trim()) { setDraft(saved); return toast({ text: `OF: ${t('f_required')}`, bad: true }) }
      patch = { of: value.trim() }
    } else patch = { fabricId: Number(value) }
    try {
      await save(entry.id, patch)
    } catch (e) {
      setDraft(saved)
      setRefused((n) => n + 1) // puts the old date back
      fail(e)
    }
  }

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const el = e.currentTarget
    if (e.key === 'Escape') {
      cancelled.current = col !== 'date' && col !== 'fabric'
      el.blur()
    } else if (e.key === 'Enter' || (col !== 'fabric' && col !== 'date' && (e.key === 'ArrowDown' || e.key === 'ArrowUp'))) {
      e.preventDefault()
      const up = e.key === 'ArrowUp' || (e.key === 'Enter' && e.shiftKey)
      const row = el.closest('tr')!
      const next = (up ? row.previousElementSibling : row.nextElementSibling)?.querySelector<HTMLElement>(`[data-col="${col}"]`)
      if (next) next.focus()
      else el.blur()
    }
  }

  const common = { 'data-col': col, 'aria-label': label, onKeyDown }
  return (
    <TableCell data-label={label.split(',')[0]} className="p-1">
      {col === 'fabric' ? (
        <NativeSelect {...common} className="w-full [&>select]:border-transparent [&>select]:bg-transparent [&>select]:shadow-none [&>select]:hover:border-input" value={draft} onChange={(e) => { setDraft(e.target.value); void commit(e.target.value) }}>
          {data.fabrics.filter((f) => f.active || f.id === entry.fabricId).map((f) => <NativeSelectOption key={f.id} value={f.id}>{f.reference}</NativeSelectOption>)}
        </NativeSelect>
      ) : col === 'date' ? (
        <DateInput key={refused} {...common} className={QUIET} value={entry.date} onCommit={commit} />
      ) : (
        <Input
          {...common}
          className={cn(QUIET, col === 'qty' && 'tabular-nums md:text-right')}
          inputMode={col === 'qty' ? 'decimal' : undefined}
          maxLength={40}
          value={draft}
          onFocus={(e) => { entering.current = true; e.target.select() }}
          onClick={(e) => { if (entering.current) e.currentTarget.select(); entering.current = false }} // first click selects all, the next one places the cursor
          onChange={(e) => { entering.current = false; setDraft(e.target.value) }}
          onBlur={(e) => void commit(e.target.value)}
        />
      )}
    </TableCell>
  )
}

const NEW = 'px-1 py-2 align-top'

function NewRow({ onAdded }: { onAdded: (e: Entry) => void }) {
  const { t, lang, data, project } = useApp()
  const [date, setDate] = useState(today())
  const [of, setOf] = useState('')
  const [fabricId, setFabricId] = useState('')
  const [qty, setQty] = useState('')
  const [bad, setBad] = useState<Partial<Record<Col, string>>>({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const ofRef = useRef<HTMLInputElement>(null)

  const submit = async () => {
    if (busy) return
    const n = parseQty(qty, lang)
    const errors: typeof bad = {}
    if (!of.trim()) errors.of = t('f_required')
    if (!fabricId) errors.fabric = t('f_required')
    if (n === null) errors.qty = t(qty.trim() ? 'f_qty' : 'f_required')
    setBad(errors)
    setError('')
    if (Object.keys(errors).length) return
    setBusy(true)
    try {
      onAdded(await api<Entry>('POST', `/projects/${project.id}/entries`, { date, of: of.trim(), fabricId: Number(fabricId), qty: n }))
      setOf('')
      setFabricId('')
      setQty('')
      ofRef.current?.focus() // ready for the next line, same date
    } catch (e) {
      setError(errorText(t, codeOf(e)))
    } finally {
      setBusy(false)
    }
  }
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter') { e.preventDefault(); void submit() }
  }
  const props = (col: Col) => ({ 'aria-invalid': !!bad[col], 'aria-label': `${t('newRow')}, ${t(col === 'qty' ? 'qtyNok' : col)}`, onKeyDown })
  const note = (col: Col) => bad[col] && <FieldError role={undefined} className="pt-1 pl-1">{bad[col]}</FieldError>

  return (
    <TableRow className="bg-accent align-top hover:bg-accent max-md:grid max-md:grid-cols-2 max-md:rounded-md max-md:p-2">
      <TableCell className={NEW} data-label={t('date')}><DateInput {...props('date')} value={date} onCommit={setDate} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); ofRef.current?.focus() } }} /></TableCell>
      <TableCell className={NEW} data-label={t('of')}><Input ref={ofRef} value={of} maxLength={40} placeholder={t('of')} onChange={(e) => setOf(e.target.value)} {...props('of')} />{note('of')}</TableCell>
      <TableCell className={NEW} data-label={t('fabric')}>
        <NativeSelect className="w-full" value={fabricId} onChange={(e) => setFabricId(e.target.value)} {...props('fabric')}>
          <NativeSelectOption value="">{t('chooseFabric')}</NativeSelectOption>
          {data.fabrics.filter((f) => f.active).map((f) => <NativeSelectOption key={f.id} value={f.id}>{f.reference}</NativeSelectOption>)}
        </NativeSelect>
        {note('fabric')}
      </TableCell>
      <TableCell className={NEW} data-label={t('qtyNok')}><Input className="tabular-nums md:text-right" inputMode="decimal" value={qty} placeholder="0" onChange={(e) => setQty(e.target.value)} {...props('qty')} />{note('qty')}</TableCell>
      <TableCell className={cn(NEW, 'text-right max-md:col-span-full max-md:pt-2! max-md:before:hidden!')}>
        <Button className="max-md:w-full" onClick={submit} disabled={busy}><PlusIcon />{t('add')}</Button>
        {error && <FieldError className="pt-1 whitespace-normal">{error}</FieldError>}
      </TableCell>
    </TableRow>
  )
}
