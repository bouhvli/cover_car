# System: login, direction A (Lay plan)

Light theme only, plain CSS, hex. New: one `:root` token, seven properties scoped to `.login` (`tokens.css`). Literals `#d9ab2b`, `#ececea`, `#e6e6e2`, `#36383b` already exist in `src/styles.css`.

## Layout and type

| | Below 480px | 480 to 899px | From 900px |
|---|---|---|---|
| Columns | one | one | `minmax(464px, 2fr) 3fr`, picture on the right |
| Header | min-height 56px, `--bar` band, full width | same | min-height 72px, no band, same left and right edges as the form |
| Side margin / form width | 16px / fluid | 24px / max 400px, centred | centred in its column / 384px |
| Header to `h1` | 16px | `clamp(24px, 14vh, 128px)` | same |
| `h1` size, gap below | 1.5rem, 16px | 2rem, 24px | 2rem, 24px |

Content starts at the top and scrolls; never centre vertically. No fixed height on anything holding text.

| Text | Spec |
|---|---|
| `h1` | `--head` 600, line-height 1.15 |
| App name | `--head` 600, 1.05rem / 1.15 (as `.brand`) |
| Field and select text | 1rem, never smaller: iOS zooms in on focus under 16px |
| Sign in / Show | 1rem 600 / 0.9375rem 500 |
| Label | 0.875rem / 20px, 500, 4px above the field |
| Errors | 0.875rem / 20px, 500, `--danger` |
| Notice, caps lock, slow message | 0.875rem / 20px, 400, `--ink` |
| Help | 0.875rem / 21px, 400, `--muted` |

Radius: `--radius` on controls and notice, 2px on Show (4px minus its 2px inset), 0 on header, picture and dialog. No shadows.

## Components and states

Focus everywhere: `:focus-visible`, 2px solid, offset 2px, `--ink`, unless stated.

**Header.** Padding 0 at the side margin; mark 28px, 10px, name, at least 12px, select. The name wraps; the select does not shrink. Text `--bar-ink`.

**Language select.** Native. `width: auto; flex: none; min-height: 44px; padding: 0 8px`, weight 500. The dark and light variants come from the `--bar-*` values, not from a second class.

| State | Dark (below 900px) | Light (from 900px) |
|---|---|---|
| Rest | white on `#36383b`, 1px `--line-strong` | `--ink` on `--surface`, 1px `--field-line` |
| Hover | edge white | edge `--ink` |
| Focus | white ring | `--ink` ring |
| Open, active | drawn by the browser | same |

**Email and password.** `min-height: 48px; padding: 0 12px`, `--surface`, `--ink`, 1px `--field-line`.

| State | Change |
|---|---|
| Hover | edge `--ink` |
| Focus | ring |
| Invalid | existing global rule: 2px `--danger` edge. Focus ring stays `--ink` |
| Autofilled | leave the browser's own colours |
| Busy | no change. Not disabled or faded |
| Disabled, read-only | not used on this screen |

**Show / Hide.** Sits over the password field in a `position: relative` wrapper: `position: absolute; inset: 2px 2px 2px auto; width: 5.5rem`, no padding, 1px `--line` on the left only. Fixed width, so the divider stays put when the word changes. It is 44px high, and the 2px inset keeps the red edge visible all round. The password input gets `padding-right: 6rem`.

| State | Background | |
|---|---|---|
| Rest | transparent | `--ink` text |
| Hover | `#ececea` | |
| Active | `#e6e6e2` | |
| Focus | | ring with offset -3px, so it stays inside the field |

Hide Edge's built-in eye, or there are two controls: `.login input::-ms-reveal { display: none; }`

**Sign in.** Existing `.btn.primary`, plus `width: 100%; min-height: 48px`. Label always `--ink`.

| State | Background | |
|---|---|---|
| Rest | `--mustard` | |
| Hover | `#d9ab2b` | existing 0.12s fade |
| Active | `--press` | border the same colour |
| Focus | | ring; the 2px gap shows the page colour |
| Busy (`aria-disabled`) | `--mustard`, also on hover and press | full contrast, `cursor: default`, spinner, 8px, new label |
| Disabled | | not used. Never apply `.btn:disabled` here, it fades to 50% |

Write press as `:active:not([aria-disabled='true'])`, otherwise it wins over busy.
Spinner: 16px inline SVG, 2px arc, `stroke="currentColor"`, one turn per 900ms, linear. With reduced motion, three still dots in the same 16px. This is the only movement on the screen.

**Messages.** Text and position differ as well as colour.

| Message | Look | Place |
|---|---|---|
| Notice | `--surface` box, 1px `--graphite`, 12px padding, circle "i" 20px in `--graphite`, 8px gap | Under `h1`, then `--gap-field` |
| Field error | text only | 4px under its field |
| Caps lock | text only, `--ink`, so it does not read as an error | 4px under the password, after a field error if both show |
| Form error | no box, triangle "!" 20px in `--danger`, 8px gap | 12px under the password block, 12px above the button (replaces `--gap-action`) |
| Slow | text only | same place as the form error, which is cleared by then |
| Help | text only | `--gap-action` under the button, in every state |

Icons: inline SVG, 2px stroke, `currentColor`, aligned to the first line. Empty live regions must take no space: put gaps on the message, not on the region or a grid `gap`.

**Picture area.** From 900px only, otherwise `display: none`. `--surface`, `overflow: hidden`, `position: sticky; top: 0; height: 100dvh`, so a long form does not rescale it. SVG absolute, `inset: 0`, 100% by 100%.
Two changes to the SVG in `directions.md`: extend the hatched rectangle from x = 856 to 880, past the viewBox, which removes the white strip; and use `xMinYMid slice`, so any cropping happens on the right and the two selvedge lines stay whole. Check the right edge at 900, 1024, 1440 and 1920px for a piece edge landing exactly on it.

**Containers**

| | Full page | Full-window dialog |
|---|---|---|
| Element | `<main class="login">` | `<dialog>` holding `<div class="login">` |
| Size | `min-height: 100dvh` | `inset: 0; width: 100%; height: 100%; max-width: none; max-height: none` |
| Look | `--page` | `--page`, opaque; no border, radius or padding; `::backdrop` also `--page` |
| Scroll | page | `overflow-y: auto; overscroll-behavior: contain` |

Do not set `display` on the `<dialog>`: it would show while closed. Reset `dialog form` padding and gap. Opens and closes without animation.

## Forced colours

`@media (forced-colors: active)`:
- Header below 900px: add `border-bottom: 1px solid`, since the dark band disappears.
- Picture: `display: none`, one column at every width. SVG fills are not adapted and would stay a bright white sheet.
- Invalid field: `border-width: 2px`, because the inner red edge is a `box-shadow` and is removed. Message text carries the meaning.
- No `forced-color-adjust: none`. Field, notice and button borders, focus outlines and `currentColor` icons adapt by themselves. Keep the button's 1px border: it becomes its only edge.

## Contrast

**Calculated by hand with the formula in `contrast.mjs`; the script has not been run** (no command tool in this role). Text needs 4.5, control edges and focus rings 3.

| Pair | Ratio | Needs | Used for |
|---|---|---|---|
| `#252628` on `#f4f4f2` | 13.75 | 4.5 | `h1`, labels, caps lock, slow, focus ring |
| `#252628` on `#ffffff` | 15.15 | 4.5 | fields, light select, notice, Show |
| `#252628` on `#ececea` | 12.80 | 4.5 | Show, hover |
| `#252628` on `#e6e6e2` | 12.10 | 4.5 | Show, active |
| `#5d6066` on `#f4f4f2` | 5.73 | 4.5 | help; field edge against page |
| `#5d6066` on `#ffffff` | 6.31 | 3 | field edge against its fill |
| `#252628` on `#e5b93f` | 8.18 | 4.5 | Sign in, rest and busy |
| `#252628` on `#d9ab2b` | 7.08 | 4.5 | Sign in, hover |
| `#252628` on `#c99b1c` | 5.91 | 4.5 | Sign in, active |
| `#b3261e` on `#f4f4f2` | 5.94 | 4.5 | errors |
| `#b3261e` on `#ffffff` | 6.54 | 3 | invalid edge |
| `#444649` on `#f4f4f2` | 8.60 | 3 | notice edge |
| `#444649` on `#ffffff` | 9.47 | 3 | notice icon |
| `#ffffff` on `#252628` | 15.15 | 4.5 | dark header, its focus ring |
| `#ffffff` on `#36383b` | 11.76 | 4.5 | dark select |
| `#8b8e93` on `#252628` | 4.61 | 3 | dark select edge against band |
| `#8b8e93` on `#36383b` | 3.58 | 3 | dark select edge against its fill |

All meet their threshold. Not required: Sign in's fill on the page (1.68), as its label identifies it; the Show divider (1.37) and the drawing, which are decorative.

To confirm. Exit code 1 is expected, because the last pair is under 4.5 and only needs 3:
```powershell
& "C:\Program Files\nodejs\node.exe" "C:\Users\elbou\.claude\plugins\cache\ux-forge\ux-forge\2.0.0\skills\design\scripts\contrast.mjs" "#252628" "#f4f4f2" "#252628" "#ffffff" "#252628" "#ececea" "#252628" "#e6e6e2" "#5d6066" "#f4f4f2" "#5d6066" "#ffffff" "#252628" "#e5b93f" "#252628" "#d9ab2b" "#252628" "#c99b1c" "#b3261e" "#f4f4f2" "#b3261e" "#ffffff" "#444649" "#f4f4f2" "#444649" "#ffffff" "#ffffff" "#252628" "#ffffff" "#36383b" "#8b8e93" "#252628" "#8b8e93" "#36383b"
```

## Do and don't

- Mustard: Sign in and the mark only. Not on focus, links, notice or drawing.
- Do not use `--line-strong` for an edge on `--page`, or `--amber` for the notice or caps lock.
- When integrating, delete the old `.login` rules, including the three inside `@media (max-width: 760px)`; that block comes later in the file and would win.
