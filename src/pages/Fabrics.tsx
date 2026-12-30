import { useMemo, useRef, useState } from 'react'
import { useApp } from '../app'
import type { Fabric } from '../lib/types'
import { api, codeOf } from '../lib/api'
import { errorText } from '../lib/i18n'
import { rankBy } from '../lib/stats'
import { Field, Icon, IconButton, PieceSwitch } from '../components/ui'

type Status = 'all' | 'on' | 'off'
type Sort = 'scrap' | 'last' | 'reference'

/** The fabrics as a book of samples. The cloth of each one is filled in proportion to its scrap. */
export function Fabrics() {
  const { t, fmt, data, setData, reload, toast, fail } = useApp()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<Status>('all')
  const [sort, setSort] = useState<Sort>('scrap')
  const [added, setAdded] = useState<number[]>([])

  const ranked = new Map(rankBy(data.entries, 'fabric').map((r) => [r.key, r]))
  const most = Math.max(0, ...[...ranked.values()].map((r) => r.qty))
  const last = new Map<number, string>()
  for (const e of data.entries) if (e.date > (last.get(e.fabricId) ?? '')) last.set(e.fabricId, e.date)

  // Only recomputed when fabrics are added or removed, or when the filters change: a card never jumps or vanishes while being edited.
  const latest = useRef(data.fabrics)
  latest.current = data.fabrics
  const known = data.fabrics.map((f) => f.id).join()
  const order = useMemo(() => {
    const q = search.trim().toLowerCase()
    const qty = (f: Fabric) => ranked.get(f.reference)?.qty ?? 0
    return latest.current
      .filter((f) => added.includes(f.id) || ((!q || f.reference.toLowerCase().includes(q)) && (status === 'all' || f.active === (status === 'on'))))
      .sort((a, b) =>
        added.indexOf(b.id) - added.indexOf(a.id) || // the ones just added come first
        (sort === 'scrap' ? qty(b) - qty(a) : sort === 'last' ? (last.get(b.id) ?? '').localeCompare(last.get(a.id) ?? '') : 0) ||
        a.reference.localeCompare(b.reference, undefined, { numeric: true }))
      .map((f) => f.id)
  }, [known, search, status, sort, added])
  const byId = new Map(data.fabrics.map((f) => [f.id, f]))
  const shown = order.map((id) => byId.get(id)).filter((f): f is Fabric => !!f)

  const update = async (f: Fabric, patch: Partial<Fabric>) => {
    const next = await api<Fabric>('PATCH', `/fabrics/${f.id}`, patch)
    setData((d) => ({
      fabrics: d.fabrics.map((x) => (x.id === f.id ? next : x)),
      entries: d.entries.map((e) => (e.fabricId === f.id ? { ...e, fabric: next.reference } : e)),
    }))
  }
  const remove = async (f: Fabric) => {
    try {
      const { logId } = await api('DELETE', `/fabrics/${f.id}`)
      setData((d) => ({ ...d, fabrics: d.fabrics.filter((x) => x.id !== f.id) }))
      toast({
        text: t('fabricDeleted', { x: f.reference }),
        action: { label: t('undo'), run: () => void api('POST', `/history/${logId}/restore`).then(reload).catch(fail) },
      })
    } catch (e) {
      fail(e)
    }
  }

  const active = data.fabrics.filter((f) => f.active).length
  // Fabrics added during this visit stay in view until a filter is touched.
  const filter = <V,>(set: (v: V) => void) => (v: V) => { setAdded([]); set(v) }
  const filtered = !!search.trim() || status !== 'all'

  return (
    <>
      <div className="head"><h1>{t('fabrics')}</h1></div>
      <p className="muted">{t('fabricsIntro')}</p>
      <div className="filterbar" role="search">
        <Field label={t('searchFabric')} className={'search wide' + (search.trim() ? ' on' : '')}>
          <Icon name="search" /><input type="search" value={search} onChange={(e) => filter(setSearch)(e.target.value)} />
        </Field>
        <PieceSwitch
          label={t('fabricStatus')} height={50} pad={0.75} value={status} onChange={filter(setStatus)}
          options={[
            { value: 'all', text: `${t('fabricsAll')} ${data.fabrics.length}`, width: 90 },
            { value: 'on', text: `${t('fabricsOn')} ${active}`, width: 104 },
            { value: 'off', text: `${t('fabricsOff')} ${data.fabrics.length - active}`, width: 112 },
          ]}
        />
        <Field label={t('sortBy')} className="wide">
          <select value={sort} onChange={(e) => filter(setSort)(e.target.value as Sort)}>
            <option value="scrap">{t('sortScrap')}</option>
            <option value="last">{t('sortLast')}</option>
            <option value="reference">{t('reference')}</option>
          </select>
        </Field>
      </div>
      <div className="found">
        <span role="status">{t('fabricsFound', { n: shown.length, m: shown.filter((f) => ranked.has(f.reference)).length })}</span>
        {filtered && <button className="link" onClick={() => { setAdded([]); setSearch(''); setStatus('all') }}>{t('clearFilters')}</button>}
      </div>

      <ul className="swatches">
        <li className="new"><NewFabric onAdded={(f) => { setData((d) => ({ ...d, fabrics: [...d.fabrics, f] })); setAdded((a) => [...a, f.id]) }} /></li>
        {shown.map((f) => {
          const r = ranked.get(f.reference)
          return (
            <li key={f.id} className={f.active ? undefined : 'off'}>
              <div className={'cloth' + (r?.rank === 1 ? ' top' : '')} aria-hidden="true"><i style={{ width: r ? `${Math.max(3, (r.qty / most) * 100)}%` : 0 }} /></div>
              {!last.has(f.id) && <IconButton icon="trash" label={`${t('delete')} ${f.reference}`} onClick={() => remove(f)} />}
              <RefInput fabric={f} save={(reference) => update(f, { reference })} />
              <p className="metres"><b>{fmt.num(r?.qty ?? 0)} m</b>{r && <span>{t('shareOfNok', { p: fmt.pct(r.share) })}</span>}</p>
              <p className="muted small use">{r ? t('fabricUse', { n: r.entries, d: fmt.date(last.get(f.id)!) }) : t('noScrapYet')}</p>
              <PieceSwitch
                label={`${t('fabricStatus')} ${f.reference}`} height={40} value={f.active ? 1 : 0} onChange={(v) => update(f, { active: !!v }).catch(fail)}
                options={[{ value: 1, text: t('fabricOn'), width: 68 }, { value: 0, text: t('fabricOff'), width: 78 }]}
              />
            </li>
          )
        })}
      </ul>
      {!shown.length && <p className="empty">{t(data.fabrics.length ? 'noFabricMatch' : 'noFabrics')}</p>}
    </>
  )
}

/** The sample still to be cut: dashed, like the new project in the project menu. */
function NewFabric({ onAdded }: { onAdded: (f: Fabric) => void }) {
  const { t, project } = useApp()
  const [ref, setRef] = useState('')
  const [error, setError] = useState('')
  const input = useRef<HTMLInputElement>(null)
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        input.current?.focus() // ready for the next one, or to correct this one
        if (!ref.trim()) return setError(t('f_required'))
        setError('')
        try {
          onAdded(await api<Fabric>('POST', `/projects/${project.id}/fabrics`, { reference: ref.trim() }))
          setRef('')
        } catch (err) {
          setError(errorText(t, codeOf(err)))
        }
      }}
    >
      <label className="field">
        <span>{t('newFabric')}</span>
        <input ref={input} value={ref} maxLength={60} autoComplete="off" aria-invalid={!!error} onChange={(e) => { setRef(e.target.value); setError('') }} />
      </label>
      {error && <span className="error" role="alert">{error}</span>}
      <button className="btn primary"><Icon name="plus" />{t('add')}</button>
    </form>
  )
}

function RefInput({ fabric, save }: { fabric: Fabric; save: (r: string) => Promise<void> }) {
  const { t, fail } = useApp()
  const [draft, setDraft] = useState(fabric.reference)
  const cancelled = useRef(false)
  const reset = () => setDraft(fabric.reference)
  return (
    <span className="ref">
      <input
        value={draft} maxLength={60} title={fabric.reference} aria-label={`${t('rename')} ${fabric.reference}`}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') cancelled.current = true
          if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur()
        }}
        onBlur={() => {
          const v = draft.trim()
          if (cancelled.current || !v || v === fabric.reference) { cancelled.current = false; return reset() }
          save(v).catch((e) => { reset(); fail(e) })
        }}
      />
      <Icon name="edit" />
    </span>
  )
}
