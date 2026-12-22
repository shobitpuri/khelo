# Khelo: handover

Khelo is a family games web app: twelve games in one page (seven board games, four card games and Tambola), playable on one screen (pass and play, or against the computer), or in **online mode**, where a TV or laptop shows the game and everyone plays from their own phone. This file covers everything decided and built so far, so that the next person or agent can carry on without the original conversation.

- Deploying: see `DEPLOY.md`.
- Live offline version (no online mode, because that preview can't open WebSockets): the claude.ai artifact "Board games", https://claude.ai/artifact/TLiSihSZJjb7gYAzod28UM (artifact slug `d54e46f7-479d-4b76-b95b-1b916565d516`).
- Target address for the deployed app: `https://khelo.shobitpuri.com`.

---

## 1. What the owner wants

The owner is building a polished, friction-free set of family games:

- **No accounts, no ads, nothing to install.** Anyone should be able to play straight away.
- **Excellent UI and UX**, mobile-first and fully responsive. Every screen has an obvious way back.
- **Exciting play.** Ludo's dice are deliberately "lucky" to create chaos and cuts. Big moments on the TV must be "massive, loud and fun, really visible on the TV".
- **Online mode is TV mode, Jackbox style.** A browser on a TV or laptop is the shared live feed of the real game board. Phones join by QR code and act as controllers. The owner chose a TV-only online mode on purpose, to keep it simple: anyone without a TV uses a laptop or a spare phone as "the TV".
- **Hidden-hand games** (cards) should be online or against the CPU only, never pass-and-play. That is why online mode came before card games.
- When choosing between options, pick **the simplest one with the least friction**.

## 2. How the work went (decision log)

1. **Ludo.** 2–4 player pass and play with a choice of colour, name and player count, and full standard rules.
   - Owner feedback: plain random dice felt dull and seemed to repeat.
   - Added "lucky dice": a weighted roll that more often gives numbers that create cuts, escapes and comebacks, with an anti-repeat rule. It uses `crypto.getRandomValues`.
   - House rules can be switched in setup: lucky dice, three sixes lose the turn, extra roll for getting a token home, a 1 also brings a token out.
2. **Game select screen.** A menu with cards for every game.
3. **Snakes & Ladders** with "drama dice", and **Business** (Indian Monopoly-style, ₹, Indian cities).
4. The owner asked why Business left out three rules. Added **auctions** (bids of +₹100, +₹500 or +₹1,000, or pass), **trading** (cities and cash between players) and **mortgages**, plus building houses and hotels evenly.
5. **Chess.** A full rules engine (verified with perft on the standard test positions), clock options, and a computer opponent at three levels.
6. **Navigation.** Every game has a "‹ Games" button (labelled on phones), an "All games" link on its setup and game-over screens, and browser back works.
7. **CPU players in every game.** Each seat in setup has a Person/CPU toggle.
8. **One file.** Everything merged into a single `index.html`, with each game in its own shadow root.
9. **More games.** The owner asked for "Scrabble", which is built as **Word Tiles** because Scrabble is a trademark. It uses the public-domain ENABLE word list (168,551 words), compressed into the page. Also added **Chinese Checkers** and **Connect 4**.
10. **What to add next?** The owner explained the hidden-hands problem and proposed online rooms plus a TV mode. We agreed:
    - Online mode = TV mode only. The TV must be a browser, not casting.
    - The TV hands out QR codes.
    - The first phone to join is the host. The owner said "figure it out", and this was the simplest choice.
    - The TV is the authority that runs the game.
    - Build every game online at once ("do everything").
    - Big-moment banners on the TV must be huge.
11. **Hosting.**
    - The owner has a Cloudflare account and the domain `*.shobitpuri.com`, and runs a Kubernetes homelab for `*.shobitpuri.com` apps.
    - `games.shobitpuri.com` is taken, so we use `khelo.shobitpuri.com`.
    - Delivery is a zip with code and instructions that another agent will deploy.
12. **Modular code and this handover**, as requested.
13. **Card games and Tambola.** The owner asked for UNO, Bluff, Donkey, Tambola and Seep. Built as:
    - **Colour Clash**: UNO-style, renamed because UNO is a trademark (same reason as Word Tiles). It has its own card designs.
    - **Bluff**.
    - **Donkey** (Gadha).
    - **Tambola** (Housie).
    - **Seep** (Sweep), with 2 players or 2 teams.

    They share a card-table kit, so each game file holds only its rules, table drawing, CPU and phone view. Hidden hands mean that on one screen it is always you against the computer. With family, they play in online mode, with hands on phones.
15. **First live test, then fixes (22 Dec 2026).** The owner played Ludo on khelo.shobitpuri.com on a 32-inch 2K screen and reported:
    - no clear way out of TV mode (renamed **big picture mode**), and "Close this room" did nothing because an empty game layer covered it;
    - the lobby claimed "Ludo" before the host had picked anything;
    - the game didn't scale on a big screen;
    - the host couldn't choose house rules;
    - phones had no board or animation, and choosing "Token 1–4" from a list was hard to follow;
    - a room with everyone gone stayed stuck until storage was cleared;
    - the separate "Cards and Tambola" section was unwanted.

    All of these are fixed; see section 6. The owner also asked for a **spectate mode** and more **card animations**.
14. **Quality pass**, as requested: automated rule scenarios, CPU autoplay with reloads, online autoplay from phones, and screenshots of every screen at phone, laptop and TV sizes. Problems found and fixed are listed in section 7.

## 3. Repository layout

```
build.py                    builds server/public/index.html from src/
src/shell/index.html        the menu page (game cards); build input for the shell
src/games/*.html            one page per game (rules, engine, UI, CPU, online adapter)
src/games/kit/              shared card-table kit for the card games and Tambola:
  head.html                   styles (table, seats, cards, hand panel, ticket, overlays)
  body.html                   header, table, hand panel, setup (you + CPUs), rules, over
  table.js                    deck helpers, sound, setup, seats, hand panel, CPU scheduling, online adapter
src/games/words/            ENABLE word list, front-coded + gzip + base64 (inserted into Word Tiles at build)
src/online/online.html      online-mode markup (TV and phone screens)
src/online/online.css       online-mode styles (menu strip, TV, phone)
src/online/qrcode.js        qrcode-generator 2.0.4 (MIT, Kazuhiko Arase), inlined
src/online/modules/         online-mode code, joined in this order:
  core.js                     game limits, storage, WebSocket link with reconnect, QR helper
  tv.js                       TV: room, lobby, seats, running the game, syncing phones, banners, reactions
  phone.js                    phone: join, lobby, host controls, controller screen
  boards.js                   phone boards: chess, star board (Chinese Checkers), Word Tiles board and rack
  sheets.js                   phone pop-up sheets: confirm, host menu, Business trade builder
  routing.js                  #tv, #join and ?room=CODE routes; /healthz check
server/server.js            Node HTTP + WebSocket relay (rooms in memory)
server/public/index.html    the built app (commit it; the Docker image copies it)
Dockerfile, k8s/            container and Kubernetes manifests
tests/engine/               Node tests: chess perft and AI, Chinese Checkers and Word Tiles simulations
tests/offline/              Playwright tests of the single-file app (menu, navigation, every game, CPUs)
tests/online/               Playwright tests with a TV page and several phone pages (cards_online.py plays each card game from phones)
tests/online/bigpicture.py  17 checks: menu entry, lobby, close and confirm, spectator, house rules, phone board, token tap, 2560 scaling, auto-close, phones told on close
tests/ui/bigscreens.py      screenshots every game on the big screen and the host phone
tests/rules/card_rules.py   41 rule scenarios for the card games and Tambola (uses the ?test hook)
tests/ui/                   screens.py screenshots every screen at three sizes; sheet.py makes contact sheets
tests/offline/cards.py      plays a card game against CPUs on one screen, with a reload part-way
```

## 4. Building

```sh
python3 build.py      # writes server/public/index.html (about 830 KB, about 350 KB gzipped)
```

`build.py` takes each game page and:

- moves its CSS into a `<template id="tpl-<game>">`, rewriting `:root{` to `:host{display:block;` and `body{` to `.gamebody{`;
- wraps its script as `GAME_CODE.<game> = function (root, ctx) {…}`.

It then rewrites these lines, and stops with an error if any of them is missing:

| In the game page | Becomes |
| --- | --- |
| `const $ = id => document.getElementById(id);` | `root.getElementById` |
| `document.querySelectorAll`, `document.body.appendChild`, `document.elementFromPoint` | scoped to the shadow root |
| `goHome()` | `ctx.home()` |
| the hot-reload snapshot line and the boot line | `ctx.boot = () => start({}); ctx.resume = () => render();` |
| `document.addEventListener('keydown', e => {` | gains `if (!ctx.active()) return;` |
| `function scheduleCpu() {\n  clearTimeout(cpuTimer);` | gains `if (!ctx.active()) return;` |
| `const online = { active: false, changed() {}, event() {} };` | `ctx.online \|\| {…}` |
| `<!-- @kit head.html -->`, `<!-- @kit body.html -->`, `/* @kit table.js */` | the files from `src/games/kit/` (done first) |

**Rules every game page must follow** so the build works:

- Exactly `const $ = id => document.getElementById(id);`.
- The standard `goHome` block, the `window.claude?.hot?.snapshot?.(() => S);` line and the standard boot line.
- One `document.addEventListener('keydown', e => {`.
- A `scheduleCpu()` that starts with `clearTimeout(cpuTimer);`.
- A `render()` that ends with `scheduleCpu();` and then `online.changed();`.
- The `online` line just above `const STORE_KEY = '<key>-v1' + (online.active ? '-online' : '');`.
- Never name a variable `root`: it hides the shadow root.
- No other `document.*` calls; the build refuses them.

Classic game pages still open on their own (serve `src/games/` over HTTP). Word Tiles and the kit games need the build: Word Tiles gets its word list there, and the kit games get their kit there.

**Writing a kit game.** Define these before the kit include:
- `online` and `STORE_KEY`.
- `GAME`, which holds `title`, `logo`, `lead`, `rules`, `min`, `max`, `defaultCpus`, `levels` and `cpuDelay`, plus optional `counts`, `note`, `startLabel`, `cpuLabel` and `panelFirst`.

Then write these functions:
- `setupGame(G)`
- `restoreGame(G)` (optional)
- `renderCenter(G)`, which returns HTML
- `seatInfo(G, pi)`
- `cpuTurn(G)`, which returns the seat that should act now or -1
- `cpuPlay(G, pi)`
- `cpuDelay(G)` (optional)
- `phoneView(pi)` and `phoneAct(pi, action)`

The same `phoneView` drives the hand panel on one screen and the phone controller online, so each decision is written once. Use `finish(order, title, note)` to end a game, and `winsText(name)` and `say()` for messages. The kit fixes "You starts" into "You start".

**Test hook.** With `?test` in the address, `window.__khelo.ctx(id).inspect()` returns `{ S, phoneView, phoneAct, render, newGame }` for a kit game. The rule scenarios use it.

## 5. The shell (menu) and offline play

- `GAMES` registry: `{ title, key }` per game. The localStorage keys are `ludo-v1`, `snakes-v1`, `business-v1`, `chess-v1`, `words-v1`, `checkers-v1` and `connect4-v1`.
- `mount(id)` attaches a shadow root, clones the template and calls `GAME_CODE[id](root, ctx)` with `ctx = { active, home }`. Games mount lazily and stay mounted, so switching back resumes them.
- Hash routing: `#ludo`, `#chess` and so on. Cards say "Continue" when a saved game is unfinished.
- Look and feel: a wood-table background, paper cards and the Baloo 2 font (Google Fonts, with a system fallback). Player colours: red #e03a3e, green #1e9e57, yellow #f5b800, blue #2563e0, purple #8b45c7, orange #f0781e.

### Games at a glance

| Game | Players | CPU | Notes |
| --- | --- | --- | --- |
| Ludo | 2–4 | heuristic (`bestToken`: cut, escape, safety) | lucky dice, house-rule toggles |
| Snakes & Ladders | 2–4 | rolls | drama dice |
| Business | 2–4 | buys, bids, builds, mortgages, pays debts, offers and judges trades (`cpuValue`, `cpuBid`, `cpuManage`, `cpuPayDebt`, `tradeIsFair`, `cpuTryTrade`) | ₹15,000 start, ₹500 jail fine, 36 squares, auctions, trades, mortgages, bankruptcy |
| Chess | 2 | alpha-beta negamax with piece-square tables, Easy, Medium and Hard | perft-verified moves, clocks, draw offers, promotion |
| Word Tiles | 2–4 | full move generator (Appel–Jacobson style with cross-checks), 3 levels | ENABLE list, blanks, swaps, bingo +50 |
| Chinese Checkers | 2, 3, 4 or 6 | greedy two-ply | star board, chain jumps, a rule against blocking a home triangle |
| Connect 4 | 2 | negamax with iterative deepening, 3 levels | undo, play again with sides swapped |
| Colour Clash | 2–8 (you + CPUs on one screen) | keeps Wilds, attacks when the next player is low, picks its strongest colour | 108 cards: Skip, Reverse, +2, Wild, Wild +4; drawn card can be played at once; "last card" announced automatically |
| Bluff | 2–6 | plays honestly when it can, bluffs more near the end, calls bluff when the claim is impossible or suspicious | 1–4 cards face down per play; anyone can call Bluff in a 4.5 s window; all pass clears the pile |
| Donkey | 3–6 | ducks under the winning card, cuts with its highest card | Ace of spades leads; follow suit; a cut ends the round and the highest of the led suit picks it up; last holding cards is the Donkey |
| Tambola | 2–12 | marks and claims automatically | valid 3×9 tickets, a number every 6 s with traditional calls spoken aloud, Early Five, three lines, Full House, BOGEY for false claims |
| Seep | 2 or 4 (teams) | prefers captures and seeps, builds houses, throws low cards | bid 9–13, capture by sums, build, add to and raise houses (9–13), fixed houses, seep 50, spades + aces + 10♦ = 100 points; one deal per game |

## 6. Online mode

### How it plays

1. On the TV or laptop, open the site and choose **"Start big picture mode"** (`/#big`). A big QR code and a four-letter room code appear.
2. Phones scan the code (it opens `/?room=CODE`) or open the site and choose **"Join from my phone"**, then type a name. The name and an id are remembered on the phone.
3. **The first phone in is the host (👑).** If the host leaves, the next connected phone becomes host automatically.
4. The host picks the game, the number of CPU players and their strength (Chess, Word Tiles and Connect 4 have Easy, Medium and Hard), then taps Start. House rules stay at their defaults online.
5. People seat in join order, up to the game's maximum. Anyone extra, or anyone who joins late, **watches** and can send reactions; they get a seat in the next game.
6. The TV shows the real game board as a live feed. TV input is switched off, and so is the game's own header and setup. The phones carry every decision.
7. **Big moments** fill the TV with a huge banner: colour burst, spinning rays, shake and a fanfare.
   - Examples: CUT!, HOME!, LADDER!, SNAKE!, CHECK!, CHECKMATE!, QUEEN TAKEN!, JAIL!, SOLD!, DEAL!, HOTEL!, BANKRUPT!, BINGO!, "34 POINTS!", "5 JUMPS!", FOUR IN A ROW!, WINNER!
   - Banners queue up. Phones flash the same moment, and the phones of the players involved vibrate.
8. **Emoji reactions** (😂 🔥 😱 👏 😡 🎉) float up the TV with the sender's name.
9. The host's 👑 menu offers: restart the game, back to the lobby, and "Let the CPU play for" any offline player. That player gets a "Take my seat back" button when they return.
10. When a game ends, the host's phone offers **Play again**, which rotates who goes first, and **Pick another game**.

### What each phone gets per game

| Game | Phone controls |
| --- | --- |
| Ludo | Roll; then one button per movable token, with where it is and whether it can cut. Token numbers show on the TV. |
| Snakes & Ladders | Roll |
| Connect 4 | Seven column buttons |
| Chess | Own board, turned for Black, with legal-move hints, promotion choice, draw offer (the opponent's phone answers) and resign |
| Chinese Checkers | Own star board, turned so your home is at the bottom, with move targets |
| Word Tiles | Own board and **private rack**. Placing tiles previews on the TV live with the score; also Play, Recall, Shuffle, Swap, Pass, and a letter for a blank. The TV never shows racks. |
| Colour Clash | The top card and colour; your hand, where playable cards light up; tap to play (Wilds ask for a colour); Draw or Keep |
| Bluff | Your hand: pick 1–4 cards, then say the rank (or play as the current rank, or pass). During the window everyone else gets a Bluff! button |
| Donkey | The round so far; your hand with only legal cards lit; tap to play |
| Tambola | Your ticket (tap called numbers to mark), the last six numbers, and Claim buttons; won prizes are listed |
| Seep | The floor (cards and houses); tap a card to see what it can do (capture, build, add, raise, throw); bid buttons for the bidder |
| Business | The actions for the moment (roll, buy or auction, bids, jail options, pay or give up, end turn), "Your cities" with Build, Sell, Mortgage and Pay off, a **trade builder**, and incoming trade offers to accept or decline |

### Big picture mode (what changed after the first live test)

- **Name and entry.** It is called "big picture mode" everywhere: the menu strip says "Start big picture mode" (`/#big`; the old `/#tv` still works).
- **Getting out.**
  - In the lobby, a big "✕ Close the room and exit big picture" button.
  - During a game, an "✕ Exit big picture" button appears when the mouse moves; Esc does the same.
  - Both ask for confirmation, tell every phone the room closed, and return to the games.
- **Empty rooms close themselves.** When every phone has gone for 45 seconds, the big screen closes the room and returns to the games. This also clears a restored room that nobody comes back to.
- **No game until the host picks one.** The lobby shows "Big picture" and waits for the host to pick.
- **Scaling.** The game runs inside a same-origin iframe (`/?frame`) laid out at 1600 × 900 or larger, and CSS `zoom` scales it to fill any screen, for example 1.6 on 2560 × 1440. Media queries and vw/vh units inside the game stay consistent because the frame has its own viewport.
  - The parent mounts games into the frame with `frame.contentWindow.khelo.mount(id, ctx)`.
  - Sound uses `allow="autoplay"`. Tambola's spoken numbers go through `ctx.online.speak` on the parent page.
- **House rules.** Each adapter may list `options`: toggles, or choices with `choices: [[label, value]]`. The host sees them in the lobby, and `start(seats, { level, rules })` receives them.
  - Ludo, Snakes and Business: their setup toggles.
  - Chess: the clock.
  - Tambola: calling speed.
- **The board on every phone (mirror).** Adapters with `snapshot()` and `apply(state)` send the full game state to phones, which run the same game code in a "mirror" instance (`ctx.online.mirror = true`, `me`, `send`).
  - Interactive mirrors: Ludo (tap the die, tap a glowing token), Snakes (tap the die), Connect 4 (tap a column), Chess (tap or drag; the board is turned for Black) and Chinese Checkers (tap a marble; the star is turned so your home is at the bottom). Input functions (`roll`, `pick`, `drop`, `commit`, `makeMove`) send intents instead of changing the local copy, and only on your own turn.
  - Watch-only mirror: Business, which keeps its phone buttons.
  - Moves and dice animate on the phone because every intermediate state is mirrored.
  - Word Tiles keeps its own phone board, because racks are secret. Card games keep their hand UI.
- **Spectators.** "Just watch" when joining (or the switch in the lobby). Spectators never get a seat and never become host. They see the board (mirror games) or the table (card games) and can react.
- **Card animations.** In the kit:
  - Cards fly from the player who played them to the table.
  - New cards deal into your hand with a stagger.
  - A seat pulses when its card count changes, red when it picked up.
  - The active seat glows.
  - Phones animate new hand and table cards too.

### Architecture

- **The TV is the authority.** It runs the unchanged game code in an "online" instance (a separate shadow root with `ctx.online.active = true`). Phones only send intents. The TV checks each one through the game's adapter and sends every phone its own view.
- **The server is a dumb relay** with in-memory rooms. It never sees game rules.
- **Recovery.**
  - TV: the TV saves `{code, key, settings, phase, seats, players}` in `khelo-tv` and each game under `<key>-v1-online`. A refreshed TV reclaims the same room with its secret key and resumes the game.
  - Phones: they keep `{id, name, code}` in `khelo-phone` and rejoin by themselves after a refresh, a sleep or a dropped connection, keeping their seat.
- **Wake Lock** keeps the TV screen on. Sound plays only on the TV.
- The menu shows the online strip only when `/healthz` answers `ok`. On the claude.ai artifact and on plain static hosting it stays hidden, and `#tv` or `?room=` quietly return to the menu.

### Game adapter contract

Each game page sets `online.adapter`. Seat limits live in `RULES` in `core.js`.

```js
online.adapter = {
  start(seats, { level }) {},  // seats: [{ id, name, cpu }] in turn order; CPU seats have ids like 'cpu1'
  setCpu(id, cpu) {},          // hand a human seat to the CPU, or give it back
  view(id) {},                 // what this player's phone shows (below); view('') gives the watcher status
  act(id, action) {}           // an intent from a phone; ignore anything that isn't valid right now
};
online.changed();              // at the end of render(): the shell sends any changed views
online.event({ big, text, color, ids, win });  // a big moment; ids get a vibration
```

A view is plain JSON. The phone ignores fields it doesn't get.

```js
{
  me: { name, color, sub },            // seat chip
  turn: true,                          // the phone glows and vibrates when this turns true
  prompt: 'Pick a column',
  status: 'text from the TV status line',
  buttons: [{ label, sub, act, alt, warn, off, disc, confirm }],
  columns: 7,                          // lay buttons out in a row
  board: { kind: 'chess' | 'points' | 'words', ... },
  ask: { title, text, buttons },       // a question for this player (trade offer, draw offer)
  list: { title, items: [{ label, sub, color, buttons }] },
  trade: { me, others },               // Business trade builder data
  note: { n, text }                    // a one-off message, shown once as a toast
}
```

The shell adds room information around the view: lobby settings, host flag, whether you are seated, game over and offline seats.

### Protocol (JSON over `wss://<host>/ws`)

| From | Message | Meaning |
| --- | --- | --- |
| TV | `{t:'host', code?, key?}` | open a room, or reclaim one with its key |
| server → TV | `{t:'room', code, key, players}` | room ready (players = known phones and whether they're online) |
| phone | `{t:'join', code, id, name}` | join; the server tells the TV with `{t:'join', id, name}` |
| server → phone | `{t:'joined', code, screen}` / `{t:'error', reason}` | `no-room`, `room-full`, `removed` |
| TV | `{t:'to', id, data}` / `{t:'all', data}` | to one phone or all phones (arrives as `{t:'data', data}`) |
| phone | `{t:'up', data}` | to the TV (arrives as `{t:'up', id, data}`) |
| server | `{t:'left', id}` / `{t:'screen', online:false}` | a phone or the TV dropped |

The `data` payloads are: TV → phone `{t:'state', s}` and `{t:'event', …}`; phone → TV `{t:'act', act}`, `{t:'react', i}`, `{t:'reclaim'}` and `{t:'host', cmd, …}`. Host commands are `game`, `cpus`, `level`, `start`, `again`, `lobby` and `cpuFor`.

Server details:

- Codes are 4 letters without I or O.
- Ping every 25 s, so dead sockets drop and proxies stay open.
- Rooms with nobody connected expire after 2 hours.
- 256 KB message limit; 12 phones per room.
- Close codes 4000, 4001 and 4002 mean "replaced by another TV tab", "replaced by another tab of the same phone" and "removed".

## 7. Testing

The checks below all passed at handover.

- Engine (Node): `node tests/engine/perft.js` (chess perft matches the published counts), `ai.js` (Hard beats Easy), `checkers_sim.js` and `words_sim.js` (full CPU games finish).
- Offline (Playwright, Python):
  - Start the server (`cd server && npm ci && PORT=8080 node server.js`) after `python3 build.py`.
  - Then run `tests/offline/*.py`. Set `CHROME=/path/to/chrome` to use a system Chrome.
  - They cover menu navigation, back buttons, resume, Business scenarios (build, mortgage, jail, auction, trades, bankruptcy), chess UI (13 checks), CPU-only games in all seven games, and phone headers.
- Online (Playwright, a TV page plus phone pages): `sh tests/online/run_all.sh`. It covers:
  - Connect 4 win with the banner and Play again.
  - Autoplay of Ludo, Snakes and Business with a CPU.
  - Chess and Chinese Checkers moves made from the phones' boards.
  - Word Tiles: live preview on the TV, swap, pass, and the CPU replying.
  - Business: trades between two phones, with a bad offer explained on the phone.
  - Watchers.
  - A TV refresh keeping the room and the game.
  - The host handing an offline seat to the CPU.
  - A host phone refresh rejoining its seat.
  - Back to the lobby.

## 8. Known limits

- One server replica; a restart ends running rooms (the TV reopens a fresh room by itself).
- A player who switches to a different phone gets a new identity, so they watch until the next game; the host can hand their old seat to the CPU.
- The phone's Word Tiles board is 15×15 on a narrow screen; it fits a 360 px wide phone, but the cells are small.
- Baloo 2 loads from Google Fonts; without it the system font is used.

## 9. Next steps (agreed order)

1. Deploy online mode (see `DEPLOY.md`) and play-test with the family on a real TV.
2. Done since: Colour Clash, Bluff, Donkey, Tambola and Seep.
3. Ideas still open:
   - **Rummy**: it fits the kit; it needs melds and a declare step.
   - **Pallanguzhi** (South Indian mancala).
   - **Carrom**, last (needs physics and flick controls).
   - Seep matches to a points target across several deals.
   - Tambola with two tickets per player.

To add a game:

1. Write `src/games/<game>.html` following the rules in section 4.
2. Add it to `GAMES` in `build.py` and to the shell registry.
3. Add a menu card in `src/shell/index.html`.
4. Add its limits to `RULES` in `core.js`.
5. Write its `online.adapter` and `online.event` calls.
6. If the phone needs a new kind of board, add it in `boards.js`.

## 10. Owner's coding preferences

These come from the owner's standing instructions; follow them in this repo.

- Write like a senior engineer: simple and readable, never clever or condensed. One step per line. Small functions named for what they do.
- Use a tool's built-in features before custom code. Build the simplest thing that works, with no extra mechanisms unless asked, and don't restate defaults.
- Comments are off by default. If one is needed: one line, at most 7 words, explaining a non-obvious why.
- Match the existing style and naming, and keep diffs small. Use long flags in scripts (`--silent`, not `-s`).
- Check against the real tool or environment before saying something works. Tests must be able to fail.
- End any answer that needs the owner to act with an explicit "what to change where" list.

## 11. Licences

- `ws` (MIT).
- qrcode-generator (MIT, © 2009 Kazuhiko Arase; "QR Code" is a registered trademark of DENSO WAVE).
- ENABLE word list (public domain).
- Baloo 2 font (SIL Open Font License, loaded from Google Fonts).
- Game names: "Word Tiles" is used instead of Scrabble, and "Business" for the Monopoly-style game, to avoid trademarks.
