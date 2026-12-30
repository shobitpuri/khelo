import { RED, person, token } from '../shared/lessonparts.js';
import { SNAKE_PATHS, boardArt } from './art.js';
import { cellXY } from './board.js';

const SQUARE = 7.7;

/* The board close up, with `top` the row at the top of the stage. */
function closeUp(s, top) {
  const at = square => {
    const [x, y] = cellXY(square);
    return [x * SQUARE, (y - top) * SQUARE];
  };
  s.add('board', `<svg viewBox="0 0 10 10" style="width:100%">${boardArt()}</svg>`, 5 * SQUARE, (5 - top) * SQUARE, { w: 10 * SQUARE, cls: 'under' });
  s.add('panel', '<span></span>', 88.5, 31, { w: 21, h: 58, cls: 'sheet' });
  person(s, 'you', 'You', RED, 88.5, 9);
  const walk = (from, count) => s.hop('mine', Array.from({ length: count }, (_, k) => at(from + k + 1)));
  return { at, walk, start: ([x, y]) => token(s, 'mine', RED, x, y, 5.6, 'Your token') };
}

async function choices(s, values) {
  values.forEach((value, k) => {
    s.die(88.5, 22 + k * 15, `d${value}`);
    s.face(value, `d${value}`);
  });
}

async function startWithSix(s) {
  const board = closeUp(s, 1.95);
  board.start([88.5, 52]);
  s.die(88.5, 27);
  await s.say('Be first to reach <b>100</b>. You wait beside the board until you roll a <b>6</b>.');
  await s.ask('Tap the die.', 'die');
  await s.roll(6);
  await s.say('A 6! That lets you in, and you <b>roll again</b> to move.');
  await s.ask('Roll again.', 'die');
  await s.roll(3);
  await s.move('mine', ...board.at(1), { ms: 420, sound: 'piece' });
  await board.walk(1, 2);
  s.write('Square 3. The numbers go right, then left, then right again, all the way up.');
}

async function ladder(s) {
  const board = closeUp(s, 1.95);
  board.start(board.at(3));
  await s.say('Stop at the foot of a <b>ladder</b> and you climb it.');
  await choices(s, [1, 2, 5]);
  await s.ask('You stand on 3. Which roll takes you to a ladder?', 'd1', { wrong: { d2: 'That is square 5. No ladder starts there.', d5: 'That is square 8. The next ladder starts on 9.' } });
  await board.walk(3, 1);
  s.sound('good');
  await s.move('mine', ...board.at(14), { ms: 700 });
  s.write('From 4 straight up to 14! Only the square you <b>stop on</b> counts: walking past a ladder does nothing.');
}

async function snake(s) {
  const board = closeUp(s, 1.95);
  board.start(board.at(12));
  await s.say('A <b>snake</b> works the other way: stop on its head and you slide down to its tail.');
  await choices(s, [2, 4, 6]);
  await s.ask('You stand on 12. Which roll must you fear?', 'd4', { wrong: { d2: '14 is a safe square. Look for a snake\u2019s head.', d6: '18 is safe: you walk right past the snake.' } });
  await board.walk(12, 4);
  s.sound('bad');
  const path = SNAKE_PATHS[16].filter((_, i) => i % 6 === 0);
  for (const [x, y] of path) await s.move('mine', x * SQUARE, (y - 1.95) * SQUARE, { ms: 90 });
  s.write('From 16 down to 6. Ouch!');
}

async function finish(s) {
  const board = closeUp(s, 0);
  board.start(board.at(96));
  await s.say('To win you must land <b>exactly</b> on 100. If you roll too much, you stay where you are.');
  await choices(s, [2, 4, 5]);
  await s.ask('You stand on 96. Which roll wins?', 'd4', { wrong: { d2: '98 is a snake\u2019s head. Down you would go!', d5: 'One too many. You would have to wait.' } });
  await board.walk(96, 4);
  s.sound('win');
  s.write('You win! Along the way every <b>6</b> gives you another roll, but a third 6 in a row doesn\u2019t count.');
}

export const scenes = [startWithSix, ladder, snake, finish];
