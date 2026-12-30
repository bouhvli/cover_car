# Brief: login screen redesign

Mode: department. Scope: **one screen** (the login), all its states, in an app that already exists.

## Request
"Redesign the login interface." No reason or reference was given. The user speaks to us in English; the app opens in French by default.

## The product
Internal web app that records fabric scrap (NOK, in linear metres) from cutting car seat covers. Users type entries
(date, OF = production order, fabric reference, quantity), read a dashboard and an analysis, and build PDF reports.
Project "AUDI 310" is the first one. The app is hosted on Vercel, used on desktop and phone.

## Who signs in
Staff who already have an account: production, quality, supervisors. One user type, all with the same rights. Accounts are created
by a colleague in Settings. **There is no public sign-up and no password reset by email** (no email service). A colleague
can set a new password for them in Settings > Users.

## The one success action
Sign in, first try, in a few seconds, then get on with entering scrap.

## What exists today
- `src/pages/Login.tsx`, styles in `src/styles.css` (section "login"), strings in `src/lib/i18n.ts` as `key: [fr, en, es]`.
- Screenshots of the current screen: `.ux-forge/login/screenshots/before/`.
- Two columns: a small form on a pale page, and a large dark panel with a flat drawing of a fabric roll with one mustard band and a tape.

Weaknesses the Director sees: the drawing is abstract and says nothing about the product; no mark or identity next to the form;
the form floats without anchoring; on the phone the drawing takes the top 120px for nothing; no show-password control; the
button only fades while signing in; the "no account" line does not help someone who forgot their password; the user is not
told why they are back on the login after a session expired; the language switch sits below everything.

## Real behaviour to design for
| Case | Server answer |
|---|---|
| Wrong email or password, or deactivated account (never told apart) | `bad_credentials` |
| 8 failures for the same email and address in 15 minutes | `too_many_attempts` (429) |
| No network | `network` |
| Server fault | `server` |
| Success | the app opens on the page of the current URL, in the user's saved language |
| Session expired while working | the login replaces the page. The URL is kept, so signing in returns to the same page. No message today |
| Signed out on purpose | same screen |

Sessions last on the device; there is no "remember me" option, so do not add one.

## Constraints
- **Keep the brand.** Graphite `#444649` / `#252628` and mustard `#e5b93f` come from the client's own workbook. Mustard marks one thing: the main action
  or the most scrapped fabric. Amber text `#8a5f00`, danger `#b3261e`. Barlow and Barlow Semi Condensed (self-hosted). Radius 4px. Existing tokens are in `:root` of `src/styles.css`.
- **The app has a light theme only** (`color-scheme: light`). Do not design a dark theme.
- React 19 + TypeScript + plain CSS. **No new dependency, no image or font download.** Drawings are inline SVG or CSS.
- Three languages: French (default), English, Spanish. French and Spanish are longer than English.
- WCAG 2.2 AA. Works at 320px and at 200% zoom, with password managers and paste.
- The login code is loaded before the app, so keep it light.
- **Honest only:** no invented figures, customers, testimonials, certifications, or client logos. Do not use Audi's logo or name as decoration.
  Nothing on the login may reveal data from the database, since the visitor is not signed in.
- No feature that needs the server to change (no email reset, no SSO, no sign-up).

## For anyone running things
- Local app on a private test database: http://localhost:5180/ (already running). Test account: `admin@example.com`, password in `src`/`server` is not needed for the login screen itself.
- **Never read or print `.env`, never connect to Neon, never run `npm run dev` or `db:setup`.** Do not stop processes you did not start.
- Node is at `C:\Program Files\nodejs` and is not on PATH.
- At most 7 wrong sign-ins per 15 minutes, or you lock the test account out for everyone.

## Decisions after discovery (Director)
1. `ia.md` is the structure. Where it differs from `research.md`, `ia.md` wins.
2. Session ended while saving: login over the app in a full-window opaque dialog, so typed work survives. Ended while reading: the login replaces the page.
3. Email is prefilled only after an ended session in the same tab, from memory. Never stored, never after a sign-out.
4. A wrong password stays in the field, selected.
5. The defect where an ended session shows an error page when switching project is fixed with this work.
6. Not in this work, reported to the user instead: signing out while offline, the 40-failures-per-address block, the fixed 7-day session.

## Assumptions
- The user wants a more considered and useful login in the same brand, not a rebrand.
- Text direction, wording and structure are free to change.
