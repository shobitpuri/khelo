import { chooseMove, scoreFor } from './ai.js';
import { CLASSIC_ROW, cannotMate, insufficientMaterial, kingInCheck, legalMoves, makeMove, opponent, positionKey, shuffledRow, startPosition, toSan } from './rules.js';

/* Chess without a screen: turns, the clock, draws and how a game ends. */

export const ARRIVE_MS = 240;
const THINK_MS = 450;
const ANSWER_MS = 700;
const LOST_CAUSE = 150;
const MINUTE = 60;
const FIFTY = 100;
const SIDES = ['w', 'b'];
export const NAMES = { w: 'White', b: 'Black' };

export const REASONS = {
  stalemate: 'Stalemate: no legal move, but not in check.',
  fifty: '50 moves each without a capture or pawn move.',
  repetition: 'The same position came up three times.',
  material: 'Neither side has enough pieces left to checkmate.',
  agreed: 'Both players agreed to a draw.',
  timeDraw: 'Time ran out, but the other side cannot checkmate.'
};

const seatOf = side => SIDES.indexOf(side);
export const nameOf = (G, side) => G.players[seatOf(side)].name;
const idOf = (G, side) => G.players[seatOf(side)].id;
const isCpu = (G, side) => !!G.players[seatOf(side)].cpu;
const asCpu = name => (/cpu/i.test(name) ? name : name + ' (CPU)');
const turnOf = G => (G.result ? -1 : seatOf(G.pos.turn));

/* ---------- words ---------- */

export function resultText(G) {
  const { winner, reason } = G.result;
  if (!winner) return { title: 'Draw', text: REASONS[reason] };
  const title = `${nameOf(G, winner)} wins!`;
  const loser = nameOf(G, opponent(winner));
  if (reason === 'resign') return { title, text: `${loser} resigned.` };
  if (reason === 'time') return { title, text: `${loser} ran out of time.` };
  return { title, text: `Checkmate. ${nameOf(G, winner)} wins with ${NAMES[winner]}.` };
}

export function statusOf(G) {
  if (G.result) return Object.values(resultText(G)).join(' ');
  const side = G.pos.turn;
  const name = nameOf(G, side);
  if (kingInCheck(G.pos, side)) return `Check! ${name} (${NAMES[side]}) must get out of check.`;
  return isCpu(G, side) ? `${asCpu(name)} is thinking.` : `${name} to move (${NAMES[side]}).`;
}

/* ---------- the clock ---------- */

/* It starts after the first move. */
function startTimer(G, tools) {
  const running = G.clock && G.moves.length && !G.result;
  G.timer = running ? tools.timer(G.clock[G.pos.turn] / 1000) : null;
}

function stopTimer(G, tools) {
  if (!G.timer) return;
  G.clock[G.pos.turn] = Math.max(0, G.timer.until - tools.later(0));
  G.timer = null;
}

/* ---------- moves ---------- */

function place(G, move) {
  G.sans.push(toSan(G.pos, move, legalMoves(G.pos)));
  G.pos = makeMove(G.pos, move);
  G.keys.push(positionKey(G.pos));
  G.moves.push({ from: move.from, to: move.to, promo: move.promo || null });
  G.lastMove = move;
}

function outcome({ pos, keys }) {
  if (!legalMoves(pos).length) return kingInCheck(pos, pos.turn) ? { winner: opponent(pos.turn), reason: 'checkmate' } : { winner: null, reason: 'stalemate' };
  if (pos.half >= FIFTY) return { winner: null, reason: 'fifty' };
  if (keys.filter(key => key === keys[keys.length - 1]).length >= 3) return { winner: null, reason: 'repetition' };
  if (!pos.pockets && insufficientMaterial(pos.board)) return { winner: null, reason: 'material' };
  return null;
}

const samePromo = (move, promo) => !move.promo || move.promo.toLowerCase() === String(promo || '').toLowerCase();

function move(G, { from, to, promo }, tools) {
  const found = legalMoves(G.pos).find(option => option.from === from && option.to === to && samePromo(option, promo));
  if (!found) return false;
  stopTimer(G, tools);
  place(G, found);
  G.offer = '';
  const { pos, sans, moves, keys, lastMove } = G;
  tools.step({ t: 'move', capture: found.capture, ms: ARRIVE_MS, soft: true, set: { pos, sans, moves, keys, lastMove, offer: '', timer: null, clock: G.clock } });
  const result = outcome(G);
  if (result) {
    end(G, result, tools);
    return true;
  }
  tellMove(G, found, tools);
  startTimer(G, tools);
  return true;
}

function tellMove(G, { capture }, tools) {
  const victim = G.pos.turn;
  const name = nameOf(G, opponent(victim));
  const ids = [idOf(G, victim)];
  if (kingInCheck(G.pos, victim)) tools.step({ big: 'CHECK!', text: `${name} puts ${nameOf(G, victim)} in check`, color: 'var(--p-red)', ids });
  else if (capture && capture.toLowerCase() === 'q') tools.step({ big: 'QUEEN TAKEN!', mood: 'bad', text: `${name} captures the queen`, color: 'var(--p-purple)', ids });
}

/* ---------- the end ---------- */

function end(G, result, tools) {
  stopTimer(G, tools);
  G.result = result;
  G.offer = '';
  const { winner, reason } = result;
  if (!winner) {
    tools.step({ big: 'DRAW!', text: REASONS[reason], color: 'var(--p-purple)', ids: [] });
    return;
  }
  const color = winner === 'w' ? 'var(--p-yellow)' : '#2b1d12';
  tools.step({ big: reason === 'checkmate' ? 'CHECKMATE!' : 'WINNER!', text: resultText(G).text, color, ids: [idOf(G, winner)], win: true });
}

export const agree = (G, tools) => end(G, { winner: null, reason: 'agreed' }, tools);
export const resign = (G, side, tools) => end(G, { winner: opponent(side), reason: 'resign' }, tools);

function runOutOfTime(G, tools) {
  const winner = opponent(G.pos.turn);
  const draw = !G.pos.pockets && cannotMate(G.pos.board, winner);
  end(G, draw ? { winner: null, reason: 'timeDraw' } : { winner, reason: 'time' }, tools);
}

/* ---------- offering a draw ---------- */

function offerDraw(G, side, tools) {
  if (!G.moves.length || G.offer) return false;
  G.offer = side;
  if (!isCpu(G, opponent(side))) tools.step({ toast: `${nameOf(G, side)} offers a draw` });
  return true;
}

function answerDraw(G, side, yes, tools) {
  if (G.offer !== opponent(side)) return false;
  G.offer = '';
  if (yes) {
    agree(G, tools);
    return true;
  }
  const name = nameOf(G, side);
  tools.step({ toast: isCpu(G, side) ? `${asCpu(name)} declines the draw` : `${name} declined the draw` });
  return true;
}

/* ---------- CPU players ---------- */

const cpuAsked = G => !!G.offer && isCpu(G, opponent(G.offer));

/* A CPU player takes a draw when it is losing. */
function thinkAboutDraw(G) {
  const score = scoreFor(G.pos, 2) * (G.offer === G.pos.turn ? 1 : -1);
  return { a: 'answer', yes: score > LOST_CAUSE };
}

function think(G) {
  if (cpuAsked(G)) return thinkAboutDraw(G);
  const { from, to, promo } = chooseMove(G.pos, G.level, G.keys);
  return { a: 'move', from, to, promo };
}

/* ---------- the engine ---------- */

export const engine = {
  passAround: true,
  wholeBoard: true,
  turnOf,
  anytime: ({ a }) => a !== 'move',

  options: [
    { key: 'chess960', label: 'Chess 960', sub: 'The back row starts shuffled', value: false },
    { key: 'crazyhouse', label: 'Crazyhouse', sub: 'Drop the pieces you capture', value: false },
    { key: 'clock', label: 'Clock', sub: 'Minutes each', choices: [['Off', 0], ['5 min', 5], ['10 min', 10], ['15 min', 15]], value: 0 }
  ],

  setup({ players, level = 2, rules = {} }, tools) {
    const { chess960 = false, crazyhouse = false, clock = 0 } = rules;
    const row = chess960 ? shuffledRow(tools.random) : CLASSIC_ROW;
    const pos = startPosition({ row, chess960, crazyhouse });
    const time = clock * MINUTE * 1000;
    return { players, level, rules, row, pos, keys: [positionKey(pos)], sans: [], moves: [], lastMove: null, result: null, offer: '', clock: clock ? { w: time, b: time } : null, timer: null };
  },

  act(G, seat, action, tools) {
    const side = SIDES[seat];
    if (G.result) return false;
    if (action.a === 'move') return turnOf(G) === seat && move(G, action, tools);
    if (action.a === 'draw') return offerDraw(G, side, tools);
    if (action.a === 'answer') return answerDraw(G, side, action.yes === true, tools);
    if (action.a !== 'resign') return false;
    resign(G, side, tools);
    return true;
  },

  next(G) {
    if (G.result) return null;
    if (cpuAsked(G)) return { kind: 'cpu', seat: seatOf(opponent(G.offer)), wait: ANSWER_MS };
    if (isCpu(G, G.pos.turn)) return { kind: 'cpu', seat: turnOf(G), wait: THINK_MS };
    return G.timer && { kind: 'time', at: G.timer.until };
  },

  advance: (G, due, tools) => runOutOfTime(G, tools),
  think,
  view: G => G,
  remote: G => ({ status: statusOf(G), buttons: [] }),

  /* Back to the last moment a person could choose. */
  undo(G, tools) {
    if (!G.moves.length) return;
    const againstCpu = isCpu(G, 'w') !== isCpu(G, 'b');
    const played = G.moves.slice(0, -1);
    const sideAfter = count => SIDES[count % 2];
    while (againstCpu && played.length && isCpu(G, sideAfter(played.length))) played.pop();
    const { chess960 = false, crazyhouse = false } = G.rules;
    const pos = startPosition({ row: G.row, chess960, crazyhouse });
    stopTimer(G, tools);
    Object.assign(G, { pos, keys: [positionKey(pos)], sans: [], moves: [], lastMove: null, result: null, offer: '' });
    for (const { from, to, promo } of played) place(G, legalMoves(G.pos).find(option => option.from === from && option.to === to && samePromo(option, promo)));
    startTimer(G, tools);
  }
};
