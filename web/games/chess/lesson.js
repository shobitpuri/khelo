import { chessBoard, chessPiece, spot } from '../shared/lessonparts.js';

const SIZE = 11.8;

/* A corner of the board, five squares each way. */
function corner(s) {
  const at = chessBoard(s, { cols: 5, rows: 5, size: SIZE, x: 50, y: 31 });
  return {
    at,
    piece: (name, side, kind, col, row, label) => chessPiece(s, name, side, kind, at(col, row), SIZE * 0.94, label),
    spots: list => list.map(([col, row], k) => {
      spot(s, `to${k}`, at(col, row), SIZE - 1, `Square ${col + 1}, ${row + 1}`);
      return `to${k}`;
    })
  };
}

/* Shows how a piece goes, then lets the player take something with it. */
async function lines(s, { kind, from, prey, wrongPrey, say, ask, why, taken }) {
  const board = corner(s);
  board.piece('mine', 'w', kind, ...from, 'Your piece');
  board.piece('prey', 'b', 'n', ...prey, 'Black knight');
  board.piece('other', 'b', 'p', ...wrongPrey, 'Black pawn');
  await s.say(say);
  await s.ask(ask, 'prey', { wrong: { other: why }, sound: 'capture' });
  await s.move('mine', ...board.at(...prey), { ms: 480 });
  s.remove('prey');
  s.sound('capture');
  s.write(taken);
}

const rook = s => lines(s, {
  kind: 'r', from: [0, 4], prey: [0, 1], wrongPrey: [3, 1],
  say: 'The <b>rook</b> goes straight: up, down and sideways, as far as it likes.',
  ask: 'What can the rook take?',
  why: 'That one stands at a slant. The rook only goes straight.',
  taken: 'To take a piece, you move onto its square. Nobody jumps over others, except the knight.'
});

const bishop = s => lines(s, {
  kind: 'b', from: [0, 4], prey: [3, 1], wrongPrey: [0, 1],
  say: 'The <b>bishop</b> goes slanting, as far as it likes.',
  ask: 'What can the bishop take?',
  why: 'That is straight ahead. The bishop only goes slanting.',
  taken: 'The <b>queen</b> can do both, straight and slanting. She is your strongest piece.'
});

async function knight(s) {
  const board = corner(s);
  board.piece('mine', 'w', 'n', 2, 3, 'Your knight');
  board.piece('p1', 'w', 'p', 2, 2);
  board.piece('p2', 'w', 'p', 1, 2);
  board.piece('p3', 'w', 'p', 3, 2);
  board.piece('prey', 'b', 'r', 3, 1, 'Black rook');
  board.piece('other', 'b', 'p', 2, 0, 'Black pawn');
  await s.say('The <b>knight</b> moves in an L: two squares one way, then one to the side. It jumps over everyone.');
  await s.ask('What can the knight take?', 'prey', { wrong: { other: 'Three squares ahead is no L. Think two up, one to the side.' }, sound: 'capture' });
  await s.move('mine', ...board.at(2, 1), { ms: 360 });
  await s.move('mine', ...board.at(3, 1), { ms: 280 });
  s.remove('prey');
  s.sound('capture');
  s.write('Two up, one to the side. No other piece can do that.');
}

async function pawn(s) {
  const board = corner(s);
  board.piece('mine', 'w', 'p', 1, 3, 'Your pawn');
  board.piece('ahead', 'b', 'p', 1, 1, 'Black pawn straight ahead');
  board.piece('prey', 'b', 'b', 2, 1, 'Black bishop');
  await s.say('A <b>pawn</b> walks one square forward. From its first place it may go two.');
  await s.move('mine', ...board.at(1, 2), { sound: 'piece' });
  await s.say('But it takes <b>slanting</b>, one square ahead.');
  await s.ask('What can your pawn take?', 'prey', { wrong: { ahead: 'Straight ahead a pawn is only blocked. It takes to the side.' }, sound: 'capture' });
  await s.move('mine', ...board.at(2, 1), { ms: 420 });
  s.remove('prey');
  s.sound('capture');
  await s.wait(500);
  await s.move('mine', ...board.at(2, 0), { sound: 'piece' });
  board.piece('mine', 'w', 'q', 2, 0);
  s.sound('good');
  s.write('And a pawn that reaches the far side becomes a <b>queen</b>, or any piece you like.');
}

async function mate(s) {
  const board = corner(s);
  board.piece('king', 'b', 'k', 2, 0, 'The black king');
  board.piece('r1', 'w', 'r', 0, 1, 'Your rook');
  board.piece('r2', 'w', 'r', 4, 3, 'Your other rook');
  board.piece('white', 'w', 'k', 1, 4);
  await s.say('Everything is about the <b>king</b>. He walks one square at a time, and may never step into danger.');
  await s.say('This rook guards the whole second row, so he can\u2019t come down.');
  s.mark('r1');
  board.spots([[4, 0], [4, 2]]);
  await s.ask('Where must the other rook go, so the king is attacked and can\u2019t escape?', 'to0', { wrong: { to1: 'From there it doesn\u2019t attack the king.' } });
  s.remove('to1');
  await s.move('r2', ...board.at(4, 0), { ms: 520, sound: 'piece' });
  await s.stamp('Checkmate!');
  s.sound('win');
  s.write('Attacked, and nowhere to go: that is <b>checkmate</b>, and you win. If only the attack is there, it is <b>check</b>, and he must get out of it.');
}

async function castling(s) {
  const at = chessBoard(s, { cols: 8, rows: 2, size: 11.8, y: 34 });
  const put = (name, kind, col, row, label) => chessPiece(s, name, 'w', kind, at(col, row), 11, label);
  [0, 1, 2, 3, 5, 6, 7].forEach(col => put(`p${col}`, 'p', col, 0));
  put('king', 'k', 4, 1, 'Your king');
  put('left', 'r', 0, 1);
  put('rook', 'r', 7, 1);
  put('queen', 'q', 3, 1);
  spot(s, 'far', at(6, 1), 10.8, 'Two squares to the side');
  spot(s, 'near', at(5, 1), 10.8, 'One square to the side');
  await s.say('One special move keeps your king safe: <b>castling</b>. King and rook move together.');
  await s.ask('Move the king <b>two</b> squares towards the rook.', 'far', { wrong: { near: 'One square is a normal step. Castling takes two.' } });
  s.remove(['near', 'far']);
  await s.both(s.move('king', ...at(6, 1), { ms: 600 }), s.move('rook', ...at(5, 1), { ms: 600, sound: 'piece' }));
  s.write('The rook hops over to his other side. It only works if both haven\u2019t moved yet, nothing stands between them, and no enemy attacks the king on his way.');
}

export const scenes = [rook, bishop, knight, pawn, mate, castling];
