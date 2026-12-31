import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { InfoIcon, TriangleAlertIcon } from 'lucide-react'
import type { User } from '../lib/types'
import type { Key, T } from '../lib/i18n'
import { api, codeOf } from '../lib/api'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '@/components/ui/input-group'
import { Spinner } from '@/components/ui/spinner'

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

/** The first field left to fill. */
export const focusLogin = () => {
  const email = document.getElementById('login-email') as HTMLInputElement
  ;(email.value ? document.getElementById('login-password')! : email).focus()
}

/** From the shadcn block login-02, without its GitHub button, sign-up and password reset: the app has none of them. */
export function LoginForm({ t, title, ended, onLogin }: { t: T; title: ReactNode; ended: Ended | null; onLogin: (u: User) => void }) {
  // Error keys, not texts, so that a visible error follows a change of language.
  const [errors, setErrors] = useState<{ email?: Key; password?: Key; form?: Key }>({})
  const [busy, setBusy] = useState(false)
  const [slow, setSlow] = useState(false)
  const [shown, setShown] = useState(false)
  const [caps, setCaps] = useState(false)
  const email = useRef<HTMLInputElement>(null)
  const password = useRef<HTMLInputElement>(null)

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

  return (
    // The fields sit on the grey page, where the usual edge is under 3:1.
    <form noValidate className="flex flex-col gap-6 [--input:var(--muted-foreground)]" onSubmit={(e) => { e.preventDefault(); submit() }}>
      <FieldGroup className="gap-5">
        <div className="text-center text-2xl font-bold">{title}</div>
        {ended && <Alert role="note" id="login-notice"><InfoIcon /><AlertDescription>{t(ended.write ? 'loginEndedWrite' : 'loginEndedRead')}</AlertDescription></Alert>}

        <Field className="gap-2" data-invalid={!!errors.email || undefined}>
          <FieldLabel htmlFor="login-email">{t('email')}</FieldLabel>
          <Input
            ref={email} id="login-email" name="email" type="email" autoComplete="username" enterKeyHint="next" defaultValue={ended?.email} className="h-10"
            aria-required="true" aria-invalid={!!errors.email} aria-describedby={describe(errors.email && 'login-email-error')}
            onChange={() => errors.email && setErrors({ ...errors, email: undefined })}
          />
          {errors.email && <FieldError id="login-email-error">{t(errors.email)}</FieldError>}
        </Field>

        <Field className="gap-2" data-invalid={!!errors.password || undefined}>
          <FieldLabel htmlFor="login-password">{t('password')}</FieldLabel>
          <InputGroup className="h-10">
            <InputGroupInput
              ref={password} id="login-password" name="password" type={shown ? 'text' : 'password'} autoComplete="current-password" enterKeyHint="go"
              autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-required="true" aria-invalid={!!errors.password} className="[&::-ms-reveal]:hidden"
              aria-describedby={describe(errors.password && 'login-password-error', errors.form && 'login-form-error', ended && 'login-notice')}
              onKeyDown={readCaps} onKeyUp={readCaps}
              onChange={() => errors.password && setErrors({ ...errors, password: undefined })}
            />
            <InputGroupAddon align="inline-end">
              {/* Keeps the focus and the phone keyboard in the field. */}
              <InputGroupButton size="sm" aria-label={t(shown ? 'hidePassword' : 'showPassword')} onMouseDown={(e) => e.preventDefault()} onClick={() => setShown(!shown)}>
                {t(shown ? 'hide' : 'show')}
              </InputGroupButton>
            </InputGroupAddon>
          </InputGroup>
          {errors.password && <FieldError id="login-password-error">{t(errors.password)}</FieldError>}
          <div role="status" className="text-sm text-muted-foreground empty:hidden">{caps && t('capsLockOn')}</div>
        </Field>

        <div role="alert" className="empty:hidden">
          {errors.form && <Alert role={undefined} variant="destructive" id="login-form-error"><TriangleAlertIcon /><AlertDescription>{t(errors.form)}</AlertDescription></Alert>}
        </div>
        <div role="status" className="empty:hidden">{busy && <p className={slow ? 'text-sm text-muted-foreground' : 'sr-only'}>{t(slow ? 'loginSlow' : 'signingIn')}</p>}</div>
        <Button type="submit" size="lg" className="w-full aria-disabled:opacity-70" aria-disabled={busy}>
          {busy && <Spinner role={undefined} aria-label={undefined} aria-hidden="true" />}
          {t(busy ? 'signingIn' : 'signIn')}
        </Button>
        <FieldDescription className="text-center">{t('loginHelp')}</FieldDescription>
      </FieldGroup>
    </form>
  )
}
