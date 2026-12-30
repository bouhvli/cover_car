import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { Lang, User } from '../lib/types'
import type { Key, T } from '../lib/i18n'
import { api, codeOf } from '../lib/api'
import { Icon, LanguageSwitch, Mark } from '../components/ui'

/** Set when the session ended while someone was working. `write` means a save was refused. */
export interface Ended {
  write: boolean
  email: string
}

const FORM_ERROR: Record<string, Key> = {
  bad_credentials: 'err_bad_credentials',
  too_many_attempts: 'err_too_many_attempts',
  network: 'loginOffline',
}

/** Seat cover pieces laid out on the fabric before cutting. Only what will be left over is hatched. */
const LayPlan = () => (
  <svg viewBox="0 0 864 900" preserveAspectRatio="xMinYMid slice">
    <defs>
      <pattern id="lay-scrap" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <path className="hatch" d="M0 0V8" />
      </pattern>
      <path id="lay-grain" d="M0 0V110M-6 10L0 0L6 10M-6 100L0 110L6 100" />
    </defs>
    <path fill="url(#lay-scrap)" d="M28 0H900V900H28Z" />
    <path
      className="piece"
      d="M70-30H270L300 300Q300 330 270 330H70Q40 330 40 300ZM284-30H560L530 306Q528 330 504 330H336Q314 330 312 306Z
        M574-30C590 90 560 210 546 330H620C650 220 668 90 652-30ZM666-30C682 90 664 220 636 330H712C744 220 760 90 744-30Z
        M770-30H900V120H790Q770 120 770 100ZM770 134H900V330H744C758 270 766 200 770 134Z
        M76 344H300L336 600Q338 632 306 632H66Q34 632 40 600ZM314 344H622L590 604Q586 632 560 632H378Q354 632 350 604Z
        M636 344H900V424L848 430C790 440 760 500 752 632H604C606 590 632 460 636 344ZM900 438L848 446C800 460 772 520 766 632H900Z
        M40 646H548V684H40ZM562 646H900V684H562Z
        M40 698H200V790C200 850 160 870 120 870S40 850 40 790ZM214 698H374V790C374 850 334 870 294 870S214 850 214 790Z
        M388 698H548V790C548 850 508 870 468 870S388 850 388 790ZM40 884H548V930H40ZM562 698H900V930H600Q574 930 572 900Z"
    />
    <g className="marks">
      <path d="M14 0V900M20 0V900M170 330v-9M424 330v-9M583 330v-9M674 330v-9M188 344v9M468 344v9M120 698v9M294 698v9M468 698v9" />
      <use href="#lay-grain" x="170" y="120" /><use href="#lay-grain" x="424" y="120" />
      <use href="#lay-grain" x="188" y="430" /><use href="#lay-grain" x="468" y="430" /><use href="#lay-grain" x="696" y="430" />
    </g>
  </svg>
)

/**
 * Sign in. Fills the page, or opens over the app when a save was refused, so that what was typed
 * is still there afterwards.
 */
export function Login({ lang, setLang, t, onLogin, ended }: { lang: Lang; setLang: (l: Lang) => void; t: T; onLogin: (u: User) => void; ended: Ended | null }) {
  // Error keys, not texts, so that a visible error follows a change of language.
  const [errors, setErrors] = useState<{ email?: Key; password?: Key; form?: Key }>({})
  const [busy, setBusy] = useState(false)
  const [slow, setSlow] = useState(false)
  const [shown, setShown] = useState(false)
  const [caps, setCaps] = useState(false)
  const email = useRef<HTMLInputElement>(null)
  const password = useRef<HTMLInputElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const over = !!ended?.write

  useLayoutEffect(() => {
    const d = dialog.current
    if (d && !d.open) d.showModal()
    // After showModal, which would otherwise leave the focus on the language.
    ;(email.current!.value ? password : email).current!.focus()
    return () => {
      if (!d) return
      d.close() // gives the focus back to where it was
      // That place may be disabled by now: use the app's own open dialog, or the page.
      if (document.activeElement === document.body)
        (document.querySelector<HTMLElement>('dialog[open] :is(input, select, textarea, button)') ?? document.getElementById('main'))?.focus({ preventScroll: true })
    }
  }, [over])

  useEffect(() => {
    if (!busy) return
    const timer = setTimeout(() => setSlow(true), 5000)
    return () => { clearTimeout(timer); setSlow(false) }
  }, [busy])

  const submit = async () => {
    if (busy) return
    const address = email.current!.value.trim()
    const found: typeof errors = {}
    if (!address) found.email = 'loginEmailRequired'
    else if (email.current!.validity.typeMismatch) found.email = 'loginEmailInvalid'
    if (!password.current!.value) found.password = 'loginPasswordRequired'
    setErrors(found)
    if (found.email || found.password) return (found.email ? email : password).current!.focus()
    setBusy(true)
    setShown(false)
    try {
      // Stays busy until the app replaces this screen.
      onLogin(await api<User>('POST', '/auth/login', { email: address, password: password.current!.value }))
    } catch (err) {
      const code = codeOf(err)
      setErrors({ form: FORM_ERROR[code] ?? 'loginServer' })
      setBusy(false)
      if (code === 'bad_credentials') {
        password.current?.focus()
        password.current?.select()
      }
    }
  }

  const readCaps = (e: KeyboardEvent) => setCaps(e.getModifierState('CapsLock'))
  const describe = (...ids: (string | false | null | undefined)[]) => ids.filter(Boolean).join(' ') || undefined

  const screen = (
    <>
      <div className="login-side">
        <header className="login-head">
          <Mark />
          <span>{t('appName')}</span>
          <LanguageSwitch lang={lang} onChange={setLang} label={t('language')} />
        </header>
        <form noValidate onSubmit={(e) => { e.preventDefault(); submit() }}>
          <h1 id="login-title">{t('signIn')}</h1>
          {ended && <p className="login-notice" id="login-notice"><Icon name="info" /><span>{t(over ? 'loginEndedWrite' : 'loginEndedRead')}</span></p>}

          <div className="login-field">
            <label htmlFor="login-email">{t('email')}</label>
            <input
              ref={email} id="login-email" name="email" type="email" autoComplete="username" enterKeyHint="next" defaultValue={ended?.email}
              aria-required="true" aria-invalid={!!errors.email} aria-describedby={describe(errors.email && 'login-email-error')}
              onChange={() => errors.email && setErrors({ ...errors, email: undefined })}
            />
            {errors.email && <p className="error" id="login-email-error" role="alert">{t(errors.email)}</p>}
          </div>

          <div className="login-field">
            <label htmlFor="login-password">{t('password')}</label>
            <div className="login-password">
              <input
                ref={password} id="login-password" name="password" type={shown ? 'text' : 'password'} autoComplete="current-password" enterKeyHint="go"
                autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-required="true" aria-invalid={!!errors.password}
                aria-describedby={describe(errors.password && 'login-password-error', errors.form && 'login-form-error', ended && 'login-notice')}
                onKeyDown={readCaps} onKeyUp={readCaps}
                onChange={() => errors.password && setErrors({ ...errors, password: undefined })}
              />
              {/* Keeps the focus and the phone keyboard in the field. */}
              <button type="button" aria-label={t(shown ? 'hidePassword' : 'showPassword')} onMouseDown={(e) => e.preventDefault()} onClick={() => setShown(!shown)}>
                {t(shown ? 'hide' : 'show')}
              </button>
            </div>
            {errors.password && <p className="error" id="login-password-error" role="alert">{t(errors.password)}</p>}
            <div role="status">{caps && <p className="login-hint">{t('capsLockOn')}</p>}</div>
          </div>

          <div role="alert">{errors.form && <p className="login-error" id="login-form-error"><Icon name="alert" /><span>{t(errors.form)}</span></p>}</div>
          <div role="status">{busy && <p className={slow ? 'login-hint' : 'sr'}>{t(slow ? 'loginSlow' : 'signingIn')}</p>}</div>
          <button className="btn primary login-go" aria-disabled={busy}>
            {busy && <span className="login-spin" aria-hidden="true" />}
            {t(busy ? 'signingIn' : 'signIn')}
          </button>
          <p className="login-help">{t('loginHelp')}</p>
        </form>
      </div>
      <div className="login-plan" aria-hidden="true"><LayPlan /></div>
    </>
  )

  if (!over) return <main className="login">{screen}</main>
  return (
    <dialog
      ref={dialog} className="login-over" aria-labelledby="login-title"
      onKeyDown={(e) => { if (e.key === 'Escape') e.preventDefault() }}
      onCancel={(e) => e.preventDefault()}
      onClose={() => { if (dialog.current && !dialog.current.open) { dialog.current.showModal(); password.current?.focus() } }}
    >
      <div className="login">{screen}</div>
    </dialog>
  )
}
