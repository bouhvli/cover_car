import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { createBrowserRouter, NavLink, Outlet, RouterProvider, useLocation, useNavigate } from 'react-router-dom'
import type { Entry, Fabric, Lang, Project, User } from './lib/types'
import { api, codeOf, whenSignedOut } from './lib/api'
import { errorText, formatter, translator, type Fmt, type Key, type T } from './lib/i18n'
import { isoWeek, today, type Period } from './lib/dates'
import { Icon, Mark, type IconName } from './components/ui'
import { Login, type Ended } from './pages/Login'
import { Dashboard } from './pages/Dashboard'
import { Entries } from './pages/Entries'
import { Fabrics } from './pages/Fabrics'
import { Analysis } from './pages/Analysis'
import { Reports } from './pages/Reports'
import { ReportEditor } from './pages/ReportEditor'
import { History } from './pages/History'
import { NewProject, Settings } from './pages/Settings'

export interface Data {
  fabrics: Fabric[]
  entries: Entry[]
}
interface Toast {
  text: string
  bad?: boolean
  long?: boolean
  action?: { label: string; run: () => void }
}
interface App {
  user: User
  setUser: (u: User | null) => void
  lang: Lang
  t: T
  fmt: Fmt
  projects: Project[]
  project: Project
  selectProject: (id: number) => void
  reloadProjects: (select?: number) => Promise<void>
  data: Data
  setData: (fn: (d: Data) => Data) => void
  reload: () => Promise<void>
  period: Period
  setPeriod: (p: Period) => void
  toast: (t: Toast) => void
  /** Shows an API error as a toast. */
  fail: (e: unknown) => void
}

const Context = createContext<App>(null as unknown as App)
export const useApp = () => useContext(Context)

const stored = (k: string) => {
  try { return localStorage.getItem(k) } catch { return null }
}
const store = (k: string, v: string) => {
  try { localStorage.setItem(k, v) } catch { /* private mode: the choice lasts for this visit */ }
}
const savedLang = (): Lang => {
  const l = stored('lang') ?? navigator.language.slice(0, 2)
  return l === 'en' || l === 'es' ? l : 'fr'
}

/** The current ISO year, or the most recent one that has data. */
function defaultPeriod(entries: Entry[]): Period {
  const year = isoWeek(today()).year
  const years = entries.map((e) => isoWeek(e.date).year)
  return { mode: 'iso', week: null, year: !years.length || years.includes(year) ? year : Math.max(...years) }
}

export function Root() {
  const [user, setUserState] = useState<User | null>()
  const [lang, setLang] = useState<Lang>(savedLang)
  const [projects, setProjects] = useState<Project[]>()
  const [projectId, setProjectId] = useState(() => Number(stored('project')) || 0)
  const [loaded, setLoaded] = useState<{ id: number; data: Data; period: Period }>()
  const [error, setError] = useState('')
  const [toastState, setToast] = useState<Toast | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const [ended, setEnded] = useState<Ended | null>(null)
  const active = useRef<User | null>(null) // whose session is open, for the callback below

  const t = useMemo(() => translator(lang), [lang])
  const fmt = useMemo(() => formatter(lang), [lang])

  const setUser = useCallback((u: User | null) => {
    setUserState(u)
    setEnded(null)
    active.current = u
    if (u) {
      setLang(u.lang)
      store('lang', u.lang)
    } else {
      setProjects(undefined)
      setLoaded(undefined)
    }
  }, [])

  const toast = useCallback((next: Toast) => {
    clearTimeout(timer.current)
    setToast(next)
    timer.current = setTimeout(() => setToast(null), next.action || next.bad || next.long ? 8000 : 3000)
  }, [])
  const fail = useCallback((e: unknown) => {
    const code = codeOf(e)
    if (code !== 'unauthenticated') toast({ text: errorText(t, code), bad: true })
  }, [t, toast])

  useEffect(() => {
    document.documentElement.lang = lang
    document.title = user === null || ended ? t('loginTitle', { app: t('appName') }) : t('appName')
  }, [lang, t, user, ended])

  useEffect(() => {
    whenSignedOut((write) => {
      const was = active.current
      if (!was) return // first load, already handled, or a late answer after signing out
      active.current = null
      if (!write) setUser(null) // after a refused save the pages stay, with what was typed
      setEnded({ write, email: was.email })
    })
    api<User>('GET', '/auth/me').then(setUser, (e) => (codeOf(e) === 'unauthenticated' ? setUser(null) : setError(codeOf(e))))
  }, [setUser])

  // An ended session shows the login, not an error page.
  const failLoad = useCallback((e: unknown) => { if (codeOf(e) !== 'unauthenticated') setError(codeOf(e)) }, [])

  const reloadProjects = useCallback(async (select?: number) => {
    setProjects(await api<Project[]>('GET', '/projects'))
    if (select) {
      setProjectId(select)
      store('project', String(select))
    }
  }, [])
  const userId = user?.id
  useEffect(() => {
    if (userId) reloadProjects().catch(failLoad)
  }, [userId, reloadProjects, failLoad])

  const project = projects?.find((p) => p.id === projectId) ?? projects?.[0]
  const pid = project?.id
  useEffect(() => {
    if (!pid) return
    let current = true
    api<Data>('GET', `/projects/${pid}/data`).then(
      (data) => current && setLoaded({ id: pid, data, period: defaultPeriod(data.entries) }),
      (e) => current && failLoad(e),
    )
    return () => { current = false }
  }, [pid, failLoad])

  const setData = useCallback((fn: (d: Data) => Data) => setLoaded((l) => l && { ...l, data: fn(l.data) }), [])
  const reload = useCallback(async () => {
    if (!pid) return
    const data = await api<Data>('GET', `/projects/${pid}/data`)
    setLoaded((l) => (l?.id === pid ? { ...l, data } : l))
  }, [pid])

  if (error)
    return (
      <main className="empty">
        <p role="alert">{error === 'network' ? t('loginOffline') : errorText(t, error)}</p>
        <button className="btn" onClick={() => location.reload()}>{t('retry')}</button>
      </main>
    )
  if (user === undefined) return <p className="empty" role="status">{t('loading')}</p>
  const login = (
    <Login
      lang={lang} setLang={(l) => { setLang(l); store('lang', l) }} t={t} ended={ended}
      onLogin={(u) => {
        if (ended?.write && u.id === user?.id) {
          setUser(u)
          // Once the page is no longer behind the dialog, or screen readers miss it.
          setTimeout(() => toast({ text: translator(u.lang)('loginNotSaved'), long: true }), 150)
        } else {
          setUser(null) // nothing of the previous person may stay on screen
          setUser(u)
        }
      }}
    />
  )
  if (user === null) return login
  if (!projects) return <p className="empty" role="status">{t('loading')}</p>

  const value: App = {
    user, setUser, lang, t, fmt, projects, reloadProjects, setData, reload, toast, fail,
    project: project ?? { id: 0, name: '' },
    selectProject: (id) => { setProjectId(id); store('project', String(id)) },
    data: loaded && loaded.id === pid ? loaded.data : { fabrics: [], entries: [] },
    period: loaded?.period ?? defaultPeriod([]),
    setPeriod: (period) => setLoaded((l) => l && { ...l, period }),
  }
  const ready = !project || loaded?.id === pid

  return (
    <Context value={value}>
      <Ready value={ready}><RouterProvider router={router} /></Ready>
      {ended && login}
      <div className="toasts" role="status">
        {toastState && (
          <div className={'toast' + (toastState.bad ? ' bad' : '')}>
            <span>{toastState.text}</span>
            {toastState.action && <button onClick={() => { toastState.action!.run(); setToast(null) }}>{toastState.action.label}</button>}
          </div>
        )}
      </div>
    </Context>
  )
}

const ReadyContext = createContext(true)
const Ready = ({ value, children }: { value: boolean; children: ReactNode }) => <ReadyContext value={value}>{children}</ReadyContext>

const NAV: [path: string, icon: IconName, key: Key][] = [
  ['/', 'dashboard', 'dashboard'],
  ['/entries', 'data', 'data'],
  ['/analysis', 'analysis', 'analysis'],
  ['/reports', 'reports', 'reports'],
  ['/fabrics', 'fabrics', 'fabrics'],
  ['/history', 'history', 'history'],
  ['/settings', 'settings', 'settings'],
]

/** The projects as pieces on the fabric: the open one is solid, the one still to create is dashed. */
function ProjectMenu() {
  const { projects, project, selectProject, t } = useApp()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const close = () => menu.current?.hidePopover() // also gives the focus back to the button
  // From the keyboard this runs at once: the browser announces the opening a little later, and a key typed meanwhile would go to the page.
  const enter = () => menu.current!.querySelector<HTMLElement>('[aria-checked=true]')?.focus()

  useEffect(() => {
    if (!open) return
    window.addEventListener('resize', close)
    window.addEventListener('scroll', close)
    return () => {
      window.removeEventListener('resize', close)
      window.removeEventListener('scroll', close)
    }
  }, [open])

  const onKeyDown = (e: KeyboardEvent) => {
    const items = [...menu.current!.querySelectorAll<HTMLElement>('button')]
    const at = items.indexOf(document.activeElement as HTMLElement)
    const go = (i: number) => { e.preventDefault(); items[(i + items.length) % items.length].focus() }
    if (e.key === 'ArrowDown') go(at + 1)
    else if (e.key === 'ArrowUp') go(at - 1)
    else if (e.key === 'Home') go(0)
    else if (e.key === 'End') go(items.length - 1)
    else if (e.key === 'Tab') close()
    else if (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const next = [...items.slice(at + 1), ...items.slice(0, at + 1)].find((x) => x.textContent!.trim().toLowerCase().startsWith(e.key.toLowerCase()))
      if (next) go(items.indexOf(next))
    }
  }

  return (
    <div className="project">
      <button
        ref={trigger} type="button" popoverTarget={id} aria-haspopup="menu" aria-expanded={open}
        onKeyDown={(e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); menu.current!.showPopover(); enter() } }}
      >
        <span><small>{t('project')}</small> <b>{project.name}</b></span>
        <Icon name="switch" />
      </button>
      <div
        ref={menu} id={id} popover="auto" role="menu" aria-label={t('project')} className="project-menu" onKeyDown={onKeyDown}
        onBeforeToggle={(e) => {
          if (e.newState !== 'open') return
          const r = trigger.current!.getBoundingClientRect()
          const width = Math.max(r.width, 248)
          Object.assign(e.currentTarget.style, { top: `${r.bottom + 8}px`, left: `${Math.min(r.left, innerWidth - width - 12)}px`, width: `${width}px`, maxHeight: `${innerHeight - r.bottom - 20}px` })
        }}
        onToggle={(e) => {
          setOpen(e.newState === 'open')
          if (e.newState === 'open' && !e.currentTarget.contains(document.activeElement)) enter()
        }}
      >
        {projects.map((p) => (
          <button
            key={p.id} type="button" role="menuitemradio" aria-checked={p.id === project.id} tabIndex={-1}
            onClick={() => {
              close()
              if (p.id === project.id) return
              // An open report may ask to stay: Shell changes the project once the page is really left.
              if (pathname.startsWith('/reports/')) navigate('/reports', { state: { project: p.id } })
              else selectProject(p.id)
            }}
          >
            <span>{p.name}</span>
            {p.id === project.id && <Icon name="check" />}
          </button>
        ))}
        <button type="button" role="menuitem" tabIndex={-1} className="new" onClick={() => { close(); navigate('/settings', { state: { newProject: true } }) }}>
          <span>{t('newProject')}</span>
          <Icon name="plus" />
        </button>
      </div>
    </div>
  )
}

/** Only the server can end the session: when it cannot be reached, say so instead of showing the login. */
function useSignOut() {
  const { t, setUser, toast } = useApp()
  return () => api('POST', '/auth/logout').then(() => setUser(null), () => toast({ text: t('signOutFailed'), bad: true }))
}

/** The name with the sign-out piece sewn to it. The piece comes loose along the stitching when pointed at. */
function Account() {
  const { t, user } = useApp()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const signOut = useSignOut()
  const [busy, setBusy] = useState(false)
  const start = () => {
    // An open report may ask to stay: Shell signs out once the page is really left.
    if (pathname.startsWith('/reports/')) return navigate('/reports', { state: { signOut: true } })
    setBusy(true)
    void signOut().finally(() => setBusy(false))
  }
  return (
    <div className="account">
      <p><small>{t('myAccount')}</small> <b title={user.name}>{user.name}</b></p>
      <button type="button" aria-disabled={busy} onClick={() => { if (!busy) start() }}>{t('signOut')}<Icon name="out" /></button>
    </div>
  )
}

function Shell() {
  const { t, projects, project, selectProject } = useApp()
  const ready = useContext(ReadyContext)
  const { pathname, state } = useLocation()
  const navigate = useNavigate()
  const next: number | undefined = state?.project
  useEffect(() => {
    if (!next) return
    selectProject(next)
    navigate(pathname, { replace: true }) // or a page reload would select it again
  }, [next])
  const signOut = useSignOut()
  const leaving: boolean = !!state?.signOut
  useEffect(() => {
    if (!leaving) return
    navigate(pathname, { replace: true }) // or the next login would sign out again
    void signOut()
  }, [leaving])
  const main = useRef<HTMLElement>(null)
  const first = useRef(true)
  useEffect(() => {
    if (first.current) { first.current = false; return }
    window.scrollTo(0, 0)
    main.current?.focus({ preventScroll: true })
  }, [pathname])
  const link = ([path, icon, key]: (typeof NAV)[number]) => (
    <NavLink key={path} to={path} end={path === '/'}><Icon name={icon} />{t(key)}</NavLink>
  )
  return (
    <div className="shell">
      <a className="skip" href="#main">{t('skip')}</a>
      <aside className="side">
        <div className="brand"><Mark />{t('appName')}</div>
        {projects.length > 0 && <ProjectMenu />}
        <nav className="nav" aria-label={t('appName')}>{NAV.map(link)}</nav>
        <Account />
      </aside>
      <header className="topbar"><Mark />{projects.length > 0 && <ProjectMenu />}</header>
      <main className="main" id="main" ref={main} tabIndex={-1}>
        <div className="wrap">
          {!projects.length && !['/settings', '/history', '/more'].includes(pathname) ? (
            <><h1>{t('project')}</h1><NewProject /></>
          ) : ready ? (
            <Outlet key={project.id} />
          ) : (
            <p className="empty" role="status">{t('loading')}</p>
          )}
        </div>
      </main>
      <nav className="tabs" aria-label={t('more')}>
        {NAV.slice(0, 4).map(([path, icon, key]) => link([path, icon, path === '/' ? 'home' : key]))}
        <NavLink to="/more" className={['/more', '/fabrics', '/history', '/settings'].includes(pathname) ? 'active' : ''}><Icon name="more" />{t('more')}</NavLink>
      </nav>
    </div>
  )
}

function More() {
  const { t } = useApp()
  return (
    <>
      <h1>{t('more')}</h1>
      <div className="stack">
        {NAV.slice(4).map(([path, icon, key]) => (
          <NavLink key={path} className="btn" style={{ justifyContent: 'flex-start', minHeight: 52 }} to={path}><Icon name={icon} />{t(key)}</NavLink>
        ))}
        <Account />
      </div>
    </>
  )
}

function NotFound() {
  const { t } = useApp()
  return <p className="empty">{t('err_not_found')} <NavLink to="/">{t('dashboard')}</NavLink></p>
}

const router = createBrowserRouter([
  {
    element: <Shell />,
    children: [
      { path: '/', element: <Dashboard /> },
      { path: '/entries', element: <Entries /> },
      { path: '/analysis', element: <Analysis /> },
      { path: '/reports', element: <Reports /> },
      { path: '/reports/:id', element: <ReportEditor /> },
      { path: '/fabrics', element: <Fabrics /> },
      { path: '/history', element: <History /> },
      { path: '/settings', element: <Settings /> },
      { path: '/more', element: <More /> },
      { path: '*', element: <NotFound /> },
    ],
  },
])
