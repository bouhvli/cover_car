import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useApp } from '../app'
import type { Entry } from '../lib/types'
import { api, codeOf } from '../lib/api'
import { errorText } from '../lib/i18n'
import { today } from '../lib/dates'
import { parseQty } from '../lib/quantity'
import { sum } from '../lib/stats'
import { DateInput, Field, Icon, IconButton } from '../components/ui'

type Col = 'date' | 'of' | 'fabric' | 'qty'
const COLS: Col[] = ['date', 'of', 'fabric', 'qty']
const PAGE = 100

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
      <div className="head"><h1>{t('data')}</h1></div>
      <p className="muted keys">{t('editHint')}</p>
      <div className="filterbar" role="search">
        <Field label={t('search')} className={'search wide' + (search.trim() ? ' on' : '')}><Icon name="search" /><input type="search" value={search} onChange={(e) => setSearch(e.target.value)} /></Field>
        <Field label={t('fabric')} className={'wide' + (fabric ? ' on' : '')}>
          <select value={fabric} onChange={(e) => setFabric(e.target.value)}>
            <option value="">{t('all')}</option>
            {data.fabrics.map((f) => <option key={f.id}>{f.reference}</option>)}
          </select>
        </Field>
        <Field label={t('from')} className={from && 'on'}><DateInput optional value={from} onCommit={setFrom} /></Field>
        <Field label={t('to')} className={to && 'on'}><DateInput optional value={to} onCommit={setTo} /></Field>
      </div>
      <div className="found">
        <span role="status">{t('rowsShown', { n: rows.length, x: fmt.num(sum(rows)) })}</span>
        {filtered && <button className="link" onClick={clear}>{t('clearFilters')}</button>}
      </div>

      <section className="panel grid-panel">
        <div className="scroll">
          <table className="grid">
            <thead>
              <tr>
                {COLS.map((c) => (
                  <th key={c} scope="col" className={c === 'qty' ? 'num' : undefined} aria-sort={sort.col === c ? (sort.asc ? 'ascending' : 'descending') : undefined}>
                    <button onClick={() => setSort({ col: c, asc: sort.col === c ? !sort.asc : c !== 'date' && c !== 'qty' })}>
                      {t(HEAD[c])}<span aria-hidden="true">{sort.col === c ? (sort.asc ? '↑' : '↓') : ''}</span>
                    </button>
                  </th>
                ))}
                <th><span className="sr">{t('action')}</span></th>
              </tr>
            </thead>
            <tbody>
              <NewRow
                onAdded={(e) => {
                  setData((d) => ({ ...d, entries: [e, ...d.entries] }))
                  const q = search.trim().toLowerCase()
                  const hidden = (q && !e.of.toLowerCase().includes(q) && !e.fabric.toLowerCase().includes(q)) || (fabric && e.fabric !== fabric) || (from && e.date < from) || (to && e.date > to)
                  toast(hidden ? { text: t('addedHidden'), action: { label: t('clearFilters'), run: clear } } : { text: t('entryAdded') })
                }}
              />
              {rows.slice(0, limit).map((e) => (
                <tr key={e.id}>
                  <Cell col="date" entry={e} save={save} />
                  <Cell col="of" entry={e} save={save} />
                  <Cell col="fabric" entry={e} save={save} />
                  <Cell col="qty" entry={e} save={save} />
                  <td className="act"><IconButton icon="trash" label={t('deleteRow', { x: e.of })} onClick={() => remove(e)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!rows.length && (
          <div className="empty">
            <p>{t(filtered ? 'noMatch' : 'noEntries')}</p>
            {filtered && <button className="btn" onClick={clear}>{t('clearFilters')}</button>}
          </div>
        )}
        {rows.length > 0 && (
          <div className="gridfoot">
            <strong>{t('rowsShown', { n: rows.length, x: fmt.num(sum(rows)) })}</strong>
            {rows.length > limit && <button className="btn" onClick={() => setLimit(limit + PAGE)}>{t('showMore')}</button>}
          </div>
        )}
      </section>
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
    <td data-label={label.split(',')[0]}>
      {col === 'fabric' ? (
        <select {...common} value={draft} onChange={(e) => { setDraft(e.target.value); void commit(e.target.value) }}>
          {data.fabrics.filter((f) => f.active || f.id === entry.fabricId).map((f) => <option key={f.id} value={f.id}>{f.reference}</option>)}
        </select>
      ) : col === 'date' ? (
        <DateInput key={refused} {...common} value={entry.date} onCommit={commit} />
      ) : (
        <input
          {...common}
          className={col === 'qty' ? 'qty' : undefined}
          inputMode={col === 'qty' ? 'decimal' : undefined}
          maxLength={40}
          value={draft}
          onFocus={(e) => { entering.current = true; e.target.select() }}
          onClick={(e) => { if (entering.current) e.currentTarget.select(); entering.current = false }} // first click selects all, the next one places the cursor
          onChange={(e) => { entering.current = false; setDraft(e.target.value) }}
          onBlur={(e) => void commit(e.target.value)}
        />
      )}
    </td>
  )
}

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
  const note = (col: Col) => bad[col] && <span className="error">{bad[col]}</span>

  return (
    <tr className="new">
      <td data-label={t('date')}><DateInput {...props('date')} value={date} onCommit={setDate} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); ofRef.current?.focus() } }} /></td>
      <td data-label={t('of')}><input ref={ofRef} value={of} maxLength={40} placeholder={t('of')} onChange={(e) => setOf(e.target.value)} {...props('of')} />{note('of')}</td>
      <td data-label={t('fabric')}>
        <select value={fabricId} onChange={(e) => setFabricId(e.target.value)} {...props('fabric')}>
          <option value="">{t('chooseFabric')}</option>
          {data.fabrics.filter((f) => f.active).map((f) => <option key={f.id} value={f.id}>{f.reference}</option>)}
        </select>
        {note('fabric')}
      </td>
      <td data-label={t('qtyNok')}><input className="qty" inputMode="decimal" value={qty} placeholder="0" onChange={(e) => setQty(e.target.value)} {...props('qty')} />{note('qty')}</td>
      <td className="act">
        <button className="btn primary" onClick={submit} disabled={busy}><Icon name="plus" />{t('add')}</button>
        {error && <span className="error" role="alert">{error}</span>}
      </td>
    </tr>
  )
}
