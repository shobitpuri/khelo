# Design System Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the shared matchbox parts (fonts, labels, styles, sounds, moments) and one page that shows them all for the owner to approve.

**Architecture:** Four new shared files and one font stylesheet. Nothing that exists changes its look in this step: old games keep their styles until steps 2 to 7 move them over. `web/parts.html` shows every part and is deleted in step 8.

**Tech Stack:** Plain ES modules and CSS, no build step. Playwright (Python) for browser tests, Node for pure modules.

**Spec:** `docs/superpowers/specs/2026-12-24-khelo-redesign-design.md`, sections 4 and 6. This plan covers step 1 of section 7.

**Branch:** `redesign/fresh-start`, from `main` plus the design commit on `redesign/plan`.

## Global Constraints

- No new dependencies, no bundler, no transpiler.
- Owner's style: one step per line, small functions named for intent, no comments unless a non-obvious why needs one line of at most 7 words.
- Colours, exactly: Red `#cf2a1a`, Gold `#ffb81c`, Teal `#00706d`, Navy `#23236b`, Rani `#c4156b`, Leaf `#1f7a35`, Paper `#fffdf5`, Ink `#1c1336`, Tray `#e9c78f`.
- The 12 player colours in `shared/seats.js` keep their values.
- Player colours never sit straight on a label colour. Pieces have an ink outline and sit on paper.
- Gold text is at least 24 px. Other text reaches 4.5:1 contrast.
- Curves, exactly: arriving `cubic-bezier(.23,1,.32,1)`, sliding `cubic-bezier(.32,.72,0,1)`, bouncy `cubic-bezier(.3,1.6,.5,1)`. Bouncy is for pieces, big moments and wins only.
- Durations: press 160 ms, box 420 ms, stamp 200 ms, pause before a big moment at most 400 ms.
- Hover styles only inside `@media (hover: hover) and (pointer: fine)`. Heights use `dvh`.
- Remotes stay silent. Shrikhand never sets sentences, buttons or numbers people must read quickly.
- Nothing loads from another site.

## Review Focus

1. A device that asks for less motion: moments finish at once, with nothing left half-moved. (Task 4)
2. A tap while a big moment is playing: it jumps to its end state and the tap counts. (Task 4)
3. A long name, such as "Raja Mantri Chor Sipahi" at 360 px wide: wraps inside its label without breaking a word. (Task 3)
4. Sound off, or no audio device: moments still run and nothing throws. (Task 4)
5. First visit, then offline: both fonts still show. (Task 1)

---

### Task 1: Fonts

**Files:**
- Create: `web/app/fonts.css`, `web/fonts/mukta-{latin,latin-ext}-{500,600,700,800}-normal.woff2`, `web/fonts/shrikhand-{latin,latin-ext}-400-normal.woff2`
- Modify: `web/index.html` (link `app/fonts.css` before `app/base.css`), `web/fonts/OFL.txt` (add both fonts' notices)
- Test: `tests/offline/pwa.py`

**Interfaces:**
- Produces: font families `Mukta` (500 to 800) and `Shrikhand` (400), usable in the page and in every game's shadow root.

The ten files come from Google Fonts (`fonts.gstatic.com`), 168,820 bytes in all. Latin-ext carries the ₹ sign, so it is needed. Baloo 2 stays until step 8.

- [ ] **Step 1: Add the failing check** to `tests/offline/pwa.py`, after the offline menu check:

```python
fonts = page.evaluate("""Promise.all(['500 16px Mukta', '800 16px Mukta', '400 40px Shrikhand']
  .map(font => document.fonts.load(font, 'Khelo ₹'))).then(found => found.map(faces => faces.length))""")
check("both fonts work offline", all(count > 0 for count in fonts), fonts)
```

- [ ] **Step 2: Run** `python3 tests/offline/pwa.py`. Expected: `FAIL both fonts work offline  [0, 0, 0]`
- [ ] **Step 3: Add the files and `fonts.css`**, copying the `unicode-range` values and `font-display:swap` pattern from `web/app/base.css`. `offline.js` saves only what the first visit loaded, so make `saveForOffline()` in `web/app/offline.js` call `document.fonts.load()` for the three fonts in the test first.
- [ ] **Step 4: Run it again.** Expected: every line starts with `PASS`, including "nothing loads from other sites".
- [ ] **Step 5: Commit** `Add Mukta and Shrikhand`

### Task 2: Labels

**Files:**
- Create: `web/app/labels.js`
- Test: `tests/engine/labels.js`

**Interfaces:**
- Consumes: `GAMES` from `web/app/registry.js`.
- Produces: `LABELS: { [id]: { colour: 'red'|'gold'|'teal'|'navy'|'rani'|'leaf', art: string } }` and `labelArt(id: string): string`, a complete `<svg viewBox="0 0 120 120" aria-hidden="true">`.

Colours per game are fixed in section 5.5 of the spec. Art starts from the approved mockup (option C). It uses only `var(--paper)`, `var(--ink)`, `var(--accent)`, `var(--label)` and hex values from the palette, and contains no `id` attributes, so the same art can appear many times on a page.

- [ ] **Step 1: Write the failing test**

```js
import assert from 'node:assert';
import { GAMES } from '../../web/app/registry.js';
import { LABELS, labelArt } from '../../web/app/labels.js';

const COLOURS = ['red', 'gold', 'teal', 'navy', 'rani', 'leaf'];

assert.deepEqual(Object.keys(LABELS).sort(), Object.keys(GAMES).sort());
for (const id in LABELS) {
  assert.ok(COLOURS.includes(LABELS[id].colour), `${id} has a known colour`);
  assert.match(labelArt(id), /^<svg viewBox="0 0 120 120" aria-hidden="true">.+<\/svg>$/s);
  assert.doesNotMatch(labelArt(id), /\sid="/, `${id} art has no ids`);
}
assert.equal(new Set(Object.values(LABELS).map(label => label.art)).size, 19);
assert.equal(LABELS.ludo.colour, 'red');
assert.equal(LABELS.business.colour, 'gold');
assert.equal(LABELS.atlas.colour, 'leaf');
console.log('labels: 19 games, all with their own art');
```

- [ ] **Step 2: Run** `node tests/engine/labels.js`. Expected: fails with `ERR_MODULE_NOT_FOUND`
- [ ] **Step 3: Write `labels.js`.**
- [ ] **Step 4: Run it again**, then add it to `tests/run_everything.sh` after the Party Chess engine. Expected: `labels: 19 games, all with their own art`
- [ ] **Step 5: Commit** `Draw a matchbox label for every game`

### Task 3: Label styles and the parts page

**Files:**
- Create: `web/games/shared/label.css`, `web/parts.html`, `web/app/parts.js`
- Test: `tests/ui/parts.py`

**Interfaces:**
- Consumes: `LABELS`, `labelArt` (Task 2); `PALETTE` from `shared/seats.js`; the fonts (Task 1).
- Produces, for the page and for shadow roots:

| Class | Part |
| --- | --- |
| `.on-red`, `.on-gold`, `.on-teal`, `.on-navy`, `.on-rani`, `.on-leaf` | Sets `--label`, `--on-label`, `--accent`, `--go` and `--on-go` |
| `.box`, `.sleeve`, `.tray`; `.box.open` | The matchbox, and its open state |
| `.label` with `.pic`, `.name`, `.meta` | The printed label with its double line |
| `.sheet`, `.piece` | Paper to play on; an outlined piece coloured by `--c` |
| `.match` with `--left` from 0 to 1; `.match.lit` | A matchstick; `lit` shows the flame |
| `.stamp`, `.stamp.low` | An inked ring, leaf or red |
| `.go`, `.go.quiet` | Main and second button, at least 56 px tall |
| `.display` | Shrikhand |

`:host` and `:root` both get the tokens. On gold, `--go` is ink and `--on-go` is paper. Old class names in games (`.panel`, `.seat`, `.card`) are not touched.

- [ ] **Step 1: Write the failing test.** `tests/ui/parts.py` opens `/parts.html` at 360 × 640, 390 × 844 and 1600 × 900 and checks:
  - 19 `.label` elements, and `document.scrollingElement.scrollWidth <= innerWidth`
  - every `.name`, `.meta`, `.go`, `.stamp` and `.sheet` text reaches 4.5:1 against its nearest solid background, or 3:1 at 24 px and above
  - every `.piece` has an ink outline of at least 2 px and a `.sheet` ancestor
  - every `.go` is at least 56 px tall
  - no word in any `.name` spans two lines, using the `word-broken` check in `tests/ui/audit.js`
  - on a touch screen, no `:hover` rule in `label.css` sits outside the hover media query
  - `.box.open .sleeve` ends moved by at least 60 px, and the tray never covers anything above the box
- [ ] **Step 2: Run** `python3 tests/ui/parts.py`. Expected: fails, `/parts.html` is 404
- [ ] **Step 3: Write `label.css`, `parts.html` and `parts.js`.** The page shows the 19 labels, the six colours, a sheet with all 12 player pieces, buttons, a lit and an unlit match, stamps, and an opening box.
- [ ] **Step 4: Run it again.** Expected: every line starts with `PASS`. Then `npm run lint` is clean.
- [ ] **Step 5: Commit** `Add the matchbox label styles`

### Task 4: Sounds and moments

**Files:**
- Create: `web/games/shared/foley.js`, `web/games/shared/moments.js`
- Modify: `web/games/shared/sound.js` (add `noise`), `web/app/parts.js` (a button for each)
- Test: `tests/ui/parts.py`

**Interfaces:**
- Consumes: `createSound(isOn)` returning `{ wakeAudio, tone }`; `REDUCED` from `shared/util.js`; `confetti(box, colors, count)`.
- Produces:
  - `noise(duration: number, pitch: number, volume?: number, delay?: number): void`, returned by `createSound` next to `tone`
  - `createFoley(sound): { slide(), rattle(), knock(), flick(), stamp() }`
  - `createMoments({ foley, silent, confettiBox }): { small(el), big(el, { colour, impact }), win(el, { colour }), finish() }`. Each of the first three returns a Promise that resolves when the moment has ended. `impact()` runs at the hit, after the pause.

`silent: true` is for remotes: it plays no sound and may vibrate. Motion uses `element.animate()` on `transform` and `opacity`. `finish()` ends whatever is running and still calls `impact()` exactly once.

- [ ] **Step 1: Add the failing tests** to `tests/ui/parts.py`:
  - `small` resolves within 250 ms
  - `big` calls `impact` once, between 250 and 450 ms after it starts
  - `finish()` 50 ms into `big` calls `impact` once and resolves within 50 ms
  - with reduced motion, all three resolve within 50 ms and leave no running animation
  - with sound off, and with `AudioContext` removed, all three resolve and the page reports no errors
  - with `silent: true`, no `AudioContext` is created
- [ ] **Step 2: Run** `python3 tests/ui/parts.py`. Expected: the new checks fail
- [ ] **Step 3: Write the three modules.**
- [ ] **Step 4: Run it again**, and add it to `tests/run_everything.sh` after the layout audit. Expected: every line starts with `PASS`
- [ ] **Step 5: Commit** `Add sounds and moments for every game`

### Task 5: Critique and approval

- [ ] **Step 1:** Run Impeccable on `/parts.html` at 390 × 844 and 1600 × 900, then the Web Design Guidelines. Fix what is real and list what is not, with the reason.
- [ ] **Step 2:** Run the full suite. Expected: the same results as the 2.6.0 baseline, plus the new checks. Existing games must look unchanged.
- [ ] **Step 3:** Show the owner `/parts.html` on their own phone. Step 2 of the redesign starts only after they approve it.

## Decisions made while building

- Every part's class starts with `m-` (`.m-box`, `.m-sleeve`, `.m-tray`, `.m-label`, `.m-pic`, `.m-name`, `.m-meta`, `.m-sheet`, `.m-piece`, `.m-match`, `.m-stamp`, `.m-go`, `.m-display`, `.m-page`). Bluff and the kit already use `.label`, and the phone screens use `.go`.
- `big()` takes only `impact`. The TV banner already shows the player's colour.
- `tests/ui/parts.py` takes section names (`looks`, `box`, `moments`, `unseen`), so they can run side by side.
- The owner rejected the generated sounds, so `foley.js` and `noise()` are gone. `createMoments({ play, silent, confettiBox })` asks for a sound by name (`knock`, `stamp`, `win`), and real recordings are added once the owner has picked them.
- The lit match is now `<khelo-match left total>` in `shared/match.js`, drawn by `shared/flame.js`. Score bars use it too, unlit, because the owner said the first ones did not look like matches. `.m-match` is gone.
- Recordings live in `web/sounds/` with their makers in `credits.txt`. `createSounds(isOn)` in `shared/sounds.js` gives `wake()` and `play(name)`. The owner picked dice, piece, capture, card, stamp, opening a box and the ticking match. A win still needs a sound: the owner wants one, but not the dhol, tabla or cheering offered so far.
- `<khelo-match>` sends a `tick` event each second. The clock ticks softly, then at full volume for the last ten seconds.
