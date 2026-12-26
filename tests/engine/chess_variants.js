/* Rules of classic chess, Chess 960 and Crazyhouse, checked with perft and small positions. */
import { boardMoves, cannotMate, insufficientMaterial, kingInCheck, legalMoves, makeMove, positionKey, shuffledRow, squareName, startPosition, toSan } from '../../web/games/chess/engine.js';
import { chooseMove } from '../../web/games/chess/ai.js';

let failed = 0;

function check(name, ok, detail = '') {
  if (!ok) failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' ' + detail}`);
}

const square = name => (8 - +name[1]) * 8 + 'abcdefgh'.indexOf(name[0]);

function fromFen(fen, { chess960 = false, pocket = null } = {}) {
  const [placement, turn, castling, ep] = fen.split(' ');
  const pos = startPosition({ chess960, crazyhouse: pocket !== null });
  pos.board = [...placement.replace(/\//g, '')].flatMap(ch => (/\d/.test(ch) ? Array(+ch).fill(null) : [ch]));
  pos.turn = turn;
  pos.ep = ep === '-' ? -1 : square(ep);
  pos.castle = { K: false, Q: false, k: false, q: false };
  for (const ch of castling.replace('-', '')) {
    const row = ch === ch.toUpperCase() ? 56 : 0;
    const king = pos.board.indexOf(row ? 'K' : 'k');
    const isFile = 'abcdefgh'.includes(ch.toLowerCase());
    const right = isFile ? ('abcdefgh'.indexOf(ch.toLowerCase()) > (king & 7) ? 'k' : 'q') : ch.toLowerCase();
    const key = row ? right.toUpperCase() : right;
    pos.castle[key] = true;
    if (isFile) pos.rooks[key] = row + 'abcdefgh'.indexOf(ch.toLowerCase());
  }
  for (const p of pocket || '') pos.pockets[p] += 1;
  return pos;
}

function perft(pos, depth) {
  const moves = legalMoves(pos);
  if (depth === 1) return moves.length;
  return moves.reduce((sum, m) => sum + perft(makeMove(pos, m), depth - 1), 0);
}

function play(pos, moves) {
  for (const text of moves.split(' ')) {
    const drop = text[1] === '@';
    const from = drop ? (pos.turn === 'w' ? text[0] : text[0].toLowerCase()) : square(text);
    const to = square(text.slice(2, 4));
    const m = legalMoves(pos).find(o => o.from === from && o.to === to && (!o.promo || o.promo.toLowerCase() === (text[4] || 'q')));
    if (!m) throw new Error(`${text} is not legal`);
    pos = makeMove(pos, m);
  }
  return pos;
}

const PERFT = [
  ['classic start', startPosition(), [20, 400, 8902]],
  ['classic castling and pins', fromFen('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -'), [48, 2039, 97862]],
  ['classic en passant', fromFen('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - -'), [14, 191, 2812, 43238]],
  ['classic promotions', fromFen('r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq -'), [6, 264, 9467]],
  ['960 position 1', fromFen('bqnb1rkr/pp3ppp/3ppn2/2p5/5P2/P2P4/NPP1P1PP/BQ1BNRKR w HFhf -', { chess960: true }), [21, 528, 12189]],
  ['960 position 2', fromFen('2nnrbkr/p1qppppp/8/1ppb4/6PP/3PP3/PPP2P2/BQNNRBKR w HEhe -', { chess960: true }), [21, 807, 18002]],
  ['960 position 3', fromFen('b1q1rrkb/pppppppp/3nn3/8/P7/1PPP4/4PPPP/BQNNRKRB w GE -', { chess960: true }), [20, 479, 10471]],
  ['crazyhouse start', startPosition({ crazyhouse: true }), [20, 400, 8902]],
  ['crazyhouse with every piece to drop', fromFen('2k5/8/8/8/8/8/8/4K3 w - -', { pocket: 'QRBNPqrbnp' }), [301, 75353]]
];

for (const [name, pos, expected] of PERFT) {
  const got = expected.map((_, i) => perft(pos, i + 1));
  check(`perft ${name}`, String(got) === String(expected), `${got}, expected ${expected}`);
}

const rows = new Set();
for (let i = 0; i < 20000; i++) rows.add(shuffledRow());
const goodRow = row => {
  const bishops = [row.indexOf('b'), row.lastIndexOf('b')];
  const king = row.indexOf('k');
  return [...row].sort().join('') === 'bbknnqrr' && (bishops[0] + bishops[1]) % 2 === 1 && row.indexOf('r') < king && king < row.lastIndexOf('r');
};
check('960 deals all 960 rows', rows.size === 960, rows.size);
check('960 rows keep bishops apart and the king between rooks', [...rows].every(goodRow));

const beside = fromFen('4k3/8/8/8/8/8/8/5KR1 w G -', { chess960: true });
const castled = makeMove(beside, legalMoves(beside).find(m => m.castle));
check('960 castling swaps a king and rook side by side', castled.board[62] === 'K' && castled.board[61] === 'R' && !castled.castle.K);
check('960 castling is tapped on the rook', legalMoves(beside).find(m => m.castle).to === square('g1'));
const hidden = fromFen('4k3/8/8/8/8/8/8/rR2K3 w B -', { chess960: true });
check('960 castling may not uncover a check', !legalMoves(hidden).some(m => m.castle));

let pos = play(startPosition({ crazyhouse: true }), 'e2e4 d7d5 e4d5 d8d5');
check('a captured piece goes to the other side', pos.pockets.P === 1 && pos.pockets.p === 1);
const drops = legalMoves(pos).filter(m => m.drop);
check('pawns never drop on the first or last row', drops.length && drops.every(m => m.to > 7 && m.to < 56));
const dropped = play(pos, 'P@e4');
check('a drop leaves the pocket and lands', dropped.pockets.P === 0 && dropped.board[square('e4')] === 'P');
check('a drop is written with @', toSan(pos, drops.find(m => m.to === square('e4')), legalMoves(pos)) === 'P@e4');

const promoting = fromFen('1n2k3/P7/8/8/8/8/8/4K3 w - -', { pocket: '' });
pos = play(promoting, 'a7b8q e8e7 b8b7 e7e8');
check('a promoted piece is remembered as it moves', String(pos.promoted) === String(square('b7')));
pos.board[square('a8')] = 'r';
pos.board[square('b8')] = 'r';
pos.turn = 'b';
pos = play(pos, 'b8b7');
check('a captured promoted queen comes back as a pawn', pos.pockets.p === 1 && pos.pockets.q === 0 && !pos.promoted.length);

const backRank = '4r1k1/8/8/8/8/8/5PPP/6K1 b - -';
const mated = play(fromFen(backRank), 'e8e1');
const blockable = play(fromFen(backRank, { pocket: 'N' }), 'e8e1');
check('back row mate in classic chess', kingInCheck(mated, 'w') && !legalMoves(mated).length);
check('a drop can block it in crazyhouse', legalMoves(blockable).length === 1 && legalMoves(blockable)[0].drop === true, legalMoves(blockable).map(m => squareName(m.to)));

const a = fromFen('4k3/8/8/8/8/8/8/4K3 w - -', { pocket: 'N' });
const b = fromFen('4k3/8/8/8/8/8/8/4K3 w - -', { pocket: 'B' });
check('pockets make positions different', positionKey(a) !== positionKey(b));
check('classic endings still count as draws', insufficientMaterial(fromFen('4k3/8/8/8/8/8/8/4KB2 w - -').board) && cannotMate(a.board, 'w'));

function playOut(level, plies) {
  let game = startPosition({ row: shuffledRow(), chess960: true, crazyhouse: true });
  const keys = [positionKey(game)];
  let slowest = 0;
  let count = 0;
  while (count < plies && legalMoves(game).length) {
    const before = performance.now();
    const m = chooseMove(game, level, keys);
    slowest = Math.max(slowest, performance.now() - before);
    const pieces = game.board.filter(Boolean).length + Object.values(game.pockets).reduce((x, y) => x + y, 0);
    if (!legalMoves(game).includes(m) && !legalMoves(game).some(o => o.from === m.from && o.to === m.to)) return { ok: false };
    if (pieces !== 32) return { ok: false, pieces };
    game = makeMove(game, m);
    keys.push(positionKey(game));
    count += 1;
  }
  return { ok: true, slowest, count, mate: !legalMoves(game).length };
}

for (const level of [1, 2, 3]) {
  const result = playOut(level, level === 1 ? 120 : 14);
  check(`the CPU plays 960 with crazyhouse at level ${level}`, result.ok && result.slowest < 2600, JSON.stringify(result));
  console.log('  ', JSON.stringify(result));
}

const mateInOne = fromFen('6k1/5ppp/8/8/8/8/8/4K3 w - -', { pocket: 'R' });
const winning = chooseMove(mateInOne, 2, []);
check('the CPU finds a mate by dropping', winning.drop && winning.to < 8, JSON.stringify(winning));
check('captures alone are searched without drops', !boardMoves(mateInOne).some(m => m.drop));

console.log(failed ? `${failed} FAILED` : 'ALL OK');
process.exit(failed ? 1 : 0);
