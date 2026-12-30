# Copy: login screen, Suivi des rebuts tissu

## Voice

| Adjective | This | Not that |
|---|---|---|
| Plain | "Saisissez votre e-mail." | "Le champ e-mail est requis." |
| Calm | "Votre session est terminée." | "Session expirée !" |
| Helpful | "Un collègue peut vous aider dans Réglages > Utilisateurs." | "Contactez l’administrateur." |

Tone by moment: arriving, say nothing beyond the labels. Back after an ended session, state what happened and what was not saved. After an error, say what to do next. No blame, no apology, no exclamation marks. French "vous", Spanish "usted".

## Glossary

| Term (fr / en / es) | Definition | Never call it |
|---|---|---|
| Se connecter / Sign in / Iniciar sesión | The action and the screen | Login, Connect, Entrar |
| E-mail / Email / Correo electrónico (short form "correo") | The sign-in identifier | Identifiant, username |
| Mot de passe / Password / Contraseña | | Code |
| Session terminée / session ended / sesión terminada | Any end that was not chosen | expirée, expired, caducada, inactivity |
| Compte désactivé / deactivated account / cuenta desactivada | Turned off by a colleague | blocked, locked, bloqué (could be read as the 15-minute limit) |
| Collègue / colleague / compañero | Another user, all have the same rights | administrator, admin, support |
| Réglages > Utilisateurs / Settings > Users / Ajustes > Usuarios | Exact names shown in the app | Paramètres, Configuración |
| Application / app / aplicación | This product | serveur, site, system |

## Screens

One screen, two containers: full page, and a full-window dialog after a refused save. The strings are the same. Values below are French; all three languages are in "Ready to paste".

### Page
| Slot | Key | French |
|---|---|---|
| Page title | `loginTitle` | Se connecter – Suivi des rebuts tissu (`{app}` = `t('appName')`) |

### Header
| Slot | Key | French |
|---|---|---|
| App name | `appName` (reused) | Suivi des rebuts tissu |
| Language select label | `language` (reused) | Langue |
| Options | `LANGS` (reused) | Français, English, Español, each with its `lang` |

### Form, in reading order
| Slot | Key | French |
|---|---|---|
| `h1` | `signIn` (reused) | Se connecter |
| Notice, ended while reading | `loginEndedRead` | Votre session est terminée. Reconnectez-vous pour revenir à votre page. |
| Notice, ended while saving | `loginEndedWrite` | Votre session est terminée et votre dernière action n’a pas été enregistrée. Reconnectez-vous pour la refaire. |
| Email label | `email` (reused) | E-mail |
| Password label | `password` (reused) | Mot de passe |
| Show / Hide, visible | `show` / `hide` | Afficher / Masquer |
| Show / Hide, accessible name | `showPassword` / `hidePassword` | Afficher le mot de passe / Masquer le mot de passe |
| Caps lock hint | `capsLockOn` | Les majuscules sont verrouillées. |
| Button | `signIn` (reused) | Se connecter |
| Button, busy | `signingIn` | Connexion… |
| Slow, after 5 s | `loginSlow` | La connexion prend plus de temps que d’habitude. Patientez. |
| Help | `loginHelp` | Mot de passe oublié, pas de compte ou compte désactivé ? Un collègue peut vous aider dans Réglages > Utilisateurs. |

No placeholders, no helper text under the fields, no links. The picture area and the mark are decorative and have no text.

### After signing in from the dialog
| Slot | Key | French |
|---|---|---|
| Toast, same person only | `loginNotSaved` | Votre dernière action n’a pas été enregistrée. Refaites-la. |

## System messages

| Case | Where | Key | French |
|---|---|---|---|
| Email empty | Under email | `loginEmailRequired` | Saisissez votre e-mail. |
| Email malformed | Under email | `loginEmailInvalid` | Saisissez un e-mail complet, par exemple nom@example.com. |
| Password empty | Under password | `loginPasswordRequired` | Saisissez votre mot de passe. |
| `bad_credentials` | Form error | `err_bad_credentials` (reused, unchanged) | E-mail ou mot de passe incorrect. |
| `too_many_attempts` | Form error | `err_too_many_attempts` (reworded) | Trop d’essais avec cet e-mail ou depuis ce réseau. Attendez jusqu’à 15 minutes, puis réessayez. |
| `network` | Form error | `loginOffline` | Impossible de joindre l’application. Vérifiez la connexion, puis réessayez. |
| `server` or any other code | Form error | `loginServer` | L’application a un problème. Votre mot de passe n’est pas en cause. Réessayez dans un instant. |
| Refused save, seen after signing in again | Inline in the form or dialog that was saving | `err_unauthenticated` (reworded) | Rien n’a changé, car la session était terminée. Réessayez. |

There is no empty state, success message or destructive confirmation on this screen. Success is the app opening.

## Accessibility strings

| Element | String |
|---|---|
| Language select | `aria-label={t('language')}` |
| Show/Hide button | `aria-label={t(shown ? 'hidePassword' : 'showPassword')}`. Each name starts with the visible word in all three languages (WCAG 2.5.3). No `aria-pressed` |
| Dialog | `aria-labelledby` pointing to the `h1` |
| `role="status"` region | `signingIn`, then `loginSlow`; `capsLockOn` |
| `role="alert"` region | The four form errors |
| Mark, picture | `aria-hidden="true"`, no alt text |

## Ready to paste (`src/lib/i18n.ts`)

`\u00a0` is a non-breaking space. Keep it as written.

Replace the existing lines `noAccount`, `err_too_many_attempts` and `err_unauthenticated`, and add the rest in the `// login` block.

```ts
  loginTitle: ['Se connecter – {app}', 'Sign in – {app}', 'Iniciar sesión – {app}'],
  signingIn: ['Connexion…', 'Signing in…', 'Iniciando sesión…'],
  show: ['Afficher', 'Show', 'Mostrar'],
  hide: ['Masquer', 'Hide', 'Ocultar'],
  showPassword: ['Afficher le mot de passe', 'Show password', 'Mostrar contraseña'],
  hidePassword: ['Masquer le mot de passe', 'Hide password', 'Ocultar contraseña'],
  capsLockOn: ['Les majuscules sont verrouillées.', 'Caps Lock is on.', 'El bloqueo de mayúsculas está activado.'],
  loginSlow: ['La connexion prend plus de temps que d’habitude. Patientez.', 'This is taking longer than usual. Please wait.', 'Está tardando más de lo habitual. Espere.'],
  loginHelp: ['Mot de passe oublié, pas de compte ou compte désactivé\u00a0? Un collègue peut vous aider dans Réglages\u00a0> Utilisateurs.', 'Forgotten password, no account or account deactivated? A colleague can help in Settings\u00a0> Users.', '¿Olvidó la contraseña, no tiene cuenta o está desactivada? Un compañero puede ayudarle en Ajustes\u00a0> Usuarios.'],
  loginEndedRead: ['Votre session est terminée. Reconnectez-vous pour revenir à votre page.', 'Your session ended. Sign in to return to your page.', 'Su sesión ha terminado. Inicie sesión para volver a su página.'],
  loginEndedWrite: ['Votre session est terminée et votre dernière action n’a pas été enregistrée. Reconnectez-vous pour la refaire.', 'Your session ended and your last action was not saved. Sign in to do it again.', 'Su sesión ha terminado y su última acción no se guardó. Inicie sesión para repetirla.'],
  loginNotSaved: ['Votre dernière action n’a pas été enregistrée. Refaites-la.', 'Your last action was not saved. Do it again.', 'Su última acción no se guardó. Repítala.'],
  loginEmailRequired: ['Saisissez votre e-mail.', 'Enter your email.', 'Introduzca su correo electrónico.'],
  loginEmailInvalid: ['Saisissez un e-mail complet, par exemple nom@example.com.', 'Enter a full email, like name@example.com.', 'Introduzca un correo completo, por ejemplo nombre@example.com.'],
  loginPasswordRequired: ['Saisissez votre mot de passe.', 'Enter your password.', 'Introduzca su contraseña.'],
  loginOffline: ['Impossible de joindre l’application. Vérifiez la connexion, puis réessayez.', 'Cannot reach the app. Check the connection and try again.', 'No se puede conectar con la aplicación. Compruebe la conexión e inténtelo de nuevo.'],
  loginServer: ['L’application a un problème. Votre mot de passe n’est pas en cause. Réessayez dans un instant.', 'The app has a problem. It is not your password. Try again shortly.', 'La aplicación tiene un problema. No es por su contraseña. Inténtelo en un momento.'],

  err_too_many_attempts: ['Trop d’essais avec cet e-mail ou depuis ce réseau. Attendez jusqu’à 15 minutes, puis réessayez.', 'Too many attempts for this email or from this network. Wait up to 15 minutes, then try again.', 'Demasiados intentos con este correo o desde esta red. Espere hasta 15 minutos y vuelva a intentarlo.'],
  err_unauthenticated: ['Rien n’a changé, car la session était terminée. Réessayez.', 'Nothing changed because the session had ended. Try again.', 'No se cambió nada porque la sesión había terminado. Inténtelo de nuevo.'],
```

## Existing keys

| Key | Status | Note |
|---|---|---|
| `appName`, `signIn`, `email`, `password`, `language` | Reused | Unchanged |
| `err_bad_credentials` | Reused | Unchanged |
| `err_too_many_attempts` | Reworded | Only the login request returns this code |
| `err_unauthenticated` | Reworded | See below |
| `err_network`, `err_server` | Unchanged, not used by the login | Still used by the rest of the app |
| `noAccount` | No longer used | Delete; `Login.tsx` is its only user. Replaced by `loginHelp` |

### `err_unauthenticated`, other uses
`errorText` can show it in `Dialog` (`components/ui.tsx`), the new entry row (`Entries.tsx`), adding a fabric, the Settings forms, the load errors of History, Reports and the report editor, and the `Root` error screen. `fail()` in `app.tsx` already skips it.

With `ia.md` applied, only the save paths stay visible: the pages stay mounted under the login and the line is read after signing in. On reads, the pages are replaced. The new text says "nothing changed" rather than "not saved" because a dialog can also delete or restore.

This depends on `ia.md` being built. On today's code, the two `Root` handlers could still show it on an error page, which the planned fix removes.

### `err_network`, other uses
The same places, plus `fail()` toasts. "Rien n’a été enregistré" is right after a failed save, so leave the key alone. It reads oddly after a failed load, including when the app is opened offline. For that last case, `Root` can show `loginOffline` when the code is `network` (optional, front-end).

## Notes for front-end

- Store the error key or code, not the translated text, so it follows a language change.
- Choose the login's error key from the code: `bad_credentials` and `too_many_attempts` use `err_*`, `network` uses `loginOffline`, everything else `loginServer`. Do not use `errorText` for the last two.
- `loginNotSaved` needs about 8 s on screen. The current toast gives 3 s unless it has an action or is marked `bad`.
- `loginTitle` must give way to `appName` again after sign-in, including when the dialog closes.
- Let the help text, notices and errors wrap. French and Spanish run longer than English.
