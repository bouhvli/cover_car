import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ChartColumnIcon, CheckIcon, ChevronsUpDownIcon, EllipsisIcon, FileTextIcon, FolderIcon, HistoryIcon, LayersIcon, LayoutDashboardIcon, LogOutIcon, PlusIcon, Settings2Icon, TableIcon, UserIcon, type LucideIcon } from 'lucide-react'
import { toast as notify } from 'sonner'
import { createBrowserRouter, Link, NavLink, Outlet, RouterProvider, useLocation, useNavigate } from 'react-router-dom'
import type { Entry, Fabric, Lang, Project, User } from './lib/types'
import { api, codeOf, whenSignedOut } from './lib/api'
import { errorText, formatter, translator, type Fmt, type Key, type T } from './lib/i18n'
import { isoWeek, today, type Period } from './lib/dates'
import { Loading, Mark, Nothing, PageHeader } from './components/common'
import { cn } from '@/lib/utils'
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Separator } from '@/components/ui/separator'
import { Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarHeader, SidebarInset, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarTrigger, useSidebar } from '@/components/ui/sidebar'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { Login } from './pages/Login'
import type { Ended } from './components/login-form'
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

  const toast = useCallback(({ text, bad, long, action }: Toast) => {
    ;(bad ? notify.error : notify)(text, {
      duration: action || bad || long ? 8000 : 3000,
      action: action && { label: action.label, onClick: action.run },
    })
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
      <main className="grid min-h-svh">
        <Nothing role="alert" text={error === 'network' ? t('loginOffline') : errorText(t, error)}>
          <Button variant="outline" onClick={() => location.reload()}>{t('retry')}</Button>
        </Nothing>
      </main>
    )
  const waiting = <main className="grid min-h-svh"><Loading text={t('loading')} /></main>
  if (user === undefined) return waiting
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
  if (!projects) return waiting

  const app: App = {
    user, setUser, lang, t, fmt, projects, reloadProjects, setData, reload, toast, fail,
    project: project ?? { id: 0, name: '' },
    selectProject: (id) => { setProjectId(id); store('project', String(id)) },
    data: loaded && loaded.id === pid ? loaded.data : { fabrics: [], entries: [] },
    period: loaded?.period ?? defaultPeriod([]),
    setPeriod: (period) => setLoaded((l) => l && { ...l, period }),
  }
  const ready = !project || loaded?.id === pid

  return (
    <Context value={app}>
      <TooltipProvider>
        <Ready value={ready}><RouterProvider router={router} /></Ready>
        {ended && login}
      </TooltipProvider>
      <Toaster position="bottom-center" mobileOffset={{ bottom: 76 }} containerAriaLabel={t('notifications')} className="pointer-events-auto" />
    </Context>
  )
}

const ReadyContext = createContext(true)
const Ready = ({ value, children }: { value: boolean; children: ReactNode }) => <ReadyContext value={value}>{children}</ReadyContext>

const NAV: [path: string, icon: LucideIcon, key: Key][] = [
  ['/', LayoutDashboardIcon, 'dashboard'],
  ['/entries', TableIcon, 'data'],
  ['/analysis', ChartColumnIcon, 'analysis'],
  ['/reports', FileTextIcon, 'reports'],
  ['/fabrics', LayersIcon, 'fabrics'],
  ['/history', HistoryIcon, 'history'],
  ['/settings', Settings2Icon, 'settings'],
]
const isAt = (path: string, pathname: string) => (path === '/' ? pathname === '/' : pathname === path || pathname.startsWith(path + '/'))

function ProjectMenu() {
  const { projects, project, selectProject, t } = useApp()
  const { isMobile, setOpenMobile } = useSidebar()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const leaving = useRef(false) // the focus goes to the field of the new project, not back to the menu
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton size="lg" className="border border-input bg-sidebar-accent text-sidebar-accent-foreground hover:bg-sidebar-border data-open:hover:bg-sidebar-border" aria-label={`${t('project')}: ${project.name}`}>
              <span className="flex size-8 shrink-0 items-center justify-center"><FolderIcon /></span>
              <span className="grid flex-1 text-left leading-tight">
                <span className="text-xs text-sidebar-foreground/80">{t('project')}</span>
                <span className="truncate font-medium">{project.name}</span>
              </span>
              <ChevronsUpDownIcon className="ml-auto" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="min-w-60" side="bottom" collisionPadding={12}
            onCloseAutoFocus={(e) => { if (leaving.current) e.preventDefault(); leaving.current = false }}
          >
            <DropdownMenuLabel>{t('projects')}</DropdownMenuLabel>
            {projects.map((p) => (
              <DropdownMenuItem
                key={p.id} role="menuitemradio" aria-checked={p.id === project.id}
                onSelect={() => {
                  setOpenMobile(false)
                  if (p.id === project.id) return
                  // An open report may ask to stay: Shell changes the project once the page is really left.
                  if (pathname.startsWith('/reports/')) navigate('/reports', { state: { project: p.id } })
                  else selectProject(p.id)
                }}
              >
                <span className="wrap-anywhere">{p.name}</span>
                {p.id === project.id && <CheckIcon className="ml-auto" />}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => { leaving.current = true; if (isMobile) setOpenMobile(false); navigate('/settings', { state: { newProject: true } }) }}>
              <PlusIcon />{t('newProject')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}

/** Only the server can end the session: when it cannot be reached, say so instead of showing the login. */
function useSignOut() {
  const { t, setUser, toast } = useApp()
  return () => api('POST', '/auth/logout').then(() => setUser(null), () => toast({ text: t('signOutFailed'), bad: true }))
}

function Account() {
  const { t, user } = useApp()
  const { setOpenMobile } = useSidebar()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const signOut = useSignOut()
  const [busy, setBusy] = useState(false)
  const start = () => {
    setOpenMobile(false)
    // An open report may ask to stay: Shell signs out once the page is really left.
    if (pathname.startsWith('/reports/')) return navigate('/reports', { state: { signOut: true } })
    setBusy(true)
    void signOut().finally(() => setBusy(false))
  }
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <SidebarMenuButton size="lg" asChild tooltip={user.name}>
          <Link to="/settings" onClick={() => setOpenMobile(false)}>
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-sidebar-accent"><UserIcon /></span>
            <span className="grid flex-1 text-left leading-tight">
              <span className="truncate font-medium">{user.name}</span>
              <span className="truncate text-xs text-sidebar-foreground/80">{user.email}</span>
            </span>
          </Link>
        </SidebarMenuButton>
      </SidebarMenuItem>
      <SidebarMenuItem>
        <SidebarMenuButton tooltip={t('signOut')} aria-disabled={busy} onClick={() => { if (!busy) start() }}><LogOutIcon /><span>{t('signOut')}</span></SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}

/** The menu on a computer; on a phone it opens over the page. */
function AppSidebar() {
  const { t, projects } = useApp()
  const { pathname } = useLocation()
  const { setOpenMobile } = useSidebar()
  return (
    <Sidebar collapsible="icon" mobileTitle={t('menu')}>
      <SidebarHeader>
        <div className="flex h-10 items-center gap-2 px-2 font-semibold group-data-[collapsible=icon]:px-0">
          <Mark /><span className="truncate text-sm group-data-[collapsible=icon]:hidden">{t('appName')}</span>
        </div>
        {projects.length > 0 && <ProjectMenu />}
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <nav aria-label={t('menu')}>
              <SidebarMenu>
                {NAV.map(([path, Icon, key]) => (
                  <SidebarMenuItem key={path}>
                    <SidebarMenuButton asChild isActive={isAt(path, pathname)} tooltip={t(key)} className="data-active:bg-sidebar-primary! data-active:text-sidebar-primary-foreground! max-md:h-10">
                      <NavLink to={path} end={path === '/'} onClick={() => setOpenMobile(false)}><Icon /><span>{t(key)}</span></NavLink>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </nav>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter><Account /></SidebarFooter>
    </Sidebar>
  )
}

const TAB = 'flex min-h-14 flex-col items-center justify-center gap-1 text-xs font-medium text-sidebar-foreground outline-none focus-visible:ring-3 focus-visible:ring-sidebar-ring focus-visible:ring-inset [&_svg]:size-5'

/** The daily pages under the thumb on a phone. The last tab opens the full menu. */
function PhoneTabs() {
  const { t } = useApp()
  const { pathname } = useLocation()
  const { openMobile, setOpenMobile } = useSidebar()
  const rest = NAV.slice(4).some(([path]) => isAt(path, pathname))
  return (
    <nav aria-label={t('home')} className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 bg-sidebar pb-[env(safe-area-inset-bottom)] md:hidden">
      {NAV.slice(0, 4).map(([path, Icon, key]) => (
        <NavLink key={path} to={path} end={path === '/'} className={cn(TAB, isAt(path, pathname) && 'bg-sidebar-primary text-sidebar-primary-foreground')}><Icon />{t(path === '/' ? 'home' : key)}</NavLink>
      ))}
      <button type="button" aria-haspopup="dialog" aria-expanded={openMobile} className={cn(TAB, rest && 'bg-sidebar-primary text-sidebar-primary-foreground')} onClick={() => setOpenMobile(true)}><EllipsisIcon />{t('more')}</button>
    </nav>
  )
}

function Crumbs() {
  const { t, project } = useApp()
  const { pathname } = useLocation()
  const here = NAV.find(([path]) => isAt(path, pathname))
  return (
    <Breadcrumb aria-label={project.name}>
      <BreadcrumbList>
        {project.name && <><BreadcrumbItem>{project.name}</BreadcrumbItem>{here && <BreadcrumbSeparator />}</>}
        {here && (
          <BreadcrumbItem>
            {pathname === here[0] ? <BreadcrumbPage>{t(here[2])}</BreadcrumbPage> : <BreadcrumbLink asChild><Link to={here[0]}>{t(here[2])}</Link></BreadcrumbLink>}
          </BreadcrumbItem>
        )}
      </BreadcrumbList>
    </Breadcrumb>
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
  const main = useRef<HTMLDivElement>(null)
  const first = useRef(true)
  useEffect(() => {
    if (first.current) { first.current = false; return }
    window.scrollTo(0, 0)
    main.current?.focus({ preventScroll: true })
  }, [pathname])
  return (
    <SidebarProvider defaultOpen={!document.cookie.includes('sidebar_state=false')}>
      <a href="#main" className="sr-only z-50 rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-2">{t('skip')}</a>
      <AppSidebar />
      <SidebarInset className="min-w-0">
        <header className="flex items-center gap-2 border-b px-4 py-2 max-md:bg-sidebar md:h-14 md:px-6">
          <SidebarTrigger aria-label={t('menu')} title={t('menu')} className="-ml-1 max-md:hidden" />
          <Separator orientation="vertical" className="mr-2 max-md:hidden data-vertical:h-4 data-vertical:self-center" />
          <div className="max-md:hidden"><Crumbs /></div>
          <div className="flex w-full items-center gap-3 text-sidebar-foreground md:hidden"><Mark />{projects.length > 0 && <div className="min-w-0 flex-1"><ProjectMenu /></div>}</div>
        </header>
        <div id="main" ref={main} tabIndex={-1} className="flex min-w-0 flex-1 flex-col gap-6 p-4 pb-24 outline-none md:p-6">
          {!projects.length && !['/settings', '/history'].includes(pathname) ? (
            <><PageHeader title={t('project')} /><Card><CardContent><NewProject /></CardContent></Card></>
          ) : ready ? (
            <Outlet key={project.id} />
          ) : (
            <Loading text={t('loading')} />
          )}
        </div>
      </SidebarInset>
      <PhoneTabs />
    </SidebarProvider>
  )
}

function NotFound() {
  const { t } = useApp()
  return <Nothing text={t('err_not_found')}><Button variant="outline" asChild><Link to="/">{t('dashboard')}</Link></Button></Nothing>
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
      { path: '*', element: <NotFound /> },
    ],
  },
])
