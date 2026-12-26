import { finish, winsText } from '../shared/ending.js';
import { colourOf } from '../shared/people.js';
import { KEEP, bestEndless, bestSquares, cellsOf, isFull, openSquares, placeEndless, winningLine } from './rules.js';

/* Tic Tac Toe without a screen. */

export const MARKS = ['X', 'O'];
const ROUND_STAYS_MS = 1800;
const ACCURACY = [0, 0.3, 0.75, 1];

export const target = G => (G.rules && G.rules.target) || 3;
export const isEndless = G => !!(G.rules && G.rules.endless);

/* The mark that the next one rubs out. */
export function fadingSquare(G) {
  const marks = G.marks[G.turn];
  return isEndless(G) && marks.length === KEEP ? marks[0] : -1;
}

/* ---------- rules ---------- */

function clearBoard(G) {
  G.cells = Array(9).fill(-1);
  G.marks = [[], []];
  G.line = null;
  G.phase = 'play';
}

function play(G, pi, square, tools) {
  if (G.phase !== 'play' || pi !== G.turn || G.cells[square] !== -1) return false;
  if (isEndless(G)) {
    G.marks = placeEndless(G.marks, pi, square);
    G.cells = cellsOf(G.marks);
  } else {
    G.cells[square] = pi;
  }
  tools.step({ sound: 'pencil' });
  const line = winningLine(G.cells);
  if (line) {
    winRound(G, pi, line, tools);
    return true;
  }
  if (isFull(G.cells)) {
    G.draws += 1;
    G.phase = 'break';
    G.msg = `Round ${G.round} is a draw.`;
    return true;
  }
  G.turn = 1 - pi;
  G.msg = `${G.players[G.turn].name}'s turn: ${MARKS[G.turn]}.`;
  return true;
}

function winRound(G, pi, line, tools) {
  const { id, name } = G.players[pi];
  G.line = line;
  G.wins[pi] += 1;
  G.phase = 'break';
  tools.step({ big: `${MARKS[pi]} WINS`, mood: 'good', text: `${name} wins round ${G.round}`, color: colourOf(G, pi), ids: [id] });
  if (G.wins[pi] < target(G)) {
    G.msg = `${name} wins round ${G.round}!`;
    return;
  }
  G.msg = `${name} wins the match ${G.wins[pi]} to ${G.wins[1 - pi]}!`;
  finish(G, [pi, 1 - pi], winsText(name), seat => `${G.wins[seat]} round wins`);
}

function nextRound(G, tools) {
  G.round += 1;
  G.starter = 1 - G.starter;
  G.turn = G.starter;
  clearBoard(G);
  G.msg = `Round ${G.round}: ${G.players[G.turn].name} starts as ${MARKS[G.turn]}.`;
  tools.step({ sound: 'card' });
}

/* ---------- CPU player ---------- */

const pick = list => list[Math.floor(Math.random() * list.length)];

function think(G, pi) {
  if (Math.random() >= ACCURACY[G.level]) return { a: 'play', i: pick(openSquares(G.cells)) };
  return { a: 'play', i: pick(isEndless(G) ? bestEndless(G.marks, pi) : bestSquares(G.cells, pi)) };
}

/* ---------- what a player sees ---------- */

function boardFor(G, live) {
  const fading = fadingSquare(G);
  return {
    kind: 'grid',
    cols: 3,
    live,
    onTable: true,
    cells: G.cells.map((owner, i) => ({
      label: owner >= 0 ? MARKS[owner] : '',
      faded: i === fading,
      color: owner >= 0 ? colourOf(G, owner) : '',
      act: { a: 'play', i },
      win: !!(G.line && G.line.includes(i))
    }))
  };
}

/* ---------- the engine ---------- */

export const engine = {
  passAround: true,
  options: [{ key: 'target', label: 'Play to', sub: 'Round wins needed', choices: [['1 win', 1], ['3 wins', 3], ['5 wins', 5]], value: 3 }, { key: 'endless', label: 'Infinite', sub: 'Only your last three marks stay', choices: [['Off', 0], ['On', 1]], value: 0 }],
  turnOf: G => (G.over ? -1 : G.turn),

  setup({ players, level = 2, rules = {} }, tools) {
    const G = { players, level, rules, turn: 0, over: false, wins: [0, 0], draws: 0, round: 1, starter: 0, msg: `${players[0].name} goes first as X.` };
    clearBoard(G);
    tools.step({ sound: 'card' });
    return G;
  },

  act: (G, seat, { a, i }, tools) => !G.over && a === 'play' && play(G, seat, i, tools),

  next(G) {
    if (G.over) return null;
    if (G.phase === 'break') return { kind: 'round', wait: ROUND_STAYS_MS };
    return G.players[G.turn].cpu ? { kind: 'cpu', seat: G.turn, wait: 550, vary: 500 } : null;
  },

  advance: (G, due, tools) => nextRound(G, tools),
  think,
  view: G => G,

  remote(G, seat, busy) {
    if (!G.players[seat]) return { status: G.msg, board: boardFor(G, false), buttons: [] };
    const live = !G.over && !busy && G.phase === 'play' && G.turn === seat;
    return {
      me: { name: G.players[seat].name, color: colourOf(G, seat), sub: `You are ${MARKS[seat]} · ${G.wins[seat]} round wins` },
      turn: live,
      status: G.msg,
      prompt: live ? 'Tap a square' : '',
      board: boardFor(G, live),
      buttons: []
    };
  }
};
