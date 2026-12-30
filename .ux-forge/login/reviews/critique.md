# Design critique: login screen     VERDICT: PASS     CONFIDENCE: medium

No blocker, no major, five minor findings. Average 4.5, lowest score 4.

**Evidence.** All 17 PNGs in `screenshots/after/`, both named "before" PNGs and the approved mock `directions/A-1440.png`, opened. Causes confirmed in `Login.tsx`, `styles.css`, `app.tsx`, `Entries.tsx`. I had no command tool, so I took no screenshots and ran nothing. The fixes below are calculated from the code, not rendered.

**Not seen, hence medium confidence:** any error state below 1440px; the long lockout, offline and server messages; Spanish and English; caps lock; password shown; "ended while saving" on a phone; hover and press. `build-notes.md` says these were checked, except hover and press, which it does not mention.

## Scores

| # | Dimension | Score | Evidence |
|---|---|---|---|
| 1 | Brief fit | 5 | Form first at every width. Forgotten password, ended session and unsaved work are all answered, which the old screen did not do |
| 2 | Five-second clarity | 5 | One title, two labelled fields, one mustard button (`rest-1440`, `rest-390`) |
| 3 | Hierarchy and layout | 4 | Header and form share both edges; the button is the only mustard area. At 1920 the drawing's lines outweigh the field edges |
| 4 | Usability | 5 | Labels above fields, visible Show, wrong password kept and selected, full-contrast busy state, help always in the same place |
| 5 | Craft | 4 | Spacing and radius consistent. Small faults in crop, one gap and one line break |
| 6 | Distinctiveness | 4 | Seat cover pieces with only the waste hatched could not belong to another product. The most recognisable row is cropped on 16:9 screens |
| 7 | Responsive | 4 | 320 to 1920 hold, no overflow. The drawing is the weak part at 1920 and 900. Light only, by decision |
| 8 | States and content | 5 | Empty, busy, slow, wrong and both ended states are distinct and specific |

## Findings

### 1. [Minor] The drawing is cropped from the bottom on 16:9 screens
Where: picture area, `rest-1920.png`; `LayPlan` in `Login.tsx`
Saw: the lower right grain arrow is cut mid-shaft, and the three headrest pieces lose their rounded ends and read as boxes. By calculation, a 1920x950 browser window shows only 14 of their 172 units.
Violates: `decision.md` change 2 (no clipping that leaves a half line). `system.md` specifies `xMinYMid`; the build uses `xMinYMin`, not listed as a deviation.
Fix, three edits in `LayPlan`:
- `preserveAspectRatio="xMinYMid slice"`
- the two top arrows from `y="90"` to `y="120"`, so the new top crop does not reach them
- the fifth arrow from `x="710" y="760"` to `x="696" y="430"`, inside the piece above and level with the other two

At 1440x900 only the arrows move. Reshoot 1920x1080, 1920x950 and 1366x650.

### 2. [Minor] The drawing's lines get heavier as the screen grows
Where: picture area, `rest-1920.png` against `rest-900.png`
Saw: outlines are about 2px at 1920, as heavy as the focus ring and twice the 1px field edges. At 900 they are about 1.2px.
Violates: hierarchy, the decoration should stay quieter than the form `[Refactoring UI]`
Fix: `.login-plan .piece, .login-plan .marks path, #lay-grain { vector-effect: non-scaling-stroke; }`. Lines stay 1.5px at every size. Leave the hatch as it is.

### 3. [Minor] After signing in again, the Add button is out of line with its row
Where: Entries, new row, `ended-write-after.png`
Saw: the message wraps to four lines in the 116px action column. The Add button moves up, about 47px above the centre of the fields it submits.
Violates: proximity and alignment `[Gestalt]`, at the moment the person must press Add again
Fix: `.grid tr.new td { vertical-align: top; }`. The button lines up with the fields and the message grows below it.
Scope: outside the login, and `decision.md` says not to restyle the rest of the app. The longer `err_unauthenticated` text makes it more visible, so the Director decides.

### 4. [Minor] The form error sits too far from the button on wide screens
Where: `state-wrong.png`, 1440; `.login-error`
Saw: 12px above the message, 20px below it. `system.md` asks for 12px on both sides. Phones already get 12px, by calculation.
Violates: `system.md`, Messages; proximity
Fix: `.login-error { margin: 12px 0 calc(12px - var(--gap-action)); }`

### 5. [Minor] The French help text leaves "Un" alone at the end of its first line
Where: help text, every screenshot from 768 up
Saw: "... compte désactivé ? Un / collègue peut vous aider ..."
Violates: type set with care; the question and its answer should split at the sentence
Fix: in `loginHelp` French, write `Un\u00a0collègue`. The second sentence is about 342px wide in `rest-390`, so it fits on one line in the 384px form.

**Polish, optional:** at 900x700 the end of the long strap falls exactly on the window edge and draws a stray vertical line (`rest-900.png`). In the strap row of the `piece` path, use `M40 646H548V684H40Z` and `M562 646H900V684H562Z`, so the edge falls in the hatched gap.

## Protect
1. The form's order, shared edges and single mustard button.
2. Hatching on the waste only, with no mustard in the drawing.
3. The ended-session flow: neutral notice, email filled in, typed row still there afterwards.

## Tells count
0. The split screen with a picture is a common login layout, but the drawing is the product's own subject and disappears below 900px, so it is justified.

## Before release
Capture and look at: wrong password and lockout at 390 and 320 in Spanish, and "ended while saving" at 320 in French. For the last one I estimate the button ends near 454px, against the 460px limit in `ia.md`.
