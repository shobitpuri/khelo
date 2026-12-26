/* ---------- rules engine ---------- */

export const FILES = 'abcdefgh';
export const VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
export const START_COUNT = { p: 8, n: 2, b: 2, r: 2, q: 1 };
export const KNIGHT = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
export const KING = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
export const ORTHO = [[-1, 0], [1, 0], [0, -1], [0, 1]];
export const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];

export const colorOf = p => (p ? (p === p.toUpperCase() ? 'w' : 'b') : null);
export const opponent = c => (c === 'w' ? 'b' : 'w');
export const squareName = sq => FILES[sq & 7] + (8 - (sq >> 3));
export const inside = (r, f) => r >= 0 && r < 8 && f >= 0 && f < 8;

export const CLASSIC_ROW = 'rnbqkbnr';
export const DROPPABLE = 'pnbrq';

export function shuffledRow(random = Math.random) {
  const row = Array(8).fill(null);
  const pick = list => list[Math.floor(random() * list.length)];
  const free = () => [0, 1, 2, 3, 4, 5, 6, 7].filter(f => !row[f]);
  row[pick([0, 2, 4, 6])] = 'b';
  row[pick([1, 3, 5, 7])] = 'b';
  for (const kind of 'qnn') row[pick(free())] = kind;
  const [left, middle, right] = free();
  row[left] = 'r';
  row[middle] = 'k';
  row[right] = 'r';
  return row.join('');
}

const emptyPockets = () => ({ P: 0, N: 0, B: 0, R: 0, Q: 0, p: 0, n: 0, b: 0, r: 0, q: 0 });

export function startPosition({ row = CLASSIC_ROW, chess960 = false, crazyhouse = false } = {}) {
  const rows = [row, 'pppppppp', '', '', '', '', 'PPPPPPPP', row.toUpperCase()];
  const board = [];
  rows.forEach(line => {
    for (let f = 0; f < 8; f++) board.push(line[f] || null);
  });
  const left = row.indexOf('r');
  const right = row.lastIndexOf('r');
  return {
    board,
    turn: 'w',
    castle: { K: true, Q: true, k: true, q: true },
    rooks: { K: 56 + right, Q: 56 + left, k: right, q: left },
    chess960,
    pockets: crazyhouse ? emptyPockets() : null,
    promoted: [],
    ep: -1,
    half: 0,
    full: 1
  };
}

export function attacked(board, sq, by) {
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

export function pseudoMoves(pos) {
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

function squaresBetween(a, b) {
  const first = Math.min(a, b);
  return Array.from({ length: Math.abs(a - b) + 1 }, (_, i) => first + i);
}

function castleSquares(right) {
  const row = right === right.toUpperCase() ? 56 : 0;
  return right.toLowerCase() === 'k' ? { kingTo: row + 6, rookTo: row + 5 } : { kingTo: row + 2, rookTo: row + 3 };
}

export function addCastling(pos, sq, add) {
  const { board, castle, rooks, turn } = pos;
  const rook = turn === 'w' ? 'R' : 'r';
  for (const right of turn === 'w' ? 'KQ' : 'kq') {
    const rookFrom = rooks[right];
    if (!castle[right] || board[rookFrom] !== rook) continue;
    const { kingTo, rookTo } = castleSquares(right);
    const kingPath = squaresBetween(sq, kingTo);
    const path = [...kingPath, ...squaresBetween(rookFrom, rookTo)];
    if (path.some(s => board[s] && s !== sq && s !== rookFrom)) continue;
    if (kingPath.some(s => attacked(board, s, opponent(turn)))) continue;
    // In 960 the king taps its rook.
    add(sq, pos.chess960 ? rookFrom : kingTo, { castle: right, kingTo, capture: null });
  }
}

export function dropMoves(pos) {
  const { board, pockets, turn } = pos;
  if (!pockets) return [];
  const moves = [];
  for (const kind of DROPPABLE) {
    const piece = turn === 'w' ? kind.toUpperCase() : kind;
    if (!pockets[piece]) continue;
    for (let to = 0; to < 64; to++) {
      const lastRow = to < 8 || to > 55;
      if (board[to] || (kind === 'p' && lastRow)) continue;
      moves.push({ from: piece, to, piece, capture: null, drop: true });
    }
  }
  return moves;
}

function nextPockets(pos, m) {
  if (!pos.pockets) return null;
  const pockets = { ...pos.pockets };
  if (m.drop) pockets[m.piece] -= 1;
  if (m.capture) {
    const kind = pos.promoted.includes(m.to) ? 'p' : m.capture.toLowerCase();
    pockets[pos.turn === 'w' ? kind.toUpperCase() : kind] += 1;
  }
  return pockets;
}

function nextPromoted(pos, m) {
  if (!pos.pockets) return pos.promoted;
  const promoted = pos.promoted.filter(sq => sq !== m.from && sq !== m.to);
  if (m.promo || pos.promoted.includes(m.from)) promoted.push(m.to);
  return promoted;
}

export function makeMove(pos, m) {
  const board = pos.board.slice();
  const { piece } = m;
  if (m.castle) {
    const { kingTo, rookTo } = castleSquares(m.castle);
    const rookFrom = pos.rooks[m.castle];
    const rook = board[rookFrom];
    board[m.from] = null;
    board[rookFrom] = null;
    board[kingTo] = piece;
    board[rookTo] = rook;
  } else {
    if (!m.drop) board[m.from] = null;
    if (m.ep) board[m.to + (pos.turn === 'w' ? 8 : -8)] = null;
    board[m.to] = m.promo || piece;
  }
  const castle = { ...pos.castle };
  if (piece === 'K') castle.K = castle.Q = false;
  if (piece === 'k') castle.k = castle.q = false;
  for (const right in pos.rooks) {
    const corner = pos.rooks[right];
    if (m.from === corner || m.to === corner) castle[right] = false;
  }
  const resets = piece.toLowerCase() === 'p' || m.capture || m.drop;
  return {
    ...pos,
    board,
    turn: opponent(pos.turn),
    castle,
    pockets: nextPockets(pos, m),
    promoted: nextPromoted(pos, m),
    ep: m.double ? (m.from + m.to) / 2 : -1,
    half: resets ? 0 : pos.half + 1,
    full: pos.turn === 'b' ? pos.full + 1 : pos.full
  };
}

export function kingInCheck(pos, color) {
  const king = pos.board.indexOf(color === 'w' ? 'K' : 'k');
  return attacked(pos.board, king, opponent(color));
}

const isSafe = (pos, m) => !kingInCheck(makeMove(pos, m), pos.turn);

export function boardMoves(pos) {
  return pseudoMoves(pos).filter(m => isSafe(pos, m));
}

export function legalMoves(pos) {
  const drops = dropMoves(pos);
  const mustBlock = drops.length && kingInCheck(pos, pos.turn);
  return [...boardMoves(pos), ...(mustBlock ? drops.filter(m => isSafe(pos, m)) : drops)];
}

export function toSan(pos, m, legal) {
  let san;
  if (m.castle) {
    san = m.castle.toLowerCase() === 'k' ? 'O-O' : 'O-O-O';
  } else if (m.drop) {
    san = m.piece.toUpperCase() + '@' + squareName(m.to);
  } else {
    const kind = m.piece.toLowerCase();
    const dest = squareName(m.to);
    if (kind === 'p') {
      san = (m.capture ? FILES[m.from & 7] + 'x' : '') + dest + (m.promo ? '=' + m.promo.toUpperCase() : '');
    } else {
      const rivals = legal.filter(o => o.piece === m.piece && o.to === m.to && o.from !== m.from && !o.drop);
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

export function positionKey(pos) {
  const c = pos.castle;
  const extra = pos.pockets ? Object.values(pos.pockets).join() + '/' + pos.promoted.slice().sort().join() : '';
  return extra + pos.board.map(p => p || '.').join('') + pos.turn + (c.K ? 'K' : '') + (c.Q ? 'Q' : '') + (c.k ? 'k' : '') + (c.q ? 'q' : '') + pos.ep;
}

export function cannotMate(board, color) {
  const pieces = board.filter(p => p && colorOf(p) === color && p.toLowerCase() !== 'k').map(p => p.toLowerCase());
  return pieces.length === 0 || (pieces.length === 1 && (pieces[0] === 'b' || pieces[0] === 'n'));
}

export function insufficientMaterial(board) {
  const others = [];
  board.forEach((p, sq) => {
    if (p && p.toLowerCase() !== 'k') others.push({ kind: p.toLowerCase(), shade: ((sq >> 3) + (sq & 7)) % 2 });
  });
  if (others.length === 0) return true;
  if (others.length === 1 && (others[0].kind === 'b' || others[0].kind === 'n')) return true;
  return others.every(o => o.kind === 'b') && others.every(o => o.shade === others[0].shade);
}
