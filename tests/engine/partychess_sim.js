import { EMPTY, KING, PAWN, QUEEN, ROOK, WALL, cellAt, inCheck, kindOf, legalMoves, pieceOf, play, positionKey, ranking, replay, resign, startPosition } from '../../web/games/partychess/engine.js';
import { chooseMove } from '../../web/games/partychess/ai.js';

const results = [];
const check = (name, ok) => results.push([name, !!ok]);

function empty(count) {
  const pos = startPosition(count);
  pos.board = pos.board.map(cell => (cell === WALL ? WALL : EMPTY));
  pos.castle = pos.castle.map(() => ({ short: false, long: false }));
  return pos;
}

function put(pos, player, kind, file, rank) {
  pos.board[cellAt(0, file, rank)] = pieceOf(player, kind);
}

const move = (pos, from, to) => legalMoves(pos).find(m => m.from === cellAt(0, ...from) && m.to === cellAt(0, ...to));

function brute(pos, depth) {
  if (!depth) return 1;
  return legalMoves(pos).reduce((sum, m) => sum + brute(play(pos, m), depth - 1), 0);
}

for (const count of [3, 4]) {
  const pos = startPosition(count);
  check(`${count} players: the board has the right squares`, pos.board.filter(c => c !== WALL).length === (count === 4 ? 160 : 136));
  check(`${count} players: everyone starts with 20 moves`, pos.sides.every((side, p) => legalMoves(pos, p).length === 20));
  check(`${count} players: openings that block or pin a neighbour`, brute(pos, 2) === 395);
}

{
  let pos = empty(4);
  put(pos, 0, KING, 7, 0);
  put(pos, 1, KING, 0, 6);
  put(pos, 2, KING, 7, 13);
  put(pos, 3, KING, 13, 6);
  put(pos, 0, PAWN, 5, 6);
  pos = play(pos, move(pos, [5, 6], [5, 7]));
  check('a pawn becomes a queen past the middle', pos.board[cellAt(0, 5, 7)] === pieceOf(0, QUEEN));
}

{
  const pos = empty(4);
  put(pos, 0, KING, 7, 0);
  put(pos, 1, KING, 0, 5);
  put(pos, 2, KING, 10, 13);
  put(pos, 3, KING, 13, 6);
  put(pos, 0, ROOK, 10, 0);
  pos.castle[0] = { short: true, long: false };
  const after = play(pos, move(pos, [7, 0], [9, 0]));
  check('castling moves the rook too', after.board[cellAt(0, 8, 0)] === pieceOf(0, ROOK) && after.board[cellAt(0, 10, 0)] === EMPTY);
  put(pos, 2, ROOK, 8, 9);
  check('no castling through an attacked square', !move(pos, [7, 0], [9, 0]));
}

{
  let pos = empty(4);
  put(pos, 0, KING, 7, 0);
  put(pos, 1, KING, 0, 4);
  put(pos, 2, KING, 10, 13);
  put(pos, 3, KING, 13, 8);
  put(pos, 0, PAWN, 5, 1);
  put(pos, 1, PAWN, 4, 3);
  put(pos, 3, PAWN, 6, 3);
  pos = play(pos, move(pos, [5, 1], [5, 3]));
  check('a pawn moving across can take en passant', legalMoves(pos).some(m => m.passing));
  for (const step of [[[0, 4], [0, 5]], [[10, 13], [10, 12]], [[13, 8], [13, 9]], [[7, 0], [7, 1]]]) pos = play(pos, move(pos, ...step));
  check('en passant expires after a round', pos.turn === 1 && !legalMoves(pos).some(m => m.passing));
  pos = empty(4);
  put(pos, 0, KING, 7, 0);
  put(pos, 1, KING, 0, 4);
  put(pos, 2, KING, 10, 13);
  put(pos, 3, KING, 13, 8);
  put(pos, 0, PAWN, 5, 1);
  put(pos, 1, PAWN, 4, 1);
  pos = play(pos, move(pos, [5, 1], [5, 3]));
  const passing = move(pos, [4, 1], [5, 2]);
  check('en passant works across the corner', passing && play(pos, passing).board[cellAt(0, 5, 3)] === EMPTY);
}

{
  const pos = empty(3);
  put(pos, 0, KING, 7, 0);
  put(pos, 0, ROOK, 5, 1);
  put(pos, 0, QUEEN, 5, 8);
  put(pos, 1, KING, 0, 3);
  put(pos, 2, KING, 13, 5);
  put(pos, 0, ROOK, 3, 4);
  const after = play(pos, move(pos, [5, 8], [5, 3]));
  check('checkmate removes a player when their turn comes', !after.alive[1] && after.out[0].reason === 'checkmate' && after.turn === 2);
  check('the game goes on after one player is out', !after.result && ranking(after).join() === '0,2,1');
  check('pieces of a player who is out never attack', !inCheck({ ...after, board: after.board.map((c, i) => (i === cellAt(0, 13, 4) ? pieceOf(1, QUEEN) : c)) }, 2));
}

{
  const pos = empty(3);
  put(pos, 0, KING, 7, 0);
  put(pos, 1, KING, 0, 3);
  put(pos, 2, KING, 13, 5);
  put(pos, 0, ROOK, 3, 5);
  put(pos, 0, ROOK, 10, 3);
  const after = play(pos, move(pos, [10, 3], [10, 5]));
  const taken = play({ ...after, turn: 0 }, move({ ...after, turn: 0 }, [10, 5], [13, 5]));
  check('an open king can be captured', !taken.alive[2] && taken.out[0].reason === 'captured');
}

{
  let pos = resign(startPosition(4), 0);
  check('resigning passes the turn', pos.turn === 1 && !pos.alive[0]);
  pos = resign(resign(pos, 2), 3);
  check('the last player left wins', pos.result && pos.result.winner === 1 && ranking(pos).join() === '1,3,2,0');
}

function playOut(count, limit) {
  let pos = startPosition(count);
  const moves = [];
  while (!pos.result && moves.length < limit) {
    const chosen = chooseMove(pos, 1);
    const safe = pos.alive.every((alive, p) => !alive || pos.board.includes(pieceOf(p, KING)));
    if (!chosen || !safe) return { broken: true };
    moves.push({ from: chosen.from, to: chosen.to });
    pos = play(pos, chosen);
  }
  const again = replay(count, moves);
  return { pos, moves, same: positionKey(again[again.length - 1]) === positionKey(pos) };
}

for (const count of [3, 4]) {
  for (let round = 0; round < 3; round++) {
    const { broken, pos, moves, same } = playOut(count, 3000);
    const kings = !broken && pos.board.filter(c => c > 0 && kindOf(c) === KING).length;
    check(`${count} CPUs play a whole game (${broken ? 'broken' : `${moves.length} moves, ${pos.result?.reason}, ${kings} kings`})`, !broken && pos.result);
    check(`${count} CPUs: replaying the moves gives the same position`, same);
  }
}

results.forEach(([name, ok]) => console.log(ok ? 'PASS' : 'FAIL', name));
globalThis.simResults = results;
if (results.some(([, ok]) => !ok)) throw new Error('Party Chess checks failed');
