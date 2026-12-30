# Visual directions: login screen

**Status of the numbers.** Nothing here has been rendered. The SVGs are written from coordinates and need a look in the browser. Contrast ratios were calculated by hand with the formula in `KIT/scripts/contrast.mjs`, because this role had no command tool. The script itself still has to be run (command under "Contrast").

## The subject's world

1. **The lay plan (marker):** pattern pieces packed onto the fabric width before cutting.
2. **The skeleton:** the web of fabric still on the table once the pieces are lifted out.
3. **Remnants:** strips too short or too narrow to use, kept or thrown away by length.
4. **Seat cover pieces:** back and cushion inserts, curved bolsters, headrest domes, side panels.
5. **Marks on pieces:** notches for alignment, grain arrows along the roll.

The three directions are three moments of the same fabric: **before the cut, just after it, and what remains.**

| | A. Lay plan | B. Cut-out | C. Remnants |
|---|---|---|---|
| Moment | Before the cut | Just after | What remains |
| Drawn with | Line | Solid mass and empty space | Woven texture |
| Composition | Two clear columns | Form sits inside a cut in the fabric | No panel, strips hang from the top edge |
| Mustard in the drawing | None | None | One narrow strip |
| Phone identity | White header, thin rule | Dark header, as in the app | Notice with a slanted cut edge |

## Shared by all three

**Type.** Existing self-hosted files only, so no font link: Barlow Semi Condensed 600 for `h1` and app name; Barlow 400, 500, 600 for the rest. No 700, it is not loaded. The two are one family at two widths, so they agree in proportion and mood `[fonts: superfamily]`.

**Colour.** The brand hex values stay the source, not converted to `oklch()`. Light theme only.

| Role | Value |
|---|---|
| Page / surface | `--page #f4f4f2` / `--surface #fff` |
| Text / secondary text | `--ink #252628` / `--muted #5d6066` |
| Drawing | `--ink`, `--graphite #444649`, `--line-strong #8b8e93`, `--line #dcdcd8` |
| Action | `--mustard #e5b93f`, hover `#d9ab2b`, label `--ink` |
| Error | `--danger #b3261e` |

**Form, 480px and up**

| Element | Value |
|---|---|
| Form width | 384px in the split layout, 400px max between 480 and 899px |
| Field, button | 48px high, radius 4px, text 16px, field padding 0 12px |
| Field border | 1px `--muted`. **Not `--line-strong`**: about 2.99:1 on the page, just under the 3:1 needed |
| Label | 14px / 20px, weight 500, 4px above the field |
| Show button | Inside the field at the right, 44px high, 15px / 500, `--ink`, 1px `--line` on its left |
| Gaps | field to field 20px, field to button 24px, button to help 24px |
| Help | 14px / 21px `--muted` |
| Focus | 2px `--ink`, offset 2px (white on dark surfaces) |
| Field error | 14px / 500 `--danger` under the field, plus the existing 2px red edge |
| Busy button | Same colours, new label, 16px ring turning once per 900ms. Reduced motion: three still dots |

**Phone, below 480px.** 16px side margins. Header 56px, then 16, `h1` about 30, 16, email 72, 12, password 72, 16, button 48: the button ends at about **338px**, inside the 360px limit in `ia.md`. The session notice at 14px / 20px on four lines adds about 112px: **450px**, inside 460px. No drawing below 900px.

**Icons.** Notice: circle with "i". Error: triangle with "!". 20px, 2px stroke, inline SVG. Shape, position and container all differ, so colour is never the only signal.

---

## A. Lay plan (grounded)

**Idea:** the pieces of a seat cover are packed onto the fabric as tightly as possible, and everything that is not a piece is hatched.

**Style:** Swiss / technical drawing. Takes the strict grid, thin lines and white paper; leaves out dimensions, labels and blueprint blue.

**At 1440**
- Columns `minmax(464px, 2fr) 3fr`: 576px and 864px. Form centred in its column, so 96px each side, and the header shares that edge.
- Header 72px. `h1` starts `clamp(24px, 14vh, 128px)` below it, 32px / 1.15, 24px above the first label.
- Picture on `--surface`. Two thin vertical lines at its left edge are the selvedge, which also separates the columns.

**At 390**
- White 56px header with a 1px `--line` rule below; form on `--page`; `h1` 24px. The quietest of the three.

**Notice and error**
- Notice: white box, 1px `--graphite`, 12px padding, 14px `--ink`.
- Error: no box. Triangle and 14px / 500 `--danger` text, 12px above the button.

**Signature:** the hatching. Only the leftover is shaded, so the eye goes to the waste rather than the pieces.

**Drawing.** One hatched rectangle, then opaque white pieces on top. The gaps need no paths of their own.
```svg
<svg viewBox="0 0 864 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs>
    <pattern id="scrap" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <path d="M0 0V8" stroke="#8b8e93" stroke-width="2"/>
    </pattern>
    <path id="grain" d="M0 0V110M-6 10L0 0L6 10M-6 100L0 110L6 100"/>
  </defs>
  <path fill="url(#scrap)" d="M28 0H856V900H28Z"/>
  <path fill="#fff" stroke="#444649" stroke-width="1.5" d="
    M70-30H270L300 300Q300 330 270 330H70Q40 330 40 300Z
    M284-30H560L530 306Q528 330 504 330H336Q314 330 312 306Z
    M574-30C590 90 560 210 546 330H620C650 220 668 90 652-30Z
    M666-30C682 90 664 220 636 330H712C744 220 760 90 744-30Z
    M770-30H848V96Q848 120 824 120H790Q770 120 770 100Z
    M770 134H848V330H744C758 270 766 200 770 134Z
    M76 344H300L336 600Q338 632 306 632H66Q34 632 40 600Z
    M314 344H622L590 604Q586 632 560 632H378Q354 632 350 604Z
    M636 344H848V430C790 440 760 500 752 632H604C606 590 632 460 636 344Z
    M848 446V632H766C772 520 800 460 848 446Z
    M40 646H560V684H40Z M574 646H848V684H574Z
    M40 698H200V790C200 850 160 870 120 870S40 850 40 790Z
    M214 698H374V790C374 850 334 870 294 870S214 850 214 790Z
    M388 698H548V790C548 850 508 870 468 870S388 850 388 790Z
    M40 884H548V930H40Z M562 698H848V930H600Q574 930 572 900Z"/>
  <g fill="none" stroke="#444649" stroke-width="1.5">
    <path d="M14 0V900M20 0V900M170 330v-9M424 330v-9M583 330v-9M674 330v-9M188 344v9M468 344v9M120 698v9M294 698v9M468 698v9"/>
    <use href="#grain" x="170" y="90"/><use href="#grain" x="424" y="90"/>
    <use href="#grain" x="188" y="430"/><use href="#grain" x="468" y="430"/>
    <use href="#grain" x="710" y="760"/>
  </g>
</svg>
```

**Motion:** none. A plan does not move.

**Risks**
- Fine hatching can shimmer on low-resolution screens. If it does, widen the spacing from 8 to 10.
- Reads as "technical drawing" before "fabric".
- Lowest build cost and lowest impact.

```
A. LAY PLAN - before the cut, drawn in line
White paper, graphite lines, no mustard in the drawing
+----------------------+-------------------------------+
| [m] Suivi    [FR v]  || .-----. .-------. .--. .--. |
|                      ||/|     |/ \     / /|  |/|  |/|
| Se connecter         ||/|  |  |//|  |  |//|  |/|  |/|
| [__________________] ||/'-----'//'-----'//'--'/'--'/|
| [__________|Afficher]|| .------. .-----. .--------. |
| [## Se connecter ##] ||/|  |   |/|  |  |/ \      | /|
| Mot de passe oublie? ||/'------'/'-----'// '-----'//|
+----------------------+-------------------------------+
Signature: only the leftover is hatched
```

---

## B. Cut-out (bold)

**Idea:** the pieces have been lifted out and the screen is the fabric that remains, with the form sitting in the largest hole.

**Style:** flat, monochrome, paper-cut. Takes solid mass and empty space; leaves out texture, shadow and outline.

**At 1440**
- `.login` has a 24px `--ink` border on the top, left and bottom, none on the right. Below 900px it has none.
- Columns `minmax(464px, 656fr) minmax(0, 760fr)`: 656px and 760px. Form centred in its column.
- The edge between form and picture is not a straight line. It is the curved side of a seat back, moving between 6px and 120px into the picture column.
- Header 72px, on the light area. `h1` starts `clamp(24px, 12vh, 104px)` below it, **40px / 1.05**, 28px above the first label.

**At 390**
- The header becomes a 56px `--ink` band: mark, name in white, language select on `#36383b` with a `--line-strong` border and white text. This matches the app's own phone header, so signing in does not feel like changing product.
- `h1` 28px. Everything else on `--page`.

**Notice and error**
- Notice: solid `--ink` block, white 14px text, 12px padding, radius 4px. Same material as the fabric.
- Error: white box, 2px `--danger` border, 10px 12px padding, triangle and 14px / 500 `--danger` text. Solid against outlined, so they differ in greyscale too.

**Signature:** the form is inside the cut. The leftover fabric is the frame, and it is what the app exists to count.

**Drawing.** One dark shape, then nine holes painted in the page colour. No masks, no patterns. Place the SVG with `position: absolute; inset: 0` in a relative `aside`, so it never sets the page height.
```svg
<svg viewBox="0 0 760 900" preserveAspectRatio="xMinYMid slice" aria-hidden="true">
  <path fill="#252628" d="M120 0H760V900H64C64 760 16 690 8 560C0 430 24 330 72 240C104 180 120 110 120 0Z"/>
  <g fill="#f4f4f2">
    <path d="M142-20H430L456 296Q458 326 428 326H92Q66 326 78 296C112 220 142 130 142-20Z"/>
    <path d="M450-20C476 90 478 210 476 326H552C566 210 560 90 540-20Z"/>
    <path d="M562-20H800V180C720 190 690 240 684 326H574C588 210 582 90 562-20Z"/>
    <path d="M800 202V326H706C712 250 740 210 800 202Z"/>
    <path d="M58 346H404L380 612Q376 640 348 640H70Q42 640 40 612C28 520 34 430 58 346Z"/>
    <path d="M426 346H744Q776 346 772 376L748 640H400Z"/>
    <path d="M48 660H262V770C262 850 214 880 168 880C110 880 74 820 62 760C56 724 50 690 48 660Z"/>
    <path d="M282 660H496V770C496 850 436 880 389 880S282 850 282 770Z"/>
    <path d="M516 660H800V920H560Q536 920 534 890Z"/>
  </g>
</svg>
```

**Motion:** once, on first display, the holes appear one after another as if each piece were lifted out: opacity 0 to 1, 240ms, `ease-out`, 50ms apart, 640ms in total. The form is there and usable from the first frame and never moves. Reduced motion: all holes present at once. Skip it when the login opens over the app, where the person is mid-task.

**Risks**
- The strongest contrast on the screen is beside the form. The mustard button must still win: check with a squint test on the first screenshot.
- If the shapes do not read as seat pieces, it becomes an abstract pattern. The curved bolsters and headrest domes carry the recognition, so keep them.
- The curved edge must never touch the form. At 900px wide there are 40px between the form and its column edge.

```
B. CUT-OUT - just after the cut, solid and empty
Ink fabric, light holes, no mustard in the drawing
########################################################
#  [m] Suivi    [FR v]    ###          ###    ##       #
#                        ###           ###    ##       #
#  Se connecter         ###            ###    ##       #
#  [__________________] ################################
#  [__________|Afficher]##              ###            #
#  [== Se connecter ==] ##              ###            #
#  Mot de passe oublie?  ###############################
#                         ##    ) ##     ) ##          #
########################################################
Signature: the form sits in the largest hole
```

---

## C. Remnants (unexpected)

**Idea:** strips left over from different fabrics hang from the top of the screen, each cut at its own length.

**Style:** material swatches, flat but textured. Takes the feel of real weaves; leaves out realistic folds and shadows.

**At 1440**
- Columns `minmax(464px, 1fr) minmax(0, 800px)`: 640px and 800px. One `--page` background across both, no panel, no divider.
- Strips start at the top edge and end at different heights, leaving the lower right of the screen empty.
- Header 72px. `h1` starts `clamp(24px, 18vh, 160px)` below it, 32px / 1.1, so the form sits lower than in A or B, under the visual weight of the strips.

**At 390**
- Header on `--page` with no rule; `h1` 26px. The slanted cut edge survives in the notice only, so a normal visit looks plain.

**Notice and error**
- Notice: `--line` strip, no border, square corners, 14px `--ink` text, padding 12px 12px 18px, lower edge cut on a slant with `clip-path: polygon(0 0, 100% 0, 100% 100%, 0 calc(100% - 6px))`.
- Error: triangle and 14px / 500 `--danger` text, no box, with a 1px `--danger` rule above it.

**Signature:** the slightly crooked cut ends. No two are parallel, because offcuts are cut by hand.

**Mustard:** one strip, the longest, meaning "the most scrapped fabric" as in the dashboard strip. The app counts length, so the longest strip can also be the narrowest. At 24 x 760 it has about the same area as the button (384 x 48) and stands well away from it.

**Drawing.** Four small patterns, eight shapes.
```svg
<svg viewBox="0 0 800 900" preserveAspectRatio="xMaxYMin meet" aria-hidden="true">
  <defs>
    <pattern id="plain" width="8" height="8" patternUnits="userSpaceOnUse">
      <path fill="#444649" d="M0 0H8V8H0Z"/><path stroke="#5d6066" stroke-width="1.5" d="M0 2h4M4 6h4"/>
    </pattern>
    <pattern id="rib" width="6" height="6" patternUnits="userSpaceOnUse">
      <path fill="#8b8e93" d="M0 0H6V6H0Z"/><path stroke="#5d6066" stroke-width="1.5" d="M2 0V6"/>
    </pattern>
    <pattern id="perf" width="10" height="10" patternUnits="userSpaceOnUse">
      <path fill="#252628" d="M0 0H10V10H0Z"/><circle cx="5" cy="5" r="1.4" fill="#5d6066"/>
    </pattern>
    <pattern id="knit" width="10" height="8" patternUnits="userSpaceOnUse">
      <path fill="#dcdcd8" d="M0 0H10V8H0Z"/><path fill="none" stroke="#8b8e93" stroke-width="1.5" d="M0 2l5 4 5-4"/>
    </pattern>
  </defs>
  <path fill="url(#plain)" d="M0 0H88V294L0 302Z"/>
  <path fill="url(#rib)"   d="M104 0H160V524L104 518Z"/>
  <path fill="url(#perf)"  d="M176 0H296V206L176 215Z"/>
  <path fill="url(#plain)" d="M312 0H384V612L312 604Z"/>
  <path fill="url(#knit)"  d="M400 0H504V386L400 395Z"/>
  <path fill="#e5b93f"     d="M520 0H544V757L520 762Z"/>
  <path fill="url(#perf)"  d="M560 0H656V455L560 446Z"/>
  <path fill="url(#rib)"   d="M672 0H800V276L672 286Z"/>
</svg>
```

**Motion:** once, each strip is revealed from the top with `clip-path: inset(0 0 100% 0)` to `inset(0)`, 500ms, `cubic-bezier(.2, .8, .2, 1)`, 40ms apart, 780ms in total. The texture does not stretch. Reduced motion: strips already in place. Skipped over the app, as in B.

**Risks**
- **It can be read as a bar chart.** There is no scale or label, but someone may take it for real figures. This is the main reason not to choose it.
- A second area of mustard on the screen, even a thin one, weakens the button.
- Small patterns can shimmer on low-resolution screens.
- Loses most of its character on a phone.

```
C. REMNANTS - what remains, woven strips
Four weaves in greys, one narrow mustard strip (M)
+----------------------+-------------------------------+
| [m] Suivi    [FR v]  |  ::: || ooo ::: vvv M ooo ||| |
|                      |  ::: || ooo ::: vvv M ooo ||| |
|                      |  ::: ||     ::: vvv M ooo     |
| Se connecter         |      ||     :::     M ooo     |
| [__________________] |      ||     :::     M         |
| [__________|Afficher]|             :::     M         |
| [## Se connecter ##] |                     M         |
+----------------------+-------------------------------+
Signature: crooked cut ends, no two alike
```

---

## Contrast

Hand-calculated. Text needs 4.5:1, control edges 3:1.

| Pair | Ratio | Used in |
|---|---|---|
| `--ink` on `--page` / on white | 13.75 / 15.15 | All: text, focus ring |
| `--muted` on `--page` / on white | 5.73 / 6.31 | All: help, field border |
| `--ink` on `--mustard` / on hover `#d9ab2b` | 8.18 / 7.08 | All: Sign in |
| `--danger` on `--page` / on white | 5.94 / 6.54 | All: errors, red field edge |
| White on `--ink` | 15.15 | B: notice, phone header |
| White on `#36383b` | 11.76 | B: phone language select |
| `--line-strong` on `--ink` / on `#36383b` | 4.61 / 3.58 | B: edge of that select |
| `--ink` on `--line` | 11.01 | C: notice |
| `--line-strong` on `--page` | **2.99, fails** | Today's field border. Replaced by `--muted` |

The mustard button against the page is 1.68:1. It is identified by its label at 8.18:1, not by its edge, so no border is added.

To confirm (exit code 1 is expected, because the select edge is under 4.5 but only needs 3):
```powershell
& "C:\Program Files\nodejs\node.exe" "C:\Users\elbou\.claude\plugins\cache\ux-forge\ux-forge\2.0.0\skills\design\scripts\contrast.mjs" "#252628" "#f4f4f2" "#252628" "#fff" "#5d6066" "#f4f4f2" "#5d6066" "#fff" "#252628" "#e5b93f" "#252628" "#d9ab2b" "#b3261e" "#f4f4f2" "#b3261e" "#fff" "#fff" "#252628" "#fff" "#36383b" "#8b8e93" "#252628" "#8b8e93" "#36383b" "#252628" "#dcdcd8" "#8b8e93" "#f4f4f2"
```

## Tells audit

| Tell | Where | Decision |
|---|---|---|
| Form on one side, decorative panel on the other | A | Kept: `ia.md` sets it. The drawing is specific to cutting seat covers |
| Same | B, C | Replaced: B removes the straight divide, C removes the panel |
| Abstract shapes instead of the subject | B | Avoided by using recognisable seat pieces. To check on the screenshot |
| Same radius on everything | All | 4px on controls because it is the brand; drawings use cut corners and curves |
| Decoration that looks like information | C | Present and not fully removable. Listed as its main risk |
| Coloured bar down one side of a notice | None | Avoided on purpose |
| Small caps label above the heading, trailing arrows, shadows, gradients | None | Not used |

**With the logo covered:** A could belong to any cutting trade, B to a cut-and-sew workshop with seat-shaped pieces, C to any textile business.

## Recommendation

**B, Cut-out.**

1. It shows what the app is about, the fabric left after cutting, instead of the fabric in general.
2. It fixes two weaknesses in `brief.md`: the form no longer floats, because the cut holds it, and the identity sits next to the form.
3. It is the only one that keeps its character on a phone, and it does so with the app's existing dark header. That costs the form no space `[research 8]`.
4. The drawing contains no mustard, so Sign in and the small mark are the only mustard on the screen.
5. Its drawing is the simplest: ten shapes and no patterns.

**If B feels too strong, take A.** Its form, spacing and states work without the picture. I would not mix B's curved edge with A's hatching: each needs the other half of the screen to be quiet.

## Assumptions

- The recorded scrap (NOK) may be mostly defective fabric, not the planned gaps between pieces. A and B draw the gaps. As a picture of "what is left over" this holds, but someone at the site should confirm it does not send the wrong message.
- Piece shapes are generic seat cover shapes, not taken from any real pattern or vehicle.
- French strings are working copy from `ia.md`.

## For other roles

- **Design Systems:** add a field border token at `--muted`, at least for the login. `--line-strong` is used on fields across the app with the same shortfall wherever they sit on `--page`.
- **Front-end:** the global `dialog` and `dialog form` rules limit width and add padding, so the full-window login needs to override both. Pattern ids in A and C must be unique on the page.
- **Critic:** squint test for B at 1440, 1024 and 900px wide, and at 1920 x 1080.
