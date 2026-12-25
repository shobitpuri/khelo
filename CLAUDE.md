# Khelo

Family games web app: 22 games, played on one screen, in **big picture mode** (a TV or laptop shows the live board and phones are the controllers), or **on our phones** (no TV: one phone hosts, everyone plays on their own phone). No accounts, no ads, no build step. Live at https://khelo.shobitpuri.com on the owner's Kubernetes homelab behind Cloudflare.

Read `HANDOVER.md` for product decisions and history, `DEPLOY.md` for shipping.

## The redesign: read this first, keep it current

A redesign is under way across many sessions. The file below says where it stands, what the owner decided and rejected in their own words, and what comes next. It loads with this file; if you can't see its contents below, open it before doing anything else. Trust it over a conversation summary, and update it in the same commit as any work, decision, rejection or open question.

@docs/redesign/STATE.md

## Commands

```sh
cd server && npm ci && cd ..        # once: the relay's only dependency is ws
npm install                         # once: eslint for the lint step
npm start                           # serves web/ and the relay on :8080
npm run lint                        # eslint over every module in web/
CHROME=/usr/bin/google-chrome npm test   # full regression (needs the server running)
kill -HUP <server pid>              # reload web/ into the server without dropping rooms
```

Single tests: `python3 tests/<area>/<file>.py`. They use Playwright (Python) against `http://127.0.0.1:8080`.

## How it is built

Plain ES modules, served as files. `server/server.js` loads every file under `web/` into memory at start (gzipped where useful), serves them, answers `/healthz`, and runs the WebSocket relay at `/ws`. There is no bundler and no transpiler: edit a file, send SIGHUP, reload the page.

```
web/
  index.html            menu markup, one card per game, big picture screens
  favicon.svg
  app/
    main.js             entry: card clicks, hash routing, ?test hook
    registry.js         GAMES: id → { title, key, kit }
    loader.js           loadGame(id) fetches a game's js, html and css; mountGame(host, id, ctx)
    view.js             showView(id): menu or a game, mounted lazily into #stage
    home.js, home.css    the menu: shelves of matchbox labels; progress.js reads saved games
    bigscreen.js        asks a TV whether to start big picture mode; arrows.js moves the focus with a TV remote
    labels.js           LABELS: colour and drawing per game; labelArt(id)
    sheets.js, about.js  dressSheets(root, id): the setup box, rules and results around every game's own fields
    base.css, fonts.css
    splash.css          splash screen: the page stays hidden (html.booting) until the server check and fonts are ready
    splash.js           showLoading(label) / hideLoading(): the same splash as a loading screen, counted, shown at least 0.7 s
  online/               big picture mode (runs on the TV page and on phones)
    core.js             RULES (player counts per game), storage, WebSocket link, QR helper
    tv.js               TV: room, lobby, seats, house rules, running the game, syncing phones, banners
    phone.js            phone: join, lobby, host controls, remote
    device.js           phone: the real game on every device; playback.js plays moves in order
    boards.js           remote parts: card hands, ticket, shared widgets
    pick.js             remote: tabs and small squares for long lists (cities, prizes, answers)
    sheets.js           phone pop-up sheets: confirm, host menu, Business trade builder
    routing.js          #big, #join, #table, ?room=CODE and ?frame routes
    vendor/qrcode.js    qrcode-generator (MIT)
    online.css
  games/
    <id>/<id>.js        export function mount(root, ctx): the game's UI and flow
    <id>/<id>.html      markup (classic games); kit games share kit/kit.html
    <id>/<id>.css       styles, scoped by the game's shadow root
    <id>/*.js           pure logic split out: rules, engine, ai, board data, word lists
    shared/pace.js      CPU speed: cpuPace() multiplies every CPU delay; addPaceField(root) adds the setup choice
    shared/fit.js       remote: scale it to fit (keepInside)
    kit/                card-table kit for turn-based party and card games
    shared/             util, die, sounds, moments, match timers, players, results, seats, widgets, remote (phone remotes),
                        and the shared stylesheets: label.css (colours and parts), play.css, board.css, sheets.css, cards.css, widgets.css, remote.css
```

Games by kind:

- **Classic** (own markup and flow): ludo, snakes, business, chess, partychess, wordtiles, checkers, connect4.
- **Kit** (`createKit`): clash, bluff, donkey, tambola, seep, teendopaanch, teenpatti, poker, npat, tictactoe, rmcs, dots, hangman, atlas.

## Contracts

### Mounting

`mount(root, ctx)` receives a shadow root that already holds the game's markup and styles. It must set `ctx.boot()` (start or restore) and `ctx.resume()` (re-render when shown again). `ctx` carries:

- `active()`: whether this instance is the one on screen. Timers and keyboard handlers must check it.
- `home()`: go back to the menu.
- `online` (rooms only). On the host: `{ active, table, changed, event, speak, move, hold, adapter }`. On a device showing the real game: `{ active: false, mirror: true, device: true, me, send, clock }`. `table` is true without a big screen.

Every game starts with `const online = ctx.online || { active: false, changed() {}, event() {} };` and stores under `STORE_KEY = '<key>' + (online.mirror ? '-mirror' : online.active ? '-online' : '')`.

### Online adapter

The TV runs the real game ("online" instance, input switched off) and is the authority. Phones send intents. Each game sets `online.adapter`:

```js
online.adapter = {
  options: [],                 // house rules shown in the lobby: { key, label, sub, value } or with choices: [[label, value]]
  start(seats, { level, rules }) {},
  setCpu(id, cpu) {},
  view(id) {},                 // JSON for that phone: me, turn, prompt, status, buttons, board, ask, list, note
  act(id, action) {},          // validate and apply an intent; ignore anything invalid
  snapshot(id) {},             // the state as that player may see it: never send another player's cards
  apply(state, view) {},       // on a device: show that state
  play(move) {},               // on a device: play one move, with the same function the host used
  tableOnly                    // devices get a remote when there is a big screen (Ludo, Snakes, Business, Connect 4)
};
```

Call `online.move(move)` before showing a move, so every device plays it. `online.hold(true)` keeps new states waiting while a move plays: hold it for every move that changes positions, or an older state arrives late and the pieces jump back. Every message carries the host's time, and `online/playback.js` shows them at that pace, faster after a freeze, never skipping a move. Use `sleep()` from `shared/util.js` in moves, so they can speed up. Call `online.changed()` at the end of every render and `online.event({ big, text, color, ids, win })` for big moments. The same banner (`app/announce.js`) shows on one screen, on every device and on the big screen. `online.event({ sound })` and `{ toast }` reach every device too: use them in code that only the host runs. `ctx.online` always exists. Check with `python3 tools/same_feel.py <game>`.

### Kit games

```js
const kit = createKit(root, ctx, { GAME, STORE_KEY, online, setupGame, renderCenter, seatInfo, cpuTurn, cpuPlay, phoneView, phoneAct, restoreGame, cpuDelay });
```

- `GAME`: title, rules, min, max, defaultCpus, levels, options, plus optional startLabel, cpuLabel, counts, panelFirst, and `hotseat` (several people share one screen; the panel follows whoever's turn it is).
- `cpuTurn(G)` returns the seat that should act now or -1. The kit calls `cpuPlay(G, pi)` after `cpuDelay(G)`. Every CPU delay, kit or classic, is multiplied by `cpuPace()` from `shared/pace.js` (Relaxed 2.2×, the default; Quick 1×). The loader adds the setup choice to every game; on the TV the host picks it in the lobby. Games also use this for their own clock: return any seat and handle round breaks or timeouts in `cpuPlay`.
- `phoneView(pi)` drives both the phone controller and the panel on one screen, so each decision is written once.
- `hideSecrets(G, seat)` blanks everyone else's cards in what a device receives. `moment(seat, text)` stamps the best moments.
- `finish(order, title, note)`, `say(text)`, `winsText(name)`; the kit fixes "You starts" into "You start".
- `renderCenter` may include `data-act='{"a":…}'` elements: on one screen, tapping them sends that action for the current player.

### Shared UI

The look is Indian matchbox labels; the design is `docs/superpowers/specs/2026-12-24-khelo-redesign-design.md`. The loader gives every game `label.css`, `host.css` and `play.css`, then the card table or `board.css`, then its own CSS, then `sheets.css`. Build new UI from these:

- **Setup, rules, results:** `app/sheets.js` wraps the game's own fields in the matchbox. Seats come from `shared/seats.js`, results from `shared/results.js`.
- **Play:** `.gamebody` is a size container called `play`. Lay out with `@container play`, never the window: tall, wide, and wide but short. Player rows (`shared/players.js`) lift on their turn; `.dock` holds the status and actions.
- **Typing:** while a phone's keyboard is open, `app/keyboard.js` adds `typing` to every game host. Show only what the player needs then, with `:host(.typing)`.
- **Timers** are burning matches: `<khelo-match left total>`.
- **Sound switch:** one per device, in `shared/mute.js`. Games only need `<button id="soundBtn">`; the loader wires it. Never add a sound setting to a game.
- **Sounds** are recordings, listed in `shared/sounds.js`. Never make a sound with code.

### Shared widgets

**Any device, any role.** In code and in these docs, "TV" is shorthand for the big screen and "phone" for a player's device. Both can be a phone, tablet, laptop or TV. Text that players see never assumes a device: say "big screen", "your device", "your own screen".

**Games feel like games on phones.** On a touch screen, play never scrolls: `html.playing` locks the page (no pull-to-refresh, rubber-banding, double-tap or pinch zoom, text selection or long-press menus) and the game's own layout fits its container. Only the remote scales down as a safety net (`.phmain.inplay`, `keepInside`). `tests/offline/game_feel.py` fails if a game can scroll. Menus and setup forms still scroll.

**TV browsers are old.** A 2024 Samsung or LG has Chromium 108. Don't use newer CSS or JS, such as `color-mix()`: tint a colour with `linear-gradient(rgb(255 253 245/.7) 0 0),var(--c)`. `tests/engine/bigscreen.mjs` checks. Older than Chromium 105 gets a plain message in `index.html`.

**Works offline and installs as an app.** `manifest.webmanifest`, `icons/`, and `sw.js` (network first, then the saved copy, so online is always the newest version). The fonts, Mukta and Shrikhand, are in `fonts/` (OFL), declared in `app/fonts.css`, so nothing loads from Google. The first visit saves every loaded file (`app/offline.js`). New file types need a content type in `server/server.js`.

**Short text.** Labels and headings stay short. An explanation goes behind an ⓘ that shows on hover, tap or focus (not a button): `<div class="infohead"><h2>Title</h2><span class="info" tabindex="0" aria-label="…">i<span class="tip">…</span></span></div>` (styles in online.css). Don't add explanatory paragraphs to screens.

**Phones are remotes.** The board lives on the TV. A phone shows only what its player needs, fits 390 × 844 without scrolling, and stays fun (things move on the phone too). Don't put a copy of the board on a phone unless the player must pick squares on it, or there is no TV (phone-only play). Phones make no sound: only the TV plays sound (phones may vibrate).

**Phone-only play** (`#table`). One phone opens `/?table#big` in a hidden iframe (`iframe.tablehost`), so the normal TV code runs there unchanged and that phone joins its own room as a player. Its wake lock keeps the screen on; if it sleeps, the game pauses for everyone. With `tv.table` set, the TV page saves under its own key, makes no sound and posts the room code to the parent. Every device then shows the real game (`online/device.js`), at any size (`tests/online/devices.py`). It goes through the same relay as big picture, so it works on Wi-Fi and mobile data alike.

**Cards are drawn in one place.** `games/shared/cards.js` (`cardHtml(desc, extra)`) and `cards.css` draw every playing card, on the TV table, in one-screen play and on phones: corner indices, a big centre symbol, court cards, Colour Clash cards (`colr`, `wild` for the four-colour centre) and the patterned back (`desc` null). Size a card with `--cw`, never by restyling its insides. On remotes a hand is rows of overlapping cards (`handHtml` in online/boards.js) and the table group is big and centred (`glow` colours its caption).

`games/shared/widgets.js` renders boards that work both in the kit panel and on phones: `grid`, `dots`, `keys`, `form`, `text`, `role`. `games/shared/remote.js` adds the phone remotes: `dice` (3D, spins on tap, tumbles when the view's `roll` counter changes), `tokens`, `journey`, `wallet` (counts up or down), `columns`, and `stack` to show several. A view's `board.kind` picks one. A long list never goes under the controls, because the remote shrinks to fit: give the view `lists` (tabs) or, with no board, `list`. A square with a `deed` opens its Business card (`business/deed.js`), the same card as on the board. Text inputs keep their drafts and focus across re-renders. `board.onTable` means the table itself is the controller on one screen, so the panel hides; `board.public` lets spectators see it.

## Scaling

The server keeps rooms in memory, so it is not stateless: a TV and its phones must reach the same process. Keep `replicas: 1` (and the `Recreate` strategy). A deploy or restart ends every open room. Measured on one core: 600 busy rooms (4,200 connections, 5,100 messages a second) used 22% CPU and 113 MB. Real games send about 3.5 KB/s per room. To run several pods you would need either routing by room code or a shared message bus such as Redis.

## Conventions

- The owner's coding style, always: simple, readable code like a senior engineer writes. One step per line. Small functions named for intent. Use built-in features before custom code. No comments unless a non-obvious why needs one line of at most 7 words. Long flags in scripts. Match the existing style and keep diffs small.
- New pure logic (rules, AI, data) goes in its own module next to the game, with no DOM access.
- Shared helpers live in `games/shared/`. Don't copy them into games.
- Never use `document.*` inside a game except `createElement` and the keydown listener; use `root`.
- Wording is plain and friendly, sentence case. "Colour" in UI text. Avoid trademarks: Word Tiles, Business, Colour Clash.
- Adding a game: folder under `web/games/<id>/`, entry in `app/registry.js`, card in `index.html`, player counts in `RULES` in `online/core.js`, tests.

## Quality bar

The owner asked for real QA, not a glance. Before saying something works:

1. `npm run lint` is clean.
2. Run the tests for what changed, and the full suite before handing over.
3. `python3 tests/ui/layout_audit.py` must report 0 problems. It opens every game's setup, play and rules screens at five sizes and measures cut-off text, words split across lines, overlapping or tiny controls, boxes touching, text jammed against boxes, sideways scrolling and duplicate button labels. `tests/ui/bigscreens.py` runs the same audit on every big picture TV and phone screen. Annotated screenshots land in `/tmp/audit/`. If the audit flags something that is genuinely fine, teach `tests/ui/audit.js` why instead of ignoring it.
4. Look at screenshots of every screen touched, on a phone (390 × 844) and the TV (1600 × 900 and 2560 × 1440). The audit can't judge taste.
5. Play the flow end to end: one screen against the CPU, and big picture with phones.
6. Nothing pops in. Anything that waits on the network sits behind `showLoading()` / `hideLoading()` from `app/splash.js` until its screen is complete: opening big picture (until the QR is drawn), a phone joining (until the lobby arrives), a game's first open, a phone board's download. A game that needs data before it can show (Word Tiles' dictionary) exports `preload()`, and the loader waits for it. `tests/online/loading.py` watches these on a slowed-down connection.
7. The server must survive bad input: `tests/server/hardening.mjs` sends a `//` request and a malformed WebSocket message and checks it keeps running. Don't bring back `new URL(req.url, …)` or an unguarded `handleMessage`, and keep `Cache-Control: private, no-cache` (Cloudflare turns plain `no-cache` into 4 hours of browser caching).

Work from the GitHub repo (shobitpuri/khelo, branch main): it holds changes made outside these sessions. Zips leave out every `node_modules` folder.

Tests must be able to fail. When you finish work the owner needs to act on, end with an explicit "what to change where" list.
