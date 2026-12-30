# Accessibility review: login screen (WCAG 2.2 AA)          VERDICT: FIX REQUIRED (one item)

## Summary

- No confirmed failure of an A or AA criterion on the login screen itself.
- One probable failure of 4.1.3 on the message shown after signing in from the dialog (F1). It is inferred from the code and has not been heard in a screen reader. The verdict rests on this item only.
- Recommendations: 7 (none is a failure of a criterion).
- Method: reading of the code, hand-calculated contrast, and these screenshots from `screenshots/after/`: rest-320, rest-720, rest-900, rest-1440, state-empty, state-wrong, state-busy, state-slow, state-focus-button, ended-read-320, ended-write, ended-write-after.
- Not run (no command or browser tool in this role): `contrast.mjs`, the app at localhost:5180, keyboard tabbing, text-spacing injection, forced colours, axe or Lighthouse. Screenshots were not retaken.
- EAA: this is an internal staff tool, so the Act (consumer products and services) is unlikely to apply. This is not legal advice.

## Failures (one, probable)

### F1 [Serious, probable] The "not saved" message may not be announced — WCAG 2.2 4.1.3 Status Messages (AA)
Where: `src/styles.css:221`, `src/app.tsx:169-171`, `src/app.tsx:196-203`. Screen: after signing in from the full-window dialog as the same person.

Evidence: `.toasts:empty { display: none; }` removes the empty `role="status"` region from the accessibility tree. The region and its text then appear together, in the same commit that closes the modal dialog (until then the region was also inert). Screen readers often miss a live region that appears this way. The toast goes after 8 s (`app.tsx:100`). A refused new entry or app dialog keeps an inline error, but by the design notes (`ia.md`) an edited table cell reverts to its old value, so there the toast is the only explanation.

Fix:
1. Delete `src/styles.css:221`. An empty `div` takes no space, since `.toast` is `position: fixed`.
2. In `src/app.tsx:171`, send the text after the dialog has closed:
```tsx
setTimeout(() => toast({ text: translator(u.lang)('loginNotSaved'), long: true }), 150)
```
Then check with NVDA.

## Recommendations (not failures)

### R1 [Minor] Keep `role="alert"` stable on the password error
Where: `src/pages/Login.tsx:149`.
When both fields are empty, only the email error is an alert. The password error is linked to its field (3.3.1 is met) but is not announced on submit. Its `role` is also added later, when the user types in email and that error clears, which may announce the password error in mid-typing (not tested).
Fix:
```tsx
{errors.password && <p className="error" id="login-password-error" role="alert">{t(errors.password)}</p>}
```

### R2 [Minor] Link the form error to the password, and read errors before the notice
Where: `src/pages/Login.tsx:140` and `:153`.
After "wrong email or password" the alert speaks once, and returning to the field does not repeat it. After an ended session the long notice is read before any field error.
Fix:
```tsx
aria-describedby={describe(errors.password && 'login-password-error', errors.form && 'login-form-error', ended && 'login-notice')}
...
<div role="alert">{errors.form && <p className="login-error" id="login-form-error">...
```

### R3 [Minor] Focus can be lost when another app dialog is open underneath (related to 2.4.3)
Where: `src/pages/Login.tsx:72`; causes at `src/pages/Entries.tsx:261` and `src/components/ui.tsx:158` (`disabled={busy}` drops focus before the login opens).
`#main` is inert behind an open app dialog, so focusing it does nothing and focus stays on `body`. On the Entries row, focus goes to `#main` and the user loses their place.
Fix:
```ts
if (document.activeElement === document.body)
  (document.querySelector<HTMLElement>('dialog[open] :is(input, select, textarea, button)') ?? document.getElementById('main'))?.focus({ preventScroll: true })
```
To keep the place on the row, use `aria-disabled` with a guard on those two buttons, as the login does.

### R4 [Minor] Refocus the password if the browser forces the dialog closed
Where: `src/pages/Login.tsx:172`. A forced close (for example a repeated Android back gesture; not tested) reopens the dialog with focus on the language select.
```tsx
onClose={() => { const d = dialog.current; if (d && !d.open) { d.showModal(); password.current?.focus() } }}
```

### R5 [Minor] Forced colours: the notice icon may keep its graphite colour
Where: `src/styles.css:255`. An explicit `color` on an `svg` is normally not replaced in Chromium's forced-colours mode, so it may be faint on a black theme. The icon is decorative and the text carries the meaning. Add inside the block at `:280`:
```css
.login-notice svg { color: CanvasText; }
```

### R6 [Minor] Use unitless line heights
Where: `src/styles.css:241, 245, 252, 253, 260`. Pixel line heights can overlap when a browser minimum font size enlarges the text. The 1.4.12 override is not affected. Replace `20px` with `1.43` and `21px` with `1.5`.

### R7 [Minor] Root states around the login
- `index.html:9`: the title is English under `lang="fr"` until the app mounts. Use `<title>Suivi des rebuts tissu</title>`.
- `src/app.tsx:159-162`: the load-error screen has no `main` landmark or heading, and its alert wraps the button. Use `<main className="empty"><p role="alert">…</p><button …/></main>`.

## Checked and met (by code and screenshots)

| Area | Result |
|---|---|
| Names, roles, labels (1.3.1, 3.3.2, 4.1.2) | Both inputs have bound labels. Select is named (`Login.tsx:116`). Icons, mark and drawing are hidden from AT. One `h1`. |
| Show/Hide (2.5.3, 4.1.2) | Native `button type="button"`; the name contains the visible word in fr, en and es; no conflicting `aria-pressed`; hidden again on submit. |
| Errors (3.3.1, 3.3.3, 1.4.1) | Text messages; `aria-invalid` and `aria-describedby` on fields; 2px edge plus text, not colour alone. Form alert and status regions exist from first render; the alert is cleared between attempts. |
| Busy (`aria-disabled`) | Button stays focusable, repeat submits are ignored (`Login.tsx:83`), label and status say "signing in". |
| Dialog (2.1.2, 2.4.3, 4.1.2) | `showModal()`, named by the `h1`, focus on password (or email), background inert. Escape is blocked on purpose: signing in is the required way on. On close, focus returns or falls back to `#main` (see R3). |
| Focus order and visibility (2.4.3, 2.4.7, 2.4.11) | Language, email, password, Show, Sign in matches the visual order. 2px outline, white on the dark header. No sticky element covers a control. |
| Target size (2.5.8) | Select 44px high, inputs 48px, Show 88 x 44px, button 48px. |
| Reflow and resize (1.4.4, 1.4.10) | 320px and 720 x 450 screenshots show no clipping or sideways scroll; content scrolls. English and Spanish at these sizes rest on the build notes. |
| Text spacing (1.4.12) | No fixed height on wrapping text; Show's 88px width has room for its longest word by estimate. Not tested. |
| Language (3.1.1, 3.1.2) | `documentElement.lang` follows the choice (`app.tsx:108`); each option has `lang` (`Login.tsx:117`). |
| Title (2.4.2) | "Sign in – app name" on both forms of the login. |
| Motion | Spinner and transitions run only without reduced motion (`styles.css:367-370`). |
| Forced colours | One column, drawing hidden, header edge and 2px invalid edge added; outlines and borders are system-adapted by design. Not tested (see R5). |
| Accessible authentication (3.3.8) | Met: paste not blocked, `autocomplete="username"` and `current-password`, no puzzle or CAPTCHA, show-password available. |
| Input purpose, redundant entry (1.3.5, 3.3.7) | Autocomplete tokens present; email prefilled after an ended session. |

## Contrast table

Calculated by hand with the WCAG 2 formula; the script was not run. Light theme only.

| Pair | Ratio | Needs | Result |
|---|---|---|---|
| ink `#252628` on page `#f4f4f2` (title, labels, focus ring) | 13.75 | 4.5 | pass |
| ink on white (fields, notice, Show, light select) | 15.15 | 4.5 | pass |
| ink on `#ececea` / `#e6e6e2` (Show hover, active) | 12.80 / 12.10 | 4.5 | pass |
| muted `#5d6066` on page (help, field edge) | 5.73 | 4.5 | pass |
| muted on white (field edge) | 6.31 | 3 | pass |
| ink on `#e5b93f` / `#d9ab2b` / `#c99b1c` (button) | 8.18 / 7.08 / 5.91 | 4.5 | pass |
| danger `#b3261e` on page (errors) | 5.94 | 4.5 | pass |
| danger on white (invalid edge) | 6.54 | 3 | pass |
| graphite `#444649` on page / white (notice edge, icon) | 8.60 / 9.47 | 3 | pass |
| white on ink (header, focus ring, toast) | 15.15 | 4.5 | pass |
| white on `#36383b` (dark select) | 11.76 | 4.5 | pass |
| `#8b8e93` on ink / `#36383b` (dark select edge) | 4.61 / 3.58 | 3 | pass |

Not required: button fill against page (1.68, the label identifies it), Show divider, drawing. There are no placeholders.

To confirm with the script (exit code 1 is expected, as the last pair only needs 3):
```powershell
& "C:\Program Files\nodejs\node.exe" "C:\Users\elbou\.claude\plugins\cache\ux-forge\ux-forge\2.0.0\skills\design\scripts\contrast.mjs" "#252628" "#f4f4f2" "#252628" "#ffffff" "#252628" "#ececea" "#252628" "#e6e6e2" "#5d6066" "#f4f4f2" "#5d6066" "#ffffff" "#252628" "#e5b93f" "#252628" "#d9ab2b" "#252628" "#c99b1c" "#b3261e" "#f4f4f2" "#b3261e" "#ffffff" "#444649" "#f4f4f2" "#444649" "#ffffff" "#ffffff" "#252628" "#ffffff" "#36383b" "#8b8e93" "#252628" "#8b8e93" "#36383b"
```

## Not testable here (needs a person)

- NVDA with Firefox or Chrome, and VoiceOver on iOS: F1, field and form errors, the "signing in" and slow messages, caps lock, the dialog's opening announcement, the Show/Hide name change.
- Keyboard run of the dialog, with and without an app dialog underneath.
- Windows contrast themes, text-spacing override, 200% text-only zoom, a real phone keyboard, Safari, password managers.
