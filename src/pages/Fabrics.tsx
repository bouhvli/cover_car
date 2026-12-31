import { useId, useMemo, useRef, useState } from 'react'
import { PlusIcon, Trash2Icon } from 'lucide-react'
import { useApp } from '../app'
import type { Fabric } from '../lib/types'
import { api, codeOf } from '../lib/api'
import { errorText } from '../lib/i18n'
import { rankBy } from '../lib/stats'
import { Choose, Filters, FormField, IconButton, Nothing, PageHeader, SearchInput, Segmented } from '../components/common'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardFooter, CardHeader } from '@/components/ui/card'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { Switch } from '@/components/ui/switch'

type Status = 'all' | 'on' | 'off'
type Sort = 'scrap' | 'last' | 'reference'

/** One card per fabric. Its bar shows its scrap compared with the most scrapped one. */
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
      <PageHeader
        title={t('fabrics')} note={t('fabricsIntro')}
        onClear={filtered && (() => { setAdded([]); setSearch(''); setStatus('all') })}
        filters={
          <Filters role="search">
            <FormField label={t('searchFabric')} className="col-span-full md:w-60!"><SearchInput value={search} onChange={filter(setSearch)} /></FormField>
            <Segmented
              label={t('fabricStatus')} value={status} onChange={filter(setStatus)} className="col-span-full max-md:w-full"
              options={[
                { value: 'all', label: `${t('fabricsAll')} ${data.fabrics.length}` },
                { value: 'on', label: `${t('fabricsOn')} ${active}` },
                { value: 'off', label: `${t('fabricsOff')} ${data.fabrics.length - active}` },
              ]}
            />
            <FormField label={t('sortBy')} className="col-span-full md:w-52!">
              <Choose<Sort> value={sort} onChange={filter(setSort)} options={[{ value: 'scrap', label: t('sortScrap') }, { value: 'last', label: t('sortLast') }, { value: 'reference', label: t('reference') }]} />
            </FormField>
          </Filters>
        }
      />
      <p role="status" className="text-sm font-medium">{t('fabricsFound', { n: shown.length, m: shown.filter((f) => ranked.has(f.reference)).length })}</p>

      <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,15rem),1fr))] gap-4">
        <li><NewFabric onAdded={(f) => { setData((d) => ({ ...d, fabrics: [...d.fabrics, f] })); setAdded((a) => [...a, f.id]) }} /></li>
        {shown.map((f) => {
          const r = ranked.get(f.reference)
          return (
            <li key={f.id}>
              <Card size="sm" className={cn('h-full', !f.active && 'bg-muted/50')}>
                <CardHeader>
                  <RefInput fabric={f} save={(reference) => update(f, { reference })} />
                  {!last.has(f.id) && <CardAction><IconButton icon={Trash2Icon} label={`${t('delete')} ${f.reference}`} onClick={() => remove(f)} /></CardAction>}
                </CardHeader>
                <CardContent className={cn('gap-2', !f.active && 'text-muted-foreground')}>
                  <p className="flex flex-wrap items-baseline justify-between gap-x-2"><b className="font-medium tabular-nums">{fmt.num(r?.qty ?? 0)} m</b>{r && <span className="text-muted-foreground tabular-nums">{t('shareOfNok', { p: fmt.pct(r.share) })}</span>}</p>
                  <Progress
                    aria-hidden="true" value={r ? Math.max(3, (r.qty / most) * 100) : 0}
                    className={cn(r?.rank === 1 ? '*:data-[slot=progress-indicator]:bg-chart-2' : '*:data-[slot=progress-indicator]:bg-chart-1', !f.active && 'opacity-50')}
                  />
                  <p className="text-xs text-muted-foreground">{r ? t('fabricUse', { n: r.entries, d: fmt.date(last.get(f.id)!) }) : t('noScrapYet')}</p>
                </CardContent>
                <CardFooter className="mt-auto"><ActiveSwitch fabric={f} onChange={(on) => update(f, { active: on }).catch(fail)} /></CardFooter>
              </Card>
            </li>
          )
        })}
      </ul>
      {!shown.length && <Nothing text={t(data.fabrics.length ? 'noFabricMatch' : 'noFabrics')} />}
    </>
  )
}

function ActiveSwitch({ fabric, onChange }: { fabric: Fabric; onChange: (on: boolean) => void }) {
  const { t } = useApp()
  const id = useId()
  return (
    <Field orientation="horizontal" className="gap-2">
      <Switch id={id} checked={fabric.active} onCheckedChange={onChange} aria-label={`${t('fabricOn')}, ${fabric.reference}`} />
      <FieldLabel htmlFor={id} className="font-normal">{t(fabric.active ? 'fabricOn' : 'fabricOff')}</FieldLabel>
    </Field>
  )
}

function NewFabric({ onAdded }: { onAdded: (f: Fabric) => void }) {
  const { t, project } = useApp()
  const [ref, setRef] = useState('')
  const [error, setError] = useState('')
  const input = useRef<HTMLInputElement>(null)
  return (
    <Card size="sm" className="h-full border border-dashed border-input bg-accent ring-0">
      <form
        className="flex h-full flex-col gap-3 px-(--card-spacing)"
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
        <FormField label={t('newFabric')} error={error}>
          <Input ref={input} value={ref} maxLength={60} autoComplete="off" onChange={(e) => { setRef(e.target.value); setError('') }} />
        </FormField>
        <Button type="submit" className="mt-auto"><PlusIcon />{t('add')}</Button>
      </form>
    </Card>
  )
}

function RefInput({ fabric, save }: { fabric: Fabric; save: (r: string) => Promise<void> }) {
  const { t, fail } = useApp()
  const [draft, setDraft] = useState(fabric.reference)
  const cancelled = useRef(false)
  const reset = () => setDraft(fabric.reference)
  return (
    <Input
        value={draft} maxLength={60} title={fabric.reference} aria-label={`${t('rename')} ${fabric.reference}`}
        className="-ml-2.5 border-transparent bg-transparent font-medium text-ellipsis shadow-none hover:border-input md:text-base"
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
  )
}
