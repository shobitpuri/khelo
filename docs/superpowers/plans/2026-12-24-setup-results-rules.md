# Setup, Results and Rules Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One new setup screen, results screen and rules sheet, shared by all 19 games.

**Architecture:** Each game's HTML keeps only what is its own: its player rows, its options, its rules text. `games/shared/sheets.js` builds everything around them when the game is mounted, and `sheets.css` loads last so a game's old styles can't change them. Every game draws its player rows with `shared/seats.js`. Saved setups keep their shape, so nothing saved is lost.

**Spec:** sections 5.2, 5.3 (rules) and 5.4 of `docs/superpowers/specs/2026-12-24-khelo-redesign-design.md`

## Global Constraints

- **Start game** is fully visible without scrolling in all 19 games, from 360 × 640 up, and on a phone on its side. Long line-ups scroll above it.
- One line per player: number chip, name, Person or CPU. Tapping the chip opens the colours.
- The first time, seat 1 is a person and the rest are CPUs. After that the last line-up is remembered.
- CPUs get family names with a small CPU tag. A name someone typed always wins.
- Game options are folded, and hidden when a game has none that apply.
- Rules start with the game's description.
- Results: the winner's name on their own colour, readable on all 12, then Rematch, Change players and All games.
- Ids games already use stay: `setupForm`, `rows`, `countSeg`, `cancelSetup`, `rematch`, `changePlayers`, `podium`, `overTitle`, `closeRules`, `data-i`, `data-c`, `data-kind`.

## Review Focus

1. A setup saved in 2.6.0 with typed names, colours and an all-people line-up: it opens exactly as it was left.
2. 12 players in Tambola on a small phone: every row can be reached and Start stays put.
3. A 16-letter name: it fits its row and the winner's label.
4. The phone keyboard is open while typing a name: the field stays in view.
5. A draw, or a chess result with no places: the results screen still makes sense.

### Task 1: Shared parts

**Files:** create `web/games/shared/{sheets.js,sheets.css}`, `web/app/about.js`, `tests/offline/setup.py`. Modify `web/games/shared/{seats,pace}.js`, `web/games/shared/label.css`, `web/app/{loader.js,home.css}`.

**Interfaces:**
- `seats.js`: `cpuName(n: number): string` from 1, `seatName(player, i): string`, `colourRowsHtml(players, colours, meta): string` for games with their own colours, `seatRowsHtml(seats): string` as before
- `sheets.js`: `dressSheets(root: ShadowRoot, id: string): void`, called by the loader before `mount`
- `label.css`: `--field`, the dark page colour behind a label, for every `on-*`

### Task 2: The 11 kit games. Modify `kit.html`, `kit.js`, `online/tv.js` (CPU names).
### Task 3: The 8 classic games. Modify each game's HTML and JS. Connect 4 gains a results screen.
### Task 4: Critique at every size, old tests brought up to date, full suite, `STATE.md`.

Each task: failing test, build, pass, look at it, commit.
