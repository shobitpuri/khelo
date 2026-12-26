import { createContest } from '../shared/contest.js';
import { newPuzzle } from './rules.js';

/* Sudoku without a screen. The answer stays on the server. */

const RIGHT = 10;
const WRONG = 5;
const GIVENS = { 1: 44, 2: 36, 3: 29 };
const MINUTES = { 1: 10, 2: 15, 3: 20 };
const LEVELS = { 1: 'easy', 2: 'medium', 3: 'hard' };

const levelOf = rules => (GIVENS[rules.puzzle] ? rules.puzzle : 1);
const isRight = (board, i) => board.cells[i] > 0 && !board.wrong[i];
const filled = board => board.cells.filter((_, i) => isRight(board, i)).length;
const found = board => filled(board) - board.givens - board.helped;
const isSquare = i => Number.isInteger(i) && i >= 0 && i < 81;
const isDigit = n => Number.isInteger(n) && n > 0 && n < 10;

function put(board, i, n, tools) {
  if (!isSquare(i) || !isDigit(n) || isRight(board, i) || board.cells[i] === n) return false;
  const right = tools.known(board.answer[i]) === n;
  board.cells[i] = n;
  board.wrong[i] = !right;
  board.notes[i] = [];
  if (!right) board.mistakes += 1;
  tools.step({ sound: right ? 'pencil' : 'bad' });
  return true;
}

function clear(board, i) {
  if (!isSquare(i) || isRight(board, i) || (!board.cells[i] && !board.notes[i].length)) return false;
  board.cells[i] = 0;
  board.wrong[i] = false;
  board.notes[i] = [];
  return true;
}

function note(board, i, n) {
  if (!isSquare(i) || !isDigit(n) || board.cells[i]) return false;
  const notes = board.notes[i];
  board.notes[i] = notes.includes(n) ? notes.filter(other => other !== n) : [...notes, n].sort();
  return true;
}

/* Fills one square for you. It scores nothing. */
function help(board, i, tools) {
  if (!isSquare(i) || isRight(board, i)) return false;
  board.cells[i] = tools.known(board.answer[i]);
  board.wrong[i] = false;
  board.notes[i] = [];
  board.helped += 1;
  tools.step({ sound: 'pencil' });
  return true;
}

export const engine = createContest({
  start: 'Every row, column and box holds 1 to 9 once.',
  options: [{ key: 'puzzle', label: 'Puzzle', sub: 'How hard', choices: [['Easy', 1], ['Medium', 2], ['Hard', 3]], value: 1 }],
  seconds: rules => MINUTES[levelOf(rules)] * 60,

  deal(rules, tools) {
    const { cells, answer } = newPuzzle(GIVENS[levelOf(rules)], tools);
    const given = cells.map(Boolean);
    return { cells, answer, given, givens: given.filter(Boolean).length, wrong: cells.map(() => false), notes: cells.map(() => []), mistakes: 0, helped: 0 };
  },

  act(board, { a, i, n }, tools) {
    if (a === 'put') return put(board, i, n, tools);
    if (a === 'note') return note(board, i, n);
    if (a === 'clear') return clear(board, i);
    return a === 'help' && help(board, i, tools);
  },

  done: board => filled(board) === 81,
  points: board => found(board) * RIGHT - board.mistakes * WRONG,
  progress: board => ({ text: `${81 - filled(board)} squares left`, part: (filled(board) - board.givens) / (81 - board.givens) }),
  hide: board => ({ ...board, answer: board.answer.map(() => 0) }),
  prompt: () => 'Pick a square, then a number',
  buttons: () => [],
  ending: (board, cleared, time) => (cleared ? `Solved in ${time}, with ${board.mistakes === 1 ? '1 mistake' : `${board.mistakes} mistakes`}.` : `${81 - filled(board)} squares were left.`),
  best: G => ({ key: LEVELS[levelOf(G.rules)], value: G.totals[0], text: `${G.totals[0]} points` })
});
