import { useCallback, useEffect, useState } from 'react'
import { PlusIcon, Trash2Icon } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useApp } from '../app'
import type { Block, ReportSummary, Template } from '../lib/types'
import { api, codeOf } from '../lib/api'
import { errorText } from '../lib/i18n'
import { periodRange } from '../lib/dates'
import { DateRange } from '../components/period'
import { Check, Choose, FormDialog, FormField, Heading, IconButton, Loading, Nothing, PageHeader, STACKED } from '../components/common'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { FieldError } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

export const newId = () => crypto.randomUUID().slice(0, 8)

const standard = (): Block[] => [
  { id: newId(), type: 'kpis' },
  { id: newId(), type: 'insights', limit: 5 },
  { id: newId(), type: 'chart', chart: 'share', title: '', fabrics: [], limit: 10 },
  { id: newId(), type: 'table', source: 'ranking', title: '', columns: [], fabrics: [], limit: 0 },
  { id: newId(), type: 'chart', chart: 'trend', title: '', fabrics: [], limit: 0 },
  { id: newId(), type: 'chart', chart: 'of', title: '', fabrics: [], limit: 10 },
  { id: newId(), type: 'text', text: '' },
]

export function Reports() {
  const { t, fmt, user, project, fail } = useApp()
  const [reports, setReports] = useState<ReportSummary[]>()
  const [templates, setTemplates] = useState<Template[]>([])
  const [error, setError] = useState('')
  const [creating, setCreating] = useState(false)
  const [deleting, setDeleting] = useState<ReportSummary>()

  const load = useCallback(async () => {
    try {
      const [r, tpl] = await Promise.all([api<ReportSummary[]>('GET', `/projects/${project.id}/reports`), api<Template[]>('GET', '/templates')])
      setReports(r)
      setTemplates(tpl)
    } catch (e) {
      setError(codeOf(e))
    }
  }, [project.id])
  useEffect(() => void load(), [load])

  return (
    <>
      <PageHeader title={t('reports')}><Button onClick={() => setCreating(true)}><PlusIcon />{t('newReport')}</Button></PageHeader>
      {error && <FieldError>{errorText(t, error)}</FieldError>}
      <Card>
        {!reports ? !error && <Loading text={t('loading')} /> : !reports.length ? <Nothing text={t('noReports')} /> : (
          <CardContent>
            <Table className={STACKED}>
              <TableHeader>
                <TableRow>{(['title', 'period', 'by', 'updated'] as const).map((k) => <TableHead key={k} scope="col">{t(k)}</TableHead>)}<TableHead><span className="sr-only">{t('action')}</span></TableHead></TableRow>
              </TableHeader>
              <TableBody>
                {reports.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="whitespace-normal"><Link className="font-medium underline-offset-4 hover:underline" to={`/reports/${r.id}`}>{r.title}</Link> {!r.shared && <Badge variant="outline">{t('private')}</Badge>}</TableCell>
                    <TableCell className="tabular-nums">{fmt.date(r.from)} - {fmt.date(r.to)}</TableCell>
                    <TableCell>{r.ownerName}</TableCell>
                    <TableCell className="tabular-nums">{fmt.dateTime(r.updatedAt)}</TableCell>
                    <TableCell className="md:text-right"><IconButton icon={Trash2Icon} label={`${t('delete')} ${r.title}`} className="max-md:-ml-2.5" onClick={() => setDeleting(r)} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        )}
      </Card>

      <Card>
        <CardHeader><Heading>{t('templates')}</Heading></CardHeader>
        <CardContent>
          {!templates.length ? <p className="text-muted-foreground">{t('noTemplates')}</p> : (
            <Table className={STACKED}>
              <TableHeader>
                <TableRow>{(['name', 'by', 'shared'] as const).map((k) => <TableHead key={k} scope="col">{t(k)}</TableHead>)}<TableHead><span className="sr-only">{t('action')}</span></TableHead></TableRow>
              </TableHeader>
              <TableBody>
                {templates.map((x) => (
                  <TableRow key={x.id}>
                    <TableCell className="font-medium whitespace-normal">{x.name}</TableCell>
                    <TableCell>{x.ownerName}</TableCell>
                    <TableCell>
                      <span className="flex items-center gap-2">
                        <Switch
                          checked={x.shared} disabled={x.ownerId !== user.id} aria-label={`${t('shared')}, ${x.name}`}
                          onCheckedChange={(shared) => void api('PATCH', `/templates/${x.id}`, { shared }).then(load).catch(fail)}
                        />
                        <span aria-hidden="true">{t(x.shared ? 'shared' : 'private')}</span>
                      </span>
                    </TableCell>
                    <TableCell className="md:text-right"><IconButton icon={Trash2Icon} label={`${t('delete')} ${x.name}`} className="max-md:-ml-2.5" onClick={() => void api('DELETE', `/templates/${x.id}`).then(load).catch(fail)} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {creating && <NewReport templates={templates} onClose={() => setCreating(false)} />}
      {deleting && (
        <FormDialog title={t('deleteReport', { x: deleting.title })} submit={t('delete')} danger onClose={() => setDeleting(undefined)} onSubmit={() => api('DELETE', `/reports/${deleting.id}`).then(load)}>
          <p>{t('deleteReportHelp')}</p>
        </FormDialog>
      )}
    </>
  )
}

function NewReport({ templates, onClose }: { templates: Template[]; onClose: () => void }) {
  const { t, project, period } = useApp()
  const navigate = useNavigate()
  const [title, setTitle] = useState('')
  const [range, setRange] = useState(periodRange(period))
  const [template, setTemplate] = useState('standard')
  const [frozen, setFrozen] = useState(true)
  const [shared, setShared] = useState(true)
  return (
    <FormDialog
      title={t('newReport')} submit={t('create')} onClose={onClose}
      onSubmit={async () => {
        const blocks = template === 'standard' ? standard() : (templates.find((x) => String(x.id) === template)?.blocks ?? [])
        const { id } = await api('POST', `/projects/${project.id}/reports`, { title: title.trim(), ...range, blocks, frozen, shared })
        navigate(`/reports/${id}`)
      }}
    >
      <FormField label={t('title')}><Input required autoFocus maxLength={200} pattern=".*\S.*" value={title} onChange={(e) => setTitle(e.target.value)} /></FormField>
      <div className="grid grid-cols-2 gap-3"><DateRange {...range} onChange={setRange} /></div>
      <FormField label={t('template')}>
        <Choose
          value={template} onChange={setTemplate}
          options={[{ value: 'standard', label: t('tplStandard') }, { value: 'blank', label: t('tplBlank') }, ...templates.map((x) => ({ value: String(x.id), label: x.name }))]}
        />
      </FormField>
      <Check label={t('freeze')} help={t('freezeHelp')} checked={frozen} onChange={setFrozen} />
      <Check label={t('shareWith')} checked={shared} onChange={setShared} />
    </FormDialog>
  )
}
