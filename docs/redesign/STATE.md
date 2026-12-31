# Khelo redesign: where we are

This file is the memory between sessions. It loads by itself through `CLAUDE.md`. If it disagrees with a conversation summary, this file wins. If it disagrees with git, git wins.

**Last updated:** 31 December 2026

## Start here

1. Run `git status -sb` and `git log --oneline -5`. Start new work on a branch from `main`. The step by step history of the redesign is on the local branch `redesign/fresh-start`, which is not pushed.
2. Read **Now** and **Waiting for the owner** below.
3. Read the part of the design you are about to build. Don't build from memory.
4. Before saying anything is done, check it against **The owner's bar**.

## Keep this file true

Update it in the same commit as the work, every time one of these changes: what is done, what is next, a decision, a rejection, an open question, a trap you fell into. This repo is public: write the owner's reasons plainly, keep their exact words and home network details out. Replace old lines in **Now**, never delete from **Decisions** or **Rejected**. Keep it under 170 lines: details belong in the design or the plan.

## Now

The redesign (design system, home, setup, all games, big screen, remotes) is done and went out with 3.0.0. Plans: `docs/superpowers/plans/2026-12-24-*.md`. `web/parts.html` stays: the sound, match and moment tests use it.

5.7.1 (31 December): 31 games (the newest is Imposter), lessons, themes, the back room, and **accounts**, which are optional: friends, boards, achievements, games in rooms that go on another day, saves on every device, and a page for people in the back room (`/back-room/people`). Without a database (`DATABASE_URL`) they don't show at all; the homelab has one since 30 December, backed up every night. A push to `main` goes live by itself within minutes: test first.
The live site keeps its rooms in Valkey (26 December), so an update no longer ends a game: tried on the live site, with a push in the middle of a game. `server/store.js` was checked against a real Valkey 8. A server that can't reach the store at the start plays on in memory: keep it that way. A push is live in about a minute, during games too, so raise an engine's `version` when its saved state changes shape. The owner doesn't want a second (test) site.

## Waiting for the owner

- **Play everything** (and say if poker needs a chip sound of its own), on a phone, a laptop and the TV, and with friends far away. The TV question (3.3.0) has not been tried on a real TV yet: ask for the make and year.
- **Five games they asked for on 24 December.** Rules not found, or sources disagree, so not built: Patte pe Patta, Open Seep and Bichaan (no written rules), American Speed (no game by that name; is it plain Speed?), Rummy 21 (sources disagree on scoring). Bhabhi was the same game as our Donkey, almost rule for rule: Donkey is called Bhabhi since 5.5.0 (its id stays `donkey`).
- **A new name for Khelo: parked** (29 December). None of the ideas felt right, and Tapri, Nukkad, Addebaazi and Fursat are crass. They judge a name by three things: a free domain, a cheap one, and creative. Don't bring it up; wait for them.
- **Look and say:** Tippy Tippy Top (is it the one they remember, are the texts funny), Kulfi and Slate since 4.12.0 (the wow they missed? also on the TV), the lessons with their new player (is the pace right now), Zindagi with friends (length, about 13 minutes with 3 CPU players, and jokes that fall flat: `zindagi/texts.js`). Imposter (5.2.0): are the words right (`imposter/words.js`), and is anything missing from the app they showed? The numbers of the back room: which are missing, which are noise? Accounts with family: are the pages clear, are the achievements fun?
- **Ideas from friends, not decided, don't build yet:** Pinball; and whether the default names (Chachu and the others) should stay.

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
| Snakes & Ladders uses a classic board (9 ladders, 10 snakes), drama dice off, and a 6 to start on by default. The 6 only opens, the next roll moves (4.0.2). A 6 too big to use near 100 gives no second roll (4.0.3) | They asked for a real board |
| Business: a landmark for every city (`business/places.js`), real houses, one city card everywhere, tabs on the remote | They asked on 25 December |
| TVs are asked "Start big picture mode?" each time they open Khelo. Only TVs, never monitors | A browser can't tell a screen's inches; they said to skip monitors (25 December) |
| Rooms start with no CPU players; the host adds them. After a game the host sees Play again and Back to the lobby | They asked (25 December). One-screen games still start against CPUs |
| Online play is rebuilt from the ground up, player's experience first, able to run on many servers | They refused a patch (26 December). They plan to move to a cloud one day |
| Tokens in Ludo, Snakes & Ladders and Business walk by themselves, but slowly: about 0.28 s a square, landing with a tap (`shared/hop.js`) | They said the old speed was way too fast (26 December) |
| The matchbox on Home is flat: only the label, with an even paper edge and no striking strip. The tray shows when it opens | They looked at both and prefer flat (26 December) |
| With a game in progress, Home shows Continue, New game and Play together. The old game is only lost when the new one starts | Nobody should have to continue first (26 December) |
| In the list, a tap on a game opens it. A game in progress asks on the spot: Continue or New game. A tap on the big label opens it too | A tap that only marks a game looks broken (27 December) |
| Three themes: Matchbox (today's), Kulfi (soft and light), Slate (dark). Each has its own font: Painted, Round, Clean. Players can also pick Arial, Segoe or Easy to read | Some players find the colours too bold and the lettering hard to like; the owner likes them (27 December) |
| Kulfi is an ice cream parlour and Slate is Bidri, brass laid into black metal. A theme is a material with its own corners, edges, light and ornament, not Matchbox in other colours | They said both lacked the polish and wow of the default (30 December) |
| Games to play alone have no CPU players. Together: the same challenge at once on own devices, in turns with a fresh one on one screen, most points win | Their idea was turns and points; the rest was left to us (27 December) |
| Home on a phone is a box or a list, and the button for it stays on Home, not in Settings. My account picture stands in the top right corner of Home, on every screen (30 December) | Nobody would look for it in Settings (27 December) |
| Real assets, never stand-ins: Mahjong uses the full 42 tiles drawn by Cangjie6 (CC BY-SA 4.0, credited in the rules) | They saw made-up tiles and borrowed pictures and called it a shortcut (27 December) |
| Queens and Crossword, with our own clues (`crossword/clues.js`) | A friend's ideas, which they then asked for |
| Tippy Tippy Top: the folded paper from school, in real geometry (`tippy/paper.js`: nothing stretches, a test checks). Fortunes, answers or dares, with stars. The texts are ours (`tippy/texts.js`) | They asked for it, animated beautifully (27 December). The daily puzzle and Cows and Bulls were only ideas: not asked for |
| Home's tabs are kinds of games: All, Board, Cards, Paper (pen and paper), Puzzles. Solitaire is under two | They said the old ones, by number of players, didn't make sense (27 December). Each game says how many can play |
| Mahjong: pairs always look exactly the same (one flower and one season picture per game). Time limit none, 10 or 15 minutes. 15 layouts of our own (`layouts.js`; after a change run `node tools/mahjong_pictures.mjs`). Themes: Classic, Jungle, Pirates and Stone Age, with drawings from game-icons.net in the three inks of the classic tiles (`tools/mahjong_themes.py` prints them) | Each asked for on 27 December. In the real rules any flower matches any flower: they saw that as a bug. Real artwork only |
| Clean: Josefin Sans titles with Poppins text. Easy to read: Literata, a book font. They replace Poppins and Lexend | Those two looked the same, and like Arial (27 December). `looks.py fonts_differ` measures it |
| Word Tiles: CPU players know about 7,600 everyday words (`wordtiles/common.js`) and aim for a person's score: about 6, 9 and 16 points a turn. People may still play any word | A friend found it far too hard: Medium made 29 a turn with tournament words (27 December) |
| Every game has a fixed place on Home. The box opens on the game played last, but nothing moves | People find games by habit (29 December) |
| Banners are for what is worth looking up for; tricks, taps and small wins get a stamp or a sound. Teen Do Paanch, Teen Patti, Poker and the puzzles got theirs in 4.7.0 | They asked for more drama wherever it fits (29 December) |
| The back room (`server/backroom.js`, route `/back-room`, not "admin"): live rooms, time, what is played, who comes back. Counts only, no names, and Settings can turn counting off | They asked for the numbers a game's owner needs to make it better (29 December) |
| In a hand, red and black suits take turns: ♠♥♣♦, and ♥♠♦ when one is missing. One place: `shared/deck.js` | A friend's rule for sorting cards (29 December) |
| Zindagi: the classic board game about life, by the rules of its edition with pets and action cards, but an Indian life with our own name, road, cards and jokes. Design: `docs/superpowers/specs/2026-12-29-zindagi-design.md` | They asked for Life, picked the board game and the Indian version, and sent a picture of the edition (29 December) |
| CPU speed: Normal (default), Quick, Turbo. A button in the game's header changes it at once, in rooms only for the host. Never shown while no CPU plays | They asked for it during the game, and for one faster than Quick (29 December) |
| Somebody who is first doesn't end the game for the others: Snakes & Ladders, Chinese Checkers, Colour Clash and Bluff play on for the next places, like Ludo always did. A house rule, on by default. It ends when one is left, or only CPU players (5.6.0) | They asked (30 December) |
| Little details matter: cards pile up, pencil lines are drawn, boards turn, the table never changes size | These make the experience |
| Poker (Texas Hold'em) and Teen Patti use play chips, never money. Pagat's rules | They asked for both on 25 December |
| One sound switch per device, shared by Home, every game and the big screen (`shared/mute.js`). M toggles it. Guests start quiet until they choose. The host can mute the big screen | So people can mute as they please |
| Swiping through games is heard: a tick per label, a flick per game. Poker and Teen Patti: chips and stakes are game options | They asked |
| New games: only build when the rules are certain. Tambola has 14 prizes, those that at least two kitty party sites explain the same way; King's Corner, Bamboo and Lucky Seven mean something else on each (5.5.0)  Teen Do Paanch has 3, 6 or 9 deals, by Pagat | Ask instead of guessing |
| The ? shows a game as a short film: scenes with the game's own pieces that play by themselves, a finger that shows what to tap, in a real player: a bar to drag, pause, 5 seconds back or on, speed, no Next button (5.3.0). The written rules are the second tab. Design: `docs/superpowers/specs/2026-12-30-lessons-design.md` | They asked for illustrations or interactive buttons, then found the animation is enough, then that a film without a player is slow and confusing (30 December) |
| Imposter: the party game from an app they showed, by its own rules, with our words. The vote, the points and the last guess are ours, from how such games are usually played. Passed round on one screen, or on own devices | They asked for it (30 December) |
| Pictures are our own: 18 animals and 23 characters in the matchbox style (`web/app/portraits.js`), for accounts and achievements | They asked for exactly this (30 December). Zindagi's 97 are OpenMoji drawings (flat, ink outline) in our colours: `tools/zindagi_pictures.py` (5.4.0). New pictures follow it: ink 3.6 wide, flat colours by name, one big shape |
| Accounts are optional and only add things. Every game works without one, and without the database | Their first condition (30 December). No email: the owner passes on a code from the back room, which has a proper page to manage people, as they asked |
| Notifications are Khelo's own, like on a console: a card with a sound of your choice, and a page (Now) with who is online and what you missed. Never the browser's. Design: `docs/superpowers/specs/2026-12-31-notifications-design.md` | They find Chrome's annoying (31 December) |
| Chess pieces: RhosGFX's set (CC0) in our colours, `shared/chesspieces.{js,css}`. The ones before were home-made | They asked for better art (31 December) |
| Leaderboards stay light: wins of the week, friends first, puzzles only among friends | Casual, not sweaty (30 December) |
| This file is how sessions stay in step | Nothing may get lost between sessions |
| Work in this repo goes ahead without asking, pushes included. Hosting belongs to the homelab session and lands in its repo | They said so on 26 December |
| One site only, no test copy. Claude runs this project | Their call (26 and 24 December). They test on the live site and report glitches |

## Rejected

| Rejected | Why |
| --- | --- |
| Any sound made by code | Sounds like an old arcade game |
| A brown striking strip under the label, or the matchbox drawn in 3D | Didn't look like a matchbox; flat looks better |
| The fonts Poster (Rozha One) and Chalk (Kalam) | They didn't like them |
| Flat icon flame, and score bars drawn as a line with a dot | Not good-looking enough; the bars didn't look like matches |
| Matchbox handling and shaking, match strikes, dhol for wins, tabla, cheering, rocket, sparkler, crackers, party popper, coins, pots and pans, applause, and six symphony finales (Musopen) | Passed over by ear |
| Keeping the host's phone as the brain, with direct connections between phones | A bandage on a design that can't do what they want |
| Carrom | They said no when it was suggested |
| Memory | Not needed; built on 27 December and taken out the same day |
| One colour for all games, in Settings | They want the colours varied |
| Lessons that wait for the player to tap the answer | It forces people to interact (30 December) |
| Elo, ratings, ranks and matchmaking | They make people try too hard; it is a family site (30 December) |
| Glossy emoji (Microsoft's Fluent set) as pictures; old zoology engravings; game labels as account pictures | The emoji look bad beside the labels and the engraved tiles, the engravings are academic, and reusing the labels was a shortcut: they come last in the list (30 December). |
| Our own drawings, or emoji, on the Mahjong tiles | They look bad beside the real tiles; the themes themselves should stay (30 December) |
| Marbles that jump by themselves when tapped | Felt wild. A tap shows where it can go |
| Video games (Snake, falling blocks, brick breaker) | Khelo stays with indoor games: boards, cards, pen and paper (26 December) |
| Sections on the menu | From the first live test, before the redesign |

## Where things are

| What | Where |
| --- | --- |
| Design, approved, and its mockups | `docs/superpowers/specs/2026-12-24-khelo-redesign-design.md`, `docs/superpowers/mockups/2026-12-24-home-and-notebook.html` |
| Home | `web/app/{home,progress}.js`, `web/app/home.css` |
| Setup, rules, results | `web/app/sheets.js` wraps every game's own fields, `web/games/shared/{sheets.css,seats.js,results.js}` |
| A game in play | `web/games/shared/play.css` (page, header, player rows, bottom bar), `shared/die.js`, `kit/table.css` (card table and hand) |
| Rooms without a big screen | `web/online/device.js` shows the real game, `web/engine/screen.js` plays steps in order |
| Servers, rooms, the store | `server/`, and "Rooms and servers" in `CLAUDE.md` |
| Accounts | `server/people/`, `web/app/{account,plays,sync}.js`, `web/app/me/`, "Accounts" in `CLAUDE.md` |
| Old rules against new ones | `tests/engine/same_as_before.mjs`, `classics_as_before.mjs` |
| Lobby, join, host list, remotes | `web/online/online.css`, `phone.js`, `tv.js`, `web/games/shared/remote.css`. `wearColour(game)` sets the label colour |
| Themes, fonts, Settings | `web/app/{themes.css,look.js,settings.js}`, "Themes and fonts" in `CLAUDE.md` |
| Parts (classes start with `m-`) | `web/games/shared/label.css` |
| Moments, sounds, matches | `web/games/shared/{moments,sounds,match,matchstick,flame}.js` |

## Working on this PC

- Set up a Git Bash shell: `. tools/env.sh`. Start or restart the server on 8080: `sh tools/serve.sh`. Windows has no SIGHUP, so restart after changing `web/`.
- Full suite, side by side, about 15 minutes: `python3 tools/run_parallel.py`. Part of it: `python3 tools/run_parallel.py parts labels`. Run the full one before handing over a step.
- Phone on the same Wi-Fi: this PC's address, port 8080 (`ipconfig` shows it).
- Last full run: 258 of 263 on 31 December, for 5.7.0; the rest were fixed and passed. A game running on this PC, or other browser tests beside the suite, makes timing and layout tests slip: check that before blaming the code.

## Traps

- A piece placed with `translate` must not be animated with `translate`: it flies off. `shake()` moves what is inside. A piece with a negative `z-index` shows but can't be tapped: the Kite's last tile (4.6.4).
- Taking a game out: rooms saved while playing it still come back. `tests/server/old_rooms.mjs`. Raise an engine's `version` whenever its saved state changes shape: running games survive updates now. Test rooms with delay: `tests/online/real_net.py` adds a slow line and cuts it. A sound that belongs to a banner goes with the banner's event, never before it.
- A phone's keyboard shrinks the page on Android, which looks like a sideways phone. `app/keyboard.js` keeps the shape: use `:host(.typing)`, `--full` and `--keyboard`, and `@container play` instead of `@media` in games. `tests/online/keyboard.py` checks every place you can type.
- Most laptops show far fewer pixels than their screen has: 1536 × 730 at 125% scaling, 1280 × 585 at 150%. Bluff lost its Pass button there, halfway through a game. `tests/ui/midgame.py` plays every game and measures it at 12 sizes: run it after any layout change. A layout test that sees one random moment can pass by luck. Business's middle is measured for all 36 squares and every card (`remote_tabs.py middle`).
- A touch only counts as a tap for sound when the finger lifts. Wake sound on `pointerup`, `touchend` and `click`, not only `pointerdown`. What the owner notices goes into `tests/offline/nitpicks.py`, so it stays fixed.
- The phone's own bars take the colour at the top of the page (`shared/bars.js`). Except the strip at the very bottom of the installed app: Android paints it from `theme_color` in the manifest, so that is the dark ink colour. Call `matchBars()` after changing it.
- A phone's own taps must never be lost: `screen.js` keeps a tap made during a step. Check new games by tapping fast.
- Buttons borrowed from one-screen play mean something else in a room. `nameButtons()` in `online/device.js` names them.
- What someone types is remembered by its field's key. The key needs `G.started`, or a new game shows the last game's words.
- `:has(:nth-child(5))` looks inside children too. Use `:has(> :nth-child(5))`. `.label` and `.go` are already used by old games and phone screens, `.count` by the setup sheet. Don't run other browser tests beside the full suite: this PC runs out of memory and tests crash. Several offline tests only use port 8080. To work while the suite runs, use a `git worktree` and a second server (`PORT`, `PUBLIC_DIR`).
- Passing tests hid silent card games on the big screen and silent rooms. After changing a game, run `python3 tools/same_feel.py <game>`: it plays every mode and lists the sounds, banners and animations one of them lacks.
- Sounds and big moments are steps (`tools.step({ big, text })`, `{ sound }`, `{ toast }`), so every screen gets them. In a step, `set` goes to every device: never put cards or racks in it.
- A tap right after the other side's move must count: don't ask `table.busy()` before letting someone pick a piece.
- Look at the pictures. The first devices test passed while the phone board was broken, because it only looked for things cut off. A new test proves nothing until you have seen it fail with the fix removed. What needs an account must draw again when it arrives (`followAccount`): Settings opened first showed no notifications (5.7.0).
- Phone browsers' bars come and go. On the owner's phone Brave has 730 px with its bars and 858 without, and once told us about 802 with both showing. Use `--screen` for full height and `--below` for things fixed to the bottom, never `100vh`, `100dvh` or `bottom:0`. Home must not scroll as a page: that moves the bars. Never guess a bar's size (4.3.1 did, and left a gap): `/screen.html` shows what a browser reports. A scrolling box as big as the screen counts as the page in Chrome on phones and slides its bars away, while fixed things stay behind: keep it 1px smaller, and put bars in rows, not `position: fixed` (4.8.1). `nitpicks.py nothing_moves_the_browser_bars`.
- In a room, the game and the emoji bar share one page: `.device` paints it (`--page`, not `--label`), and the bar is a layer of its own (`will-change`). Under the game's layers, Chrome on a Mac lost it in the middle of a game (5.7.1, `emoji_bar.py`). A container no longer traps `position: fixed` children by itself. `.gamebody` needs `contain: layout`. `minmax(0,100cqw - 1.5em)` is invalid without `calc()`, and the whole grid is dropped silently.
- `.gamehost[hidden]` must stay `display:none` (`base.css`). Without it, a game left from its setup screen covers Home and blocks every tap.
- Timing tests lie when many browsers start together. Test an animation's own duration, not the clock. A paused animation never finishes: don't wait for it (the lessons' player, 5.3.0). A browser remembers only 250 loaded files unless told otherwise: Khelo has more, and stopped opening offline (`pwa.py`, 5.4.0). A test that "crashes" the page after exactly your time limit was killed by it: look at the clock first.
- The first line-up is one person against CPUs. A test that needs two people calls `everyone_plays` from `tests/setup_help.py`. Dice are rolled on the server, so a test can't fix them. For a certain position use `editable_server()` and `edit_game()` in `tests/online/helpers.py`.
- A database line that breaks in the middle of a transaction throws outside the promise and stops the server: `together()` in `database.js` listens for it. Two connections at once confuse the pretend database: `DATABASE_LINES=1`. A `MutationObserver` that sets the attribute it watches runs forever, even when the value is the same. Chrome changes how it draws a canvas after the first few pixel reads. `pixels()` in `tests/ui/parts.py` handles it.
- Browser tests can fake a notch: `Emulation.setSafeAreaInsetsOverride` (`tests/offline/notch.py`). Restarting a test server ends the rooms of any test still using it. Room codes have no vowels, so they can't spell words.
- SVG with moving text is slow on TVs (8 frames a second). Paint moving things on a canvas, with letters drawn once (`tippy/model.js`: 87). A new game changes every grid that shows all games: Home at each size and the big screen's lobby. Run `home-`, `room_look` and `big_on_phone`.
- Tests once read Tambola's numbers out loud on the owner's PC: the system voice ignores the browser's mute. `speech.js` keeps quiet in a test browser (`tests/offline/quiet.py`). Never make a test that can be heard.
- A burning match measures the box it lies in (the nearest ancestor with a border): the flame shrinks to fit and nothing is drawn outside. `nitpicks.py flames_stay_inside` counts pixels.
- Player colours are hard to see on label colours. Pieces always sit on paper, with an ink outline. `--ink` and `--paper` mean something else in the old online screens. The new ones live on the `on-*` classes.
