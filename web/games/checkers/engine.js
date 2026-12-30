import { bestMove } from './ai.js';
import { PLAY_ON, arrives, finalOrder, isDone, placeStep } from '../shared/playon.js';
import { CELLS, NEIGHBORS, POINT_CELLS, SEATS, allMoves, canFinish, destinations, hasWon, homeCount, remaining } from './board.js';

/* Chinese Checkers without a screen. */

export const COLORS = ['red', 'green', 'yellow', 'blue', 'purple', 'orange'];
export const META = {
  red:    { label: 'Red',    c: 'var(--p-red)', d: '#a51f25', on: '#ffffff' },
  green:  { label: 'Green',  c: 'var(--p-green)', d: '#0f6b39', on: '#ffffff' },
  yellow: { label: 'Yellow', c: 'var(--p-yellow)', d: '#b07f00', on: '#2b1d00' },
  blue:   { label: 'Blue',   c: 'var(--p-blue)', d: '#163f9c', on: '#ffffff' },
  purple: { label: 'Purple', c: 'var(--p-purple)', d: '#5a2486', on: '#ffffff' },
  orange: { label: 'Orange', c: 'var(--p-orange)', d: '#a84a08', on: '#ffffff' }
};
const STEP_MS = 200;
const JUMP_MS = 170;
const THINK_MS = 550;
const CHAIN = 3;

const turnOf = G => (G.over ? -1 : G.turn);

export function jumpsIn({ from, to, path }) {
  const isStep = path.length === 2 && NEIGHBORS[from].includes(to);
  return isStep ? 0 : path.length - 1;
}

export const hopMs = hop => (jumpsIn(hop) ? JUMP_MS : STEP_MS);

/* The next player who can move at all. */
function nextTurn(G) {
  const n = G.players.length;
  const seats = G.players.map((_, k) => (G.turn + k + 1) % n);
  G.turn = seats.find(seat => !isDone(G, seat) && allMoves(G.board, seat).length) ?? G.turn;
}

function move(G, seat, from, to, tools) {
  const path = G.board[from] === seat && destinations(G.board, from).get(to);
  if (!path) return false;
  const { id, name, color } = G.players[seat];
  const hop = { from, to, path };
  const jumps = jumpsIn(hop);
  G.board[from] = -1;
  G.board[to] = seat;
  G.last = hop;
  G.lastMove[seat] = { from, to };
  G.moves += 1;
  tools.step({ t: 'hop', ...hop, ms: hopMs(hop) * (path.length - 1), set: { board: G.board } });
  if (hasWon(G, seat)) {
    allHome(G, seat, tools);
    return true;
  }
  G.msg = jumps >= CHAIN ? `${name} chained ${jumps} jumps!` : '';
  if (jumps >= CHAIN) tools.step({ big: `${jumps} JUMPS!`, mood: 'good', text: `${name} chained ${jumps} jumps`, color: META[color].c, ids: [id] });
  nextTurn(G);
  return true;
}

/* Somebody can be done with a marble still out: it would lie in the way for good. */
function clearAway(G, seat) {
  const home = POINT_CELLS[G.players[seat].goal];
  G.board = G.board.map((owner, i) => (owner === seat && !home.includes(i) ? -1 : owner));
}

/* The marbles at home stay: somebody locked in behind them can't finish any more. */
function allHome(G, seat, tools) {
  const { name, color } = G.players[seat];
  if (arrives(G, seat, other => canFinish(G, other, G.ranks))) {
    tools.step(placeStep(G, seat, `${name} is home`, META[color].c));
    clearAway(G, seat);
    G.msg = '';
    nextTurn(G);
    return;
  }
  const [winner] = G.ranks;
  const first = G.players[winner];
  G.over = true;
  G.winner = winner;
  G.msg = `${first.name} wins!`;
  tools.step({ big: 'WINNER!', text: `${first.name} wins Chinese Checkers`, color: META[first.color].c, ids: [first.id], win: true });
}

export const orderOf = G => finalOrder(G, (a, b) => homeCount(G, b) - homeCount(G, a) || remaining(G, a) - remaining(G, b));

export const engine = {
  passAround: true,
  wholeBoard: true,
  options: [PLAY_ON],
  turnOf,

  setup({ players, rules = {} }) {
    const points = SEATS[players.length];
    const seated = players.map((player, i) => ({ ...player, color: player.color || COLORS[points[i]], start: points[i], goal: (points[i] + 3) % 6 }));
    const board = Array(CELLS.length).fill(-1);
    seated.forEach(({ start }, seat) => POINT_CELLS[start].forEach(cell => { board[cell] = seat; }));
    return { players: seated, rules, board, turn: 0, moves: 0, over: false, ranks: [], winner: -1, last: null, lastMove: {}, msg: '' };
  },

  act: (G, seat, { a, from, to }, tools) => a === 'move' && turnOf(G) === seat && move(G, seat, from, to, tools),
  next: G => (!G.over && G.players[G.turn].cpu ? { kind: 'cpu', seat: G.turn, wait: THINK_MS } : null),

  think(G, seat) {
    const { from, to } = bestMove(G, seat);
    return { a: 'move', from, to };
  },

  view: G => G,
  remote: G => ({ status: G.msg, buttons: [] })
};
