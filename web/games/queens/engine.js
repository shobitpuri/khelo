import { createContest } from '../shared/contest.js';
import { clashing, newBoard } from './rules.js';

/* Queens without a screen. The answer stays on the server. */

const QUEEN = 10;
const HELP = 10;
const MINUTES = { 6: 4, 7: 6, 8: 8, 9: 12 };
export const EMPTY = 0;
export const CROSS = 1;
export const CROWN = 2;

const sizeOf = rules => (MINUTES[rules.size] ? rules.size : 7);
export const queensOn = board => board.marks.flatMap((mark, i) => (mark === CROWN ? [i] : []));
export const badQueens = board => clashing(queensOn(board), board.areas, board.size);
const goodQueens = board => queensOn(board).length - badQueens(board).length;
const canChange = (board, i) => Number.isInteger(i) && i >= 0 && i < board.marks.length && !board.fixed.includes(i);

function set(board, i, mark, tools) {
  if (!canChange(board, i) || ![EMPTY, CROSS, CROWN].includes(mark) || board.marks[i] === mark) return false;
  board.marks[i] = mark;
  tools.step({ sound: mark === CROWN ? 'piece' : 'pencil' });
  return true;
}

/* Crosses drawn in one stroke. */
function cross(board, squares, tools) {
  const empty = Array.isArray(squares) ? squares.filter(i => canChange(board, i) && board.marks[i] === EMPTY) : [];
  if (!empty.length) return false;
  empty.forEach(i => { board.marks[i] = CROSS; });
  tools.step({ sound: 'pencil' });
  return true;
}

function clear(board, tools) {
  if (!board.marks.some((mark, i) => mark && !board.fixed.includes(i))) return false;
  board.marks = board.marks.map((mark, i) => (board.fixed.includes(i) ? mark : EMPTY));
  tools.step({ sound: 'card' });
  return true;
}

/* Puts one queen in its place, and takes away those that clash with it. */
function help(board, tools) {
  tools.race();
  const place = board.answer.find(i => board.marks[i] !== CROWN);
  if (place === undefined) return false;
  board.marks[place] = CROWN;
  board.fixed.push(place);
  badQueens(board).filter(i => !board.answer.includes(i)).forEach(i => { board.marks[i] = EMPTY; });
  board.helped += 1;
  tools.step({ sound: 'good' });
  return true;
}

export const engine = createContest({
  start: 'One queen in every row, column and colour.',
  options: [
    { key: 'size', label: 'Board', sub: 'Squares each way', choices: [['6', 6], ['7', 7], ['8', 8], ['9', 9]], value: 7 },
    { key: 'crosses', label: 'Crosses', sub: 'Where no queen can go any more', choices: [['By hand', 0], ['By themselves', 1]], value: 0 }
  ],
  seconds: rules => MINUTES[sizeOf(rules)] * 60,

  deal(rules, tools) {
    const size = sizeOf(rules);
    const { areas, queens } = newBoard(size, tools);
    return { size, areas, answer: queens, marks: areas.map(() => EMPTY), fixed: [], helped: 0, crosses: !!rules.crosses };
  },

  act(board, { a, i, mark, squares }, tools) {
    if (a === 'set') return set(board, i, mark, tools);
    if (a === 'cross') return cross(board, squares, tools);
    if (a === 'clear') return clear(board, tools);
    return a === 'help' && help(board, tools);
  },

  done: board => queensOn(board).length === board.size && !badQueens(board).length,
  points: board => goodQueens(board) * QUEEN - board.helped * (QUEEN + HELP),
  progress: board => ({ text: `${queensOn(board).length} of ${board.size} queens`, part: goodQueens(board) / board.size }),
  hide: board => ({ ...board, answer: [] }),
  prompt: board => (badQueens(board).length ? 'Two queens are in each other\u2019s way' : 'Tap for a cross, again for a queen'),
  buttons: board => [{ label: 'Help', alt: true, act: { a: 'help' } }, { label: 'Clear', alt: true, off: !board.marks.some(Boolean), act: { a: 'clear' } }],
  ending: (board, cleared, time) => (cleared ? `All ${board.size} queens placed in ${time}${board.helped ? `, with help for ${board.helped}` : ''}.` : `${goodQueens(board)} of ${board.size} queens were placed.`),
  best: G => ({ key: `${sizeOf(G.rules)}`, value: G.totals[0], text: `${G.totals[0]} points` })
});
