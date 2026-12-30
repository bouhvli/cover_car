import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useApp } from '../app'
import type { Block, ReportSummary, Template } from '../lib/types'
import { api, codeOf } from '../lib/api'
import { errorText } from '../lib/i18n'
import { periodRange } from '../lib/dates'
import { DateRange } from '../components/period'
import { Dialog, Field, Icon, IconButton } from '../components/ui'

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
      <div className="head">
        <h1>{t('reports')}</h1>
        <button className="btn primary" onClick={() => setCreating(true)}><Icon name="plus" />{t('newReport')}</button>
      </div>
      {error && <p className="error" role="alert">{errorText(t, error)}</p>}
      <section className="panel">
        {!reports ? !error && <p className="empty" role="status">{t('loading')}</p> : !reports.length ? <p className="empty">{t('noReports')}</p> : (
          <table className="list cards">
            <thead>
              <tr><th scope="col">{t('title')}</th><th scope="col">{t('period')}</th><th scope="col">{t('by')}</th><th scope="col">{t('updated')}</th><th><span className="sr">{t('action')}</span></th></tr>
            </thead>
            <tbody>
              {reports.map((r) => (
                <tr key={r.id}>
                  <td><Link to={`/reports/${r.id}`}>{r.title}</Link> {!r.shared && <span className="tag">{t('private')}</span>}</td>
                  <td>{fmt.date(r.from)} - {fmt.date(r.to)}</td>
                  <td>{r.ownerName}</td>
                  <td>{fmt.dateTime(r.updatedAt)}</td>
                  <td className="num"><IconButton icon="trash" label={`${t('delete')} ${r.title}`} onClick={() => setDeleting(r)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="panel">
        <div className="panel-head"><h2>{t('templates')}</h2></div>
        {!templates.length ? <p className="muted">{t('noTemplates')}</p> : (
          <table className="cards">
            <thead><tr><th scope="col">{t('name')}</th><th scope="col">{t('by')}</th><th scope="col">{t('shared')}</th><th><span className="sr">{t('action')}</span></th></tr></thead>
            <tbody>
              {templates.map((x) => (
                <tr key={x.id}>
                  <td><strong>{x.name}</strong></td>
                  <td>{x.ownerName}</td>
                  <td>
                    <label className="check">
                      <input
                        type="checkbox" checked={x.shared} disabled={x.ownerId !== user.id} aria-label={`${t('shared')}, ${x.name}`}
                        onChange={(e) => api('PATCH', `/templates/${x.id}`, { shared: e.target.checked }).then(load).catch(fail)}
                      />
                      <span aria-hidden="true">{t(x.shared ? 'shared' : 'private')}</span>
                    </label>
                  </td>
                  <td className="num"><IconButton icon="trash" label={`${t('delete')} ${x.name}`} onClick={() => api('DELETE', `/templates/${x.id}`).then(load).catch(fail)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {creating && <NewReport templates={templates} onClose={() => setCreating(false)} />}
      {deleting && (
        <Dialog title={t('deleteReport', { x: deleting.title })} submit={t('delete')} danger onClose={() => setDeleting(undefined)} onSubmit={() => api('DELETE', `/reports/${deleting.id}`).then(load)}>
          <p>{t('deleteReportHelp')}</p>
        </Dialog>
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
    <Dialog
      title={t('newReport')} submit={t('create')} onClose={onClose}
      onSubmit={async () => {
        const blocks = template === 'standard' ? standard() : (templates.find((x) => String(x.id) === template)?.blocks ?? [])
        const { id } = await api('POST', `/projects/${project.id}/reports`, { title: title.trim(), ...range, blocks, frozen, shared })
        navigate(`/reports/${id}`)
      }}
    >
      <Field label={t('title')}><input required autoFocus maxLength={200} pattern=".*\S.*" value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
      <div className="pair"><DateRange {...range} onChange={setRange} /></div>
      <Field label={t('template')}>
        <select value={template} onChange={(e) => setTemplate(e.target.value)}>
          <option value="standard">{t('tplStandard')}</option>
          <option value="blank">{t('tplBlank')}</option>
          {templates.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
      </Field>
      <div>
        <label className="check"><input type="checkbox" checked={frozen} onChange={(e) => setFrozen(e.target.checked)} />{t('freeze')}</label>
        <p className="muted small">{t('freezeHelp')}</p>
      </div>
      <label className="check"><input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} />{t('shareWith')}</label>
    </Dialog>
  )
}
