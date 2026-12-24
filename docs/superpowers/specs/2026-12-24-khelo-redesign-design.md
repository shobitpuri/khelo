# Khelo redesign: matchbox labels

Status: the owner picked approach C, Fresh start, and approved this design on 24 December 2026, burning matches included. Step 0 is under way.

Mockups: `docs/superpowers/mockups/2026-12-24-home-and-notebook.html`, option C. They are throwaway and share no code with the game.

## 1. What we are after

Every game in Khelo becomes an Indian matchbox: a small box with bold printed art that you want to pick up. You choose a box, slide it open and play.

**Goals**

1. Pick a game and start playing in two taps.
2. A look nobody would mistake for another games site.
3. Rolling, cutting, calling and winning feel exciting.
4. Every screen is comfortable on a phone and readable from a sofa.

**Not in this plan:** game rules, computer opponents' skill, the relay server, new games, a framework or build step, accounts, or a new name.

**It has failed if:** it is prettier but slower to start, a piece is hard to see, text gets longer, remotes start making sound, or saved games are lost.

**The bar:** the owner is particular about small details and wants a polished feel in every mode, on every device. Nothing ships that looks or moves worse in one mode than another.

**Decisions that still stand:** one list of games with no sections; in big picture mode phones are remotes and stay silent; every phone screen fits without scrolling; player-facing text never assumes a device; explanations sit behind an ⓘ; the TV's big moments are huge.

## 2. What is wrong today

Measured on 2.6.0 in Chromium.

| Finding | Measured |
| --- | --- |
| The phone menu is very long | 13.6 screens at 390 × 844 |
| Start is hidden on most setup screens | 17 of 19 games |
| Business can't be read on a phone | City names 6.5 px, prices 5.5 px |
| The TV's Join card covers a player | 76 px overlap in Ludo at 1600 × 900 |
| TV names are small | 19 px at 1600 × 900 |
| Hover effects can stick after a tap | 22 CSS lines, none limited to devices that hover |
| Heights ignore the phone's address bar | `100vh` in 20 places |
| Few buttons react to a press | 6 `:active` styles |
| Motion has no shared feel | 18 easing curves |
| Styles have drifted | 124 hex colours; the same card, overlay, toast and confetti rules in 9 files |

**Found by the owner in online play, 24 December 2026** (Host a game, on a 2000 px wide screen). A new look alone would not have removed these:

| What the owner saw | Cause |
| --- | --- |
| The board is cut off on both sides | Online play sits in a phone-sized column at most 560 px wide. Ludo sizes its board from the window, not the column, so it draws 626 px and gets clipped at 500 |
| Reactions do nothing | They are only drawn on the big screen page. With no big screen, that page is hidden, so nobody sees them |
| Tokens don't walk | Only the final position is sent. The token slides there in 0.13 s instead of hopping square by square, and a cut token isn't flicked home |
| The dice are different and overdone | Online uses a second die with its own spinning and tumbling, separate from the game's |

Then all 19 games were played online at 390, 768, 1024, 1440 and 2000 px wide:

| Problem | Games |
| --- | --- |
| Board cut off on a laptop or larger | Ludo, Snakes & Ladders, Business, Chess (the outer columns), Party Chess (two whole armies), Chinese Checkers (the star's points) |
| Row of players runs off the screen on a phone | Colour Clash, Bluff, Donkey, Tambola, Seep, Name Place Animal Thing, Hangman, Atlas |
| Shrunk to fit, down to 71% of its size, on a laptop or a tablet on its side | Ludo, Snakes & Ladders, Business, Party Chess, Word Tiles, Chinese Checkers |
| Only 28% of a wide screen used | All 19 |
| Reactions never appear | All 19 |

Our tests missed all of this, because they only check online play at phone size. Each game's step in section 7 must clear its rows here.

## 3. Approaches considered

| | What it means | Trade-off |
| --- | --- | --- |
| A. Polish | Today's look, tidied | Least work, least memorable |
| B. Right surface | Wood, cloth and notebook tables | Feels like home, but three looks to keep up |
| **C. Fresh start (picked)** | Matchbox labels everywhere | Most distinctive and the most work. Today's artwork, wood, felt and Baloo 2 go |

I also suggested C's Home with B's games. The owner chose C throughout.

## 4. The design system

### 4.1 Five parts

Everything is built from these, so 19 games look like one collection.

| Part | What it is | Used for |
| --- | --- | --- |
| **Label** | A flat colour with a double line inside a paper border | A game's identity: Home, setup, TV lobby, results |
| **Sheet** | Plain paper with a dark outline | Everything you play on or read: boards, hands, answers |
| **Tray** | The cardboard drawer inside the box | What slides out: setup, menus, questions |
| **Match** | A matchstick | Time left, and score bars |
| **Stamp** | An inked ring, slightly turned | Results: points, Home!, Sold, place 1 |

### 4.2 Play happens on paper

Player colours are hard to see on the label colours. On red, all 12 fall below 3:1 contrast. On teal, pink and green, 11 do. So:

- Boards, pieces, cards and player names always sit on a paper sheet, never straight on the label colour.
- Every piece has a dark outline. This also covers Yellow, Orange and Sky, which are weak on paper alone.
- Colour is never the only clue. Tokens keep numbers, cards keep symbols and seats keep names.
- The 12 player colours keep their values, so saved games look right.

### 4.3 Colours

| Name | Value | Text on it |
| --- | --- | --- |
| Red | `#cf2a1a` | Paper |
| Gold | `#ffb81c` | Ink |
| Teal | `#00706d` | Paper |
| Navy | `#23236b` | Paper |
| Rani pink | `#c4156b` | Paper |
| Leaf | `#1f7a35` | Paper |
| Paper | `#fffdf5` | Ink |
| Ink | `#1c1336` | Paper |
| Tray | `#e9c78f` | Ink |

- The main button is gold with ink text. On gold labels it is ink with paper text.
- Gold text is for large letters only, at least 24 px.
- Every text and background pair above reaches 4.5:1.

### 4.4 Lettering

- **Shrikhand** for "Khelo", game names, the big letter in word games, and winners. Never for sentences, buttons or numbers people must read quickly.
- **Mukta** for everything else, at 500 to 800 weight.
- Both have open licences, and are served from `web/fonts/` so offline play works. Baloo 2 is removed.

### 4.5 Motion

| Moment | Motion |
| --- | --- |
| Pressing anything | Shrinks to 0.97 in 160 ms |
| Changing game on Home | Art and name slide 28 px in 220 ms |
| Opening a box | The sleeve slides off the tray in 420 ms. This is Khelo's signature |
| Scores | Stamped on one after another, 200 ms each |
| Dice, cards, discs, tokens | A physical roll, flick, drop or hop |
| Big moment | A pause of up to 400 ms, then impact |
| Win | Full celebration in the winner's colour |

- Three curves replace 18: arriving, sliding, and a bouncy one for pieces, big moments and wins only.
- Timers, the player filter and score lists don't animate for show.
- Movement uses `transform`, so older phones stay smooth.
- A tap during an animation is never ignored.
- People who ask their device for less motion get instant changes.

### 4.6 Sound

Real recordings only: a matchbox, dice on wood, chess pieces, cards, a rubber stamp, a dhol. Nothing generated by code, which the owner rejected as sounding like an old arcade game. The beeps in today's games go too.

- Recordings are public domain (CC0), chosen by the owner by ear, trimmed and stored in `web/sounds/` so offline play works. Each one's source and maker is listed there.
- A sound that repeats a lot, such as moving a piece, has two or three takes so it never sounds mechanical.
- On remotes, phones stay silent and may vibrate.

### 4.7 Matches

Drawn live by `web/games/shared/flame.js`: three layers of flame that lean and lick, a glow, sparks, an ember, a charred stick that curls, and smoke when time runs out. `<khelo-match left="60" total="90">` shows it anywhere, and `<khelo-match share=".9" head="#2563e0">` is an unlit one for scores. Both are drawn as real matchsticks, with grain and a dipped head in the player's colour. People who ask for less motion get a still flame.

## 5. The screens

### 5.1 Home

```
Phone (one screen, no scrolling)
+--------------------------------+
| Khelo             [Join a game]|
| Players  1 or 2  3 or 4  5 or +|
| +----------------------------+ |
| |                            | |
| |          big art           | |
| |           Ludo             | |
| |   2-4 players, one screen  | |
| +============================+ |
| [o][o][o][o][o][o]  small labels
| [   Play   ] [ Play together ] |
+--------------------------------+
```

- Choose by swiping the box, tapping a small label, or using the arrow keys.
- A saved game shows first, and Play reads **Continue**. Recently played games come next.
- **Players** hides games that can't seat everyone. Computer players fill empty seats, so only three choices change the list: 1 or 2 (19 games), 3 or 4 (16), 5 or more (8).
- **Play together** opens the tray with two choices: Big picture mode and Host a game, each with its ⓘ. **Host a game** starts with the chosen game, because that person is the host. **Big picture mode** starts with no game and waits for the host to pick, as you asked after the first live test.
- **Join a game** stays at the top, because joining doesn't start with choosing a game.
- On a laptop the big box is on the left and all 19 labels are on the right, without scrolling.
- Without the server, Play together and Join a game hide, as today.

### 5.2 Setup

The box slides open and setup sits in the tray.

- One short row per player: number chip, name, Person or CPU. Tapping the chip opens the colours.
- **Start game** is always visible at the bottom. Long line-ups, such as 12 for Tambola, scroll above it.
- The last line-up is remembered for each game. The first time, it is one person and the rest CPUs.
- CPU strength, CPU speed and house rules fold into **Game options**.
- CPUs get family names (Nani, Chachu, Bittu, Pinky and so on) with a small CPU tag.
- All 19 games change together.

### 5.3 In a game

- The page is the game's label colour. The header is one row: Games, help, sound, new game.
- The board or hand is a sheet in the middle. The main action sits at the bottom, within reach of a thumb.
- Whose turn it is shows as that player's row lifting and getting a gold border (ink on gold labels), plus the words.
- Rules open as a sheet that starts with the game's description, which has left the menu.
- Timers are a burning match, with the seconds in text for the last ten.

### 5.4 Results

A winner's label: the player's name in Shrikhand on their own colour, a stamp for each place, then **Rematch**, **Change players** and **All games**. Paper or ink text is chosen by contrast for each player colour.

### 5.5 Every game

| Game | Label | What the sheet looks like | Its best moment |
| --- | --- | --- | --- |
| Ludo | Red, a token and a die | Printed board, flat colours, outlined tokens | A cut: the token is flicked home |
| Snakes & Ladders | Leaf, a snake on a ladder | Numbered board with bold printed snakes | Sliding down the snake |
| Business | Gold, a house and a coin | Colour and icon squares, with a readable deed in the middle | SOLD stamped on the deed |
| Chess | Navy, a knight | Two-tone board, outlined pieces | Checkmate: the king tips over |
| Party Chess | Rani, three pawns | The same board as a cross | An army is stamped out |
| Word Tiles | Teal, three tiles | Paper grid, card tiles | The word's score is stamped |
| Chinese Checkers | Gold, a star | Star on paper, outlined marbles | A long chain of hops |
| Connect 4 | Navy, a diagonal of discs | A cut-out card frame | A match is struck through the four |
| Colour Clash | Red, three cards | Cards with paper borders | +4 slams down |
| Bluff | Rani, a masked card | Face-down pile, claim in large type | The mask comes off |
| Donkey | Teal, a donkey | The round's cards in a ring | The donkey is stamped on the loser |
| Tambola | Gold, ball 90 | A printed ticket | Full House stamp |
| Seep | Leaf, a broom | Cards and houses laid out | The broom sweeps the floor |
| Name Place Animal Thing | Rani, a pencil | Four answer strips and a giant letter | Scores stamped one by one |
| Tic Tac Toe | Navy, X and O | Three by three on paper | A match is struck through the three |
| Raja Mantri Chor Sipahi | Red, a crown | Four folded chits | The chit unfolds |
| Dots and Boxes | Teal, dots and a box | Dots on paper, inked lines | A box fills with colour |
| Hangman | Gold, the gallows | Letter blanks and a keyboard | The word is completed |
| Atlas | Leaf, a globe and pin | The chain of places | A pin drops on each place |

### 5.6 Big screen

- **Lobby:** the QR code is printed on a paper label, with the room code large beside it. The other half shows the game's box, or all 19 labels until the host picks. Players appear as matchsticks with their names.
- **In a game:** the board is as tall as the screen. Player rows fill the sides, with names at least 32 px and details at least 22 px at 1600 × 900.
- **Join code:** it has its own space and never covers the game. It stays visible all game, as today.
- **Card games:** players still sit around the table. The table is the label colour, and the cards in the middle lie on a sheet.
- **Big moments:** the banner fills the screen like a label, with Shrikhand words up to 330 px, the double line and the game's art. The spinning rays go.
- **Reactions:** they stay, each on a small paper tag.

### 5.7 Phones as remotes

These are for big picture mode only. All of them fit any phone from 360 × 640, use the extra room on larger devices, and stay silent.

| Screen | Change |
| --- | --- |
| Join | One label with the code and name. "Just watch" stays |
| Lobby and host's game list | The same small labels and player filter as Home |
| Dice | A larger die on a sheet, low on the screen |
| Ludo tokens, Snakes journey, Business wallet, Connect 4 columns | Outlined pieces and clear numbers on sheets |
| Card hands | The same overlapping rows with new card art |
| Tambola ticket, word boards, chess, Party Chess and star boards | Same layout and size, printed look |
| Letter grid, dots, keyboard, answer form, text box, secret chit | Strips and keys in the new style |
| Trade builder, confirm and host menus | Slide up as a tray |

### 5.8 Online play on any device

Play without a big screen is the full game, on whatever each person has: phone, tablet, laptop or TV. It is not a remote with a picture of the board.

- **One game screen.** One-screen play, online play and the big screen all show the same game, drawn by the same code. The only differences are who may act and what is secret.
- **You play on the board.** Tap the die and your own tokens. The second die and the token buttons below the board go. Remotes are only for big picture mode.
- **It fits the space it is given.** Layouts measure their own box, never the window, and have three shapes: tall (phone), square (tablet) and wide (laptop, TV). On a wide screen the board is as tall as the screen allows, with players and actions beside it.
- **Moves are sent as moves.** A move carries its path, so every device shows the same hops, cuts, slides, card flights and big moments. The saved state still follows and stays the truth. A device that fell behind jumps straight to it.
- **One die everywhere.** The calmer die from one-screen play: same look, same roll, same length on every device.
- **Reactions reach everyone.** They float up on every screen in the room, with the sender's name.
- **Sound:** the host's device plays it, and everyone else has a sound switch that starts off, so one room doesn't hear six dice.

### 5.9 Around the app

Splash screen, loading screen, app icons, favicon, address bar colour, install details, room closed and connection lost screens all change to match. People who installed Khelo may keep the old icon until their device refreshes it.

## 6. How it is built

- **One source for labels:** `web/app/labels.js` holds each game's colour and art. Home, setup, the TV lobby, the host's list and game headers all use it. It replaces the pictures in `index.html`, the separate logos in the 11 kit games, and the TV copying art from the menu.
- **One source for style:** `web/games/shared/label.css` holds the colours, lettering and the five parts. The loader adds it before every game's own CSS, and `index.html` loads it for Home, the TV and the remotes. Repeated rules in game files are deleted.
- **One source for moments:** `web/games/shared/moments.js` has small, big and win. It asks for a sound by name and vibrates on remotes.
- **Setup:** the eight classic games move to `shared/seats.js`, which the kit games already use.
- **Cards:** `shared/cards.js` and `cards.css` stay the only place that draws cards.
- **Online moves:** games call `online.move(move)` next to `online.changed()`. Every device, the big screen included, plays it through the same function the game uses for its own moves. This replaces the `mirror` and `tableOnly` pictures.
- **One of each:** a single die, token walk and card flight in `games/shared/`, replacing the copies in Ludo, Snakes, Business and the phone remotes.
- **Unchanged:** rules, engines, AI, saved-game keys, web addresses such as `/#ludo`, and `card-<id>` ids.

No new dependencies. New pure logic gets its own module, as `CLAUDE.md` asks.

## 7. Order of work

A half-changed Khelo would look broken, so the work gathers on a branch called `redesign/fresh-start` and goes live once, after step 8. Each step is a pull request into that branch. `main` stays free for urgent fixes, and the TV Join card fix goes to `main` first because it helps players now.

| Step | Work | Done when |
| --- | --- | --- |
| 0. Test bench | Get the full suite running on this PC and record how 2.6.0 does. Fix the Join card on `main` | The baseline is recorded and the overlap is gone |
| 1. Design system | Fonts, `labels.js`, `label.css`, `moments.js`, and one page showing every part | You approve that page |
| 2. Home | Box, labels, filter, continue, splash and icons | One screen at 390 × 844 and 360 × 640 |
| 3. Setup, results and rules | Shared by all games | Start is visible without scrolling in all 19 games |
| 4. Two pilot games | Online play on any device (5.8), then Ludo and Colour Clash finished in every mode | You play both on a laptop, a phone and the TV, and approve |
| 5. Kit games | The other ten | Each matches section 5.5 |
| 6. Classic games | The other seven, with Business last | Each matches section 5.5, and no phone text is under 11 px |
| 7. Big screen and remotes | Lobby, banners, join, host list, remotes | Sizes in 5.6 and 5.7 are met |
| 8. Game feel and release check | Sound, vibration, big moments, full play-through, docs | Section 8 passes and you say go |

**Who builds what:** one session builds steps 0 to 4, so the shared parts and the two pilots are consistent. After the owner approves the pilots, steps 5 and 6 are split between several agents working at once, as the owner agreed on 24 December 2026:

- Each agent gets two or three similar games, its own git worktree and its own server port, and only touches those games' folders.
- Shared files (`games/shared/`, `kit/`, `app/`, `online/`) are frozen while they work. An agent that needs a change there asks for it, and the main session makes it once for everyone.
- Each brief names the finished pilots as the example to match, the game's row in 5.5, its online problems in section 2, and the checks in section 8.
- The main session looks at every game in every mode and size, runs the full suite, and merges one at a time.

Step 4 is the real test of this direction. If the pilots don't feel right, we change the design system before touching the other 17 games.

## 8. How we will know it works

New automated checks. Those for problems in section 2 must fail on 2.6.0 first:

- Home fits one screen at 390 × 844 and 360 × 640, and all 19 labels are visible at 1440 × 900.
- Start is fully visible in every game at both phone sizes.
- No phone text is under 11 px.
- The Join card overlaps no player at 1600 × 900 or 2560 × 1440.
- Online play works at 360 × 640, 390 × 844, 768 × 1024, 1024 × 768, 1440 × 900, 2000 × 1020 and 2560 × 1440, for all 19 games: nothing is cut off, and on wide screens the board fills at least 80% of the height.
- A move shows the same steps, in the same order and time, in one-screen play, online play and on the big screen.
- A reaction sent by one device appears on every other device.
- Every piece has an outline and sits on paper.
- Text reaches 4.5:1 contrast, or 3:1 when large.
- No hover style applies on a touch screen.
- A game saved in 2.6.0 opens and continues, for all 19 games.
- After one visit, Home and every game work offline with both fonts.

`tests/offline/setup_screens.py`, `tests/offline/menu_single.py` and `tests/online/bigpicture.py` describe today's screens, so they change with the steps that replace them. Every step also runs lint, its related tests, the layout audit at 0 problems, and screenshots at the sizes in `CLAUDE.md`. Steps 2, 4, 7 and 8 are checked on your own phone and TV.

## 9. Risks

| Risk | How it is handled |
| --- | --- |
| Strong colour gets tiring in long games | Large boards cover most of the colour. Judged in the pilots |
| Sending moves makes devices drift apart | The state still follows every move and always wins; tested with a slow and a dropped connection |
| Swiping is easy to miss | Small labels always show, and the arrow keys work |
| Choosing among small pictures is harder than reading a list | The big box shows the name at once, and every label has a spoken name |
| `main` and the redesign drift apart | `main` is merged into the redesign at every step |
| Tests assume Linux and Playwright isn't installed here | First job in step 0 |
| Going live ends open rooms | You choose the time |
| People dislike the change | 2.6.0 is tagged before release (the repo has no tags yet), so going back is one deploy |

## 10. My calls, for you to check

1. **Fire:** only timers burn. Elsewhere matches are unlit sticks: score bars, winning lines and names in the lobby. Nothing asks a child to strike or light one. If you'd rather have no flame, the stick simply gets shorter.
2. One release at the end, not a gradual change.
3. The pilots are Ludo and Colour Clash.
4. The first setup is one person against CPUs.
5. CPUs have family names.
6. The name Khelo stays for now.
7. In online play without a big screen, only the host's device starts with sound on.

**Left to the builder:** exact spacing, final drawing of the art, sound recipes and the split of CSS files.

## 11. How each step is worked

The owner set this order. Every step in section 7 goes through it.

| Stage | Skill | What it does here |
| --- | --- | --- |
| 1. Plan | Superpowers brainstorming | Agree the design before any code |
| 2. Set the look | Frontend Design, with UI/UX Pro Max for lookups | Frontend Design decides; Pro Max is a reference |
| 3. Motion and mobile feel | Emil's skills | `mobile-native`, `animate`, `gestures`, `choreograph`, `review-animations` |
| 4. Critique and check | Impeccable, then Web Design Guidelines | Fix what they find before the step is done |

When skills disagree, `CLAUDE.md` and the owner's decisions win, then the skill leading that stage.
