import { chooseColumn } from './ai.js';
import { COLS, ROWS, gridFrom, lineAt } from './rules.js';

export const SIDES = [
  { key: 'red', label: 'Red', c: 'var(--p-red)', on: '#ffffff' },
  { key: 'yellow', label: 'Yellow', c: 'var(--p-yellow)', on: '#2b1d00' }
];

const FALL_MS = 180;
const ROW_MS = 40;
const THINK_MS = 650;

export const fallMs = row => FALL_MS + (ROWS - row) * ROW_MS;

const turnOf = G => (G.result ? -1 : G.moves.length % 2);

export const engine = {
  passAround: true,
  turnOf,

  setup({ players, level = 2, tally = {}, last }) {
    return { players, level, moves: [], result: null, tally: last ? last.tally : tally };
  },

  act(G, seat, action, tools) {
    const c = action.c;
    if (action.a !== 'drop' || G.result || turnOf(G) !== seat) return false;
    if (!Number.isInteger(c) || c < 0 || c >= COLS) return false;
    const grid = gridFrom(G.moves);
    if (grid[c].length >= ROWS) return false;
    const r = grid[c].length;
    grid[c].push(seat);
    G.moves.push(c);
    tools.step({ t: 'drop', c, r, ms: fallMs(r), soft: true });
    const line = lineAt(grid, c, r);
    if (line) win(G, seat, line, tools);
    else if (G.moves.length === ROWS * COLS) draw(G, tools);
    return true;
  },

  next(G) {
    const seat = turnOf(G);
    return seat >= 0 && G.players[seat].cpu ? { kind: 'cpu', seat, wait: THINK_MS } : null;
  },

  think: G => ({ a: 'drop', c: chooseColumn(G.moves, G.level) }),

  view: G => G,

  remote(G, seat) {
    if (!G.players[seat]) return { status: statusOf(G), buttons: [] };
    const mine = turnOf(G) === seat && !G.players[seat].cpu;
    const grid = gridFrom(G.moves);
    return {
      status: statusOf(G),
      buttons: [],
      me: { name: G.players[seat].name, color: SIDES[seat].c, sub: SIDES[seat].label },
      turn: mine,
      prompt: mine ? 'Your turn! Pick a column' : '',
      board: { kind: 'columns', color: SIDES[seat].c, rows: ROWS, heights: grid.map(column => column.length), fill: grid.map(column => column.map(side => SIDES[side].c)), live: mine, act: { a: 'drop' } }
    };
  },

  undo(G) {
    if (!G.moves.length) return;
    if (G.result && G.result.winner !== null) {
      const { name } = G.players[G.result.winner];
      G.tally[name] = Math.max((G.tally[name] || 1) - 1, 0);
    }
    G.result = null;
    G.moves.pop();
    const againstCpu = G.players[0].cpu !== G.players[1].cpu;
    while (againstCpu && G.moves.length && G.players[turnOf(G)].cpu) G.moves.pop();
  }
};

function win(G, seat, line, tools) {
  const { id, name } = G.players[seat];
  G.result = { winner: seat, line };
  G.tally[name] = (G.tally[name] || 0) + 1;
  tools.step({ big: 'FOUR IN A ROW!', text: `${name} wins Connect 4`, color: SIDES[seat].c, ids: [id], win: true });
}

function draw(G, tools) {
  G.result = { winner: null, line: [] };
  tools.step({ big: 'DRAW!', text: 'The board is full', color: 'var(--p-purple)', ids: [] });
}

export function statusOf(G) {
  if (G.result && G.result.winner !== null) return `${G.players[G.result.winner].name} wins!`;
  if (G.result) return 'The board is full. It\u2019s a draw.';
  const player = G.players[turnOf(G)];
  if (player.cpu) return `${/cpu/i.test(player.name) ? player.name : player.name + ' (CPU)'} is thinking.`;
  return `${player.name} to play (${SIDES[turnOf(G)].label}).`;
}
