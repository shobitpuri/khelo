/* The games to play alone or together: their rules, points, turns and time. */
import { createTools } from '../../web/engine/tools.js';
import { CLUES } from '../../web/games/crossword/clues.js';
import { engine as crossword } from '../../web/games/crossword/engine.js';
import { engine as hangman } from '../../web/games/hangman/engine.js';
import { engine as mahjong } from '../../web/games/mahjong/engine.js';
import { kindOf, tileName } from '../../web/games/mahjong/tiles.js';
import { LAYOUTS, sizeOf, spotsOf } from '../../web/games/mahjong/layouts.js';
import { deal, isFree, mix, pairsIn } from '../../web/games/mahjong/rules.js';
import { THEMES, faceOf, themeOf } from '../../web/games/mahjong/themes.js';
import { PORTRAITS } from '../../web/app/portraits.js';
import { pictureOf } from '../../tools/mahjong_pictures.mjs';
import { readFileSync } from 'node:fs';
import { anyJump, engine as marbles, jumpsFrom } from '../../web/games/marbles/engine.js';
import { engine as queens } from '../../web/games/queens/engine.js';
import { clash, solutions } from '../../web/games/queens/rules.js';
import { engine as solitaire, fitsPile } from '../../web/games/solitaire/engine.js';
import { engine as sudoku } from '../../web/games/sudoku/engine.js';
import { answersOf, newPuzzle, sees } from '../../web/games/sudoku/rules.js';
import { check, done, people } from './bench.mjs';

const at = now => createTools(undefined, { now });
const T0 = 1e12;
const start = (engine, count, rules = {}, online = false) => engine.setup({ players: people(count), rules, online }, at(T0));
const act = (engine, G, seat, action, now = T0) => engine.act(G, seat, action, at(now));

/* ---------- Mahjong Tiles ---------- */

const near = (a, b) => Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1;
const under = (tile, all) => all.filter(other => other.z === tile.z - 1).reduce((sum, other) => sum + Math.max(0, 1 - Math.abs(other.x - tile.x)) * Math.max(0, 1 - Math.abs(other.y - tile.y)), 0);

for (const { id, name, shapes } of LAYOUTS) {
  const tables = shapes.map(spotsOf);
  check(`mahjong ${name}: pairs of pairs, at most 144`, tables.every(spots => spots.length % 4 === 0 && spots.length >= 72 && spots.length <= 144 && spots.length === tables[0].length), tables.map(spots => spots.length));
  check(`mahjong ${name}: no tile in another, and none floats`, tables.every(spots => spots.every((tile, i) => !spots.some((other, k) => k > i && other.z === tile.z && near(tile, other)) && (!tile.z || under(tile, spots) > 0.99))));
  const faces = Object.values(Object.groupBy(deal(id, at(T0)), ({ f }) => f));
  check(`mahjong ${name}: every tile comes in fours`, faces.every(same => same.length === 4));
  const started = performance.now();
  for (let k = 0; k < 20; k++) deal(id, at(T0));
  const each = (performance.now() - started) / 20;
  check(`mahjong ${name}: dealt quickly`, each < 150, each);
  check(`mahjong ${name}: its picture is up to date`, readFileSync(new URL(`../../web/games/mahjong/layouts/${id}.svg`, import.meta.url), 'utf8') === pictureOf(tables.at(-1)));
}

for (const theme of THEMES) {
  const faces = Array.from({ length: 42 }, (_, tile) => faceOf(theme, tile));
  const wanted = theme.names ? 36 : 42;
  check(`mahjong ${theme.title}: ${wanted} pictures, each with its own name and place`, new Set(faces.map(({ name }) => name)).size === wanted && new Set(faces.map(({ column, row }) => `${column} ${row}`)).size === wanted && faces.every(({ name, row }) => name && row < 6), faces.length);
}
check('mahjong: a game keeps its theme, and an older one has the classic tiles', start(mahjong, 1, { theme: 2 }).boards[0].theme === 2 && themeOf(undefined).title === 'Classic');
check('mahjong: the drawings fit the 36 kinds, and a theme that is gone becomes the faces', THEMES[1].names.length === PORTRAITS.length && PORTRAITS.length === 36 && [3, 4].every(id => themeOf(id).title === 'Faces'));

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
  check('mahjong: a covered or shut in tile can\u2019t be taken', act(mahjong, G, 0, { a: 'pair', i: covered, j: tiles.findIndex((tile, k) => k !== covered && kindOf(tile.f) === kindOf(tiles[covered].f)) }) === false);
  const [i, j] = pairsIn(tiles)[0];
  check('mahjong: two free tiles that match go away, for 10 points', act(mahjong, G, 0, { a: 'pair', i, j }) === true && !G.boards[0].tiles[i] && mahjong.view(G, 0).shown[0].points === 10);
  act(mahjong, G, 0, { a: 'hint' });
  check('mahjong: a hint shows a pair and costs 5', G.boards[0].hint.length === 2 && mahjong.view(G, 0).shown[0].points === 5);
  const before = G.boards[0].tiles.filter(Boolean).map(tile => tile.f).sort().join();
  act(mahjong, G, 0, { a: 'mix' });
  check('mahjong: mixing keeps the same tiles and leaves pairs', G.boards[0].tiles.filter(Boolean).map(tile => tile.f).sort().join() === before && pairsIn(G.boards[0].tiles).length > 0);
  const odd = LAYOUTS.flatMap(({ id }) => Array.from({ length: 8 }, () => deal(id, at(T0)))).filter(dealt => Object.values(Object.groupBy(dealt, ({ f }) => f)).some(same => same.length !== 4));
  check('mahjong: every picture is there four times, so a pair looks the same', !odd.length, odd[0]);
  const blooms = new Set(Array.from({ length: 200 }, () => deal(3, at(T0)).find(({ f }) => f >= 34 && f < 38).f));
  check('mahjong: another game, another flower', blooms.size === 4, [...blooms]);
  const old = start(mahjong, 1);
  old.boards[0].tiles = [34, 37, 38, 41, 27, null, 35, 36].map((f, k) => (f === null ? null : { x: k * 3, y: 0, z: 0, f }));
  const shown = mahjong.view(old, 0).boards[0].tiles;
  check('mahjong: an older game shows its pairs alike too, and can be finished', pairsIn(old.boards[0].tiles).every(([a, b]) => shown[a].f === shown[b].f) && pairsIn(old.boards[0].tiles).length === 7 && act(mahjong, old, 0, { a: 'pair', i: 0, j: 1 }) === true, shown);
  check('mahjong: every tile has its own name', new Set(Array.from({ length: 42 }, (_, f) => tileName(f))).size === 42);
  const stacked = [{ x: 1, y: 1, z: 0, f: 3 }, { x: 1, y: 1, z: 1, f: 3 }];
  check('mahjong: two tiles on top of each other can still be cleared after mixing', !pairsIn(stacked).length && pairsIn(mix(stacked, sizeOf(stacked), at(T0))).length === 1);
  let cleared = 0;
  for (let n = 0; n < 40; n++) cleared += canClear(deal(1, at(T0)));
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

/* ---------- Queens ---------- */

for (const size of [6, 7, 8, 9]) {
  const boards = Array.from({ length: 12 }, () => start(queens, 1, { size }).boards[0]);
  check(`queens: every ${size} by ${size} board has one answer, and it is the one kept`, boards.every(({ areas, answer }) => {
    const found = solutions(areas, size);
    return found.length === 1 && found[0].map((column, row) => row * size + column).join() === answer.join();
  }));
  check(`queens: ${size} colours, each in one piece`, boards.every(({ areas }) => new Set(areas).size === size && areas.every((area, i) => areas.filter(other => other === area).length === 1 || [i - size, i + size, i % size ? i - 1 : -1, (i + 1) % size ? i + 1 : -1].some(j => areas[j] === area))));
}

{
  const G = start(queens, 1, { size: 7 });
  const [board] = G.boards;
  check('queens: a row, a column, a corner and a colour all clash', clash(0, 6, [...Array(49).keys()], 7) && clash(0, 42, [...Array(49).keys()], 7) && clash(0, 8, [...Array(49).keys()], 7) && !clash(0, 16, [...Array(49).keys()], 7) && clash(0, 16, Array(49).fill(1), 7));
  act(queens, G, 0, { a: 'cross', squares: [0, 1, 2] });
  check('queens: one stroke crosses out many squares', board.marks.slice(0, 3).join() === '1,1,1');
  act(queens, G, 0, { a: 'clear' });
  act(queens, G, 0, { a: 'set', i: board.answer[0], mark: 2 });
  check('queens: a queen in nobody\u2019s way scores 10', queens.view(G, 0).shown[0].points === 10);
  act(queens, G, 0, { a: 'help' });
  check('queens: help places one that is right, and costs 10', board.fixed.length === 1 && board.answer.includes(board.fixed[0]) && queens.view(G, 0).shown[0].points === 0, board.fixed);
  check('queens: that one stays', act(queens, G, 0, { a: 'set', i: board.fixed[0], mark: 0 }) === false);
  check('queens: the answer never leaves the server', queens.view(G, 0).boards[0].answer.length === 0);
  board.answer.forEach(i => act(queens, G, 0, { a: 'set', i, mark: 2 }, T0 + 60000));
  check('queens: the last queen ends it', G.over && G.cleared[0] && G.msg.includes('with help for 1'), G.msg);
}

/* ---------- Crossword ---------- */

check('crossword: every word is short, clean and different', CLUES.every(({ word }) => /^[A-Z]{3,10}$/.test(word)) && new Set(CLUES.map(({ word }) => word)).size === CLUES.length);
check('crossword: no clue gives its word away', !CLUES.some(({ word, clue }) => new RegExp(`\\b${word}\\b`, 'i').test(clue)), CLUES.filter(({ word, clue }) => new RegExp(`\\b${word}\\b`, 'i').test(clue)));

for (const grid of [1, 2, 3]) {
  const boards = Array.from({ length: 60 }, () => start(crossword, 1, { grid }).boards[0]);
  check(`crossword ${grid}: all words cross, and only real words touch`, boards.every(({ rows, columns, answer, words }) => {
    const lines = [...Array.from({ length: rows }, (_, r) => answer.slice(r * columns, (r + 1) * columns)), ...Array.from({ length: columns }, (_, c) => answer.filter((__, i) => i % columns === c))];
    const read = lines.flatMap(line => line.map(letter => letter || ' ').join('').split(' ').filter(text => text.length > 1)).sort().join();
    return read === words.map(({ squares }) => squares.map(i => answer[i]).join('')).sort().join() && words.every(word => words.some(other => other !== word && other.squares.some(i => word.squares.includes(i))));
  }));
  check(`crossword ${grid}: ${[8, 12, 16][grid - 1]} words`, boards.every(({ words }) => words.length === [8, 12, 16][grid - 1]), boards.map(({ words }) => words.length));
}

{
  const G = start(crossword, 1);
  const [board] = G.boards;
  const [word] = board.words;
  word.squares.forEach(i => act(crossword, G, 0, { a: 'put', i, letter: board.answer[i] }));
  check('crossword: a right word is seen at once and scores 10', word.solved && crossword.view(G, 0).shown[0].points === 10);
  check('crossword: and its letters stay', act(crossword, G, 0, { a: 'put', i: word.squares[0], letter: '' }) === false);
  const open = board.used.findIndex((used, i) => used && !word.squares.includes(i));
  act(crossword, G, 0, { a: 'put', i: open, letter: board.answer[open] === 'X' ? 'Y' : 'X' });
  act(crossword, G, 0, { a: 'check' });
  check('crossword: Check marks a wrong letter and costs 5', board.wrong[open] && crossword.view(G, 0).shown[0].points === 5);
  act(crossword, G, 0, { a: 'help', i: open });
  check('crossword: the lamp fills in the right one', board.letters[open] === board.answer[open] && !board.wrong[open]);
  check('crossword: the answers never leave the server', crossword.view(G, 0).boards[0].answer.every(letter => !letter));
  board.used.forEach((used, i) => used && act(crossword, G, 0, { a: 'put', i, letter: board.answer[i] }, T0 + 60000));
  check('crossword: the last word ends it', G.over && G.cleared[0], G.msg);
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

/* ---------- a time limit you choose ---------- */

/* The last minute is announced first. */
function warned(engine, G) {
  const due = engine.next(G);
  if (due.kind !== 'minute') return null;
  engine.advance(G, due, at(due.at));
  return due.at;
}

{
  check('mahjong: alone or together, no limit unless you ask for one', [1, 3].every(count => mahjong.next(start(mahjong, count, {}, true)) === null));
  for (const minutes of [10, 15]) {
    const G = start(mahjong, 1, { minutes });
    check('mahjong: the last minute is announced', warned(mahjong, G) === T0 + (minutes - 1) * 60000);
    const due = mahjong.next(G);
    check(`mahjong: ${minutes} minutes means ${minutes} minutes`, due.kind === 'time' && due.at === T0 + minutes * 60000, due);
    const [i, j] = pairsIn(G.boards[0].tiles)[0];
    act(mahjong, G, 0, { a: 'pair', i, j });
    mahjong.advance(G, due, at(due.at));
    check('mahjong: then the game ends, and your points stay', G.over && G.totals[0] === 10 && G.msg === 'Time is up. 70 tiles were left.', [G.msg, G.totals]);
  }
  const turns = start(mahjong, 2, { minutes: 10 });
  act(mahjong, turns, 0, { a: 'go' });
  warned(mahjong, turns);
  mahjong.advance(turns, mahjong.next(turns), at(T0 + 600000));
  check('mahjong: in turns, everyone gets their own time', turns.turn === 1 && turns.phase === 'ready' && !turns.over);
  check('mahjong: a strange limit is no limit', [7, -1, '10', null].every(minutes => mahjong.next(start(mahjong, 1, { minutes })) === null));
  check('the other games keep theirs: none alone, one together', marbles.next(start(marbles, 1)) === null && ['minute', 'time'].includes(marbles.next(start(marbles, 2, {}, true)).kind));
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
