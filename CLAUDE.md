# Khelo

Family games web app: 18 games, played on one screen or in **big picture mode** (a TV or laptop shows the live board and phones are the controllers). No accounts, no ads, no build step. Live at https://khelo.shobitpuri.com on the owner's Kubernetes homelab behind Cloudflare.

Read `HANDOVER.md` for product decisions and history, `DEPLOY.md` for shipping.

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
    base.css, menu.css
  online/               big picture mode (runs on the TV page and on phones)
    core.js             RULES (player counts per game), storage, WebSocket link, QR helper
    tv.js               TV: room, lobby, seats, house rules, running the game, syncing phones, banners
    phone.js            phone: join, lobby, host controls, controller screen, board mirror
    boards.js           phone boards: chess, star board, Word Tiles, cards, ticket, shared widgets
    sheets.js           phone pop-up sheets: confirm, host menu, Business trade builder
    routing.js          #big, #join, ?room=CODE and ?frame routes
    vendor/qrcode.js    qrcode-generator (MIT)
    online.css
  games/
    <id>/<id>.js        export function mount(root, ctx): the game's UI and flow
    <id>/<id>.html      markup (classic games); kit games share kit/kit.html
    <id>/<id>.css       styles, scoped by the game's shadow root
    <id>/*.js           pure logic split out: rules, engine, ai, board data, word lists
    kit/                card-table kit for turn-based party and card games
    shared/             util, dice, sound, toast, overlays, confetti, places, widgets
```

Games by kind:

- **Classic** (own markup and flow): ludo, snakes, business, chess, wordtiles, checkers, connect4.
- **Kit** (`createKit`): clash, bluff, donkey, tambola, seep, npat, tictactoe, rmcs, dots, hangman, atlas.

## Contracts

### Mounting

`mount(root, ctx)` receives a shadow root that already holds the game's markup and styles. It must set `ctx.boot()` (start or restore) and `ctx.resume()` (re-render when shown again). `ctx` carries:

- `active()`: whether this instance is the one on screen. Timers and keyboard handlers must check it.
- `home()`: go back to the menu.
- `online` (big picture only): `{ active, mirror, me, send, changed, event, speak, adapter }`.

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
  snapshot() {}, apply(state) {}, watchOnly   // optional: phones run a mirror of the board
};
```

Call `online.changed()` at the end of every render and `online.event({ big, text, color, ids, win })` for big moments.

### Kit games

```js
const kit = createKit(root, ctx, { GAME, STORE_KEY, online, setupGame, renderCenter, seatInfo, cpuTurn, cpuPlay, phoneView, phoneAct, restoreGame, cpuDelay });
```

- `GAME`: title, logo, lead, rules, min, max, defaultCpus, levels, options, plus optional note, startLabel, cpuLabel, counts, panelFirst, and `hotseat` (several people share one screen; the panel follows whoever's turn it is).
- `cpuTurn(G)` returns the seat that should act now or -1. The kit calls `cpuPlay(G, pi)` after `cpuDelay(G)`. Games also use this for their own clock: return any seat and handle round breaks or timeouts in `cpuPlay`.
- `phoneView(pi)` drives both the phone controller and the panel on one screen, so each decision is written once.
- `finish(order, title, note)`, `say(text)`, `winsText(name)`; the kit fixes "You starts" into "You start".
- `renderCenter` may include `data-act='{"a":…}'` elements: on one screen, tapping them sends that action for the current player.

### Shared widgets

`games/shared/widgets.js` renders boards that work both in the kit panel and on phones: `grid`, `dots`, `keys`, `form`, `text`, `role`. A view's `board.kind` picks one. Text inputs keep their drafts and focus across re-renders. `board.onTable` means the table itself is the controller on one screen, so the panel hides; `board.public` lets spectators see it.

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
3. Look at screenshots of every screen touched, on a phone (390 × 844) and the TV (1600 × 900 and 2560 × 1440). `tests/ui/bigscreens.py` and `tests/ui/screens.py` take them.
4. Play the flow end to end: one screen against the CPU, and big picture with phones.

Tests must be able to fail. When you finish work the owner needs to act on, end with an explicit "what to change where" list.
