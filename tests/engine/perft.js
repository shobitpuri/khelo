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


function fromFen(fen) {
  const [placement, turn, castling, ep, half, full] = fen.split(' ');
  const board = [];
  for (const ch of placement.replace(/\//g, '')) {
    if (/\d/.test(ch)) for (let i = 0; i < +ch; i++) board.push(null);
    else board.push(ch);
  }
  const epSq = ep === '-' ? -1 : (8 - +ep[1]) * 8 + 'abcdefgh'.indexOf(ep[0]);
  return { board, turn, castle: { K: castling.includes('K'), Q: castling.includes('Q'), k: castling.includes('k'), q: castling.includes('q') }, ep: epSq, half: +half || 0, full: +full || 1 };
}
function perft(pos, depth) {
  if (depth === 0) return 1;
  const moves = legalMoves(pos);
  if (depth === 1) return moves.length;
  let total = 0;
  for (const m of moves) total += perft(makeMove(pos, m), depth - 1);
  return total;
}
const cases = [
  ['start', startPosition(), [20, 400, 8902, 197281]],
  ['kiwipete', fromFen('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1'), [48, 2039, 97862]],
  ['position 3 (en passant, checks)', fromFen('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1'), [14, 191, 2812, 43238]],
  ['position 4 (promotions)', fromFen('r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1'), [6, 264, 9467]],
];
let allOk = true;
for (const [name, pos, expected] of cases) {
  const got = expected.map((_, i) => perft(pos, i + 1));
  const ok = got.every((n, i) => n === expected[i]);
  allOk = allOk && ok;
  console.log((ok ? 'PASS' : 'FAIL') + ' ' + name + ': ' + got.join(', ') + (ok ? '' : '  expected ' + expected.join(', ')));
}
const p = startPosition();
const legal = legalMoves(p);
console.log('SAN sample:', toSan(p, legal.find(m => m.from === 62 && m.to === 45), legal), '(expect Nf3)');
const mate = fromFen('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3');
console.log('fool\'s mate: legal moves', legalMoves(mate).length, 'in check', kingInCheck(mate, 'w'), '(expect 0, true)');
console.log(allOk ? 'ALL PERFT OK' : 'PERFT MISMATCH');
