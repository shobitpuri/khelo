/* The games to play alone or together: their rules, points, turns and time. */
import { createTools } from '../../web/engine/tools.js';
import { engine as hangman } from '../../web/games/hangman/engine.js';
import { engine as mahjong } from '../../web/games/mahjong/engine.js';
import { LAYOUTS, deal, isFree, mix, pairsIn, spotsOf } from '../../web/games/mahjong/rules.js';
import { anyJump, engine as marbles, jumpsFrom } from '../../web/games/marbles/engine.js';
import { engine as memory } from '../../web/games/memory/engine.js';
import { engine as solitaire, fitsPile } from '../../web/games/solitaire/engine.js';
import { engine as sudoku } from '../../web/games/sudoku/engine.js';
import { answersOf, newPuzzle, sees } from '../../web/games/sudoku/rules.js';
import { check, done, people } from './bench.mjs';

const at = now => createTools(undefined, { now });
const T0 = 1e12;
const start = (engine, count, rules = {}, online = false) => engine.setup({ players: people(count), rules, online }, at(T0));
const act = (engine, G, seat, action, now = T0) => engine.act(G, seat, action, at(now));

/* ---------- Mahjong Tiles ---------- */

for (const count of [72, 108, 144]) {
  const sizes = LAYOUTS[count].map(layers => spotsOf(layers).length);
  check(`mahjong: every layout for ${count} has ${count} tiles`, sizes.every(size => size === count), sizes);
  const bare = LAYOUTS[count].flatMap(layers => spotsOf(layers).filter((spot, _, all) => spot.z && !all.some(under => under.z === spot.z - 1 && Math.abs(under.x - spot.x) < 1 && Math.abs(under.y - spot.y) < 1)));
  check(`mahjong: no tile of ${count} floats`, !bare.length, bare);
  const tiles = deal(count, at(T0));
  const faces = tiles.reduce((sum, { f }) => ({ ...sum, [f]: (sum[f] || 0) + 1 }), {});
  check(`mahjong: ${count} tiles come in fours`, Object.values(faces).every(n => n === 4), faces);
}

function canClear(tiles, depth = 0) {
  if (!tiles.some(Boolean)) return true;
  if (depth > 4000) return false;
  for (const [i, j] of pairsIn(tiles)) {
    const next = tiles.map((tile, k) => (k === i || k === j ? null : tile));
    if (pairsIn(next).length || !next.some(Boolean)) return canClear(next, depth + 1);
  }
  return false;
}

{
  const G = start(mahjong, 1);
  const { tiles } = G.boards[0];
  const covered = tiles.findIndex((_, i) => !isFree(tiles, i));
  check('mahjong: a covered or shut in tile can\u2019t be taken', act(mahjong, G, 0, { a: 'pair', i: covered, j: tiles.findIndex((tile, k) => k !== covered && tile.f === tiles[covered].f) }) === false);
  const [i, j] = pairsIn(tiles)[0];
  check('mahjong: two free tiles that match go away, for 10 points', act(mahjong, G, 0, { a: 'pair', i, j }) === true && !G.boards[0].tiles[i] && mahjong.view(G, 0).shown[0].points === 10);
  act(mahjong, G, 0, { a: 'hint' });
  check('mahjong: a hint shows a pair and costs 5', G.boards[0].hint.length === 2 && mahjong.view(G, 0).shown[0].points === 5);
  const before = G.boards[0].tiles.filter(Boolean).map(tile => tile.f).sort().join();
  act(mahjong, G, 0, { a: 'mix' });
  check('mahjong: mixing keeps the same tiles and leaves pairs', G.boards[0].tiles.filter(Boolean).map(tile => tile.f).sort().join() === before && pairsIn(G.boards[0].tiles).length > 0);
  const stacked = [{ x: 1, y: 1, z: 0, f: 3 }, { x: 1, y: 1, z: 1, f: 3 }];
  check('mahjong: two tiles on top of each other can still be cleared after mixing', !pairsIn(stacked).length && pairsIn(mix(stacked, at(T0))).length === 1);
  let cleared = 0;
  for (let n = 0; n < 40; n++) cleared += canClear(deal(72, at(T0)));
  check('mahjong: deals can be cleared', cleared > 10, cleared);
}

/* ---------- Marble Solitaire ---------- */

function solve(board) {
  const dead = new Set();
  const moves = [];
  function go() {
    if (board.holes.filter(hole => hole === 1).length === 1) return true;
    const key = board.holes.join('');
    if (dead.has(key)) return false;
    for (let from = 0; from < 49; from++) {
      for (const to of jumpsFrom(board, from)) {
        const over = (from + to) / 2;
        [board.holes[from], board.holes[over], board.holes[to]] = [0, 0, 1];
        moves.push({ a: 'jump', from, to });
        if (go()) return true;
        moves.pop();
        [board.holes[from], board.holes[over], board.holes[to]] = [1, 1, 0];
      }
    }
    dead.add(key);
    return false;
  }
  return go() ? moves : null;
}

for (const [startAt, count] of [[1, 6], [2, 16], [3, 32]]) {
  const G = start(marbles, 1, { start: startAt });
  check(`marbles: board ${startAt} starts with ${count} marbles`, G.boards[0].first === count, G.boards[0].first);
  const moves = solve(structuredClone(G.boards[0]));
  check(`marbles: board ${startAt} can end with one`, !!moves);
  if (!moves) continue;
  moves.forEach(move => act(marbles, G, 0, move, T0 + 60000));
  check(`marbles: board ${startAt}: one marble left ends the game`, G.over && G.cleared[0], G.msg);
}

{
  const G = start(marbles, 1);
  check('marbles: only jumps into an empty hole count', act(marbles, G, 0, { a: 'jump', from: 0, to: 2 }) === false && act(marbles, G, 0, { a: 'jump', from: 24, to: 26 }) === false);
  check('marbles: no jump goes round the edge', jumpsFrom({ holes: Array.from({ length: 49 }, (_, i) => Number(i !== 14 && i !== 21)) }, 19).every(to => Math.abs(to - 19) !== 2 || Math.floor(to / 7) === 2));
  const before = G.boards[0].holes.join();
  act(marbles, G, 0, { a: 'jump', from: 10, to: 24 });
  check('marbles: a jump takes the marble it jumped', G.boards[0].holes[17] === 0 && G.boards[0].holes[24] === 1 && G.boards[0].holes[10] === 0);
  act(marbles, G, 0, { a: 'undo' });
  check('marbles: undo puts it back', G.boards[0].holes.join() === before && anyJump(G.boards[0]));
}

/* ---------- Sudoku ---------- */

for (const givens of [44, 36, 29]) {
  const { cells, answer } = newPuzzle(givens, at(T0));
  check(`sudoku: ${givens} numbers to start, and one answer`, cells.filter(Boolean).length <= givens + 6 && answersOf(cells) === 1, cells.filter(Boolean).length);
  check('sudoku: the answer has no number twice', answer.every((n, i) => answer.every((m, j) => !sees(i, j) || n !== m)));
}

{
  const G = start(sudoku, 1);
  const [board] = G.boards;
  const i = board.cells.indexOf(0);
  const wrong = board.answer[i] % 9 + 1;
  act(sudoku, G, 0, { a: 'note', i, n: 4 });
  check('sudoku: you can pencil in a note', board.notes[i].join() === '4');
  act(sudoku, G, 0, { a: 'put', i, n: board.answer[i] });
  check('sudoku: a right number scores 10 and stays', sudoku.view(G, 0).shown[0].points === 10 && act(sudoku, G, 0, { a: 'clear', i }) === false);
  const k = board.cells.indexOf(0);
  act(sudoku, G, 0, { a: 'put', i: k, n: board.answer[k] % 9 + 1 });
  check('sudoku: a wrong one is marked and costs 5', board.wrong[k] && sudoku.view(G, 0).shown[0].points === 5 && wrong > 0);
  check('sudoku: the answer never leaves the server', sudoku.view(G, 0).boards[0].answer.every(n => n === 0));
  board.answer.forEach((n, square) => act(sudoku, G, 0, { a: 'put', i: square, n }, T0 + 90000));
  check('sudoku: the last right number ends it, with 100 and a bonus for time', G.over && G.totals[0] === (81 - board.givens) * 10 - 5 + 100 + (600 - 90) / 2, [G.totals, G.msg]);
}

/* ---------- Solitaire ---------- */

{
  const G = start(solitaire, 1);
  const [board] = G.boards;
  check('solitaire: seven piles, 24 cards in the pack', board.piles.map(pile => pile.down.length + pile.up.length).join() === '1,2,3,4,5,6,7' && board.stock.length === 24);
  board.faces.splice(0, 52, ...Array(52).fill('S9'));
  Object.assign(board, { faces: ['H12', 'S13', 'C12', 'S1', 'S2', 'H5', ...Array(46).fill('D9')], piles: [{ down: [5], up: [0] }, { down: [], up: [1] }, { down: [], up: [2] }, { down: [], up: [] }, { down: [], up: [3] }, { down: [], up: [4] }, { down: [], up: [] }], stock: [], waste: [] });
  check('solitaire: a red queen fits a black king, a black one doesn\u2019t', fitsPile(board, 0, board.piles[1]) && !fitsPile(board, 2, board.piles[1]));
  check('solitaire: only a king goes to an empty pile', act(solitaire, G, 0, { a: 'move', from: 'pile0', to: 'pile3' }) === false && fitsPile(board, 1, board.piles[3]));
  act(solitaire, G, 0, { a: 'move', from: 'pile0', to: 'pile1' });
  check('solitaire: moving the last open card turns the next one over', board.piles[0].up.join() === '5' && board.turned === 1);
  check('solitaire: a two waits for its ace', act(solitaire, G, 0, { a: 'move', from: 'pile5', to: 'home' }) === false);
  act(solitaire, G, 0, { a: 'move', from: 'pile4', to: 'home' });
  act(solitaire, G, 0, { a: 'move', from: 'pile5', to: 'home' });
  check('solitaire: ace, then two, go home for 10 each', solitaire.view(G, 0).shown[0].points === 25, solitaire.view(G, 0).shown[0]);
  act(solitaire, G, 0, { a: 'undo' });
  check('solitaire: undo takes the last move back', board.piles[5].up.join() === '4' && solitaire.view(G, 0).shown[0].points === 15);
}

for (const draw of [1, 3]) {
  const G = start(solitaire, 1, { draw });
  act(solitaire, G, 0, { a: 'draw' });
  check(`solitaire: the pack gives ${draw}`, G.boards[0].waste.length === draw && G.boards[0].stock.length === 24 - draw);
  const top = G.boards[0].waste[0];
  for (let n = 0; n < 24 / draw; n++) act(solitaire, G, 0, { a: 'draw' });
  check('solitaire: when the pack is empty it starts again in the same order', G.boards[0].stock.length === 24 && G.boards[0].stock[23] === top, G.boards[0].stock);
}

{
  const G = start(solitaire, 1);
  const [board] = G.boards;
  const order = ['S', 'H', 'D', 'C'].flatMap(suit => Array.from({ length: 13 }, (_, k) => suit + (k + 1)));
  Object.assign(board, { faces: order, stock: [], waste: [], homes: [[], [], [], []], piles: [0, 1, 2, 3].map(k => ({ down: [], up: Array.from({ length: 13 }, (_, n) => k * 13 + 12 - n) })).concat([{ down: [], up: [] }, { down: [], up: [] }, { down: [], up: [] }]) });
  act(solitaire, G, 0, { a: 'finish' }, T0 + 60000);
  check('solitaire: when every card is open they all go home', G.over && G.cleared[0] && G.boards[0].homes.every(home => home.length === 13), G.msg);
}

/* ---------- Memory ---------- */

{
  const G = start(memory, 2, { cards: 16 });
  const [first] = G.faces;
  const partner = G.faces.lastIndexOf(first);
  const other = G.faces.findIndex(face => face !== first);
  act(memory, G, 0, { a: 'flip', i: 0 });
  act(memory, G, 0, { a: 'flip', i: other });
  check('memory: two that don\u2019t match stay up for a look', G.phase === 'look' && memory.view(G, 1).faces[0] === first);
  memory.advance(G, memory.next(G), at(T0));
  check('memory: then they turn back and the turn passes', G.turn === 1 && memory.view(G, 1).faces.every(face => face < 0));
  act(memory, G, 1, { a: 'flip', i: 0 });
  check('memory: the same card can\u2019t be its own partner', act(memory, G, 1, { a: 'flip', i: 0 }) === false);
  act(memory, G, 1, { a: 'flip', i: partner });
  check('memory: a pair scores and you go again', G.scores[1] === 1 && G.turn === 1 && G.phase === 'pick');
}

/* ---------- Hangman alone ---------- */

{
  const G = hangman.setup({ players: people(1), rules: {} }, at(T0));
  act(hangman, G, 0, { a: 'solve', text: G.word });
  check('hangman alone: a word you get leads to the next', !G.over && G.phase === 'break');
  hangman.advance(G, hangman.next(G), at(T0));
  for (let n = 0; n < 7; n++) act(hangman, G, 0, { a: 'solve', text: 'nothing' });
  check('hangman alone: the first word you miss ends it', G.over && G.msg.startsWith('1 word in a row') && hangman.best(G).value === 1, G.msg);
}

/* ---------- together ---------- */

{
  const G = start(marbles, 3, { start: 1, rounds: 3 }, true);
  const same = G.boards.every(board => JSON.stringify(board) === JSON.stringify(G.boards[0]));
  check('own devices: everybody gets the same challenge, at once', same && G.phase === 'play' && marbles.next(G).kind === 'time');
  check('own devices: you never see another board', marbles.view(G, 1).boards.map(Boolean).join() === 'false,true,false' && marbles.view(G, -1).boards.every(board => !board));
  act(marbles, G, 2, { a: 'jump', from: 17, to: 31 });
  check('but you do see their points', marbles.view(G, 1).shown[2].points === (G.boards[2].first - G.boards[2].holes.filter(hole => hole === 1).length) * 10);
  act(marbles, G, 0, { a: 'stop' });
  check('one who stops waits for the others', G.phase === 'play' && act(marbles, G, 0, { a: 'undo' }) === false);
  G.players[1].cpu = true;
  check('one who left the room stops playing', marbles.next(G).seat === 1 && act(marbles, G, 1, marbles.think(G, 1)) === true);
  marbles.advance(G, marbles.next(G), at(T0 + 120000));
  check('when the match burns out the round ends', G.phase === 'rest' && G.totals.every(points => points >= 0), G);
  marbles.advance(G, marbles.next(G), at(T0 + 130000));
  check('and the next round starts', G.round === 2 && G.phase === 'play');
}

{
  const G = start(mahjong, 2, { rounds: 1 });
  check('one screen: the first player gets ready', G.phase === 'ready' && mahjong.turnOf(G) === 0 && mahjong.next(G) === null);
  check('one screen: only the player whose turn it is can start', act(mahjong, G, 1, { a: 'go' }) === false && act(mahjong, G, 0, { a: 'go' }) === true);
  const first = JSON.stringify(G.boards[0]);
  const [i, j] = pairsIn(G.boards[0].tiles)[0];
  act(mahjong, G, 0, { a: 'pair', i, j });
  act(mahjong, G, 0, { a: 'stop' });
  check('one screen: then the other gets a fresh challenge', G.turn === 1 && G.phase === 'ready');
  act(mahjong, G, 1, { a: 'go' });
  check('and not the one everybody just watched', JSON.stringify(G.boards[1]) !== first);
  act(mahjong, G, 1, { a: 'stop' });
  check('the best points win', G.over && G.podium[0].pi === 0 && G.overTitle === 'P0 wins!', G.podium);
}

{
  const G = start(sudoku, 1);
  check('alone there is no time limit', sudoku.next(G) === null && G.phase === 'play');
}

done();
