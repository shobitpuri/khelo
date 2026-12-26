# Online engine: core and pilots

> Executed in this session, task by task. Steps use checkboxes.

**Goal:** the server runs Connect 4, Ludo and Colour Clash, and one screen, hosted games and big picture feel the same.

**Architecture:** `web/engine/` holds screen-free code used by the server and the browser. A *table* runs a game. A *screen* shows it: it queues steps, plays them, and predicts my own certain moves. One screen, a device in a room and the big screen all use a screen; only where the table runs differs.

**Spec:** `docs/superpowers/specs/2026-12-26-online-engine-design.md` (approved 26 December 2026)

## Global constraints

- Engines never touch the DOM, a timer or a clock. Chance comes only from `tools.random()`.
- No CSS or JS newer than Chromium 108.
- Nothing reaches `main` until all 22 games have moved. On this branch, rooms offer only the moved games.
- Everything a player sees stays as it is: board, motion, sounds, wording.

## Shapes

```js
engine = { options, setup(start, tools), act(G, seat, action, tools), next(G), advance(G, due, tools), think(G, seat), view(G, seat), remote(G, seat), anytime(action) }
step   = { t, ms, set, only, big, text, mood, win, sound, toast, ... }   // set: parts of G once it has been shown
table  = createTable({ engine, state, pace, think, onChange })           // start, act, setCpu, stop, state
screen = createScreen({ engine, seatOf, send, show, play, expect, announce })   // receive, act, busy, game
```

- `next(G)` returns `{ kind, seat, wait }`. The table waits until the steps so far have been shown, then `wait` (times the CPU speed), then asks `think` or `advance`.
- Server to device: `{ t: 'full', k, state }` and `{ t: 'up', k, p, steps, by, n }`, where `k` counts per device and `p` is a patch. Device to server: `{ t: 'tell', n, ... }`, sent again until `state.done >= n`; `{ t: 'say' }` for emojis.
- An action carries `at` (the moment it was meant for) and `mine` (my last action before it). The table refuses it when somebody else's move came in between, unless `anytime(action)`.

## Tasks

- [x] **1. Table, screen and patch** in `web/engine/`. Test `tests/engine/table.mjs`: order, refusals, prediction, a predicted move is not shown twice, a refused one rolls back, patches rebuild any state.
- [x] **2. Connect 4 engine and window.** Thousands of random games in `tests/engine/games.mjs`. One screen plays as before.
- [x] **3. Server rooms** in `server/`: site, gateway, room, thinkers. Test `tests/server/rooms.mjs`: join, host role passes on and comes back, lobby rules, resume, exactly once, nobody receives another player's secrets.
- [x] **4. Link, phone, device and big screen** on the new rooms. The hidden table frame goes.
- [x] **5. Bad network bench** `tests/online/real_net.py` with `tools/bad_net.mjs`: delay, silent cuts, both modes, numbers against the targets.
- [x] **6. Ludo.** Compared with games recorded on the old code.
- [x] **7. Colour Clash** and the kit's new path. `tests/rules/card_rules.py` keeps passing.
- [x] **8. Parity:** the same game on one screen, hosted and big picture gives the same steps, sounds and banners, at the same length.
- [ ] **9. Full run**, notes, pictures, and a copy the owner can play on their phones.

## Review focus

- A tap while my last move is still being shown.
- Two devices with the same player open.
- The host leaves, comes back, or lets a CPU play for someone who returns.
- The big screen disappears mid-game: devices switch to the full game and back.
- An old saved one-screen game opens after the update.
