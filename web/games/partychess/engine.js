/* ---------- board geometry ---------- */

export const GRID = 14;
const ARM = 3;
const PAD = 2;
const WIDTH = GRID + 2 * PAD;
const LAST = GRID - 1;

export const WALL = -1;
export const EMPTY = 0;
export const PAWN = 1;
export const KNIGHT = 2;
export const BISHOP = 3;
export const ROOK = 4;
export const QUEEN = 5;
export const KING = 6;

export const SIDES = { 3: [0, 1, 3], 4: [0, 1, 2, 3] };
export const PROMOTION_RANK = 7;

const FORWARD = [-WIDTH, 1, WIDTH, -1];
const RIGHTWARD = [1, WIDTH, -1, -WIDTH];
const ORTHO = [1, -1, WIDTH, -WIDTH];
const DIAG = [WIDTH + 1, WIDTH - 1, -WIDTH + 1, -WIDTH - 1];
const ROYAL = [...ORTHO, ...DIAG];
const LEAPS = [2 * WIDTH + 1, 2 * WIDTH - 1, -2 * WIDTH + 1, -2 * WIDTH - 1, WIDTH + 2, WIDTH - 2, -WIDTH + 2, -WIDTH - 2];
const SLIDES = { [BISHOP]: DIAG, [ROOK]: ORTHO, [QUEEN]: ROYAL };
const PAWN_TAKES = FORWARD.map((step, side) => [step - RIGHTWARD[side], step + RIGHTWARD[side]]);

const BACK_RANK = [ROOK, KNIGHT, BISHOP, QUEEN, KING, BISHOP, KNIGHT, ROOK];
const KING_FILE = 7;
const CASTLES = {
  short: { rook: 10, kingTo: 9, rookTo: 8, empty: [8, 9], safe: [8] },
  long: { rook: 3, kingTo: 5, rookTo: 6, empty: [4, 5, 6], safe: [6] }
};

export const pieceOf = (owner, kind) => owner * 8 + kind;
export const ownerOf = piece => piece >> 3;
export const kindOf = piece => piece & 7;
export const rowOf = cell => Math.floor(cell / WIDTH) - PAD;
export const colOf = cell => (cell % WIDTH) - PAD;
const cellFrom = (row, col) => (row + PAD) * WIDTH + col + PAD;

export function cellAt(side, file, rank) {
  if (side === 0) return cellFrom(LAST - rank, file);
  if (side === 1) return cellFrom(file, rank);
  if (side === 2) return cellFrom(rank, LAST - file);
  return cellFrom(LAST - file, LAST - rank);
}

export function rankOf(side, cell) {
  if (side === 0) return LAST - rowOf(cell);
  if (side === 1) return colOf(cell);
  if (side === 2) return rowOf(cell);
  return LAST - colOf(cell);
}

/* ---------- setup ---------- */

const isEdge = n => n < ARM || n > LAST - ARM;

function emptyBoard(sides) {
  const board = Array(WIDTH * WIDTH).fill(WALL);
  for (let row = 0; row < GRID; row++) {
    for (let col = 0; col < GRID; col++) {
      if (isEdge(row) && isEdge(col)) continue;
      board[cellFrom(row, col)] = EMPTY;
    }
  }
  const closed = [0, 1, 2, 3].filter(side => !sides.includes(side));
  for (const side of closed) {
    for (let file = 0; file < GRID; file++) {
      for (let rank = 0; rank < ARM; rank++) board[cellAt(side, file, rank)] = WALL;
    }
  }
  return board;
}

export function startPosition(count) {
  const sides = SIDES[count];
  const board = emptyBoard(sides);
  sides.forEach((side, player) => {
    BACK_RANK.forEach((kind, i) => {
      board[cellAt(side, ARM + i, 0)] = pieceOf(player, kind);
      board[cellAt(side, ARM + i, 1)] = pieceOf(player, PAWN);
    });
  });
  const pos = {
    board,
    sides,
    alive: sides.map(() => true),
    out: [],
    turn: 0,
    castle: sides.map(() => ({ short: true, long: true })),
    skipped: sides.map(() => null),
    quiet: 0,
    seen: [],
    result: null
  };
  pos.seen = [positionKey(pos)];
  return pos;
}

/* ---------- attacks ---------- */

export function isAttacked(board, sides, alive, cell, me) {
  const hostile = (piece, kind) => piece > 0 && kindOf(piece) === kind && ownerOf(piece) !== me && alive[ownerOf(piece)];
  for (const step of LEAPS) {
    if (hostile(board[cell + step], KNIGHT)) return true;
  }
  for (const step of ROYAL) {
    if (hostile(board[cell + step], KING)) return true;
    let at = cell + step;
    while (board[at] === EMPTY) at += step;
    const slider = ORTHO.includes(step) ? ROOK : BISHOP;
    if (hostile(board[at], slider) || hostile(board[at], QUEEN)) return true;
  }
  for (let player = 0; player < sides.length; player++) {
    if (player === me || !alive[player]) continue;
    const pawn = pieceOf(player, PAWN);
    for (const step of PAWN_TAKES[sides[player]]) {
      if (board[cell - step] === pawn) return true;
    }
  }
  return false;
}

export const kingCell = (pos, player) => pos.board.indexOf(pieceOf(player, KING));

export function inCheck(pos, player) {
  return isAttacked(pos.board, pos.sides, pos.alive, kingCell(pos, player), player);
}

/* ---------- moves ---------- */

function pawnMoves(pos, from, player, moves) {
  const { board, sides, skipped } = pos;
  const side = sides[player];
  const add = (to, extra) => {
    const move = { from, to, capture: board[to], ...extra };
    if (rankOf(side, to) === PROMOTION_RANK) move.promo = true;
    moves.push(move);
  };
  const one = from + FORWARD[side];
  if (board[one] === EMPTY) {
    add(one);
    const two = one + FORWARD[side];
    if (rankOf(side, from) === 1 && board[two] === EMPTY) add(two, { skips: one });
  }
  for (const step of PAWN_TAKES[side]) {
    const to = from + step;
    if (board[to] > 0 && ownerOf(board[to]) !== player) add(to);
    if (board[to] !== EMPTY) continue;
    const passed = skipped.findIndex((skip, q) => skip && q !== player && skip.cell === to && board[skip.pawn] === pieceOf(q, PAWN));
    if (passed >= 0) add(to, { capture: pieceOf(passed, PAWN), passing: skipped[passed].pawn });
  }
}

export function pseudoMoves(pos, player) {
  const { board } = pos;
  const moves = [];
  const canLand = to => board[to] === EMPTY || (board[to] > 0 && ownerOf(board[to]) !== player);
  for (let from = 0; from < board.length; from++) {
    const piece = board[from];
    if (piece <= 0 || ownerOf(piece) !== player) continue;
    const kind = kindOf(piece);
    if (kind === PAWN) {
      pawnMoves(pos, from, player, moves);
    } else if (kind === KNIGHT || kind === KING) {
      for (const step of kind === KNIGHT ? LEAPS : ROYAL) {
        if (canLand(from + step)) moves.push({ from, to: from + step, capture: board[from + step] });
      }
    } else {
      for (const step of SLIDES[kind]) {
        let to = from + step;
        while (board[to] === EMPTY) {
          moves.push({ from, to, capture: EMPTY });
          to += step;
        }
        if (canLand(to)) moves.push({ from, to, capture: board[to] });
      }
    }
  }
  return moves;
}

function castleMoves(pos, player) {
  const { board, sides, alive } = pos;
  const side = sides[player];
  const home = cellAt(side, KING_FILE, 0);
  const rights = pos.castle[player];
  if (!rights.short && !rights.long) return [];
  if (isAttacked(board, sides, alive, home, player)) return [];
  return Object.entries(CASTLES)
    .filter(([name, plan]) => rights[name]
      && plan.empty.every(file => board[cellAt(side, file, 0)] === EMPTY)
      && plan.safe.every(file => !isAttacked(board, sides, alive, cellAt(side, file, 0), player)))
    .map(([, plan]) => ({
      from: home,
      to: cellAt(side, plan.kingTo, 0),
      capture: EMPTY,
      rook: { from: cellAt(side, plan.rook, 0), to: cellAt(side, plan.rookTo, 0) }
    }));
}

function boardAfter(board, move) {
  const next = board.slice();
  const piece = next[move.from];
  next[move.from] = EMPTY;
  if (move.passing) next[move.passing] = EMPTY;
  next[move.to] = move.promo ? pieceOf(ownerOf(piece), QUEEN) : piece;
  if (move.rook) {
    next[move.rook.to] = next[move.rook.from];
    next[move.rook.from] = EMPTY;
  }
  return next;
}

function keepsKingSafe(pos, player, move) {
  const board = boardAfter(pos.board, move);
  const alive = pos.alive.slice();
  if (kindOf(move.capture) === KING) alive[ownerOf(move.capture)] = false;
  return !isAttacked(board, pos.sides, alive, board.indexOf(pieceOf(player, KING)), player);
}

// A dead king is ordinary material.
const takesKing = (pos, move) => kindOf(move.capture) === KING && pos.alive[ownerOf(move.capture)];

export function legalMoves(pos, player = pos.turn) {
  return [...pseudoMoves(pos, player), ...castleMoves(pos, player)].filter(move => keepsKingSafe(pos, player, move));
}

export function hasLegalMove(pos, player = pos.turn) {
  return pseudoMoves(pos, player).some(move => keepsKingSafe(pos, player, move));
}

/* ---------- playing ---------- */

export function positionKey(pos) {
  const rights = pos.castle.map(c => `${+c.short}${+c.long}`).join('');
  const skips = pos.skipped.map(s => (s ? s.cell : '')).join('.');
  const text = `${pos.board.join()}|${pos.turn}|${pos.alive.map(Number).join('')}|${rights}|${skips}`;
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return hash >>> 0;
}

export const aliveCount = pos => pos.alive.filter(Boolean).length;

function eliminate(pos, player, reason) {
  pos.alive = pos.alive.map((alive, p) => alive && p !== player);
  pos.out = [...pos.out, { player, reason }];
}

function nextAlive(pos, player) {
  let next = player;
  do next = (next + 1) % pos.alive.length;
  while (!pos.alive[next]);
  return next;
}

function advanceTurn(pos) {
  while (aliveCount(pos) > 1) {
    pos.turn = nextAlive(pos, pos.turn);
    if (hasLegalMove(pos)) return;
    const checked = inCheck(pos, pos.turn);
    if (!checked && aliveCount(pos) === 2) {
      pos.result = { winner: -1, reason: 'stalemate' };
      return;
    }
    eliminate(pos, pos.turn, checked ? 'checkmate' : 'stuck');
  }
  pos.turn = pos.alive.indexOf(true);
  pos.result = { winner: pos.turn, reason: 'last' };
}

function onlyKingsLeft(pos) {
  const officers = pos.board.filter(piece => piece > 0 && kindOf(piece) !== KING && pos.alive[ownerOf(piece)]).map(kindOf);
  return !officers.length || (officers.length === 1 && [KNIGHT, BISHOP].includes(officers[0]));
}

function checkDraw(pos) {
  if (pos.result) return;
  const now = pos.seen[pos.seen.length - 1];
  if (onlyKingsLeft(pos)) pos.result = { winner: -1, reason: 'material' };
  else if (pos.seen.filter(key => key === now).length >= 3) pos.result = { winner: -1, reason: 'repetition' };
  else if (pos.quiet >= 50 * aliveCount(pos)) pos.result = { winner: -1, reason: 'fifty' };
}

function castleRightsAfter(pos, move) {
  const touched = cell => cell === move.from || cell === move.to;
  return pos.castle.map((rights, player) => {
    const side = pos.sides[player];
    const kingMoved = touched(cellAt(side, KING_FILE, 0));
    return {
      short: rights.short && !kingMoved && !touched(cellAt(side, CASTLES.short.rook, 0)),
      long: rights.long && !kingMoved && !touched(cellAt(side, CASTLES.long.rook, 0))
    };
  });
}

export function play(pos, move) {
  const player = pos.turn;
  const irreversible = move.capture > 0 || kindOf(pos.board[move.from]) === PAWN;
  const next = { ...pos, board: boardAfter(pos.board, move), castle: castleRightsAfter(pos, move) };
  next.skipped = pos.skipped.map((skip, p) => (p === player ? null : skip));
  if (move.skips) next.skipped[player] = { cell: move.skips, pawn: move.to };
  next.quiet = irreversible ? 0 : pos.quiet + 1;
  if (takesKing(pos, move)) eliminate(next, ownerOf(move.capture), 'captured');
  advanceTurn(next);
  next.seen = [...(irreversible ? [] : pos.seen), positionKey(next)];
  checkDraw(next);
  return next;
}

export function resign(pos, player) {
  const next = { ...pos };
  eliminate(next, player, 'resigned');
  if (pos.turn === player || aliveCount(next) === 1) advanceTurn(next);
  next.seen = [positionKey(next)];
  checkDraw(next);
  return next;
}

export function replay(count, moves) {
  const positions = [startPosition(count)];
  for (const saved of moves) {
    const pos = positions[positions.length - 1];
    if ('resign' in saved) {
      positions.push(resign(pos, saved.resign));
      continue;
    }
    const move = legalMoves(pos).find(m => m.from === saved.from && m.to === saved.to);
    if (!move) break;
    positions.push(play(pos, move));
  }
  return positions;
}

export function ranking(pos) {
  const standing = pos.alive.map((alive, player) => (alive ? player : -1)).filter(player => player >= 0);
  return [...standing, ...pos.out.map(o => o.player).reverse()];
}
