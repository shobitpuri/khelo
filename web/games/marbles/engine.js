import { createContest } from '../shared/contest.js';

/* Marble Solitaire without a screen: jump over a marble to take it off, until one is left. */

const MARBLE = 10;
const CENTRE = 24;
const CENTRE_POINTS = 50;
const SIDE = 7;

/* o marble, . hole */
const STARTS = {
  1: ['  ...  ', '  .o.  ', '..ooo..', '...o...', '...o...', '  ...  ', '  ...  '],
  2: ['  .o.  ', '  ooo  ', '.ooooo.', 'ooooooo', '.......', '  ...  ', '  ...  '],
  3: ['  ooo  ', '  ooo  ', 'ooooooo', 'ooo.ooo', 'ooooooo', '  ooo  ', '  ooo  ']
};

const startOf = rules => STARTS[rules.start] || STARTS[3];
const count = board => board.holes.filter(hole => hole === 1).length;
const taken = board => board.first - count(board);

export function jumpsFrom(board, from) {
  if (board.holes[from] !== 1) return [];
  const column = from % SIDE;
  return [[-1, column > 1], [1, column < SIDE - 2], [-SIDE, true], [SIDE, true]]
    .filter(([step, inside]) => inside && board.holes[from + step] === 1 && board.holes[from + 2 * step] === 0)
    .map(([step]) => from + 2 * step);
}

export const anyJump = board => board.holes.some((_, i) => jumpsFrom(board, i).length > 0);

function jump(board, from, to, tools) {
  if (!Number.isInteger(from) || !jumpsFrom(board, from).includes(to)) return false;
  const over = (from + to) / 2;
  board.holes[from] = 0;
  board.holes[over] = 0;
  board.holes[to] = 1;
  board.past.push([from, to]);
  tools.step({ sound: 'piece' });
  return true;
}

function undo(board, tools) {
  if (!board.past.length) return false;
  const [from, to] = board.past.pop();
  board.holes[from] = 1;
  board.holes[(from + to) / 2] = 1;
  board.holes[to] = 0;
  tools.step({ sound: 'piece' });
  return true;
}

const inCentre = board => count(board) === 1 && board.holes[CENTRE] === 1;
const marbles = n => (n === 1 ? '1 marble' : `${n} marbles`);

export const engine = createContest({
  start: 'Jump over a marble to take it off.',
  options: [{ key: 'start', label: 'Board', sub: 'How many marbles', choices: [['Easy', 1], ['Medium', 2], ['Full', 3]], value: 3 }],
  seconds: rules => ({ 1: 2, 2: 4 }[rules.start] || 6) * 60,

  deal(rules) {
    const holes = startOf(rules).flatMap(row => [...row].map(ch => (ch === ' ' ? null : Number(ch === 'o'))));
    return { holes, first: holes.filter(hole => hole === 1).length, past: [] };
  },

  act(board, { a, from, to }, tools) {
    if (a === 'jump') return jump(board, from, to, tools);
    return a === 'undo' && undo(board, tools);
  },

  done: board => count(board) === 1,
  points: board => taken(board) * MARBLE + (inCentre(board) ? CENTRE_POINTS : 0),
  progress: board => ({ text: `${marbles(count(board))} left`, part: taken(board) / (board.first - 1) }),
  hide: board => board,
  prompt: board => (anyJump(board) ? 'Tap a marble, then where it lands' : 'No jumps left. Undo, or stop here'),
  buttons: board => [{ label: 'Undo', alt: anyJump(board), off: !board.past.length, act: { a: 'undo' } }],
  ending: (board, cleared, time) => (cleared ? `One marble left${inCentre(board) ? ', right in the centre' : ''}, in ${time}.` : `${marbles(count(board))} were left.`),
  best: G => ({ key: `${G.rules.start || 3}`, value: G.totals[0], text: `${G.totals[0]} points` })
});
