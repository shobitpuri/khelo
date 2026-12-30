# Lessons: the ? teaches by playing

The owner asked on 30 December 2026: the ? button should show illustrations or interactive buttons to teach every game.

## What a player sees

- The ? opens **Show me** first: 3 to 6 short scenes. **All rules** is the second tab, with the text we had.
- A scene has a stage with the game's own pieces, and one or two sentences under it.
- **It plays by itself, like a short film** (4.12.1). A finger shows what a player would tap, the words say why, and one scene flows into the next. Nobody has to do anything. Pause, Back, Next and the dots are there for who wants them. In 4.11.0 the player had to tap the answers: the owner didn't like being made to.
- A film takes about a minute.
- The same lesson opens from a game's header, from its setup, from the lobby and from a phone that is a remote.

## Rules for a lesson

- Teach what makes a turn work, then the one surprise, then how to win. House rules and controls stay in the text.
- Short words, one idea a scene. Say it, then show it. Never ask the viewer a question they must answer.
- Only the game's own drawings, never a stand-in. Every claim must match the engine: `tests/rules/lessons.mjs`.
- The card and the stage never change size between scenes.

## How it is built

- `games/<id>/lesson.js` exports `scenes`, a list of async functions that get the stage. `games/shared/lesson.js` is the stage and the player, `lesson.css` its look. It lives in its own shadow root with the game's own CSS.
- The stage is 100 wide and 62 high, whatever the screen: `s.add(name, html, x, y, { w })`, `s.move`, `s.hop`, `s.card`, `s.roll`, `s.say`, `s.tap(text, name)`.
- Closing the window or leaving the scene stops it: every wait throws once its scene is over.
- Words stay as long as subtitles would: 55 ms a letter.
- `tests/ui/lessons.py` watches every lesson to the end without touching it, at phone, laptop and TV sizes.

Not chosen: videos (heavy, can't be tapped, wrong in other themes), and a guided first game (every game would need its own script inside the engine, and it makes people wait to play).
