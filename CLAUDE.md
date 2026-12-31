# Khelo

Family games web app: 31 games, played on one screen, in **big picture mode** (a TV or laptop shows the live board and phones are the controllers), or **on our phones** (no TV: one phone hosts, everyone plays on their own phone). No account needed, no ads, no build step. Live at https://khelo.shobitpuri.com on the owner's Kubernetes homelab behind Cloudflare.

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

Plain ES modules, served as files. `server/server.js` loads every file under `web/` into memory at start (gzipped where useful), serves them, answers `/healthz`, and runs the rooms at `/ws`: the server plays the games, every device is a window (see **The online engine**). There is no bundler and no transpiler: edit a file, send SIGHUP, reload the page.

```
server/                 server.js (start), site.js (files), gateway.js (connections), rooms.js (every room here),
                        room.js, lobby.js, engines.js, thinkers.js (CPU players think in worker threads),
                        store.js (keeps rooms outside the server), pipe.js (a line to a room on another server),
                        people/ (accounts and all they bring), report.js, counts.js, summary.js, calendar.js, shelf.js (anonymous counts), backroom.js, backroom/ (the owner's page)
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
    portraits.js        animals and characters in the same style, for accounts and achievements; faces.js is the list to pick from
    themes.css          every colour and font by name, for each theme
    count.js            tells the server what is played here and for how long; playing.js knows what that is
    look.js             this device's theme and font; settings.js, settings.css: the page
    sheets.js, about.js  dressSheets(root, id): the setup box, rules and results around every game's own fields
    account.js          who is logged in; me/ (the account pages), plays.js (results of one screen), sync.js (saves on every device)
    live.js             the quiet line of whoever is logged in; notices.js, notices.css: Khelo's own notifications
    howto.js            the window behind the ?: the lesson, and all the rules
    base.css, fonts.css
    splash.css          splash screen: the page stays hidden (html.booting) until the server check and fonts are ready
    splash.js           showLoading(label) / hideLoading(): the same splash as a loading screen, counted, shown at least 0.7 s
  engine/               no screen here: the server uses it too
    table.js            runs one game: checks actions, plans CPU players and timers
    screen.js           shows one game: plays steps in order, shows my own certain moves at once
    tools.js, patch.js  chance and steps for an engine; the difference between two states
    here.js             a table in this browser, for one screen
    speeds.js           Normal, Quick, Turbo
    glance.js           how far a game is and who won, without names; a new game needs a line here
  online/               rooms, on every device
    link.js             the line to the server: numbered messages, silence, a second line, resuming
    table-there.js      a table on the server, with the same shape as one here
    phone.js            a player's device: join, lobby, host controls, remote; play.js picks remote or full game
    device.js           the real game on a player's device
    tv.js               the big screen
    rules.js            RULES (player counts per game), emojis
    core.js             storage, addresses, QR helper
    boards.js           remote parts: card hands, ticket, shared widgets
    pick.js             remote: tabs and small squares for long lists (cities, prizes, answers)
    sheets.js           pop-up sheets: confirm, host menu, Business trade builder
    routing.js          #big, #join, #table, ?room=CODE and ?frame routes
    vendor/qrcode.js    qrcode-generator (MIT)
    online.css
  games/
    <id>/<id>.js        export function mount(root, ctx): the game's UI and flow
    <id>/engine.js      export const engine: the whole game without a screen
    <id>/<id>.html      markup (classic games); kit games share kit/kit.html
    <id>/<id>.css       styles, scoped by the game's shadow root
    <id>/lesson.js      the lesson behind the ?: export const scenes
    <id>/*.js           pure logic split out: rules, ai, board data, word lists
    shared/pace.js      CPU speed on this device: the setup choice, and the button during a game
    shared/fit.js       remote: scale it to fit (keepInside)
    shared/{deck,people,ending,stakes}.js   what engines share: cards, colours, results, betting
    kit/                card-table kit for turn-based party and card games
    shared/             util, die, sounds, moments, match timers, players, results, seats, widgets, remote (phone remotes),
                        and the shared stylesheets: label.css (colours and parts), play.css, board.css, sheets.css, cards.css, widgets.css, remote.css
```

Games by kind:

- **Classic** (own markup and flow): ludo, snakes, business, chess, partychess, wordtiles, checkers, connect4.
- **Alone or together** (kit, with a board of your own): mahjong, solitaire, marbles, sudoku, queens, crossword, tippy (folded paper). Hangman can be played alone too.
- **Board on the kit:** zindagi (a life on a road; `road.js` holds the squares, the camera follows the cars on small screens).
- **Kit** (`createKit`): clash, bluff, donkey, tambola, seep, teendopaanch, teenpatti, poker, npat, tictactoe, rmcs, dots, hangman, atlas, imposter (one screen is passed round).

## Contracts

### Mounting

`mount(root, ctx)` receives a shadow root that already holds the game's markup and styles. It must set `ctx.boot()` (start or restore), `ctx.resume()` (re-render when shown again, and `table.resume()`) and `ctx.setup()` (open the setup, for New game on Home). `ctx` carries:

- `active()`: whether this instance is the one on screen. Timers and keyboard handlers must check it.
- `home()`: go back to the menu.
- `table`: the game, wherever it runs. See below.

Every game saves under its own key, only when `table.kind` is `'here'`.

### The engine

The same engine runs a game on one screen (in the browser) and in a room (on the server). A game is an `engine` with no DOM, timer or clock. Chance comes only from `tools`.

```js
export const engine = {
  options,                         // house rules shown in the lobby
  passAround,                      // several people share one screen
  wholeBoard,                      // players need the real board even when there is a big screen (chess, Word Tiles)
  load,                            // optional: fetch data first (the word list)
  version,                         // raise it when saved states no longer fit: running rooms go back to the lobby
  turnOf(G),                       // seat to move, -1 when over
  setup({ players, level, rules, last }, tools),
  act(G, seat, action, tools),     // true when it counted, false when not allowed, or a sentence that tells the player why
  next(G),                         // what happens by itself: { kind, seat, wait, vary, least } or { kind, at }, or null; kind 'cpu' asks think()
  advance(G, due, tools),          // the other kinds
  think(G, seat),                  // a CPU player's action
  view(G, seat),                   // only what that seat may see; seat -1 is a big screen
  remote(G, seat, busy),           // the remote for that seat, made on the device from its view
  anytime(action)                  // may be tapped out of turn, like Catch
};
```

- `tools.step({ t, ms, ... })` is one thing to show, for `ms`. `set` holds the parts of G to show after it. Steps with `big`, `sound` or `toast` are banners, sounds and notes. `soft` steps may be cut short by the next tap. `only: seat` hides a step from the others.
- Time comes from `tools` too: `tools.timer(seconds)` gives `{ until, total }`. Keep it in `G.timer`, return `{ kind, at: G.timer.until }` from `next`, and draw it with `matchHtml(G.timer)`. It waits while a one-screen game is paused.
- `tools.race()` says that somebody else may be faster (Stop!, a claim): the server decides, nothing is shown early.
- Use `tools.known(card)` before deciding on a card the player can't see yet: on their device it means "wait for the server".
- The UI calls `ctx.table.attach({ play(step, G), show(G, before), expect(action), save })`. `ctx.table` has the same shape on one screen (`kind: 'here'`), on a device in a room (`'device'`) and on the big screen (`'big'`). Never write a branch for one mode when the table can do it.
- `table.act(action)` is enough: a tap during a step is kept, a double tap counts once, a certain move shows at once.
- A new engine needs a line in `tests/engine/games.mjs` (random games: they end, keep every secret, and a move shown early is the move the server makes) and its rules in `tests/rules/`. `same_as_before.mjs` and `classics_as_before.mjs` play 3.3.1 next to the engines, step by step: when you change a rule on purpose, take that game out.
- `tests/online/real_net.py` plays through a bad network and measures. `tests/online/parity.py` compares the modes.

### Kit games

```js
const kit = createKit(root, ctx, { GAME, STORE_KEY, engine, renderCenter, seatInfo });   // returns { canTap, matchHtml, start, viewer, wake }
```

- `GAME`: title, rules, min, max, defaultCpus, levels, options, plus optional sides, counts and steady (the panel always stays). `play(step)` shows a game's own steps.
- `renderCenter(G)` draws the table, `seatInfo(G, pi)` the line under a name. Everything a player can do comes from `engine.remote(G, seat, busy)`: it drives the panel on one screen and the phone, so each decision is written once.
- `renderCenter` may include `data-act='{"a":…}'` elements: tapping them sends that action. The kit fixes "You starts" into "You start".
- CPU speed is Normal (the default), Quick or Turbo (`engine/speeds.js`): `pace` multiplies every CPU wait, `hurry` shows the moves of CPU players faster. The loader adds the choice to every setup and the arrows to every header; in a room only the host has them. All of it is hidden while no CPU plays.
- A button may have a `shape`: squares that show what it needs (`shapeHtml` in `shared/widgets.js`, Tambola's small tickets), with a `short` name.
- The game with the id `donkey` is called Bhabhi.
- A game where people are done one by one plays on for the next places with `shared/playon.js`: `G.ranks` holds the seats in order. `tests/rules/play_on.mjs` plays whole games to the last place.
- `finish`, `moment` and `winsText` live in `shared/ending.js`. `moment(G, seat, text)` stamps the best moments.

### Games to play alone, or together

The design is `docs/superpowers/specs/2026-12-27-solo-games-design.md`. `shared/contest.js` turns a challenge into an engine: rounds, turns on one screen, everyone at once on own devices, time and points. A challenge gives `deal`, `act`, `done`, `points`, `progress`, `hide`, `prompt`, `buttons`, `ending` and `best`.

- The kit takes `drawCenter(box, G)` instead of `renderCenter` when pieces must glide. `shared/solo.js` makes one for contests; `shared/pieces.js` keeps one element per piece; `shared/solo.css` is the layout (add it to the game's `styles`).
- `people: true` in `RULES` and `GAME`: no CPU players. `kinds` in `registry.js` says under which tabs of Home a game goes: board, cards, paper, puzzles.
- `hide(board)` takes out what a player can't know. A device never gets another player's board, except the big screen when one person plays.
- An option with `many: true` lets people pick several choices: each is a bit in one number (`shared/choices.js`). One with `rooms: true` only shows in a lobby.
- An option's choice may have a picture: `[label, value, { picture, note }]`. The setup and the lobby show those as cards.
- `engine.best(G)` is what one screen remembers for you. `engine.keepsTime`: a saved game keeps its clock. `engine.waitingFor(G)`: a room gives someone who is gone 20 seconds, then stops waiting.
- Pieces with a `z-index` live inside `isolation: isolate`, or they cover the windows.

### Shared UI

The look is Indian matchbox labels; the design is `docs/superpowers/specs/2026-12-24-khelo-redesign-design.md`. The loader gives every game `label.css`, `host.css` and `play.css`, then the card table or `board.css`, then its own CSS, then `sheets.css`. Build new UI from these:

- **Setup, rules, results:** `app/sheets.js` wraps the game's own fields in the matchbox. Seats come from `shared/seats.js`, results from `shared/results.js`.
- **Play:** `.gamebody` is a size container called `play`. Lay out with `@container play`, never the window: tall, wide, and wide but short. Player rows (`shared/players.js`) lift on their turn; `.dock` holds the status and actions.
- **Typing:** while a phone's keyboard is open, `app/keyboard.js` adds `typing` to every game host. Show only what the player needs then, with `:host(.typing)`.
- **Timers** are burning matches: `<khelo-match left total>`.
- **Sound switch:** one per device, in `shared/mute.js`. Games only need `<button id="soundBtn">`; the loader wires it. Never add a sound setting to a game.
- **Sounds** are recordings, listed in `shared/sounds.js`. Never make a sound with code.

### Lessons

The ? shows a game as a short film that plays by itself, with nothing to tap: `docs/superpowers/specs/2026-12-30-lessons-design.md`. `games/<id>/lesson.js` exports `scenes`, 3 to 6 async functions that get a stage `s`, 100 wide and 62 high on every screen (`shared/lessonstage.js`). `shared/lesson.js` is the player around it: a bar with a part for every scene, 5 seconds back and on, speed.

- **A film has its own time** (`shared/film.js`), so it can be paused, hurried and searched. In a scene only wait with `s.wait`: never `setTimeout`, a promise of your own, or anything by chance.
- `await s.say(text)`, then show it (`s.add`, `s.card`, `s.move`, `s.hop`, `s.roll`), then `await s.tap(text, name)`. The next words wait until the last ones are read, a picture doesn't: `await s.read()` before changing what they are about. `tap`: a finger taps that piece while the words say why. End with `s.write(text)`. Never make the viewer answer or tap. Pieces that several games use are in `shared/lessonparts.js`.
- Draw with the game's own art: put drawings in a file of their own (`ludo/art.js`), so the game and the lesson share them.
- When a rule changes, change the lesson too, and `tests/rules/lessons.mjs`. `python3 tests/ui/lessons.py [game]` goes through a lesson moment by moment and measures it at 8 sizes. Keep it under 75 seconds, most take 40.

### Themes and fonts

Every player picks a theme (Matchbox, Kulfi, Slate) and a font under Settings, for their device only (`khelo-look` in localStorage). `index.html` puts `data-theme` and `data-font` on the page before the first paint.

- Never write a shared colour as a hex value, in CSS, JS or an engine: use its name from `themes.css`, like `var(--ink)` or `var(--p-red)`. A new colour gets a name and a value in all three themes. `tests/engine/themes.mjs` checks this, and that text is easy to read.
- A theme is a material, not a palette: Matchbox is printed card, Kulfi is ice cream, Slate is Bidri (brass in black metal). Pictures with ink lines lie on `--pic-paper` (light on Slate). Its shapes have names too: `--round`, `--round-s`, `--round-b` (buttons), `--round-l` (labels), `--thick` and `--rim` (the edge of a panel), `--rim-b`, `--raise`, `--press`, `--gloss`, `--sheen`, `--field-art` (pages), `--label-art`, `--label-top`, `--turn-glow`, `--brand`. A new panel: `border:var(--thick) solid var(--rim);border-radius:var(--round);box-shadow:var(--raise);background:var(--sheen),var(--paper)`. A page: `background:var(--field-art),var(--field)`. In Matchbox all of these change nothing.
- `--ink` on `--paper` flips in Slate. Text on gold is `--on-gold`, on red `--on-red`, on a page `--on-field`. Outlines are `--line`. Things lying on the table (cards, chess pieces, drawings, QR codes) keep dark on light: `--crd-*`, `--piece-*`, `.art`, `--qr-*`.
- Fonts: `var(--text)` and `font:var(--display-weight) 2em/1 var(--display)`. Never name a font.
- To see a theme, open Settings. To audit one: `KHELO_LOOK='{"theme":"slate","font":"clean"}' python3 tests/ui/layout_audit.py ludo`.

### Shared widgets

**Any device, any role.** In code and in these docs, "TV" is shorthand for the big screen and "phone" for a player's device. Both can be a phone, tablet, laptop or TV. Text that players see never assumes a device: say "big screen", "your device", "your own screen".

**Games feel like games on phones.** On a touch screen, play never scrolls: `html.playing` locks the page (no pull-to-refresh, rubber-banding, double-tap or pinch zoom, text selection or long-press menus) and the game's own layout fits its container. Only the remote scales down as a safety net (`.phmain.inplay`, `keepInside`). `tests/offline/game_feel.py` fails if a game can scroll. Menus and setup forms still scroll.

**TV browsers are old.** A 2024 Samsung or LG has Chromium 108. Don't use newer CSS or JS, such as `color-mix()`: tint a colour with `linear-gradient(rgb(255 253 245/.7) 0 0),var(--c)`. `tests/engine/bigscreen.mjs` checks. Older than Chromium 105 gets a plain message in `index.html`.

**Works offline and installs as an app.** `manifest.webmanifest`, `icons/`, and `sw.js` (network first, then the saved copy, so online is always the newest version). The fonts are in `fonts/` (OFL), declared in `app/fonts.css`, so nothing loads from Google. The first visit saves every loaded file (`app/offline.js`). New file types need a content type in `server/server.js`.

**Short text.** Labels and headings stay short. An explanation goes behind an ⓘ that shows on hover, tap or focus (not a button): `<div class="infohead"><h2>Title</h2><span class="info" tabindex="0" aria-label="…">i<span class="tip">…</span></span></div>` (styles in online.css). Don't add explanatory paragraphs to screens.

**Phones are remotes.** The board lives on the TV. A phone shows only what its player needs, fits 390 × 844 without scrolling, and stays fun (things move on the phone too). Don't put a copy of the board on a phone unless the player must pick squares on it, or there is no TV (phone-only play). Phones make no sound: only the TV plays sound (phones may vibrate).

**Hosting without a big screen** (`#table`). The device opens a room on the server and joins it as its first player. Everyone sees the real game (`online/device.js`). The host is a role: if they leave, the next player leads. When a big screen goes away mid-game, devices switch from the remote to the full game.

**Cards are drawn in one place.** `games/shared/cards.js` (`cardHtml(desc, extra)`) and `cards.css` draw every playing card, on the TV table, in one-screen play and on phones: corner indices, a big centre symbol, court cards, Colour Clash cards (`colr`, `wild` for the four-colour centre) and the patterned back (`desc` null). Size a card with `--cw`, never by restyling its insides. On remotes a hand is rows of overlapping cards (`handHtml` in online/boards.js) and the table group is big and centred (`glow` colours its caption).

`games/shared/widgets.js` renders boards that work both in the kit panel and on phones: `grid`, `dots`, `keys`, `form`, `text`, `role`, `secret` (a card that shows only while a finger holds it, `shared/secret.js`) and `picks` (one of several names or words). `games/shared/remote.js` adds the phone remotes: `dice` (3D, spins on tap, tumbles when the view's `roll` counter changes), `tokens`, `journey`, `wallet` (counts up or down), `columns`, and `stack` to show several. A view's `board.kind` picks one. A long list never goes under the controls, because the remote shrinks to fit: give the view `lists` (tabs) or, with no board, `list`. A square with a `deed` opens its Business card (`business/deed.js`), the same card as on the board. Text inputs keep their drafts and focus across re-renders. `board.onTable` means the table itself is the controller on one screen, so the panel hides; `board.public` lets spectators see it.

## Rooms and servers

Without `STORE_URL`, rooms live in one server's memory: keep one replica, and a restart ends running games. With it (Valkey), every room is saved after each change:

- One server owns a room, on a 4 second lease it renews every second (`store.js`). Without the lease it can't write, so two servers never both run a room.
- A device may reach any server. `gateway.js` finds the room, and `pipe.js` passes the messages on when it lives elsewhere (`ADDRESS` is where other servers reach this one).
- On SIGTERM a server saves and frees its rooms, and devices find them on the next server. After a crash another server takes over when the lease ends.
- `tests/server/many_servers.mjs` updates and kills servers in the middle of a game.

## Accounts

The design is `docs/superpowers/specs/2026-12-30-accounts-design.md`. Optional for players and for the server.

- **Nothing waits for the database.** Without `DATABASE_URL` there is no trace of accounts. When it is away, `database.js` throws `Away` at once, people play as guests, and results wait in `later.js`. No game, room or page may fail because of accounts.
- **Keep it casual:** no ratings, no ranks, no matchmaking. Boards count wins of the week, friends first.
- `server/people/`: `schema.js` holds the tables step by step. Never change a step that has shipped, add one.
- A room only knows an account as a number on a person (`person.account`), and never sends it to anybody. It tells `onEnd` when a game ends and `onKeep` when it goes on another day.
- A kept game (`keeps`) needs the same engine `version`: raising it ends kept games too. `placesOf` in `engine/glance.js` says who came where; a new game needs a line there unless it has a podium.
- Results from one screen are a device's own word: they count for the person and friends, never on the board for everyone.
- The owner looks after accounts at `/back-room/people` (`server/people/owner.js`, `server/backroom/people.*`). It never shows a password, or what somebody plays and with whom. Everything done there is written down.
- `engine/awards.js` is the list of achievements, for the server and the pages.
- **Notifications and who is online:** `docs/superpowers/specs/2026-12-31-notifications-design.md`. Never the browser's own. Tell something with `showNotice` in `app/notices.js`; a kind that the server sends needs a line in `app/me/told.js`.
- Games keep reading and writing `localStorage`. `sync.js` copies it, and a game that changed elsewhere is mounted again (`forgetGame`).
- Try it here: `node tests/server/pretend_database.mjs 5433`, then start the server with `DATABASE_URL` as printed and `DATABASE_LINES=1`. Tests: `tests/server/{accounts,together}.mjs`, `tests/online/accounts.py`.

## Counting, and the back room

The owner sees how Khelo is played on a private page (`server/backroom.js`), which only exists when `BACK_ROOM_PASSWORD` is set. Devices report what they play every 30 seconds to `/tally` (`app/count.js`).

- **Anonymous, always.** A random number per device, the game, the time, and a city or country from Cloudflare. Never a name, message, address or room code, and never joined to a person or an account. Settings can turn it off.
- Anyone can send reports, so `report.js` only lets known words and small numbers in, and every set in `counts.js` has a limit: rooms share the same store.
- **Only the server's own games can be trusted.** A room's result is certain (`winnerOf` in `engine/glance.js`). A one-screen result comes from the browser and can be made up: fine for counting, not for anything people compete over.
- Valkey is for rooms and counts. Anything that must never be lost belongs in a real database, behind one module, like `store.js`.
- Test browsers don't count, unless the address has `?count`. Look at the page with made-up play: `node tests/server/pretend_play.mjs`.

## Conventions

- The owner's coding style, always: simple, readable code like a senior engineer writes. One step per line. Small functions named for intent. Use built-in features before custom code. No comments unless a non-obvious why needs one line of at most 7 words. Long flags in scripts. Match the existing style and keep diffs small.
- **No stand-ins.** A thing with a well-known look (Mahjong tiles, pieces, cards) uses a real, freely licensed set, credited on the game's rules page. Never a home-made or borrowed replacement. If nothing free exists, ask.
- New pure logic (rules, AI, data) goes in its own module next to the game, with no DOM access.
- Shared helpers live in `games/shared/`. Don't copy them into games.
- Never use `document.*` inside a game except `createElement` and the keydown listener; use `root`.
- Wording is plain and friendly, sentence case. "Colour" in UI text. Avoid trademarks: Word Tiles, Business, Colour Clash.
- Adding a game: folder under `web/games/<id>/` with an engine and a `lesson.js`, entry in `app/registry.js`, card in `index.html`, player counts in `RULES` in `online/rules.js`, tests.

## Quality bar

The owner asked for real QA, not a glance. Before saying something works:

1. `npm run lint` is clean.
2. Run the tests for what changed, and the full suite before handing over.
3. `python3 tests/ui/layout_audit.py` must report 0 problems. It opens every game's setup, play and rules screens at five sizes and measures cut-off text, words split across lines, overlapping or tiny controls, boxes touching, text jammed against boxes, sideways scrolling and duplicate button labels. `tests/ui/bigscreens.py` runs the same audit on every big picture TV and phone screen. Annotated screenshots land in `/tmp/audit/`. If the audit flags something that is genuinely fine, teach `tests/ui/audit.js` why instead of ignoring it.
   `python3 tests/ui/midgame.py [game]` does the same **halfway through**: it plays the game, and measures every new situation at 12 sizes, with a laptop at 125% (1536 × 730) and 150% (1280 × 585) scaling among them. Pictures land in `/tmp/midgame/`. A start screen that fits proves nothing: hands grow, buttons come and go.
4. Look at screenshots of every screen touched, on a phone (390 × 844) and the TV (1600 × 900 and 2560 × 1440). The audit can't judge taste.
5. Play the flow end to end: one screen against the CPU, and big picture with phones.
6. Nothing pops in. Anything that waits on the network sits behind `showLoading()` / `hideLoading()` from `app/splash.js` until its screen is complete: opening big picture (until the QR is drawn), a phone joining (until the lobby arrives), a game's first open, a phone board's download. A game that needs data before it can show (Word Tiles' dictionary) exports `preload()`, and the loader waits for it. `tests/online/loading.py` watches these on a slowed-down connection.
7. The server must survive bad input: `tests/server/hardening.mjs` sends a `//` request and a malformed WebSocket message and checks it keeps running. Don't bring back `new URL(req.url, …)` or an unguarded `handleMessage`, and keep `Cache-Control: private, no-cache` (Cloudflare turns plain `no-cache` into 4 hours of browser caching).

Work from the GitHub repo (shobitpuri/khelo, branch main): it holds changes made outside these sessions. Zips leave out every `node_modules` folder.

Tests must be able to fail. When you finish work the owner needs to act on, end with an explicit "what to change where" list.
