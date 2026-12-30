import { button, chessBoard, chessPiece, person } from '../shared/lessonparts.js';
import { PALETTE } from '../shared/people.js';
import { COLOURS } from './engine.js';

const [ME, LEFT, TOP, RIGHT] = COLOURS.map(k => PALETTE[k]);
const SIZE = 9.4;
const ARMIES = [ME, LEFT, TOP, RIGHT];

const board = (s, cols = 6, rows = 6) => chessBoard(s, { cols, rows, size: SIZE });
const piece = (s, name, army, kind, spot, label) => chessPiece(s, name, '', kind, spot, SIZE * 1.02, label, `--c:${army.c};--d:${army.d}`);

async function armies(s) {
  const at = board(s);
  const names = ['You', 'Chachu', 'Bittu', 'Pinky'];
  const spots = [[50, 56], [12, 31], [50, 6], [88, 31]];
  names.forEach((name, k) => person(s, `p${k}`, name, ARMIES[k].c, ...spots[k]));
  [[2, 4], [1, 3], [3, 1], [4, 2]].forEach(([col, row], k) => piece(s, `king${k}`, ARMIES[k], 'k', at(col, row)));
  await s.say('Chess for three or four, <b>everyone for themselves</b>. The pieces move just as they do in chess.');
  await s.say('Turns go round <b>clockwise</b>, like the hands of a clock.');
  s.mark('p0');
  await s.ask('You have just moved. Who is next?', 'p1', { wrong: { p2: 'Bittu sits opposite you. Go round one place at a time.', p3: 'That is the wrong way round. Think of a clock.' } });
  s.mark('p0', false);
  for (const k of [1, 2, 3, 0]) {
    s.mark(`p${k}`);
    s.sound('tick');
    await s.wait(420);
    if (k) s.mark(`p${k}`, false);
  }
  s.write('Chachu, Bittu, Pinky, and then you again. A lot can happen before your next turn!');
}

async function promotion(s) {
  const at = chessBoard(s, { cols: 9, rows: 3, size: 10.6 });
  piece(s, 'pawn', ME, 'p', at(1, 1), 'Your pawn');
  await s.say('Pawns walk away from their own side. The board is long, so a pawn becomes a queen <b>early</b>.');
  await s.ask('Walk your pawn.', 'pawn', { sound: 'piece' });
  for (let step = 1; step <= 6; step++) {
    await s.move('pawn', ...at(1 + step, 1), { ms: 300, sound: 'piece' });
    s.add('count', `<span>${step}</span>`, ...at(1 + step, 0), { cls: 'note big plain' });
  }
  s.remove('count');
  piece(s, 'pawn', ME, 'q', at(7, 1));
  s.sound('good');
  s.write('After <b>six squares</b>, just past the middle, it is a queen.');
}

async function danger(s) {
  const at = board(s);
  piece(s, 'king', LEFT, 'k', at(1, 2), 'Chachu\u2019s king');
  piece(s, 'shield', TOP, 'n', at(3, 2), 'Bittu\u2019s knight');
  piece(s, 'rook', RIGHT, 'r', at(5, 2), 'Pinky\u2019s rook');
  await s.say('Watch out for open lines. Bittu\u2019s knight stands between Pinky\u2019s rook and Chachu\u2019s king.');
  await s.say('Now Bittu moves the knight away.');
  await s.move('shield', ...at(4, 4), { ms: 520, sound: 'piece' });
  await s.ask('Pinky is next. What can the rook take?', 'king', { wrong: { shield: 'A rook only goes straight.' }, sound: 'capture' });
  await s.move('rook', ...at(1, 2), { ms: 520 });
  s.remove('king');
  s.sound('capture');
  await s.stamp('King captured!');
  s.write('Chachu had no chance to move away. <b>Checkmate</b> only counts when your own turn comes, so somebody may also save you by accident.');
}

async function lastKing(s) {
  const at = board(s);
  const grey = { c: 'var(--p-grey)', d: 'var(--p-grey)' };
  piece(s, 'g1', LEFT, 'r', at(1, 3), 'A rook of someone who is out');
  piece(s, 'g2', LEFT, 'p', at(2, 2));
  piece(s, 'mine', ME, 'k', at(2, 5));
  piece(s, 'theirs', TOP, 'k', at(4, 0));
  await s.say('When a player is out, their pieces turn <b>grey</b> and stay on the board.');
  piece(s, 'g1', grey, 'r', at(1, 3), 'A grey rook');
  piece(s, 'g2', grey, 'p', at(2, 2));
  button(s, 'no', 'No', 89, 24);
  button(s, 'yes', 'Yes', 89, 40);
  await s.ask('Can a grey rook still attack you?', 'no', { wrong: { yes: 'No need to worry. Grey pieces never move or attack.' } });
  s.remove(['yes', 'no']);
  s.write('Grey pieces only stand in the way, and you may take them. The <b>last king</b> standing wins.');
}

export const scenes = [armies, promotion, danger, lastKing];
