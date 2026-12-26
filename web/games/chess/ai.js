import { boardMoves, kingInCheck, legalMoves, makeMove, positionKey } from './engine.js';
/* ---------- computer opponent ---------- */

export const PIECE_VALUE = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
export const PST = {
  p: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5,
      0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
  n: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30,
      -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
  b: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10,
      -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
  r: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5,
      -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
  q: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5,
      0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
  k: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30,
      -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20]
};
export const KING_ENDGAME = [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30,
  -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50];
export const POCKET_BONUS = 25;
export const MATE = 100000;
export const TIMEOUT = { timeout: true };
export let deadline = Infinity;
export let nodes = 0;

function pocketScore(pockets) {
  let score = 0;
  for (const p in pockets) {
    const value = pockets[p] * (PIECE_VALUE[p.toLowerCase()] + POCKET_BONUS);
    score += p === p.toUpperCase() ? value : -value;
  }
  return score;
}

export function evaluate(position) {
  let officers = 0;
  for (const p of position.board) {
    if (p && 'nbrqNBRQ'.includes(p)) officers += PIECE_VALUE[p.toLowerCase()];
  }
  const endgame = !position.pockets && officers <= 1300;
  let score = pocketScore(position.pockets);
  position.board.forEach((p, sq) => {
    if (!p) return;
    const kind = p.toLowerCase();
    const white = p !== kind;
    const index = white ? sq : (7 - (sq >> 3)) * 8 + (sq & 7);
    const table = kind === 'k' && endgame ? KING_ENDGAME : PST[kind];
    const value = PIECE_VALUE[kind] + table[index];
    score += white ? value : -value;
  });
  return position.turn === 'w' ? score : -score;
}

export function orderMoves(moves) {
  const weight = m => (m.capture ? 1000 + 10 * PIECE_VALUE[m.capture.toLowerCase()] - PIECE_VALUE[m.piece.toLowerCase()] / 10 : 0) + (m.promo ? 800 : 0);
  return moves.map(m => ({ m, w: weight(m) })).sort((a, b) => b.w - a.w).map(x => x.m);
}

export function checkClock() {
  nodes += 1;
  if (nodes % 512 === 0 && performance.now() > deadline) throw TIMEOUT;
}

export function quiesce(position, alpha, beta, depth) {
  checkClock();
  const stand = evaluate(position);
  if (stand >= beta) return beta;
  if (stand > alpha) alpha = stand;
  if (depth === 0) return alpha;
  const captures = orderMoves(boardMoves(position).filter(m => m.capture || m.promo));
  for (const m of captures) {
    const score = -quiesce(makeMove(position, m), -beta, -alpha, depth - 1);
    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }
  return alpha;
}

export function negamax(position, depth, alpha, beta, ply) {
  checkClock();
  const moves = legalMoves(position);
  if (!moves.length) return kingInCheck(position, position.turn) ? -MATE + ply : 0;
  if (position.half >= 100) return 0;
  if (depth === 0) return quiesce(position, alpha, beta, 4);
  for (const m of orderMoves(moves)) {
    const score = -negamax(makeMove(position, m), depth - 1, -beta, -alpha, ply + 1);
    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }
  return alpha;
}

export const sameMove = (a, b) => a && b && a.from === b.from && a.to === b.to && (a.promo || null) === (b.promo || null);

export function searchRoot(position, depth, first, seen) {
  const moves = orderMoves(legalMoves(position));
  const ordered = first ? [moves.find(m => sameMove(m, first)), ...moves.filter(m => !sameMove(m, first))] : moves;
  let best = ordered[0];
  let bestScore = -Infinity;
  let alpha = -Infinity;
  for (const m of ordered) {
    const next = makeMove(position, m);
    let score = -negamax(next, depth - 1, -Infinity, -alpha, 1);
    if (seen.includes(positionKey(next)) && score > -50) score -= 40;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
    if (score > alpha) alpha = score;
  }
  return { move: best, score: bestScore };
}

export function chooseMove(position, level, seen) {
  const moves = legalMoves(position);
  if (!moves.length) return null;
  nodes = 0;
  if (level === 1) {
    deadline = performance.now() + 600;
    let best = moves[0];
    let bestScore = -Infinity;
    for (const m of moves) {
      let score;
      try {
        score = -quiesce(makeMove(position, m), -Infinity, Infinity, 2);
      } catch (e) {
        if (e !== TIMEOUT) throw e;
        score = 0;
      }
      score += Math.random() * 140;
      if (score > bestScore) {
        bestScore = score;
        best = m;
      }
    }
    return best;
  }
  const maxDepth = level === 2 ? 2 : 4;
  deadline = performance.now() + (level === 2 ? 900 : 1800);
  let best = null;
  for (let depth = 1; depth <= maxDepth; depth++) {
    try {
      const result = searchRoot(position, depth, best, seen);
      best = result.move;
      if (Math.abs(result.score) > MATE - 100) break;
    } catch (e) {
      if (e !== TIMEOUT) throw e;
      break;
    }
  }
  return best || orderMoves(moves)[0];
}

export function scoreFor(position, depth) {
  deadline = performance.now() + 700;
  nodes = 0;
  try {
    return negamax(position, depth, -Infinity, Infinity, 0);
  } catch (e) {
    if (e !== TIMEOUT) throw e;
    return evaluate(position);
  }
}
