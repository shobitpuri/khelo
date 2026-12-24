import assert from 'node:assert';
import { bestEndless, cellsOf, placeEndless, winningLine } from '../../web/games/tictactoe/rules.js';

let marks = [[], []];
for (const square of [0, 1, 5]) marks = placeEndless(marks, 0, square);
assert.deepEqual(marks[0], [0, 1, 5]);
marks = placeEndless(marks, 0, 8);
assert.deepEqual(marks[0], [1, 5, 8], 'the fourth mark rubs out the first');
assert.deepEqual(marks[1], [], 'and leaves the other player alone');
assert.equal(cellsOf(marks)[0], -1);

assert.deepEqual(bestEndless([[0, 1, 5], [3, 4, 8]], 0).length > 0, true);
assert.ok(bestEndless([[5, 0, 1], [3, 4, 8]], 0).includes(2), 'it takes a win');
assert.deepEqual(bestEndless([[8, 0, 1], [3, 4]], 1), [5], 'it takes its own win before blocking');
assert.ok(!winningLine(cellsOf(placeEndless([[0, 1, 5], []], 0, 2))), 'a line cannot use the mark that just left');

let games = 0;
let turns = 0;
for (let seed = 0; seed < 40; seed++) {
  let state = [[seed % 9], []];
  let turn = 1;
  for (let k = 0; k < 60 && !winningLine(cellsOf(state)); k++) {
    const options = bestEndless(state, turn, turn ? 4 : 1);
    state = placeEndless(state, turn, options[(seed + k) % options.length]);
    turn = 1 - turn;
    turns++;
  }
  const line = winningLine(cellsOf(state));
  if (line && cellsOf(state)[line[0]] === 1) games++;
}
assert.ok(games > 24, `thinking ahead wins most games: ${games} of 40`);
console.log(`tic tac toe: infinite rules hold, the deeper thinker won ${games} of 40 in ${turns} turns`);
