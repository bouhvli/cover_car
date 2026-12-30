# Structure & skeleton: login screen (fabric scrap app)

Grayscale only. Position, order, size and behaviour are decided here; style is open for the Art Director.
Text in the wireframes is working copy; the Writer owns the final strings.
Code facts come from reading the source. Nothing here was run.

## Screen inventory

| Screen | Primary job | Primary action | Entry points |
|---|---|---|---|
| Login, full page | Get into the app | Sign in | First load without a session; signed out on purpose; session ended while **reading** |
| Login, over the app | Get back in without losing typed work | Sign in | Session ended while **saving** |

It is one component and one form. The second row only changes the container (a full-window `<dialog>`) and adds a notice.

## Navigation model

- No navigation, no links, one primary action `[Hick]`. "Forgotten password" is plain text, because there is nowhere to link to.
- The URL never changes. Signing in opens the page of the current URL, as today.
- Help stays directly under the button in every state `[WCAG 3.2.6]`.
- Language is a control in the top right corner `[Jakob]`.

## Content priority

| # | Content | Why here |
|---|---|---|
| 1 | Notice "your session ended", only when true | Answers "why am I here?" before asking for anything `[Norman: evaluation]` |
| 2 | Email, password, **Sign in** | The only job. Labels above fields, all on one left edge |
| 3 | Error, between password and button | Next to what must be corrected and what must be pressed again `[WCAG 3.3.1]` |
| 4 | Help: forgotten password, no account, blocked account | Leads with the forgotten password, the likelier case `[research 2]` |
| 5 | Mark and app name | First in the scan, low weight. Confirms the right app |
| 6 | Language | Top corner, quiet. Must be findable by someone who cannot read the page |
| 7 | Picture area | Decorative, `aria-hidden`, wide screens only. Optional for the Art Director |

**Changes from today**
- `h1` becomes "Sign in". The app name moves to the header, next to the `Mark` already drawn in `src/app.tsx`.
- Language becomes a native `<select>` listing Français, English, Español (`lang` on each option, no flags). The three-button switch is 243px wide in the current screenshots and cannot share a 320px row with the name. Settings already uses a select for language.
- Nothing decorative sits above the form on a phone.

**DOM order = visual order** `[WCAG 2.4.3]`: header (mark, name, language), `h1`, notice, email, password, Show, error, status, button, help, picture.

## Wireframes

### Desktop 1440 (picture area from 900px up)
```
+-----------------------------------------------+--------------------------------+
| [mark] Suivi des rebuts tissu    [Français v] |                                |
|                                               |                                |
|        Se connecter                      h1   |      picture area              |
|                                               |      (Art Director)            |
|        E-mail                                 |                                |
|        [________________________________]     |      decorative,               |
|        Mot de passe                           |      no data, no claims        |
|        [_____________________|_Afficher_]     |                                |
|                                               |                                |
|        [         Se connecter           ]  <- primary                          |
|                                               |                                |
|        Mot de passe oublié ou pas de compte ? |                                |
|        Un collègue peut vous aider dans       |                                |
|        Réglages > Utilisateurs.               |                                |
+-----------------------------------------------+--------------------------------+
Form column 360-400px wide. The header and the form share one left edge, so the form is anchored.
```

### Desktop, session ended while saving, then a wrong password
```
| [mark] Suivi des rebuts tissu    [Français v] |
|        Se connecter                           |
|        +------------------------------------+ |
|        | i  Votre session est terminée.     | |  <- notice: neutral, not an error
|        |    Votre dernière action n'a pas   | |
|        |    été enregistrée. Reconnectez-   | |
|        |    vous pour la refaire.           | |
|        +------------------------------------+ |
|        E-mail                                 |
|        [marie@example.com_______________]     |  <- prefilled, editable
|        Mot de passe                           |
|        [**********___________|_Afficher_]     |  <- focus, text selected
|        !  E-mail ou mot de passe incorrect.   |  <- error: icon + text
|        [         Se connecter           ]     |
|        Mot de passe oublié ... (help)         |
```

### Tablet 768 (below 900px: one column, no split)
```
+------------------------------------------------------------+
| [mark] Suivi des rebuts tissu                 [Français v] |
|                                                            |
|              Se connecter                                  |
|              E-mail                                        |
|              [______________________________]              |
|              Mot de passe                                  |
|              [___________________|_Afficher_]              |
|              [        Se connecter          ]              |
|              Mot de passe oublié ou pas de compte ? ...    |
|                                                            |
+------------------------------------------------------------+
Form max 400px, centred, starting about 15% down. Today's split leaves the form 317px and gives the rest to the drawing.
```

### Phone 320 (same structure up to about 480px)
```
+--------------------------------+
| [mark] Suivi des   [Français v]|  name wraps, select does not
|        rebuts tissu            |
| Se connecter                   |
| E-mail                         |
| [____________________________] |
| Mot de passe                   |
| [__________________|_Afficher] |
| [       Se connecter         ] |  <- bottom edge within 360px of the top
| Mot de passe oublié ou pas de  |
| compte ? Un collègue peut vous |
| aider dans Réglages >          |
| Utilisateurs.                  |
+--------------------------------+
16px side margins, 48px fields and button, 44px minimum for Show and language.
With the session notice, the bottom of the button stays within 460px.
```

**Layout rules**
- Start from the top and scroll if needed. Never centre in a way that clips the top on short windows, landscape phones or 200% zoom `[WCAG 1.4.10]`.
- No fixed heights on text containers `[WCAG 1.4.12]`. French and Spanish wrap, never truncate.
- With the phone keyboard open, both fields must stay visible. The button may be covered, so the keyboard's own key submits (`enterKeyHint="next"` on email, `"go"` on password).
- **Nothing above the button may change height when a field loses focus.** Otherwise the button moves between press and release and the click is lost. This is why there is no check on blur.

## Telling "session ended" from "first visit" and "signed out"

All three can be told apart from what the client already knows. No server change and nothing stored.

| Case | What the code sees | Someone was signed in in this tab? | Result |
|---|---|---|---|
| First visit, reload, reopened tab | `GET /auth/me` answers `unauthenticated` | No | `ended = ''`, no notice |
| Signed out on purpose | `POST /auth/logout` answers 200, then `setUser(null)`. **No `unauthenticated` is involved** | Yes, but the callback is never called | `ended = ''`, no notice |
| Ended while reading | `unauthenticated` on a `GET` | **Yes** | `ended = 'read'` |
| Ended while saving | `unauthenticated` on `POST`, `PATCH` or `DELETE` | **Yes** | `ended = 'write'` |

`whenSignedOut` also fires on first load, so the callback alone is not enough. It needs to know whether a user was present.

```ts
// src/lib/api.ts: pass on whether something was being saved
let onSignedOut = (_write: boolean) => {}
export const whenSignedOut = (fn: (write: boolean) => void) => void (onSignedOut = fn)
if (code === 'unauthenticated') onSignedOut(method !== 'GET')
```
```tsx
// src/app.tsx, Root
const signedIn = useRef(false)
const [ended, setEnded] = useState<'' | 'read' | 'write'>('')

// in setUser:  signedIn.current = !!u;  if (u) setEnded('')

whenSignedOut((write) => {
  if (!signedIn.current) return            // first load, or a late answer after signing out
  setEnded((was) => was || (write ? 'write' : 'read'))
  if (!write) setUser(null)                // on a write, the pages stay mounted
})
// The existing /auth/me rejection handler already calls setUser(null) on first load.
```

A ref is needed because the callback is registered once and would otherwise see an old `user`. Several requests failing together are safe: the first reason is kept.

**After a reload or reopened tab** no notice appears. No work was interrupted, so there is nothing to explain. Research suggests a `localStorage` flag for this case. I leave it out; it can be added later without changing the design.

**Never say "expired" or "inactivity".** The session has a fixed 7-day life that use does not extend. It also ends when a colleague changes the person's password or deactivates the account. Say "ended".

### Existing defect that hides the login (must be fixed with this)

In `Root`, loading `/projects` and `/projects/:id/data` calls `setError(codeOf(e))` for every failure, including `unauthenticated`. The error screen is returned before the login. So if the session ends when someone **switches project**, they get an error page with "Try again" instead of the login, and the reload loses the reason.
Fix: ignore `unauthenticated` in those two handlers.

## Work in progress

**What is lost today** when the session ends:

| Place | Lost |
|---|---|
| Entries, new row | OF, fabric and quantity just typed. Pressing Add is what discovers the ended session |
| Entries, edited cell | The new value |
| Report editor | Every unsaved change to the report |
| Open dialogs | The fields typed |

**Decision: when a save is refused, keep the app mounted and open the login over it.** Typed work stays where it is, with no per-form code and nothing written to browser storage.

- **Ended while saving:** the login opens in a full-window, opaque `<dialog>` with `showModal()`. The pages stay underneath, inert and not visible.
- **Ended while reading:** the login replaces the page, as today. Reads happen when a page opens or a filter changes, so nothing typed is at risk. Signing in reloads the page at the same URL.

**After signing in from the dialog**

| Who signs in | Result |
|---|---|
| Same person (`u.id` equals the current `user.id`) | Dialog closes. Page and typed values are intact. Toast: "Your last action was not saved. Do it again." |
| Someone else | The previous person's work must not carry over. Clear projects and data (`setUser(null)`, then `setUser(u)`), which unmounts every page. No toast |

- **Do not resend automatically.** The person checks and presses Add or Save again. Repeating is safe: the server checks the session before doing anything, so a refused save changed nothing.
- **An edited cell is the exception.** `Cell` puts the old value back when a save fails, so that one value must be retyped. The toast covers this.
- `err_unauthenticated` is still written inline under the dialog by `NewRow` and `Dialog`, and is read only after signing in again. Reword it to make sense then: "The session had ended, this was not saved. Try again."
- Only promise what is true: "your last action was not saved". Do not promise "everything was kept".

**If the Director prefers the smallest change:** always replace the page, and say in the notice that the last action was not saved. This costs people their report edits about once a week per device, so I do not recommend it.

## Flows

**Sign in, happy path**
1. The screen opens with focus on email, or on password if the email is prefilled.
2. The password manager fills both fields, or the person types or pastes.
3. Enter in either field, or the button, submits.
4. The button reads "Signing in…". The language of the account is applied and the page of the URL opens.

**Unhappy paths**
1. Empty or malformed field: stopped before any request, message under the field.
2. Wrong credentials: generic message, both values kept, password selected.
3. Too many attempts: wait up to 15 minutes. The button stays usable.
4. No network or server fault: values kept, same button to try again.
5. Forgotten password, no account, deactivated: the help text, always visible.
6. Session ended: see the sections above.
7. App opened offline: `Root` shows its own error screen with "Try again", so the login is never reached. Keep it, but its text says "nothing was saved", which makes no sense there.

## State matrix

Focus = where keyboard focus is once the state appears. SR = what a screen reader must announce.

| State | Trigger | On screen | Focus | SR |
|---|---|---|---|---|
| **First visit** | No session on load | Empty form, help, no notice | Email | Page title "Sign in, [app name]", then the email label |
| **Returning, new tab** | Same as first visit; the client cannot tell | Same. The browser may autofill | Email | Same |
| **Typing** | Input | That field's own error clears. A form error stays until the next submit | Unchanged | Nothing |
| **Password shown** | Show button | Text visible, button reads "Hide". Hidden again on submit | Stays in the field with a pointer; on the button with the keyboard | New button name |
| **Caps lock on** | Key pressed in password while on | Hint under the password. Clears when a key press reports it off, **not on blur** | Unchanged | Hint, politely |
| **Empty submit** | Email or password empty | Message under each empty field. No request | First field in error | First message |
| **Malformed email** | `validity.typeMismatch` | Message under email, with an example of the format | Email | Message |
| **Submitting** | Valid submit | Button reads "Signing in…" with an activity sign, same width. Old errors cleared | Unchanged | "Signing in…", politely |
| **Slow** | 5 s without an answer | Adds "This is taking longer than usual. Please wait." | Unchanged | Same text, politely |
| **Wrong credentials** | `bad_credentials` | Form error. Neither field is marked red, since we do not know which is wrong | Password, content selected | Error |
| **Too many attempts** | `too_many_attempts` | "Too many attempts from this account or network. Wait up to 15 minutes." No countdown | Unchanged | Error |
| **Offline** | `network` | "Cannot reach the app. Check the connection and try again." | Unchanged | Error |
| **Server fault** | `server` or any other code | "The app has a problem. It is not your password. Try again shortly." | Unchanged | Error |
| **Ended while reading** | `ended = 'read'` | Notice: session ended, sign in to return to your page. Email prefilled | Password | Label, then the notice as its description |
| **Ended while saving** | `ended = 'write'` | Notice adds that the last action was not saved. Email prefilled. Login in the dialog | Password | Dialog name, label, then the notice |
| **Signed out on purpose** | Logout answered 200 | Same as first visit. No notice, no prefilled email | Email | Title and email label |
| **Success** | 200 | Button stays "Signing in…" until the page opens | Full page: top of the document. Dialog: back where it was | Dialog: the toast |

**Details that matter**
- **Lockout:** the server blocks after 8 failures for one email and address, but also after 40 from one address. Someone may see it on their first try because of colleagues on the same network, so the text must not blame them. A different email may still work, so do not disable the form. Refused attempts do not extend the wait. A new password set by a colleague does not lift it.
- **Notice and error together:** both stay. The notice does not turn into an error and does not disappear after a failed attempt.
- **Prefilled email:** taken from memory, only after an ended session in the same tab, never stored, never after signing out. It avoids retyping `[WCAG 3.3.7]` and shows whose unsaved work is waiting. Research advises against prefilling because devices may be shared; that risk is small here, since this person's session was on screen a moment earlier. To drop it, leave the field empty and focus email.
- **Store the error code, not its text.** Today the translated text is stored, so changing language leaves the error in the old one. Typed values must also survive a language change.

## Interaction specs

**Keyboard**
- Tab order: language, email, password, Show, Sign in. Shift+Tab from email reaches language.
- Enter submits from email or password. Space or Enter works on Show.
- Full page: Escape does nothing. Dialog: Escape must not close it. Cancel the `cancel` event, and reopen if the browser closes it anyway.

**Form**
- `noValidate` with our own messages. The browser's bubbles follow the browser language, not the app's.
- Validate on submit only. Trim the email. Do not set `maxLength` on password: it would silently cut a pasted one.
- Keep `name`, `type="email"`, `autoComplete="username"` and `"current-password"`. Add stable `id`s. Password also gets `autoCapitalize="none"` and `spellCheck={false}`, needed while it is shown.
- Use `<label htmlFor>`. The Show button must not sit inside the password label, or it becomes part of the field's name.

**Show password**
- `type="button"`, visible text "Show" / "Hide", accessible name "Show password" / "Hide password" `[WCAG 2.5.3]`. The name changes, so do not also use `aria-pressed`.
- `preventDefault` on `mousedown` keeps focus and the cursor in the field, and the phone keyboard open.

**Sign in button**
- While busy use `aria-disabled="true"` and ignore further submits. The current `disabled` can drop keyboard focus.
- Keep full contrast while busy. The changed label carries the state, not fading.

**Announcements**
- Two regions, present and empty from the first render: `role="alert"` for form errors, `role="status"` for "Signing in…", slow and caps lock.
- Clear the alert at each submit, so the same error is announced again.
- Field errors: `aria-invalid` and `aria-describedby` on the field. The first one also has `role="alert"`, because focus may already be in that field and would not announce it.
- Notice: static text linked to the password with `aria-describedby`. A live region already filled when it appears is not announced reliably.

**Dialog**
- Name it from the `h1`. Render the login without its own `<main>`, since the app already has one.
- Call `showModal()` first, then focus the password explicitly. Otherwise the browser focuses the first control, which is language.
- On success call `close()` before removing the dialog, so the browser returns focus. If focus ends on `body`, move it to `#main`.
- If one of the app's own dialogs is open, the login opens above it and leaves it open.

**Caps lock**
- Worth including: passwords are case-sensitive and failures lead to a lockout. Read `getModifierState('CapsLock')` on key down and key up. No hint before the first key.

**Page title**
- "Sign in, [app name]" on the login, the app name once inside `[WCAG 2.4.2]`.

**Destructive actions:** none on this screen. No drag.

## Strings the Writer must supply (fr, en, es)

| Slot | Must say |
|---|---|
| `h1`, button, busy button | Sign in / Sign in / Signing in… |
| Show, Hide, with full accessible names | Visible word included in the name |
| Help | Forgotten password, no account or blocked account: a colleague can help in Settings > Users |
| Notice, reading / saving | Session ended, plus return to the page / last action not saved |
| Toast after signing in again | Last action not saved, do it again |
| Email empty, email malformed, password empty | What to do |
| Wrong credentials, lockout, network, server | As in the state matrix. The network text must be new: `err_network` says "nothing was saved" |
| Slow, caps lock | One short sentence each |
| `err_unauthenticated` | Reworded for reading after signing in again |

## Files affected

| File | Change |
|---|---|
| `src/pages/Login.tsx`, `src/styles.css` (login section), `src/lib/i18n.ts` | The redesign |
| `src/lib/api.ts` | Pass read or write to the callback |
| `src/app.tsx`, `Root` | `ended`, the dialog, the two error handlers, the page title |

## Acceptance checks

1. Type a new entry, delete the session cookie in the browser tools, press Add, sign in: the row still holds its values and the toast appears.
2. Same with an unsaved report edit, and with a dialog open.
3. Delete the cookie, then switch project: the login appears with the notice, not the error page.
4. First load, reload and deliberate sign-out: no notice, no prefilled email.
5. In check 1, sign in as another person: nothing typed by the first one remains.
6. 320px, 200% zoom, French and Spanish, every state: no horizontal scroll and nothing cut.
7. Change language with an error showing: the error is translated and typed values stay.
8. Whole flow with the keyboard only, then with a screen reader.

## Assumptions

- Losing typed work matters more than fully removing the page when a save is refused. The data stays in that tab's memory, hidden, until someone signs in or the tab closes.
- The 5 s "slow" threshold and the 360px and 460px limits are design targets, not measurements.
- A shared or blocked network address is possible at the site; nobody has confirmed it.

## For other roles

- **Director: sign-out offline is not a sign-out.** Both sign-out buttons call `setUser(null)` even if the request fails. The person sees the login while the cookie still works, so a reload lets the next person in. Suggested fix: stay in the app and show the error unless logout succeeded.
- **Director: signing out with unsaved report edits** discards them without a warning. Outside this screen.
- **Director: chosen language is overridden.** After signing in, the account's saved language replaces the one picked on the login. This matches the brief but may surprise people.
- **Director: baseline screenshot.** `screenshots/before/390x844-light.png` shows "Loading…", not the login. `390x844-dark.png` shows the real one.
- **Art Director:** the picture area is optional and must work when absent. Mustard goes to the Sign in button only. The notice must look different from the error without relying on colour.
