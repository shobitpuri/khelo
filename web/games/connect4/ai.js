import { COLS, ORDER, ROWS, WINDOWS, at, gridFrom, lineAt } from './rules.js';
/* ---------- computer player ---------- */

export let deadline = Infinity;
export let nodes = 0;
export const TIMEOUT = { timeout: true };

export function evaluate(grid, me) {
  let score = 0;
  for (let r = 0; r < grid[3].length; r++) score += grid[3][r] === me ? 3 : -3;
  for (const cells of WINDOWS) {
    let mine = 0;
    let theirs = 0;
    for (const [c, r] of cells) {
      const v = at(grid, c, r);
      if (v === me) mine++;
      else if (v !== -1) theirs++;
    }
    if (mine && theirs) continue;
    if (mine === 3) score += 5;
    else if (mine === 2) score += 2;
    else if (theirs === 3) score -= 5;
    else if (theirs === 2) score -= 2;
  }
  return score;
}

export function negamax(grid, depth, alpha, beta, player, played) {
  nodes++;
  if (nodes % 2048 === 0 && performance.now() > deadline) throw TIMEOUT;
  if (played === ROWS * COLS) return 0;
  if (depth === 0) return evaluate(grid, player);
  let best = -Infinity;
  for (const c of ORDER) {
    if (grid[c].length >= ROWS) continue;
    grid[c].push(player);
    let score;
    if (lineAt(grid, c, grid[c].length - 1)) score = 100000 + depth;
    else score = -negamax(grid, depth - 1, -beta, -alpha, 1 - player, played + 1);
    grid[c].pop();
    if (score > best) best = score;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

export function rootScores(grid, depth, player, played) {
  const scores = {};
  for (const c of ORDER) {
    if (grid[c].length >= ROWS) continue;
    grid[c].push(player);
    scores[c] = lineAt(grid, c, grid[c].length - 1) ? 100000 + depth : -negamax(grid, depth - 1, -Infinity, Infinity, 1 - player, played + 1);
    grid[c].pop();
  }
  return scores;
}

export function pickBest(scores) {
  const cols = Object.keys(scores).map(Number);
  const top = Math.max(...cols.map(c => scores[c]));
  const best = cols.filter(c => scores[c] === top);
  return best[Math.floor(Math.random() * best.length)];
}

export function chooseColumn(moves, level) {
  const grid = gridFrom(moves);
  const player = moves.length % 2;
  const open = ORDER.filter(c => grid[c].length < ROWS);
  nodes = 0;
  deadline = Infinity;
  if (level === 1) {
    if (Math.random() < 0.35) return open[Math.floor(Math.random() * open.length)];
    return pickBest(rootScores(grid, 2, player, moves.length));
  }
  if (level === 2) return pickBest(rootScores(grid, 5, player, moves.length));
  deadline = performance.now() + 1200;
  let best = pickBest(rootScores(grid, 4, player, moves.length));
  for (let depth = 5; depth <= 10; depth++) {
    try {
      const scores = rootScores(grid, depth, player, moves.length);
      best = pickBest(scores);
      if (Math.max(...Object.values(scores)) > 90000) break;
    } catch (e) {
      if (e !== TIMEOUT) throw e;
      break;
    }
  }
  return best;
}
