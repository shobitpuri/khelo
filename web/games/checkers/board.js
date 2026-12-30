export const SEATS = { 2: [0, 3], 3: [0, 2, 4], 4: [1, 2, 4, 5], 6: [0, 1, 2, 3, 4, 5] };
export const TIPS = [[4, 4, -8], [8, -4, -4], [4, -8, 4], [-4, -4, 8], [-8, 4, 4], [-4, 8, -4]];
export const DIRS = [[1, -1, 0], [1, 0, -1], [0, 1, -1], [-1, 1, 0], [-1, 0, 1], [0, -1, 1]];

/* ---------- board geometry ---------- */

export function pointOf(x, y, z) {
  if (z <= -5) return 0;
  if (x >= 5) return 1;
  if (y <= -5) return 2;
  if (z >= 5) return 3;
  if (x <= -5) return 4;
  if (y >= 5) return 5;
  return -1;
}

export const CELLS = [];
export const INDEX = {};
for (let z = -8; z <= 8; z++) {
  for (let x = -8; x <= 8; x++) {
    const y = -x - z;
    if (y < -8 || y > 8) continue;
    const upward = x >= -4 && y >= -4 && z >= -4;
    const downward = x <= 4 && y <= 4 && z <= 4;
    if (!upward && !downward) continue;
    INDEX[x + ',' + z] = CELLS.length;
    CELLS.push({ x, y, z, px: Math.sqrt(3) * (x + z / 2), py: 1.5 * z, point: pointOf(x, y, z) });
  }
}
export const NEIGHBORS = CELLS.map(c => DIRS.map(([dx, , dz]) => {
  const key = (c.x + dx) + ',' + (c.z + dz);
  return key in INDEX ? INDEX[key] : -1;
}));
export const POINT_CELLS = [0, 1, 2, 3, 4, 5].map(p => CELLS.map((c, i) => i).filter(i => CELLS[i].point === p));

export const distance = (i, tip) => (Math.abs(CELLS[i].x - tip[0]) + Math.abs(CELLS[i].y - tip[1]) + Math.abs(CELLS[i].z - tip[2])) / 2;

/* ---------- rules ---------- */

export function destinations(board, from) {
  const result = new Map();
  for (const n of NEIGHBORS[from]) {
    if (n >= 0 && board[n] === -1) result.set(n, [from, n]);
  }
  const parent = new Map([[from, -1]]);
  const queue = [from];
  while (queue.length) {
    const cur = queue.shift();
    for (let d = 0; d < 6; d++) {
      const over = NEIGHBORS[cur][d];
      if (over < 0 || over === from || board[over] === -1) continue;
      const land = NEIGHBORS[over][d];
      if (land < 0 || land === from || board[land] !== -1 || parent.has(land)) continue;
      parent.set(land, cur);
      queue.push(land);
      const path = [land];
      let step = cur;
      while (step !== -1) {
        path.unshift(step);
        step = parent.get(step);
      }
      if (!result.has(land)) result.set(land, path);
    }
  }
  return result;
}

export function allMoves(board, p) {
  const moves = [];
  board.forEach((owner, from) => {
    if (owner !== p) return;
    for (const [to, path] of destinations(board, from)) moves.push({ from, to, path });
  });
  return moves;
}

/* After the first place a full corner is enough, whoever is in it: nobody waits for a marble that is shut in. */
export function hasWon(G, p) {
  const goal = POINT_CELLS[G.players[p].goal];
  const anybody = !!G.ranks && G.ranks.length > 0;
  let mine = 0;
  for (const i of goal) {
    const owner = G.board[i];
    if (owner === -1) return false;
    if (owner === p) mine++;
    else if (!anybody && G.players[owner].start !== G.players[p].goal) return false;
  }
  return mine > 0;
}

export function homeCount(G, p) {
  return POINT_CELLS[G.players[p].goal].filter(i => G.board[i] === p).length;
}

export function remaining(G, p) {
  const tip = TIPS[G.players[p].goal];
  return G.board.reduce((sum, owner, i) => sum + (owner === p ? distance(i, tip) : 0), 0);
}

/* Marbles of `fixed` players never move again. Can this one still leave where it is, whatever the others do? */
function canLeave(G, from, fixed) {
  const stuck = i => fixed.includes(G.board[i]);
  const seen = new Set([from]);
  const queue = [from];
  while (queue.length) {
    const at = queue.shift();
    for (let d = 0; d < 6; d++) {
      const next = NEIGHBORS[at][d];
      if (next < 0) continue;
      const beyond = NEIGHBORS[next][d];
      for (const to of [next, beyond]) {
        if (to < 0 || seen.has(to) || stuck(to)) continue;
        if (CELLS[to].point < 0) return true;
        seen.add(to);
        queue.push(to);
      }
    }
  }
  return false;
}

/* False when a marble is shut in, in any corner but its own goal, behind players who are done. */
export function canFinish(G, p, fixed) {
  const { goal } = G.players[p];
  return G.board.every((owner, i) => owner !== p || CELLS[i].point < 0 || CELLS[i].point === goal || canLeave(G, i, fixed));
}
