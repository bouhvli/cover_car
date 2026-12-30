# Build notes

## Files
- `src/pages/Login.tsx`: the screen, its states, the drawing. Page or full-window dialog.
- `src/styles.css`: section "login", `--field-line` in `:root`, `login-spin` keyframes at the end.
- `src/app.tsx` (`Root`): `ended`, `active`, `failLoad`, page title, `login` element.
- `src/lib/api.ts`: tells the callback whether a save was refused. `src/lib/i18n.ts`: strings from `copy.md`. `src/components/ui.tsx`: `Mark`, `info` icon.

## Checked in Edge (local test database), all passing
320, 390, 720x450 (200% zoom of 1440x900), 768, 900, 1024, 1440, 1920 in fr, es, en: no sideways scroll, nothing cut. Button ends at 336px on phones, 434px with the "read" notice at 320.
Empty, malformed, busy, slow, wrong, too many, offline, server, caps lock, show/hide, tab order, Enter, Escape, language change with an error, title.
Ended while saving (new entry, and with an app dialog open), as the same and as another person; ended while reading (project switch); signed out on purpose.
`tsc` clean. The kit's contrast script was run on the direction's pairs.

## Differences from the spec
- `h1`, email and password in the flow of `ia.md`; the spinner without motion is a dotted ring, not three dots.
- The pieces on the right run past the edge of the drawing instead of stopping before it.
- `document.title` uses an en dash, as in `copy.md`.
- The app opened offline now says `loginOffline` instead of "nothing was saved".

## After the reviews (one round)
Applied: critique 1 to 5 and its polish item; accessibility F1 and R1 to R7. Critique 3 touches the new row of Entries (`vertical-align: top`), because the longer session text made the misalignment worse.
Then checked: 1366x650 and 1920x950, long Spanish errors at 320 and 390, "ended while saving" at 320 (button ends at 454px), text spacing at 320, forced colours and reduced motion as emulated by Edge, focus in the app's own dialog. The reviewers did not re-review; their verdict failures were fixed and tested here.

## Not checked
Screen readers (F1 is fixed in code, not heard), a real phone and its keyboard, Safari and Firefox, a real Windows contrast theme, password managers.

## Screenshots: `screenshots/after/`
`rest-{320,390,720,768,900,1024,1440,1920}`, `state-{empty,busy,slow,wrong,focus-button}`, `ended-write`, `ended-write-after`, `ended-read`, `ended-read-320` (all .png)

## Language switch, second version (user request)
The native select looked foreign to the drawing. It is now three small lay plan pieces on a hatched strip (FR, EN, ES), the chosen one solid. Native radio buttons underneath: one Tab stop, arrow keys, full names for screen readers and as tooltips. Colours follow the light and dark header; plain boxes in contrast themes. This replaces the select in ia.md and system.md.

Reused in Settings (`LanguageSwitch` in `src/components/ui.tsx`). The project select became `ProjectMenu` in `src/app.tsx`: same pieces on hatched fabric, native popover, full keyboard use. From an open report, the project changes only after the page is really left, so unsaved work is not lost. Screenshots: `.ux-forge/switchers/`.

## Filters (user request)
Dashboard, Entries, Analysis and History share `.filterbar`: 50px pieces with the label inside, on one hatched strip. `PieceSwitch` (`src/components/ui.tsx`) draws every switch: language, week or free dates, project scope, simulator. The ruler under the period is a mouse shortcut for the week list. Open lists use `appearance: base-select` where supported, the browser's own list elsewhere. The Analysis PDF is described in `src/lib/analysisPdf.ts`.

## Fabrics page and centring (user request)
Cards like a book of samples (`.swatches`): the cloth is filled in proportion to the scrap of all time, mustard for the first fabric. Cards keep their place while being edited. Deleting an unused fabric now offers an undo. Every page is centred beside the menu (`.wrap`), and messages too.

## Sign-out (user request)
`Account` in `app.tsx` (`.account`): the name with the sign-out piece sewn under it, on the same fabric as the project switcher. When pointed at, the piece turns white and moves 3px away from the stitching (no movement with reduced motion). On the phone's Plus page the piece is on the right of the name.

## Full width (user request, replaces the centred 1240px block)
`.wrap` has no maximum width: every page fills the space beside the menu. The OF and fabric grid fills its panel, and upright bars get wider on wide charts.

Signing out from a report with unsaved changes asks first (same way as switching project). When the server cannot be reached, the app stays open and says that the session is still open.
