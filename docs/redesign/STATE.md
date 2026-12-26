# Khelo redesign: where we are

This file is the memory between sessions. It loads by itself through `CLAUDE.md`. If it disagrees with a conversation summary, this file wins. If it disagrees with git, git wins.

**Last updated:** 25 December 2026

## Start here

1. Run `git status -sb` and `git log --oneline -5`. 3.3.1 is on `main`. Start new work on a branch from `main`. The step by step history of the redesign is on the local branch `redesign/fresh-start`, which is not pushed.
2. Read **Now** and **Waiting for the owner** below.
3. Read the part of the design you are about to build. Don't build from memory.
4. Before saying anything is done, check it against **The owner's bar**.

## Keep this file true

Update it in the same commit as the work, every time one of these changes: what is done, what is next, a decision, a rejection, an open question, a trap you fell into. This repo is public: write the owner's reasons plainly, keep their exact words and home network details out. Replace old lines in **Now**, never delete from **Decisions** or **Rejected**. Keep it under 150 lines: details belong in the design or the plan.

## Now

| Step | State |
| --- | --- |
| 0. Test bench, TV Join card | Done. Fix is on `fix/tv-join-card`, also merged into `redesign/fresh-start`. It went out with 3.0.0 |
| 1. Design system | Done, with every sound chosen. See it at `/parts.html` |
| 2. Home, loading screen, icons | Built. Plan: `docs/superpowers/plans/2026-12-24-home.md`. Waiting for the owner to try it |
| 3. Setup, results and rules | Built for all 19 games. Plan: `docs/superpowers/plans/2026-12-24-setup-results-rules.md`. Waiting for the owner to try it |
| 4. Pilots: Ludo and Colour Clash | Built for one screen, for every device in a room, and for the big screen. Plan: `docs/superpowers/plans/2026-12-24-pilots.md`. Waiting for the owner to play them |
| 5. The other ten kit games | Built. Plan: `docs/superpowers/plans/2026-12-24-kit-games.md` |
| 6. The other seven classics | Built: Snakes & Ladders, Connect 4, Chess, Party Chess, Chinese Checkers, Word Tiles, Business. The old board copies are gone |
| 7. Big screen lobby, banners, join, host list, remotes | Built. Waiting for the owner to try it |
| 8. Game feel, final check, docs, release | Done, and pushed to `main` as 3.0.0. `web/parts.html` stays: the sound, match and moment tests use it |

3.3.1 is on `main`: a clear way back to the lobby, and rooms start with no CPU players. The TV question (3.3.0) has not been tried on a real TV yet: ask for the make and year. Check which version is live before you say so. Ask before pushing or deploying.

On `feature/chess-variants`, not merged: Chess 960 and Crazyhouse as options in Chess. The rules are in `chess/engine.js`, checked by `tests/engine/chess_variants.js`. Tried by hand on one screen, in a room and on the big screen. The Python suite has not been run on it.

## Waiting for the owner

- **Play everything**, on a phone, a laptop and the TV: Ludo and Colour Clash first, they set the pattern. Nothing has been tried on a real phone or TV yet.
- **A poker chip sound**, if they want one: `STAND_INS` in `sounds.js` borrows the chess piece.
- **Five games they asked for on 24 December.** Rules not found, or sources disagree, so not built: Patte pe Patta, Open Seep and Bichaan (no written rules), American Speed (no game by that name; is it plain Speed?), Rummy 21 (sources disagree on scoring). Bhabhi is the same game as our Donkey, almost rule for rule: ask if they want anything different.
- **Home, setup, rules and results.** They have not seen them yet. The parts page is settled: every sound is chosen, and matches and flame were redrawn after their comments.

## The owner's bar

- Particular about small details and a polished feel. Nothing below par.
- Everything looks and moves the same in every mode: one screen, online on own devices, big picture.
- Online play works on any device. Check phone, tablet, laptop and TV sizes, and look at the motion, not only the layout.
- Calm dice, the same everywhere: the online dice used to be over the top.
- Plain, short answers. They decide by looking and listening, so show things.

## Decisions

| Decision | Their words or reason |
| --- | --- |
| Look: C, Fresh start, Indian matchbox labels for every game, TV and phone screen | Picked over A (polish), B (wood, cloth, notebook) and C's Home with B's games |
| Burning match timers stay | They like the idea |
| Skill order for all design work: Superpowers brainstorming, then Frontend Design with Pro Max for lookups, then Emil's skills, then Impeccable, then Web Design Guidelines | They wrote this list themselves. Taste Skill is left out |
| Current UI bugs are not patched separately; the redesign must remove them | Agreed |
| Bugs in rules or game logic: they report them, I fix the ones that matter now, apart from the redesign | They asked whether to wait; I said send them now |
| Sounds, by Freesound number: dice 342202, piece 646781, capture 707342, card 84322, stamp 448474, opening a box 364740, burning match 403001, small 185833, big 369394 (also every bad moment), win 521639, pencil 632478, good 467299 (like a hotel bell or an airplane ding) | Chosen by ear |
| Don't let polish stall the build: sounds can change at any time, so steps don't wait for them | Finishing matters more |
| Small, big and win each have their own sound; the win is short and catchy | Like a game show, never 8-bit |
| Several agents at once for the last 17 games, after the pilots are approved. Not before | Offered on 24 December; they answered "works". How it runs is under section 7 of the design |
| Every mode must feel the same: animations, sounds, big moments. Layout and controls may differ | No mode may feel like the lesser one (25 December) |
| Moments are good or bad, each with its own sound (`mood` on an event). `quiet` when the moment already made its sound | So you can hear which it was |
| Snakes & Ladders uses a classic board (9 ladders, 10 snakes), drama dice off | They asked for a real board |
| Business: a landmark for every city (`business/places.js`), real houses, one city card everywhere, tabs on the remote | They asked on 25 December |
| TVs are asked "Start big picture mode?" each time they open Khelo. Only TVs, never monitors | A browser can't tell a screen's inches; they said to skip monitors (25 December) |
| Rooms start with no CPU players; the host adds them. After a game the host sees Play again and Back to the lobby | They asked (25 December). One-screen games still start against CPUs |
| Little details matter: cards pile up, pencil lines are drawn, boards turn, the table never changes size | These make the experience |
| Poker (Texas Hold'em) and Teen Patti use play chips, never money. Pagat's rules | They asked for both on 25 December |
| One sound switch per device, shared by Home, every game and the big screen (`shared/mute.js`). M toggles it. Guests start quiet until they choose. The host can mute the big screen | So people can mute as they please |
| Swiping through games is heard: a tick per label, a flick per game | They asked |
| Poker and Teen Patti: chips and stakes are game options | They asked |
| New games: only build when the rules are certain | Ask instead of guessing |
| Teen Do Paanch built (Pagat's rules, 3, 6 or 9 deals) | One of seven games they asked for |
| This file is how sessions stay in step | Nothing may get lost between sessions |
| Push to `main` only when asked. The owner asked for it on 25 December, for 3.0.0. Never deploy without asking | Their call every time |
| Claude runs this project | Handed over on 24 December |

## Rejected

| Rejected | Why |
| --- | --- |
| Any sound made by code | Sounds like an old arcade game |
| Flat icon flame | Not good-looking enough |
| Score bars drawn as a line with a dot | They didn't look like matches |
| Matchbox handling and shaking, match strikes, dhol for wins, tabla, cheering, rocket, sparkler, crackers, party popper, coins, pots and pans, applause, and six symphony finales (Musopen) | Passed over by ear |
| Sections on the menu | From the first live test, before the redesign |

## Known online problems the redesign must clear

All 19 games were checked on 24 December. The table is in section 2 of the design. Worst: the board is cut off on laptops in Ludo, Snakes & Ladders, Business, Chess, Party Chess and Chinese Checkers. `python3 tools/online_sizes.py` measures it again.

## Where things are

| What | Where |
| --- | --- |
| Design, approved | `docs/superpowers/specs/2026-12-24-khelo-redesign-design.md` |
| Step 1 plan and its decisions | `docs/superpowers/plans/2026-12-24-design-system.md` |
| Mockups of A, B and C | `docs/superpowers/mockups/2026-12-24-home-and-notebook.html` |
| Home | `web/app/{home,progress}.js`, `web/app/home.css` |
| Setup, rules, results | `web/app/sheets.js` wraps every game's own fields, `web/games/shared/{sheets.css,seats.js,results.js}` |
| A game in play | `web/games/shared/play.css` (page, header, player rows, bottom bar), `shared/die.js`, `kit/table.css` (card table and hand) |
| Rooms without a big screen | `web/online/device.js` shows the real game, `playback.js` plays moves in order |
| Lobby, join, host list, remotes | `web/online/online.css`, `phone.js`, `tv.js`, `web/games/shared/remote.css`. `wearColour(game)` sets the label colour |
| Labels and art | `web/app/labels.js` |
| Parts (classes start with `m-`) | `web/games/shared/label.css` |
| Moments, sounds, matches | `web/games/shared/{moments,sounds,match,matchstick,flame}.js` |

## Working on this PC

- Set up a Git Bash shell: `. tools/env.sh`. Start or restart the server on 8080: `sh tools/serve.sh`. Windows has no SIGHUP, so restart after changing `web/`.
- Full suite, side by side, about 8 minutes: `python3 tools/run_parallel.py`. Part of it: `python3 tools/run_parallel.py parts labels`. Run the full one before handing over a step.
- Phone on the same Wi-Fi: this PC's address, port 8080 (`ipconfig` shows it).
- Last full run: 133 of 133 on 25 December, for 3.3.1.

## Moving a game to the new look

1. Rooms show the real game on every device. With a big screen, devices show it too, unless the adapter says `tableOnly`: those get a remote.
2. Kit games: give `createKit` a `hideSecrets(G, seat)` that blanks everyone else's cards. Use `moment(seat, text)` for the best moment: it lives in the state, so every device shows it.
3. Classic games: call `online.move(move)` before showing a move, and write `adapter.play(move)` with the same function. Where a tap acts, use `canAct()` and send the action when `online.device` is set. `ludo.js` is the example. `online.hold(true)` keeps new states waiting while a move plays.
4. Layouts use container queries on `play`, never the window: tall, wide, and wide but short.
5. Add the game to `tests/online/devices.py`.

## Traps

- Rooms were only tested on one PC, with no delay. `tests/online/far_away.py` adds uneven delays and freezes: run it for any game whose moves change. A sound that belongs to a banner goes with the banner's event, never before it.
- A phone's keyboard shrinks the page on Android, which looks like a sideways phone. `app/keyboard.js` keeps the shape: use `:host(.typing)`, `--full` and `--keyboard`, and `@container play` instead of `@media` in games. `tests/online/keyboard.py` checks every place you can type.
- A layout test that sees one random moment can pass by luck. Business's middle is measured for all 36 squares and every card (`remote_tabs.py middle`).
- A touch only counts as a tap for sound when the finger lifts. Wake sound on `pointerup`, `touchend` and `click`, not only `pointerdown`.
- What the owner notices goes into `tests/offline/nitpicks.py`, so it stays fixed.
- The phone's own bars take the colour at the top of the page (`shared/bars.js`). Call `matchBars()` after changing it.
- Buttons borrowed from one-screen play mean something else in a room. `nameButtons()` in `online/device.js` names them.
- What someone types is remembered by its field's key. The key needs `G.started`, or a new game shows the last game's words.
- `:has(:nth-child(5))` looks inside children too. Use `:has(> :nth-child(5))`.
- Don't run other browser tests beside the full suite: this PC runs out of memory and tests crash.
- Passing tests hid silent card games on the big screen and silent rooms. After changing a game, run `python3 tools/same_feel.py <game>`: it plays every mode and lists the sounds, banners and animations one of them lacks.
- Sounds and big moments go through `online.event({ big, text })`, `{ sound }` or `{ toast }`, so every device gets them. Calling `sounds.play()` in code only the host runs leaves devices silent.
- Look at the pictures. The first devices test passed while the phone board was broken, because it only looked for things cut off.
- `minmax(0,100cqw - 1.5em)` is invalid without `calc()`, and the whole grid is dropped silently.
- A container no longer traps `position: fixed` children by itself. `.gamebody` needs `contain: layout`.

- `.gamehost[hidden]` must stay `display:none` (`base.css`). Without it, a game left from its setup screen covers Home and blocks every tap.
- `--ink` and `--paper` mean something else in the old online screens. The new ones live on the `on-*` classes.
- A new test proves nothing until you have seen it fail with the fix removed.
- Several offline tests only use port 8080. To work while the suite runs, use a `git worktree` and a second server (`PORT`, `PUBLIC_DIR`).
- Timing tests lie when many browsers start together. Test an animation's own duration, not the clock.
- Chrome changes how it draws a canvas after the first few pixel reads. `pixels()` in `tests/ui/parts.py` handles it.
- `.label` and `.go` are already used by old games and phone screens.
- The first line-up is one person against CPUs. A test that needs two people calls `everyone_plays` from `tests/setup_help.py`.
- A `MutationObserver` that sets the attribute it watches runs forever, even when the value is the same.
- Browser tests can fake a notch: `Emulation.setSafeAreaInsetsOverride` (`tests/offline/notch.py`).
- Restarting a test server ends the rooms of any test still using it.
- Room codes have no vowels, so they can't spell words.
- Player colours are hard to see on label colours. Pieces always sit on paper, with an ink outline.
