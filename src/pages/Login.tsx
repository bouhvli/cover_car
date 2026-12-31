import { useEffect } from 'react'
import type { Lang, User } from '../lib/types'
import type { T } from '../lib/i18n'
import { LanguageSwitch, Mark, useReturnFocus } from '../components/common'
import { focusLogin, LoginForm, type Ended } from '../components/login-form'
import { LogoScene } from '../components/logo-scene'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'

/**
 * Sign in: the shadcn block login-02, with the animated logo in place of its picture. Fills the page,
 * or opens over the app when a save was refused, so that what was typed is still there afterwards.
 */
export function Login({ lang, setLang, t, onLogin, ended }: { lang: Lang; setLang: (l: Lang) => void; t: T; onLogin: (u: User) => void; ended: Ended | null }) {
  const over = !!ended?.write
  const giveBack = useReturnFocus()
  useEffect(() => { if (!over) focusLogin() }, [over])

  const screen = (
    <div className="grid min-h-svh bg-background lg:grid-cols-2">
      <div className="flex flex-col gap-4 p-4 sm:p-6 md:p-10">
        <header className="flex items-center gap-2">
          <Mark />
          <span className="mr-auto text-sm leading-tight font-medium">{t('appName')}</span>
          <LanguageSwitch lang={lang} onChange={setLang} label={t('language')} />
        </header>
        <div className="flex flex-1 items-center justify-center py-6">
          <div className="w-full max-w-xs">
            <LoginForm t={t} ended={ended} onLogin={onLogin} title={over ? <DialogTitle className="text-2xl font-bold">{t('signIn')}</DialogTitle> : <h1>{t('signIn')}</h1>} />
          </div>
        </div>
      </div>
      <LogoScene t={t} className="max-lg:hidden" />
    </div>
  )

  if (!over) return <main>{screen}</main>
  return (
    <Dialog open>
      <DialogContent
        aria-describedby={undefined} className="top-0 left-0 block h-dvh max-w-none translate-x-0 translate-y-0 overflow-y-auto rounded-none p-0 ring-0 sm:max-w-none"
        onOpenAutoFocus={(e) => { e.preventDefault(); focusLogin() }} onCloseAutoFocus={giveBack}
        onEscapeKeyDown={(e) => e.preventDefault()} onInteractOutside={(e) => e.preventDefault()}
      >
        {screen}
      </DialogContent>
    </Dialog>
  )
}
