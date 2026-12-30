import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useApp } from '../app'
import type { Project, User } from '../lib/types'
import { api, codeOf } from '../lib/api'
import { errorText } from '../lib/i18n'
import { Dialog, Field, Icon, IconButton, LanguageSwitch } from '../components/ui'

export function Settings() {
  const { t } = useApp()
  return (
    <>
      <h1>{t('settings')}</h1>
      <div className="two">
        <Account />
        <Projects />
      </div>
      <Users />
    </>
  )
}

function Account() {
  const { t, user, setUser, toast, fail } = useApp()
  const [open, setOpen] = useState(false)
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  return (
    <section className="panel stack">
      <h2>{t('myAccount')}</h2>
      <p>{user.name}<br /><span className="muted">{user.email}</span></p>
      <div className="field">
        <span aria-hidden="true">{t('language')}</span>
        <LanguageSwitch lang={user.lang} label={t('language')} onChange={(lang) => api<User>('PATCH', '/auth/me', { lang }).then(setUser, fail)} />
      </div>
      <div><button className="btn" onClick={() => { setCurrent(''); setNext(''); setOpen(true) }}>{t('resetPassword')}</button></div>
      {open && (
        <Dialog
          title={t('resetPassword')} submit={t('save')} onClose={() => setOpen(false)}
          onSubmit={() => api('POST', '/auth/password', { current, next }).then(() => toast({ text: t('passwordChanged') }))}
        >
          <Field label={t('currentPassword')}><input type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} /></Field>
          <Field label={`${t('newPassword')} (${t('min8')})`}><input type="password" autoComplete="new-password" required minLength={8} maxLength={72} value={next} onChange={(e) => setNext(e.target.value)} /></Field>
        </Dialog>
      )}
    </section>
  )
}

export function NewProject() {
  const { t, projects, reloadProjects } = useApp()
  const [name, setName] = useState('')
  const [copy, setCopy] = useState('')
  const [error, setError] = useState('')
  // Coming from "New project" in the project menu: go straight to the field.
  const input = useRef<HTMLInputElement>(null)
  const { state, pathname } = useLocation()
  const navigate = useNavigate()
  useEffect(() => {
    if (!state?.newProject) return
    const frame = requestAnimationFrame(() => {
      input.current?.focus()
      navigate(pathname, { replace: true })
    })
    return () => cancelAnimationFrame(frame)
  }, [state, pathname, navigate])
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault()
        setError('')
        try {
          const p = await api<Project>('POST', '/projects', { name: name.trim(), copyFabricsFrom: copy ? Number(copy) : null })
          setName('')
          await reloadProjects(p.id)
        } catch (err) {
          setError(errorText(t, codeOf(err)))
        }
      }}
    >
      {!projects.length && <p>{t('noProjects')}</p>}
      <div className="pair">
        <Field label={t('newProject')}><input ref={input} required maxLength={80} pattern=".*\S.*" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label={t('copyFabrics')}>
          <select value={copy} onChange={(e) => setCopy(e.target.value)}>
            <option value="">{t('startEmpty')}</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{t('copyFrom', { x: p.name })}</option>)}
          </select>
        </Field>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <div><button className="btn primary"><Icon name="plus" />{t('create')}</button></div>
    </form>
  )
}

function Projects() {
  const { t, projects, reloadProjects } = useApp()
  const [renaming, setRenaming] = useState<Project>()
  const [deleting, setDeleting] = useState<Project>()
  const [name, setName] = useState('')
  return (
    <section className="panel stack">
      <h2>{t('projects')}</h2>
      {projects.length > 0 && (
        <ul>
          {projects.map((p) => (
            <li key={p.id} className="row" style={{ borderBottom: '1px solid var(--line)', padding: '6px 0', flexWrap: 'nowrap' }}>
              <strong style={{ marginRight: 'auto', minWidth: 0, overflowWrap: 'anywhere' }}>{p.name}</strong>
              <button className="btn quiet" aria-label={`${t('rename')} ${p.name}`} onClick={() => { setName(p.name); setRenaming(p) }}>{t('rename')}</button>
              <IconButton icon="trash" label={`${t('delete')} ${p.name}`} onClick={() => setDeleting(p)} />
            </li>
          ))}
        </ul>
      )}
      <NewProject />
      {renaming && (
        <Dialog title={t('rename')} submit={t('save')} onClose={() => setRenaming(undefined)} onSubmit={() => api('PATCH', `/projects/${renaming.id}`, { name: name.trim() }).then(() => reloadProjects())}>
          <Field label={t('name')}><input required autoFocus maxLength={80} pattern=".*\S.*" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        </Dialog>
      )}
      {deleting && (
        <Dialog title={t('deleteProject', { x: deleting.name })} submit={t('delete')} danger onClose={() => setDeleting(undefined)} onSubmit={() => api('DELETE', `/projects/${deleting.id}`).then(() => reloadProjects())}>
          <p>{t('deleteProjectHelp')}</p>
        </Dialog>
      )}
    </section>
  )
}

interface Account {
  id: number
  email: string
  name: string
  active: boolean
}

function Users() {
  const { t, user, fail, toast } = useApp()
  const [users, setUsers] = useState<Account[]>([])
  const [creating, setCreating] = useState(false)
  const [resetting, setResetting] = useState<Account>()
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const load = useCallback(() => api<Account[]>('GET', '/users').then(setUsers).catch(fail), [])
  useEffect(() => void load(), [load])
  const open = () => setForm({ name: '', email: '', password: '' })
  const passwordField = (
    <Field label={`${t('password')} (${t('min8')})`}>
      <input type="password" autoComplete="new-password" required minLength={8} maxLength={72} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
    </Field>
  )
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>{t('users')}</h2>
        <button className="btn" onClick={() => { open(); setCreating(true) }}><Icon name="plus" />{t('newUser')}</button>
      </div>
      <p className="muted small">{t('usersIntro')}</p>
      <table className="cards">
        <thead><tr><th scope="col">{t('name')}</th><th scope="col">{t('email')}</th><th scope="col">{t('active')}</th><th><span className="sr">{t('action')}</span></th></tr></thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.id}>
              <td><strong>{u.name}</strong>{u.id === user.id && <span className="muted"> ({t('you')})</span>}</td>
              <td>{u.email}</td>
              <td>{t(u.active ? 'active' : 'inactive')}</td>
              <td className="num">
                {u.id !== user.id && (
                  <>
                    <button className="btn quiet" onClick={() => { open(); setResetting(u) }}>{t('resetPassword')}</button>
                    <button className="btn quiet" onClick={() => api('PATCH', `/users/${u.id}`, { active: !u.active }).then(load).catch(fail)}>{t(u.active ? 'deactivate' : 'activate')}</button>
                  </>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {creating && (
        <Dialog title={t('newUser')} submit={t('create')} onClose={() => setCreating(false)} onSubmit={() => api('POST', '/users', { ...form, name: form.name.trim(), email: form.email.trim() }).then(load)}>
          <Field label={t('name')}><input required autoFocus maxLength={80} pattern=".*\S.*" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label={t('email')}><input type="email" autoComplete="off" required maxLength={200} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
          {passwordField}
        </Dialog>
      )}
      {resetting && (
        <Dialog title={`${t('resetPassword')}, ${resetting.name}`} submit={t('save')} onClose={() => setResetting(undefined)} onSubmit={() => api('PATCH', `/users/${resetting.id}`, { password: form.password }).then(() => toast({ text: t('passwordChanged') }))}>
          {passwordField}
        </Dialog>
      )}
    </section>
  )
}
