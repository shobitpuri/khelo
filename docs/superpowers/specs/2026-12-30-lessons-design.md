# Lessons: the ? teaches by playing

The owner asked on 30 December 2026: the ? button should show illustrations or interactive buttons to teach every game.

## What a player sees

- The ? opens **Watch** first: 3 to 6 short scenes. **All rules** is the second tab, with the text we had.
- A scene has a stage with the game's own pieces, and one or two sentences under it.
- **It plays by itself, like a short film** (4.12.1). A finger shows what a player would tap, the words say why, and one scene flows into the next. Nobody has to do anything. Around it is a player people know from videos (5.3.0): play and pause (also by tapping the picture), a bar to drag with a part for every scene, 5 seconds back or on, speed (1, 1.5, 2, 0.5, remembered), and the time. There is no Next button: nobody knew when to press it. At the end: Watch again, or Got it. In 4.11.0 the player had to tap the answers: the owner didn't like being made to.
- A film takes about 40 seconds, never more than 75. Things move while people read.
- The same lesson opens from a game's header, from its setup, from the lobby and from a phone that is a remote.

## Rules for a lesson

- Teach what makes a turn work, then the one surprise, then how to win. House rules and controls stay in the text.
- Short words, one idea a scene. Say it, then show it. Never ask the viewer a question they must answer.
- Only the game's own drawings, never a stand-in. Every claim must match the engine: `tests/rules/lessons.mjs`.
- The card and the stage never change size between scenes.

## How it is built

- `games/<id>/lesson.js` exports `scenes`, a list of async functions that get the stage. `games/shared/lesson.js` is the stage and the player, `lesson.css` its look. It lives in its own shadow root with the game's own CSS.
- The stage is 100 wide and 62 high, whatever the screen: `s.add(name, html, x, y, { w })`, `s.move`, `s.hop`, `s.card`, `s.roll`, `s.say`, `s.tap(text, name)`.
- A scene waits on a clock of its own (`games/shared/film.js`), not on real time. The player moves that clock: at any speed, not at all, or in one go to a moment. Going back starts the scene again, unseen, up to that moment. Before the first showing every scene runs once in secret, in about 12 ms, to know how long the film is.
- Closing the window stops the clock, so what still waits, waits forever.
- Words stay at least half a second and 34 ms a letter. The next thing starts to move halfway through.
- `tests/ui/lessons.py` goes through every lesson moment by moment, at phone, laptop and TV sizes, and tries the player. `tests/engine/film.mjs` checks the clock.

Not chosen: videos (heavy, can't be tapped, wrong in other themes), and a guided first game (every game would need its own script inside the engine, and it makes people wait to play).
