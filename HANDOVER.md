# Khelo: handover

Khelo is a family games web app: twenty-two games (eight board games, seven card games, Tambola and six party games), playable on one screen (pass and play, or against the computer), or in **online mode**, where a TV or laptop shows the game and everyone plays from their own phone. This file covers everything decided and built so far, so that the next person or agent can carry on without the original conversation.

- Working on the code: see `CLAUDE.md` (layout, commands, contracts, quality bar).
- Deploying: see `DEPLOY.md`.
- Live offline version (no online mode, because that preview can't open WebSockets): the claude.ai artifact "Khelo", https://claude.ai/artifact/TLiSihSZJjb7gYAzod28UM (artifact slug `d54e46f7-479d-4b76-b95b-1b916565d516`).
- Target address for the deployed app: `https://khelo.shobitpuri.com`.

**The redesign (December 2026).** Every screen now looks like an Indian matchbox label, and every device in a room shows the real game. `docs/redesign/STATE.md` has the decisions and where it stands. Where an older section below describes the old look (wood table, Baloo 2, mirrors of the board, phone boards), the redesign replaced it.

---

## 1. What the owner wants

The owner is building a polished, friction-free set of family games:

- **No accounts, no ads, nothing to install.** Anyone should be able to play straight away.
- **Excellent UI and UX**, mobile-first and fully responsive. Every screen has an obvious way back.
- **Exciting play.** Ludo's dice can be "lucky" to create chaos and cuts (a house rule, off by default since Dec 2026 at the owner's request). Big moments on the TV must be "massive, loud and fun, really visible on the TV".
- **Online mode is TV mode, Jackbox style.** A browser on a TV or laptop is the shared live feed of the real game board. Phones join by QR code and act as controllers. The owner first chose a TV-only online mode to keep it simple; in Dec 2026 they asked for play with "just a bunch of devices" too (decision 23).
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
5. **Chess.** A full rules engine (verified with perft on the standard test positions), clock options, and a computer opponent at three levels. The host can turn on Chess 960 (shuffled back row, castle by tapping the rook) and Crazyhouse (drop the pieces you capture), alone or together.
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
16. **Second play-test round (Dec 2026).** Fixed: two exit buttons in the lobby; the Ludo die not animating on phones and the chess board jumping while scrolling (both caused by re-attaching the phone's board on every update); token numbers removed now that the board is on the phone; Colour Clash got a **Last card!** call that others can catch (the forgetter draws 2); Business lets you sell, mortgage or trade when you land on a city you can't afford; Bluff got a house rule for the call-bluff window and reads "Two 7s"; the menu lost its extra text; three more reactions.
17. **Modular rewrite.** The owner rejected the single bundled `index.html` ("modularity to the max"). The build step is gone: the site is plain ES modules served as files, one folder per game, pure logic (rules, engines, AI, board data, word lists) in their own modules, shared helpers in `games/shared/`, and ESLint guarding undefined names and stray imports. See `CLAUDE.md`.
18. **Six party games**: Name Place Animal Thing, Tic Tac Toe, Raja Mantri Chor Sipahi, Dots and Boxes, Hangman and Atlas. All run on the kit. The kit gained **hotseat** play (several people on one screen, the panel follows the turn), tappable tables, and shared phone widgets (grid, dots, keyboard, answer form, text box, secret role card).
19. **Consistency round (Dec 2026).** Every setup screen now follows Ludo's: player-count tabs, one row per seat with a colour and an editable name, Person or CPU. All 11 kit games build it from `shared/seats.js`, and every game loads the same `shared/setup.css` and `shared/header.css`. Phone headers put the title on its own row. Duplicate controls removed (the phone's Roll button where the die is tappable). An automated layout audit (`tests/ui/layout_audit.py`, `tests/ui/audit.js`) now measures every screen at five sizes, plus every big picture screen, and the suite fails on any finding. It found and fixed a stray brace that had disabled the kit games' phone styles. A splash screen (animated logo) now covers the page until the server check and fonts are ready (at least 0.7 s, at most 2.5 s), so the big picture banner no longer pops in after the games.
20. **Phones are remotes (Dec 2026).** After playing Ludo and Business, the owner reversed decision 15: a copy of the board on the phone made every phone screen scroll. The board now lives only on the TV and each phone shows only what that player needs, made to be fun: a 3D die that tumbles on the phone, big numbered Ludo tokens, a Snakes journey card, a Business wallet that counts, a Connect 4 column dropper. Chess and Chinese Checkers still need a board on the phone, but only the board. Every big picture phone screen must fit 390 × 844 without scrolling; `tests/ui/bigscreens.py` checks it. Big card hands fan into rows of overlapping cards.
21. **Server fixes and no pop-in (Dec 2026).** Three server fixes made live on GitHub main are now part of the code and tested (`tests/server/hardening.mjs`): a request for `//` and a malformed WebSocket message used to stop the server and every game with it; files are sent with `Cache-Control: private, no-cache` so Cloudflare doesn't keep old files in browsers for 4 hours. From here on, work starts from GitHub main. The owner saw big picture open with an empty QR box: the TV's hidden game frame downloaded all 19 games (188 files, 7 s on a slow link) before connecting. The frame now loads only the game being played (fetched when the host picks it) and the rest in the background, and the splash became a shared loading screen (`app/splash.js`) that covers opening big picture, a phone joining, a game's first open and a phone board's download. The menu prefetches games after it opens. Phones prefetch a picked game that draws a board on them. Menu cards had two picture heights (a square drawing stretched its band past 16:10); every band is now square with the drawing fitted inside, and `tests/offline/menu_single.py` checks they match. The online card-game test only acts on its own turn now (it used to toggle cards while waiting, which made Bluff run past its time limit). Leaving big picture with the browser's back button left a blank screen (menu and TV both hidden); routing now shows the screen the URL points to, and `tests/online/back_button.py` covers back and forward around big picture, the join page and games.
22. **Card games redrawn (Dec 2026).** The owner found the cards small and plain on both screens. Cards now come from one renderer (`games/shared/cards.js`, `cards.css`) with real corner indices, court frames, Colour Clash cards with an inset border and four-colour wilds, and a patterned back. On the TV the felt fills the screen, players sit around it in turn order with their colour, initial and card backs, and the centre cards are about three times larger. On phones the top card or trick sits big and centred on felt (the Clash top card glows in the current colour) and the hand is rows of large overlapping cards. The party games share the kit, so they gained the around-the-table seats too. Also: phones are silent now (the dice rattle moved off them; only the TV makes sound), the phone die lands face-on, and the TV lobby no longer re-pops every name when the CPU count changes (only a newcomer pops in; `tests/online/lobby_steady.py`).
23. **CPU speed, phones without a TV, and a new name (Dec 2026).**
   - **CPU speed.** Families said CPUs moved too fast to follow. Every CPU delay is now multiplied by `cpuPace()` (`games/shared/pace.js`): Relaxed (2.2×, the default) or Quick. The choice sits under CPU strength on every setup screen while a CPU is playing, is remembered on the device, and the host can change it in the big picture lobby.
   - **Colour Clash: forgetting "Last card!".** A player down to one card who doesn't call it can be caught by anyone (CPUs too, after a short delay) and draws cards. It's a lobby and setup house rule: Off, 2 cards (default) or 4 cards.
   - **Phones without a TV ("Host a game").** Options weighed: (a) LAN only, phones talking directly over WebRTC: no server cost, but browsers can't find each other on a LAN without a signalling server anyway, and it breaks on guest Wi-Fi and mobile data; (b) a server-side game engine: the most robust, but every game's rules would have to be rewritten for Node; (c) one phone runs the normal TV page in a hidden frame and everyone joins through the existing relay. Chose (c): it reuses all nineteen games unchanged, works over the internet and on the same Wi-Fi alike (the relay is on the internet either way), and costs no extra server work. The owner asked that wording never assume phones: the big screen and every player's screen can be any device, so player-facing text says "big screen" and "your own device". They also asked for short text: the menu strip is "Play online" with one line and the buttons Big picture mode, Host a game, Join a game (named the way multiplayer games name hosting), and explanations sit behind an ⓘ that shows on hover or tap (`.info`), not a button. Limits: the host phone must keep Khelo open (it holds a wake lock; if it sleeps, the game pauses, and saved state resumes it); closing it ends the room. Ludo, Snakes and Business show a picture of the board above each phone's remote; card games show a strip of seats.
   - **Games feel like games on phones (2.6.0).** On a Pixel 9 in Brave, Ludo scrolled under four players' fingers: the visible screen is about 760 px, the layout needed about 845. Every game now fits the visible height and the page is locked during play, including the phone remotes. Shared fixes: the title moves into the header row on phones (hidden under 480 px), kit seats are one row, card hands fan into one row, and history panels (chess moves, words played) hide on phones. Tambola's prize chips and the repeated categories and word slots in NPAT and Hangman hide on phones too. Whatever still doesn't fit is scaled down (worst case about 80% on a 360×640 phone).
   - **PWA (2.6.0).** Installable (manifest, icons including maskable, Apple touch icon) and playable offline after one visit. The service worker is network first, so a deploy is picked up immediately when online. Big picture and Host a game still need the internet.
   - **3.0.0: the redesign.** Matchbox labels everywhere, the real game on every device, the same sounds and banners in every mode, and three new card games: Teen Do Paanch, Teen Patti and Poker (play chips only).
   - **Lucky dice off by default.** The owner asked for it; it stays as a Ludo house rule.
   - **Join code always visible.** The TV's corner code used to show for 12 seconds after someone joined and then hide, which read as "sometimes it disappears". It now stays in the corner for the whole game.
   - **Messages on setup screens** were drawn under the setup card's blur. Toasts now sit above overlays (`tests/offline/setup_screens.py` checks it).
   - **Name.** "Board games" became **Khelo** as a placeholder. The owner wants something more creative, with the feel of bored kids at home in an Indian household finding a game, but without naming that moment; they turned down Lalten, Mombatti, Chaupal, Light Gayi!, Ek Aur!, Khel Pitara, Dhamaal and Khelkood. The name lives in `index.html` (title, splash, menu top), `app/view.js` (`document.title`) and `server/package.json`.
14. **Quality pass**, as requested: automated rule scenarios, CPU autoplay with reloads, online autoplay from phones, and screenshots of every screen at phone, laptop and TV sizes. Problems found and fixed are listed in section 7.

## 3. Code layout and building

There is no build step. `server/server.js` serves the `web/` folder as plain ES modules and runs the relay. `CLAUDE.md` describes every folder, the mount, adapter and kit contracts, the shared widgets, the commands and the quality bar. In short:

- `web/app/`: entry, registry, lazy game loader, menu routing.
- `web/online/`: big picture mode (TV, phone, boards, sheets, routing).
- `web/games/<id>/`: one folder per game, with pure logic split into its own modules (for example `chess/engine.js` and `chess/ai.js`, `wordtiles/words.js`, `board.js` and `finder.js`, `dots/rules.js`).
- `web/games/kit/`: the card-table kit. `web/games/shared/`: die, sounds, moments, match timers, players, results, seats, widgets, remotes.

**Test hook.** With `?test` in the address, every game is preloaded and `window.__khelo.ctx(id).inspect()` returns `{ S, phoneView, phoneAct, render, newGame }` for a kit game. The rule scenarios use it.

## 5. The shell (menu) and offline play

- `GAMES` registry in `app/registry.js`: `{ title, key, kit }` per game. Each game saves to localStorage under its key (`ludo-v1`, `words-v1`, `npat-v1` and so on).
- `showView(id)` loads the game's files the first time (`app/loader.js`), attaches a shadow root, fills it with the game's markup and styles and calls its `mount(root, ctx)` with `ctx = { active, home }`. Games stay mounted, so switching back resumes them.
- Hash routing: `#ludo`, `#chess` and so on. Cards say "Continue" when a saved game is unfinished.
- Look and feel: matchbox labels in red, gold, teal, navy, rani pink and leaf green, with Shrikhand for names and Mukta for everything else. Player colours: red #e03a3e, green #1e9e57, yellow #f5b800, blue #2563e0, purple #8b45c7, orange #f0781e.

### Games at a glance

| Game | Players | CPU | Notes |
| --- | --- | --- | --- |
| Ludo | 2–4 | heuristic (`bestToken`: cut, escape, safety) | lucky dice, house-rule toggles |
| Snakes & Ladders | 2–4 | rolls | drama dice |
| Business | 2–4 | buys, bids, builds, mortgages, pays debts, offers and judges trades (`cpuValue`, `cpuBid`, `cpuManage`, `cpuPayDebt`, `tradeIsFair`, `cpuTryTrade`) | ₹15,000 start, ₹500 jail fine, 36 squares, auctions, trades, mortgages, bankruptcy |
| Chess | 2 | alpha-beta negamax with piece-square tables, Easy, Medium and Hard | perft-verified moves, clocks, draw offers, promotion, Chess 960 and Crazyhouse |
| Party Chess | 3 or 4 | best-reply search (rivals share one reply), Easy, Medium and Hard | 14×14 cross board, last king standing, pawns queen on their 8th row, grey blockers for players who are out |
| Word Tiles | 2–4 | full move generator (Appel–Jacobson style with cross-checks), 3 levels | ENABLE list, blanks, swaps, bingo +50 |
| Chinese Checkers | 2, 3, 4 or 6 | greedy two-ply | star board, chain jumps, a rule against blocking a home triangle |
| Connect 4 | 2 | negamax with iterative deepening, 3 levels | undo, play again with sides swapped |
| Colour Clash | 2–8 (you + CPUs on one screen) | keeps Wilds, attacks when the next player is low, picks its strongest colour | 108 cards: Skip, Reverse, +2, Wild, Wild +4; drawn card can be played at once; "last card" announced automatically |
| Bluff | 2–6 | plays honestly when it can, bluffs more near the end, calls bluff when the claim is impossible or suspicious | 1–4 cards face down per play; anyone can call Bluff in a 4.5 s window; all pass clears the pile |
| Donkey | 3–6 | ducks under the winning card, cuts with its highest card | Ace of spades leads; follow suit; a cut ends the round and the highest of the led suit picks it up; last holding cards is the Donkey |
| Tambola | 2–12 | marks and claims automatically | valid 3×9 tickets, a number every 6 s with traditional calls spoken aloud, Early Five, three lines, Full House, BOGEY for false claims |
| Name Place Animal Thing | 2–8 (you + CPUs on one screen) | answers from built-in lists, blanks more on Easy, Hard calls Stop | random letter, Stop with 5 s grace, 10 unique / 5 shared, majority challenges strike made-up answers, optional Food column |
| Tic Tac Toe | 2 (hotseat or vs CPU) | minimax, with deliberate slips on Easy and Medium | match to 1, 3 or 5 round wins; starter swaps each round |
| Raja Mantri Chor Sipahi | exactly 4 (you + 3 CPUs on one screen) | the CPU Mantri guesses | secret chits, Raja reveals, Mantri accuses; a wrong pick swaps Mantri and Chor points; 5, 8 or 12 rounds |
| Dots and Boxes | 2–4 (hotseat or vs CPU) | Easy random, Medium takes boxes and avoids third sides, Hard also gives away the fewest boxes when forced | 3×3, 4×4 or 5×5 boxes; closing a box gives another turn |
| Hangman | 2–8 (hotseat or vs CPU) | letter frequency; Hard narrows by the category word list and solves early | shared word with a category, 10 points per letter found, solve for 5 per hidden letter + 20, seven misses |
| Atlas | 2–8 (hotseat or vs CPU) | names an unused place, slipping more on Easy | countries, Indian states and cities, world cities, with aliases (Bombay, USA); turn timer 15/25/40 s; 1–3 lives |
| Seep | 2 or 4 (teams) | prefers captures and seeps, builds houses, throws low cards | bid 9–13, capture by sums, build, add to and raise houses (9–13), fixed houses, seep 50, spades + aces + 10♦ = 100 points; one deal per game |
| Teen Do Paanch | 3 | counts what is still out on Hard | 3-2-5 with 30 cards; trump after five cards; debts paid by taking unseen cards next deal; 3, 6 or 9 deals |
| Teen Patti | 2–6 | weighs its hand against the rivals left, sometimes bluffs | play chips; blind or seen, side show, show, all in with side pots; 5, 10, 20 hands or to the end |
| Poker | 2–6 | plays out random boards to guess its odds | Texas Hold'em with play chips; blinds double every 6 hands, minimum raises, side pots |

## 6. Online mode

### How it plays

1. On the TV or laptop, open the site and choose **"Big picture mode"** under Play online (`/#big`). A big QR code and a four-letter room code appear.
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
| Ludo | A 3D die that spins when tapped and tumbles onto the rolled number (rattle and buzz); your four tokens as big numbered buttons showing where each is, with hints on the movable ones (Out!, Cut!, Home!, Safe ★). The TV numbers the current player's tokens to match |
| Snakes & Ladders | The same die; a card with your square, progress to 100, and the last ladder or snake (animated) |
| Business | Your cash, counting up or down with each payment; the two dice when it's time to roll (also jail and doubles); Buy, Pay, End turn and the rest as buttons; your cities folded away until opened |
| Connect 4 | Seven columns with a mini view of what's in each; tap one to drop |
| Chess | Just the board (no move list or status),  turned for Black, with legal-move hints, promotion choice, draw offer (the opponent's phone answers) and resign |
| Party Chess | Own board, turned so your army is at the bottom, with move hints and resign |
| Chinese Checkers | Own star board, turned so your home is at the bottom, with move targets |
| Word Tiles | Own board and **private rack**. Placing tiles previews on the TV live with the score; also Play, Recall, Shuffle, Swap, Pass, and a letter for a blank. The TV never shows racks. |
| Colour Clash | The top card and colour; your hand, where playable cards light up; tap to play (Wilds ask for a colour); Draw or Keep |
| Bluff | Your hand (big hands fan into two rows): pick 1–4 cards, then tap the rank (or play as the current rank, or pass). During the window everyone else gets a Bluff! button |
| Donkey | The round so far; your hand with only legal cards lit; tap to play |
| Tambola | Your ticket (tap called numbers to mark), the last six numbers, and Claim buttons; won prizes are listed |
| Seep | The floor (cards and houses); tap a card to see what it can do (capture, build, add, raise, throw); bid buttons for the bidder |
| Teen Do Paanch | Your hand; four buttons for whoever picks trump; face-down cards to take from anyone who owes you |
| Name Place Animal Thing | The letter, a countdown and one box per category (typed answers keep their place while the screen updates); Stop!; afterwards everyone's answers with Challenge buttons and Next letter |
| Tic Tac Toe | The 3×3 board; tap a square |
| Raja Mantri Chor Sipahi | Your secret chit; the Mantri gets a button for each suspect |
| Dots and Boxes | The dot grid; tap between two dots |
| Hangman | The word so far, a keyboard with used letters marked, and a Solve box |
| Atlas | The letter, a countdown, a text box and Give up |
| Business | The actions for the moment (roll, buy or auction, bids, jail options, pay or give up, end turn), "Your cities" with Build, Sell, Mortgage and Pay off, a **trade builder**, and incoming trade offers to accept or decline |

### Big picture mode (what changed after the first live test)

- **Name and entry.** It is called "big picture mode" everywhere: the menu strip button says "Big picture mode" (`/#big`; the old `/#tv` still works).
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
  - Chess: Chess 960, Crazyhouse, the clock.
  - Tambola: calling speed.
- **The real game on every device.** Without a big screen, every device runs the same game code and plays the same moves (`online/device.js`, `playback.js`). `snapshot(id)` leaves out what that player may not see. With a big screen, Chess, Party Chess, Chinese Checkers and Word Tiles still show the real board; the others give a remote.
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

Layout: `tests/ui/layout_audit.py` must report 0 problems (it is part of the full run). `tests/offline/setup_screens.py` checks every setup screen follows the shared pattern.

Start the server (`npm start` after `cd server && npm ci`), install ESLint once (`npm install`), then run everything with `CHROME=/usr/bin/google-chrome npm test` (`tests/run_everything.sh`). It lints, then runs:

- `tests/offline/`: menu and navigation, Connect 4, Chinese Checkers and Word Tiles CPU games, chess UI, Business scenarios, card games against CPUs with reloads (`cards.py`), and the six party games played to the end on one screen (`party_games.py`).
- `tests/rules/card_rules.py` (50 checks) and `tests/rules/new_rules.py` (29 checks): rule scenarios through the `?test` hook and the pure modules.
- `tests/online/bigpicture.py`: lobby, exits, spectators, house rules, phone remotes, scaling, auto-close.
- `tests/online/loading.py`: on a slowed-down connection, the loading screen stays up until big picture's QR, a phone's lobby and a game's first screen are complete.
- `tests/server/hardening.mjs`: starts its own server and checks it survives a `//` request and a malformed WebSocket message, and sends `Cache-Control: private, no-cache`.
- `tests/online/run_all.sh`: Connect 4, resilience, Business trades, Ludo and Snakes autoplay, chess and checkers from phones, Word Tiles.
- `tests/online/cards_online.py` and `tests/online/new_games_online.py`: every card and party game played to the end from two phones.

Screenshots: `tests/ui/screens.py` (every screen at three sizes) and `tests/ui/bigscreens.py OUT 2560x1440` (every game on the TV and the host phone). `tests/engine/` has standalone Node checks (chess perft and AI, Chess 960 and Crazyhouse rules, checkers and Word Tiles simulations).

## 8. Known limits

- One server replica; a restart ends running rooms (the TV reopens a fresh room by itself).
- A player who switches to a different phone gets a new identity, so they watch until the next game; the host can hand their old seat to the CPU.
- The phone's Word Tiles board is 15×15 on a narrow screen; it fits a 360 px wide phone, but the cells are small.

## 9. Next steps (agreed order)

1. Deploy online mode (see `DEPLOY.md`) and play-test with the family on a real TV.
2. Done since: Colour Clash, Bluff, Donkey, Tambola and Seep.
3. Done since: the six party games.
4. Ideas still open:
   - **Rummy**: it fits the kit; it needs melds and a declare step.
   - **Pallanguzhi** (South Indian mancala).
   - **Carrom**, last (needs physics and flick controls).
   - Seep matches to a points target across several deals.
   - Tambola with two tickets per player.

To add a game:

1. Create `web/games/<id>/` with `<id>.js` (`export function mount(root, ctx)`), its CSS, and its markup unless it uses the kit. Put rules, AI and data in their own modules.
2. Add it to `app/registry.js`, give it a card in `web/index.html`, and add its player counts to `RULES` in `online/core.js`.
3. Write its online adapter (the kit does this for kit games) and `online.event` calls.
4. If phones need a new kind of board, add a widget in `games/shared/widgets.js` (or a board in `online/boards.js` for something game-specific).
5. Add tests and screenshots, and run the full suite.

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
- Mukta and Shrikhand fonts (SIL Open Font License, served from `web/fonts/`).
- Sounds from Freesound; the list is in `docs/redesign/STATE.md`.
- Game names: "Word Tiles" is used instead of Scrabble, and "Business" for the Monopoly-style game, to avoid trademarks.
