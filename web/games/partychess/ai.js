import { EMPTY, GRID, KING, KNIGHT, BISHOP, PAWN, QUEEN, aliveCount, colOf, hasLegalMove, inCheck, kindOf, legalMoves, ownerOf, pieceOf, play, pseudoMoves, rankOf, rowOf } from './engine.js';

const VALUE = [0, 100, 300, 330, 500, 900, 0];
const PAWN_ADVANCE = [0, 0, 5, 15, 35, 80, 180, 0];
const RIVAL_WEIGHT = [0, 0, 1, 0.6, 0.45];
const LOST = -50000;
const MATE_BONUS = 1500;
const KING_THREAT = 300;
const QUIET_DEPTH = 3;
const LEVELS = {
  1: { depths: [1], noise: 90, budget: 300 },
  2: { depths: [1, 2], noise: 12, budget: 600 },
  3: { depths: [1, 2, 4], noise: 4, budget: 1200 }
};
const TIMEOUT = { timeout: true };

let deadline = Infinity;
let nodes = 0;

function checkClock() {
  nodes += 1;
  if (nodes % 128 === 0 && performance.now() > deadline) throw TIMEOUT;
}

/* ---------- judging a position ---------- */

const MIDDLE = (GRID - 1) / 2;
const fromCentre = cell => Math.max(Math.abs(rowOf(cell) - MIDDLE), Math.abs(colOf(cell) - MIDDLE));

function placement(kind, cell, side, crowded) {
  if (kind === PAWN) return PAWN_ADVANCE[rankOf(side, cell)] || 0;
  if (kind === KNIGHT || kind === BISHOP) return 24 - 6 * fromCentre(cell);
  if (kind === KING && crowded) return 8 * fromCentre(cell);
  return 0;
}

function cornerBonus(mine, theirs) {
  const gap = Math.max(Math.abs(rowOf(mine) - rowOf(theirs)), Math.abs(colOf(mine) - colOf(theirs)));
  return 12 * fromCentre(theirs) + 6 * (GRID - gap);
}

export function evaluate(pos, me) {
  const { board, sides, alive } = pos;
  const rivals = aliveCount(pos);
  const weight = RIVAL_WEIGHT[rivals];
  let score = 0;
  let mine = 0;
  let theirs = 0;
  for (let cell = 0; cell < board.length; cell++) {
    const piece = board[cell];
    if (piece <= 0) continue;
    const owner = ownerOf(piece);
    if (!alive[owner]) continue;
    const kind = kindOf(piece);
    if (kind === KING && owner === me) mine = cell;
    if (kind === KING && owner !== me) theirs = cell;
    const value = VALUE[kind] + placement(kind, cell, sides[owner], rivals > 2);
    score += owner === me ? value : -value * weight;
  }
  if (rivals === 2 && score > 400) score += cornerBonus(mine, theirs);
  return score;
}

/* ---------- search ---------- */

// Rivals share one best reply per round.
function repliesOf(pos, me) {
  const moves = [];
  for (let player = 0; player < pos.sides.length; player++) {
    if (player !== me && pos.alive[player]) moves.push(...pseudoMoves(pos, player));
  }
  return moves;
}

function gain(pos, move) {
  if (!move.capture) return move.promo ? 800 : 0;
  if (kindOf(move.capture) === KING && pos.alive[ownerOf(move.capture)]) return 100000;
  const worth = pos.alive[ownerOf(move.capture)] ? VALUE[kindOf(move.capture)] : 0;
  return 1000 + 10 * worth - VALUE[kindOf(pos.board[move.from])] / 10;
}

function ordered(pos, moves) {
  return moves.map(move => ({ move, weight: gain(pos, move) })).sort((a, b) => b.weight - a.weight).map(x => x.move);
}

function tryOn(board, move) {
  const saved = [board[move.from], board[move.to], move.passing ? board[move.passing] : EMPTY];
  board[move.from] = EMPTY;
  if (move.passing) board[move.passing] = EMPTY;
  board[move.to] = move.promo ? pieceOf(ownerOf(saved[0]), QUEEN) : saved[0];
  return saved;
}

function undoOn(board, move, saved) {
  board[move.to] = saved[1];
  if (move.passing) board[move.passing] = saved[2];
  board[move.from] = saved[0];
}

function kingTaken(pos, me, move, ply) {
  const owner = ownerOf(move.capture);
  if (kindOf(move.capture) !== KING || !pos.alive[owner]) return null;
  if (owner === me) return LOST + ply;
  if (ownerOf(pos.board[move.from]) !== me) return evaluate(pos, me);
  return aliveCount(pos) === 2 ? -LOST - ply : evaluate(pos, me) + KING_THREAT;
}

function search(pos, me, depth, alpha, beta, mine, ply) {
  checkClock();
  const quiet = depth <= 0;
  let best = mine ? -Infinity : Infinity;
  if (quiet) {
    best = evaluate(pos, me);
    if (depth <= -QUIET_DEPTH) return best;
    if (mine ? best >= beta : best <= alpha) return best;
    if (mine) alpha = Math.max(alpha, best);
    else beta = Math.min(beta, best);
  }
  const all = mine ? pseudoMoves(pos, me) : repliesOf(pos, me);
  const moves = ordered(pos, quiet ? all.filter(m => m.capture > 0 && pos.alive[ownerOf(m.capture)]) : all);
  if (!moves.length) return evaluate(pos, me);
  for (const move of moves) {
    let score = kingTaken(pos, me, move, ply);
    if (score === null) {
      const saved = tryOn(pos.board, move);
      try {
        score = search(pos, me, depth - 1, alpha, beta, !mine, ply + 1);
      } finally {
        undoOn(pos.board, move, saved);
      }
    }
    if (mine) {
      best = Math.max(best, score);
      alpha = Math.max(alpha, best);
    } else {
      best = Math.min(best, score);
      beta = Math.min(beta, best);
    }
    if (alpha >= beta) break;
  }
  return best;
}

/* ---------- choosing ---------- */

function matesSet(before, after, me) {
  const alreadyOut = after.out.length - before.out.length;
  const trapped = after.alive.filter((alive, p) => alive && p !== me && inCheck(after, p) && !hasLegalMove(after, p)).length;
  return alreadyOut + trapped;
}

function scoreAt(option, me, depth, alpha) {
  const { next, bonus } = option;
  if (next.result) return next.result.winner === me ? -LOST : 0;
  const position = { ...next, board: next.board.slice() };
  if (depth === 1) return evaluate(position, me) + bonus;
  return search(position, me, depth - 1, alpha - bonus, Infinity, false, 1) + bonus;
}

export function chooseMove(pos, level) {
  const me = pos.turn;
  const { depths, noise, budget } = LEVELS[level] || LEVELS[2];
  const moves = ordered(pos, legalMoves(pos));
  let options = moves.map(move => {
    const next = play(pos, move);
    return { move, next, bonus: MATE_BONUS * matesSet(pos, next, me) + Math.random() * noise, score: 0 };
  });
  nodes = 0;
  deadline = performance.now() + budget;
  try {
    for (const depth of depths) {
      let alpha = -Infinity;
      const scored = [];
      for (const option of options) {
        const score = scoreAt(option, me, depth, alpha);
        alpha = Math.max(alpha, score);
        scored.push({ ...option, score });
      }
      options = scored.sort((a, b) => b.score - a.score);
    }
  } catch (e) {
    if (e !== TIMEOUT) throw e;
  }
  return options.length ? options[0].move : null;
}
