import { bestMove } from './ai.js';
import { CELLS, NEIGHBORS, POINT_CELLS, SEATS, allMoves, destinations, hasWon } from './board.js';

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
  G.turn = seats.find(seat => allMoves(G.board, seat).length) ?? G.turn;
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
    G.over = true;
    G.winner = seat;
    G.msg = `${name} wins!`;
    tools.step({ big: 'WINNER!', text: `${name} wins Chinese Checkers`, color: META[color].c, ids: [id], win: true });
    return true;
  }
  G.msg = jumps >= CHAIN ? `${name} chained ${jumps} jumps!` : '';
  if (jumps >= CHAIN) tools.step({ big: `${jumps} JUMPS!`, mood: 'good', text: `${name} chained ${jumps} jumps`, color: META[color].c, ids: [id] });
  nextTurn(G);
  return true;
}

export const engine = {
  passAround: true,
  wholeBoard: true,
  turnOf,

  setup({ players }) {
    const points = SEATS[players.length];
    const seated = players.map((player, i) => ({ ...player, color: player.color || COLORS[points[i]], start: points[i], goal: (points[i] + 3) % 6 }));
    const board = Array(CELLS.length).fill(-1);
    seated.forEach(({ start }, seat) => POINT_CELLS[start].forEach(cell => { board[cell] = seat; }));
    return { players: seated, board, turn: 0, moves: 0, over: false, winner: -1, last: null, lastMove: {}, msg: '' };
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
