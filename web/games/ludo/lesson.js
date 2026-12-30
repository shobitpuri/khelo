import { BLUE, GREEN, RED, token } from '../shared/lessonparts.js';
import { boardArt } from './art.js';
import { FINISH, HOME, HOME_COLUMN, TRACK, YARD } from './board.js';

const SQUARE = 7.6;
const DIE = [84, 31];

/* The board, close up. `from` is the square in the corner of the stage. */
function closeUp(s, [left, top]) {
  const at = ([row, column]) => [(column + 0.5 - left) * SQUARE, (row + 0.5 - top) * SQUARE];
  s.add('board', `<svg viewBox="0 0 15 15" style="width:100%">${boardArt()}</svg>`, (7.5 - left) * SQUARE, (7.5 - top) * SQUARE, { w: 15 * SQUARE, cls: 'under' });
  s.add('panel', '<span></span>', 85, 31, { w: 26, h: 58, cls: 'sheet' });
  s.die(...DIE);
  const red = progress => {
    if (progress === HOME) return at(FINISH.red[3].map(n => n - 0.5));
    if (progress > 50) return at(HOME_COLUMN.red[progress - 51]);
    return at(TRACK[progress]);
  };
  const walk = (name, from, count) => s.hop(name, Array.from({ length: count }, (_, k) => red(from + k + 1)));
  const place = (name, colour, spot, label) => token(s, name, colour, spot[0], spot[1] - 0.6, 6, label);
  return { at, red, walk, place };
}

async function comingOut(s) {
  const board = closeUp(s, [0, 0.5]);
  YARD.red.forEach((spot, i) => board.place(`t${i}`, RED, board.at(spot), `Token ${i + 1}`));
  await s.say('Bring your four tokens round the board and home. They start in the yard, and only a <b>6</b> lets one out.');
  await s.ask('Tap the die.', 'die');
  await s.roll(6);
  const name = await s.ask('A 6! Pick a token to bring out.', ['t0', 't1', 't2', 't3']);
  await s.move(name, ...board.red(0), { sound: 'piece' });
  await s.say('Out it comes, onto your coloured star. And a 6 gives you <b>another roll</b>.');
  await s.ask('Roll again.', 'die');
  await s.roll(4);
  await board.walk(name, 0, 4);
  s.write('Four squares, clockwise. One lap round, then home.');
}

async function cutting(s) {
  const board = closeUp(s, [0, 0.5]);
  board.place('near', RED, board.red(1), 'Your token three squares behind blue');
  board.place('far', RED, board.red(9), 'Your token ahead of blue');
  board.place('rival', BLUE, board.red(4), 'Blue token');
  await s.say('Land exactly on a rival and you <b>cut</b> it.');
  await s.roll(3);
  await s.ask('You rolled a 3. Which of your tokens can cut blue?', 'near', { wrong: { far: 'That one is already past blue. Count three squares from the other one.' } });
  await board.walk('near', 1, 3);
  s.sound('capture');
  await s.both(s.stamp('Cut!', 34, 20), s.move('rival', 40, 74, { ms: 800, turn: 360 }));
  s.write('Blue goes back to its yard and needs a 6 again. You get <b>another roll</b>.');
}

async function safeSquares(s) {
  const board = closeUp(s, [0, 0.5]);
  board.place('mine', RED, board.red(4), 'Your token');
  board.place('safe', GREEN, board.red(8), 'Green token on a star');
  board.place('open', BLUE, board.red(9), 'Blue token on a plain square');
  await s.say('Stars and coloured start squares are <b>safe</b>. Nobody can be cut there.');
  await s.ask('Which rival could you cut?', 'open', { wrong: { safe: 'Green sits on a star, so it is safe.' } });
  await s.roll(5);
  await board.walk('mine', 4, 5);
  s.sound('capture');
  await s.both(s.stamp('Cut!', 44, 30), s.move('open', 40, 74, { ms: 800, turn: 360 }));
  s.write('So rest on stars when a rival is close behind you.');
}

async function home(s) {
  const board = closeUp(s, [0, 3.5]);
  board.place('mine', RED, board.red(HOME - 3), 'Your token');
  s.remove('die');
  [2, 3, 5].forEach((value, k) => {
    s.die(84, 13 + k * 18, `d${value}`);
    s.face(value, `d${value}`);
  });
  await s.say('After one lap you turn into your own coloured lane. You need the <b>exact</b> number to get home.');
  await s.ask('Which roll brings this token home?', 'd3', { wrong: { d2: 'That stops one square short. Count again.', d5: 'Too many! Then this token can\u2019t move.' } });
  await board.walk('mine', HOME - 3, 3);
  s.sound('good');
  await s.stamp('Home!', 34, 14);
  s.write('That earns another roll too. First to bring <b>all four</b> home wins.');
}

export const scenes = [comingOut, cutting, safeSquares, home];
