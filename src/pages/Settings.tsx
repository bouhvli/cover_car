import { useCallback, useEffect, useRef, useState } from 'react'
import { PlusIcon, Trash2Icon } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useApp } from '../app'
import type { Project, User } from '../lib/types'
import { api, codeOf } from '../lib/api'
import { errorText } from '../lib/i18n'
import { Choose, FormDialog, FormField, Heading, IconButton, LanguageSwitch, PageHeader, STACKED } from '../components/common'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader } from '@/components/ui/card'
import { FieldTitle } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Separator } from '@/components/ui/separator'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

export function Settings() {
  const { t } = useApp()
  return (
    <>
      <PageHeader title={t('settings')} />
      <div className="grid items-start gap-6 xl:grid-cols-2">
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
    <Card>
      <CardHeader><Heading>{t('myAccount')}</Heading></CardHeader>
      <CardContent className="items-start gap-5">
        <p><span className="font-medium">{user.name}</span><br /><span className="text-muted-foreground">{user.email}</span></p>
        <div className="grid gap-2">
          <FieldTitle aria-hidden="true">{t('language')}</FieldTitle>
          <LanguageSwitch lang={user.lang} label={t('language')} onChange={(lang) => void api<User>('PATCH', '/auth/me', { lang }).then(setUser, fail)} />
        </div>
        <Button variant="outline" onClick={() => { setCurrent(''); setNext(''); setOpen(true) }}>{t('resetPassword')}</Button>
      </CardContent>
      {open && (
        <FormDialog
          title={t('resetPassword')} submit={t('save')} onClose={() => setOpen(false)}
          onSubmit={() => api('POST', '/auth/password', { current, next }).then(() => toast({ text: t('passwordChanged') }))}
        >
          <FormField label={t('currentPassword')}><Input type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} /></FormField>
          <FormField label={`${t('newPassword')} (${t('min8')})`}><Input type="password" autoComplete="new-password" required minLength={8} maxLength={72} value={next} onChange={(e) => setNext(e.target.value)} /></FormField>
        </FormDialog>
      )}
    </Card>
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
      className="grid gap-4"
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
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <FormField label={t('newProject')} error={error}><Input ref={input} required maxLength={80} pattern=".*\S.*" value={name} onChange={(e) => setName(e.target.value)} /></FormField>
        <FormField label={t('copyFabrics')}>
          <Choose value={copy} onChange={setCopy} options={[{ value: '', label: t('startEmpty') }, ...projects.map((p) => ({ value: String(p.id), label: t('copyFrom', { x: p.name }) }))]} />
        </FormField>
      </div>
      <Button type="submit" className="justify-self-start"><PlusIcon />{t('create')}</Button>
    </form>
  )
}

function Projects() {
  const { t, projects, reloadProjects } = useApp()
  const [renaming, setRenaming] = useState<Project>()
  const [deleting, setDeleting] = useState<Project>()
  const [name, setName] = useState('')
  return (
    <Card>
      <CardHeader><Heading>{t('projects')}</Heading></CardHeader>
      <CardContent className="gap-5">
        {projects.length > 0 && (
          <>
            <ul className="divide-y">
              {projects.map((p) => (
                <li key={p.id} className="flex items-center gap-1 py-1.5 first:pt-0">
                  <span className="mr-auto min-w-0 font-medium wrap-anywhere">{p.name}</span>
                  <Button variant="ghost" size="sm" aria-label={`${t('rename')} ${p.name}`} onClick={() => { setName(p.name); setRenaming(p) }}>{t('rename')}</Button>
                  <IconButton icon={Trash2Icon} label={`${t('delete')} ${p.name}`} onClick={() => setDeleting(p)} />
                </li>
              ))}
            </ul>
            <Separator />
          </>
        )}
        <NewProject />
      </CardContent>
      {renaming && (
        <FormDialog title={t('rename')} submit={t('save')} onClose={() => setRenaming(undefined)} onSubmit={() => api('PATCH', `/projects/${renaming.id}`, { name: name.trim() }).then(() => reloadProjects())}>
          <FormField label={t('name')}><Input required autoFocus maxLength={80} pattern=".*\S.*" value={name} onChange={(e) => setName(e.target.value)} /></FormField>
        </FormDialog>
      )}
      {deleting && (
        <FormDialog title={t('deleteProject', { x: deleting.name })} submit={t('delete')} danger onClose={() => setDeleting(undefined)} onSubmit={() => api('DELETE', `/projects/${deleting.id}`).then(() => reloadProjects())}>
          <p>{t('deleteProjectHelp')}</p>
        </FormDialog>
      )}
    </Card>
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
    <FormField label={`${t('password')} (${t('min8')})`}>
      <Input type="password" autoComplete="new-password" required minLength={8} maxLength={72} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
    </FormField>
  )
  return (
    <Card>
      <CardHeader>
        <Heading>{t('users')}</Heading>
        <CardDescription>{t('usersIntro')}</CardDescription>
        <CardAction><Button variant="outline" onClick={() => { open(); setCreating(true) }}><PlusIcon />{t('newUser')}</Button></CardAction>
      </CardHeader>
      <CardContent>
        <Table className={STACKED}>
          <TableHeader><TableRow>{(['name', 'email', 'active'] as const).map((k) => <TableHead key={k} scope="col">{t(k)}</TableHead>)}<TableHead><span className="sr-only">{t('action')}</span></TableHead></TableRow></TableHeader>
          <TableBody>
            {users.map((u) => (
              <TableRow key={u.id}>
                <TableCell><span className="font-medium">{u.name}</span>{u.id === user.id && <span className="text-muted-foreground"> ({t('you')})</span>}</TableCell>
                <TableCell className="wrap-anywhere">{u.email}</TableCell>
                <TableCell><Badge variant={u.active ? 'secondary' : 'outline'}>{t(u.active ? 'active' : 'inactive')}</Badge></TableCell>
                <TableCell className="md:text-right">
                  {u.id !== user.id && (
                    <span className="inline-flex flex-wrap gap-1 max-md:-ml-2.5">
                      <Button variant="ghost" size="sm" onClick={() => { open(); setResetting(u) }}>{t('resetPassword')}</Button>
                      <Button variant="ghost" size="sm" onClick={() => void api('PATCH', `/users/${u.id}`, { active: !u.active }).then(load).catch(fail)}>{t(u.active ? 'deactivate' : 'activate')}</Button>
                    </span>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
      {creating && (
        <FormDialog title={t('newUser')} submit={t('create')} onClose={() => setCreating(false)} onSubmit={() => api('POST', '/users', { ...form, name: form.name.trim(), email: form.email.trim() }).then(load)}>
          <FormField label={t('name')}><Input required autoFocus maxLength={80} pattern=".*\S.*" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></FormField>
          <FormField label={t('email')}><Input type="email" autoComplete="off" required maxLength={200} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></FormField>
          {passwordField}
        </FormDialog>
      )}
      {resetting && (
        <FormDialog title={`${t('resetPassword')}, ${resetting.name}`} submit={t('save')} onClose={() => setResetting(undefined)} onSubmit={() => api('PATCH', `/users/${resetting.id}`, { password: form.password }).then(() => toast({ text: t('passwordChanged') }))}>
          {passwordField}
        </FormDialog>
      )}
    </Card>
  )
}
