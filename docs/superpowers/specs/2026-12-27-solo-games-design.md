# Games to play alone, and together

**Agreed with the owner on 26 and 27 December 2026.** Indoor games only: no Snake, falling blocks or brick breaker. No Carrom, and no Memory: it was built and taken out.

Why: Khelo had no game for one person without CPU players. Each new game is good alone and turns into a family contest.

## The games

| Game | Alone | Points |
| --- | --- | --- |
| Mahjong Tiles | Clear 72, 108 or 144 tiles, in pairs | 10 a pair, 100 for clearing, a bonus for time. A hint costs 5, mixing 20 |
| Solitaire | Klondike, draw 1 or 3 | 10 a card home, 5 a card turned over, 100 for finishing, a bonus for time |
| Marble Solitaire | Jump marbles until one is left | 10 a marble, 100 for one left, 50 more in the centre, a bonus for time |
| Sudoku | Easy, medium, hard | 10 a right number, 5 off for a wrong one, 100 for finishing, a bonus for time |
| Queens | One queen in every row, column and colour, 6 to 9 squares each way, always one answer | 10 a queen in nobody's way, 100 for finishing, a bonus for time. Help costs 10 |
| Crossword | 8, 12 or 16 crossing words, new every time | 10 a right word, 100 for finishing, a bonus for time. A check or a letter costs 5 |
| Hangman | Words until you miss one | As before |

## Alone

No opponents and no time limit. A clock counts up. The device remembers the best result for each size or level, and says when you beat it.

## Together

- **Own devices:** the same challenge for everyone, at the same time, against a burning match. You see everyone's points, never their board. The big screen shows how far everybody is.
- **One screen:** in turns, each with a fresh challenge of the same kind, because the others watched yours. Between turns: "Bittu, beat 420".
- 1, 3 or 5 rounds. The most points win.
- No CPU players, except in Hangman. Someone who leaves the room stops playing.

## How it is built

- `games/shared/contest.js` runs a challenge for everyone: rounds, turns, time, points. A game gives it `deal`, `act`, `done`, `points`, `progress` and `hide`.
- These engines have `wholeBoard`: every device shows the real board, also next to a big screen.
- The kit gets `drawCenter(box, G)` for boards whose pieces move, and `people: true` for games without CPU players.
- `shared/pieces.js` keeps one element per piece, so pieces glide instead of blinking.
- What a player can't know (face-down cards, the Sudoku answer) never leaves the server. `tools.known` waits for it.
