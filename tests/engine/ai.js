/* ---------- rules engine ---------- */

const FILES = 'abcdefgh';
const VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const START_COUNT = { p: 8, n: 2, b: 2, r: 2, q: 1 };
const KNIGHT = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const KING = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const ORTHO = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];

const colorOf = p => (p ? (p === p.toUpperCase() ? 'w' : 'b') : null);
const opponent = c => (c === 'w' ? 'b' : 'w');
const squareName = sq => FILES[sq & 7] + (8 - (sq >> 3));
const inside = (r, f) => r >= 0 && r < 8 && f >= 0 && f < 8;

function startPosition() {
  const rows = ['rnbqkbnr', 'pppppppp', '', '', '', '', 'PPPPPPPP', 'RNBQKBNR'];
  const board = [];
  rows.forEach(row => {
    for (let f = 0; f < 8; f++) board.push(row[f] || null);
  });
  return { board, turn: 'w', castle: { K: true, Q: true, k: true, q: true }, ep: -1, half: 0, full: 1 };
}

function attacked(board, sq, by) {
  const r = sq >> 3;
  const f = sq & 7;
  const white = by === 'w';
  const pawnRow = white ? r + 1 : r - 1;
  const pawn = white ? 'P' : 'p';
  for (const df of [-1, 1]) {
    if (inside(pawnRow, f + df) && board[pawnRow * 8 + f + df] === pawn) return true;
  }
  const knight = white ? 'N' : 'n';
  for (const [dr, df] of KNIGHT) {
    if (inside(r + dr, f + df) && board[(r + dr) * 8 + f + df] === knight) return true;
  }
  const king = white ? 'K' : 'k';
  for (const [dr, df] of KING) {
    if (inside(r + dr, f + df) && board[(r + dr) * 8 + f + df] === king) return true;
  }
  const lines = [[ORTHO, white ? 'RQ' : 'rq'], [DIAG, white ? 'BQ' : 'bq']];
  for (const [dirs, pieces] of lines) {
    for (const [dr, df] of dirs) {
      let rr = r + dr;
      let ff = f + df;
      while (inside(rr, ff)) {
        const p = board[rr * 8 + ff];
        if (p) {
          if (pieces.includes(p)) return true;
          break;
        }
        rr += dr;
        ff += df;
      }
    }
  }
  return false;
}

function pseudoMoves(pos) {
  const { board, turn } = pos;
  const moves = [];
  const enemy = opponent(turn);
  const add = (from, to, extra) => moves.push({ from, to, piece: board[from], capture: board[to], ...extra });

  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq];
    if (!p || colorOf(p) !== turn) continue;
    const r = sq >> 3;
    const f = sq & 7;
    const kind = p.toLowerCase();

    if (kind === 'p') {
      const dir = turn === 'w' ? -1 : 1;
      const startRow = turn === 'w' ? 6 : 1;
      const lastRow = turn === 'w' ? 0 : 7;
      const pawnTo = (to, extra) => {
        if ((to >> 3) === lastRow) {
          for (const promo of 'qrbn') add(sq, to, { ...extra, promo: turn === 'w' ? promo.toUpperCase() : promo });
        } else {
          add(sq, to, extra);
        }
      };
      const one = (r + dir) * 8 + f;
      if (inside(r + dir, f) && !board[one]) {
        pawnTo(one);
        const two = (r + 2 * dir) * 8 + f;
        if (r === startRow && !board[two]) add(sq, two, { double: true });
      }
      for (const df of [-1, 1]) {
        if (!inside(r + dir, f + df)) continue;
        const to = (r + dir) * 8 + f + df;
        if (board[to] && colorOf(board[to]) === enemy) pawnTo(to);
        else if (to === pos.ep) add(sq, to, { ep: true, capture: turn === 'w' ? 'p' : 'P' });
      }
      continue;
    }

    if (kind === 'n' || kind === 'k') {
      for (const [dr, df] of kind === 'n' ? KNIGHT : KING) {
        if (!inside(r + dr, f + df)) continue;
        const to = (r + dr) * 8 + f + df;
        if (!board[to] || colorOf(board[to]) === enemy) add(sq, to);
      }
      if (kind === 'k') addCastling(pos, sq, add);
      continue;
    }

    const dirs = kind === 'r' ? ORTHO : kind === 'b' ? DIAG : [...ORTHO, ...DIAG];
    for (const [dr, df] of dirs) {
      let rr = r + dr;
      let ff = f + df;
      while (inside(rr, ff)) {
        const to = rr * 8 + ff;
        if (board[to]) {
          if (colorOf(board[to]) === enemy) add(sq, to);
          break;
        }
        add(sq, to);
        rr += dr;
        ff += df;
      }
    }
  }
  return moves;
}

function addCastling(pos, sq, add) {
  const { board, castle, turn } = pos;
  const enemy = opponent(turn);
  const empty = list => list.every(s => !board[s]);
  const safe = list => list.every(s => !attacked(board, s, enemy));
  if (turn === 'w' && sq === 60) {
    if (castle.K && board[63] === 'R' && empty([61, 62]) && safe([60, 61, 62])) add(60, 62, { castle: 'K' });
    if (castle.Q && board[56] === 'R' && empty([57, 58, 59]) && safe([60, 59, 58])) add(60, 58, { castle: 'Q' });
  }
  if (turn === 'b' && sq === 4) {
    if (castle.k && board[7] === 'r' && empty([5, 6]) && safe([4, 5, 6])) add(4, 6, { castle: 'k' });
    if (castle.q && board[0] === 'r' && empty([1, 2, 3]) && safe([4, 3, 2])) add(4, 2, { castle: 'q' });
  }
}

const ROOK_HOPS = { K: [63, 61], Q: [56, 59], k: [7, 5], q: [0, 3] };

function makeMove(pos, m) {
  const board = pos.board.slice();
  const piece = board[m.from];
  board[m.from] = null;
  if (m.ep) board[m.to + (pos.turn === 'w' ? 8 : -8)] = null;
  board[m.to] = m.promo || piece;
  if (m.castle) {
    const [rookFrom, rookTo] = ROOK_HOPS[m.castle];
    board[rookTo] = board[rookFrom];
    board[rookFrom] = null;
  }
  const castle = { ...pos.castle };
  if (piece === 'K') castle.K = castle.Q = false;
  if (piece === 'k') castle.k = castle.q = false;
  for (const [corner, right] of [[63, 'K'], [56, 'Q'], [7, 'k'], [0, 'q']]) {
    if (m.from === corner || m.to === corner) castle[right] = false;
  }
  const resets = piece.toLowerCase() === 'p' || m.capture;
  return {
    board,
    turn: opponent(pos.turn),
    castle,
    ep: m.double ? (m.from + m.to) / 2 : -1,
    half: resets ? 0 : pos.half + 1,
    full: pos.turn === 'b' ? pos.full + 1 : pos.full
  };
}

function kingInCheck(pos, color) {
  const king = pos.board.indexOf(color === 'w' ? 'K' : 'k');
  return attacked(pos.board, king, opponent(color));
}

function legalMoves(pos) {
  return pseudoMoves(pos).filter(m => !kingInCheck(makeMove(pos, m), pos.turn));
}

function toSan(pos, m, legal) {
  let san;
  if (m.castle) {
    san = m.castle.toLowerCase() === 'k' ? 'O-O' : 'O-O-O';
  } else {
    const kind = m.piece.toLowerCase();
    const dest = squareName(m.to);
    if (kind === 'p') {
      san = (m.capture ? FILES[m.from & 7] + 'x' : '') + dest + (m.promo ? '=' + m.promo.toUpperCase() : '');
    } else {
      const rivals = legal.filter(o => o.piece === m.piece && o.to === m.to && o.from !== m.from);
      let hint = '';
      if (rivals.length) {
        const sameFile = rivals.some(o => (o.from & 7) === (m.from & 7));
        const sameRank = rivals.some(o => (o.from >> 3) === (m.from >> 3));
        if (!sameFile) hint = FILES[m.from & 7];
        else if (!sameRank) hint = String(8 - (m.from >> 3));
        else hint = squareName(m.from);
      }
      san = kind.toUpperCase() + hint + (m.capture ? 'x' : '') + dest;
    }
  }
  const next = makeMove(pos, m);
  if (kingInCheck(next, next.turn)) san += legalMoves(next).length ? '+' : '#';
  return san;
}

function positionKey(pos) {
  const c = pos.castle;
  return pos.board.map(p => p || '.').join('') + pos.turn + (c.K ? 'K' : '') + (c.Q ? 'Q' : '') + (c.k ? 'k' : '') + (c.q ? 'q' : '') + pos.ep;
}

function cannotMate(board, color) {
  const pieces = board.filter(p => p && colorOf(p) === color && p.toLowerCase() !== 'k').map(p => p.toLowerCase());
  return pieces.length === 0 || (pieces.length === 1 && (pieces[0] === 'b' || pieces[0] === 'n'));
}

function insufficientMaterial(board) {
  const others = [];
  board.forEach((p, sq) => {
    if (p && p.toLowerCase() !== 'k') others.push({ kind: p.toLowerCase(), shade: ((sq >> 3) + (sq & 7)) % 2 });
  });
  if (others.length === 0) return true;
  if (others.length === 1 && (others[0].kind === 'b' || others[0].kind === 'n')) return true;
  return others.every(o => o.kind === 'b') && others.every(o => o.shade === others[0].shade);
}

/* ---------- computer opponent ---------- */

const PIECE_VALUE = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
const PST = {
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
const KING_ENDGAME = [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30,
  -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50];
const MATE = 100000;
const TIMEOUT = { timeout: true };
let deadline = Infinity;
let nodes = 0;

function evaluate(position) {
  let officers = 0;
  for (const p of position.board) {
    if (p && 'nbrqNBRQ'.includes(p)) officers += PIECE_VALUE[p.toLowerCase()];
  }
  const endgame = officers <= 1300;
  let score = 0;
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

function orderMoves(moves) {
  const weight = m => (m.capture ? 1000 + 10 * PIECE_VALUE[m.capture.toLowerCase()] - PIECE_VALUE[m.piece.toLowerCase()] / 10 : 0) + (m.promo ? 800 : 0);
  return moves.map(m => ({ m, w: weight(m) })).sort((a, b) => b.w - a.w).map(x => x.m);
}

function checkClock() {
  nodes += 1;
  if (nodes % 512 === 0 && performance.now() > deadline) throw TIMEOUT;
}

function quiesce(position, alpha, beta, depth) {
  checkClock();
  const stand = evaluate(position);
  if (stand >= beta) return beta;
  if (stand > alpha) alpha = stand;
  if (depth === 0) return alpha;
  const captures = orderMoves(legalMoves(position).filter(m => m.capture || m.promo));
  for (const m of captures) {
    const score = -quiesce(makeMove(position, m), -beta, -alpha, depth - 1);
    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }
  return alpha;
}

function negamax(position, depth, alpha, beta, ply) {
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

const sameMove = (a, b) => a && b && a.from === b.from && a.to === b.to && (a.promo || null) === (b.promo || null);

function searchRoot(position, depth, first, seen) {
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

function chooseMove(position, level, seen) {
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

function scoreFor(position, depth) {
  deadline = performance.now() + 700;
  nodes = 0;
  try {
    return negamax(position, depth, -Infinity, Infinity, 0);
  } catch (e) {
    if (e !== TIMEOUT) throw e;
    return evaluate(position);
  }
}


function fromFen(fen) {
  const [placement, turn, castling, ep, half, full] = fen.split(' ');
  const board = [];
  for (const ch of placement.replace(/\//g, '')) {
    if (/\d/.test(ch)) for (let i = 0; i < +ch; i++) board.push(null); else board.push(ch);
  }
  const epSq = ep === '-' ? -1 : (8 - +ep[1]) * 8 + 'abcdefgh'.indexOf(ep[0]);
  return { board, turn, castle: { K: castling.includes('K'), Q: castling.includes('Q'), k: castling.includes('k'), q: castling.includes('q') }, ep: epSq, half: +half || 0, full: +full || 1 };
}
const name = m => 'abcdefgh'[m.from & 7] + (8 - (m.from >> 3)) + 'abcdefgh'[m.to & 7] + (8 - (m.to >> 3)) + (m.promo || '');
const tests = [
  ['mate in one (Qxf7#)', 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', 'h5f7'],
  ['free queen', 'rnb1kbnr/pppp1ppp/8/4p1q1/4P3/3P4/PPP2PPP/RNBQKBNR w KQkq - 1 3', 'c1g5'],
  ['back rank mate (Re8#)', '6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1', 'e1e8'],
];
for (const level of [2, 3]) {
  for (const [label, fen, want] of tests) {
    const t = performance.now();
    const m = chooseMove(fromFen(fen), level, []);
    console.log(`level ${level} ${label}: ${name(m)} ${name(m) === want ? 'PASS' : 'FAIL'} in ${Math.round(performance.now() - t)} ms`);
  }
}
for (const level of [1, 2, 3]) {
  const t = performance.now();
  chooseMove(fromFen('r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4'), level, []);
  console.log(`level ${level} middlegame think time: ${Math.round(performance.now() - t)} ms`);
}
function playGame(whiteLevel, blackLevel) {
  let pos = startPosition();
  const keys = [positionKey(pos)];
  for (let ply = 0; ply < 160; ply++) {
    const moves = legalMoves(pos);
    if (!moves.length) return kingInCheck(pos, pos.turn) ? (pos.turn === 'w' ? 'black' : 'white') : 'draw';
    if (pos.half >= 100 || keys.filter(k => k === keys[keys.length - 1]).length >= 3) return 'draw';
    const m = chooseMove(pos, pos.turn === 'w' ? whiteLevel : blackLevel, keys);
    pos = makeMove(pos, m);
    keys.push(positionKey(pos));
  }
  const s = evaluate(pos) * (pos.turn === 'w' ? 1 : -1);
  return s > 300 ? 'white (on material)' : s < -300 ? 'black (on material)' : 'draw';
}
const results = [];
for (let g = 0; g < 4; g++) results.push(g % 2 ? 'Easy as White vs Hard: ' + playGame(1, 3) : 'Hard as White vs Easy: ' + playGame(3, 1));
console.log(results.join('\n'));
const mediumVsEasy = [playGame(2, 1), playGame(1, 2)];
console.log('Medium as White vs Easy:', mediumVsEasy[0], '| Easy as White vs Medium:', mediumVsEasy[1]);
