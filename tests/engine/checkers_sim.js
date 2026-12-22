const COLORS = ['red', 'green', 'yellow', 'blue', 'purple', 'orange'];
const META = {
  red:    { label: 'Red',    c: '#e03a3e', d: '#a51f25', on: '#ffffff' },
  green:  { label: 'Green',  c: '#1e9e57', d: '#0f6b39', on: '#ffffff' },
  yellow: { label: 'Yellow', c: '#f5b800', d: '#b07f00', on: '#2b1d00' },
  blue:   { label: 'Blue',   c: '#2563e0', d: '#163f9c', on: '#ffffff' },
  purple: { label: 'Purple', c: '#8b45c7', d: '#5a2486', on: '#ffffff' },
  orange: { label: 'Orange', c: '#f0781e', d: '#a84a08', on: '#ffffff' }
};
const SEATS = { 2: [0, 3], 3: [0, 2, 4], 4: [1, 2, 4, 5], 6: [0, 1, 2, 3, 4, 5] };
const TIPS = [[4, 4, -8], [8, -4, -4], [4, -8, 4], [-4, -4, 8], [-8, 4, 4], [-4, 8, -4]];
const DIRS = [[1, -1, 0], [1, 0, -1], [0, 1, -1], [-1, 1, 0], [-1, 0, 1], [0, -1, 1]];
const STORE_KEY = 'checkers-v1';


const esc = s => String(s).replace(/[&<>"']/g, ch => '&#' + ch.charCodeAt(0) + ';');
const ordinal = n => n + (['th', 'st', 'nd', 'rd'][n] || 'th');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

/* ---------- board geometry ---------- */

function pointOf(x, y, z) {
  if (z <= -5) return 0;
  if (x >= 5) return 1;
  if (y <= -5) return 2;
  if (z >= 5) return 3;
  if (x <= -5) return 4;
  if (y >= 5) return 5;
  return -1;
}

const CELLS = [];
const INDEX = {};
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
const NEIGHBORS = CELLS.map(c => DIRS.map(([dx, , dz]) => {
  const key = (c.x + dx) + ',' + (c.z + dz);
  return key in INDEX ? INDEX[key] : -1;
}));
const POINT_CELLS = [0, 1, 2, 3, 4, 5].map(p => CELLS.map((c, i) => i).filter(i => CELLS[i].point === p));

const distance = (i, tip) => (Math.abs(CELLS[i].x - tip[0]) + Math.abs(CELLS[i].y - tip[1]) + Math.abs(CELLS[i].z - tip[2])) / 2;

/* ---------- rules ---------- */

function destinations(board, from) {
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

function allMoves(board, p) {
  const moves = [];
  board.forEach((owner, from) => {
    if (owner !== p) return;
    for (const [to, path] of destinations(board, from)) moves.push({ from, to, path });
  });
  return moves;
}

function hasWon(G, p) {
  const goal = POINT_CELLS[G.players[p].goal];
  let mine = 0;
  for (const i of goal) {
    const owner = G.board[i];
    if (owner === -1) return false;
    if (owner === p) mine++;
    else if (G.players[owner].start !== G.players[p].goal) return false;
  }
  return mine > 0;
}

function homeCount(G, p) {
  return POINT_CELLS[G.players[p].goal].filter(i => G.board[i] === p).length;
}

function remaining(G, p) {
  const tip = TIPS[G.players[p].goal];
  return G.board.reduce((sum, owner, i) => sum + (owner === p ? distance(i, tip) : 0), 0);
}

/* ---------- computer player ---------- */

function spread(board, p, tip) {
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

function bestMove(G, p) {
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


console.log('holes', CELLS.length, 'per point', POINT_CELLS.map(p => p.length).join(','));
const sixNeighbours = NEIGHBORS.filter(n => n.every(x => x >= 0)).length;
console.log('holes with six neighbours', sixNeighbours);
function play(n) {
  const seats = SEATS[n];
  const G = { players: seats.map((s, i) => ({ name: 'P' + i, start: s, goal: (s + 3) % 6 })), board: Array(CELLS.length).fill(-1), turn: 0, lastMove: {} };
  G.players.forEach((p, i) => POINT_CELLS[p.start].forEach(c => { G.board[c] = i; }));
  for (let move = 0; move < 3000; move++) {
    const m = bestMove(G, G.turn);
    if (!m) { G.turn = (G.turn + 1) % n; continue; }
    if (!destinations(G.board, m.from).has(m.to)) return 'illegal move';
    G.board[m.from] = -1;
    G.board[m.to] = G.turn;
    G.lastMove[G.turn] = { from: m.from, to: m.to };
    if (hasWon(G, G.turn)) return `P${G.turn} won after ${move + 1} moves`;
    G.turn = (G.turn + 1) % n;
  }
  return 'no winner after 3000 moves, home: ' + G.players.map((p, i) => homeCount(G, i)).join(',');
}
for (const n of [2, 3, 4, 6]) {
  const t = Date.now();
  console.log(n + ' players:', play(n), `(${Date.now() - t} ms)`);
}
