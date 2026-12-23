import { TIPS, allMoves, distance } from './board.js';
/* ---------- computer player ---------- */

export function spread(board, p, tip) {
  let total = 0;
  let worst = 0;
  board.forEach((owner, i) => {
    if (owner !== p) return;
    const d = distance(i, tip);
    total += d;
    if (d > worst) worst = d;
  });
  return total + worst * 1.5;
}

export function bestMove(G, p) {
  const tip = TIPS[G.players[p].goal];
  const before = spread(G.board, p, tip);
  const moves = allMoves(G.board, p);
  const last = G.lastMove && G.lastMove[p];
  let best = null;
  let bestScore = -Infinity;
  for (const m of moves) {
    const board = G.board.slice();
    board[m.from] = -1;
    board[m.to] = p;
    let score = before - spread(board, p, tip);
    let follow = 0;
    const after = spread(board, p, tip);
    for (const next of allMoves(board, p)) {
      board[next.from] = -1;
      board[next.to] = p;
      follow = Math.max(follow, after - spread(board, p, tip));
      board[next.to] = -1;
      board[next.from] = p;
    }
    score += follow * 0.5;
    if (last && m.from === last.to && m.to === last.from) score -= 2;
    score += Math.random() * 0.05;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return best;
}
